"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { AnimatePresence, useAnimate, useReducedMotion } from "framer-motion";
import { submitGuess } from "@/app/actions";
import { HYPE_DEPTH, RARE_DEPTH, randomAnnouncer } from "@/lib/announcers";
import { clearRun, loadRun, saveRun } from "@/lib/game/storage";
import type { DailyRun, PublicPrompt } from "@/lib/game/types";
import { hitConfirm, play, rareImpact, type ImpactKind } from "@/lib/sfx";
import { GuessBar, type Feedback } from "./GuessBar";
import { GuessLog } from "./GuessLog";
import { ImpactCallout } from "./ImpactCallout";
import { Hud } from "./Hud";
import { PromptCard } from "./PromptCard";
import { RarityMeter } from "./RarityMeter";
import { ResultPanel } from "./ResultPanel";
import { RoundIntro } from "./RoundIntro";
import { RoundResult } from "./RoundResult";
import { TIERS, rarityTier } from "./rarity";

type Props = { dateKey: string; prompts: PublicPrompt[] };

const noopSubscribe = () => () => {};

/** localStorage only exists in the browser, so render the board after hydration. */
export function Game(props: Props) {
  const isClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  return isClient ? <GameBoard {...props} /> : <GameSkeleton />;
}

function GameBoard({ dateKey, prompts }: Props) {
  const total = prompts.length;
  const promptIds = prompts.map((p) => p.id);
  const [run, setRun] = useState<DailyRun>(() => loadRun(dateKey, promptIds));
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const commit = (next: DailyRun) => {
    setRun(next);
    saveRun(next);
  };

  const current = Math.min(run.current, total - 1);
  const prompt = prompts[current];
  const currentGuess = run.guesses[current];
  /** The one guess for this question is spent; its result is on screen. */
  const answered = currentGuess !== undefined;

  const correct = run.guesses.filter((g) => g.status === "correct");
  const score = correct.reduce((sum, g) => sum + g.depth, 0);
  const deepest = correct.reduce<(typeof correct)[number] | undefined>(
    (best, g) => (!best || g.depth > best.depth ? g : best),
    undefined,
  );

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const raw = input.trim();
    if (!raw || run.finished || answered || isPending) return;

    startTransition(async () => {
      const outcome = await submitGuess(prompt.id, raw).catch(() => null);
      if (!outcome) {
        setFeedback({ tone: "error", text: "Couldn't check that guess. Try again." });
        return;
      }
      setInput("");
      setFeedback(null);
      commit({
        ...run,
        guesses: [...run.guesses, outcome.result],
        reveals: [...run.reveals, outcome.reveal],
      });
    });
  };

  const nextQuestion = () => {
    if (current + 1 >= total) commit({ ...run, finished: true });
    else commit({ ...run, current: current + 1 });
  };

  // ----- Presentation: intro, callouts, sound, reset -----
  const reduceMotion = useReducedMotion();
  const [rootRef, animateRoot] = useAnimate<HTMLDivElement>();
  const [announcer, setAnnouncer] = useState(randomAnnouncer);
  const [introPlaying, setIntroPlaying] = useState(() => !run.finished);
  const [resets, setResets] = useState(0);
  // Guesses already on the board at mount/reset never replay sounds or callouts.
  const [baseCount, setBaseCount] = useState(() => run.guesses.length);
  const [dismissedImpact, setDismissedImpact] = useState(0);
  const soundedCount = useRef(run.guesses.length);

  // One sound per new guess: whiff, hit-confirm, or layered rare impact. Lives here (not in
  // the overlay) so it still plays when reduced motion skips the visuals.
  useEffect(() => {
    const n = run.guesses.length;
    const prev = soundedCount.current;
    soundedCount.current = n;
    if (n <= prev) return;
    const g = run.guesses[n - 1];
    if (g.status === "wrong") play("whiff");
    else if (g.depth >= RARE_DEPTH) rareImpact(impactKind(g.depth));
    else hitConfirm(TIERS.indexOf(rarityTier(g.depth)));
  }, [run.guesses]);

  // Hitstop: hold the board slightly scaled and perfectly still...
  const freeze = () => {
    if (!rootRef.current) return;
    animateRoot(rootRef.current, { scale: 1.012, x: 0, y: 0 }, { duration: 0 });
  };
  // ...then release into a sharp, damped shake.
  const shake = () => {
    if (!rootRef.current) return;
    animateRoot(
      rootRef.current,
      { scale: 1, x: [0, -16, 13, -9, 6, -3, 1, 0], y: [0, 5, -4, 2, -1, 0, 0, 0] },
      { duration: 0.38, ease: "easeOut", scale: { duration: 0.08 } },
    );
  };

  const endIntro = () => {
    setIntroPlaying(false);
    inputRef.current?.focus();
  };

  const resetRun = () => {
    clearRun(dateKey);
    const fresh = loadRun(dateKey, promptIds);
    soundedCount.current = 0;
    setRun(fresh);
    setInput("");
    setFeedback(null);
    setBaseCount(0);
    setDismissedImpact(0);
    setResets((r) => r + 1);
    setAnnouncer(randomAnnouncer());
    setIntroPlaying(true);
  };

  // Presentation-only derivations for the meter and callouts.
  const lastGuess = run.guesses.at(-1);
  const meterHit = currentGuess?.status === "correct" ? currentGuess : undefined;
  const impact =
    !reduceMotion &&
    lastGuess?.status === "correct" &&
    lastGuess.depth >= RARE_DEPTH &&
    run.guesses.length > baseCount &&
    dismissedImpact !== run.guesses.length
      ? lastGuess
      : null;

  return (
    <>
      {/* Overlays sit outside the shaken container so transforms never re-anchor them. */}
      <AnimatePresence>
        {introPlaying && <RoundIntro key={`intro-${resets}`} style={announcer} onDone={endIntro} />}
      </AnimatePresence>
      <AnimatePresence>
        {impact && !introPlaying && (
          <ImpactCallout
            key={`impact-${resets}-${run.guesses.length}`}
            kind={impactKind(impact.depth)}
            style={announcer}
            onHitstop={freeze}
            onRelease={shake}
            onDone={() => setDismissedImpact(run.guesses.length)}
          />
        )}
      </AnimatePresence>

    <div ref={rootRef} className="flex w-full flex-col gap-5">

      <Hud
        guesses={run.guesses}
        total={total}
        current={current}
        bestDepth={deepest?.depth ?? null}
        score={score}
        finished={run.finished}
      />

      <div className="flex flex-col gap-5 pt-3 sm:pt-6">
        {run.finished ? (
          <ResultPanel
            dateKey={dateKey}
            total={total}
            guesses={run.guesses}
            score={score}
            deepest={deepest}
            onRunback={resetRun}
            runbackDisabled={isPending}
          />
        ) : (
          <>
            <PromptCard key={prompt.id} dateKey={dateKey} prompt={prompt} total={total} />
            <RarityMeter last={meterHit} diveKey={run.guesses.length} pending={isPending} />
            {answered ? (
              <RoundResult
                key={`result-${resets}-${current}`}
                guess={currentGuess}
                reveal={run.reveals[current] ?? []}
                isLast={current + 1 >= total}
                onNext={nextQuestion}
              />
            ) : (
              <GuessBar
                key={`bar-${resets}-${current}`}
                onReset={resetRun}
                input={input}
                onInputChange={setInput}
                onSubmit={handleSubmit}
                inputRef={inputRef}
                isPending={isPending}
                questionsLeft={total - current}
                total={total}
                canReset={run.guesses.length > 0}
                feedback={feedback}
              />
            )}
          </>
        )}

        <GuessLog guesses={run.guesses} questions={prompts.map((p) => p.question)} />
      </div>
    </div>
    </>
  );
}

/** Rare (80–94) gets "JUST FRAME!"; Epic and Krillion get the announcer callout. */
function impactKind(depth: number): ImpactKind {
  if (rarityTier(depth).isKrillion) return "krillion";
  return depth >= HYPE_DEPTH ? "epic" : "rare";
}

function SkeletonBlock({ className }: { className: string }) {
  return <div className={`border border-line bg-ink-900 ${className}`} />;
}

export function GameSkeleton() {
  return (
    <div className="flex w-full animate-pulse flex-col gap-5" aria-busy="true" aria-label="Loading today's prompt">
      <div className="-mx-4 flex items-center justify-between border-b border-line px-4 py-2.5">
        <SkeletonBlock className="h-12 w-20" />
        <SkeletonBlock className="h-8 w-28" />
        <SkeletonBlock className="h-12 w-20" />
      </div>
      <div className="flex flex-col gap-5 pt-3 sm:pt-6">
        <SkeletonBlock className="h-44 sm:h-52" />
        <SkeletonBlock className="h-48" />
        <div className="flex items-center gap-3">
          <div className="h-14 w-14 rounded-full border-4 border-line" />
          <SkeletonBlock className="h-14 flex-1" />
          <SkeletonBlock className="h-14 w-24" />
        </div>
      </div>
    </div>
  );
}
