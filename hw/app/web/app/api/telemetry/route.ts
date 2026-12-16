import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { readTelemetry } from "@/lib/telemetry";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireApi(["admin"]);
  if (user instanceof NextResponse) return user;
  return NextResponse.json(await readTelemetry());
}
