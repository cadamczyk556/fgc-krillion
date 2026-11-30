// Seeds prompts + answers into Supabase from a JSON file, directly via the service-role key.
//
//   npm run seed -- [file=data/mockPrompts.json] [--start=YYYY-MM-DD] [--dry-run]
//   node --env-file=.env.local scripts/seed.ts ...
//
// For each answer it:
//   1. expands common FGC shorthand into aliases (EWGF <-> Electric Wind God Fist, SF2 <-> SFII, ...),
//   2. assigns a seed rarity (0–100, higher = rarer) and reports its tier,
//   3. upserts the prompt (by prompt_date + position) and answers (by prompt_id + canonical_name).
// Each day holds QUESTIONS_PER_DAY prompts. Prompts without a date fill days from --start in
// file order (the first 7 are day 1, questions 1–7, and so on); a dated prompt without a
// position takes that day's next free slot.
// Only seed_rarity is written; refresh_rarity() then derives rarity_score, so live play data
// (rarity_score, guess_count) is never clobbered. Answers missing from the file are reported,
// never deleted (deleting cascades to players' submissions).
//
// Runs on Node's built-in type stripping: keep imports `.ts`-suffixed and type-only where possible,
// and avoid enums / parameter properties.

import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../lib/supabase/database.types.ts";
import {
  RARITY_TIERS,
  depthFromPickRate,
  normalizeGuess,
  QUESTIONS_PER_DAY,
  tierForDepth,
  utcDateKey,
  type RarityTierId,
} from "../lib/game/rules.ts";

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

type InputAnswer = { name: string; aliases: string[]; pickRate?: number; tier?: RarityTierId };
type InputPrompt = {
  id: string;
  game: string;
  question: string;
  date?: string;
  position?: number;
  answers: InputAnswer[];
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIER_IDS = new Set<string>(RARITY_TIERS.map((t) => t.id));

/** Expected failures (bad input, bad flags, missing env): printed without a stack trace. */
class SeedError extends Error {}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown, where: string): string {
  if (typeof v !== "string" || v.trim() === "") throw new SeedError(`${where}: expected a non-empty string`);
  return v.trim();
}

function parseAnswer(raw: unknown, where: string): InputAnswer {
  if (!isRecord(raw)) throw new SeedError(`${where}: expected an object`);
  const answer: InputAnswer = { name: str(raw.name, `${where}.name`), aliases: [] };
  if (raw.aliases !== undefined) {
    if (!Array.isArray(raw.aliases)) throw new SeedError(`${where}.aliases: expected an array`);
    answer.aliases = raw.aliases.map((a, i) => str(a, `${where}.aliases[${i}]`));
  }
  if (raw.pickRate !== undefined) {
    if (typeof raw.pickRate !== "number" || !(raw.pickRate >= 0 && raw.pickRate <= 100)) {
      throw new SeedError(`${where}.pickRate: expected a number in 0–100`);
    }
    answer.pickRate = raw.pickRate;
  }
  if (raw.tier !== undefined) {
    if (typeof raw.tier !== "string" || !TIER_IDS.has(raw.tier)) {
      throw new SeedError(`${where}.tier: expected one of ${[...TIER_IDS].join(", ")}`);
    }
    answer.tier = raw.tier as RarityTierId; // checked against TIER_IDS above
  }
  return answer;
}

function parseInput(raw: unknown): InputPrompt[] {
  if (!isRecord(raw) || !Array.isArray(raw.prompts)) throw new SeedError(`root: expected { "prompts": [...] }`);
  return raw.prompts.map((p, i): InputPrompt => {
    const where = `prompts[${i}]`;
    if (!isRecord(p)) throw new SeedError(`${where}: expected an object`);
    if (!Array.isArray(p.answers) || p.answers.length === 0) {
      throw new SeedError(`${where}.answers: expected a non-empty array`);
    }
    const prompt: InputPrompt = {
      id: typeof p.id === "string" ? p.id : `#${i}`,
      game: str(p.game, `${where}.game`),
      question: str(p.question, `${where}.question`),
      answers: p.answers.map((a, j) => parseAnswer(a, `${where}.answers[${j}]`)),
    };
    if (p.date !== undefined) {
      const date = str(p.date, `${where}.date`);
      if (!DATE_RE.test(date)) throw new SeedError(`${where}.date: expected YYYY-MM-DD`);
      prompt.date = date;
    }
    if (p.position !== undefined) {
      if (!Number.isInteger(p.position) || (p.position as number) < 1 || (p.position as number) > QUESTIONS_PER_DAY) {
        throw new SeedError(`${where}.position: expected an integer in 1–${QUESTIONS_PER_DAY}`);
      }
      prompt.position = p.position as number; // checked above
    }
    return prompt;
  });
}

// ---------------------------------------------------------------------------
// FGC shorthand -> aliases
// ---------------------------------------------------------------------------

/**
 * Whole-name shorthand: abbreviation -> full names it stands for. Matching is on the
 * normalized form, so case and punctuation don't matter. Applied in both directions.
 */
const SHORTHAND: Record<string, string[]> = {
  // Tekken
  EWGF: ["Electric Wind God Fist"],
  WGF: ["Wind God Fist"],
  EWHF: ["Electric Wind Hook Fist"],
  // Street Fighter / Capcom
  SRK: ["Shoryuken"],
  DP: ["Dragon Punch", "Shoryuken"],
  Tatsu: ["Tatsumaki Senpukyaku", "Hurricane Kick"],
  "Hurricane Kick": ["Tatsumaki Senpukyaku"],
  SPD: ["Spinning Piledriver"],
  FADC: ["Focus Attack Dash Cancel"],
  CA: ["Critical Art"],
  SA: ["Super Art"],
  DI: ["Drive Impact"],
  DR: ["Drive Rush"],
  OD: ["Overdrive"],
  "Raging Demon": ["Shun Goku Satsu"],
  SGS: ["Shun Goku Satsu"],
  // Guilty Gear / anime fighters
  RC: ["Roman Cancel"],
  PRC: ["Purple Roman Cancel"],
  RRC: ["Red Roman Cancel"],
  YRC: ["Yellow Roman Cancel"],
  BRC: ["Blue Roman Cancel"],
  FD: ["Faultless Defense"],
  IB: ["Instant Block"],
  // Generic
  TK: ["Tiger Knee"],
  "Command Grab": ["Command Throw"],
  // Character nicknames
  Gief: ["Zangief"],
  Chun: ["Chun-Li"],
  Kaz: ["Kazuya Mishima", "Kazuya"],
  DJ: ["Devil Jin"],
  Hei: ["Heihachi Mishima", "Heihachi"],
  Pot: ["Potemkin"],
  Nago: ["Nagoriyuki"],
  Goldlewis: ["Goldlewis Dickinson"],
  Sol: ["Sol Badguy"],
  Ky: ["Ky Kiske"],
  Gio: ["Giovanna"],
};

/** Notation for normals, e.g. "cr.MK" -> "crouching medium kick" / "2MK". */
const STANCES: Record<string, { word: string; numpad: string }> = {
  cr: { word: "crouching", numpad: "2" },
  c: { word: "crouching", numpad: "2" },
  st: { word: "standing", numpad: "5" },
  s: { word: "standing", numpad: "5" },
  cl: { word: "close", numpad: "5" },
  f: { word: "far", numpad: "5" },
  j: { word: "jumping", numpad: "j" },
};
const BUTTONS: Record<string, string> = {
  lp: "light punch",
  mp: "medium punch",
  hp: "heavy punch",
  lk: "light kick",
  mk: "medium kick",
  hk: "heavy kick",
};
const NORMAL_RE = /^(cr|cl|st|c|s|f|j)\s*[.]?\s*(lp|mp|hp|lk|mk|hk)$/i;

const ROMAN: Record<string, string> = { ii: "2", iii: "3", iv: "4", vi: "6", vii: "7", viii: "8", ix: "9" };
const ARABIC: Record<string, string> = Object.fromEntries(Object.entries(ROMAN).map(([r, a]) => [a, r.toUpperCase()]));

/** Normalized abbreviation -> full names, and normalized full name -> abbreviations. */
const ABBREV_TO_FULL = new Map<string, string[]>();
const FULL_TO_ABBREV = new Map<string, string[]>();
for (const [abbrev, fulls] of Object.entries(SHORTHAND)) {
  ABBREV_TO_FULL.set(normalizeGuess(abbrev), fulls);
  for (const full of fulls) {
    const key = normalizeGuess(full);
    FULL_TO_ABBREV.set(key, [...(FULL_TO_ABBREV.get(key) ?? []), abbrev]);
  }
}

function words(name: string): string[] {
  return name.split(/[\s\-:/]+/).filter(Boolean);
}

/** "Electric Wind God Fist" -> "EWGF", "Super Street Fighter II Turbo" -> "SSF2T". Needs ≥3 words. */
function acronym(name: string): string | null {
  const ws = words(name).map((w) => w.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
  if (ws.length < 3) return null;
  const out = ws
    .map((w) => {
      const lower = w.toLowerCase();
      if (/^\d+$/.test(w)) return w;
      if (ROMAN[lower]) return ROMAN[lower];
      return w[0].toUpperCase();
    })
    .join("");
  return out.length >= 3 ? out : null;
}

/** Street Fighter II <-> Street Fighter 2. "X" and a non-final "V" are left alone (SF x Tekken). */
function numeralVariant(name: string): string | null {
  const ws = name.split(" ");
  let changed = false;
  const out = ws.map((w, i) => {
    const bare = w.replace(/[^\p{L}\p{N}]/gu, "");
    const lower = bare.toLowerCase();
    const isLast = i === ws.length - 1;
    let rep: string | undefined = ROMAN[lower] ?? ARABIC[bare];
    if (bare === "V" && isLast) rep = "5";
    if (bare === "5" && isLast) rep = "V";
    if (!rep || bare !== w.replace(/[:,]$/, "")) return w; // only touch plain tokens
    changed = true;
    return w.replace(bare, rep);
  });
  return changed ? out.join(" ") : null;
}

function notationVariants(name: string): string[] {
  const m = NORMAL_RE.exec(name.trim());
  if (!m) return [];
  const stance = STANCES[m[1].toLowerCase()];
  const button = m[2].toLowerCase();
  return [`${stance.word} ${BUTTONS[button]}`, `${stance.numpad}${button.toUpperCase()}`];
}

type Expanded = { canonical: string; aliases: string[]; promotedFrom?: string };

/** Canonical name + aliases with shorthand expanded, deduped by normalized form. */
function expandAliases(name: string, given: string[]): Expanded {
  let canonical = name;
  let promotedFrom: string | undefined;

  // Name given as shorthand ("EWGF"): promote the full name to canonical, keep the shorthand.
  const fulls = ABBREV_TO_FULL.get(normalizeGuess(name));
  if (fulls) {
    canonical = fulls[0];
    promotedFrom = name;
  }

  const candidates = [name, ...given];
  for (const source of [canonical, ...candidates]) {
    const key = normalizeGuess(source);
    candidates.push(...(FULL_TO_ABBREV.get(key) ?? []), ...(ABBREV_TO_FULL.get(key) ?? []));
    candidates.push(...notationVariants(source));
  }
  // Numerals only on the canonical name: "Jack 8" -> "Jack VIII" is noise.
  const numeral = numeralVariant(canonical);
  if (numeral) candidates.push(numeral);
  const acr = acronym(canonical);
  if (acr) candidates.push(acr);

  const seen = new Set([normalizeGuess(canonical)]);
  const aliases: string[] = [];
  for (const c of candidates) {
    const key = normalizeGuess(c);
    if (key === "" || seen.has(key)) continue;
    seen.add(key);
    aliases.push(c.trim());
  }
  return { canonical, aliases, promotedFrom };
}

// ---------------------------------------------------------------------------
// Rarity
// ---------------------------------------------------------------------------

type SeedSource = "pickRate" | "tier" | "position";

/** Midpoint of a tier's band, e.g. rare (80–95) -> 87.5, krillion (99–100) -> 99.5. */
function tierMidpoint(id: RarityTierId): number {
  const i = RARITY_TIERS.findIndex((t) => t.id === id);
  const hi = RARITY_TIERS[i + 1]?.min ?? 100;
  return (RARITY_TIERS[i].min + hi) / 2;
}

/** pickRate wins, then an explicit tier, then list position (file is most -> least common). */
function assignSeedRarity(answer: InputAnswer, index: number, count: number): { seed: number; source: SeedSource } {
  if (answer.pickRate !== undefined) return { seed: depthFromPickRate(answer.pickRate), source: "pickRate" };
  if (answer.tier) return { seed: tierMidpoint(answer.tier), source: "tier" };
  const t = count > 1 ? index / (count - 1) : 0;
  return { seed: Math.round((30 + t * 65) * 100) / 100, source: "position" };
}

// ---------------------------------------------------------------------------
// Build rows
// ---------------------------------------------------------------------------

type Row = { canonical_name: string; aliases: string[]; seed_rarity: number; tier: RarityTierId; source: SeedSource };
type Slot = { date: string; position: number };
type PlannedPrompt = { input: InputPrompt; date: string; position: number; rows: Row[]; warnings: string[] };

function addDays(iso: string, n: number): string {
  return utcDateKey(new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000));
}

/** Assigns every prompt a (date, position) slot; rejects clashes and over-full days. */
function assignSlots(prompts: InputPrompt[], start: string): Slot[] {
  const used = new Map<string, Map<number, string>>();
  const claim = (date: string, position: number, id: string) => {
    const day = used.get(date) ?? new Map<number, string>();
    const other = day.get(position);
    if (other) throw new SeedError(`"${other}" and "${id}" are both ${date} question ${position}`);
    day.set(position, id);
    used.set(date, day);
  };
  // Explicit slots first, so auto-placed prompts can't take them.
  for (const p of prompts) if (p.date && p.position) claim(p.date, p.position, p.id);

  let auto = 0;
  return prompts.map((p) => {
    if (p.date && p.position) return { date: p.date, position: p.position };
    if (p.date) {
      const day = used.get(p.date);
      let position = 1;
      while (day?.has(position)) position++;
      if (position > QUESTIONS_PER_DAY) {
        throw new SeedError(`${p.date} already has ${QUESTIONS_PER_DAY} questions; no room for "${p.id}"`);
      }
      claim(p.date, position, p.id);
      return { date: p.date, position };
    }
    const date = addDays(start, Math.floor(auto / QUESTIONS_PER_DAY));
    const position = p.position ?? (auto % QUESTIONS_PER_DAY) + 1;
    auto++;
    claim(date, position, p.id);
    return { date, position };
  });
}

function planPrompt(input: InputPrompt, { date, position }: Slot): PlannedPrompt {
  const warnings: string[] = [];
  const expanded = input.answers.map((a) => expandAliases(a.name, a.aliases));

  // Duplicate canonical names would violate unique (prompt_id, canonical_name) in one upsert.
  const byCanonical = new Map<string, number>();
  expanded.forEach((e, i) => {
    const key = normalizeGuess(e.canonical);
    const prev = byCanonical.get(key);
    if (prev !== undefined) {
      throw new SeedError(`${input.id}: answers[${prev}] and answers[${i}] both resolve to "${e.canonical}"`);
    }
    byCanonical.set(key, i);
    if (e.promotedFrom) warnings.push(`"${e.promotedFrom}" is shorthand; stored as "${e.canonical}"`);
  });

  // Who claims each normalized alias; a shared alias would let a guess match the wrong answer.
  // Aliases written in the file are "explicit" and beat generated ones (e.g. a hand-written
  // "GGX" on Guilty Gear X wins over the acronym generated from "Guilty Gear Xrd").
  const owners = new Map<string, Set<number>>();
  const explicitOwners = new Map<string, Set<number>>();
  expanded.forEach((e, i) => {
    const given = new Set([input.answers[i].name, ...input.answers[i].aliases].map(normalizeGuess));
    for (const a of e.aliases) {
      const key = normalizeGuess(a);
      owners.set(key, (owners.get(key) ?? new Set()).add(i));
      if (given.has(key)) explicitOwners.set(key, (explicitOwners.get(key) ?? new Set()).add(i));
    }
  });

  const rows = input.answers.map((answer, i): Row => {
    const e = expanded[i];
    const aliases = e.aliases.filter((a) => {
      const key = normalizeGuess(a);
      const canonicalOwner = byCanonical.get(key);
      const explicit = explicitOwners.get(key);
      const soleExplicitOwner = explicit?.size === 1 && explicit.has(i);
      const clash =
        (canonicalOwner !== undefined && canonicalOwner !== i) ||
        ((owners.get(key)?.size ?? 0) > 1 && !soleExplicitOwner);
      if (clash) warnings.push(`dropped alias "${a}" from "${e.canonical}": shared with another answer`);
      return !clash;
    });
    const { seed, source } = assignSeedRarity(answer, i, input.answers.length);
    return { canonical_name: e.canonical, aliases, seed_rarity: seed, tier: tierForDepth(seed), source };
  });

  if (rows.some((r) => r.source === "position")) {
    warnings.push("some answers had no pickRate/tier; seeded by list position (30 -> 95)");
  }
  return { input, date, position, rows, warnings };
}

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------

function adminClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new SeedError(
      "Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY. Run via `npm run seed` (loads .env.local) or pass --dry-run.",
    );
  }
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

type UpsertResult = { inserted: number; updated: number; stale: string[]; replaced: string | null };

/**
 * If the (date, position) slot holds a different question, delete it (and its answers) so the
 * new question doesn't inherit stale answers. Refuses when anyone has played the old one.
 */
async function clearChangedSlot(db: SupabaseClient<Database>, plan: PlannedPrompt): Promise<string | null> {
  const where = `${plan.date} Q${plan.position}`;
  const { data: old, error } = await db
    .from("prompts")
    .select("id, question")
    .eq("prompt_date", plan.date)
    .eq("position", plan.position)
    .maybeSingle();
  if (error) throw new Error(`prompts select (${where}): ${error.message}`);
  if (!old || old.question === plan.input.question) return null;

  const { count, error: countErr } = await db
    .from("daily_submissions")
    .select("id", { count: "exact", head: true })
    .eq("prompt_id", old.id);
  if (countErr) throw new Error(`submissions count (${where}): ${countErr.message}`);
  if (count) {
    throw new SeedError(
      `${where} already holds "${old.question}" with ${count} recorded guesses; refusing to replace it with "${plan.input.question}"`,
    );
  }
  const { error: delErr } = await db.from("prompts").delete().eq("id", old.id);
  if (delErr) throw new Error(`prompts delete (${where}): ${delErr.message}`);
  return old.question;
}

async function upsertPrompt(db: SupabaseClient<Database>, plan: PlannedPrompt): Promise<UpsertResult> {
  const replaced = await clearChangedSlot(db, plan);
  const { data: prompt, error: promptErr } = await db
    .from("prompts")
    .upsert(
      { prompt_date: plan.date, position: plan.position, game: plan.input.game, question: plan.input.question },
      { onConflict: "prompt_date,position" },
    )
    .select("id")
    .single();
  if (promptErr) throw new Error(`prompts upsert (${plan.date}): ${promptErr.message}`);

  const { data: existing, error: existingErr } = await db
    .from("answers")
    .select("canonical_name")
    .eq("prompt_id", prompt.id);
  if (existingErr) throw new Error(`answers select: ${existingErr.message}`);
  const before = new Set(existing.map((r) => r.canonical_name));

  // rarity_score and guess_count are omitted on purpose: untouched on existing rows.
  const { error: answersErr } = await db.from("answers").upsert(
    plan.rows.map((r) => ({
      prompt_id: prompt.id,
      canonical_name: r.canonical_name,
      aliases: r.aliases,
      seed_rarity: r.seed_rarity,
    })),
    { onConflict: "prompt_id,canonical_name" },
  );
  if (answersErr) throw new Error(`answers upsert (${plan.date}): ${answersErr.message}`);

  const { error: rpcErr } = await db.rpc("refresh_rarity", { p_prompt_id: prompt.id });
  if (rpcErr) throw new Error(`refresh_rarity (${plan.date}): ${rpcErr.message}`);

  const inFile = new Set(plan.rows.map((r) => r.canonical_name));
  const updated = plan.rows.filter((r) => before.has(r.canonical_name)).length;
  return {
    inserted: plan.rows.length - updated,
    updated,
    stale: [...before].filter((name) => !inFile.has(name)),
    replaced,
  };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(argv: string[]): { file: string; start: string; dryRun: boolean } {
  let file = "data/mockPrompts.json";
  let start = utcDateKey(new Date());
  let dryRun = false;
  for (const arg of argv) {
    if (arg === "--dry-run") dryRun = true;
    else if (arg.startsWith("--start=")) start = arg.slice("--start=".length);
    else if (arg.startsWith("--")) throw new SeedError(`Unknown flag ${arg}`);
    else file = arg;
  }
  if (!DATE_RE.test(start) || Number.isNaN(Date.parse(start))) throw new SeedError(`Bad --start date: ${start}`);
  return { file, start, dryRun };
}

function tierSummary(rows: Row[]): string {
  const counts = new Map<RarityTierId, number>();
  for (const r of rows) counts.set(r.tier, (counts.get(r.tier) ?? 0) + 1);
  return RARITY_TIERS.map((t) => `${t.id} ${counts.get(t.id) ?? 0}`).join(" · ");
}

async function main(): Promise<void> {
  const { file, start, dryRun } = parseArgs(process.argv.slice(2));
  const prompts = parseInput(JSON.parse(readFileSync(file, "utf8")));

  const slots = assignSlots(prompts, start);
  const plans = prompts.map((p, i) => planPrompt(p, slots[i]));

  const perDay = new Map<string, number>();
  for (const plan of plans) perDay.set(plan.date, (perDay.get(plan.date) ?? 0) + 1);
  const shortDays = [...perDay].filter(([, n]) => n < QUESTIONS_PER_DAY);

  const db = dryRun ? null : adminClient();
  console.log(`${dryRun ? "[dry run] " : ""}Seeding ${plans.length} prompt(s) from ${file}\n`);

  for (const plan of plans) {
    console.log(
      `${plan.date} Q${plan.position}  ${plan.input.id}: ${plan.input.question} (${plan.rows.length} answers)`,
    );
    console.log(`  tiers: ${tierSummary(plan.rows)}`);
    if (dryRun) {
      for (const r of plan.rows) {
        const aliases = r.aliases.length ? r.aliases.join(", ") : "-";
        console.log(`    ${r.seed_rarity.toFixed(2).padStart(6)} ${r.tier.padEnd(8)} ${r.canonical_name}  [${aliases}]`);
      }
    }
    for (const w of plan.warnings) console.log(`  warn: ${w}`);
    if (db) {
      const res = await upsertPrompt(db, plan);
      if (res.replaced) console.log(`  replaced unplayed question "${res.replaced}"`);
      console.log(`  ${res.inserted} inserted, ${res.updated} updated`);
      if (res.stale.length) {
        console.log(`  in DB but not in file (left untouched): ${res.stale.join(", ")}`);
      }
    }
    console.log();
  }
  for (const [date, n] of shortDays) {
    console.log(`warn: ${date} has ${n}/${QUESTIONS_PER_DAY} questions in this file`);
  }
  console.log(dryRun ? "Dry run complete; nothing written." : "Done.");
}

main().catch((err: unknown) => {
  console.error(err instanceof SeedError ? `seed: ${err.message}` : err);
  process.exit(1);
});
