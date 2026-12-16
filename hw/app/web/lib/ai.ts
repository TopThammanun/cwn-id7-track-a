import { q } from "./db";
import type { Box } from "./rules";

export interface AiRaw {
  boxes: Box[];
  conf_threshold: number;
  imgsz: number;
}

export interface AiResult {
  ok: boolean;
  httpStatus: number; // 0 = no HTTP response (connection error / timeout)
  upstream: string | null;
  requestId: string | null;
  raw: AiRaw | null;
  error: string | null;
}

const TIMEOUT_MS = 60_000; // G5: more than 60 s counts as a failed attempt

function isRaw(x: unknown): x is AiRaw {
  const r = x as AiRaw;
  return !!r && Array.isArray(r.boxes) && typeof r.conf_threshold === "number" &&
    r.boxes.every((b) => typeof b?.cls === "string" && typeof b?.conf === "number");
}

/** One attempt: Dispatcher -> NGINX -> upstream (POST /v1/detect, API contract in docs/DESIGN.md). */
export async function detect(itemId: string, filename: string, attempt: number): Promise<AiResult> {
  const [blob] = await q<{ data: Buffer }>("SELECT data FROM item_blobs WHERE item_id = $1", [itemId]);
  if (!blob) {
    return { ok: false, httpStatus: 0, upstream: null, requestId: null, raw: null, error: "image missing" };
  }
  const base = (process.env.AI_BASE_URL || "http://nginx:8080").replace(/\/$/, "");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/v1/detect`, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${process.env.AI_API_KEY || ""}`,
        "Content-Type": "application/json",
        "X-Attempt": String(attempt),
      },
      body: JSON.stringify({ id: itemId, filename, image_b64: Buffer.from(blob.data).toString("base64") }),
    });
    const upstream = res.headers.get("x-upstream");
    const requestId = res.headers.get("x-request-id");
    const text = await res.text();
    if (res.status !== 200) {
      return { ok: false, httpStatus: res.status, upstream, requestId, raw: null, error: `HTTP ${res.status}` };
    }
    let body: { raw?: unknown };
    try {
      body = JSON.parse(text);
    } catch {
      return { ok: false, httpStatus: 200, upstream, requestId, raw: null, error: "response is not JSON" };
    }
    if (!isRaw(body.raw)) {
      return { ok: false, httpStatus: 200, upstream, requestId, raw: null, error: "response has no raw.boxes" };
    }
    return { ok: true, httpStatus: 200, upstream, requestId, raw: body.raw, error: null };
  } catch (err) {
    const msg = ctrl.signal.aborted ? "timeout > 60 s" : `connect: ${(err as Error).message}`;
    return { ok: false, httpStatus: 0, upstream: null, requestId: null, raw: null, error: msg };
  } finally {
    clearTimeout(timer);
  }
}
