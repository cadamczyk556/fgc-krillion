// Fight scripts per result, written in terms of the Winner (W) and Loser (L). On a correct
// answer the player's fighter (left) wins; on a miss the opponent does. Times are scene
// milliseconds (they pause during hitstop and stretch in slow motion).
import type { RarityTierId } from "@/lib/game/rules";
import type { MoveName } from "./moves";

export type StageResult = "idle" | "miss" | RarityTierId;
export type SceneResult = Exclude<StageResult, "idle">;

export type Reaction = Extract<MoveName, "hurt" | "knockdown" | "clumsyFall" | "launch" | "juggle" | "wallbounce">;

/** What a connecting strike or projectile does to the other fighter. */
export type HitSpec = {
  react: Reaction;
  /** 1 = light tap ... 4 = super finisher. Scales sparks, hitstop and shake. */
  power: number;
  /** The hit the scene builds to: fires the finisher (callout, result sound). */
  finisher?: boolean;
};

export type SpawnSpec = HitSpec & {
  /** small = special-move projectile; super = the fighter's super (giant projectile or beam). */
  kind: "small" | "super";
  /** Beams only: no target, for beam struggles that end in a clash. */
  noHit?: boolean;
};

export type Fx =
  | { type: "shake"; power: number }
  | { type: "zoom"; zoom: number; ms: number }
  | { type: "install"; who: "W" | "L" }
  | { type: "super"; who: "W" | "L" }
  | { type: "clash"; power: number }
  | { type: "burst"; power: number }
  | { type: "slowmo"; scale: number; ms: number }
  | { type: "end" };

export type Beat =
  | {
      at: number;
      who: "W" | "L" | "both";
      move: MoveName;
      /** Fixed travel distance (world units, + = toward the opponent). */
      travel?: number;
      /** Travel so the fighters end this far apart (split between them for "both"). */
      gap?: number;
      hit?: HitSpec;
      spawn?: SpawnSpec;
    }
  | { at: number; fx: Fx };

export const SCRIPTS: Record<SceneResult, Beat[]> = {
  // Whiff, get countered, eat the floor.
  miss: [
    { at: 0, who: "both", move: "dash", gap: 76 },
    { at: 300, who: "L", move: "heavy" },
    { at: 760, who: "W", move: "heavy", hit: { react: "knockdown", power: 1.4, finisher: true } },
    { at: 2100, fx: { type: "end" } },
  ],

  // Deliberately boring: both throw a punch, one falls over.
  common: [
    { at: 0, who: "both", move: "dash", gap: 66 },
    { at: 320, who: "L", move: "jab" },
    { at: 330, who: "W", move: "jab", hit: { react: "clumsyFall", power: 0.8, finisher: true } },
    { at: 2000, fx: { type: "end" } },
  ],

  uncommon: [
    { at: 0, who: "both", move: "dash", gap: 64 },
    { at: 280, who: "W", move: "jab", hit: { react: "hurt", power: 1 } },
    { at: 560, who: "W", move: "kick", hit: { react: "hurt", power: 1.2 } },
    { at: 860, who: "W", move: "dash", gap: 66 },
    { at: 1130, who: "W", move: "heavy", hit: { react: "knockdown", power: 1.6, finisher: true } },
    { at: 1150, fx: { type: "zoom", zoom: 1.1, ms: 450 } },
    { at: 2500, fx: { type: "end" } },
  ],

  rare: [
    { at: 0, who: "both", move: "dash", gap: 62 },
    { at: 260, who: "W", move: "jab", hit: { react: "hurt", power: 1 } },
    { at: 480, who: "W", move: "heavy", hit: { react: "hurt", power: 1.4 } },
    { at: 780, who: "W", move: "dash", gap: 60 },
    { at: 1050, who: "W", move: "uppercut", hit: { react: "launch", power: 1.9 } },
    { at: 1060, fx: { type: "zoom", zoom: 1.18, ms: 700 } },
    { at: 1420, who: "W", move: "projectile", spawn: { kind: "small", react: "juggle", power: 2.2, finisher: true } },
    { at: 3200, fx: { type: "end" } },
  ],

  epic: [
    { at: 0, fx: { type: "install", who: "W" } },
    { at: 1000, who: "both", move: "dash", gap: 62 },
    { at: 1280, who: "W", move: "jab", hit: { react: "hurt", power: 1.2 } },
    { at: 1460, who: "W", move: "kick", hit: { react: "hurt", power: 1.4 } },
    { at: 1700, who: "W", move: "heavy", hit: { react: "wallbounce", power: 2.2 } },
    { at: 1710, fx: { type: "zoom", zoom: 1.15, ms: 600 } },
    { at: 2650, fx: { type: "super", who: "W" } },
    { at: 2650, who: "W", move: "superCharge", spawn: { kind: "super", react: "knockdown", power: 3.2, finisher: true } },
    { at: 4900, fx: { type: "end" } },
  ],

  // The full show: clash, double install, beam struggle, air combo, slow-mo super finish.
  champ: [
    { at: 0, who: "both", move: "dash", gap: 74 },
    { at: 300, who: "both", move: "heavy" },
    { at: 510, fx: { type: "clash", power: 2.5 } },
    { at: 1050, fx: { type: "install", who: "L" } },
    { at: 1900, fx: { type: "install", who: "W" } },
    { at: 2750, who: "both", move: "dash", gap: 230 },
    { at: 3050, fx: { type: "super", who: "W" } },
    { at: 3050, who: "both", move: "superCharge", spawn: { kind: "super", react: "hurt", power: 2, noHit: true } },
    { at: 4480, fx: { type: "burst", power: 2.6 } },
    { at: 4800, who: "both", move: "dash", gap: 62 },
    { at: 5080, who: "W", move: "jab", hit: { react: "hurt", power: 1.3 } },
    { at: 5260, who: "W", move: "kick", hit: { react: "hurt", power: 1.5 } },
    { at: 5460, who: "W", move: "dash", gap: 58 },
    { at: 5700, who: "W", move: "uppercut", hit: { react: "launch", power: 2.2 } },
    { at: 5710, fx: { type: "zoom", zoom: 1.22, ms: 900 } },
    { at: 5990, who: "W", move: "superJump", travel: 20 },
    { at: 6330, who: "W", move: "airKick", hit: { react: "juggle", power: 2.4 } },
    { at: 7100, fx: { type: "super", who: "W" } },
    { at: 7100, who: "W", move: "superCharge", spawn: { kind: "super", react: "knockdown", power: 4, finisher: true } },
    { at: 9700, fx: { type: "end" } },
  ],
};

/** How long each scene runs (scene ms, excluding hitstop and slow motion), for UI timing estimates. */
export function sceneLength(result: SceneResult): number {
  const script = SCRIPTS[result];
  return script[script.length - 1].at;
}
