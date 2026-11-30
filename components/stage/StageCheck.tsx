"use client";

import { useEffect, useRef, useState } from "react";
import { FIGHTERS, FIGHTER_IDS, type FighterId } from "./engine/fighters";
import type { SceneResult } from "./engine/choreography";
import { FightStage, type FightStageHandle, type StageCue } from "./FightStage";

const RESULTS: (SceneResult | "idle")[] = ["idle", "miss", "common", "uncommon", "rare", "epic", "champ"];

const button =
  "border border-line bg-ink-900/90 px-3 py-2 font-mono text-xs font-bold uppercase tracking-[0.15em] text-fg hover:border-signal disabled:opacity-40";

/** Controls for the /stage-check dev page. */
export function StageCheck() {
  const stageRef = useRef<FightStageHandle>(null);
  const [left, setLeft] = useState<FighterId>("ashburn");
  const [right, setRight] = useState<FighterId>("daichi");
  const [cue, setCue] = useState<StageCue>({ key: 0, result: "idle" });
  const [reduced, setReduced] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  // ?play=champ&left=zenko&right=kuroi starts a scene on load; &seek=3000 then jumps that
  // far into it and holds the frame (for headless screenshots).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const isFighter = (v: string | null): v is FighterId => v !== null && v in FIGHTERS;
    const l = q.get("left");
    const r = q.get("right");
    const playResult = q.get("play");
    const seek = Number(q.get("seek") ?? 0);
    const timer = window.setTimeout(() => {
      if (isFighter(l)) setLeft(l);
      if (isFighter(r)) setRight(r);
      if (playResult && (RESULTS as string[]).includes(playResult)) {
        setCue((c) => ({ key: c.key + 1, result: playResult as SceneResult | "idle" }));
      }
    }, 50);
    const seekTimer = seek > 0 ? window.setTimeout(() => stageRef.current?.advanceAndPause(seek), 250) : 0;
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(seekTimer);
    };
  }, []);

  const note = (line: string) => setLog((l) => [`${new Date().toLocaleTimeString()}  ${line}`, ...l].slice(0, 6));

  return (
    <>
      <FightStage
        ref={stageRef}
        matchup={[left, right]}
        cue={cue}
        reducedMotion={reduced}
        onFinisher={(r) => note(`finisher: ${r}`)}
        onSceneEnd={() => note("scene end")}
      />
      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8">
        <header>
          <p className="font-mono text-xs font-bold uppercase tracking-[0.3em] text-accent">Dev only</p>
          <h1 className="font-display text-3xl font-bold text-fg">Fight stage check</h1>
        </header>

        <div className="flex flex-wrap gap-4">
          {(
            [
              ["Left (player)", left, setLeft],
              ["Right", right, setRight],
            ] as const
          ).map(([label, value, set]) => (
            <label key={label} className="flex flex-col gap-1 font-mono text-xs uppercase tracking-[0.15em] text-muted">
              {label}
              <select
                value={value}
                onChange={(e) => set(e.target.value as FighterId)}
                className="border border-line bg-ink-900 px-2 py-1.5 text-fg"
              >
                {FIGHTER_IDS.map((id) => (
                  <option key={id} value={id}>
                    {FIGHTERS[id].name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="flex items-end gap-2 font-mono text-xs uppercase tracking-[0.15em] text-muted">
            <input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} />
            Reduced motion
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {RESULTS.map((r) => (
            <button key={r} type="button" className={button} onClick={() => setCue((c) => ({ key: c.key + 1, result: r }))}>
              {r}
            </button>
          ))}
          <button type="button" className={button} onClick={() => stageRef.current?.skip()}>
            Skip ▸▸
          </button>
        </div>

        <ul className="font-mono text-xs text-muted">
          {log.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </main>
    </>
  );
}
