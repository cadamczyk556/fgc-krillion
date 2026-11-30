"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { motion } from "framer-motion";
import type { AnnouncerStyle } from "@/lib/announcers";
import { announce, clipDuration, type ImpactKind } from "@/lib/sfx";

/** Frame-freeze length before the shake releases, like fighting-game hitstop. */
export const HITSTOP_MS = 100;

const COLORS: Record<ImpactKind, string> = {
  rare: "#22d3ee",
  epic: "#ffb020",
  krillion: "#ff2e63",
};

type Props = {
  kind: ImpactKind;
  style: AnnouncerStyle;
  /** Called at t=0: freeze the game root for the hitstop. */
  onHitstop: () => void;
  /** Called when hitstop ends: run the damped shake. */
  onRelease: () => void;
  onDone: () => void;
};

/**
 * Rare+ hit feedback: a held impact frame (hitstop), then release into a screen shake
 * and a callout. "JUST FRAME!" for Rare; the announcer's callout for Epic and Krillion.
 * Not rendered when the user prefers reduced motion (Game.tsx skips it).
 */
export function ImpactCallout({ kind, style, onHitstop, onRelease, onDone }: Props) {
  const [released, setReleased] = useState(false);
  const hitstop = useEffectEvent(() => onHitstop());
  const release = useEffectEvent(() => {
    setReleased(true);
    onRelease();
    if (kind !== "rare") announce(style.callout.id);
  });
  const done = useEffectEvent(() => onDone());

  useEffect(() => {
    hitstop();
    const base = kind === "rare" ? 750 : 1500;
    const holdForClip = kind === "rare" ? 0 : Math.min(4000, clipDuration(style.callout.id) + 300);
    const timers = [
      window.setTimeout(() => release(), HITSTOP_MS),
      window.setTimeout(() => done(), HITSTOP_MS + Math.max(base, holdForClip)),
    ];
    return () => timers.forEach(clearTimeout);
  }, [kind, style]);

  const color = COLORS[kind];
  const text = kind === "rare" ? "Just Frame!" : style.callout.text;
  const frameColor = kind === "krillion" ? "#ffffff" : color;
  const frameOpacity = kind === "krillion" ? 0.6 : 0.3;

  return (
    <motion.div
      aria-live="assertive"
      className="pointer-events-none fixed inset-0 z-40 grid place-items-center overflow-hidden"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
    >
      {/* Hitstop frame: held flat for HITSTOP_MS, then snaps away. */}
      <motion.div
        aria-hidden
        className="absolute inset-0"
        style={{ backgroundColor: frameColor }}
        initial={{ opacity: frameOpacity }}
        animate={{ opacity: released ? 0 : frameOpacity }}
        transition={{ duration: released ? 0.08 : 0 }}
      />

      {released && (
        <>
          <motion.div
            aria-hidden
            className={`absolute w-[160vw] -skew-y-3 ${kind === "rare" ? "h-28 sm:h-36" : "h-40 sm:h-56"}`}
            style={{ backgroundColor: `${color}22`, borderBlock: `3px solid ${color}` }}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.12 }}
          />
          <div className="relative flex flex-col items-center gap-2 px-4 text-center">
            <motion.p
              initial={{ opacity: 0, scale: kind === "rare" ? 2.2 : 3, rotate: -6 }}
              animate={{ opacity: 1, scale: 1, rotate: -4 }}
              transition={{ type: "spring", stiffness: 650, damping: 20 }}
              className={`font-display font-bold uppercase italic leading-none ${
                kind === "krillion"
                  ? "text-6xl sm:text-9xl"
                  : kind === "epic"
                    ? "text-5xl sm:text-8xl"
                    : "text-4xl sm:text-7xl"
              }`}
              style={{ color, textShadow: `5px 5px 0 #05080f, 0 0 40px ${color}aa` }}
            >
              {text}
            </motion.p>
            {kind === "krillion" && (
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="bg-accent px-3 py-1 font-mono text-sm font-bold uppercase tracking-[0.3em] text-ink-950"
              >
                One in a Krillion
              </motion.p>
            )}
          </div>
        </>
      )}
    </motion.div>
  );
}
