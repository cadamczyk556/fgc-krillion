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
import { depthTier } from "@/lib/game/rules";

type Props = {
  /** Depth of the latest correct guess, or null before the first one. */
  depth: number | null;
  /** Changes on every scored guess so the dive replays even when depth repeats. */
  diveKey: number;
};

const TICKS = [0, 25, 50, 75, 100];

export function DepthMeter({ depth, diveKey }: Props) {
  const reduceMotion = useReducedMotion();
  const value = useMotionValue(0);
  const rounded = useTransform(value, (v) => Math.round(v));
  const fillHeight = useTransform(value, (v) => `${v}%`);
  const fillColor = useTransform(
    value,
    [0, 40, 65, 85, 95, 100],
    ["#facc15", "#a3e635", "#2dd4bf", "#38bdf8", "#c084fc", "#c084fc"],
  );

  useEffect(() => {
    const target = depth ?? 0;
    // Replay the dive from the surface for every new guess.
    const controls = animate(value, reduceMotion ? target : [0, target], {
      duration: reduceMotion ? 0 : 1.2,
      ease: [0.22, 1, 0.36, 1],
    });
    return () => controls.stop();
  }, [depth, diveKey, value, reduceMotion]);

  const tier = depth === null ? null : depthTier(depth);

  return (
    <div className="flex flex-col items-center gap-3">
      <span className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400">Depth</span>

      <div className="flex items-stretch gap-2">
        <div className="relative h-72 w-14 overflow-hidden rounded-xl border border-white/10 bg-zinc-900 shadow-inner">
          <motion.div
            className="absolute inset-x-0 top-0 opacity-80"
            style={{ height: fillHeight, backgroundColor: fillColor }}
          />
          {/* Diver marker riding the leading edge of the fill */}
          <motion.div
            className="absolute inset-x-0 h-0.5 bg-white shadow-[0_0_12px_2px_rgba(255,255,255,0.7)]"
            style={{ top: fillHeight }}
          />
        </div>
        <div className="flex h-72 flex-col justify-between py-0.5 font-mono text-[10px] text-zinc-500">
          {TICKS.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>

      <div className="flex h-14 flex-col items-center">
        <motion.span className="font-mono text-3xl font-bold tabular-nums text-white">
          {rounded}
        </motion.span>
        <AnimatePresence mode="wait">
          {tier && (
            <motion.span
              key={`${diveKey}-${tier.label}`}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ delay: reduceMotion ? 0 : 0.9, type: "spring", stiffness: 400, damping: 18 }}
              className="text-xs font-bold uppercase tracking-widest"
              style={{ color: tier.color }}
            >
              {tier.label}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
