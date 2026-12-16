import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { dailyReport, todayBangkok, toCsv, validDate } from "@/lib/report";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireApi(["reviewer"]);
  if (user instanceof NextResponse) return user;
  const date = validDate(new URL(req.url).searchParams.get("date")) ?? todayBangkok();
  return new Response(toCsv(await dailyReport(date)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="coolercheck-report-${date}.csv"`,
    },
  });
}
