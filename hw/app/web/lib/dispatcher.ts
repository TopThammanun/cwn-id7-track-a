// Dispatcher: takes items from the Outbox (items.status = 'QUEUED') in G4 order, sends each one to
// NGINX (G5: up to 3 attempts), stores the model result and the status computed by lib/rules.ts.
import { q, tx } from "./db";
import { bus, generation } from "./bus";
import { detect, type AiResult } from "./ai";
import { recordUpstream } from "./telemetry";
import { runAttempts } from "./attempts";
import { answerFromRaw, evaluate, MAX_ATTEMPTS, MAX_URGENT_STREAK } from "./rules";

interface Picked {
  id: string;
  filename: string;
  urgent: boolean;
  seq: string;
  attempts: number;
  gen?: number;
}

const g = globalThis as unknown as { __hwDispatcherStarted?: boolean };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Pick the next item. The dispatcher_state row lock serialises pickers, so streak and seq stay exact. */
export async function pickNext(): Promise<Picked | null> {
  return tx(async (c) => {
    const st = await c.query<{ paused: boolean; urgent_streak: number }>(
      "SELECT paused, urgent_streak FROM dispatcher_state WHERE id = 1 FOR UPDATE",
    );
    if (st.rows[0]?.paused) return null;
    const streak = st.rows[0]?.urgent_streak ?? 0;
    // oldest urgent and oldest normal item, read in ONE snapshot
    const heads = await c.query<{ id: string; urgent: boolean }>(
      "SELECT DISTINCT ON (urgent) id, urgent FROM items WHERE status = 'QUEUED' ORDER BY urgent, id",
    );
    const urgentId = heads.rows.find((r) => r.urgent)?.id;
    const normalId = heads.rows.find((r) => !r.urgent)?.id;
    if (!urgentId && !normalId) return null;
    // G4: urgent first, but at most 4 urgent in a row while a normal item is waiting
    const takeUrgent = !!urgentId && (streak < MAX_URGENT_STREAK || !normalId);
    const id = takeUrgent ? urgentId! : normalId!;
    const locked = await c.query<{ seq: string | null }>(
      "SELECT seq FROM items WHERE id = $1 AND status = 'QUEUED' FOR UPDATE SKIP LOCKED",
      [id],
    );
    if (!locked.rows[0]) return null;
    let seq = locked.rows[0].seq;
    if (seq === null) {
      // data-seq = order of the FIRST pick; a requeued item keeps its number
      const r = await c.query<{ seq_counter: string }>(
        "UPDATE dispatcher_state SET seq_counter = seq_counter + 1, urgent_streak = $1 WHERE id = 1 RETURNING seq_counter",
        [takeUrgent ? streak + 1 : 0],
      );
      seq = r.rows[0].seq_counter;
    }
    const item = await c.query<Picked>(
      `UPDATE items SET status = 'PROCESSING', seq = $2, picked_at = now()
        WHERE id = $1 RETURNING id, filename, urgent, seq, attempts`,
      [id, seq],
    );
    // generation read while holding the dispatcher_state lock: a reset bumps it under the same lock
    return item.rows[0] ? { ...item.rows[0], gen: generation() } : null;
  });
}

export async function processItem(item: Picked): Promise<void> {
  const gen = item.gen ?? generation();
  let lastError = `interrupted after ${item.attempts} attempts`;
  // G5 budget counts attempts made before a restart too (attempts is stored before each call)
  const { result } = await runAttempts<AiResult>(
    item.attempts + 1,
    MAX_ATTEMPTS,
    async (attempt) => {
      await q("UPDATE items SET attempts = $2 WHERE id = $1", [item.id, attempt]);
      const r = await detect(item.id, item.filename, attempt);
      await recordUpstream(r.upstream, r.httpStatus, gen);
      if (!(r.ok && r.raw)) {
        lastError = r.error ?? "failed";
        await q("UPDATE items SET upstream = $2, request_id = $3, error = $4 WHERE id = $1", [
          item.id,
          r.upstream,
          r.requestId,
          `attempt ${attempt}: ${lastError}`,
        ]);
      }
      return { ...r, ok: r.ok && !!r.raw };
    },
    () => sleep(300),
  );
  if (result?.ok && result.raw) {
    const answer = answerFromRaw(result.raw);
    const { status, reasons } = evaluate(answer);
    await q(
      `UPDATE items SET status = $2, original_status = $2, raw = $3, answer = $4, reasons = $5,
              upstream = $6, request_id = $7, error = NULL, finished_at = now()
        WHERE id = $1`,
      [item.id, status, JSON.stringify(result.raw), JSON.stringify(answer), reasons.join(" · "), result.upstream, result.requestId],
    );
    bus().emit("item", { id: item.id, status });
    return;
  }
  // G5: 3 failed attempts -> ERROR, no 4th call
  await q(
    `UPDATE items SET status = 'ERROR', original_status = 'ERROR', answer = NULL, finished_at = now(),
            error = $2 WHERE id = $1`,
    [item.id, `failed ${MAX_ATTEMPTS} attempts: ${lastError}`],
  );
  bus().emit("item", { id: item.id, status: "ERROR" });
}

async function waitForWork(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      bus().off("wake", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    bus().on("wake", done);
  });
}

async function worker(n: number): Promise<void> {
  for (;;) {
    try {
      const item = await pickNext();
      if (!item) {
        await waitForWork(250);
        continue;
      }
      await processItem(item);
    } catch (err) {
      console.error(`[dispatcher] worker ${n}:`, (err as Error).message);
      await sleep(1000);
    }
  }
}

export function startDispatcher(): void {
  if (g.__hwDispatcherStarted) return;
  g.__hwDispatcherStarted = true;
  const n = Math.max(1, Number(process.env.DISPATCH_CONCURRENCY || 16));
  console.log(`[dispatcher] starting ${n} workers -> ${process.env.AI_BASE_URL} (AI_MODE=${process.env.AI_MODE})`);
  // items left PROCESSING by a previous web process go back to the Outbox (seq is kept)
  void q("UPDATE items SET status = 'QUEUED' WHERE status = 'PROCESSING'")
    .catch((err) => console.error("[dispatcher] requeue:", (err as Error).message))
    .finally(() => {
      for (let i = 0; i < n; i += 1) void worker(i);
    });
}

export function wakeDispatcher(): void {
  bus().emit("wake");
}
