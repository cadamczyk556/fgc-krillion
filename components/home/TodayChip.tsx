"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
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
    <div className="flex flex-col items-center gap-2">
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
      {isClient && <ResetCountdown />}
    </div>
  );
}

/** Time left until the next daily set (00:00 UTC), ticking every second. */
function ResetCountdown() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const d = new Date(now);
  const nextReset = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  const secs = Math.max(0, Math.floor((nextReset - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  const clock = `${pad(Math.floor(secs / 3600))}:${pad(Math.floor(secs / 60) % 60)}:${pad(secs % 60)}`;
  const localTime = new Date(nextReset).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  return (
    <p className="font-mono text-[0.7rem] uppercase tracking-[0.2em] text-muted">
      New questions in <span className="font-bold tabular-nums text-fg">{clock}</span>
      <span className="normal-case tracking-normal"> · resets {localTime} your time (00:00 UTC)</span>
    </p>
  );
}

export function TodayChipSkeleton() {
  return <div className="h-9 w-72 max-w-full animate-pulse border border-line bg-ink-900" />;
}
