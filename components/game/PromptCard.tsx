import type { PublicPrompt } from "@/lib/game/types";

/** Crimson L-brackets on each corner, like a character-select frame. */
function Corner({ className }: { className: string }) {
  return <span aria-hidden className={`absolute h-3 w-3 border-accent ${className}`} />;
}

export function PromptCard({
  dateKey,
  prompt,
  total,
}: {
  dateKey: string;
  prompt: PublicPrompt;
  total: number;
}) {
  return (
    <section className="relative border border-line bg-ink-900/90 px-5 py-6 sm:px-8 sm:py-8">
      <Corner className="-left-px -top-px border-l-2 border-t-2" />
      <Corner className="-right-px -top-px border-r-2 border-t-2" />
      <Corner className="-bottom-px -left-px border-b-2 border-l-2" />
      <Corner className="-bottom-px -right-px border-b-2 border-r-2" />

      <p className="font-mono text-xs font-bold uppercase tracking-[0.3em] text-accent">
        Q{prompt.position} / {total} · {dateKey} · {prompt.game}
      </p>
      <h1 className="mt-3 font-display text-3xl font-bold leading-tight text-fg sm:text-5xl">
        {prompt.question}
      </h1>
      <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs uppercase tracking-[0.2em] text-muted">
        <span>▲ rarer answers go further in the bracket ▲</span>
        <span className="text-line-strong">/</span>
        <span>{prompt.answerCount} on the board</span>
      </p>
    </section>
  );
}
