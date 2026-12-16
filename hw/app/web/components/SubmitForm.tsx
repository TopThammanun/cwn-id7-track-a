"use client";

import { useRef, useState, type FormEvent } from "react";

export default function SubmitForm() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const files = Array.from(fileRef.current?.files ?? []);
    const form = new FormData();
    for (const f of files) form.append("files", f, f.name);
    form.append("urgent", urgent ? "true" : "false");
    setBusy(true);
    try {
      const r = await fetch("/api/batches", { method: "POST", body: form });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        const retry = r.headers.get("Retry-After");
        setError((body.error || `ส่งไม่สำเร็จ (HTTP ${r.status})`) + (retry ? ` · Retry-After: ${retry}` : ""));
        return;
      }
      setSuccess(`รับชุดที่ ${body.batchId} แล้ว ${body.items} ภาพ${body.urgent ? " (ด่วน)" : ""} · ดูผลที่หน้า "ผลการนับ"`);
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <div className="row">
        <input ref={fileRef} type="file" name="files" multiple accept=".jpg,.jpeg,.png,image/jpeg,image/png"
          data-testid="submit-files" />
        <label className="row" style={{ gap: 6, fontWeight: 400 }}>
          <input type="checkbox" data-testid="submit-urgent" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
          ด่วน (ร้านโทรแจ้งของหมด)
        </label>
        <button className="primary" type="submit" data-testid="submit-send" disabled={busy}>
          {busy ? "กำลังส่ง…" : "ส่งชุดนี้"}
        </button>
      </div>
      {error && <div className="error" data-testid="submit-error">{error}</div>}
      {success && <div className="success" data-testid="submit-success">{success}</div>}
    </form>
  );
}
