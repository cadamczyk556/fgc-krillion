"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "framer-motion";
import { forfeitQuestion, submitGuess } from "@/app/actions";
import { HYPE_DEPTH, RARE_DEPTH, randomAnnouncer } from "@/lib/announcers";
import { normalizeGuess, QUESTION_TIME_MS, tierForDepth } from "@/lib/game/rules";
import { clearRun, loadRun, saveRun } from "@/lib/game/storage";
import type { DailyRun, GuessResult, PublicPrompt, RevealedAnswer } from "@/lib/game/types";
import { hitConfirm, play, rareImpact, type ImpactKind } from "@/lib/sfx";
import { FightStage, type FightStageHandle, type StageCue } from "@/components/stage/FightStage";
import type { SceneResult } from "@/components/stage/engine/choreography";
import { matchupFor } from "@/components/stage/engine/fighters";
import { GuessBar, type Feedback } from "./GuessBar";
import { GuessLog } from "./GuessLog";
import { ImpactCallout } from "./ImpactCallout";
import { Hud } from "./Hud";
import { PromptCard } from "./PromptCard";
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

  // ----- Fight stage: one matchup per question, a scene per guess -----
  const stageRef = useRef<FightStageHandle>(null);
  const [cue, setCue] = useState<StageCue>({ key: 0, result: "idle" });
  /** While a scene plays the board fades back: a little for small hits, mostly for Epic+. */
  const [scene, setScene] = useState<"none" | "light" | "heavy">("none");
  /** Guess count whose scene has reached its finishing hit (gates the callout). */
  const [finishedCount, setFinishedCount] = useState(0);
  const matchup = useMemo(() => matchupFor(`${dateKey}:${current}`), [dateKey, current]);

  // ----- Question timer: 25s per question; retype until a valid answer or time up -----
  const [now, setNow] = useState(0);
  const msLeft = run.deadline === null ? QUESTION_TIME_MS : Math.min(QUESTION_TIME_MS, run.deadline - now);
  const timeUp = run.deadline !== null && now >= run.deadline;
  /** Normalized attempts on this question that weren't on the board. */
  const [tried, setTried] = useState<string[]>([]);
  const [missKey, setMissKey] = useState(0);
  const lastAttempt = useRef("");
  const forfeiting = useRef(false);

  const startTimer = () => {
    if (run.finished || answered || run.deadline !== null) return;
    commit({ ...run, deadline: Date.now() + QUESTION_TIME_MS });
  };

  /** Lock in this question's result and play its fight scene. */
  const lockIn = (result: GuessResult, reveal: RevealedAnswer[]) => {
    commit({ ...run, guesses: [...run.guesses, result], reveals: [...run.reveals, reveal], deadline: null });
    setInput("");
    setFeedback(null);
    setTried([]);
    lastAttempt.current = "";
    // The fight behind the board: rarer answers get a bigger scene.
    const scene: SceneResult = result.status === "correct" ? tierForDepth(result.depth) : "miss";
    setCue((c) => ({ key: c.key + 1, result: scene }));
    setScene(scene === "epic" || scene === "champ" ? "heavy" : "light");
  };

  const forfeit = () => {
    if (forfeiting.current || answered || run.finished || isPending) return;
    forfeiting.current = true;
    startTransition(async () => {
      const out = await forfeitQuestion(prompt.id, lastAttempt.current).catch(() => null);
      forfeiting.current = false;
      lockIn(out?.result ?? { status: "wrong", input: lastAttempt.current, timedOut: true }, out?.reveal ?? []);
    });
  };
  const onTick = useEffectEvent(() => {
    const t = Date.now();
    setNow(t);
    if (run.deadline !== null && t >= run.deadline) forfeit();
  });

  // Tick while a question's clock is running.
  const clockRunning = run.deadline !== null && !answered && !run.finished;
  useEffect(() => {
    if (!clockRunning) return;
    const id = window.setInterval(() => onTick(), 100);
    return () => window.clearInterval(id);
  }, [clockRunning]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const raw = input.trim();
    if (!raw || run.finished || answered || isPending || timeUp) return;
    if (tried.includes(normalizeGuess(raw))) {
      setFeedback({ tone: "info", text: `Already tried “${raw}”. Try something else.` });
      inputRef.current?.select();
      return;
    }

    startTransition(async () => {
      const outcome = await submitGuess(prompt.id, raw).catch(() => null);
      if (!outcome) {
        setFeedback({ tone: "error", text: "Couldn't check that answer. Try again." });
        return;
      }
      if (outcome.kind === "notOnBoard") {
        // Not a valid answer: no penalty beyond the clock, retype.
        lastAttempt.current = raw;
        setTried((t) => [...t, normalizeGuess(raw)]);
        setMissKey((k) => k + 1);
        setFeedback({ tone: "error", text: `✕ “${raw}” isn't on the board. Try again.` });
        return;
      }
      lockIn(outcome.result, outcome.reveal);
    });
  };

  const nextQuestion = () => {
    stageRef.current?.skip();
    setScene("none");
    setCue((c) => ({ key: c.key + 1, result: "idle" }));
    setTried([]);
    setFeedback(null);
    lastAttempt.current = "";
    if (current + 1 >= total) commit({ ...run, finished: true, deadline: null });
    else commit({ ...run, current: current + 1, deadline: Date.now() + QUESTION_TIME_MS });
  };

  // Click, tap or Esc skips a playing scene straight to its result.
  useEffect(() => {
    if (scene === "none") return;
    const skip = () => stageRef.current?.skip();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") skip();
    };
    window.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", onKey);
    };
  }, [scene]);

  // ----- Presentation: intro, callouts, sound, reset -----
  const reduceMotion = useReducedMotion();
  const [rootRef, animateRoot] = useAnimate<HTMLDivElement>();
  const [announcer, setAnnouncer] = useState(randomAnnouncer);
  // The intro plays before a question's clock starts (a fresh run, or a reload between
  // questions); a reload mid-question resumes the running clock without it.
  const [introPlaying, setIntroPlaying] = useState(() => !run.finished && run.deadline === null);
  const [resets, setResets] = useState(0);
  // Guesses already on the board at mount/reset never replay sounds or callouts.
  const [baseCount, setBaseCount] = useState(() => run.guesses.length);
  const [dismissedImpact, setDismissedImpact] = useState(0);

  // The result sound and callout land on the scene's finishing hit, not on submit. With
  // reduced motion the stage resolves at once, so the sound still plays.
  const handleFinisher = () => {
    const g = run.guesses.at(-1);
    if (!g) return;
    if (g.status === "wrong") play("whiff");
    else if (g.depth >= RARE_DEPTH) rareImpact(impactKind(g.depth));
    else hitConfirm(TIERS.indexOf(rarityTier(g.depth)));
    setFinishedCount(run.guesses.length);
  };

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
    startTimer();
    inputRef.current?.focus();
  };

  const resetRun = () => {
    clearRun(dateKey);
    const fresh = loadRun(dateKey, promptIds);
    stageRef.current?.skip();
    setScene("none");
    setCue((c) => ({ key: c.key + 1, result: "idle" }));
    setFinishedCount(0);
    setRun(fresh);
    setInput("");
    setFeedback(null);
    setTried([]);
    lastAttempt.current = "";
    setBaseCount(0);
    setDismissedImpact(0);
    setResets((r) => r + 1);
    setAnnouncer(randomAnnouncer());
    setIntroPlaying(true);
  };

  // Presentation-only derivation for the rare-hit callout.
  const lastGuess = run.guesses.at(-1);
  const impact =
    !reduceMotion &&
    lastGuess?.status === "correct" &&
    lastGuess.depth >= RARE_DEPTH &&
    run.guesses.length > baseCount &&
    finishedCount === run.guesses.length &&
    dismissedImpact !== run.guesses.length
      ? lastGuess
      : null;

  return (
    <>
      <FightStage
        ref={stageRef}
        matchup={matchup}
        cue={cue}
        reducedMotion={Boolean(reduceMotion)}
        onFinisher={handleFinisher}
        onSceneEnd={() => setScene("none")}
      />
      {/* Overlays sit outside the shaken container so transforms never re-anchor them. */}
      <AnimatePresence>
        {introPlaying && <RoundIntro key={`intro-${resets}`} style={announcer} onDone={endIntro} />}
      </AnimatePresence>
      <AnimatePresence>
        {impact && !introPlaying && (
          <ImpactCallout
            key={`impact-${resets}-${run.guesses.length}`}
            kind={impactKind(impact.depth)}
            onHitstop={freeze}
            onRelease={shake}
            onDone={() => setDismissedImpact(run.guesses.length)}
          />
        )}
      </AnimatePresence>

    <motion.div
      className="relative z-10 w-full"
      animate={{ opacity: scene === "heavy" ? 0.12 : scene === "light" ? 0.5 : 1 }}
      transition={{ duration: scene === "none" ? 0.45 : 0.3 }}
    >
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
            prompts={prompts}
            guesses={run.guesses}
            score={score}
            deepest={deepest}
            onRunback={resetRun}
            runbackDisabled={isPending}
          />
        ) : (
          <>
            <PromptCard key={prompt.id} dateKey={dateKey} prompt={prompt} total={total} />
            {answered ? (
              // Hidden while the fight plays; pops in once the scene ends (or is skipped).
              scene === "none" && (
                <RoundResult
                  key={`result-${resets}-${current}`}
                  guess={currentGuess}
                  reveal={run.reveals[current] ?? []}
                  isLast={current + 1 >= total}
                  onNext={nextQuestion}
                />
              )
            ) : (
              <GuessBar
                key={`bar-${resets}-${current}`}
                onReset={resetRun}
                input={input}
                onInputChange={setInput}
                onSubmit={handleSubmit}
                inputRef={inputRef}
                isPending={isPending}
                msLeft={msLeft}
                totalMs={QUESTION_TIME_MS}
                missKey={missKey}
                canReset={run.guesses.length > 0}
                feedback={feedback}
              />
            )}
          </>
        )}

        <GuessLog guesses={run.guesses} questions={prompts.map((p) => p.question)} />
      </div>
    </div>
    </motion.div>
    </>
  );
}

/** Top 8 (80–94) gets "JUST FRAME!"; Grand Finals "HAPPY BIRTHDAY!"; EVO Champ "EVO MOMENT!". */
function impactKind(depth: number): ImpactKind {
  if (rarityTier(depth).isChamp) return "champ";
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
