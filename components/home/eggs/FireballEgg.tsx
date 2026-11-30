"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { announce, play, unlockAudio } from "@/lib/sfx";

// Quarter-circle forward + punch: ↓ (↘) → P, all within the window.
const INPUT_WINDOW_MS = 1200;

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

/** Easter egg: type ↓ → P with the arrow keys to throw a fireball across the screen. */
export function FireballEgg() {
  const reduceMotion = useReducedMotion();
  const buffer = useRef<{ key: string; t: number }[]>([]);
  const [shots, setShots] = useState<number[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.repeat) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const now = performance.now();
      buffer.current = [...buffer.current.filter((k) => now - k.t < INPUT_WINDOW_MS), { key, t: now }].slice(-4);

      const keys = buffer.current.map((k) => k.key);
      const p = keys.lastIndexOf("p");
      if (p < 0 || p !== keys.length - 1) return;
      const right = keys.lastIndexOf("ArrowRight", p);
      const down = keys.lastIndexOf("ArrowDown", right);
      if (right < 0 || down < 0) return;

      buffer.current = [];
      unlockAudio();
      play("fireball");
      announce("egg-fireball");
      setShots((s) => [...s, now]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
      <AnimatePresence>
        {shots.map((id) => (
          <motion.div
            key={id}
            className="absolute top-[45%] flex items-center"
            initial={{ left: "-20%", opacity: 1 }}
            animate={{ left: "110%" }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 1.3, ease: "linear" }}
            onAnimationComplete={() => setShots((s) => s.filter((x) => x !== id))}
          >
            {/* trailing wisps */}
            {[0.25, 0.45, 0.7].map((o, i) => (
              <span
                key={i}
                className="-mr-6 rounded-full bg-signal blur-md"
                style={{ opacity: o, width: 28 + i * 14, height: 28 + i * 14 }}
              />
            ))}
            <motion.span
              className="h-24 w-24 rounded-full"
              style={{
                background: "radial-gradient(circle at 60% 50%, #ffffff 0%, #a5f3fc 25%, #22d3ee 55%, transparent 72%)",
                boxShadow: "0 0 60px 20px #22d3ee88",
              }}
              animate={reduceMotion ? undefined : { scale: [1, 1.12, 0.95, 1.08, 1] }}
              transition={{ duration: 0.3, repeat: Infinity }}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
