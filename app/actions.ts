"use server";

import { deepestAnswers, getPrompt, matchAnswer } from "@/lib/game/prompts";
import { depthFromPickRate } from "@/lib/game/rules";
import type { GuessResult, RevealedAnswer } from "@/lib/game/types";

const MAX_INPUT_LENGTH = 80;

export async function submitGuess(promptId: string, raw: string): Promise<GuessResult> {
  if (!getPrompt(promptId)) throw new Error("Unknown prompt");

  const input = raw.trim().slice(0, MAX_INPUT_LENGTH);
  const answer = matchAnswer(promptId, input);
  if (!answer) return { status: "wrong", input };

  return {
    status: "correct",
    input,
    answerId: answer.id,
    name: answer.name,
    pickRate: answer.pickRate,
    depth: depthFromPickRate(answer.pickRate),
  };
}

/** The deepest answers on the board, shown after a run ends. */
export async function revealDeepest(promptId: string): Promise<RevealedAnswer[]> {
  if (!getPrompt(promptId)) throw new Error("Unknown prompt");
  return deepestAnswers(promptId, 3);
}
