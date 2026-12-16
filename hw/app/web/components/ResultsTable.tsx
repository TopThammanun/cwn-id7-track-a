"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ItemRow } from "@/lib/items";

const STATUSES = ["OK", "WARN", "ALERT", "INVALID"] as const;
const STATUS_TH: Record<string, string> = {
  QUEUED: "รอคิว", PROCESSING: "กำลังนับ", OK: "ปกติ", WARN: "เตือน", ALERT: "เร่งด่วน", INVALID: "ภาพใช้ไม่ได้", ERROR: "ไม่สำเร็จ",
};

export default function ResultsTable({ initial, canOverride }: { initial: ItemRow[]; canOverride: boolean }) {
  const [rows, setRows] = useState(initial);
  const [editing, setEditing] = useState<ItemRow | null>(null);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await fetch("/api/items", { cache: "no-store" });
      if (r.ok) setRows((await r.json()).items);
    } catch {
      /* next tick */
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    const t = setInterval(refresh, 1000);
    return () => clearInterval(t);
  }, [refresh]);

  const pending = rows.filter((r) => r.status === "QUEUED" || r.status === "PROCESSING").length;

  return (
    <div className="card" style={{ padding: 0, overflow: "auto" }}>
      <div className="row" style={{ padding: "10px 14px" }}>
        <span className="hint">ทั้งหมด {rows.length} รายการ · รอ/กำลังนับ {pending} · อัปเดตทุก 1 วินาที</span>
      </div>
      <table>
        <thead>
          <tr>
            <th>#</th><th>ภาพ</th><th>เขต</th><th>ด่วน</th><th>สถานะ</th><th>สถานะเดิม</th>
            <th>โค้ก</th><th>แฟนต้า</th><th>สไปรท์</th><th>seq</th><th>ครั้งที่ส่ง</th><th>upstream</th><th>request id</th>
            <th>รับเมื่อ</th><th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.id}
              data-testid="result-row"
              data-id={r.id}
              data-item={r.item}
              data-unit={r.unit}
              data-urgent={r.urgent ? "true" : "false"}
              data-status={r.status}
              data-original-status={r.originalStatus ?? ""}
              data-seq={r.seq ?? ""}
              data-attempts={r.attempts}
              data-upstream={r.upstream ?? ""}
              data-request-id={r.requestId ?? ""}
            >
              <td className="mono">{r.id}</td>
              <td className="mono">
                <a href={`/items/${r.id}`} data-testid="result-open">{r.item}</a>
              </td>
              <td>{r.unit}</td>
              <td>{r.urgent ? <span className="urgent">ด่วน</span> : ""}</td>
              <td title={r.reasons ?? r.error ?? ""}>
                <span className={`badge b-${r.status}`}>{r.status}</span> <span className="hint">{STATUS_TH[r.status]}</span>
              </td>
              <td>{r.overridden && r.originalStatus ? <span className={`badge b-${r.originalStatus}`}>{r.originalStatus}</span> : ""}</td>
              <td>{r.answer?.cola ?? ""}</td>
              <td>{r.answer?.fanta ?? ""}</td>
              <td>{r.answer?.sprite ?? ""}</td>
              <td className="mono">{r.seq ?? ""}</td>
              <td>{r.attempts}</td>
              <td className="mono">{r.upstream ?? ""}</td>
              <td className="mono" title={r.requestId ?? ""}>{r.requestId ? r.requestId.slice(0, 10) + "…" : ""}</td>
              <td className="mono">{r.receivedAt}</td>
              <td>
                {canOverride && ["OK", "WARN", "ALERT", "INVALID"].includes(r.status) && (
                  <button className="small" data-testid="override-open" onClick={() => setEditing(r)}>
                    แก้ผล
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {editing && (
        <OverrideDialog
          row={editing}
          onClose={() => setEditing(null)}
          onDone={async () => {
            setEditing(null);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function OverrideDialog({ row, onClose, onDone }: { row: ItemRow; onClose: () => void; onDone: () => void }) {
  const [status, setStatus] = useState<string>(row.status);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/items/${row.id}/override`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reason }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(body.error || `แก้ผลไม่สำเร็จ (HTTP ${r.status})`);
        return;
      }
      onDone();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" data-testid="override-dialog" onClick={(e) => e.stopPropagation()}>
        <h2>แก้ผลรายการ {row.item}</h2>
        <p className="hint">
          สถานะปัจจุบัน <b>{row.status}</b> · สถานะเดิมของระบบ <b>{row.originalStatus}</b>
        </p>
        <div className="field">
          <label htmlFor="ov-status">สถานะใหม่</label>
          <select id="ov-status" data-testid="override-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ov-reason">เหตุผล (อย่างน้อย 10 ตัวอักษร)</label>
          <input id="ov-reason" type="text" data-testid="override-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <div className="row">
          <button className="primary" data-testid="override-submit" disabled={busy} onClick={submit}>บันทึก</button>
          <button className="small" onClick={onClose}>ยกเลิก</button>
        </div>
        {error && <div className="error" data-testid="override-error">{error}</div>}
      </div>
    </div>
  );
}
