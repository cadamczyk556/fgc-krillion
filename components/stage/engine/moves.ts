// Keyframed moves. Each key sets some pose fields (the rest carry over from the previous key)
// and `m`, the fraction of the move's travel distance covered by that time. Key 0 is always
// the pose the fighter was in when the move started, so moves blend into each other.
import { STANCE, lerpPose, type JointName, type Pose } from "./skeleton";

export type Ease = "lin" | "in" | "out" | "inOut";

export type MoveName =
  | "dash"
  | "walk"
  | "jab"
  | "heavy"
  | "slash"
  | "kick"
  | "uppercut"
  | "projectile"
  | "install"
  | "superCharge"
  | "hurt"
  | "knockdown"
  | "clumsyFall"
  | "launch"
  | "juggle"
  | "wallbounce"
  | "getUp"
  | "superJump"
  | "airKick"
  | "victory";

export type Key = { t: number; p?: Partial<Pose>; m?: number; ease?: Ease };

export type MoveDef = {
  dur: number;
  keys: Key[];
  /** Keep the last pose when finished (knockdowns) instead of returning to idle. */
  hold?: boolean;
  /** Default travel in world units (negative = backward). Beats can override it. */
  travel?: number;
  /** When the strike's active frame lands, and which limb carries it. */
  hit?: { t: number; limb: JointName };
  /** When a projectile/beam leaves the fighter, and from which limb. */
  spawn?: { t: number; limb: JointName };
  /** Moments that kick up effects: hitting the wall, landing. */
  marks?: { t: number; kind: "wall" | "land" }[];
  /** Big, fast moves play a whoosh when they start. */
  whoosh?: boolean;
};

/** Lying on the back after a knockdown: body flat, arms flopped past the head. */
const LYING: Partial<Pose> = {
  y: 0, rot: 1.62, torso: 0, head: 0.2, fs: 2.6, fe: 0.3, bs: 2.2, be: 0.5, fh: 0.3, fk: -0.1, bh: 0.1, bk: -0.3,
};

export const MOVES: Record<MoveName, MoveDef> = {
  dash: {
    dur: 260,
    travel: 100,
    whoosh: true,
    keys: [
      { t: 90, p: { torso: 0.55, fh: 0.95, fk: -1.15, bh: -0.95, bk: -0.2, fs: 0.75, bs: 0.35 }, m: 0.35, ease: "in" },
      { t: 260, p: STANCE, m: 1, ease: "out" },
    ],
  },
  walk: {
    dur: 600,
    travel: 40,
    keys: [
      { t: 150, p: { fh: 0.8, fk: -0.45, bh: -0.3, bk: -0.5 }, m: 0.25 },
      { t: 300, p: { fh: 0.3, fk: -0.8, bh: -0.75, bk: 0.25 }, m: 0.5 },
      { t: 450, p: { fh: 0.8, fk: -0.45, bh: -0.3, bk: -0.5 }, m: 0.75 },
      { t: 600, p: STANCE, m: 1 },
    ],
  },
  jab: {
    dur: 260,
    hit: { t: 70, limb: "fHa" },
    keys: [
      { t: 70, p: { fs: 1.42, fe: 0.1, torso: 0.3, head: -0.1, fh: 0.6 }, ease: "out" },
      { t: 140, p: {} },
      { t: 260, p: STANCE, ease: "inOut" },
    ],
  },
  heavy: {
    dur: 480,
    hit: { t: 210, limb: "bHa" },
    keys: [
      { t: 110, p: { bs: 0.1, be: 2.3, torso: 0, fs: 1.2, fe: 1.2 }, ease: "out" },
      {
        t: 210,
        p: { bs: 1.5, be: 0.05, torso: 0.5, fh: 0.75, fk: -0.8, bh: -0.7, bk: 0.15, fs: 0.6, fe: 1.9 },
        ease: "out",
      },
      { t: 300, p: {} },
      { t: 480, p: STANCE, ease: "inOut" },
    ],
  },
  slash: {
    dur: 520,
    whoosh: true,
    hit: { t: 220, limb: "wTip" },
    keys: [
      { t: 120, p: { fs: 3.0, fe: 0.5, torso: -0.15 }, ease: "out" },
      { t: 220, p: { fs: 0.7, fe: 0.1, torso: 0.5, fh: 0.8, fk: -0.9 }, ease: "out" },
      { t: 320, p: {} },
      { t: 520, p: STANCE, ease: "inOut" },
    ],
  },
  kick: {
    dur: 460,
    hit: { t: 200, limb: "fFo" },
    keys: [
      { t: 110, p: { fh: 1.5, fk: -2.1, torso: -0.05, bh: -0.2, bk: 0.1 }, ease: "out" },
      { t: 200, p: { fh: 1.62, fk: -0.05, torso: -0.3, fs: 0.6, bs: 0.2 }, ease: "out" },
      { t: 300, p: {} },
      { t: 460, p: STANCE, ease: "inOut" },
    ],
  },
  uppercut: {
    dur: 620,
    travel: 30,
    whoosh: true,
    hit: { t: 230, limb: "fHa" },
    marks: [{ t: 610, kind: "land" }],
    keys: [
      { t: 110, p: { torso: 0.55, fs: 0.25, fe: 2.2, fh: 0.95, fk: -1.6, bh: -0.4, bk: -0.6 }, ease: "out" },
      {
        t: 230,
        p: { y: 70, torso: -0.15, fs: 2.95, fe: 0.15, fh: 0.5, fk: -0.9, bh: -0.1, bk: -0.4, head: -0.3 },
        m: 0.6,
        ease: "out",
      },
      { t: 380, p: { y: 82 }, m: 0.8 },
      { t: 620, p: STANCE, m: 1, ease: "in" },
    ],
  },
  projectile: {
    dur: 640,
    spawn: { t: 270, limb: "fHa" },
    keys: [
      { t: 160, p: { torso: -0.1, fs: -0.5, fe: 1.4, bs: -0.4, be: 1.5, fh: 0.7, fk: -0.9 }, ease: "out" },
      {
        t: 270,
        p: { torso: 0.4, fs: 1.5, fe: 0.05, bs: 1.4, be: 0.15, fh: 0.75, fk: -0.8, bh: -0.7, bk: 0.15 },
        ease: "out",
      },
      { t: 450, p: {} },
      { t: 640, p: STANCE, ease: "inOut" },
    ],
  },
  install: {
    dur: 950,
    keys: [
      {
        t: 220,
        p: { torso: -0.25, head: -0.45, fs: -0.5, fe: 2.6, bs: -0.5, be: 2.6, fh: 0.7, fk: -1.0, bh: -0.7, bk: 0.2 },
        ease: "out",
      },
      { t: 700, p: {} },
      { t: 950, p: STANCE, ease: "inOut" },
    ],
  },
  superCharge: {
    dur: 1500,
    spawn: { t: 520, limb: "fHa" },
    keys: [
      {
        t: 350,
        p: { torso: -0.2, fs: -0.9, fe: 1.0, bs: -0.9, be: 1.0, fh: 0.8, fk: -1.1, bh: -0.8, bk: 0.25 },
        ease: "out",
      },
      { t: 520, p: { torso: 0.35, fs: 1.55, fe: 0, bs: 1.5, be: 0.05 }, ease: "out" },
      { t: 1250, p: {} },
      { t: 1500, p: STANCE, ease: "inOut" },
    ],
  },
  hurt: {
    dur: 320,
    travel: -16,
    keys: [
      { t: 50, p: { torso: -0.45, head: -0.5, fs: 0.2, fe: 0.5, bs: 0.1, be: 0.6 }, m: 0.7, ease: "out" },
      { t: 320, p: STANCE, m: 1, ease: "inOut" },
    ],
  },
  knockdown: {
    dur: 700,
    hold: true,
    travel: -80,
    marks: [{ t: 560, kind: "land" }],
    keys: [
      { t: 60, p: { torso: -0.5, head: -0.5, fs: -0.3, fe: 0.4, bs: -0.5, be: 0.3 }, m: 0.15, ease: "out" },
      { t: 330, p: { y: 45, rot: 1.0, fh: 0.6, fk: -0.3, bh: 0.2, bk: -0.2 }, m: 0.75, ease: "out" },
      { t: 560, p: LYING, m: 1, ease: "in" },
      { t: 700, p: {} },
    ],
  },
  clumsyFall: {
    dur: 1150,
    hold: true,
    travel: -30,
    marks: [{ t: 950, kind: "land" }],
    keys: [
      { t: 120, p: { torso: -0.35, head: -0.4 }, m: 0.4, ease: "out" },
      { t: 380, p: { torso: 0.35, head: 0.3, fs: 0.3, fe: 0.3, bs: 0.2, be: 0.3 }, m: 0.5, ease: "inOut" },
      { t: 620, p: { torso: -0.3, rot: 0.25, fs: 2.2, fe: 0.2, bs: 2.4, be: 0.2 }, m: 0.7, ease: "inOut" },
      { t: 950, p: { ...LYING, head: 0.25, fh: 0.5, fk: -0.2, bh: 0.4, bk: -0.1 }, m: 1, ease: "in" },
      { t: 1150, p: {} },
    ],
  },
  launch: {
    dur: 900,
    hold: true,
    travel: -40,
    marks: [{ t: 800, kind: "land" }],
    keys: [
      {
        t: 80,
        p: { y: 60, rot: 0.5, torso: -0.4, head: -0.5, fs: -0.4, fe: 0.5, bs: -0.6, be: 0.4, fh: 0.4, fk: -0.8, bh: 0.1, bk: -0.6 },
        m: 0.3,
        ease: "out",
      },
      { t: 420, p: { y: 150, rot: 1.0 }, m: 0.7, ease: "out" },
      { t: 800, p: LYING, m: 1, ease: "in" },
      { t: 900, p: {} },
    ],
  },
  juggle: {
    dur: 700,
    hold: true,
    travel: -30,
    marks: [{ t: 600, kind: "land" }],
    keys: [
      { t: 90, p: { y: 175, rot: 1.1, torso: -0.3 }, m: 0.4, ease: "out" },
      { t: 600, p: LYING, m: 1, ease: "in" },
      { t: 700, p: {} },
    ],
  },
  wallbounce: {
    dur: 1100,
    hold: true,
    travel: -200,
    marks: [
      { t: 260, kind: "wall" },
      { t: 1000, kind: "land" },
    ],
    keys: [
      { t: 60, p: { torso: -0.5, head: -0.5, y: 20, rot: 0.4 }, m: 0.2 },
      { t: 260, p: { y: 60, rot: 0.9 }, m: 1, ease: "out" },
      { t: 300, p: { rot: -0.3, torso: 0.4 }, m: 0.95 },
      { t: 700, p: { y: 90, rot: 0.6 }, m: 0.6, ease: "out" },
      { t: 1000, p: LYING, m: 0.5, ease: "in" },
      { t: 1100, p: {} },
    ],
  },
  getUp: {
    dur: 650,
    keys: [
      {
        t: 250,
        p: { rot: 0.7, y: 0, torso: 0.3, fs: 1.2, fe: 0.5, bs: 1.0, be: 0.6, fh: 1.2, fk: -2.0, bh: -0.2, bk: -1.0 },
        ease: "out",
      },
      { t: 650, p: STANCE, ease: "inOut" },
    ],
  },
  superJump: {
    dur: 400,
    hold: true,
    travel: 30,
    whoosh: true,
    keys: [
      { t: 100, p: { fh: 0.95, fk: -1.6, bh: -0.4, bk: -0.6, torso: 0.4 }, ease: "out" },
      { t: 400, p: { y: 170, fh: 0.9, fk: -1.8, bh: 0.2, bk: -1.6, torso: 0.1, fs: 1.0, fe: 1.6 }, m: 1, ease: "out" },
    ],
  },
  airKick: {
    dur: 520,
    travel: 30,
    hit: { t: 160, limb: "fFo" },
    marks: [{ t: 510, kind: "land" }],
    keys: [
      { t: 90, p: { y: 175, fh: 1.4, fk: -2.0 }, ease: "out" },
      { t: 160, p: { y: 180, fh: 1.7, fk: 0, torso: -0.35 }, m: 1, ease: "out" },
      { t: 520, p: STANCE, ease: "in" },
    ],
  },
  victory: {
    dur: 800,
    hold: true,
    keys: [
      { t: 300, p: { fs: 2.9, fe: 0.3, torso: -0.1, head: -0.2, bs: 0.4, be: 1.2 }, ease: "out" },
      { t: 800, p: {} },
    ],
  },
};

export type ResolvedKey = { t: number; pose: Pose; m: number; ease: Ease };

/** Expands a move's keys into full poses, starting from the fighter's current pose. */
export function resolveKeys(def: MoveDef, from: Pose): ResolvedKey[] {
  const out: ResolvedKey[] = [{ t: 0, pose: from, m: 0, ease: "lin" }];
  for (const k of def.keys) {
    const prev = out[out.length - 1];
    out.push({ t: k.t, pose: { ...prev.pose, ...k.p }, m: k.m ?? prev.m, ease: k.ease ?? "inOut" });
  }
  return out;
}

export function ease(kind: Ease, t: number): number {
  switch (kind) {
    case "lin":
      return t;
    case "in":
      return t * t * t;
    case "out":
      return 1 - Math.pow(1 - t, 3);
    case "inOut":
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
}

/** Pose and travel fraction at time t (ms) into the move. */
export function sample(keys: ResolvedKey[], t: number): { pose: Pose; m: number } {
  const last = keys[keys.length - 1];
  if (t >= last.t) return { pose: last.pose, m: last.m };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t < b.t) {
      const k = ease(b.ease, (t - a.t) / Math.max(1, b.t - a.t));
      return { pose: lerpPose(a.pose, b.pose, k), m: a.m + (b.m - a.m) * k };
    }
  }
  return { pose: last.pose, m: last.m };
}
