import ReportView from "@/components/ReportView";
import { requirePage } from "@/lib/auth";
import { dailyReport, todayBangkok } from "@/lib/report";

export const dynamic = "force-dynamic";

export default async function ReportPage() {
  await requirePage(["reviewer"]);
  const date = todayBangkok();
  return (
    <>
      <h1>รายงานรายวันแยกเขตขาย</h1>
      <ReportView initialDate={date} initialRows={await dailyReport(date)} />
    </>
  );
}
