"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from "react";
import { play } from "@/lib/sfx";
import type { FighterId } from "./engine/fighters";
import { Stage, type StageResult, type StageSfx } from "./engine/stage";
import type { SceneResult } from "./engine/choreography";

export type StageCue = { key: number; result: StageResult };
export type FightStageHandle = {
  skip: () => void;
  /** Dev tooling: step the scene forward by `ms` in 16ms frames, then hold that frame. */
  advanceAndPause: (ms: number) => void;
};

type Props = {
  matchup: [FighterId, FighterId];
  cue: StageCue;
  /** Static frame, no loop; results resolve immediately. */
  reducedMotion: boolean;
  onFinisher?: (result: SceneResult) => void;
  onSceneEnd?: () => void;
  ref?: Ref<FightStageHandle>;
};

/** Minimum gap between impact sounds, so long combos don't stack into noise. */
const SFX_GAP_MS: Record<StageSfx, number> = { impact: 90, whoosh: 120, fireball: 200, super: 400 };

/**
 * Full-viewport fight scene behind the game UI. Two fighters idle in stance; each cue plays
 * a scene whose spectacle scales with the answer's rarity. Purely decorative (aria-hidden).
 */
export function FightStage({ matchup, cue, reducedMotion, onFinisher, onSceneEnd, ref }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const lastSfx = useRef<Partial<Record<StageSfx, number>>>({});

  const finisher = useEffectEvent((r: SceneResult) => onFinisher?.(r));
  const sceneEnd = useEffectEvent(() => onSceneEnd?.());
  const sfx = useEffectEvent((c: StageSfx) => {
    const now = performance.now();
    if (now - (lastSfx.current[c] ?? 0) < SFX_GAP_MS[c]) return;
    lastSfx.current[c] = now;
    play(c === "super" ? "whoosh" : c);
  });
  const initialMatchup = useEffectEvent(() => matchup);

  const paused = useRef(false);
  useImperativeHandle(
    ref,
    () => ({
      skip: () => stageRef.current?.skip(),
      advanceAndPause: (ms: number) => {
        const stage = stageRef.current;
        const ctx = ctxRef.current;
        if (!stage || !ctx) return;
        for (let t = 0; t < ms; t += 16) stage.frame(ctx, 16);
        paused.current = true;
      },
    }),
    [],
  );

  // Create the stage once, size it, and run the loop (or draw one frame for reduced motion).
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const stage = new Stage(initialMatchup(), {
      onFinisher: (r) => finisher(r),
      onSceneEnd: () => sceneEnd(),
      onSfx: (c) => sfx(c),
    });
    stageRef.current = stage;
    ctxRef.current = ctx;
    stage.setFont(getComputedStyle(document.body).fontFamily);

    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stage.resize(w, h);
      if (reducedMotion) stage.frame(ctx, 0);
    };
    fit();
    window.addEventListener("resize", fit);

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      if (!document.hidden) stage.frame(ctx, paused.current ? 0 : dt);
      raf = requestAnimationFrame(loop);
    };
    if (!reducedMotion) raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
      stageRef.current = null;
      ctxRef.current = null;
    };
  }, [reducedMotion]);

  useEffect(() => {
    stageRef.current?.setMatchup(matchup);
    // Reduced motion has no loop, so repaint the still frame with the new fighters.
    if (reducedMotion && ctxRef.current) stageRef.current?.frame(ctxRef.current, 0);
  }, [matchup, reducedMotion]);

  // Play each new cue. With reduced motion there is no scene: resolve it at once.
  const lastKey = useRef(cue.key);
  useEffect(() => {
    if (cue.key === lastKey.current) return;
    lastKey.current = cue.key;
    if (cue.result === "idle") {
      stageRef.current?.play("idle");
      return;
    }
    if (reducedMotion) {
      finisher(cue.result);
      sceneEnd();
      return;
    }
    stageRef.current?.play(cue.result);
  }, [cue, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
