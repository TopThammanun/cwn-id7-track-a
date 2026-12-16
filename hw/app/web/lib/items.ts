import { q } from "./db";
import type { SessionUser } from "./auth";

export interface ItemRow {
  id: string;
  batchId: string;
  item: string;
  unit: string;
  urgent: boolean;
  status: string;
  originalStatus: string | null;
  seq: string | null;
  attempts: number;
  upstream: string | null;
  requestId: string | null;
  answer: { cola: number; fanta: number; sprite: number } | null;
  reasons: string | null;
  error: string | null;
  overridden: boolean;
  receivedAt: string;
}

const COLUMNS = `id, batch_id AS "batchId", item_name AS item, unit, urgent, status, original_status AS "originalStatus",
  seq, attempts, upstream, request_id AS "requestId", answer, reasons, error, overridden,
  to_char(received_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS') AS "receivedAt"`;

/** /results shows every visible item on one page, newest first (no paging, >= 300 rows). */
export async function listItems(user: SessionUser, limit = 2000): Promise<ItemRow[]> {
  if (user.role === "reviewer") {
    return q<ItemRow>(`SELECT ${COLUMNS} FROM items ORDER BY id DESC LIMIT $1`, [limit]);
  }
  return q<ItemRow>(`SELECT ${COLUMNS} FROM items WHERE unit = $1 ORDER BY id DESC LIMIT $2`, [user.unit, limit]);
}

export async function itemExists(id: string): Promise<boolean> {
  if (!/^\d+$/.test(id)) return false;
  return (await q("SELECT 1 FROM items WHERE id = $1", [id])).length > 0;
}

export async function getItem(user: SessionUser, id: string): Promise<ItemRow | null> {
  if (!/^\d+$/.test(id)) return null;
  const rows = await q<ItemRow>(`SELECT ${COLUMNS} FROM items WHERE id = $1`, [id]);
  const row = rows[0];
  if (!row) return null;
  if (user.role === "staff" && row.unit !== user.unit) return null;
  if (user.role === "admin") return null;
  return row;
}
