// Canvas drawing for fighters, projectiles, beams, the stage floor and the super cut-in.
// Fighters are drawn in their local space (x forward, y down, floor at 0) after the caller
// translates to their world position and mirrors for facing.
import { ELEMENTS, type FighterDef } from "./fighters";
import { SEG, type Joints, type Pt } from "./skeleton";

const INK = "#05080f";

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const norm = (v: Pt): Pt => {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
};

function polyline(ctx: CanvasRenderingContext2D, pts: Pt[], width: number, color: string, outline = true): void {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
  if (outline) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = width + 4;
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function circle(ctx: CanvasRenderingContext2D, p: Pt, r: number, fill: string, outline = true): void {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

/** The body as fat strokes in one colour: auras, afterimages, hit flashes. */
export function drawSilhouette(ctx: CanvasRenderingContext2D, j: Joints, color: string, extra: number): void {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  for (const [pts, w] of [
    [[j.hip, j.bKn, j.bFo], 12],
    [[j.hip, j.fKn, j.fFo], 12],
    [[j.hip, j.neck], 26],
    [[j.bSh, j.bEl, j.bHa], 10],
    [[j.fSh, j.fEl, j.fHa], 10],
  ] as [Pt[], number][]) {
    ctx.lineWidth = w + extra;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(j.head.x, j.head.y, SEG.headR + extra / 2, 0, Math.PI * 2);
  ctx.fill();
}

export type FighterLook = {
  def: FighterDef;
  joints: Joints;
  installed: boolean;
  /** 0–1 white hit flash. */
  flash: number;
  /** Scene clock (ms), for hair/headband sway and flicker. */
  time: number;
  /** Height above the floor, to fade the ground shadow. */
  air: number;
};

export function drawFighter(ctx: CanvasRenderingContext2D, f: FighterLook): void {
  const { def, joints: j, time } = f;
  const el = ELEMENTS[def.element];
  const up = norm(sub(j.neck, j.hip));
  const fwd: Pt = { x: -up.y, y: up.x };
  const sway = Math.sin(time / 160) * 3;

  // Ground shadow
  ctx.globalAlpha = 0.4 * Math.max(0, 1 - f.air / 220);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(j.hip.x, 0, 36, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Backlight rim so dark outfits still read against the dark stage
  ctx.globalAlpha = 0.22;
  drawSilhouette(ctx, j, "#93a6c6", 7);
  ctx.globalAlpha = 1;

  // Install aura: flickering additive outline
  if (f.installed) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.22 + 0.08 * Math.sin(time / 50);
    drawSilhouette(ctx, j, el.glow, 16 + 4 * Math.sin(time / 70));
    ctx.globalAlpha = 0.18;
    drawSilhouette(ctx, j, el.core, 6);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  // Coat tail, behind everything
  if (def.look.coat) {
    const back: Pt = { x: -fwd.x, y: -fwd.y };
    const down: Pt = { x: -up.x, y: -up.y };
    const flap = Math.sin(time / 210) * 6;
    ctx.beginPath();
    ctx.moveTo(j.bSh.x + back.x * 12, j.bSh.y + back.y * 12);
    ctx.lineTo(j.hip.x + back.x * 14, j.hip.y + back.y * 14);
    ctx.lineTo(j.hip.x + back.x * (26 + flap) + down.x * 44, j.hip.y + back.y * (26 + flap) + down.y * 44);
    ctx.lineTo(j.hip.x + fwd.x * 2 + down.x * 40, j.hip.y + fwd.y * 2 + down.y * 40);
    ctx.lineTo(j.hip.x + fwd.x * 8, j.hip.y + fwd.y * 8);
    ctx.closePath();
    ctx.fillStyle = def.topShade;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Back limbs (shaded)
  polyline(ctx, [j.hip, j.bKn, j.bFo], 12, def.bottomShade);
  footAt(ctx, j.bKn, j.bFo, INK);
  polyline(ctx, [j.bSh, j.bEl, j.bHa], 10, def.topShade);
  if (def.look.bareForearms) polyline(ctx, [j.bEl, j.bHa], 8, shade(def.skin), false);
  circle(ctx, j.bHa, 5.5, shade(def.skin));

  // Torso
  const perp = fwd;
  const sh = { x: (j.fSh.x + j.bSh.x) / 2, y: (j.fSh.y + j.bSh.y) / 2 };
  ctx.beginPath();
  ctx.moveTo(j.hip.x + perp.x * 11, j.hip.y + perp.y * 11);
  ctx.lineTo(sh.x + perp.x * 15, sh.y + perp.y * 15);
  ctx.lineTo(sh.x - perp.x * 15, sh.y - perp.y * 15);
  ctx.lineTo(j.hip.x - perp.x * 11, j.hip.y - perp.y * 11);
  ctx.closePath();
  ctx.fillStyle = def.top;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  if (def.look.belt) {
    const b = { x: j.hip.x + up.x * 7, y: j.hip.y + up.y * 7 };
    polyline(ctx, [{ x: b.x + perp.x * 12, y: b.y + perp.y * 12 }, { x: b.x - perp.x * 12, y: b.y - perp.y * 12 }], 5, def.look.belt, false);
    polyline(ctx, [b, { x: b.x - perp.x * 4 - up.x * 14, y: b.y - perp.y * 4 - up.y * 14 }], 3, def.look.belt, false);
  }
  if (def.look.bareForearms) {
    // Gi lapel
    ctx.strokeStyle = def.topShade;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(j.neck.x - perp.x * 6, j.neck.y - perp.y * 6);
    ctx.lineTo(j.hip.x + up.x * 12 + perp.x * 6, j.hip.y + up.y * 12 + perp.y * 6);
    ctx.stroke();
  }

  drawHead(ctx, f, sway);

  // Front leg and arm
  polyline(ctx, [j.hip, j.fKn, j.fFo], 12, def.bottom);
  footAt(ctx, j.fKn, j.fFo, INK);
  polyline(ctx, [j.fSh, j.fEl, j.fHa], 10, def.top);
  if (def.look.bareForearms) polyline(ctx, [j.fEl, j.fHa], 8, def.skin, false);
  if (def.look.wristbands) {
    const d = norm(sub(j.fHa, j.fEl));
    polyline(ctx, [{ x: j.fHa.x - d.x * 9, y: j.fHa.y - d.y * 9 }, { x: j.fHa.x - d.x * 3, y: j.fHa.y - d.y * 3 }], 10, def.look.wristbands, false);
  }
  if (def.look.weapon) drawSword(ctx, j, f.installed, el.glow);
  circle(ctx, j.fHa, 5.5, def.skin);

  if (f.flash > 0) {
    ctx.globalAlpha = Math.min(1, f.flash) * 0.85;
    drawSilhouette(ctx, j, "#ffffff", 0);
    ctx.globalAlpha = 1;
  }
}

function shade(hex: string): string {
  // Darken a #rrggbb colour by ~25% for back limbs.
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * 0.75);
  const g = Math.round(((n >> 8) & 255) * 0.75);
  const b = Math.round((n & 255) * 0.75);
  return `rgb(${r} ${g} ${b})`;
}

function footAt(ctx: CanvasRenderingContext2D, knee: Pt, foot: Pt, color: string): void {
  const d = norm(sub(foot, knee));
  const toe: Pt = { x: foot.x + d.y * 11, y: foot.y - d.x * 11 };
  polyline(ctx, [foot, toe], 7, color, false);
}

function drawSword(ctx: CanvasRenderingContext2D, j: Joints, lit: boolean, glow: string): void {
  if (lit) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.5;
    polyline(ctx, [j.wBase, j.wTip], 14, glow, false);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }
  polyline(ctx, [j.wBase, j.wTip], 6, "#cbd5e1");
  polyline(ctx, [j.fHa, j.wTip], 2, "#f8fafc", false);
  const d = norm(sub(j.wTip, j.wBase));
  const g = { x: j.fHa.x + d.x * 6, y: j.fHa.y + d.y * 6 };
  polyline(ctx, [{ x: g.x - d.y * 8, y: g.y + d.x * 8 }, { x: g.x + d.y * 8, y: g.y - d.x * 8 }], 4, "#57534e");
}

function drawHead(ctx: CanvasRenderingContext2D, f: FighterLook, sway: number): void {
  const { def, joints: j } = f;
  const el = ELEMENTS[def.element];
  const up = norm(sub(j.head, j.neck));
  const fwd: Pt = { x: -up.y, y: up.x };
  // Head-local point: px forward, py down.
  const at = (px: number, py: number): Pt => ({
    x: j.head.x + fwd.x * px - up.x * py,
    y: j.head.y + fwd.y * px - up.y * py,
  });
  // Point on a circle around the head; theta 0 = face, PI/2 = crown, PI = back of head.
  const ring = (theta: number, r: number): Pt => at(Math.cos(theta) * r, -Math.sin(theta) * r);
  const hair = f.installed && def.installHair ? def.installHair : def.hair;
  const R = SEG.headR;

  // Hair behind the head
  if (def.look.hair === "pony") {
    polyline(ctx, [at(-10, -6), at(-24, 2 + sway), at(-34, 16 + sway * 1.5)], 9, hair);
  }
  if (def.look.hair === "spikes" || def.look.hair === "flare") {
    const flare = def.look.hair === "flare";
    const n = flare ? 7 : 5;
    const len = flare ? (f.installed ? 26 : 19) : 13;
    if (flare && f.installed) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.35;
      circle(ctx, at(-2, -10), R + 16 + Math.sin(f.time / 60) * 2, el.glow, false);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = hair;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      // Fan of spikes from the brow, over the crown, to the back of the head.
      const theta = 0.55 + (i / (n - 1)) * 2.5;
      const base1 = ring(theta - 0.24, R);
      const base2 = ring(theta + 0.24, R);
      const tip = ring(theta + 0.18, R + len * (i === 0 ? 0.6 : 1));
      ctx.moveTo(base1.x, base1.y);
      ctx.lineTo(tip.x, tip.y + (i === n - 1 ? sway : 0));
      ctx.lineTo(base2.x, base2.y);
    }
    ctx.fill();
    ctx.stroke();
  }

  // Head
  circle(ctx, j.head, R, def.skin);

  // Hair cap: the crown and back of the head, from the brow round to behind the ear.
  ctx.beginPath();
  for (let i = 0; i <= 10; i++) {
    const p = ring(0.6 + (i / 10) * 2.9, R + 1);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = hair;
  ctx.fill();

  // Eye
  const eye = at(6.5, -1);
  if (def.look.horns && f.installed) {
    ctx.globalCompositeOperation = "lighter";
    circle(ctx, eye, 4.5, el.glow, false);
    ctx.globalCompositeOperation = "source-over";
    circle(ctx, eye, 1.8, "#ffffff", false);
  } else {
    circle(ctx, eye, 1.6, INK, false);
  }

  // Horns
  if (def.look.horns) {
    ctx.fillStyle = "#e7e5e4";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    for (const [bx, tx, ty] of [
      [3, 9, -24],
      [-5, -4, -25],
    ] as const) {
      const b1 = at(bx - 3, -R + 3);
      const b2 = at(bx + 3, -R + 2);
      const tip = at(tx, ty);
      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y);
      ctx.quadraticCurveTo(at(bx - 2, -R - 8).x, at(bx - 2, -R - 8).y, tip.x, tip.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Headband with trailing tails
  if (def.look.headband) {
    polyline(ctx, [at(-R + 1, -5), at(R - 1, -7)], 4, def.look.headband, false);
    polyline(ctx, [at(-R + 1, -5), at(-R - 12, -1 + sway), at(-R - 22, 4 + sway * 1.6)], 3.5, def.look.headband);
    polyline(ctx, [at(-R + 1, -4), at(-R - 10, 6 + sway), at(-R - 17, 13 + sway * 1.4)], 3, def.look.headband);
  }
}

export type ProjectileLook = { x: number; y: number; r: number; element: FighterDef["element"]; time: number; vx: number };

export function drawProjectile(ctx: CanvasRenderingContext2D, p: ProjectileLook): void {
  const el = ELEMENTS[p.element];
  const pulse = 1 + Math.sin(p.time / 40) * 0.08;
  ctx.globalCompositeOperation = "lighter";
  // Comet tail
  const dir = Math.sign(p.vx) || 1;
  const grad = ctx.createLinearGradient(p.x, p.y, p.x - dir * p.r * 5, p.y);
  grad.addColorStop(0, el.glow);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - p.r * 0.9);
  ctx.lineTo(p.x - dir * p.r * 5, p.y);
  ctx.lineTo(p.x, p.y + p.r * 0.9);
  ctx.closePath();
  ctx.fill();
  for (const [k, a, c] of [
    [2.2, 0.18, el.glow],
    [1.4, 0.45, el.glow],
    [0.85, 0.9, el.core],
  ] as const) {
    ctx.globalAlpha = a;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * k * pulse, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
}

export type BeamLook = { x0: number; y: number; len: number; dir: 1 | -1; width: number; element: FighterDef["element"]; time: number; fade: number };

export function drawBeam(ctx: CanvasRenderingContext2D, b: BeamLook): void {
  if (b.len <= 0) return;
  const el = ELEMENTS[b.element];
  const flicker = 1 + Math.sin(b.time / 25) * 0.1 + (Math.random() - 0.5) * 0.08;
  const x1 = b.x0 + b.dir * b.len;
  ctx.globalCompositeOperation = "lighter";
  for (const [k, a, c] of [
    [2.4, 0.15, el.glow],
    [1.5, 0.4, el.glow],
    [0.7, 0.95, el.core],
  ] as const) {
    const h = b.width * k * flicker;
    ctx.globalAlpha = a * b.fade;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(b.x0, b.y - h * 0.35);
    ctx.lineTo(x1, b.y - h / 2);
    ctx.arc(x1, b.y, h / 2, -Math.PI / 2, Math.PI / 2, b.dir < 0);
    ctx.lineTo(b.x0, b.y + h * 0.35);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
}

/** Floor glow, horizon line and perspective grid, in screen space. */
export function drawStage(ctx: CanvasRenderingContext2D, w: number, h: number, floorY: number, camX: number): void {
  const floor = ctx.createLinearGradient(0, floorY, 0, h);
  floor.addColorStop(0, "rgba(34, 211, 238, 0.10)");
  floor.addColorStop(1, "rgba(5, 8, 15, 0)");
  ctx.fillStyle = floor;
  ctx.fillRect(0, floorY, w, h - floorY);

  const line = ctx.createLinearGradient(0, 0, w, 0);
  line.addColorStop(0, "rgba(34, 211, 238, 0)");
  line.addColorStop(0.5, "rgba(34, 211, 238, 0.55)");
  line.addColorStop(1, "rgba(34, 211, 238, 0)");
  ctx.fillStyle = line;
  ctx.fillRect(0, floorY - 1, w, 2);

  const vx = w / 2 - camX * 0.3;
  const vy = floorY - h * 0.7;
  ctx.strokeStyle = "rgba(147, 166, 198, 0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -12; i <= 12; i++) {
    const bx = w / 2 + i * (w / 9) - camX * 0.6;
    const t = (floorY - vy) / (h - vy);
    ctx.moveTo(vx + (bx - vx) * t, floorY);
    ctx.lineTo(bx, h);
  }
  ctx.stroke();
}

export type CutIn = { label: string; name: string; color: string; t: number; dur: number };

/** A slanted banner with the move name, sliding across for installs and supers. */
export function drawCutIn(ctx: CanvasRenderingContext2D, w: number, h: number, c: CutIn, font: string): void {
  const p = Math.min(1, c.t / c.dur);
  const inK = 1 - Math.pow(1 - Math.min(1, p / 0.18), 3);
  const outK = p > 0.82 ? Math.pow((p - 0.82) / 0.18, 2) : 0;
  const offset = (1 - inK) * -w + outK * w;
  const s = Math.min(1, w / 700);
  const cy = h * 0.38;
  const bandH = 96 * s;

  ctx.save();
  ctx.translate(offset, 0);
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = c.color;
  ctx.beginPath();
  ctx.moveTo(-40, cy - bandH / 2 + 22 * s);
  ctx.lineTo(w + 40, cy - bandH / 2 - 22 * s);
  ctx.lineTo(w + 40, cy + bandH / 2 - 22 * s);
  ctx.lineTo(-40, cy + bandH / 2 + 22 * s);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = INK;
  ctx.fillRect(-40, cy - bandH / 2 + 22 * s - 6, w + 80, 4);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `italic 700 ${Math.round(54 * s)}px ${font}`;
  ctx.fillStyle = INK;
  ctx.fillText(c.label.toUpperCase(), w / 2 + 4, cy + 4);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(c.label.toUpperCase(), w / 2, cy);
  ctx.font = `700 ${Math.round(14 * s)}px ${font}`;
  ctx.fillStyle = INK;
  ctx.fillText(c.name.toUpperCase(), w / 2, cy + bandH / 2 - 4 * s);
  ctx.restore();
}
