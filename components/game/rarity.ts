// Display-only rarity tiers. Scoring (depth = 100 − pickRate) lives in lib/game/rules.ts.
// Tier thresholds live in RARITY_TIERS (lib/game/rules.ts); this file only adds display data.
import { RARITY_TIERS, tierForDepth, type RarityTierId } from "@/lib/game/rules";
import type { GuessResult } from "@/lib/game/types";

export type RarityTier = {
  id: RarityTierId;
  label: string;
  short: string;
  min: number;
  color: string;
  square: string;
  isKrillion: boolean;
};

const DISPLAY: Record<RarityTierId, Omit<RarityTier, "id" | "min">> = {
  common: { label: "Common", short: "Common", color: "#94A3B8", square: "⬜", isKrillion: false },
  uncommon: { label: "Uncommon", short: "Uncommon", color: "#4ADE80", square: "🟩", isKrillion: false },
  rare: { label: "Rare", short: "Rare", color: "#22D3EE", square: "🟦", isKrillion: false },
  epic: { label: "Epic", short: "Epic", color: "#FFB020", square: "🟧", isKrillion: false },
  krillion: { label: "One in a Krillion", short: "Krillion", color: "#FF2E63", square: "🟥", isKrillion: true },
};

/** Ordered shallowest → deepest; matches the segments on the meter. */
export const TIERS: RarityTier[] = RARITY_TIERS.map((t) => ({ id: t.id, min: t.min, ...DISPLAY[t.id] }));

export const MISS_COLOR = "#F87171";
export const MISS_SQUARE = "⬛";

export function rarityTier(depth: number): RarityTier {
  const id = tierForDepth(depth);
  return TIERS.find((t) => t.id === id) ?? TIERS[0];
}

export function guessSquare(guess: GuessResult): string {
  return guess.status === "correct" ? rarityTier(guess.depth).square : MISS_SQUARE;
}

/** Spoiler-free share text: squares and depths, never answer names. */
export function buildShareText(opts: {
  dateKey: string;
  /** Questions in the day's set; unanswered ones show as misses. */
  total: number;
  guesses: GuessResult[];
  score: number;
  deepestDepth?: number;
}): string {
  const squares = Array.from({ length: opts.total }, (_, i) => {
    const g = opts.guesses[i];
    return g ? guessSquare(g) : MISS_SQUARE;
  }).join("");
  const hits = opts.guesses.filter((g) => g.status === "correct").length;
  const lines = [
    `FGC Krillion · ${opts.dateKey}`,
    `${squares}  ${hits}/${opts.total} hit · ${opts.score}/${opts.total * 100}`,
  ];
  if (opts.deepestDepth !== undefined) {
    lines.push(`Deepest dive: ${opts.deepestDepth} (${rarityTier(opts.deepestDepth).label})`);
  }
  return lines.join("\n");
}
