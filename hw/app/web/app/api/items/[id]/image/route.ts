import { NextResponse } from "next/server";
import { q } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { getItem, itemExists } from "@/lib/items";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireApi(["staff", "reviewer"]);
  if (user instanceof NextResponse) return user;
  const { id } = await ctx.params;
  const item = await getItem(user, id);
  if (!item) {
    const forbidden = await itemExists(id);
    return NextResponse.json({ error: forbidden ? "ไม่มีสิทธิ์ดูรายการนี้" : "ไม่พบรายการ" }, { status: forbidden ? 403 : 404 });
  }
  const [blob] = await q<{ mime: string; data: Buffer }>("SELECT mime, data FROM item_blobs WHERE item_id = $1", [id]);
  if (!blob) return NextResponse.json({ error: "ไม่พบภาพ" }, { status: 404 });
  return new Response(new Uint8Array(blob.data), {
    headers: { "Content-Type": blob.mime, "Cache-Control": "private, max-age=3600" },
  });
}
