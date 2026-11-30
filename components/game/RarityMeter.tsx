"use client";

import { useEffect } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import { AnimatedNumber } from "./AnimatedNumber";
import { TIERS, rarityTier } from "./rarity";

type Props = {
  /** Latest correct guess, or undefined before the first hit. */
  last: { depth: number; pickRate: number } | undefined;
  /** Changes on every scored guess so the dive replays even when depth repeats. */
  diveKey: number;
  pending: boolean;
};

const SEGMENT = 100 / TIERS.length;

/**
 * Depth (0–100) → marker position (0–100%). Each tier gets an equal-width segment,
 * so the narrow Epic/Krillion bands stay readable; depth is linear within a segment.
 */
function depthToPosition(depth: number): number {
  const tier = rarityTier(depth);
  const i = TIERS.indexOf(tier);
  const lo = tier.min;
  const hi = (TIERS[i + 1]?.min ?? 101) - 1;
  const frac = Math.min(1, Math.max(0, (depth - lo) / Math.max(1, hi - lo)));
  return SEGMENT * i + SEGMENT * (0.1 + 0.8 * frac);
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function RarityMeter({ last, diveKey, pending }: Props) {
  const reduceMotion = useReducedMotion();
  const depthMv = useMotionValue(0);
  const position = useTransform(depthMv, depthToPosition);
  const markerLeft = useTransform(position, (p) => `${p}%`);
  const fillClip = useTransform(position, (p) => `inset(0 ${100 - p}% 0 0)`);

  const depth = last?.depth ?? null;

  useEffect(() => {
    if (depth === null) {
      depthMv.set(0);
      return;
    }
    if (reduceMotion) {
      depthMv.set(depth);
      return;
    }
    const controls = animate(depthMv, [0, depth], { duration: 1.1, ease: EASE });
    return () => controls.stop();
  }, [depth, diveKey, depthMv, reduceMotion]);

  const tier = depth === null ? null : rarityTier(depth);
  const calloutDelay = reduceMotion ? 0 : 1;

  return (
    <motion.section
      key={tier?.isKrillion ? `glow-${diveKey}` : "meter"}
      className="relative border border-line bg-ink-900/90 px-5 pb-4 pt-5 sm:px-8"
      animate={
        tier?.isKrillion && !reduceMotion
          ? { boxShadow: ["0 0 0 0 #ff2e6300", "0 0 48px 4px #ff2e63aa", "0 0 18px 0 #ff2e6355"] }
          : undefined
      }
      transition={{ delay: calloutDelay, duration: 1.4 }}
      aria-live="polite"
    >
      <div className="flex items-end justify-between gap-4">
        <span className="font-mono text-xs font-bold uppercase tracking-[0.3em] text-muted">Rarity</span>
        <div className="flex items-baseline gap-3 font-mono tabular-nums">
          {last ? (
            <>
              <span className="text-xs uppercase tracking-[0.15em] text-muted">{last.pickRate}% picked</span>
              <AnimatedNumber
                value={last.depth}
                replayKey={diveKey}
                className="text-4xl font-bold leading-none text-fg"
              />
            </>
          ) : (
            <span className="text-4xl font-bold leading-none text-line-strong">00</span>
          )}
        </div>
      </div>

      {/* Bar */}
      <div className="relative mt-5 h-5">
        <div className="absolute inset-0 flex gap-0.5">
          {TIERS.map((t) => (
            <div key={t.label} className="flex-1" style={{ backgroundColor: `${t.color}26` }} />
          ))}
        </div>
        <motion.div className="absolute inset-0 flex gap-0.5" style={{ clipPath: fillClip }}>
          {TIERS.map((t) => (
            <div key={t.label} className="flex-1" style={{ backgroundColor: t.color }} />
          ))}
        </motion.div>
        {depth !== null && (
          <motion.div className="absolute -bottom-1.5 -top-3 w-0" style={{ left: markerLeft }} aria-hidden>
            <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 font-mono text-xs leading-none text-fg">
              ▼
            </span>
            <span className="absolute bottom-0 left-1/2 top-1.5 w-0.5 -translate-x-1/2 bg-fg shadow-[0_0_10px_1px_#ffffffaa]" />
          </motion.div>
        )}
        {pending && !reduceMotion && (
          <motion.div
            aria-hidden
            className="absolute inset-y-0 w-12 bg-gradient-to-r from-transparent via-signal/70 to-transparent"
            initial={{ left: "-12%" }}
            animate={{ left: "100%" }}
            transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
          />
        )}
      </div>

      <div className="mt-2 grid grid-cols-5 gap-0.5">
        {TIERS.map((t) => (
          <span
            key={t.label}
            className="truncate text-center font-mono text-xs font-bold uppercase tracking-wide"
            style={{ color: t.color }}
          >
            {t.short}
          </span>
        ))}
      </div>

      {/* Tier callout */}
      <div className="mt-3 grid h-16 place-items-center overflow-hidden sm:h-20">
        <AnimatePresence mode="wait">
          {tier === null ? (
            <motion.span
              key="idle"
              className="font-mono text-xs uppercase tracking-[0.35em] text-muted"
              animate={reduceMotion ? undefined : { opacity: [1, 0.35, 1] }}
              transition={{ duration: 1.6, repeat: Infinity }}
            >
              {pending ? "Diving…" : "Awaiting dive"}
            </motion.span>
          ) : tier.isKrillion ? (
            <motion.span
              key={`k-${diveKey}`}
              initial={reduceMotion ? false : { opacity: 0, x: -60, skewX: -12 }}
              animate={{ opacity: 1, x: 0, skewX: -12 }}
              exit={{ opacity: 0 }}
              transition={{ delay: calloutDelay, type: "spring", stiffness: 380, damping: 22 }}
              className="bg-accent px-4 py-1 font-display text-3xl font-bold uppercase italic text-ink-950 sm:text-5xl"
            >
              One in a Krillion
            </motion.span>
          ) : (
            <motion.span
              key={`t-${diveKey}`}
              initial={reduceMotion ? false : { opacity: 0, scale: 1.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ delay: calloutDelay, type: "spring", stiffness: 500, damping: 18 }}
              className="font-display text-4xl font-bold uppercase italic sm:text-6xl"
              style={{ color: tier.color, textShadow: `0 0 24px ${tier.color}66` }}
            >
              {tier.label}!
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}
