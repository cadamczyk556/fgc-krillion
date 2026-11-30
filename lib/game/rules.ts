// Shared game rules. Safe to import from both server and client.

export const MAX_GUESSES = 5;

/** Depth = how obscure an answer is: 100 − pick rate, clamped to 0–100. */
export function depthFromPickRate(pickRate: number): number {
  return Math.max(0, Math.min(100, Math.round(100 - pickRate)));
}

export type DepthTier = { label: string; min: number; color: string };

// Ordered deepest first so the first match wins.
const TIERS: DepthTier[] = [
  { label: "Abyss", min: 95, color: "#c084fc" },
  { label: "Deep", min: 85, color: "#38bdf8" },
  { label: "Mid", min: 65, color: "#2dd4bf" },
  { label: "Shallow", min: 40, color: "#a3e635" },
  { label: "Surface", min: 0, color: "#facc15" },
];

export function depthTier(depth: number): DepthTier {
  return TIERS.find((t) => depth >= t.min) ?? TIERS[TIERS.length - 1];
}

/** Normalizes a guess or alias for comparison: case-insensitive, trimmed, single-spaced. */
export function normalizeGuess(raw: string): string {
  return raw.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
}

/** UTC calendar date, e.g. "2026-11-30". Every player shares the same daily key. */
export function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}
