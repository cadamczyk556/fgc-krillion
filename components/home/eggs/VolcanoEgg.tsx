"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "framer-motion";
import { play, unlockAudio } from "@/lib/sfx";

const COUNT_KEY = "fgc-krillion:volcano-throws";

type Phase = "idle" | "throwing" | "caption";

function bumpCount(): number {
  try {
    const next = Number(window.localStorage.getItem(COUNT_KEY) ?? "0") + 1;
    window.localStorage.setItem(COUNT_KEY, String(next));
    return next;
  } catch {
    return 1;
  }
}

const EMBERS = [
  { x: -14, delay: 0, dur: 3.2 },
  { x: 6, delay: 0.8, dur: 2.6 },
  { x: 18, delay: 1.6, dur: 3.6 },
  { x: -4, delay: 2.2, dur: 2.9 },
  { x: 10, delay: 3.1, dur: 3.3 },
];

const SPLASH = [-26, -14, -4, 6, 16, 28];

/**
 * Easter egg: click the volcano. A suited man on the rim gets shoulder-tackled into
 * the crater. A classic family-feud punchline, drawn as original silhouettes.
 */
export function VolcanoEgg() {
  const reduceMotion = useReducedMotion();
  const [scope, animate] = useAnimate<SVGSVGElement>();
  const [phase, setPhase] = useState<Phase>("idle");
  const [count, setCount] = useState(0);
  const resetTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current !== null) clearTimeout(resetTimer.current);
    },
    [],
  );

  const sendHimIn = async () => {
    if (phase !== "idle") return;
    unlockAudio();
    setPhase("throwing");

    if (!reduceMotion) {
      play("whoosh");
      await animate("[data-tackler]", { opacity: 1 }, { duration: 0.15 });
      await animate("[data-tackler]", { x: 0, y: 0 }, { duration: 0.75, ease: "easeIn" });
      play("impact");
      animate("[data-tackler]", { x: [0, 6, 0] }, { duration: 0.3 });
      await animate(
        "[data-victim]",
        { x: [0, -18, -40], y: [0, -60, 14], rotate: [0, -220, -540] },
        { duration: 0.95, ease: "easeOut" },
      );
      animate("[data-victim]", { opacity: 0 }, { duration: 0.1 });
      play("splash");
      await animate("[data-splash]", { opacity: [0, 1, 0], y: [0, -34, -10] }, { duration: 0.8 });
    } else {
      play("splash");
    }

    setCount(bumpCount());
    setPhase("caption");

    resetTimer.current = window.setTimeout(async () => {
      if (!reduceMotion) {
        await animate("[data-tackler]", { opacity: 0 }, { duration: 0.3 });
        animate("[data-tackler]", { x: 55, y: 113 }, { duration: 0 });
        animate("[data-victim]", { x: 0, y: 0, rotate: 0 }, { duration: 0 });
        // He'll be back.
        await animate("[data-victim]", { opacity: 1 }, { duration: 0.8 });
      }
      setPhase("idle");
    }, 2800);
  };

  return (
    <div className="relative mt-auto w-full pt-16">
      <AnimatePresence>
        {phase === "caption" && (
          <motion.div
            className="absolute inset-x-0 top-0 z-10 flex flex-col items-center gap-1 px-4 text-center"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <span className="font-display text-2xl font-bold uppercase italic text-accent sm:text-3xl">
              Thrown off a volcano. Again.
            </span>
            <span className="font-mono text-xs uppercase tracking-[0.3em] text-muted">
              He&apos;ll be back · ×{count}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <svg
        ref={scope}
        viewBox="0 0 800 300"
        preserveAspectRatio="xMidYMax meet"
        className="block h-auto w-full"
        role="img"
        aria-label="A volcano on the horizon"
      >
        <defs>
          <radialGradient id="lava-glow">
            <stop offset="0%" stopColor="#ff7a1a" stopOpacity="0.9" />
            <stop offset="45%" stopColor="#ff2e63" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#ff2e63" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* far ridges */}
        <path d="M0 300 L0 235 L110 190 L200 240 L300 205 L360 250 L480 250 L560 200 L680 235 L800 195 L800 300 Z" fill="#080d18" />

        {/* glow behind the crater */}
        <motion.circle
          cx="400"
          cy="100"
          r="90"
          fill="url(#lava-glow)"
          animate={reduceMotion ? undefined : { opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 3, repeat: Infinity }}
        />

        {/* embers */}
        {!reduceMotion &&
          EMBERS.map((e, i) => (
            <motion.circle
              key={i}
              cx={400 + e.x}
              cy="100"
              r="2"
              fill="#ffb020"
              animate={{ cy: [100, 10], opacity: [0, 1, 0] }}
              transition={{ duration: e.dur, delay: e.delay, repeat: Infinity, ease: "easeOut" }}
            />
          ))}

        {/* the volcano: click it */}
        <g onClick={sendHimIn} className={phase === "idle" ? "cursor-pointer" : undefined}>
          <title>That&apos;s a long way down…</title>
          <path
            d="M230 300 L345 90 L375 90 L385 102 L415 102 L425 90 L455 90 L570 300 Z"
            fill="#0b1220"
            stroke="#24344f"
            strokeWidth="2"
            className="transition-colors hover:stroke-[#3b5379]"
          />
          <ellipse cx="400" cy="102" rx="15" ry="3.5" fill="#ff7a1a" />
          <path d="M393 106 L382 150 L388 196 L380 240" stroke="#ff2e63" strokeOpacity="0.35" strokeWidth="3" fill="none" />
        </g>

        {/* lava splash */}
        <g data-splash opacity="0" transform="translate(400 100)">
          {SPLASH.map((dx, i) => (
            <circle key={i} cx={dx * 0.6} cy={-Math.abs(dx) * 0.4 - 6} r={3 + (i % 3)} fill={i % 2 ? "#ff7a1a" : "#ffb020"} />
          ))}
        </g>

        {/* the man in the suit, standing on the rim */}
        <g transform="translate(440 90)">
          <motion.g
            data-victim
            initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
            style={{ transformBox: "fill-box", originX: 0.5, originY: 0.5 }}
            onClick={sendHimIn}
            className={phase === "idle" ? "cursor-pointer" : undefined}
          >
            <circle cx="0" cy="-40" r="5.5" fill="#c7d2e4" />
            <path d="M-5 -45 L-3 -50 L-1 -46 L1 -51 L3 -46 L5 -50 L6 -44 Z" fill="#c7d2e4" />
            <path d="M-8 -33 L8 -33 L9 -14 L-9 -14 Z" fill="#c7d2e4" />
            <path d="M-1 -33 L1 -33 L0.8 -22 L-0.8 -22 Z" fill="#ff2e63" />
            <rect x="-12" y="-32" width="4" height="16" fill="#c7d2e4" />
            <rect x="8" y="-32" width="4" height="16" fill="#c7d2e4" />
            <rect x="-7" y="-14" width="5.5" height="14" fill="#c7d2e4" />
            <rect x="1.5" y="-14" width="5.5" height="14" fill="#c7d2e4" />
          </motion.g>
        </g>

        {/* the tackler, waiting down the slope */}
        <g transform="translate(462 90)">
          <motion.g data-tackler initial={{ x: 55, y: 113, opacity: 0 }}>
            <g transform="rotate(-22)">
              <circle cx="2" cy="-44" r="6.5" fill="#93a6c6" />
              <path d="M-11 -36 L11 -36 L12 -14 L-12 -14 Z" fill="#93a6c6" />
              <rect x="-22" y="-34" width="12" height="5" fill="#93a6c6" />
              <rect x="-9" y="-14" width="7" height="14" fill="#93a6c6" />
              <rect x="3" y="-14" width="7" height="14" fill="#93a6c6" />
            </g>
          </motion.g>
        </g>

        {/* ground line */}
        <rect x="0" y="296" width="800" height="4" fill="#24344f" />
      </svg>
    </div>
  );
}
