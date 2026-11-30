"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { normalizeGuess } from "@/lib/game/rules";
import type { GuessResult } from "@/lib/game/types";
import { MISS_COLOR, rarityTier } from "./rarity";

/** Newest guess first, so each reveal lands at the top. */
export function GuessLog({ guesses, questions }: { guesses: GuessResult[]; questions: string[] }) {
  const reduceMotion = useReducedMotion();
  if (guesses.length === 0) return null;

  const rows = guesses.map((guess, i) => ({ guess, n: i + 1 })).reverse();

  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center gap-3 font-mono text-xs font-bold uppercase tracking-[0.3em] text-muted">
        Bracket run
        <span className="h-px flex-1 bg-line" />
      </h2>
      <ol className="flex flex-col gap-1.5">
        <AnimatePresence initial={false}>
          {rows.map(({ guess, n }) => (
            <motion.li
              key={n}
              layout={!reduceMotion}
              initial={reduceMotion ? false : { opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              className="flex items-stretch border border-line bg-ink-900/80"
            >
              <span
                aria-hidden
                className="w-1.5 shrink-0"
                style={{
                  backgroundColor: guess.status === "correct" ? rarityTier(guess.depth).color : MISS_COLOR,
                }}
              />
              <span className="grid w-10 shrink-0 place-items-center font-mono text-xs text-muted">
                {String(n).padStart(2, "0")}
              </span>
              <div className="flex min-w-0 flex-1 flex-col pt-2">
                <p className="truncate pr-4 font-mono text-xs text-muted">{questions[n - 1]}</p>
                {guess.status === "correct" ? (
                  <HitRow guess={guess} />
                ) : (
                  <MissRow input={guess.input} timedOut={guess.timedOut === true} />
                )}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </section>
  );
}

function HitRow({ guess }: { guess: Extract<GuessResult, { status: "correct" }> }) {
  const tier = rarityTier(guess.depth);
  const showInput = normalizeGuess(guess.input) !== normalizeGuess(guess.name);
  return (
    <div className="flex min-w-0 flex-1 items-center justify-between gap-3 pb-2.5 pr-4">
      <div className="min-w-0">
        <p className="truncate font-display text-lg font-semibold leading-tight text-fg">{guess.name}</p>
        <p className="truncate font-mono text-xs uppercase tracking-wider" style={{ color: tier.color }}>
          {tier.label}
          {showInput && <span className="normal-case tracking-normal text-muted"> · “{guess.input}”</span>}
        </p>
      </div>
      <div className="shrink-0 text-right font-mono tabular-nums">
        <p className="text-lg font-bold leading-tight" style={{ color: tier.color }}>
          +{guess.depth}
        </p>
        <p className="text-xs text-muted">{guess.pickRate}% picked</p>
      </div>
    </div>
  );
}

function MissRow({ input, timedOut }: { input: string; timedOut: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 items-center justify-between gap-3 pb-2.5 pr-4">
      <p className="truncate font-display text-lg text-muted line-through decoration-miss decoration-2">
        {input || "—"}
      </p>
      <p className="shrink-0 font-mono text-xs font-bold uppercase tracking-[0.2em] text-miss">
        {timedOut ? "⏱ Time up" : "✕ Miss"}
      </p>
    </div>
  );
}
