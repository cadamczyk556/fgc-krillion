-- FGC Krillion: core game schema, fuzzy guess matching and rarity tracking.
--
-- Access model: every table has RLS enabled and NO policies, so anon/authenticated
-- clients can read or write nothing. Only the Next.js server (service-role key)
-- touches these tables, and the guess RPC is executable by service_role only.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Normalization: the single SQL normalizer, applied to both guesses and answers.
-- Mirrors normalizeGuess() in lib/game/rules.ts:
-- NFKC, lowercase, strip punctuation, collapse whitespace, trim.
-- ---------------------------------------------------------------------------
create or replace function public.normalize_guess(input text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      regexp_replace(lower(normalize(coalesce(input, ''), NFKC)), '[^[:alnum:][:space:]]', '', 'g'),
      '\s+', ' ', 'g'
    )
  );
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.prompts (
  id          uuid primary key default gen_random_uuid(),
  -- UTC calendar day this prompt is live; every player gets the same one.
  prompt_date date not null unique,
  game        text not null,
  question    text not null,
  created_at  timestamptz not null default now()
);

create table public.answers (
  id             uuid primary key default gen_random_uuid(),
  prompt_id      uuid not null references public.prompts (id) on delete cascade,
  canonical_name text not null,
  aliases        text[] not null default '{}',
  -- 0–100, higher = rarer (the game's "depth"). Maintained by refresh_rarity().
  rarity_score   numeric(5, 2) not null default 50 check (rarity_score between 0 and 100),
  -- Editorial prior for rarity_score, used before there is enough play data.
  seed_rarity    numeric(5, 2) check (seed_rarity between 0 and 100),
  -- Distinct players who have found this answer.
  guess_count    integer not null default 0,
  created_at     timestamptz not null default now(),
  unique (prompt_id, canonical_name)
);

create index answers_prompt_id_idx on public.answers (prompt_id);
create index answers_canonical_trgm_idx
  on public.answers using gin (public.normalize_guess(canonical_name) extensions.gin_trgm_ops);

-- One row per guess (accepted or not). answer_id is null for wrong guesses.
create table public.daily_submissions (
  id          bigint generated always as identity primary key,
  prompt_id   uuid not null references public.prompts (id) on delete cascade,
  -- Anonymous per-browser id (httpOnly cookie), not an auth user.
  player_id   uuid not null,
  raw_input   text not null,
  answer_id   uuid references public.answers (id) on delete cascade,
  similarity  real,
  created_at  timestamptz not null default now()
);

create index daily_submissions_prompt_player_idx on public.daily_submissions (prompt_id, player_id);
create index daily_submissions_answer_idx on public.daily_submissions (answer_id) where answer_id is not null;
-- A player counts at most once toward an answer's rarity.
create unique index daily_submissions_one_find_per_player
  on public.daily_submissions (prompt_id, player_id, answer_id)
  where answer_id is not null;

-- ---------------------------------------------------------------------------
-- RLS: enabled everywhere, no policies => no anon/authenticated access.
-- ---------------------------------------------------------------------------
alter table public.prompts enable row level security;
alter table public.answers enable row level security;
alter table public.daily_submissions enable row level security;

revoke all on public.prompts, public.answers, public.daily_submissions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Rarity: Bayesian blend of the editorial seed and observed pick rate.
--   observed = 100 − (players who found it / players who played the prompt × 100)
--   rarity   = (K·seed + n·observed) / (K + n), K = 20 (prior strength in players)
-- With few players the seed dominates; with many, real play does.
-- ---------------------------------------------------------------------------
create or replace function public.refresh_rarity(p_prompt_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  k constant numeric := 20;
  n numeric;
begin
  select count(distinct d.player_id) into n
  from public.daily_submissions d
  where d.prompt_id = p_prompt_id;

  update public.answers a
  set guess_count  = f.found,
      rarity_score = case
        when n = 0 then coalesce(a.seed_rarity, a.rarity_score)
        else round(
          (k * coalesce(a.seed_rarity, 50) + n * (100 - 100 * f.found / n)) / (k + n),
          2
        )
      end
  from (
    select a2.id, count(d.id)::numeric as found
    from public.answers a2
    left join public.daily_submissions d on d.answer_id = a2.id
    where a2.prompt_id = p_prompt_id
    group by a2.id
  ) f
  where a.id = f.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- match_guess: fuzzy-match a guess against canonical_name + aliases, record it,
-- and update rarity. Returns one row on a match, zero rows otherwise.
-- p_threshold has no default on purpose: it lives in lib/game/rules.ts.
-- ---------------------------------------------------------------------------
create or replace function public.match_guess(
  p_prompt_id uuid,
  p_player_id uuid,
  p_input     text,
  p_threshold real
)
returns table (
  answer_id      uuid,
  canonical_name text,
  rarity_score   numeric,
  similarity     real,
  already_found  boolean
)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_input     text := public.normalize_guess(p_input);
  v_answer_id uuid;
  v_sim       real;
  v_inserted  integer;
begin
  if p_threshold is null or p_threshold <= 0 or p_threshold > 1 then
    raise exception 'p_threshold must be in (0, 1], got %', p_threshold;
  end if;
  if v_input = '' then
    return;
  end if;

  -- Best candidate across the canonical name and every alias.
  select c.id, c.sim into v_answer_id, v_sim
  from (
    select a.id,
           case
             when public.normalize_guess(cand.name) = v_input then 1::real
             else extensions.similarity(public.normalize_guess(cand.name), v_input)
           end as sim
    from public.answers a
    cross join lateral unnest(array_prepend(a.canonical_name, a.aliases)) as cand (name)
    where a.prompt_id = p_prompt_id
  ) c
  where c.sim >= p_threshold
  order by c.sim desc, c.id
  limit 1;

  -- Record every guess; a player's repeat find of the same answer is a no-op.
  insert into public.daily_submissions (prompt_id, player_id, raw_input, answer_id, similarity)
  values (p_prompt_id, p_player_id, left(p_input, 200), v_answer_id, v_sim)
  on conflict (prompt_id, player_id, answer_id) where answer_id is not null do nothing;
  get diagnostics v_inserted = row_count;

  if v_answer_id is null then
    return;
  end if;

  if v_inserted > 0 then
    -- Serialize rarity refreshes per prompt so concurrent guesses can't deadlock.
    perform pg_advisory_xact_lock(hashtextextended(p_prompt_id::text, 0));
    perform public.refresh_rarity(p_prompt_id);
  end if;

  return query
  select a.id, a.canonical_name, a.rarity_score, v_sim, v_inserted = 0
  from public.answers a
  where a.id = v_answer_id;
end;
$$;

-- Supabase grants EXECUTE to PUBLIC by default; lock functions to the server.
revoke execute on function public.normalize_guess(text) from public, anon, authenticated;
revoke execute on function public.refresh_rarity(uuid) from public, anon, authenticated;
revoke execute on function public.match_guess(uuid, uuid, text, real) from public, anon, authenticated;
grant execute on function public.normalize_guess(text) to service_role;
grant execute on function public.refresh_rarity(uuid) to service_role;
grant execute on function public.match_guess(uuid, uuid, text, real) to service_role;
