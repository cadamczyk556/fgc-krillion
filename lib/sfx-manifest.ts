// Server-only: lists the audio clips dropped into public/sfx/. Never import from a Client Component.
import fs from "node:fs";
import path from "node:path";

const AUDIO_EXT = /\.(mp3|ogg|wav|m4a|webm)$/i;

/** id → public URL, where id is the file name without its extension (e.g. "gg-lets-rock"). */
export function getSfxManifest(): Record<string, string> {
  const dir = path.join(process.cwd(), "public", "sfx");
  let files: string[];
  try {
    files = fs.readdirSync(dir);
  } catch {
    return {};
  }
  const manifest: Record<string, string> = {};
  for (const file of files.sort()) {
    if (!AUDIO_EXT.test(file)) continue;
    const id = file.replace(AUDIO_EXT, "");
    // First match wins if the same id exists in several formats.
    manifest[id] ??= `/sfx/${encodeURIComponent(file)}`;
  }
  return manifest;
}
