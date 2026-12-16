import { NextResponse } from "next/server";
import { q } from "@/lib/db";
import { createSession, homeFor, SESSION_COOKIE, verifyPassword, type Role } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { username?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const username = String(body.username ?? "").trim();
  const password = String(body.password ?? "");
  const [user] = await q<{ id: number; password_hash: string; role: Role }>(
    "SELECT id, password_hash, role FROM users WHERE username = $1",
    [username],
  );
  if (!user || !verifyPassword(password, user.password_hash)) {
    return NextResponse.json({ error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" }, { status: 401 });
  }
  const token = await createSession(user.id);
  const res = NextResponse.json({ role: user.role, home: homeFor(user.role) });
  res.cookies.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/" });
  return res;
}
