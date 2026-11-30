// The fight stage: two fighters, a scene script, projectiles/beams, particles and a camera.
// Pure TypeScript, no React. The host calls frame() once per animation frame.
//
// Clocks: `sim` is scene time (ms). It stops during hitstop and runs slower in slow motion.
// The camera, banners and overlays use real time.
import { Camera } from "./camera";
import { SCRIPTS, type Beat, type Fx, type HitSpec, type SceneResult, type SpawnSpec, type StageResult } from "./choreography";
import { ELEMENTS, FIGHTERS, type FighterDef, type FighterId } from "./fighters";
import { MOVES, resolveKeys, sample, type MoveDef, type MoveName, type ResolvedKey } from "./moves";
import { Arcs, Particles } from "./particles";
import { drawBeam, drawCutIn, drawFighter, drawProjectile, drawSilhouette, drawStage, type CutIn } from "./render";
import { STANCE, lerpPose, solve, type JointName, type Joints, type Pose, type Pt } from "./skeleton";

export type { StageResult } from "./choreography";
export type StageSfx = "whoosh" | "impact" | "fireball" | "super";

export type StageCallbacks = {
  /** The scene's decisive hit landed (fires once per scene, also on skip). */
  onFinisher?: (result: SceneResult) => void;
  /** The scene is over; the UI can come back. */
  onSceneEnd?: () => void;
  onSfx?: (cue: StageSfx) => void;
};

type MoveInst = {
  name: MoveName;
  def: MoveDef;
  keys: ResolvedKey[];
  start: number;
  x0: number;
  travel: number;
  /** Playback speed (walks home over long distances run slower). */
  rate: number;
  hit?: HitSpec;
  spawn?: SpawnSpec;
  hitDone: boolean;
  spawnDone: boolean;
  marksDone: number;
};

type Fighter = {
  def: FighterDef;
  facing: 1 | -1;
  x: number;
  homeX: number;
  pose: Pose;
  joints: Joints;
  move: MoveInst | null;
  idleFrom: { pose: Pose; start: number } | null;
  installed: boolean;
  flash: number;
  after: { j: Joints; x: number; life: number }[];
  afterClock: number;
};

type Projectile = {
  owner: Fighter;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  spec: SpawnSpec;
  dead: boolean;
};

type Beam = {
  owner: Fighter;
  x0: number;
  y: number;
  len: number;
  width: number;
  life: number;
  max: number;
  spec: SpawnSpec;
  hitDone: boolean;
};

type Scene = {
  result: SceneResult;
  beats: Beat[];
  next: number;
  start: number;
  W: Fighter;
  L: Fighter;
  finished: boolean;
  ended: boolean;
  /** Sim time to stand the loser up, then walk both home. */
  resetAt: number | null;
  phase: "fight" | "getUp" | "walkHome";
};

const FLOOR = 0.9;

function newFighter(def: FighterDef, facing: 1 | -1, homeX: number): Fighter {
  return {
    def, facing, x: homeX, homeX, pose: { ...STANCE }, joints: solve(STANCE), move: null, idleFrom: null,
    installed: false, flash: 0, after: [], afterClock: 0,
  };
}

export class Stage {
  private w = 1;
  private h = 1;
  private scale = 1;
  private floorY = 0;
  private sim = 0;
  private timeScale = 1;
  private slowLeft = 0;
  private stop = 0;
  private flashA = 0;
  private flashColor = "#ffffff";
  private cutin: CutIn | null = null;
  private font = "system-ui, sans-serif";
  private left: Fighter;
  private right: Fighter;
  private scene: Scene | null = null;
  private projectiles: Projectile[] = [];
  private beams: Beam[] = [];
  private parts = new Particles(600);
  private arcs = new Arcs();
  private cam = new Camera();
  private nextFootsie = 2500;

  constructor(
    matchup: [FighterId, FighterId],
    private cb: StageCallbacks = {},
  ) {
    this.left = newFighter(FIGHTERS[matchup[0]], 1, -150);
    this.right = newFighter(FIGHTERS[matchup[1]], -1, 150);
  }

  setFont(font: string): void {
    this.font = font;
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.scale = Math.max(0.55, Math.min(h / 640, w / 560));
    this.floorY = h * FLOOR;
    // Frame the content column on wide screens; stay fully on-screen on phones.
    const home = Math.min(420, Math.max(90, w / 2 / this.scale - 140));
    this.left.homeX = -home;
    this.right.homeX = home;
    if (!this.scene) {
      this.left.x = -home;
      this.right.x = home;
    }
    this.parts.setCap(w < 640 ? 260 : 600);
  }

  setMatchup(ids: [FighterId, FighterId]): void {
    const pairs: [Fighter, FighterId][] = [
      [this.left, ids[0]],
      [this.right, ids[1]],
    ];
    for (const [f, id] of pairs) {
      if (f.def.id === id) continue;
      f.def = FIGHTERS[id];
      f.installed = false;
      f.after = [];
      // Swap in behind a puff of smoke.
      this.parts.dust(f.x, 0, 14, 0.8);
      this.parts.embers(f.x, -70, ELEMENTS[f.def.element].sparks, 12, 60, "mote");
    }
  }

  // ------------------------------------------------------------------ scenes

  play(result: StageResult): void {
    if (result === "idle") {
      this.goIdle();
      return;
    }
    if (this.scene && !this.scene.ended) this.skip();
    this.clearFx();
    for (const f of [this.left, this.right]) {
      f.move = null;
      f.idleFrom = null;
      f.pose = { ...STANCE };
      f.installed = false;
      f.after = [];
      f.x = f.homeX;
    }
    const W = result === "miss" ? this.right : this.left;
    const L = W === this.left ? this.right : this.left;
    this.scene = {
      result, beats: SCRIPTS[result], next: 0, start: this.sim, W, L,
      finished: false, ended: false, resetAt: null, phase: "fight",
    };
  }

  /** Jump to the end: fire the finisher if it hasn't landed, leave the loser down. */
  skip(): void {
    const s = this.scene;
    if (!s || s.ended) return;
    this.fireFinisher(s, false);
    this.clearFx();
    s.W.move = null;
    s.W.idleFrom = { pose: s.W.pose, start: this.sim };
    const def = MOVES.knockdown;
    this.startMove(s.L, "knockdown", { travel: 0 });
    if (s.L.move) s.L.move.start = this.sim - def.dur;
    this.endScene(s);
  }

  private goIdle(): void {
    const s = this.scene;
    if (s && !s.ended) this.skip();
    if (this.scene) this.beginGetUp(this.scene);
  }

  private clearFx(): void {
    this.projectiles = [];
    this.beams = [];
    this.stop = 0;
    this.cutin = null;
    this.slowLeft = 0;
    this.timeScale = 1;
    this.cam.reset();
  }

  private endScene(s: Scene): void {
    if (s.ended) return;
    s.ended = true;
    s.resetAt = this.sim + 900;
    this.cb.onSceneEnd?.();
  }

  private beginGetUp(s: Scene): void {
    if (s.phase !== "fight") return;
    s.phase = "getUp";
    for (const f of [s.W, s.L]) {
      const lying = f.move?.def.hold && f.pose.rot > 0.8;
      if (lying) this.startMove(f, "getUp", {});
      else if (f.move?.def.hold) {
        f.move = null;
        f.idleFrom = { pose: f.pose, start: this.sim };
      }
      f.installed = false;
    }
    s.resetAt = this.sim + 750;
  }

  private walkHome(s: Scene): void {
    s.phase = "walkHome";
    for (const f of [s.W, s.L]) {
      const travel = (f.homeX - f.x) * f.facing;
      if (Math.abs(travel) < 4) continue;
      this.startMove(f, "walk", { travel });
      if (f.move) f.move.rate = Math.min(1.4, 600 / Math.max(600, Math.abs(travel) * 3.2));
    }
    s.resetAt = this.sim + 1700;
  }

  private fireFinisher(s: Scene, withFx = true): void {
    if (s.finished) return;
    s.finished = true;
    this.cb.onFinisher?.(s.result);
    if (!withFx) return;
    const c = this.center(s.L);
    const el = ELEMENTS[s.W.def.element];
    switch (s.result) {
      case "miss":
        this.cam.shake(4);
        break;
      case "common":
        break;
      case "uncommon":
        this.parts.ring(c.x, c.y, "#ffffff", 10, 70);
        break;
      case "rare":
        this.cam.punch(1.2, 500);
        this.parts.ring(c.x, c.y, el.glow, 14, 120);
        break;
      case "epic":
        this.cam.punch(1.3, 900);
        this.cam.shake(9);
        this.slow(0.4, 500);
        this.flash(el.glow, 0.35);
        this.bigBurst(c, [el.sparks], 1.4);
        break;
      case "champ": {
        const other = ELEMENTS[s.L.def.element];
        this.cam.punch(1.4, 1600);
        this.cam.shake(13);
        this.slow(0.25, 1300);
        this.flash("#ffffff", 0.7);
        this.bigBurst(c, [el.sparks, other.sparks, ["#ffffff"]], 2.4);
        for (let i = 0; i < 6; i++) this.arcs.crackle(c.x, c.y, el.glow, 3, 160);
        break;
      }
    }
  }

  private runBeat(s: Scene, b: Beat): void {
    if ("fx" in b) {
      this.runFx(s, b.fx);
      return;
    }
    const actors = b.who === "both" ? [s.W, s.L] : [b.who === "W" ? s.W : s.L];
    for (const f of actors) {
      const other = f === s.W ? s.L : s.W;
      let travel = b.travel;
      if (b.gap !== undefined) {
        const dist = Math.abs(other.x - f.x);
        travel = b.who === "both" ? (dist - b.gap) / 2 : dist - b.gap;
      }
      this.startMove(f, b.move, { travel, hit: b.hit, spawn: b.spawn });
    }
  }

  private runFx(s: Scene, fx: Fx): void {
    switch (fx.type) {
      case "shake":
        this.cam.shake(fx.power);
        break;
      case "zoom":
        this.cam.punch(fx.zoom, fx.ms);
        break;
      case "slowmo":
        this.slow(fx.scale, fx.ms);
        break;
      case "install": {
        const f = fx.who === "W" ? s.W : s.L;
        this.startMove(f, "install", {});
        this.showCutIn(f, f.def.installName, 900);
        f.installed = true;
        const c = this.center(f);
        const el = ELEMENTS[f.def.element];
        this.parts.ring(c.x, c.y, el.glow, 20, 160, 600);
        this.parts.embers(c.x, c.y, el.sparks, 40, 70, "mote");
        break;
      }
      case "super":
        this.showCutIn(fx.who === "W" ? s.W : s.L, (fx.who === "W" ? s.W : s.L).def.superName, 900);
        break;
      case "clash": {
        const a = this.center(s.W);
        const b = this.center(s.L);
        const p = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 10 };
        this.parts.burst(p.x, p.y, ["#ffffff", "#fde047", ...ELEMENTS[s.W.def.element].sparks], 60, 650 * fx.power * 0.5, 4);
        this.parts.ring(p.x, p.y, "#ffffff", 12, 180);
        this.cam.shake(9);
        this.cam.punch(1.15, 500);
        this.stop = 140;
        this.flash("#ffffff", 0.3);
        this.startMove(s.W, "hurt", { travel: -30 });
        this.startMove(s.L, "hurt", { travel: -30 });
        this.cb.onSfx?.("impact");
        break;
      }
      case "burst": {
        const a = this.center(s.W);
        const b = this.center(s.L);
        const p = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) };
        this.bigBurst(p, [ELEMENTS[s.W.def.element].sparks, ELEMENTS[s.L.def.element].sparks], fx.power);
        this.cam.shake(10);
        this.flash("#ffffff", 0.45);
        this.beams = [];
        this.cb.onSfx?.("impact");
        break;
      }
      case "end":
        this.endScene(s);
        break;
    }
  }

  // ------------------------------------------------------------------ moves & hits

  private startMove(f: Fighter, requested: MoveName, opts: { travel?: number; hit?: HitSpec; spawn?: SpawnSpec }): void {
    const name = f.def.moveMap?.[requested] ?? requested;
    const def = MOVES[name];
    f.move = {
      name, def, keys: resolveKeys(def, f.pose), start: this.sim, x0: f.x,
      travel: opts.travel ?? def.travel ?? 0, rate: 1, hit: opts.hit, spawn: opts.spawn,
      hitDone: false, spawnDone: false, marksDone: 0,
    };
    f.idleFrom = null;
    if (def.whoosh) this.cb.onSfx?.("whoosh");
  }

  private opponent(f: Fighter): Fighter {
    return f === this.left ? this.right : this.left;
  }

  private point(f: Fighter, name: JointName): Pt {
    const j = f.joints[name];
    return { x: f.x + j.x * f.facing, y: j.y };
  }

  /** Mid-torso, where hits and projectiles land. */
  private center(f: Fighter): Pt {
    const j = f.joints;
    return { x: f.x + ((j.hip.x + j.neck.x) / 2) * f.facing, y: (j.hip.y + j.neck.y) / 2 };
  }

  private onStrike(f: Fighter, limb: JointName, spec: HitSpec | undefined): void {
    if (!spec) return;
    const target = this.opponent(f);
    const p = this.point(f, limb);
    this.impact(f, target, p, spec);
  }

  private impact(attacker: Fighter, target: Fighter, p: Pt, spec: HitSpec): void {
    const el = ELEMENTS[attacker.def.element];
    const hot = attacker.installed || spec.power >= 1.8;
    const colors = hot ? el.sparks : ["#ffffff", "#ffe08a", "#ffd166"];
    this.parts.burst(p.x, p.y, colors, Math.round(10 + spec.power * 10), 260 + spec.power * 170, 2 + spec.power);
    if (spec.power >= 1.4) this.parts.ring(p.x, p.y, hot ? el.glow : "#ffffff", 6, 40 + spec.power * 30, 320);
    if (hot) this.parts.embers(p.x, p.y, el.sparks, Math.round(spec.power * 6), 30);
    if (attacker.def.element === "storm" && hot) this.arcs.crackle(p.x, p.y, el.glow, 3, 60 + spec.power * 20);
    this.stop = Math.max(this.stop, 30 + spec.power * 28);
    this.cam.shake(1.5 + spec.power * 2.6);
    target.flash = 1;
    this.startMove(target, spec.react, {});
    this.cb.onSfx?.("impact");
    const s = this.scene;
    if (spec.finisher && s) this.fireFinisher(s);
  }

  private spawn(f: Fighter, limb: JointName, spec: SpawnSpec): void {
    const p = this.point(f, limb);
    const target = this.opponent(f);
    const el = ELEMENTS[f.def.element];
    const kind = spec.kind === "super" ? (spec.noHit ? "beam" : f.def.superKind) : "small";
    this.parts.ring(p.x, p.y, el.glow, 6, kind === "small" ? 40 : 90, 300);
    if (kind === "beam") {
      this.beams.push({
        owner: f, x0: p.x, y: p.y, len: 0, width: spec.power >= 3 ? 46 : 32,
        life: 900, max: 900, spec, hitDone: false,
      });
      this.cam.shake(5);
      this.cb.onSfx?.("super");
      return;
    }
    const speed = kind === "big" ? 760 : 900;
    const c = this.center(target);
    const time = Math.max(0.1, Math.abs(c.x - p.x) / speed);
    this.projectiles.push({
      owner: f, x: p.x, y: p.y, vx: f.facing * speed, vy: (c.y - p.y) / time,
      r: kind === "big" ? 34 : 15, spec, dead: false,
    });
    this.cb.onSfx?.(kind === "big" ? "super" : "fireball");
  }

  /** Install/super banner: slides across while the fight keeps moving underneath it. */
  private showCutIn(f: Fighter, label: string, ms: number): void {
    this.cutin = { label, name: f.def.name, color: ELEMENTS[f.def.element].glow, t: 0, dur: ms };
    this.cb.onSfx?.("super");
  }

  private slow(scale: number, ms: number): void {
    this.timeScale = scale;
    this.slowLeft = ms;
  }

  private flash(color: string, alpha: number): void {
    this.flashColor = color;
    this.flashA = Math.max(this.flashA, alpha);
  }

  private bigBurst(p: Pt, palettes: readonly (readonly string[])[], power: number): void {
    const colors = palettes.flat();
    this.parts.burst(p.x, p.y, colors, Math.round(70 * power), 520 * power, 5);
    this.parts.ring(p.x, p.y, "#ffffff", 16, 220 * power, 700);
    this.parts.ring(p.x, p.y, colors[0], 8, 140 * power, 550);
    this.parts.embers(p.x, p.y, colors, Math.round(30 * power), 120);
  }

  // ------------------------------------------------------------------ update

  private updateFighter(f: Fighter): void {
    const m = f.move;
    if (m) {
      const t = (this.sim - m.start) * m.rate;
      const { pose, m: prog } = sample(m.keys, t);
      f.pose = pose;
      f.x = m.x0 + f.facing * prog * m.travel;
      if (m.def.hit && !m.hitDone && t >= m.def.hit.t) {
        m.hitDone = true;
        f.joints = solve(f.pose);
        this.onStrike(f, m.def.hit.limb, m.hit);
      }
      if (m.def.spawn && m.spawn && !m.spawnDone && t >= m.def.spawn.t) {
        m.spawnDone = true;
        f.joints = solve(f.pose);
        this.spawn(f, m.def.spawn.limb, m.spawn);
      }
      const marks = m.def.marks ?? [];
      while (m.marksDone < marks.length && t >= marks[m.marksDone].t) {
        const mk = marks[m.marksDone++];
        if (mk.kind === "land") this.parts.dust(f.x, 0, 10, 1);
        else {
          this.parts.dust(f.x - f.facing * 30, -60, 16, 1.4);
          this.cam.shake(7);
          this.cb.onSfx?.("impact");
        }
      }
      if (t >= m.def.dur && !m.def.hold) {
        f.move = null;
        f.idleFrom = { pose: f.pose, start: this.sim };
      }
    } else {
      const breathe = Math.sin(this.sim / 420 + f.facing);
      const target: Pose = {
        ...STANCE,
        torso: STANCE.torso + 0.035 * breathe,
        fe: STANCE.fe + 0.07 * breathe,
        be: STANCE.be - 0.06 * breathe,
      };
      if (f.idleFrom) {
        const k = Math.min(1, (this.sim - f.idleFrom.start) / 180);
        f.pose = lerpPose(f.idleFrom.pose, target, 1 - Math.pow(1 - k, 3));
        if (k >= 1) f.idleFrom = null;
      } else {
        f.pose = target;
      }
    }
    f.joints = solve(f.pose);
  }

  private updateEffects(dt: number, realDt: number): void {
    // Install auras and afterimages
    for (const f of [this.left, this.right]) {
      f.flash = Math.max(0, f.flash - realDt / 110);
      if (!f.installed) {
        f.after = [];
        continue;
      }
      const el = ELEMENTS[f.def.element];
      const c = this.center(f);
      if (dt > 0 && Math.random() < 0.6) {
        this.parts.embers(c.x, c.y + 10, el.sparks, 1, 46, f.def.element === "fire" ? "ember" : "mote");
      }
      if (f.def.element === "storm" && Math.random() < 0.12) this.arcs.crackle(c.x, c.y - 20, el.glow, 1, 50);
      if (f.def.afterimages) {
        f.afterClock += dt;
        if (f.afterClock > 55 && f.move) {
          f.afterClock = 0;
          f.after.push({ j: f.joints, x: f.x, life: 260 });
          if (f.after.length > 6) f.after.shift();
        }
        f.after = f.after.filter((a) => (a.life -= realDt) > 0);
      }
    }

    // Projectiles
    const dts = dt / 1000;
    for (const p of this.projectiles) {
      if (p.dead) continue;
      p.x += p.vx * dts;
      p.y += p.vy * dts;
      const el = ELEMENTS[p.owner.def.element];
      if (dt > 0) {
        this.parts.emit({
          kind: p.owner.def.element === "fire" ? "ember" : "mote", x: p.x, y: p.y + (Math.random() - 0.5) * p.r,
          color: el.sparks[Math.floor(Math.random() * el.sparks.length)], vx: -p.vx * 0.15, vy: -30,
          size: p.r * 0.25, max: 300, drag: 0.2,
        });
        if (p.owner.def.element === "storm" && Math.random() < 0.3) this.arcs.crackle(p.x, p.y, el.glow, 1, p.r * 1.8);
      }
      const target = this.opponent(p.owner);
      const c = this.center(target);
      if (!p.spec.noHit && Math.abs(p.x - c.x) < 22 + p.r * 0.5 && Math.abs(p.y - c.y) < 80) {
        p.dead = true;
        this.parts.burst(p.x, p.y, el.sparks, 30, 420, 4);
        this.impact(p.owner, target, { x: p.x, y: p.y }, p.spec);
      }
      if (Math.abs(p.x) > 3000) p.dead = true;
    }
    // Projectile vs projectile
    for (const a of this.projectiles) {
      for (const b of this.projectiles) {
        if (a === b || a.dead || b.dead || a.owner === b.owner) continue;
        if (Math.abs(a.x - b.x) < a.r + b.r && Math.abs(a.y - b.y) < a.r + b.r + 20) {
          a.dead = b.dead = true;
          const p = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          this.bigBurst(p, [ELEMENTS[a.owner.def.element].sparks, ELEMENTS[b.owner.def.element].sparks], 1);
          this.cam.shake(8);
          this.cb.onSfx?.("impact");
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);

    // Beams (and beam struggles)
    for (const b of this.beams) {
      b.life -= dt;
      const dir = b.owner.facing;
      const rival = this.beams.find((o) => o !== b && o.owner !== b.owner && o.life > 0);
      const grow = b.len + 2600 * dts;
      if (rival) {
        const meet = (b.x0 + rival.x0) / 2;
        b.len = Math.min(grow, Math.abs(meet - b.x0));
        if (b.len >= Math.abs(meet - b.x0) - 1 && dt > 0) {
          const y = (b.y + rival.y) / 2;
          this.parts.burst(meet, y, [...ELEMENTS[b.owner.def.element].sparks, "#ffffff"], 3, 420, 3);
          if (Math.random() < 0.25) this.arcs.crackle(meet, y, ELEMENTS[b.owner.def.element].glow, 1, 70);
          this.cam.shake(3);
        }
      } else {
        b.len = Math.min(grow, 2400);
        const target = this.opponent(b.owner);
        const reach = Math.abs(target.x - b.x0) - 20;
        if (!b.hitDone && !b.spec.noHit && b.len >= reach) {
          b.hitDone = true;
          this.impact(b.owner, target, { x: b.x0 + dir * reach, y: b.y }, b.spec);
        }
      }
    }
    this.beams = this.beams.filter((b) => b.life > -250);

    this.parts.update(dt);
    this.arcs.update(dt);
  }

  private footsies(): void {
    if (this.scene || this.sim < this.nextFootsie) return;
    this.nextFootsie = this.sim + 2200 + Math.random() * 2000;
    const f = Math.random() < 0.5 ? this.left : this.right;
    if (f.move) return;
    const offset = (f.x - f.homeX) * f.facing;
    const forward = offset < 10 && Math.random() < 0.6;
    this.startMove(f, "walk", { travel: forward ? 22 : -Math.min(22, Math.max(8, offset)) });
  }

  /** Advance by `realDt` milliseconds and draw. */
  frame(ctx: CanvasRenderingContext2D, realDt: number): void {
    // Real-time timers
    let dt = realDt;
    if (this.cutin) {
      this.cutin.t += realDt;
      if (this.cutin.t >= this.cutin.dur) this.cutin = null;
    }
    if (this.stop > 0) {
      this.stop -= realDt;
      dt = 0;
    } else if (this.slowLeft > 0) {
      this.slowLeft -= realDt;
      dt = realDt * this.timeScale;
      if (this.slowLeft <= 0) this.timeScale = 1;
    }
    this.flashA = Math.max(0, this.flashA - realDt / 380);
    this.sim += dt;

    // Script
    const s = this.scene;
    if (s && dt > 0) {
      while (s.next < s.beats.length && this.sim - s.start >= s.beats[s.next].at) {
        this.runBeat(s, s.beats[s.next++]);
      }
      if (s.ended && s.resetAt !== null && this.sim >= s.resetAt) {
        if (s.phase === "fight") this.beginGetUp(s);
        else if (s.phase === "getUp") this.walkHome(s);
        else this.scene = null;
      }
    }
    this.footsies();
    if (dt > 0) {
      this.updateFighter(this.left);
      this.updateFighter(this.right);
    }
    this.updateEffects(dt, realDt);

    const focus = this.scene && !this.scene.ended
      ? { x: (this.left.x + this.right.x) / 2, y: Math.min(0, Math.min(this.center(this.left).y, this.center(this.right).y) + 90) }
      : { x: 0, y: 0 };
    this.cam.update(realDt, focus.x, focus.y);

    this.draw(ctx);
  }

  // ------------------------------------------------------------------ draw

  private draw(ctx: CanvasRenderingContext2D): void {
    const { w, h } = this;
    ctx.clearRect(0, 0, w, h);
    drawStage(ctx, w, h, this.floorY, this.cam.x * this.scale);

    const z = this.scale * this.cam.zoom;
    ctx.save();
    ctx.translate(w / 2 + this.cam.shakeX - this.cam.x * z, this.floorY + this.cam.shakeY - this.cam.y * z);
    ctx.scale(z, z);

    const drawOne = (f: Fighter) => {
      for (const a of f.after) {
        ctx.save();
        ctx.translate(a.x, 0);
        ctx.scale(f.facing, 1);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = (a.life / 260) * 0.35;
        drawSilhouette(ctx, a.j, ELEMENTS[f.def.element].glow, 0);
        ctx.restore();
      }
      ctx.save();
      ctx.translate(f.x, 0);
      ctx.scale(f.facing, 1);
      ctx.globalAlpha = f.pose.a;
      drawFighter(ctx, { def: f.def, joints: f.joints, installed: f.installed, flash: f.flash, time: this.sim, air: f.pose.y });
      ctx.restore();
    };

    // The fighter being hit is drawn first so the attacker's strikes read on top.
    const order = this.scene?.L === this.left ? [this.left, this.right] : [this.right, this.left];
    for (const f of order) drawOne(f);

    for (const b of this.beams) {
      drawBeam(ctx, {
        x0: b.x0, y: b.y, len: b.len, dir: b.owner.facing, width: b.width, element: b.owner.def.element,
        time: this.sim, fade: Math.max(0, Math.min(1, (b.life + 250) / 250)),
      });
    }
    for (const p of this.projectiles) {
      drawProjectile(ctx, { x: p.x, y: p.y, r: p.r, element: p.owner.def.element, time: this.sim, vx: p.vx });
    }
    this.parts.draw(ctx);
    this.arcs.draw(ctx);
    ctx.restore();

    if (this.cutin) drawCutIn(ctx, w, h, this.cutin, this.font);
    if (this.flashA > 0) {
      ctx.globalAlpha = this.flashA;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }
}
