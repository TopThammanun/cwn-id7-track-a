"use client";

import { useEffect, useState } from "react";
import type { Telemetry } from "@/lib/telemetry";

function gpuGroup(upstream: string): string {
  const port = Number(upstream.split(":").pop());
  if ((port >= 8101 && port <= 8199) || port === 8001) return "GPU 0";
  if ((port >= 8201 && port <= 8299) || port === 8002) return "GPU 1";
  return "-";
}

export default function TelemetryView({ initial }: { initial: Telemetry }) {
  const [t, setT] = useState(initial);
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const r = await fetch("/api/telemetry", { cache: "no-store" });
        if (r.ok) setT(await r.json());
      } catch {
        /* keep */
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <>
      <div className="card">
        <div className="stat">
          งานปกติที่รอ + กำลังประมวลผล
          <b data-testid="telemetry-pending">{t.pending}</b>
        </div>
        <div className="stat">งานด่วนที่ค้าง<b>{t.pendingUrgent}</b></div>
        <div className="stat">Dispatcher<b>{t.paused ? "หยุด" : "ทำงาน"}</b></div>
        <div className="stat">หยิบแล้ว (seq)<b>{t.seq}</b></div>
        <p className="hint">
          เพดาน G6: งานปกติค้างรวมกับชุดใหม่ไม่เกิน 200 ·{" "}
          {Object.entries(t.byStatus).map(([s, n]) => `${s} ${n}`).join(" · ") || "ยังไม่มีรายการ"}
        </p>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr><th>upstream</th><th>กลุ่ม</th><th>สถานะ</th><th>จำนวนคำตอบตั้งแต่ reset</th><th>ตอบล่าสุด (วินาทีที่แล้ว)</th></tr>
          </thead>
          <tbody>
            {t.upstreams.map((u) => (
              <tr key={u.upstream} data-testid="upstream-row" data-upstream={u.upstream} data-state={u.state} data-count={u.count}>
                <td className="mono">{u.upstream}</td>
                <td>{gpuGroup(u.upstream)}</td>
                <td className={u.state}>{u.state}</td>
                <td>{u.count}</td>
                <td>{u.lastOkAgoS ?? "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
