@AGENTS.md

# FGC Krillion

A daily fighting-game (FGC) trivia game in the style of Krillion: each day has a prompt (e.g. "characters with a command grab"), and players score by guessing **valid but obscure** answers. Rarer correct answers score higher.

## Stack

- **Next.js 16 App Router** (`app/` at repo root, no `src/`). This Next version has breaking changes: check `node_modules/next/dist/docs/` before using framework APIs.
- **TypeScript** (strict). No `any` without a comment explaining why.
- **Tailwind CSS v4** (configured in `app/globals.css` via `@import "tailwindcss"`; there is no `tailwind.config`).
- **Framer Motion** for UI animation (guess reveals, score feedback). Use it only in Client Components (`"use client"`).
- **Supabase** (Postgres) for prompts, answers, and guess stats. Uses the **`pg_trgm`** extension for fuzzy matching of guesses to canonical answers.

## Conventions

- Default to Server Components; add `"use client"` only where you need interactivity or animation.
- Validate and score guesses **on the server** (Server Actions or Route Handlers). Never ship the answer list to the client.
- Keep the Supabase service-role key server-only. Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` may reach the browser.
- Fuzzy matching: normalize input (lowercase, trim, strip punctuation) first, then match with `similarity()` / `%` against answers and their aliases. Keep the threshold in one place.
- Rarity score is based on how often an answer has been guessed for that prompt, so record every accepted guess.
- Schema changes go in SQL migrations, not ad-hoc dashboard edits. Enable RLS on every table.
- Prompts are daily: key them by date (UTC) so every player gets the same prompt.

## Commands

- `npm run dev`: start the dev server
- `npm run lint`: ESLint
- `npm run build`: type-check and production build

## Before finishing any task

**Always run `npm run build`** and fix every TypeScript and build error before reporting the task done. If the build can't pass (e.g. missing env vars), say so explicitly.
