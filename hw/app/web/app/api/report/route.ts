import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { dailyReport, todayBangkok, validDate } from "@/lib/report";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireApi(["reviewer"]);
  if (user instanceof NextResponse) return user;
  const date = validDate(new URL(req.url).searchParams.get("date")) ?? todayBangkok();
  return NextResponse.json({ date, rows: await dailyReport(date) });
}
