import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { q } from "./db";

export type Role = "staff" | "reviewer" | "admin";
export interface SessionUser {
  id: number;
  username: string;
  role: Role;
  unit: string | null;
}

export const SESSION_COOKIE = "hw_session";

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hex] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return timingSafeEqual(actual, expected);
}

export async function createSession(userId: number): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await q("INSERT INTO sessions (token, user_id) VALUES ($1, $2)", [token, userId]);
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  await q("DELETE FROM sessions WHERE token = $1", [token]);
}

export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await q<SessionUser>(
    `SELECT u.id, u.username, u.role, u.unit FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = $1`,
    [token],
  );
  return rows[0] ?? null;
}

export function homeFor(role: Role): string {
  return role === "staff" ? "/submit" : role === "reviewer" ? "/results" : "/telemetry";
}

/** Server pages: anonymous -> /login, wrong role -> /login?denied=1 (G12). */
export async function requirePage(roles: Role[]): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect("/login?denied=1");
  return user;
}

/** API routes: 401 without a session, 403 for a role that is not allowed (G12). */
export async function requireApi(roles: Role[]): Promise<SessionUser | NextResponse> {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "ต้องเข้าสู่ระบบก่อน" }, { status: 401 });
  if (!roles.includes(user.role)) return NextResponse.json({ error: "ไม่มีสิทธิ์ใช้งานส่วนนี้" }, { status: 403 });
  return user;
}
