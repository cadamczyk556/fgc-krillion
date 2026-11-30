"use client";

import { useState, type FormEvent, type RefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { play } from "@/lib/sfx";

export type Feedback = { tone: "info" | "error"; text: string } | null;

type Props = {
  input: string;
  onInputChange: (value: string) => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onReset: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  isPending: boolean;
  /** Questions left including this one, out of total. */
  questionsLeft: number;
  total: number;
  canReset: boolean;
  feedback: Feedback;
};

export function GuessBar({
  input,
  onInputChange,
  onSubmit,
  onReset,
  inputRef,
  isPending,
  questionsLeft,
  total,
  canReset,
  feedback,
}: Props) {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const message = feedback;

  return (
    <form
      onSubmit={(e) => {
        // Lock-in tick on a real submit; validation and state stay in Game.handleSubmit.
        if (input.trim() && !isPending) play("lockIn");
        onSubmit(e);
      }}
      className="flex flex-col gap-3"
    >
      <div className="flex items-center gap-3">
        <Dial left={questionsLeft} total={total} />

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
            placeholder="one shot: your answer…"
            className="h-14 w-full border-2 border-signal/60 bg-ink-900 px-4 font-mono text-lg text-fg placeholder:text-muted/70 focus:border-signal focus:shadow-[0_0_0_3px_#22d3ee33] focus:outline-none disabled:opacity-60"
          />
        </div>

        <button
          type="submit"
          disabled={isPending || !input.trim()}
          className="h-14 shrink-0 bg-accent px-5 font-display text-lg font-bold uppercase tracking-[0.2em] text-ink-950 shadow-[3px_3px_0_0_#7a1530] transition-transform hover:brightness-110 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-40 sm:px-7"
        >
          {isPending ? "···" : "Dive"}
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

function Dial({ left, total }: { left: number; total: number }) {
  const color = left <= 1 ? "#ff2e63" : "#22d3ee";
  return (
    <div className="relative grid h-14 w-14 shrink-0 place-items-center" aria-label={`${left} questions left`}>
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
          animate={{ strokeDashoffset: CIRC * (1 - left / Math.max(1, total)) }}
          transition={{ type: "spring", stiffness: 200, damping: 24 }}
        />
      </svg>
      <span className="relative font-mono text-xl font-bold tabular-nums" style={{ color }}>
        {left}
      </span>
    </div>
  );
}
