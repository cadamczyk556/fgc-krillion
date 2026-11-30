"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { play } from "@/lib/sfx";

const TAPS_NEEDED = 5;
const TAP_WINDOW_MS = 1500;
const PARRIES = 15;
const PARRY_MS = 110;

/** Easter egg: tap the title 5× fast for a 15-hit parry string, a nod to Evo Moment #37. */
export function ParryEgg({ children }: { children: ReactNode }) {
  const taps = useRef<number[]>([]);
  const timers = useRef<number[]>([]);
  const [parry, setParry] = useState(0); // 0 = idle, 1..15 = parry count, 16 = finale

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const trigger = () => {
    for (let i = 1; i <= PARRIES; i++) {
      timers.current.push(
        window.setTimeout(() => {
          setParry(i);
          play("blip");
        }, i * PARRY_MS),
      );
    }
    timers.current.push(
      window.setTimeout(() => {
        setParry(PARRIES + 1);
        play("impact");
      }, (PARRIES + 1) * PARRY_MS + 150),
    );
    timers.current.push(window.setTimeout(() => setParry(0), (PARRIES + 1) * PARRY_MS + 2000));
  };

  const onTap = () => {
    if (parry !== 0) return;
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < TAP_WINDOW_MS), now];
    if (taps.current.length >= TAPS_NEEDED) {
      taps.current = [];
      trigger();
    }
  };

  return (
    <>
      <div onClick={onTap} className="cursor-default">
        {children}
      </div>
      <AnimatePresence>
        {parry > 0 && (
          <motion.div
            aria-live="polite"
            className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-ink-950/70"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {parry <= PARRIES ? (
              <motion.div
                key={parry}
                initial={{ scale: 1.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.08 }}
                className="flex flex-col items-center gap-2"
              >
                <span
                  className="font-display text-6xl font-bold uppercase italic text-signal sm:text-8xl"
                  style={{ textShadow: "4px 4px 0 #05080f, 0 0 32px #22d3ee" }}
                >
                  Parry
                </span>
                <span className="font-mono text-2xl font-bold text-fg">×{parry}</span>
              </motion.div>
            ) : (
              <motion.div
                initial={{ scale: 2.5, rotate: -8, opacity: 0 }}
                animate={{ scale: 1, rotate: -4, opacity: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 18 }}
                className="flex flex-col items-center gap-3 border-4 border-accent bg-ink-950 px-8 py-5"
              >
                <span className="font-mono text-xs font-bold uppercase tracking-[0.35em] text-muted">
                  Evo 2004
                </span>
                <span className="font-display text-5xl font-bold uppercase italic text-accent sm:text-7xl">
                  Moment #37
                </span>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
