// Server-only: reads prompts/answers from Supabase. Never import this from a Client Component.
import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { Prompt, PublicPrompt, RevealedAnswer } from "./types";
import { FUZZY_MATCH_THRESHOLD, pickRateFromRarity, QUESTIONS_PER_DAY, scoredDepth } from "./rules";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MatchedAnswer = {
  id: string;
  name: string;
  pickRate: number;
  /** pg_trgm similarity of the best-matching name/alias (1 = exact). */
  similarity: number;
  /** This player had already found this answer today. */
  alreadyFound: boolean;
  /** The prompt's rarest answer when the guess was made: scores as EVO Champ (SQL: is_tod). */
  isChamp: boolean;
};

type PromptRow = { id: string; prompt_date: string; position: number; game: string; question: string };

const PROMPT_COLUMNS = "id, prompt_date, position, game, question";

function toPrompt(row: PromptRow): Prompt {
  return { id: row.id, date: row.prompt_date, position: row.position, game: row.game, question: row.question };
}

export async function getPrompt(id: string): Promise<Prompt | undefined> {
  if (!UUID_RE.test(id)) return undefined;
  const { data, error } = await supabaseAdmin()
    .from("prompts")
    .select(PROMPT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`getPrompt failed: ${error.message}`);
  return data ? toPrompt(data) : undefined;
}

/**
 * The question set for a UTC day, in position order. If nothing is scheduled for that
 * day, falls back to the most recent earlier day so the game never 500s on a gap.
 */
export async function getDailyPrompts(dateKey: string): Promise<PublicPrompt[]> {
  const db = supabaseAdmin();
  const { data: latest, error: latestError } = await db
    .from("prompts")
    .select("prompt_date")
    .lte("prompt_date", dateKey)
    .order("prompt_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latestError) throw new Error(`getDailyPrompts failed: ${latestError.message}`);
  if (!latest) throw new Error(`No prompts scheduled on or before ${dateKey}`);

  const { data: rows, error } = await db
    .from("prompts")
    .select(PROMPT_COLUMNS)
    .eq("prompt_date", latest.prompt_date)
    .order("position")
    .limit(QUESTIONS_PER_DAY);
  if (error) throw new Error(`getDailyPrompts failed: ${error.message}`);

  return Promise.all(
    rows.map(async (row) => {
      const { count, error: countError } = await db
        .from("answers")
        .select("id", { count: "exact", head: true })
        .eq("prompt_id", row.id);
      if (countError) throw new Error(`Answer count failed: ${countError.message}`);
      return {
        id: row.id,
        position: row.position,
        game: row.game,
        question: row.question,
        answerCount: count ?? 0,
      };
    }),
  );
}

/**
 * Fuzzy-matches a guess (pg_trgm, canonical name + aliases) and records it.
 * Matching, recording and the rarity update all happen in one RPC transaction.
 */
export async function matchAnswer(
  promptId: string,
  playerId: string,
  input: string,
): Promise<MatchedAnswer | undefined> {
  const { data, error } = await supabaseAdmin().rpc("match_guess", {
    p_prompt_id: promptId,
    p_player_id: playerId,
    p_input: input,
    p_threshold: FUZZY_MATCH_THRESHOLD,
  });
  if (error) throw new Error(`match_guess failed: ${error.message}`);
  const hit = data?.[0];
  if (!hit) return undefined;
  return {
    id: hit.answer_id,
    name: hit.canonical_name,
    pickRate: pickRateFromRarity(hit.rarity_score),
    similarity: hit.similarity,
    alreadyFound: hit.already_found,
    // Older database function (before the TOD migration) has no is_tod column.
    isChamp: hit.is_tod ?? false,
  };
}

/**
 * The rarest answers on a prompt's board, revealed once its question is over. The first is
 * the prompt's EVO Champ answer; same ordering as match_guess so the two always agree.
 */
export function deepestAnswers(promptId: string, count: number): Promise<RevealedAnswer[]> {
  return rankedAnswers(promptId, count);
}

/** Every answer on a prompt's board, rarest first. Only for prompts the player has played. */
export function allAnswers(promptId: string): Promise<RevealedAnswer[]> {
  return rankedAnswers(promptId);
}

/** Raw input forfeitQuestion records when a question's timer runs out. */
export const TIME_UP_INPUT = "(time up)";

/**
 * Whether this player has finished the prompt: a valid answer, or the timer ran out.
 * Misses are recorded too (answer_id null), so a plain "any row" check would let a
 * player still guessing see the board.
 */
export async function hasPlayed(promptId: string, playerId: string): Promise<boolean> {
  const db = supabaseAdmin();
  const base = () =>
    db
      .from("daily_submissions")
      .select("id", { count: "exact", head: true })
      .eq("prompt_id", promptId)
      .eq("player_id", playerId);
  const [hit, timeUp] = await Promise.all([
    base().not("answer_id", "is", null),
    base().is("answer_id", null).eq("raw_input", TIME_UP_INPUT),
  ]);
  if (hit.error) throw new Error(`hasPlayed failed: ${hit.error.message}`);
  if (timeUp.error) throw new Error(`hasPlayed failed: ${timeUp.error.message}`);
  return (hit.count ?? 0) + (timeUp.count ?? 0) > 0;
}

async function rankedAnswers(promptId: string, limit?: number): Promise<RevealedAnswer[]> {
  let query = supabaseAdmin()
    .from("answers")
    .select("canonical_name, rarity_score")
    .eq("prompt_id", promptId)
    .order("rarity_score", { ascending: false })
    .order("seed_rarity", { ascending: false, nullsFirst: false })
    .order("canonical_name");
  if (limit !== undefined) query = query.limit(limit);
  const { data, error } = await query;
  if (error) throw new Error(`rankedAnswers failed: ${error.message}`);
  return data.map((a, i) => {
    const pickRate = pickRateFromRarity(a.rarity_score);
    return { name: a.canonical_name, pickRate, depth: scoredDepth(pickRate, i === 0) };
  });
}
