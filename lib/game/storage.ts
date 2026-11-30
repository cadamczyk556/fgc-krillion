// Client-side persistence of daily runs. One localStorage entry per UTC day.
import type { DailyRun } from "./types";

const KEY_PREFIX = "fgc-krillion:run:";

function freshRun(dateKey: string, promptId: string): DailyRun {
  return { version: 1, dateKey, promptId, guesses: [], finished: false, reveal: null };
}

export function loadRun(dateKey: string, promptId: string): DailyRun {
  try {
    const raw = window.localStorage.getItem(KEY_PREFIX + dateKey);
    if (!raw) return freshRun(dateKey, promptId);
    const parsed = JSON.parse(raw) as Partial<DailyRun>;
    // Discard stale or foreign data (e.g. the prompt rotation changed).
    if (parsed.version !== 1 || parsed.promptId !== promptId || !Array.isArray(parsed.guesses)) {
      return freshRun(dateKey, promptId);
    }
    return { ...freshRun(dateKey, promptId), ...parsed } as DailyRun;
  } catch {
    return freshRun(dateKey, promptId);
  }
}

export function saveRun(run: DailyRun): void {
  try {
    window.localStorage.setItem(KEY_PREFIX + run.dateKey, JSON.stringify(run));
  } catch {
    // Storage full or blocked (private mode): the run still works for this session.
  }
}
