import { Pool, type PoolClient } from "pg";

const g = globalThis as unknown as { __hwPool?: Pool };

export function pool(): Pool {
  if (!g.__hwPool) {
    g.__hwPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 24 });
    g.__hwPool.on("error", (err) => console.error("[db] idle client error", err.message));
  }
  return g.__hwPool;
}

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const r = await pool().query(text, params);
  return r.rows as T[];
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (err) {
    await c.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    c.release();
  }
}
