"use client";

import { registerClips } from "@/lib/sfx";

/** Hands the server-detected clip list (public/sfx/) to the client sound engine. */
export function SfxClips({ clips }: { clips: Record<string, string> }) {
  // Idempotent, cheap, and needed before any effect fires, so register during render.
  registerClips(clips);
  return null;
}
