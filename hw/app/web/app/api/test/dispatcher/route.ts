import { NextResponse } from "next/server";
import { q } from "@/lib/db";
import { wakeDispatcher } from "@/lib/dispatcher";
import { testGuard } from "@/lib/testapi";

export const dynamic = "force-dynamic";

/** body {"paused": true|false} — pause or resume the Dispatcher (used to test G4 and G6). */
export async function POST(req: Request) {
  const denied = testGuard(req);
  if (denied) return denied;
  let body: { paused?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "body must be JSON" }, { status: 400 });
  }
  if (typeof body.paused !== "boolean") {
    return NextResponse.json({ error: 'body must be {"paused": true|false}' }, { status: 400 });
  }
  await q("UPDATE dispatcher_state SET paused = $1 WHERE id = 1", [body.paused]);
  if (!body.paused) wakeDispatcher();
  return NextResponse.json({ paused: body.paused });
}
