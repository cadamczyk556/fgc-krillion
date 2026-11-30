// 2D fighter rig: joint angles -> joint positions.
//
// Local space: x points forward (toward the opponent), y points down, the floor is y = 0.
// Limb angles are measured from straight down, positive = rotated forward. The torso angle is
// measured from straight up, positive = leaning forward. Arms hang off the torso, so their
// shoulder angles are relative to it; legs are absolute.

export type Pose = {
  /** Height above the floor (jumps, launches). */
  y: number;
  /** Whole-body rotation around the hip; positive tips the body backward (falls, knockdowns). */
  rot: number;
  torso: number;
  head: number;
  /** Front/back shoulder (relative to the torso) and elbow (relative to the upper arm). */
  fs: number;
  fe: number;
  bs: number;
  be: number;
  /** Front/back hip (absolute) and knee (relative to the thigh). */
  fh: number;
  fk: number;
  bh: number;
  bk: number;
  /** Opacity, for teleports. */
  a: number;
};

export const POSE_KEYS = [
  "y", "rot", "torso", "head", "fs", "fe", "bs", "be", "fh", "fk", "bh", "bk", "a",
] as const satisfies readonly (keyof Pose)[];

/** Fighting stance: guard up, weight centred, both feet planted. */
export const STANCE: Pose = {
  y: 0,
  rot: 0,
  torso: 0.14,
  head: -0.08,
  fs: 0.95,
  fe: 1.65,
  bs: 0.55,
  be: 1.9,
  fh: 0.55,
  fk: -0.75,
  bh: -0.55,
  bk: 0.25,
  a: 1,
};

/** Segment lengths in world units (a standing fighter is ~150 units tall). */
export const SEG = {
  torso: 50,
  neck: 7,
  headR: 13,
  upper: 29,
  fore: 27,
  thigh: 37,
  shin: 37,
  weapon: 62,
} as const;

/** Half-thickness of the thickest limb, so grounded limbs sit on the floor, not in it. */
const LIMB_RADIUS = 6;

export type Pt = { x: number; y: number };

export type Joints = {
  hip: Pt;
  neck: Pt;
  head: Pt;
  fSh: Pt;
  fEl: Pt;
  fHa: Pt;
  bSh: Pt;
  bEl: Pt;
  bHa: Pt;
  fKn: Pt;
  fFo: Pt;
  bKn: Pt;
  bFo: Pt;
  /** Weapon hilt and tip, held in the front hand along the forearm. */
  wBase: Pt;
  wTip: Pt;
};

export type JointName = keyof Joints;

const JOINT_NAMES = Object.keys({
  hip: 0, neck: 0, head: 0, fSh: 0, fEl: 0, fHa: 0, bSh: 0, bEl: 0, bHa: 0,
  fKn: 0, fFo: 0, bKn: 0, bFo: 0, wBase: 0, wTip: 0,
} satisfies Record<JointName, 0>) as JointName[];

/** Joints that rest on the floor when they are the lowest point (not the head or weapon). */
const GROUNDING: JointName[] = ["hip", "neck", "fEl", "fHa", "bEl", "bHa", "fKn", "fFo", "bKn", "bFo"];

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const out = { ...a };
  for (const k of POSE_KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

const dir = (angleFromDown: number, len: number): Pt => ({
  x: Math.sin(angleFromDown) * len,
  y: Math.cos(angleFromDown) * len,
});
const add = (p: Pt, q: Pt): Pt => ({ x: p.x + q.x, y: p.y + q.y });

/** Forward kinematics, then body rotation, then grounding (lowest limb on the floor, minus air height). */
export function solve(p: Pose): Joints {
  const up: Pt = { x: Math.sin(p.torso), y: -Math.cos(p.torso) };
  const hip: Pt = { x: 0, y: 0 };
  const neck: Pt = { x: up.x * SEG.torso, y: up.y * SEG.torso };
  const shoulder: Pt = { x: up.x * (SEG.torso - 7), y: up.y * (SEG.torso - 7) };
  const headAngle = p.torso + p.head;
  const head: Pt = {
    x: neck.x + Math.sin(headAngle) * (SEG.neck + SEG.headR),
    y: neck.y - Math.cos(headAngle) * (SEG.neck + SEG.headR),
  };

  const fSh = add(shoulder, { x: 2, y: 0 });
  const fUpper = p.torso + p.fs;
  const fEl = add(fSh, dir(fUpper, SEG.upper));
  const fHa = add(fEl, dir(fUpper + p.fe, SEG.fore));

  const bSh = add(shoulder, { x: -2, y: 0 });
  const bUpper = p.torso + p.bs;
  const bEl = add(bSh, dir(bUpper, SEG.upper));
  const bHa = add(bEl, dir(bUpper + p.be, SEG.fore));

  const fKn = add(hip, dir(p.fh, SEG.thigh));
  const fFo = add(fKn, dir(p.fh + p.fk, SEG.shin));
  const bKn = add(hip, dir(p.bh, SEG.thigh));
  const bFo = add(bKn, dir(p.bh + p.bk, SEG.shin));

  const wDir = dir(fUpper + p.fe, 1);
  const wBase = add(fHa, { x: -wDir.x * 8, y: -wDir.y * 8 });
  const wTip = add(fHa, { x: wDir.x * SEG.weapon, y: wDir.y * SEG.weapon });

  const j: Joints = { hip, neck, head, fSh, fEl, fHa, bSh, bEl, bHa, fKn, fFo, bKn, bFo, wBase, wTip };

  // Body rotation around the hip (positive rot tips the head backward).
  if (p.rot !== 0) {
    const c = Math.cos(-p.rot);
    const s = Math.sin(-p.rot);
    for (const name of JOINT_NAMES) {
      const q = j[name];
      j[name] = { x: q.x * c - q.y * s, y: q.x * s + q.y * c };
    }
  }

  // Grounding: lift or drop the whole body so its lowest point touches the floor.
  let lowest = j.head.y + SEG.headR - LIMB_RADIUS;
  for (const name of GROUNDING) lowest = Math.max(lowest, j[name].y);
  const shift = -lowest - LIMB_RADIUS - p.y;
  for (const name of JOINT_NAMES) j[name] = { x: j[name].x, y: j[name].y + shift };
  return j;
}
