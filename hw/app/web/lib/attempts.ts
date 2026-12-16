// G5 building blocks with no imports, so tests/attempts.test.ts can run them with node --test and fake timers.

/** G5: an attempt with no complete answer within 60 s is aborted and counts as a failed attempt. */
export const ATTEMPT_TIMEOUT_MS = 60_000;

export type Timed<T> = { ok: true; value: T } | { ok: false; timedOut: boolean; error: Error };

/** Run one call under the G5 deadline; `run` must stop when `signal` aborts (fetch and res.text() do). */
export async function timedCall<T>(run: (signal: AbortSignal) => Promise<T>, ms = ATTEMPT_TIMEOUT_MS): Promise<Timed<T>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return { ok: true, value: await run(ctrl.signal) };
  } catch (err) {
    return { ok: false, timedOut: ctrl.signal.aborted, error: err as Error };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * G5: call attempts `first`..`max` until one succeeds; there is never a call after `max`.
 * `first` > 1 when an item resumes after a restart (attempts made before still count).
 */
export async function runAttempts<T extends { ok: boolean }>(
  first: number,
  max: number,
  call: (attempt: number) => Promise<T>,
  pause: () => Promise<unknown> = async () => {},
): Promise<{ result: T | null; attempts: number }> {
  let result: T | null = null;
  let attempts = first - 1;
  for (let attempt = first; attempt <= max; attempt += 1) {
    attempts = attempt;
    result = await call(attempt);
    if (result.ok) break;
    if (attempt < max) await pause();
  }
  return { result, attempts };
}
