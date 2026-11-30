"use client";

import { useSyncExternalStore } from "react";
import { loadRun } from "@/lib/game/storage";
import type { PublicPrompt } from "@/lib/game/types";

const noopSubscribe = () => () => {};

export function TodayChip({ dateKey, prompts }: { dateKey: string; prompts: PublicPrompt[] }) {
  // Saved runs live in localStorage, so only read them after hydration.
  const isClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const run = isClient ? loadRun(dateKey, prompts.map((p) => p.id)) : null;
  const score = run?.guesses.reduce((sum, g) => sum + (g.status === "correct" ? g.depth : 0), 0) ?? 0;

  return (
    <div className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border border-line bg-ink-900/90 px-4 py-2 font-mono text-xs uppercase tracking-[0.25em]">
      <span className="font-bold text-accent">Today</span>
      <span className="text-muted">{dateKey}</span>
      <span className="text-line-strong">/</span>
      <span className="font-bold text-fg">{prompts.length} questions</span>
      {run?.finished && (
        <>
          <span className="text-line-strong">/</span>
          <span className="text-signal">Played · {score} pts</span>
        </>
      )}
      {run && !run.finished && run.guesses.length > 0 && (
        <>
          <span className="text-line-strong">/</span>
          <span className="text-signal">In progress</span>
        </>
      )}
    </div>
  );
}

export function TodayChipSkeleton() {
  return <div className="h-9 w-72 max-w-full animate-pulse border border-line bg-ink-900" />;
}
