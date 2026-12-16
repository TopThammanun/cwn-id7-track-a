import TelemetryView from "@/components/TelemetryView";
import { requirePage } from "@/lib/auth";
import { readTelemetry } from "@/lib/telemetry";

export const dynamic = "force-dynamic";

export default async function TelemetryPage() {
  await requirePage(["admin"]);
  return (
    <>
      <h1>สถานะระบบ</h1>
      <TelemetryView initial={await readTelemetry()} />
    </>
  );
}
