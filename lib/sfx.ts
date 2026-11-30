// Browser-only arcade sound engine, zero dependencies and zero audio files by default.
//
// SSR safety: nothing in this module touches `window`, `navigator` or `AudioContext` at
// import time. Every entry point bails out when `typeof window === "undefined"`, and the
// AudioContext is only created after the user's first gesture (pointer or key), so browsers
// never see a blocked autoplay context. Server code may import the pure `CUES` constant.
//
// Optional: drop a clip named after a cue or announcer-line id into public/sfx/ and it
// replaces the synth for that id (auto-detected by lib/sfx-manifest.ts, see its README).

export const CUES = ["coin", "whoosh", "impact", "lockIn", "whiff", "splash", "blip", "fireball"] as const;
export type Cue = (typeof CUES)[number];
export type ImpactKind = "rare" | "epic" | "krillion";

// ---------- mute state (shared external store) ----------

const MUTE_KEY = "fgc-krillion:muted";
const muteListeners = new Set<() => void>();
let mutedCache: boolean | null = null;

export function isMuted(): boolean {
  if (mutedCache === null) {
    try {
      mutedCache = window.localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      mutedCache = false;
    }
  }
  return mutedCache;
}

export function setMuted(muted: boolean): void {
  mutedCache = muted;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // Not persisted; still applies for this page.
  }
  // Ramp the master bus so anything already ringing is cut too.
  if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.015);
  muteListeners.forEach((l) => l());
}

export function subscribeMuted(listener: () => void): () => void {
  muteListeners.add(listener);
  return () => muteListeners.delete(listener);
}

// ---------- gesture-gated audio context ----------

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let userActivated = false;
let gestureListenersAttached = false;

function hasUserActivation(): boolean {
  if (userActivated) return true;
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return ua?.hasBeenActive === true;
}

function onFirstGesture() {
  userActivated = true;
  const c = getCtx();
  if (c?.state === "suspended") void c.resume();
  preloadClips();
}

function attachGestureListeners() {
  if (gestureListenersAttached) return;
  gestureListenersAttached = true;
  window.addEventListener("pointerdown", onFirstGesture, { once: true, capture: true });
  window.addEventListener("keydown", onFirstGesture, { once: true, capture: true });
}

/** Returns the shared context, or null on the server / before the first user gesture. */
function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  attachGestureListeners();
  if (!ctx) {
    if (!hasUserActivation()) return null;
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // master gain → compressor → speakers, so layered hits punch without clipping.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 8;
    comp.ratio.value = 6;
    comp.attack.value = 0.002;
    comp.release.value = 0.12;
    master = ctx.createGain();
    master.gain.value = isMuted() ? 0 : 1;
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === "suspended" && hasUserActivation()) void ctx.resume();
  return ctx;
}

/** Call from a click/keypress handler: marks the gesture and wakes the context. */
export function unlockAudio(): void {
  if (typeof window === "undefined") return;
  userActivated = true;
  getCtx();
  preloadClips();
}

// ---------- optional user-supplied clips ----------

let clipUrls: Record<string, string> = {};
const buffers = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<AudioBuffer | null>>();

/** Registers the clips found in public/sfx/ (id → URL). Called once by <SfxClips>. */
export function registerClips(urls: Record<string, string>): void {
  clipUrls = urls;
}

export function hasClip(id: string): boolean {
  return id in clipUrls;
}

function loadClip(id: string): Promise<AudioBuffer | null> {
  const cached = buffers.get(id);
  if (cached) return Promise.resolve(cached);
  const inFlight = loading.get(id);
  if (inFlight) return inFlight;

  const url = clipUrls[id];
  const c = getCtx();
  if (!url || !c) return Promise.resolve(null);

  const p = fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
    .then((data) => c.decodeAudioData(data))
    .then((buf) => {
      buffers.set(id, buf);
      return buf;
    })
    .catch(() => null)
    .finally(() => loading.delete(id));
  loading.set(id, p);
  return p;
}

/** Decodes every registered clip in the background so they fire without lag. */
export function preloadClips(): void {
  Object.keys(clipUrls).forEach((id) => void loadClip(id));
}

/** Length of a decoded clip in ms, or 0 if there's no clip (or it isn't decoded yet). */
export function clipDuration(id: string): number {
  const buf = buffers.get(id);
  return buf ? Math.round(buf.duration * 1000) : 0;
}

/** Plays a clip if one exists. Resolves true if it played. */
function playClip(id: string): Promise<boolean> {
  if (!hasClip(id)) return Promise.resolve(false);
  return loadClip(id).then((buf) => {
    const c = getCtx();
    if (!buf || !c || !master || isMuted()) return false;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.connect(master);
    src.start();
    return true;
  });
}

// ---------- synth primitives (all routed through the master bus) ----------

type ToneOpts = {
  freq: number;
  to?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
  detune?: number;
  attack?: number;
};

function tone(
  c: AudioContext,
  out: AudioNode,
  { freq, to, dur, type = "sine", gain = 0.3, delay = 0, detune = 0, attack = 0.005 }: ToneOpts,
) {
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  const amp = c.createGain();
  osc.type = type;
  osc.detune.value = detune;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

type NoiseOpts = {
  dur: number;
  filter?: BiquadFilterType;
  freq: number;
  freqTo?: number;
  q?: number;
  gain?: number;
  delay?: number;
};

function noise(
  c: AudioContext,
  out: AudioNode,
  { dur, filter = "lowpass", freq, freqTo, q = 1, gain = 0.3, delay = 0 }: NoiseOpts,
) {
  const t = c.currentTime + delay;
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const f = c.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
  const amp = c.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(amp).connect(out);
  src.start(t);
}

/** Bright transient that makes a hit read as "connected". */
function crack(c: AudioContext, out: AudioNode, gain = 0.5, delay = 0) {
  noise(c, out, { dur: 0.05, filter: "highpass", freq: 2500, gain, delay });
}

const SYNTHS: Record<Cue, (c: AudioContext, out: AudioNode) => void> = {
  coin: (c, o) => {
    tone(c, o, { freq: 988, dur: 0.08, type: "square", gain: 0.12 });
    tone(c, o, { freq: 1319, dur: 0.4, type: "square", gain: 0.12, delay: 0.08 });
  },
  whoosh: (c, o) => noise(c, o, { dur: 0.35, filter: "bandpass", freq: 350, freqTo: 2800, gain: 0.5 }),
  impact: (c, o) => {
    tone(c, o, { freq: 140, to: 38, dur: 0.45, gain: 0.9 });
    noise(c, o, { dur: 0.18, freq: 2200, freqTo: 200, gain: 0.6 });
    tone(c, o, { freq: 70, to: 30, dur: 0.6, type: "triangle", gain: 0.5 });
  },
  // Selection confirmed: two quick square blips rising a fifth.
  lockIn: (c, o) => {
    tone(c, o, { freq: 660, dur: 0.05, type: "square", gain: 0.09 });
    tone(c, o, { freq: 990, dur: 0.09, type: "square", gain: 0.09, delay: 0.045 });
  },
  // WHIFF: low lowpassed saw thud plus a dull air puff.
  whiff: (c, o) => {
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 420;
    lp.connect(o);
    tone(c, lp, { freq: 90, to: 55, dur: 0.3, type: "sawtooth", gain: 0.45, attack: 0.01 });
    tone(c, lp, { freq: 92, to: 50, dur: 0.28, type: "square", gain: 0.18, attack: 0.01 });
    noise(c, o, { dur: 0.22, filter: "bandpass", freq: 500, freqTo: 180, q: 0.8, gain: 0.25 });
  },
  splash: (c, o) => {
    noise(c, o, { dur: 1.1, freq: 900, freqTo: 120, gain: 0.55 });
    tone(c, o, { freq: 80, to: 28, dur: 0.9, gain: 0.6 });
  },
  blip: (c, o) => tone(c, o, { freq: 1760, dur: 0.06, type: "square", gain: 0.08 }),
  fireball: (c, o) => {
    noise(c, o, { dur: 0.9, filter: "bandpass", freq: 600, freqTo: 1800, gain: 0.5 });
    tone(c, o, { freq: 220, to: 440, dur: 0.6, type: "sawtooth", gain: 0.12 });
  },
};

function ready(): { c: AudioContext; out: AudioNode } | null {
  if (typeof window === "undefined" || isMuted()) return null;
  const c = getCtx();
  return c && master ? { c, out: master } : null;
}

// ---------- public API ----------

/** Plays a sound cue: your clip if public/sfx/<cue>.* exists, otherwise the synth. */
export function play(cue: Cue): void {
  if (!ready()) return;
  const synth = () => {
    const r = ready();
    if (r) SYNTHS[cue](r.c, r.out);
  };
  if (hasClip(cue)) void playClip(cue).then((played) => played || synth());
  else synth();
}

/** Common/Uncommon hit-confirm: crack transient + body note and fifth, higher per tier. */
export function hitConfirm(tierIndex: number): void {
  const r = ready();
  if (!r) return;
  const { c, out } = r;
  const base = 392 * Math.pow(2, (tierIndex * 4) / 12);
  crack(c, out, 0.35);
  tone(c, out, { freq: 160, to: 70, dur: 0.12, gain: 0.5 });
  tone(c, out, { freq: base, dur: 0.16, type: "triangle", gain: 0.22, delay: 0.01 });
  tone(c, out, { freq: base * 1.5, dur: 0.24, type: "triangle", gain: 0.18, delay: 0.06 });
}

/**
 * Rare+ hit: layered impact (sub thump + mid crunch + crack), then a victory chime that
 * lands as the ~100ms hitstop releases. Epic doubles the impact; Krillion adds shimmer.
 */
export function rareImpact(kind: ImpactKind): void {
  const r = ready();
  if (!r) return;
  const { c, out } = r;

  // Impact layers
  tone(c, out, { freq: 150, to: 35, dur: 0.5, gain: 0.95, attack: 0.002 });
  noise(c, out, { dur: 0.16, filter: "bandpass", freq: 900, freqTo: 300, q: 1.4, gain: 0.7 });
  crack(c, out, 0.6);
  if (kind !== "rare") {
    tone(c, out, { freq: 120, to: 30, dur: 0.45, gain: 0.8, delay: 0.09, attack: 0.002 });
    crack(c, out, 0.45, 0.09);
  }

  // Victory chime: C6 E6 G6 C7 arpeggio after the hitstop.
  const start = 0.11;
  const notes = [1046.5, 1318.5, 1568, 2093];
  notes.forEach((f, i) => {
    const last = i === notes.length - 1;
    tone(c, out, {
      freq: f,
      dur: last ? (kind === "krillion" ? 0.9 : 0.5) : 0.12,
      type: "square",
      gain: 0.07,
      delay: start + i * 0.05,
    });
    tone(c, out, {
      freq: f,
      dur: last ? 0.6 : 0.14,
      type: "triangle",
      gain: 0.12,
      delay: start + i * 0.05,
    });
  });

  if (kind === "krillion") {
    // Shimmer: detuned triangles an octave up, slow decay.
    [-12, 0, 12].forEach((detune, i) =>
      tone(c, out, { freq: 4186, dur: 1.2, type: "triangle", gain: 0.05, delay: start + 0.2 + i * 0.03, detune, attack: 0.04 }),
    );
  }
}

/** Plays an announcer line's clip (e.g. "gg-lets-rock"). Silent if you haven't supplied one. */
export function announce(id: string): void {
  if (!ready()) return;
  void playClip(id);
}

/** Plays any registered clip by id (used by the /sfx-check page). */
export function previewClip(id: string): Promise<boolean> {
  unlockAudio();
  return playClip(id);
}
