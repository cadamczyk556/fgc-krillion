"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { GuessResult, PublicPrompt } from "@/lib/game/types";
import { AnswerBoard } from "./AnswerBoard";
import { AnimatedNumber } from "./AnimatedNumber";
import { MISS_COLOR, buildShareText, rarityTier } from "./rarity";
import { TierBadge } from "./TierBadge";

type Props = {
  dateKey: string;
  /** Questions in today's set. */
  total: number;
  prompts: PublicPrompt[];
  guesses: GuessResult[];
  score: number;
  deepest: { name: string; depth: number } | undefined;
  onRunback: () => void;
  runbackDisabled: boolean;
};

type ShareState = "idle" | "copied" | "failed";

export function ResultPanel({
  dateKey,
  total,
  prompts,
  guesses,
  score,
  deepest,
  onRunback,
  runbackDisabled,
}: Props) {
  const reduceMotion = useReducedMotion();
  const [share, setShare] = useState<ShareState>("idle");
  const shareText = buildShareText({ dateKey, total, guesses, score, deepestDepth: deepest?.depth });

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setShare("copied");
    } catch {
      setShare("failed");
    }
  };

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col gap-5 border-2 border-accent/70 bg-ink-900/95 p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-[0.3em] text-accent">Run complete</p>
          <p className="mt-1 font-mono tabular-nums leading-none">
            <AnimatedNumber value={score} replayKey={0} duration={1.4} className="text-6xl font-bold text-fg" />
            <span className="text-xl text-muted"> / {total * 100}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="Results by question">
          {Array.from({ length: total }, (_, i) => {
            const g = guesses[i];
            const color = g?.status === "correct" ? rarityTier(g.depth).color : g ? MISS_COLOR : "#24344f";
            const filled = g?.status === "correct";
            return (
              <span
                key={i}
                className="grid h-10 w-10 place-items-center border-2 font-mono text-sm font-bold tabular-nums"
                style={{
                  borderColor: color,
                  backgroundColor: filled ? color : "transparent",
                  color: filled ? "#05080f" : color,
                }}
              >
                {g?.status === "correct" ? g.depth : g ? "✕" : "–"}
              </span>
            );
          })}
        </div>
      </div>

      {deepest && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-muted">
          Best run
          <strong className="font-display text-lg text-fg">{deepest.name}</strong>
          <TierBadge depth={deepest.depth} />
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onRunback}
          disabled={runbackDisabled}
          className="h-12 bg-accent px-6 font-display text-base font-bold uppercase tracking-[0.2em] text-ink-950 shadow-[3px_3px_0_0_#7a1530] transition-transform hover:brightness-110 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:opacity-40"
        >
          Runback
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="h-12 bg-signal px-6 font-display text-base font-bold uppercase tracking-[0.2em] text-ink-950 shadow-[3px_3px_0_0_#0e7490] transition-transform hover:brightness-110 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
        >
          {share === "copied" ? "Copied ✓" : "Share result"}
        </button>
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-muted">Next set 00:00 UTC</span>
      </div>

      {share === "failed" && (
        <div className="flex flex-col gap-1">
          <p className="font-mono text-xs text-muted">Couldn&apos;t reach the clipboard. Copy this instead:</p>
          <pre className="select-all overflow-x-auto border border-line bg-ink-950 p-3 font-mono text-sm text-fg">
            {shareText}
          </pre>
        </div>
      )}

      <AnswerBoard prompts={prompts} guesses={guesses} />
    </motion.section>
  );
}
