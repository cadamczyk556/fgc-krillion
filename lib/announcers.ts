// Round-start cards (text homages to classic FGC announcers) and the big-hit callouts.
// Each line's `id` is also the file name of an optional clip in public/sfx/ (e.g.
// public/sfx/gg-lets-rock.mp3). Without a clip the line is shown but not voiced.

export type AnnouncerLine = { id: string; text: string };

export type AnnouncerStyle = {
  id: "gg" | "tekken" | "sf" | "bb";
  tribute: string;
  cards: AnnouncerLine[];
};

/**
 * Big-hit callouts, the same whoever is announcing. Each id is also an optional clip in
 * public/sfx/ (e.g. public/sfx/callout-happy-birthday.mp3).
 */
export const IMPACT_LINES: Record<"epic" | "champ", AnnouncerLine> = {
  epic: { id: "callout-happy-birthday", text: "Happy Birthday!" },
  champ: { id: "callout-evo-moment", text: "EVO Moment!" },
};

export const ANNOUNCERS: AnnouncerStyle[] = [
  {
    id: "gg",
    tribute: "Guilty Gear",
    cards: [
      { id: "gg-heaven-or-hell", text: "Heaven or Hell" },
      { id: "gg-duel-1", text: "Duel 1" },
      { id: "gg-lets-rock", text: "Let's Rock" },
    ],
  },
  {
    id: "tekken",
    tribute: "Tekken",
    cards: [
      { id: "tekken-get-ready", text: "Get Ready" },
      { id: "tekken-round-1", text: "Round 1" },
      { id: "tekken-fight", text: "Fight!" },
    ],
  },
  {
    id: "sf",
    tribute: "Street Fighter",
    cards: [
      { id: "sf-round-1", text: "Round 1" },
      { id: "sf-ready", text: "Ready?" },
      { id: "sf-fight", text: "Fight!" },
    ],
  },
  {
    id: "bb",
    tribute: "BlazBlue",
    cards: [
      { id: "bb-wheel-of-fate", text: "The Wheel of Fate is Turning" },
      { id: "bb-rebel-1", text: "Rebel 1" },
      { id: "bb-action", text: "Action!" },
    ],
  },
];

/** Extra voice clips used outside the announcers (home-page easter eggs). */
export const EXTRA_LINES: AnnouncerLine[] = [{ id: "egg-fireball", text: "Fireball (↓ → P easter egg)" }];

export function randomAnnouncer(): AnnouncerStyle {
  return ANNOUNCERS[Math.floor(Math.random() * ANNOUNCERS.length)];
}

/** Depth at which a hit earns hitstop + screen shake + a quick "JUST FRAME!" flash (Top 8 and up). */
export const RARE_DEPTH = 80;

/** Depth at which the flash becomes a full callout: "Happy Birthday!" (Grand Finals) and "EVO Moment!" (EVO Champ). */
export const HYPE_DEPTH = 95;
