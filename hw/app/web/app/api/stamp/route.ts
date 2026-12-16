import { NextResponse } from "next/server";
import { stamp } from "@/lib/stamp";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(stamp());
}
