"use server";

import { allAnswers, deepestAnswers, getPrompt, hasPlayed, matchAnswer, TIME_UP_INPUT } from "@/lib/game/prompts";
import { getPlayerId } from "@/lib/game/player";
import { scoredDepth } from "@/lib/game/rules";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { ForfeitOutcome, GuessOutcome, RevealedAnswer } from "@/lib/game/types";

const MAX_INPUT_LENGTH = 80;
const REVEAL_COUNT = 3;

/**
 * Checks one attempt at a question. A valid answer locks the question in and reveals its
 * rarest answers. Anything not on the board reveals nothing, so the player can retype
 * without being able to peek at the answers.
 */
export async function submitGuess(promptId: string, raw: string): Promise<GuessOutcome> {
  if (!(await getPrompt(promptId))) throw new Error("Unknown prompt");

  const input = raw.trim().slice(0, MAX_INPUT_LENGTH);
  if (!input) throw new Error("Empty guess");
  const playerId = await getPlayerId();
  const answer = await matchAnswer(promptId, playerId, input);
  if (!answer) return { kind: "notOnBoard", input };

  return {
    kind: "hit",
    result: {
      status: "correct",
      input,
      answerId: answer.id,
      name: answer.name,
      pickRate: answer.pickRate,
      depth: scoredDepth(answer.pickRate, answer.isChamp),
    },
    reveal: await deepestAnswers(promptId, REVEAL_COUNT),
  };
}

/**
 * The question timer ran out. Records that this player played the prompt (so they count
 * toward every answer's pick rate) and reveals the rarest answers.
 */
export async function forfeitQuestion(promptId: string, lastInput: string): Promise<ForfeitOutcome> {
  if (!(await getPrompt(promptId))) throw new Error("Unknown prompt");
  const playerId = await getPlayerId();
  const db = supabaseAdmin();

  const { error } = await db
    .from("daily_submissions")
    .insert({ prompt_id: promptId, player_id: playerId, raw_input: TIME_UP_INPUT });
  if (error) throw new Error(`forfeit failed: ${error.message}`);
  const { error: rpcError } = await db.rpc("refresh_rarity", { p_prompt_id: promptId });
  if (rpcError) throw new Error(`refresh_rarity failed: ${rpcError.message}`);

  return {
    result: { status: "wrong", input: lastInput.trim().slice(0, MAX_INPUT_LENGTH), timedOut: true },
    reveal: await deepestAnswers(promptId, REVEAL_COUNT),
  };
}

/**
 * The full board for a question, rarest first. Only for prompts this player has already
 * played (a hit or a time-up), so the answers never reach someone still guessing.
 */
export async function getAnswerBoard(promptId: string): Promise<RevealedAnswer[]> {
  if (!(await getPrompt(promptId))) throw new Error("Unknown prompt");
  const playerId = await getPlayerId();
  if (!(await hasPlayed(promptId, playerId))) throw new Error("Play this question first");
  return allAnswers(promptId);
}
