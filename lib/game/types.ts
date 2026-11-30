/** An answers row as the server sees it. Server-side only. */
export type Answer = {
  id: string;
  canonicalName: string;
  aliases: string[];
  /** 0–100, higher = rarer (the "depth"). Kept current by the match_guess RPC. */
  rarityScore: number;
};

/** A prompts row. Server-side only. */
export type Prompt = {
  id: string;
  /** UTC date the prompt is live, e.g. "2026-11-30". */
  date: string;
  /** 1-based question number within that day's set. */
  position: number;
  game: string;
  question: string;
};

/** What the client is allowed to know about one of today's prompts: no answers. */
export type PublicPrompt = {
  id: string;
  position: number;
  game: string;
  question: string;
  answerCount: number;
};

export type GuessResult =
  | {
      status: "correct";
      input: string;
      answerId: string;
      name: string;
      pickRate: number;
      depth: number;
    }
  | { status: "wrong"; input: string };

export type RevealedAnswer = { name: string; pickRate: number; depth: number };

/** What submitGuess returns: the verdict plus that question's rarest answers. */
export type GuessOutcome = { result: GuessResult; reveal: RevealedAnswer[] };

/** One day's run through the question set, persisted in localStorage. */
export type DailyRun = {
  version: 2;
  dateKey: string;
  /** Today's prompt ids in question order; a different set invalidates the run. */
  promptIds: string[];
  /** guesses[i] is the single guess on question i. */
  guesses: GuessResult[];
  /** reveals[i] is question i's rarest answers, shown after its guess. */
  reveals: RevealedAnswer[][];
  /** Question on screen. Equal to guesses.length while answering it; one less while its result shows. */
  current: number;
  finished: boolean;
};
