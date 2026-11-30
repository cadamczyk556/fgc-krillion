"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { AnnouncerStyle } from "@/lib/announcers";
import { announce, clipDuration, play } from "@/lib/sfx";

const STEP_MS = 850;
const HOLD_MS = 1100;
/** Longest we hold the last card waiting for a long announcer clip to finish. */
const MAX_HOLD_MS = 4000;

type Props = { style: AnnouncerStyle; onDone: () => void };

/** Full-screen "ROUND 1 / FIGHT!" style intro. Click or press Enter/Space/Esc to skip. */
export function RoundIntro({ style, onDone }: Props) {
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(-1);
  const finish = useEffectEvent(() => onDone());

  useEffect(() => {
    const cards = style.cards;
    const first = reduceMotion ? cards.length - 1 : 0;
    const timers: number[] = [];

    for (let i = first; i < cards.length; i++) {
      timers.push(
        window.setTimeout(() => {
          setStep(i);
          const isLast = i === cards.length - 1;
          play(isLast ? "impact" : "whoosh");
          announce(cards[i].id);
          if (isLast) {
            // Hold the final card at least until its clip (if any) finishes.
            const hold = Math.min(MAX_HOLD_MS, Math.max(reduceMotion ? 800 : HOLD_MS, clipDuration(cards[i].id) + 150));
            timers.push(window.setTimeout(() => finish(), hold));
          }
        }, (i - first) * STEP_MS),
      );
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", onKey);
    };
  }, [style, reduceMotion]);

  const card = step >= 0 ? style.cards[step] : null;
  const isFinal = step === style.cards.length - 1;

  return (
    <motion.div
      role="dialog"
      aria-label={`Round start: ${style.cards.map((c) => c.text).join(", ")}`}
      className="fixed inset-0 z-40 grid cursor-pointer place-items-center overflow-hidden bg-ink-950/95"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.25 } }}
      onClick={onDone}
    >
      {/* Sweeping crimson bands behind the text */}
      {!reduceMotion && (
        <>
          <motion.div
            aria-hidden
            className="absolute h-24 w-[160vw] -skew-y-6 bg-accent/15"
            initial={{ x: "-110%" }}
            animate={{ x: "0%" }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          />
          <motion.div
            aria-hidden
            className="absolute h-2 w-[160vw] -skew-y-6 translate-y-16 bg-accent"
            initial={{ x: "110%" }}
            animate={{ x: "0%" }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          />
        </>
      )}

      <div className="relative px-4 text-center">
        <AnimatePresence mode="wait">
          {card && (
            <motion.p
              key={step}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 2.2, skewX: -14 }}
              animate={
                isFinal && !reduceMotion
                  ? { opacity: 1, scale: 1, skewX: -8, x: [0, -14, 12, -8, 6, 0] }
                  : { opacity: 1, scale: 1, skewX: -8 }
              }
              exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.12 } }}
              transition={{ type: "spring", stiffness: 520, damping: 26, x: { duration: 0.4, delay: 0.1 } }}
              className={`font-display font-bold uppercase italic leading-none ${
                isFinal
                  ? "text-6xl text-accent sm:text-9xl"
                  : card.text.length > 14
                    ? "text-4xl text-fg sm:text-6xl"
                    : "text-5xl text-fg sm:text-8xl"
              }`}
              style={{
                textShadow: isFinal ? "4px 4px 0 #05080f, 0 0 40px #ff2e6399" : "4px 4px 0 #05080f",
              }}
            >
              {card.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <p className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] font-mono text-xs uppercase tracking-[0.3em] text-muted">
        {style.tribute} tribute · click or press Enter to skip
      </p>
    </motion.div>
  );
}
