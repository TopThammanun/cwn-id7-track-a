"use client";

import { useEffect, useState } from "react";
import type { ReportRow } from "@/lib/report";

const UNIT_TH: Record<string, string> = { U1: "เขตเหนือ (U1)", U2: "เขตใต้ (U2)" };

export default function ReportView({ initialDate, initialRows }: { initialDate: string; initialRows: ReportRow[] }) {
  const [date, setDate] = useState(initialDate);
  const [rows, setRows] = useState(initialRows);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch(`/api/report?date=${encodeURIComponent(date)}`, { cache: "no-store" });
        if (r.ok && alive) setRows((await r.json()).rows);
      } catch {
        /* keep */
      }
    };
    void load();
    const t = setInterval(load, 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [date]);

  return (
    <div className="card">
      <div className="row" style={{ marginBottom: 12 }}>
        <label htmlFor="report-date">วันที่ส่งภาพ (เวลาไทย)</label>
        <input id="report-date" type="date" data-testid="report-date" value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)} />
        <a className="small" data-testid="report-export-csv" href={`/api/report/csv?date=${date}`}
          download={`coolercheck-report-${date}.csv`}>
          ดาวน์โหลด CSV
        </a>
      </div>
      <table>
        <thead>
          <tr>
            <th>เขต</th><th>ภาพที่ได้ผลแล้ว</th><th>ปกติ</th><th>เตือน</th><th>เร่งด่วน</th><th>ภาพใช้ไม่ได้</th>
            <th>ไม่สำเร็จ</th><th>อัตราปกติ (%)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.unit} data-testid="report-row" className={r.red ? "red-row" : ""}
              data-unit={r.unit} data-ok-rate={r.okRate} data-alert={r.red ? "red" : "none"} data-total={r.total}
              data-n-ok={r.ok} data-n-warn={r.warn} data-n-alert={r.alert} data-n-invalid={r.invalid} data-n-error={r.error}>
              <td>{UNIT_TH[r.unit] ?? r.unit}</td>
              <td>{r.total}</td><td>{r.ok}</td><td>{r.warn}</td><td>{r.alert}</td><td>{r.invalid}</td><td>{r.error}</td>
              <td className={r.red ? "red-rate" : ""}>{r.okRate}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">อัตราปกติ = ปกติ ÷ (ปกติ + เตือน + เร่งด่วน) × 100 ใช้สถานะหลังแก้ · ไม่นับภาพใช้ไม่ได้และไม่สำเร็จ · ต่ำกว่า 60.0 เป็นสีแดง</p>
    </div>
  );
}
