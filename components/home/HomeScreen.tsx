"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { MuteToggle } from "@/components/game/MuteToggle";
import { TIERS } from "@/components/game/rarity";
import { QUESTION_TIME_MS, QUESTIONS_PER_DAY } from "@/lib/game/rules";
import { play, unlockAudio } from "@/lib/sfx";
import { FireballEgg } from "./eggs/FireballEgg";
import { ParryEgg } from "./eggs/ParryEgg";
import { VolcanoEgg } from "./eggs/VolcanoEgg";

const HOW_TO = [
  { n: "01", text: `${QUESTIONS_PER_DAY} fighting-game questions a day. Everyone gets the same set.` },
  { n: "02", text: `${QUESTION_TIME_MS / 1000} seconds per question. Not on the board? Retype until the clock runs out.` },
  { n: "03", text: "Rarer valid answers go further in the bracket and score more." },
];

export function HomeScreen({ today }: { today: ReactNode }) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  const start = () => {
    unlockAudio();
    play("coin");
    router.push("/play");
  };

  // Enter anywhere on the page (outside buttons/inputs) = Press Start.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.target !== document.body) return;
      unlockAudio();
      play("coin");
      router.push("/play");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <main className="relative flex min-h-dvh flex-col overflow-x-clip">
      <div
        className="absolute right-4 z-20"
        style={{ top: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
      >
        <MuteToggle />
      </div>

      <section className="relative z-10 mx-auto flex w-full max-w-2xl flex-col items-center gap-7 px-4 pt-20 text-center sm:pt-28">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.35em] text-muted">
          Daily FGC trivia · enter the bracket
        </p>

        <ParryEgg>
          <h1
            className="select-none font-display text-6xl font-bold uppercase italic leading-[0.9] text-fg sm:text-8xl"
            style={{ textShadow: "5px 5px 0 #ff2e63, 10px 10px 0 #05080f" }}
          >
            Knowledge
            <br />
            Check
          </h1>
        </ParryEgg>

        <p className="max-w-md text-lg text-muted">Get ready to be knowledge checked :)</p>

        {today}

        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={start}
            className="h-16 bg-accent px-10 font-display text-2xl font-bold uppercase tracking-[0.2em] text-ink-950 shadow-[5px_5px_0_0_#7a1530] transition-transform hover:brightness-110 active:translate-x-[5px] active:translate-y-[5px] active:shadow-none sm:h-[72px] sm:px-14 sm:text-3xl"
          >
            Enter the bracket
          </button>
          <motion.span
            className="font-mono text-xs uppercase tracking-[0.35em] text-muted"
            animate={reduceMotion ? undefined : { opacity: [1, 0.2, 1] }}
            transition={{ duration: 1.4, repeat: Infinity }}
          >
            Press Start · Enter
          </motion.span>
        </div>

        <div className="mt-4 w-full border border-line bg-ink-900/80 text-left">
          <h2 className="border-b border-line px-5 py-3 font-mono text-xs font-bold uppercase tracking-[0.3em] text-muted">
            How to play
          </h2>
          <ol className="flex flex-col divide-y divide-line">
            {HOW_TO.map((step) => (
              <li key={step.n} className="flex items-baseline gap-4 px-5 py-3">
                <span className="font-mono text-sm font-bold text-accent">{step.n}</span>
                <span className="text-base text-fg">{step.text}</span>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2 border-t border-line px-5 py-4">
            {TIERS.map((t) => (
              <span
                key={t.label}
                className="border px-2 py-1 font-mono text-xs font-bold uppercase tracking-wider"
                style={{ borderColor: t.color, color: t.color }}
              >
                {t.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      <VolcanoEgg />
      <FireballEgg />
    </main>
  );
}
