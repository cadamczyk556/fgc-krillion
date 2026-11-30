// The four original fighters. They nod to classic FGC archetypes (flame-sword rocker, gi
// karateka, storm demon, aura powerhouse) but are original designs with original names.
import type { MoveName } from "./moves";

export type Element = "fire" | "spirit" | "storm" | "solar";

export const ELEMENTS: Record<Element, { core: string; glow: string; sparks: string[] }> = {
  fire: { core: "#fff1c2", glow: "#ff5a1f", sparks: ["#ffb020", "#ff5a1f", "#ff2e63", "#fff1c2"] },
  spirit: { core: "#ffffff", glow: "#38bdf8", sparks: ["#7dd3fc", "#e0f2fe", "#38bdf8", "#ffffff"] },
  storm: { core: "#fdf4ff", glow: "#a855f7", sparks: ["#c084fc", "#f0abfc", "#e9d5ff", "#ffffff"] },
  solar: { core: "#fffbeb", glow: "#facc15", sparks: ["#fde047", "#fb923c", "#fef9c3", "#ffffff"] },
};

export type FighterId = "ashburn" | "daichi" | "kuroi" | "zenko";

export type FighterDef = {
  id: FighterId;
  name: string;
  element: Element;
  skin: string;
  top: string;
  topShade: string;
  bottom: string;
  bottomShade: string;
  hair: string;
  /** Hair colour while installed (e.g. Zenko's glowing hair). */
  installHair?: string;
  look: {
    hair: "pony" | "short" | "spikes" | "flare";
    headband?: string;
    horns?: boolean;
    coat?: boolean;
    weapon?: boolean;
    bareForearms?: boolean;
    belt?: string;
    wristbands?: string;
  };
  installName: string;
  superName: string;
  /** What the super throws: a giant projectile or a screen-crossing beam. */
  superKind: "big" | "beam";
  /** Leave afterimages while installed. */
  afterimages: boolean;
  /** Fighter-specific versions of generic moves (Ashburn's heavy is a sword slash). */
  moveMap?: Partial<Record<MoveName, MoveName>>;
};

export const FIGHTERS: Record<FighterId, FighterDef> = {
  ashburn: {
    id: "ashburn",
    name: "Ashburn",
    element: "fire",
    skin: "#e8b08a",
    top: "#c8102e",
    topShade: "#7f0a1d",
    bottom: "#2b2f3a",
    bottomShade: "#1a1d25",
    hair: "#6b3a1e",
    look: { hair: "pony", headband: "#f5f5f4", weapon: true },
    installName: "Blaze Install",
    superName: "Inferno Drive",
    superKind: "big",
    afterimages: true,
    moveMap: { heavy: "slash" },
  },
  daichi: {
    id: "daichi",
    name: "Daichi",
    element: "spirit",
    skin: "#d9a37c",
    top: "#f4f4f5",
    topShade: "#b9b9c0",
    bottom: "#f4f4f5",
    bottomShade: "#b9b9c0",
    hair: "#1c1917",
    look: { hair: "short", headband: "#dc2626", belt: "#111111", bareForearms: true },
    installName: "Spirit Awakening",
    superName: "Skybreaker Wave",
    superKind: "big",
    afterimages: false,
  },
  kuroi: {
    id: "kuroi",
    name: "Kuroi",
    element: "storm",
    skin: "#c79a7b",
    top: "#43356e",
    topShade: "#2a2148",
    bottom: "#352b5a",
    bottomShade: "#211a3b",
    hair: "#d4d4d8",
    look: { hair: "spikes", horns: true, coat: true },
    installName: "Storm Form",
    superName: "Thunder Requiem",
    superKind: "beam",
    afterimages: false,
  },
  zenko: {
    id: "zenko",
    name: "Zenko",
    element: "solar",
    skin: "#e9b48d",
    top: "#ea580c",
    topShade: "#9a3412",
    bottom: "#1d4ed8",
    bottomShade: "#1e3a8a",
    hair: "#111827",
    installHair: "#fde047",
    look: { hair: "flare", wristbands: "#1d4ed8" },
    installName: "Ascension",
    superName: "Solar Lance",
    superKind: "beam",
    afterimages: true,
  },
};

export const FIGHTER_IDS = Object.keys(FIGHTERS) as FighterId[];

/** FNV-1a: a small, stable string hash. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Same seed, same pair, for every player. Left is the player's fighter. */
export function matchupFor(seed: string): [FighterId, FighterId] {
  const h = hash(seed);
  const a = h % FIGHTER_IDS.length;
  const b = (a + 1 + ((h >>> 8) % (FIGHTER_IDS.length - 1))) % FIGHTER_IDS.length;
  return [FIGHTER_IDS[a], FIGHTER_IDS[b]];
}
