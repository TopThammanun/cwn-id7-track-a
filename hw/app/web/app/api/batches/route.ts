import { NextResponse } from "next/server";
import { tx } from "@/lib/db";
import { requireApi } from "@/lib/auth";
import { wakeDispatcher } from "@/lib/dispatcher";
import {
  imageProblem,
  MAX_ITEMS,
  maxUrgentItems,
  overPendingLimit,
  retryAfterSeconds,
} from "@/lib/rules";

export const dynamic = "force-dynamic";

const reject = (status: number, error: string, headers?: Record<string, string>) =>
  NextResponse.json({ error }, { status, headers });

/** Submit one batch of images (multipart: files[], urgent). Rejections save nothing. */
export async function POST(req: Request) {
  const user = await requireApi(["staff"]);
  if (user instanceof NextResponse) return user;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return reject(400, "ต้องส่งเป็น multipart/form-data");
  }
  const files = form.getAll("files").filter((f): f is File => typeof f === "object" && f !== null && "arrayBuffer" in f);
  const urgentRaw = String(form.get("urgent") ?? "");
  const urgent = ["true", "on", "1", "yes"].includes(urgentRaw.toLowerCase());
  const n = files.length;

  // G1 · batch size 1–30
  if (n === 0) return reject(400, "ต้องเลือกภาพอย่างน้อย 1 ภาพ (G1)");
  if (n > MAX_ITEMS) return reject(400, `ส่งได้ไม่เกิน ${MAX_ITEMS} ภาพต่อชุด แต่ชุดนี้มี ${n} ภาพ (G1)`);
  // G3 · urgent batch at most 5
  const urgentMax = maxUrgentItems();
  if (urgent && n > urgentMax) return reject(400, `ชุดด่วนส่งได้ไม่เกิน 5 ภาพ แต่ชุดนี้มี ${n} ภาพ (G3)`);
  // G2 · JPG/PNG, <= 5 MiB — one bad file rejects the whole batch
  for (const f of files) {
    const problem = imageProblem(f.name, f.size, f.type);
    if (problem) return reject(400, `${problem} — ปฏิเสธทั้งชุด (G2)`);
  }
  const blobs = await Promise.all(files.map(async (f) => Buffer.from(await f.arrayBuffer())));

  const result = await tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(42)");
    if (!urgent) {
      // G6 · P = normal items QUEUED + PROCESSING in the whole system
      const p = await c.query<{ n: string }>(
        "SELECT count(*) AS n FROM items WHERE NOT urgent AND status IN ('QUEUED', 'PROCESSING')",
      );
      const pending = Number(p.rows[0].n);
      if (overPendingLimit(pending, n)) return { rejected: true as const, pending, retry: retryAfterSeconds(pending, n) };
    }
    const b = await c.query<{ id: string }>(
      "INSERT INTO batches (user_id, unit, urgent, item_count) VALUES ($1, $2, $3, $4) RETURNING id",
      [user.id, user.unit, urgent, n],
    );
    const batchId = b.rows[0].id;
    const ids: string[] = [];
    for (let i = 0; i < n; i += 1) {
      const f = files[i];
      const it = await c.query<{ id: string }>(
        `INSERT INTO items (batch_id, unit, urgent, item_name, position, filename)
         VALUES ($1, $2, $3, $4, $5, $4) RETURNING id`,
        [batchId, user.unit, urgent, f.name, i + 1],
      );
      const mime = /\.png$/i.test(f.name) ? "image/png" : "image/jpeg";
      await c.query("INSERT INTO item_blobs (item_id, mime, data) VALUES ($1, $2, $3)", [it.rows[0].id, mime, blobs[i]]);
      ids.push(it.rows[0].id);
    }
    return { rejected: false as const, batchId, ids };
  });

  if (result.rejected) {
    return reject(
      429,
      `คิวงานปกติเต็ม: ค้างอยู่ ${result.pending} ภาพ + ชุดนี้ ${n} ภาพ เกิน 200 · ลองใหม่ใน ${result.retry} วินาที (G6)`,
      { "Retry-After": String(result.retry) },
    );
  }
  wakeDispatcher();
  return NextResponse.json({ batchId: result.batchId, items: result.ids.length, urgent }, { status: 201 });
}
