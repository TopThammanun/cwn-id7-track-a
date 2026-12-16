"use client";

import { useState, type FormEvent } from "react";

export default function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(body.error || "เข้าสู่ระบบไม่สำเร็จ");
        return;
      }
      window.location.href = body.home || "/";
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor="username">ชื่อผู้ใช้</label>
        <input id="username" type="text" data-testid="login-username" autoComplete="username"
          value={username} onChange={(e) => setUsername(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="password">รหัสผ่าน</label>
        <input id="password" type="password" data-testid="login-password" autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <button className="primary" type="submit" data-testid="login-submit" disabled={busy}>
        เข้าสู่ระบบ
      </button>
      {error && <div className="error" data-testid="login-error">{error}</div>}
    </form>
  );
}
