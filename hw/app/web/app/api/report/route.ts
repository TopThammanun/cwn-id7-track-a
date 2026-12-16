import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { dailyReport, todayBangkok, validDate } from "@/lib/report";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireApi(["reviewer"]);
  if (user instanceof NextResponse) return user;
  const param = new URL(req.url).searchParams.get("date");
  const date = param === null || param === "" ? todayBangkok() : validDate(param);
  if (!date) return NextResponse.json({ error: "date ต้องเป็นวันที่จริงรูปแบบ YYYY-MM-DD" }, { status: 400 });
  return NextResponse.json({ date, rows: await dailyReport(date) });
}
