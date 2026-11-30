-- Exactly one TOD (Touch of Death, the top rarity tier) per prompt, whatever the play data:
-- the prompt's rarest answer at the moment of the guess. match_guess now returns `is_tod`;
-- the app scores that answer as TOD and caps every other answer below the TOD tier.
--
-- Rarest = highest rarity_score, ties broken by seed_rarity, then canonical_name, so every
-- player sees the same TOD. The same ordering is used for the post-question reveal.
--
-- Also carries the scoring fix from 20261130020000 (score against the rarity from before this
-- guess counted), so it is safe to apply whether or not that migration ran.

drop function if exists public.match_guess(uuid, uuid, text, real);

create function public.match_guess(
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
  already_found  boolean,
  is_tod         boolean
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
  v_score     numeric;
  v_tod_id    uuid;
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

  -- Score against the board as it stood before this guess counts toward it.
  if v_answer_id is not null then
    select a.rarity_score into v_score from public.answers a where a.id = v_answer_id;
    select a.id into v_tod_id
    from public.answers a
    where a.prompt_id = p_prompt_id
    order by a.rarity_score desc, a.seed_rarity desc nulls last, a.canonical_name
    limit 1;
  end if;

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
  select a.id, a.canonical_name, v_score, v_sim, v_inserted = 0, a.id = v_tod_id
  from public.answers a
  where a.id = v_answer_id;
end;
$$;

-- Stronger editorial prior (from 20261130020000), repeated so this file stands alone.
create or replace function public.refresh_rarity(p_prompt_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  k constant numeric := 50;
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

revoke execute on function public.refresh_rarity(uuid) from public, anon, authenticated;
revoke execute on function public.match_guess(uuid, uuid, text, real) from public, anon, authenticated;
grant execute on function public.refresh_rarity(uuid) to service_role;
grant execute on function public.match_guess(uuid, uuid, text, real) to service_role;
