"use client";

import { useEffect } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";

type Props = {
  value: number;
  className?: string;
  /** Count up from zero whenever this changes (e.g. a new guess). */
  replayKey?: number;
  duration?: number;
};

/** A monospace-friendly number that counts to its value instead of jumping. */
export function AnimatedNumber({ value, className, replayKey, duration = 1.1 }: Props) {
  const reduceMotion = useReducedMotion();
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => Math.round(v).toLocaleString("en-US"));

  useEffect(() => {
    if (reduceMotion) {
      mv.set(value);
      return;
    }
    const from = replayKey === undefined ? mv.get() : 0;
    const controls = animate(mv, [from, value], { duration, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [value, replayKey, duration, mv, reduceMotion]);

  return <motion.span className={className}>{text}</motion.span>;
}
