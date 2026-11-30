"use client";

import { AnimatePresence, motion } from "framer-motion";
import { depthTier, normalizeGuess } from "@/lib/game/rules";
import type { GuessResult } from "@/lib/game/types";

export function GuessList({ guesses }: { guesses: GuessResult[] }) {
  return (
    <ol className="flex flex-col gap-2">
      <AnimatePresence initial={false}>
        {guesses.map((guess, i) => (
          <motion.li
            key={`${i}-${guess.input}`}
            layout
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="rounded-lg border border-white/10 bg-zinc-900/70 px-3 py-2"
          >
            {guess.status === "correct" ? <CorrectRow guess={guess} /> : <WrongRow input={guess.input} />}
          </motion.li>
        ))}
      </AnimatePresence>
    </ol>
  );
}

function CorrectRow({ guess }: { guess: Extract<GuessResult, { status: "correct" }> }) {
  const tier = depthTier(guess.depth);
  const showInput = normalizeGuess(guess.input) !== normalizeGuess(guess.name);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold text-white">
          {guess.name}
          {showInput && <span className="ml-2 text-xs font-normal text-zinc-500">“{guess.input}”</span>}
        </span>
        <span className="shrink-0 font-mono text-sm font-bold" style={{ color: tier.color }}>
          +{guess.depth}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: tier.color }}
          initial={{ width: 0 }}
          animate={{ width: `${guess.depth}%` }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <span className="text-xs text-zinc-500">
        {guess.pickRate}% of players named this · <span style={{ color: tier.color }}>{tier.label}</span>
      </span>
    </div>
  );
}

function WrongRow({ input }: { input: string }) {
  return (
    <motion.div
      className="flex items-baseline justify-between gap-3"
      initial={{ x: 0 }}
      animate={{ x: [0, -6, 6, -4, 4, 0] }}
      transition={{ duration: 0.35 }}
    >
      <span className="text-zinc-400 line-through decoration-red-500/70">{input}</span>
      <span className="shrink-0 text-xs font-bold uppercase tracking-wider text-red-400">Not on the board</span>
    </motion.div>
  );
}
