import { NextResponse } from "next/server";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await q("SELECT 1 FROM dispatcher_state WHERE id = 1");
    return NextResponse.json({ status: "ok" });
  } catch (err) {
    return NextResponse.json({ status: "error", error: (err as Error).message }, { status: 503 });
  }
}
