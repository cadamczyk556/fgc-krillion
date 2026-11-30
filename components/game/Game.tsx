"use client";

import { useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { revealDeepest, submitGuess } from "@/app/actions";
import { MAX_GUESSES, depthTier, normalizeGuess } from "@/lib/game/rules";
import { loadRun, saveRun } from "@/lib/game/storage";
import type { DailyRun, PublicPrompt } from "@/lib/game/types";
import { DepthMeter } from "./DepthMeter";
import { GuessList } from "./GuessList";

type Props = { dateKey: string; prompt: PublicPrompt };

const noopSubscribe = () => () => {};

/** localStorage only exists in the browser, so render the board after hydration. */
export function Game(props: Props) {
  const isClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  return isClient ? <GameBoard {...props} /> : <GameSkeleton />;
}

type Feedback = { tone: "info" | "error"; text: string } | null;

function GameBoard({ dateKey, prompt }: Props) {
  const [run, setRun] = useState<DailyRun>(() => loadRun(dateKey, prompt.id));
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const commit = (next: DailyRun) => {
    setRun(next);
    saveRun(next);
  };

  const correct = run.guesses.filter((g) => g.status === "correct");
  const lastCorrect = correct.at(-1);
  const score = correct.reduce((sum, g) => sum + g.depth, 0);
  const deepest = correct.reduce<(typeof correct)[number] | undefined>(
    (best, g) => (!best || g.depth > best.depth ? g : best),
    undefined,
  );
  const guessesLeft = MAX_GUESSES - run.guesses.length;

  const finish = (finished: DailyRun) => {
    commit(finished);
    startTransition(async () => {
      try {
        const reveal = await revealDeepest(prompt.id);
        commit({ ...finished, reveal });
      } catch {
        // Reveal is a nice-to-have; the run is already saved.
      }
    });
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const raw = input.trim();
    if (!raw || run.finished || isPending) return;

    if (run.guesses.some((g) => normalizeGuess(g.input) === normalizeGuess(raw))) {
      setFeedback({ tone: "info", text: "You already tried that. No guess used." });
      return;
    }

    startTransition(async () => {
      const result = await submitGuess(prompt.id, raw).catch(() => null);
      if (!result) {
        setFeedback({ tone: "error", text: "Couldn't check that guess. Try again." });
        return;
      }

      if (result.status === "correct" && correct.some((g) => g.answerId === result.answerId)) {
        setFeedback({ tone: "info", text: `${result.name} is already on your board. No guess used.` });
        setInput("");
        return;
      }

      const guesses = [...run.guesses, result];
      const next: DailyRun = { ...run, guesses };
      setInput("");
      setFeedback(null);
      if (guesses.length >= MAX_GUESSES) finish({ ...next, finished: true });
      else {
        commit(next);
        inputRef.current?.focus();
      }
    });
  };

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-col gap-2 text-center">
        <span className="font-mono text-xs uppercase tracking-[0.25em] text-zinc-500">
          Daily · {dateKey} · {prompt.game}
        </span>
        <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">{prompt.question}</h1>
        <p className="text-sm text-zinc-400">
          Go deep: obscure answers score more. {prompt.answerCount} valid answers on the board.
        </p>
      </header>

      <div className="flex flex-col items-center gap-8 sm:flex-row sm:items-start">
        <DepthMeter depth={lastCorrect?.depth ?? null} diveKey={correct.length} />

        <div className="flex w-full flex-1 flex-col gap-4">
          {!run.finished ? (
            <form onSubmit={handleSubmit} className="flex flex-col gap-2">
              <label htmlFor="guess" className="sr-only">
                Your answer
              </label>
              <div className="flex gap-2">
                <input
                  id="guess"
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  maxLength={80}
                  autoComplete="off"
                  autoFocus
                  disabled={isPending}
                  placeholder="Type an answer…"
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-900 px-4 py-3 text-white placeholder:text-zinc-600 focus:border-sky-400 focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={isPending || !input.trim()}
                  className="rounded-lg bg-sky-500 px-5 font-bold text-zinc-950 transition-colors hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isPending ? "…" : "Dive"}
                </button>
              </div>
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <GuessPips used={run.guesses.length} />
                <button
                  type="button"
                  onClick={() => finish({ ...run, finished: true })}
                  disabled={isPending || run.guesses.length === 0}
                  className="underline-offset-2 hover:text-zinc-300 hover:underline disabled:invisible"
                >
                  End run
                </button>
              </div>
              <AnimatePresence>
                {feedback && (
                  <motion.p
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={feedback.tone === "error" ? "text-sm text-red-400" : "text-sm text-zinc-400"}
                  >
                    {feedback.text}
                  </motion.p>
                )}
              </AnimatePresence>
            </form>
          ) : (
            <Summary score={score} deepest={deepest?.name} deepestDepth={deepest?.depth} run={run} />
          )}

          <GuessList guesses={run.guesses} />
          {!run.finished && guessesLeft === MAX_GUESSES && (
            <p className="text-sm text-zinc-600">
              {MAX_GUESSES} guesses. Wrong answers use one up; repeats don&apos;t.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function GuessPips({ used }: { used: number }) {
  return (
    <div className="flex items-center gap-1.5" aria-label={`${MAX_GUESSES - used} guesses left`}>
      {Array.from({ length: MAX_GUESSES }, (_, i) => (
        <motion.span
          key={i}
          className="h-2.5 w-2.5 rounded-full"
          animate={{ backgroundColor: i < used ? "#3f3f46" : "#38bdf8", scale: i === used - 1 ? [1.6, 1] : 1 }}
          transition={{ duration: 0.3 }}
        />
      ))}
      <span className="ml-1">{MAX_GUESSES - used} left</span>
    </div>
  );
}

function Summary({
  score,
  deepest,
  deepestDepth,
  run,
}: {
  score: number;
  deepest?: string;
  deepestDepth?: number;
  run: DailyRun;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col gap-3 rounded-xl border border-white/10 bg-zinc-900/80 p-4"
    >
      <div className="flex items-baseline justify-between">
        <span className="text-sm uppercase tracking-widest text-zinc-400">Run complete</span>
        <span className="font-mono text-2xl font-black text-white">
          {score}
          <span className="text-sm font-normal text-zinc-500"> / {MAX_GUESSES * 100}</span>
        </span>
      </div>
      {deepest !== undefined && deepestDepth !== undefined && (
        <p className="text-sm text-zinc-300">
          Deepest dive: <strong className="text-white">{deepest}</strong>{" "}
          <span style={{ color: depthTier(deepestDepth).color }}>({deepestDepth})</span>
        </p>
      )}
      {run.reveal && run.reveal.length > 0 && (
        <div className="text-sm text-zinc-400">
          <span className="text-xs uppercase tracking-widest text-zinc-500">Deepest on the board</span>
          <ul className="mt-1 flex flex-col gap-0.5">
            {run.reveal.map((a) => (
              <li key={a.name} className="flex justify-between">
                <span>{a.name}</span>
                <span className="font-mono" style={{ color: depthTier(a.depth).color }}>
                  {a.depth}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-zinc-500">A new prompt drops at 00:00 UTC.</p>
    </motion.section>
  );
}

export function GameSkeleton() {
  return (
    <div className="flex w-full animate-pulse flex-col gap-8" aria-busy="true">
      <div className="mx-auto h-24 w-full max-w-md rounded-lg bg-zinc-900" />
      <div className="flex flex-col items-center gap-8 sm:flex-row sm:items-start">
        <div className="h-72 w-14 rounded-xl bg-zinc-900" />
        <div className="h-12 w-full flex-1 rounded-lg bg-zinc-900" />
      </div>
    </div>
  );
}
