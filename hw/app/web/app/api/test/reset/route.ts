import { NextResponse } from "next/server";
import { tx } from "@/lib/db";
import { bumpGeneration } from "@/lib/bus";
import { testGuard } from "@/lib/testapi";

export const dynamic = "force-dynamic";

/** Clear items, results, overrides and telemetry (users stay) · Dispatcher running · data-seq back to 0. */
export async function POST(req: Request) {
  const denied = testGuard(req);
  if (denied) return denied;
  await tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(42)");
    // lock order dispatcher_state -> items -> overrides, the same as the picker and the override API
    await c.query("SELECT 1 FROM dispatcher_state WHERE id = 1 FOR UPDATE");
    bumpGeneration(); // pickers are blocked now: everything picked before carries the old generation
    await c.query("TRUNCATE items, batches, overrides, item_blobs, upstream_stats");
    await c.query("UPDATE dispatcher_state SET paused = false, seq_counter = 0, urgent_streak = 0 WHERE id = 1");
  });
  return NextResponse.json({ ok: true });
}
