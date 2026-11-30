// Server-only: holds the full answer lists. Never import this from a Client Component.
import mockData from "@/data/mockPrompts.json";
import type { Answer, Prompt, PublicPrompt, RevealedAnswer } from "./types";
import { depthFromPickRate, normalizeGuess } from "./rules";

const PROMPTS: Prompt[] = mockData.prompts;

// normalized name/alias -> answer, built once per prompt.
const LOOKUP = new Map<string, Map<string, Answer>>(
  PROMPTS.map((prompt) => {
    const index = new Map<string, Answer>();
    for (const answer of prompt.answers) {
      for (const key of [answer.name, ...answer.aliases]) {
        index.set(normalizeGuess(key), answer);
      }
    }
    return [prompt.id, index];
  }),
);

export function getPrompt(id: string): Prompt | undefined {
  return PROMPTS.find((p) => p.id === id);
}

/** Rotates through the mock prompts by UTC day number. */
export function getDailyPrompt(dateKey: string): PublicPrompt {
  const dayNumber = Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / 86_400_000);
  const prompt = PROMPTS[dayNumber % PROMPTS.length];
  return {
    id: prompt.id,
    game: prompt.game,
    question: prompt.question,
    answerCount: prompt.answers.length,
  };
}

/** Exact, case-insensitive match against canonical names and aliases. */
export function matchAnswer(promptId: string, raw: string): Answer | undefined {
  return LOOKUP.get(promptId)?.get(normalizeGuess(raw));
}

export function deepestAnswers(promptId: string, count: number): RevealedAnswer[] {
  const prompt = getPrompt(promptId);
  if (!prompt) return [];
  return [...prompt.answers]
    .sort((a, b) => a.pickRate - b.pickRate)
    .slice(0, count)
    .map((a) => ({ name: a.name, pickRate: a.pickRate, depth: depthFromPickRate(a.pickRate) }));
}
