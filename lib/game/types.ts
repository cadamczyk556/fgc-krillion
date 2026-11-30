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
  | {
      status: "wrong";
      /** The last attempt before time ran out ("" if none). */
      input: string;
      /** The 25s question timer expired without a valid answer. */
      timedOut?: boolean;
    };

export type RevealedAnswer = { name: string; pickRate: number; depth: number };

/**
 * What submitGuess returns. A hit locks the question and reveals its rarest answers; an
 * answer that isn't on the board just asks for another try (and reveals nothing).
 */
export type GuessOutcome =
  | { kind: "hit"; result: Extract<GuessResult, { status: "correct" }>; reveal: RevealedAnswer[] }
  | { kind: "notOnBoard"; input: string };

/** What forfeitQuestion returns when the timer runs out. */
export type ForfeitOutcome = { result: Extract<GuessResult, { status: "wrong" }>; reveal: RevealedAnswer[] };

/** One day's run through the question set, persisted in localStorage. */
export type DailyRun = {
  version: 2;
  dateKey: string;
  /** Today's prompt ids in question order; a different set invalidates the run. */
  promptIds: string[];
  /** guesses[i] is the locked-in result of question i (first valid answer, or time up). */
  guesses: GuessResult[];
  /** reveals[i] is question i's rarest answers, shown after its guess. */
  reveals: RevealedAnswer[][];
  /** Question on screen. Equal to guesses.length while answering it; one less while its result shows. */
  current: number;
  /** When the current question's timer runs out (epoch ms); null until it starts. */
  deadline: number | null;
  finished: boolean;
};
