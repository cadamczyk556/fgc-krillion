// Pooled particles and lightning arcs. World units; time in milliseconds.

export type ParticleKind = "spark" | "ember" | "mote" | "dust" | "ring";

type Particle = {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  /** Velocity kept per second (0.2 = heavy drag, 1 = none). */
  drag: number;
  /** Downward acceleration, units/s². Negative floats upward (embers). */
  grav: number;
  /** Rings: radius gained over the particle's life. */
  grow: number;
};

export type Emit = Partial<Particle> & Pick<Particle, "kind" | "x" | "y" | "color">;

const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];

export class Particles {
  private list: Particle[] = [];

  constructor(private cap: number) {}

  setCap(cap: number): void {
    this.cap = cap;
  }

  emit(e: Emit): void {
    if (this.list.length >= this.cap) this.list.shift();
    const max = e.max ?? 500;
    this.list.push({
      vx: 0, vy: 0, size: 3, drag: 0.1, grav: 0, grow: 0, ...e, max, life: max,
    });
  }

  /** Radial burst of streaking sparks. */
  burst(x: number, y: number, colors: readonly string[], n: number, speed: number, size = 3): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.9);
      this.emit({
        kind: "spark", x, y, color: pick(colors),
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        size: size * (0.6 + Math.random() * 0.8),
        max: 220 + Math.random() * 320, drag: 0.02, grav: 500,
      });
    }
  }

  /** Rising embers / motes, for auras and fire. */
  embers(x: number, y: number, colors: readonly string[], n: number, spread: number, kind: ParticleKind = "ember"): void {
    for (let i = 0; i < n; i++) {
      this.emit({
        kind, x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread * 0.6,
        color: pick(colors), vx: (Math.random() - 0.5) * 40, vy: -60 - Math.random() * 120,
        size: 2 + Math.random() * 4, max: 400 + Math.random() * 500, drag: 0.3, grav: -60,
      });
    }
  }

  dust(x: number, y: number, n: number, power = 1): void {
    for (let i = 0; i < n; i++) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      this.emit({
        kind: "dust", x: x + (Math.random() - 0.5) * 30, y: y - 4, color: "#93a6c6",
        vx: dir * (40 + Math.random() * 140) * power, vy: -20 - Math.random() * 60,
        size: 5 + Math.random() * 8, max: 450 + Math.random() * 400, drag: 0.05, grav: 80,
      });
    }
  }

  ring(x: number, y: number, color: string, size: number, grow: number, max = 450): void {
    this.emit({ kind: "ring", x, y, color, size, grow, max });
  }

  clear(): void {
    this.list = [];
  }

  update(dtMs: number): void {
    if (dtMs <= 0) return;
    const dt = dtMs / 1000;
    const next: Particle[] = [];
    for (const p of this.list) {
      p.life -= dtMs;
      if (p.life <= 0) continue;
      const keep = Math.pow(p.drag, dt);
      p.vx *= keep;
      p.vy *= keep;
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      next.push(p);
    }
    this.list = next;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    // Dust uses normal blending; everything else glows additively.
    for (const p of this.list) {
      if (p.kind !== "dust") continue;
      const k = p.life / p.max;
      ctx.globalAlpha = 0.25 * k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - k * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (const p of this.list) {
      const k = p.life / p.max;
      switch (p.kind) {
        case "spark": {
          ctx.globalAlpha = Math.min(1, k * 1.6);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * k + 0.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
          ctx.stroke();
          break;
        }
        case "ember":
        case "mote": {
          const r = p.size * (p.kind === "ember" ? k : 0.6 + 0.4 * k);
          ctx.globalAlpha = 0.25 * k;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 2.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.9 * k;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case "ring": {
          ctx.globalAlpha = 0.85 * k;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2 + 6 * k;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size + (1 - k) * p.grow, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case "dust":
          break;
      }
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }
}

type Arc = { x1: number; y1: number; x2: number; y2: number; life: number; max: number; color: string; width: number };

/** Jagged lightning, re-randomised every frame so it crackles. */
export class Arcs {
  private list: Arc[] = [];

  add(x1: number, y1: number, x2: number, y2: number, color: string, max = 160, width = 2.5): void {
    if (this.list.length > 60) this.list.shift();
    this.list.push({ x1, y1, x2, y2, color, life: max, max, width });
  }

  /** A few short arcs crackling out from a point. */
  crackle(x: number, y: number, color: string, n: number, reach: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = reach * (0.5 + Math.random() * 0.7);
      this.add(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, color, 90 + Math.random() * 120, 1.5 + Math.random() * 2);
    }
  }

  clear(): void {
    this.list = [];
  }

  update(dtMs: number): void {
    if (dtMs <= 0) return;
    this.list = this.list.filter((a) => (a.life -= dtMs) > 0);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.globalCompositeOperation = "lighter";
    ctx.lineJoin = "round";
    for (const a of this.list) {
      const k = a.life / a.max;
      const segs = 7;
      const dx = a.x2 - a.x1;
      const dy = a.y2 - a.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const pts: [number, number][] = [[a.x1, a.y1]];
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const off = (Math.random() - 0.5) * len * 0.28;
        pts.push([a.x1 + dx * t + nx * off, a.y1 + dy * t + ny * off]);
      }
      pts.push([a.x2, a.y2]);
      for (const [w, alpha, color] of [
        [a.width * 3.5, 0.25, a.color],
        [a.width, 0.95, "#ffffff"],
      ] as const) {
        ctx.globalAlpha = alpha * k;
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y);
        ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }
}
