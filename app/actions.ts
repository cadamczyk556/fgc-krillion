"use server";

import { deepestAnswers, getPrompt, matchAnswer } from "@/lib/game/prompts";
import { getPlayerId } from "@/lib/game/player";
import { depthFromPickRate } from "@/lib/game/rules";
import type { GuessOutcome, GuessResult } from "@/lib/game/types";

const MAX_INPUT_LENGTH = 80;
const REVEAL_COUNT = 3;

/**
 * Scores the single guess on one question and reveals that question's rarest answers.
 * The reveal only comes back with a guess, so a player can't peek before answering.
 */
export async function submitGuess(promptId: string, raw: string): Promise<GuessOutcome> {
  if (!(await getPrompt(promptId))) throw new Error("Unknown prompt");

  const input = raw.trim().slice(0, MAX_INPUT_LENGTH);
  if (!input) throw new Error("Empty guess");
  const playerId = await getPlayerId();
  const [answer, reveal] = await Promise.all([
    matchAnswer(promptId, playerId, input),
    deepestAnswers(promptId, REVEAL_COUNT),
  ]);

  const result: GuessResult = answer
    ? {
        status: "correct",
        input,
        answerId: answer.id,
        name: answer.name,
        pickRate: answer.pickRate,
        depth: depthFromPickRate(answer.pickRate),
      }
    : { status: "wrong", input };
  return { result, reveal };
}
