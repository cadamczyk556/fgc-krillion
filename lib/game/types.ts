/** Shape of data/mockPrompts.json (and, later, the Supabase rows). Server-side only. */
export type Answer = {
  id: string;
  name: string;
  aliases: string[];
  /** Percent of players who named this answer (0–100). Lower = more obscure. */
  pickRate: number;
};

export type Prompt = {
  id: string;
  game: string;
  question: string;
  answers: Answer[];
};

/** What the client is allowed to know about today's prompt: no answers. */
export type PublicPrompt = {
  id: string;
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

/** One day's run, persisted in localStorage. */
export type DailyRun = {
  version: 1;
  dateKey: string;
  promptId: string;
  guesses: GuessResult[];
  finished: boolean;
  /** Deepest answers on the board, fetched once the run ends. */
  reveal: RevealedAnswer[] | null;
};
