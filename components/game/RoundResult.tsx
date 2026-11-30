"use client";

import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { GuessResult, RevealedAnswer } from "@/lib/game/types";
import { rarityTier } from "./rarity";
import { TierBadge } from "./TierBadge";

type Props = {
  guess: GuessResult;
  reveal: RevealedAnswer[];
  isLast: boolean;
  onNext: () => void;
};

/** Shown after the single guess on a question: the verdict, the deepest answers, then Next. */
export function RoundResult({ guess, reveal, isLast, onNext }: Props) {
  const reduceMotion = useReducedMotion();
  const nextRef = useRef<HTMLButtonElement>(null);

  // Enter advances: focus Next once the verdict is on screen.
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);

  const hit = guess.status === "correct";
  const tier = hit ? rarityTier(guess.depth) : null;

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col gap-4 border-2 bg-ink-900/95 p-5 sm:p-6"
      style={{ borderColor: tier?.color ?? "#F87171" }}
      aria-live="polite"
    >
      {guess.status === "correct" ? (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.3em]" style={{ color: tier?.color }}>
              Hit · {tier?.label}
            </p>
            <p className="mt-1 font-display text-3xl font-bold leading-tight text-fg">{guess.name}</p>
            <p className="font-mono text-xs text-muted">{guess.pickRate}% of players found it</p>
          </div>
          <p className="font-mono text-4xl font-bold tabular-nums" style={{ color: tier?.color }}>
            +{guess.depth}
          </p>
        </div>
      ) : (
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-[0.3em] text-miss">✕ Miss · +0</p>
          <p className="mt-1 font-display text-2xl text-muted line-through decoration-miss decoration-2">
            {guess.input}
          </p>
          <p className="font-mono text-xs text-muted">Not on the board.</p>
        </div>
      )}

      {reveal.length > 0 && (
        <div className="border-t border-line pt-3">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.3em] text-muted">Deepest on the board</p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {reveal.map((a) => (
              <li key={a.name} className="flex items-center justify-between gap-3">
                <span className="truncate font-display text-base text-fg">{a.name}</span>
                <span className="flex shrink-0 items-center gap-3 font-mono text-sm tabular-nums">
                  <span className="text-muted">{a.pickRate}%</span>
                  <TierBadge depth={a.depth} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button
        ref={nextRef}
        type="button"
        onClick={onNext}
        className="h-12 self-end bg-accent px-6 font-display text-base font-bold uppercase tracking-[0.2em] text-ink-950 shadow-[3px_3px_0_0_#7a1530] transition-transform hover:brightness-110 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
      >
        {isLast ? "See results ▸" : "Next question ▸"}
      </button>
    </motion.section>
  );
}
