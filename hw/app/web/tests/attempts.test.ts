import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { ATTEMPT_TIMEOUT_MS, runAttempts, timedCall } from "../lib/attempts.ts";

// G5 with fake timers: a 60 s boundary and three slow attempts run in milliseconds.
beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
afterEach(() => mock.timers.reset());

const flush = () => new Promise((resolve) => setImmediate(resolve));

/** Fake upstream: answers HTTP `status` after `delayMs`, or rejects like fetch when the deadline aborts first. */
function upstream(delayMs: number, status = 200) {
  return (signal: AbortSignal) =>
    new Promise<{ status: number }>((resolve, reject) => {
      const timer = setTimeout(() => resolve({ status }), delayMs);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new Error("This operation was aborted"));
      }, { once: true });
    });
}

/** One attempt the way detect() makes it: deadline + "HTTP 200 = success". */
async function attempt(delayMs: number, status = 200) {
  const t = await timedCall(upstream(delayMs, status));
  return { ok: t.ok && t.value.status === 200, timedOut: !t.ok && t.timedOut };
}

/** Advance the fake clock in 1 s steps until `p` settles. */
async function settle<T>(p: Promise<T>): Promise<{ value: T; elapsedMs: number }> {
  let done = false;
  let elapsedMs = 0;
  p.then(() => { done = true; }, () => { done = true; });
  await flush();
  while (!done) {
    mock.timers.tick(1000);
    elapsedMs += 1000;
    await flush();
    assert.ok(elapsedMs <= 10 * ATTEMPT_TIMEOUT_MS, "never settles");
  }
  return { value: await p, elapsedMs };
}

test("G5 deadline is 60 seconds", () => {
  assert.equal(ATTEMPT_TIMEOUT_MS, 60_000);
});

for (const [delayMs, ok] of [
  [59_000, true],
  [59_999, true],
  [60_000, false],
  [61_000, false],
] as const) {
  test(`G5 answer after ${delayMs} ms ${ok ? "is a success" : "is aborted as a failed attempt (timeout)"}`, async () => {
    const p = attempt(delayMs);
    mock.timers.tick(delayMs);
    const r = await p;
    assert.equal(r.ok, ok);
    assert.equal(r.timedOut, !ok);
  });
}

test("G5 a connection error before the deadline is a failed attempt but not a timeout", async () => {
  const t = await timedCall(async () => {
    throw new Error("connect ECONNREFUSED");
  });
  assert.equal(t.ok, false);
  assert.equal(!t.ok && t.timedOut, false);
});

for (const [name, statuses, okAt] of [
  ["500 then 200 succeeds on attempt 2", [500, 200], 2],
  ["500 twice then 200 succeeds on attempt 3", [500, 500, 200], 3],
  ["three 500s fail after attempt 3", [500, 500, 500, 200], null],
] as const) {
  test(`G5 ${name} and never calls a 4th time`, async () => {
    const calls: number[] = [];
    let pauses = 0;
    const { result, attempts } = await runAttempts(1, 3, async (n) => {
      calls.push(n);
      return { ok: statuses[n - 1] === 200 };
    }, async () => {
      pauses += 1;
    });
    assert.equal(result?.ok, okAt !== null);
    assert.equal(attempts, okAt ?? 3);
    assert.deepEqual(calls, okAt ? [1, 2, 3].slice(0, okAt) : [1, 2, 3]);
    assert.equal(pauses, calls.length - 1, "pause only between attempts");
  });
}

test("G5 three answers slower than 60 s end as failure after exactly 3 aborted attempts", async () => {
  const calls: number[] = [];
  const { value, elapsedMs } = await settle(runAttempts(1, 3, async (n) => {
    calls.push(n);
    return attempt(61_000);
  }));
  assert.equal(value.result?.ok, false);
  assert.equal(value.result?.timedOut, true);
  assert.equal(value.attempts, 3);
  assert.deepEqual(calls, [1, 2, 3]);
  assert.equal(elapsedMs, 3 * 60_000, "each attempt is cut at 60 s");
});

test("G5 a timeout followed by a 59 s answer succeeds on attempt 2", async () => {
  const delays = [61_000, 59_000];
  const { value } = await settle(runAttempts(1, 3, (n) => attempt(delays[n - 1])));
  assert.equal(value.result?.ok, true);
  assert.equal(value.attempts, 2);
});

test("G5 an item resumed after a restart keeps its budget (attempts 1–2 already made)", async () => {
  const calls: number[] = [];
  const { result, attempts } = await runAttempts(3, 3, async (n) => {
    calls.push(n);
    return { ok: false };
  });
  assert.deepEqual(calls, [3]);
  assert.equal(attempts, 3);
  assert.equal(result?.ok, false);
});

test("G5 an item whose 3 attempts are used up is not called again", async () => {
  const calls: number[] = [];
  const { result } = await runAttempts(4, 3, async (n) => {
    calls.push(n);
    return { ok: true };
  });
  assert.deepEqual(calls, []);
  assert.equal(result, null);
});
