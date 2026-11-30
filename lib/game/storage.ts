// Client-side persistence of daily runs. One localStorage entry per UTC day.
import type { DailyRun } from "./types";

const KEY_PREFIX = "fgc-krillion:run:";

function freshRun(dateKey: string, promptIds: string[]): DailyRun {
  return { version: 2, dateKey, promptIds, guesses: [], reveals: [], current: 0, deadline: null, finished: false };
}

function sameSet(a: unknown, b: string[]): boolean {
  return Array.isArray(a) && a.length === b.length && a.every((id, i) => id === b[i]);
}

export function loadRun(dateKey: string, promptIds: string[]): DailyRun {
  try {
    const raw = window.localStorage.getItem(KEY_PREFIX + dateKey);
    if (!raw) return freshRun(dateKey, promptIds);
    const parsed = JSON.parse(raw) as Partial<DailyRun>;
    // Discard stale or foreign data (old single-prompt runs, or the day's set changed).
    if (
      parsed.version !== 2 ||
      !sameSet(parsed.promptIds, promptIds) ||
      !Array.isArray(parsed.guesses) ||
      !Array.isArray(parsed.reveals) ||
      typeof parsed.current !== "number"
    ) {
      return freshRun(dateKey, promptIds);
    }
    return { ...freshRun(dateKey, promptIds), ...parsed } as DailyRun;
  } catch {
    return freshRun(dateKey, promptIds);
  }
}

/** Wipes the saved run for a day so it can be played again. */
export function clearRun(dateKey: string): void {
  try {
    window.localStorage.removeItem(KEY_PREFIX + dateKey);
  } catch {
    // Nothing persisted to clear.
  }
}

export function saveRun(run: DailyRun): void {
  try {
    window.localStorage.setItem(KEY_PREFIX + run.dateKey, JSON.stringify(run));
  } catch {
    // Storage full or blocked (private mode): the run still works for this session.
  }
}
