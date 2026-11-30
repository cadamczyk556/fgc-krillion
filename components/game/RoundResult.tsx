"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type Variants } from "framer-motion";
import type { GuessResult, RevealedAnswer } from "@/lib/game/types";
import { play } from "@/lib/sfx";
import { MISS_COLOR, rarityTier } from "./rarity";
import { TierBadge } from "./TierBadge";

type Props = {
  guess: GuessResult;
  reveal: RevealedAnswer[];
  isLast: boolean;
  onNext: () => void;
};

const SPRING = { type: "spring", stiffness: 260, damping: 20, mass: 0.9 } as const;

const card: Variants = {
  hidden: { opacity: 0, scale: 0.72, y: 48, rotate: -2, filter: "blur(10px)" },
  shown: {
    opacity: 1,
    scale: 1,
    y: 0,
    rotate: 0,
    filter: "blur(0px)",
    transition: { ...SPRING, staggerChildren: 0.09, delayChildren: 0.18 },
  },
};

const item: Variants = {
  hidden: { opacity: 0, y: 14 },
  shown: { opacity: 1, y: 0, transition: SPRING },
};

/**
 * The question's result, popped in once the fight scene is over: the verdict, a points
 * count-up that lands with a punch, the deepest answers, then Next.
 */
export function RoundResult({ guess, reveal, isLast, onNext }: Props) {
  const reduceMotion = useReducedMotion();
  const nextRef = useRef<HTMLButtonElement>(null);

  // Enter advances: focus Next once the verdict is on screen.
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);

  const hit = guess.status === "correct";
  const tier = hit ? rarityTier(guess.depth) : null;
  const color = tier?.color ?? MISS_COLOR;

  return (
    <motion.section
      variants={card}
      initial={reduceMotion ? "shown" : "hidden"}
      animate="shown"
      className="relative flex flex-col gap-4 overflow-hidden border-2 bg-ink-900/95 p-5 sm:p-6"
      style={{ borderColor: color, boxShadow: `0 0 0 1px ${color}33, 0 18px 60px -20px ${color}88` }}
      aria-live="polite"
    >
      {/* Light sweep across the card as it lands */}
      {!reduceMotion && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12"
          style={{ background: `linear-gradient(90deg, transparent, ${color}33, transparent)` }}
          initial={{ x: "0%" }}
          animate={{ x: "450%" }}
          transition={{ duration: 0.9, delay: 0.15, ease: "easeOut" }}
        />
      )}

      {guess.status === "correct" ? (
        <motion.div variants={item} className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.3em]" style={{ color }}>
              Hit · {tier?.label}
            </p>
            <p className="mt-1 font-display text-3xl font-bold leading-tight text-fg">{guess.name}</p>
            <p className="font-mono text-xs text-muted">{guess.pickRate}% of players found it</p>
          </div>
          <PointsCountUp value={guess.depth} color={color} />
        </motion.div>
      ) : (
        <motion.div variants={item}>
          <p className="font-mono text-xs font-bold uppercase tracking-[0.3em] text-miss">
            {guess.timedOut ? "⏱ Time up · +0" : "✕ Miss · +0"}
          </p>
          {guess.input ? (
            <p className="mt-1 font-display text-2xl text-muted line-through decoration-miss decoration-2">
              {guess.input}
            </p>
          ) : (
            <p className="mt-1 font-display text-2xl text-muted">No answer in time</p>
          )}
          <p className="font-mono text-xs text-muted">
            {guess.timedOut ? "No valid answer before the clock ran out." : "Not on the board."}
          </p>
        </motion.div>
      )}

      {reveal.length > 0 && (
        <motion.div variants={item} className="border-t border-line pt-3">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.3em] text-muted">Deepest runs on the board</p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {reveal.map((a) => (
              <motion.li key={a.name} variants={item} className="flex items-center justify-between gap-3">
                <span className="truncate font-display text-base text-fg">{a.name}</span>
                <span className="flex shrink-0 items-center gap-3 font-mono text-sm tabular-nums">
                  <span className="text-muted">{a.pickRate}%</span>
                  <TierBadge depth={a.depth} />
                </span>
              </motion.li>
            ))}
          </ul>
        </motion.div>
      )}

      <motion.button
        variants={item}
        ref={nextRef}
        type="button"
        onClick={onNext}
        className="h-12 self-end bg-accent px-6 font-display text-base font-bold uppercase tracking-[0.2em] text-ink-950 shadow-[3px_3px_0_0_#7a1530] transition-transform hover:brightness-110 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
      >
        {isLast ? "See results ▸" : "Next question ▸"}
      </motion.button>
    </motion.section>
  );
}

/** "+90": counts up with soft ticks, then lands with a scale punch and a glow burst. */
function PointsCountUp({ value, color }: { value: number; color: string }) {
  const reduceMotion = useReducedMotion();
  const mv = useMotionValue(reduceMotion ? value : 0);
  const text = useTransform(mv, (v) => `+${Math.round(v)}`);
  const [landed, setLanded] = useState(Boolean(reduceMotion));

  useEffect(() => {
    if (reduceMotion) {
      // The preference can resolve after the first render: jump straight to the total.
      mv.set(value);
      return;
    }
    let lastTick = 0;
    const controls = animate(mv, value, {
      duration: 0.5 + value / 110,
      delay: 0.3,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        // A tick every ~12 points: fast at first, slowing as the count eases in.
        if (v - lastTick >= 12) {
          lastTick = v;
          play("blip");
        }
      },
      onComplete: () => {
        play("lockIn");
        setLanded(true);
      },
    });
    return () => controls.stop();
  }, [mv, value, reduceMotion]);

  return (
    <div className="relative grid place-items-center px-2">
      {landed && !reduceMotion && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{ background: `radial-gradient(circle, ${color}66 0%, transparent 70%)` }}
          initial={{ scale: 0.4, opacity: 1 }}
          animate={{ scale: 2.4, opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      )}
      <motion.p
        className="relative font-mono text-5xl font-bold tabular-nums sm:text-6xl"
        style={{ color, textShadow: `0 0 ${landed ? 28 : 10}px ${color}aa` }}
        animate={landed && !reduceMotion ? { scale: [1, 1.35, 1] } : undefined}
        transition={{ duration: 0.4, ease: [0.34, 1.56, 0.64, 1] }}
      >
        <motion.span>{text}</motion.span>
      </motion.p>
    </div>
  );
}
