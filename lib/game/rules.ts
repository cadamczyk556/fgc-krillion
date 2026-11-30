// Shared game rules. Safe to import from both server and client.

/** Questions in a daily set (prompts.position is 1..7). One guess per question. */
export const QUESTIONS_PER_DAY = 7;

/**
 * Minimum pg_trgm similarity (0–1) for a guess to match an answer or alias.
 * The single source of truth: passed to the match_guess RPC, which has no default.
 */
export const FUZZY_MATCH_THRESHOLD = 0.45;

/**
 * Rarity tier thresholds on the 0–100 depth scale, ordered shallowest → deepest.
 * The single source of truth: the UI (components/game/rarity.ts) and scripts/seed.ts
 * both read these. Keep this file import-free so Node can load it outside Next.
 */
export const RARITY_TIERS = [
  { id: "common", min: 0 },
  { id: "uncommon", min: 50 },
  { id: "rare", min: 80 },
  { id: "epic", min: 95 },
  { id: "krillion", min: 99 },
] as const;

export type RarityTierId = (typeof RARITY_TIERS)[number]["id"];

/** The deepest tier whose minimum the depth reaches. */
export function tierForDepth(depth: number): RarityTierId {
  for (let i = RARITY_TIERS.length - 1; i >= 0; i--) {
    if (depth >= RARITY_TIERS[i].min) return RARITY_TIERS[i].id;
  }
  return RARITY_TIERS[0].id;
}

/** Depth = how obscure an answer is: 100 − pick rate, clamped to 0–100. */
export function depthFromPickRate(pickRate: number): number {
  return Math.max(0, Math.min(100, Math.round(100 - pickRate)));
}

/** answers.rarity_score is 0–100 with higher = rarer, so pick rate is its complement. */
export function pickRateFromRarity(rarityScore: number): number {
  return Math.max(0, Math.min(100, Math.round(100 - rarityScore)));
}

/**
 * Normalizes a guess or alias for comparison: NFKC, lowercase, punctuation stripped,
 * single-spaced, trimmed. Mirrors public.normalize_guess() in the SQL migration.
 */
export function normalizeGuess(raw: string): string {
  return raw
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** UTC calendar date, e.g. "2026-11-30". Every player shares the same daily key. */
export function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}
