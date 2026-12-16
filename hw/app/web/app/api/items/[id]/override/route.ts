import { NextResponse } from "next/server";
import { tx } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { FINAL_STATUSES, reasonOk, type FinalStatus } from "@/lib/rules";

export const dynamic = "force-dynamic";

/** G8: reviewer only · reason >= 10 code points · keeps the original status, who and when. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireApi(["reviewer"]);
  if (user instanceof NextResponse) return user;
  const { id } = await ctx.params;
  let body: { status?: unknown; reason?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || typeof body.status !== "string" || typeof body.reason !== "string") {
    return NextResponse.json({ error: "status และ reason ต้องเป็นข้อความ" }, { status: 400 });
  }
  const status = body.status as FinalStatus;
  const reason = body.reason;
  if (!FINAL_STATUSES.includes(status)) {
    return NextResponse.json({ error: "สถานะใหม่ต้องเป็น OK · WARN · ALERT · INVALID" }, { status: 400 });
  }
  if (!reasonOk(reason)) {
    return NextResponse.json({ error: "เหตุผลต้องยาวอย่างน้อย 10 ตัวอักษร (G8)" }, { status: 400 });
  }
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: "ไม่พบรายการ" }, { status: 404 });

  const out = await tx(async (c) => {
    const cur = await c.query<{ status: string }>("SELECT status FROM items WHERE id = $1 FOR UPDATE", [id]);
    const from = cur.rows[0]?.status;
    if (!from) return { code: 404, error: "ไม่พบรายการ" };
    if (from === "QUEUED" || from === "PROCESSING") return { code: 409, error: "รายการยังประมวลผลไม่เสร็จ" };
    if (from === "ERROR") return { code: 409, error: "รายการที่ประมวลผลไม่สำเร็จ (ERROR) แก้ผลไม่ได้ ให้ส่งใหม่" };
    await c.query(
      `INSERT INTO overrides (item_id, from_status, to_status, reason, user_id, username)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, from, status, reason.trim(), user.id, user.username],
    );
    await c.query("UPDATE items SET status = $2, overridden = true WHERE id = $1", [id, status]);
    return { code: 200, from };
  });
  if (out.code !== 200) return NextResponse.json({ error: out.error }, { status: out.code });
  return NextResponse.json({ id, from: out.from, to: status });
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireApi(["reviewer"]);
  if (user instanceof NextResponse) return user;
  const { id } = await ctx.params;
  if (!/^\d+$/.test(id)) return NextResponse.json({ history: [] });
  const { q } = await import("@/lib/db");
  const history = await q(
    `SELECT from_status AS "from", to_status AS "to", reason, username,
            to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS') AS at
       FROM overrides WHERE item_id = $1 ORDER BY id`,
    [id],
  );
  return NextResponse.json({ history });
}
