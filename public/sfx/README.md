# Announcer clips & sound effects (bring your own)

No audio ships with this app. Drop your own clips into this folder, named after the ids
below, and they're picked up automatically. No code changes needed.

- Formats: `.mp3`, `.ogg`, `.wav`, `.m4a`, `.webm` (e.g. `gg-lets-rock.mp3`)
- Dev: reload the page. Production: rebuild (`npm run build`) after adding files.
- Check what was detected at **http://localhost:3000/sfx-check** (dev only). It shows
  found/missing ids, flags misspelled files, and has ▶ buttons.

## Announcer lines (silent until you add a clip)

| id | plays when |
|---|---|
| `gg-heaven-or-hell`, `gg-duel-1`, `gg-lets-rock` | Guilty Gear round intro (cards 1–3) |
| `gg-counter` | Guilty Gear rare-answer callout |
| `tekken-get-ready`, `tekken-round-1`, `tekken-fight` | Tekken round intro |
| `tekken-dorya` | Tekken rare-answer callout |
| `sf-round-1`, `sf-ready`, `sf-fight` | Street Fighter round intro |
| `sf-perfect` | Street Fighter rare-answer callout |
| `bb-wheel-of-fate`, `bb-rebel-1`, `bb-action` | BlazBlue round intro |
| `bb-astral-finish` | BlazBlue rare-answer callout |
| `egg-fireball` | Home page ↓ → P easter egg |

## Sound cues (optional: synthesized if missing)

`coin`, `whoosh`, `impact`, `lockIn` (guess submitted), `whiff` (invalid guess), `splash`, `blip`, `fireball`

Hit-confirm and the Rare/Krillion impact + victory chime are always synthesized.

## Tips

- Trim the leading silence so each line lands on its card slam.
- Mono, 96–128 kbps is plenty; keep each clip short (the intro waits up to 4s for the last line).
- Callout clips play as the ~100ms hitstop releases, on top of the synthesized impact, so a dry voice clip works best.

## Rights

Announcer voices from commercial games are copyrighted. Clips you extract or record
yourself are fine for a private/local build, but **don't commit them to a public repo or
deploy them on a public site**. Consider adding `public/sfx/*.mp3` (etc.) to `.gitignore`.
For a public release, use clips you've licensed or recorded with your own voice actor.
