"use client";

import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "framer-motion";
import { play } from "@/lib/sfx";

export type Feedback = { tone: "info" | "error"; text: string } | null;

type Props = {
  input: string;
  onInputChange: (value: string) => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onReset: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  isPending: boolean;
  /** Time left on this question, and the full allowance, in ms. */
  msLeft: number;
  totalMs: number;
  canReset: boolean;
  feedback: Feedback;
  /** Bumps on every attempt that isn't on the board: shake the bar. */
  missKey: number;
};

export function GuessBar({
  input,
  onInputChange,
  onSubmit,
  onReset,
  inputRef,
  isPending,
  msLeft,
  totalMs,
  canReset,
  feedback,
  missKey,
}: Props) {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const message = feedback;
  const reduceMotion = useReducedMotion();
  const [scope, animateScope] = useAnimate<HTMLDivElement>();
  const lastMissKey = useRef(missKey);

  // Shake + coral flash on each attempt that isn't on the board.
  useEffect(() => {
    if (missKey === lastMissKey.current) return;
    lastMissKey.current = missKey;
    play("whiff");
    inputRef.current?.focus();
    inputRef.current?.select();
    if (reduceMotion || !scope.current) return;
    animateScope(scope.current, { x: [0, -10, 10, -6, 6, 0] }, { duration: 0.35 });
    animateScope("[data-flash]", { opacity: [1, 0] }, { duration: 0.6 });
  }, [missKey, reduceMotion, animateScope, scope, inputRef]);

  return (
    <form
      onSubmit={(e) => {
        // Lock-in tick on a real submit; validation and state stay in Game.handleSubmit.
        if (input.trim() && !isPending) play("lockIn");
        onSubmit(e);
      }}
      className="flex flex-col gap-3"
    >
      <div ref={scope} className="flex items-center gap-3">
        <Timer msLeft={msLeft} totalMs={totalMs} />

        <div className="relative min-w-0 flex-1">
          <label htmlFor="guess" className="sr-only">
            Your answer
          </label>
          <input
            id="guess"
            ref={inputRef}
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            maxLength={80}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            autoFocus
            disabled={isPending}
            placeholder="type an answer…"
            className="h-14 w-full border-2 border-signal/60 bg-ink-900 px-4 font-mono text-lg text-fg placeholder:text-muted/70 focus:border-signal focus:shadow-[0_0_0_3px_#22d3ee33] focus:outline-none disabled:opacity-60"
          />
          <span data-flash aria-hidden className="pointer-events-none absolute inset-0 border-2 border-miss opacity-0" />
        </div>

        <button
          type="submit"
          disabled={isPending || !input.trim()}
          className="h-14 shrink-0 bg-accent px-5 font-display text-lg font-bold uppercase tracking-[0.2em] text-ink-950 shadow-[3px_3px_0_0_#7a1530] transition-transform hover:brightness-110 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-40 sm:px-7"
        >
          {isPending ? "···" : "Enter"}
        </button>
      </div>

      <div className="flex min-h-6 flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <AnimatePresence mode="wait">
          {message && (
            <motion.p
              key={message.text}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={`font-mono text-sm ${message.tone === "error" ? "text-miss" : "text-muted"}`}
              role="status"
            >
              {message.text}
            </motion.p>
          )}
        </AnimatePresence>
        <div className="ml-auto flex shrink-0 items-center gap-4">
          {confirmingReset ? (
            <span className="flex items-center gap-3 font-mono text-xs uppercase tracking-[0.2em]">
              <span className="text-miss">Wipe this run?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmingReset(false);
                  onReset();
                }}
                className="font-bold text-fg underline underline-offset-4 hover:text-accent"
              >
                Yes
              </button>
              <button type="button" onClick={() => setConfirmingReset(false)} className="font-mono text-xs uppercase tracking-[0.2em] text-muted underline-offset-4 hover:text-fg hover:underline">
                No
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              disabled={isPending || !canReset}
              className="font-mono text-xs uppercase tracking-[0.2em] text-muted underline-offset-4 hover:text-fg hover:underline disabled:invisible"
            >
              Reset
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

const R = 22;
const CIRC = 2 * Math.PI * R;

/** Countdown ring: drains over the question's time, turns red for the last 5 seconds. */
function Timer({ msLeft, totalMs }: { msLeft: number; totalMs: number }) {
  const seconds = Math.max(0, Math.ceil(msLeft / 1000));
  const urgent = seconds <= 5;
  const color = urgent ? "#ff2e63" : "#22d3ee";
  return (
    <div
      className="relative grid h-14 w-14 shrink-0 place-items-center"
      role="timer"
      aria-label={`${seconds} seconds left`}
    >
      <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="28" cy="28" r={R} fill="#0b1220" stroke="#24344f" strokeWidth="4" />
        <motion.circle
          cx="28"
          cy="28"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeDasharray={CIRC}
          initial={false}
          animate={{ strokeDashoffset: CIRC * (1 - Math.max(0, msLeft) / totalMs) }}
          transition={{ duration: 0.25, ease: "linear" }}
        />
      </svg>
      <motion.span
        key={urgent ? seconds : "calm"}
        initial={urgent ? { scale: 1.4 } : false}
        animate={{ scale: 1 }}
        className="relative font-mono text-xl font-bold tabular-nums"
        style={{ color }}
      >
        {seconds}
      </motion.span>
    </div>
  );
}
