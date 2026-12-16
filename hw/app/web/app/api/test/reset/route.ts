import { NextResponse } from "next/server";
import { tx } from "@/lib/db";
import { bumpGeneration } from "@/lib/bus";
import { testGuard } from "@/lib/testapi";

export const dynamic = "force-dynamic";

/** Clear items, results, overrides and telemetry (users stay) · Dispatcher running · data-seq back to 0. */
export async function POST(req: Request) {
  const denied = testGuard(req);
  if (denied) return denied;
  bumpGeneration();
  await tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(42)");
    await c.query("TRUNCATE overrides, item_blobs, items, batches, upstream_stats");
    await c.query("UPDATE dispatcher_state SET paused = false, seq_counter = 0, urgent_streak = 0 WHERE id = 1");
  });
  return NextResponse.json({ ok: true });
}
