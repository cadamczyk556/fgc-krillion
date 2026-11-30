"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import type { GuessResult } from "@/lib/game/types";
import { AnimatedNumber } from "./AnimatedNumber";
import { MuteToggle } from "./MuteToggle";
import { MISS_COLOR, rarityTier } from "./rarity";

type Props = {
  guesses: GuessResult[];
  /** Questions in today's set. */
  total: number;
  /** Index of the question on screen. */
  current: number;
  bestDepth: number | null;
  score: number;
  finished: boolean;
};

export function Hud({ guesses, total, current, bestDepth, score, finished }: Props) {
  return (
    <header
      className="sticky z-20 -mx-4 border-b border-line bg-ink-950/90 px-4 py-2.5 backdrop-blur"
      style={{ top: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label="Back to menu"
            className="grid h-9 min-w-9 place-items-center border border-line bg-ink-900/90 px-2 font-mono text-xs font-bold uppercase tracking-[0.15em] text-muted transition-colors hover:border-line-strong hover:text-fg"
          >
            <span aria-hidden>◂<span className="hidden sm:inline"> Menu</span></span>
          </Link>
          <HudChip label="Depth" align="left">
          {bestDepth === null ? (
            <span className="text-muted">—</span>
          ) : (
            <AnimatedNumber value={bestDepth} className="text-signal" />
          )}
          </HudChip>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <Pips guesses={guesses} total={total} current={current} finished={finished} />
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-muted">
            {finished ? "Final" : `Question ${current + 1} / ${total}`}
          </span>
        </div>

        <div className="flex items-center justify-end gap-3">
          <HudChip label="Score" align="right">
            <AnimatedNumber value={score} className="text-accent" />
          </HudChip>
          <MuteToggle />
        </div>
      </div>
    </header>
  );
}

function HudChip({
  label,
  align,
  children,
}: {
  label: string;
  align: "left" | "right";
  children: ReactNode;
}) {
  return (
    <div className={`flex flex-col ${align === "right" ? "items-end text-right" : "items-start"}`}>
      <span className="font-mono text-xs uppercase tracking-[0.3em] text-muted">{label}</span>
      <span className="font-mono text-2xl font-bold tabular-nums leading-tight">{children}</span>
    </div>
  );
}

function Pips({
  guesses,
  total,
  current,
  finished,
}: {
  guesses: GuessResult[];
  total: number;
  current: number;
  finished: boolean;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="flex gap-1.5" role="img" aria-label={`${guesses.length} of ${total} questions answered`}>
      {Array.from({ length: total }, (_, i) => {
        const guess = guesses[i];
        const isCurrent = !finished && i === current && !guess;

        if (guess?.status === "correct") {
          return (
            <motion.span
              key={`${i}-hit`}
              initial={reduceMotion ? false : { scale: 1.8 }}
              animate={{ scale: 1 }}
              className="h-4 w-4"
              style={{ backgroundColor: rarityTier(guess.depth).color }}
            />
          );
        }
        if (guess?.status === "wrong") {
          return (
            <motion.span
              key={`${i}-miss`}
              initial={reduceMotion ? false : { scale: 1.8 }}
              animate={{ scale: 1 }}
              className="grid h-4 w-4 place-items-center border font-mono text-xs font-bold leading-none"
              style={{ borderColor: MISS_COLOR, color: MISS_COLOR }}
              aria-hidden
            >
              ×
            </motion.span>
          );
        }
        return (
          <motion.span
            key={`${i}-empty`}
            className="h-4 w-4 border border-line-strong"
            animate={isCurrent && !reduceMotion ? { borderColor: ["#3b5379", "#22d3ee", "#3b5379"] } : undefined}
            transition={isCurrent ? { duration: 1.2, repeat: Infinity } : undefined}
          />
        );
      })}
    </div>
  );
}
