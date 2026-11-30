"use client";

import { useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { getAnswerBoard } from "@/app/actions";
import type { GuessResult, PublicPrompt, RevealedAnswer } from "@/lib/game/types";
import { MISS_COLOR, rarityTier } from "./rarity";
import { TierBadge } from "./TierBadge";

type Props = { prompts: PublicPrompt[]; guesses: GuessResult[] };

type BoardState = { status: "loading" } | { status: "error" } | { status: "ready"; answers: RevealedAnswer[] };

/** End-of-run review: tap a question to scroll through every answer on its board. */
export function AnswerBoard({ prompts, guesses }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [boards, setBoards] = useState<Record<string, BoardState>>({});
  const [, startTransition] = useTransition();

  const load = (promptId: string) => {
    setBoards((b) => ({ ...b, [promptId]: { status: "loading" } }));
    startTransition(async () => {
      const answers = await getAnswerBoard(promptId).catch(() => null);
      setBoards((b) => ({
        ...b,
        [promptId]: answers ? { status: "ready", answers } : { status: "error" },
      }));
    });
  };

  const toggle = (promptId: string) => {
    if (openId === promptId) {
      setOpenId(null);
      return;
    }
    setOpenId(promptId);
    const board = boards[promptId];
    if (!board || board.status === "error") load(promptId);
  };

  return (
    <section className="flex flex-col gap-2 border-t border-line pt-4">
      <h2 className="flex items-center gap-3 font-mono text-xs font-bold uppercase tracking-[0.3em] text-muted">
        Full board
        <span className="h-px flex-1 bg-line" />
      </h2>
      <ul className="flex flex-col gap-1.5">
        {prompts.map((p, i) => (
          <QuestionRow
            key={p.id}
            prompt={p}
            guess={guesses[i]}
            open={openId === p.id}
            board={boards[p.id]}
            onToggle={() => toggle(p.id)}
            onRetry={() => load(p.id)}
          />
        ))}
      </ul>
    </section>
  );
}

function QuestionRow({
  prompt,
  guess,
  open,
  board,
  onToggle,
  onRetry,
}: {
  prompt: PublicPrompt;
  guess: GuessResult | undefined;
  open: boolean;
  board: BoardState | undefined;
  onToggle: () => void;
  onRetry: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const hit = guess?.status === "correct" ? guess : null;
  const color = hit ? rarityTier(hit.depth).color : MISS_COLOR;
  const panelId = `board-${prompt.id}`;

  return (
    <li className="border border-line bg-ink-950/60">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-stretch text-left transition-colors hover:bg-ink-900"
      >
        <span aria-hidden className="w-1.5 shrink-0" style={{ backgroundColor: color }} />
        <span className="grid w-10 shrink-0 place-items-center font-mono text-xs text-muted">
          {String(prompt.position).padStart(2, "0")}
        </span>
        <span className="flex min-w-0 flex-1 flex-col py-2 pr-2">
          <span className="truncate font-mono text-[0.65rem] uppercase tracking-[0.2em] text-muted">
            {prompt.game} · {prompt.answerCount} answers
          </span>
          <span className="truncate font-display text-base text-fg">{prompt.question}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3 pr-3 font-mono text-sm font-bold tabular-nums">
          <span style={{ color }}>{hit ? `+${hit.depth}` : "✕"}</span>
          <motion.span
            aria-hidden
            className="text-muted"
            animate={{ rotate: open ? 90 : 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
          >
            ▸
          </motion.span>
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            key="panel"
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.25, ease: "easeOut" }}
            className="overflow-hidden border-t border-line"
          >
            <BoardBody board={board} ownPick={hit?.name ?? null} onRetry={onRetry} />
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

function BoardBody({
  board,
  ownPick,
  onRetry,
}: {
  board: BoardState | undefined;
  ownPick: string | null;
  onRetry: () => void;
}) {
  if (!board || board.status === "loading") {
    return (
      <div className="flex animate-pulse flex-col gap-2 p-3" aria-busy="true" aria-label="Loading answers">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-6 bg-ink-900" />
        ))}
      </div>
    );
  }

  if (board.status === "error") {
    return (
      <div className="flex items-center justify-between gap-3 p-3 font-mono text-xs text-muted">
        Couldn&apos;t load this board.
        <button type="button" onClick={onRetry} className="font-bold uppercase tracking-[0.2em] text-signal">
          Retry
        </button>
      </div>
    );
  }

  return (
    <ol className="max-h-72 overflow-y-auto overscroll-contain p-2">
      {board.answers.map((a, i) => {
        const mine = a.name === ownPick;
        return (
          <li
            key={a.name}
            className={`flex items-center justify-between gap-3 px-2 py-1.5 ${mine ? "bg-ink-900 outline outline-1 outline-accent" : ""}`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="w-6 shrink-0 font-mono text-xs tabular-nums text-muted">{i + 1}</span>
              <span className="truncate font-display text-base text-fg">{a.name}</span>
              {mine && (
                <span className="shrink-0 font-mono text-[0.65rem] font-bold uppercase tracking-[0.2em] text-accent">
                  Your pick
                </span>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-3 font-mono text-sm tabular-nums">
              <span className="text-muted">{a.pickRate}%</span>
              <TierBadge depth={a.depth} />
            </span>
          </li>
        );
      })}
    </ol>
  );
}
