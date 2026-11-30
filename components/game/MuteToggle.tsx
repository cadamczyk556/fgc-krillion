"use client";

import { useSyncExternalStore } from "react";
import { isMuted, play, setMuted, subscribeMuted, unlockAudio } from "@/lib/sfx";

export function MuteToggle({ className = "" }: { className?: string }) {
  const muted = useSyncExternalStore(subscribeMuted, isMuted, () => false);
  return (
    <button
      type="button"
      onClick={() => {
        unlockAudio();
        setMuted(!muted);
        if (muted) play("blip");
      }}
      aria-pressed={!muted}
      aria-label={muted ? "Turn sound on" : "Turn sound off"}
      className={`inline-flex h-9 items-center gap-1.5 border border-line bg-ink-900/90 px-2.5 font-mono text-xs font-bold uppercase tracking-[0.15em] transition-colors hover:border-line-strong ${
        muted ? "text-muted" : "text-signal"
      } ${className}`}
    >
      <span aria-hidden className="text-sm leading-none">
        {muted ? "✕" : "♪"}
      </span>
      <span className="hidden sm:inline">{muted ? "SFX off" : "SFX on"}</span>
    </button>
  );
}
