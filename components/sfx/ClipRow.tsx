"use client";

import { useState } from "react";
import { previewClip } from "@/lib/sfx";

type Status = "idle" | "playing" | "failed";

export function ClipRow({ id, label, file }: { id: string; label: string; file?: string }) {
  const [status, setStatus] = useState<Status>("idle");

  const onPlay = async () => {
    setStatus("playing");
    const ok = await previewClip(id);
    setStatus(ok ? "idle" : "failed");
  };

  return (
    <li className="flex items-center gap-4 px-4 py-3">
      <span
        className={`w-16 shrink-0 font-mono text-xs font-bold uppercase tracking-wider ${file ? "text-tier-uncommon" : "text-muted"}`}
      >
        {file ? "Found" : "Missing"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-sm text-fg">{id}</p>
        <p className="truncate text-xs text-muted">{file ? decodeURIComponent(file) : label}</p>
      </div>
      {file && (
        <button
          type="button"
          onClick={onPlay}
          disabled={status === "playing"}
          className="h-9 shrink-0 border border-signal px-3 font-mono text-xs font-bold uppercase tracking-wider text-signal hover:bg-signal hover:text-ink-950 disabled:opacity-50"
        >
          {status === "failed" ? "Can't decode" : "▶ Play"}
        </button>
      )}
    </li>
  );
}
