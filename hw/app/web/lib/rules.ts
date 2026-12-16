// CoolerCheck rules · single source of truth for mock mode and GPU mode.
// R1–R4 come from problems/10_coolercheck.md §5, G1–G12 from the central README.
// BUG_MODE=1 plants 3 boundary bugs (see docs/BUGS-SECRET.md); everything else is identical.

export type FinalStatus = "OK" | "WARN" | "ALERT" | "INVALID";
export type Status = "QUEUED" | "PROCESSING" | FinalStatus | "ERROR";
export const FINAL_STATUSES: FinalStatus[] = ["OK", "WARN", "ALERT", "INVALID"];

const SEVERITY: Record<FinalStatus, number> = { OK: 0, WARN: 1, ALERT: 2, INVALID: 3 };

export const MAX_ITEMS = 30; // G1
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // G2
export const PENDING_LIMIT = 200; // G6
export const MAX_URGENT_STREAK = 4; // G4
export const MAX_ATTEMPTS = 3; // G5
export const MIN_REASON_CHARS = 10; // G8
export const RED_BELOW_TENTHS = 600; // G10: ok rate < 60.0 -> red

export function bugMode(): boolean {
  return process.env.BUG_MODE === "1";
}

export function codePoints(s: string): number {
  return [...s.trim()].length;
}

export interface Counts {
  cola: number;
  fanta: number;
  sprite: number;
}

export interface Box {
  cls: string;
  conf: number;
  xyxy: number[];
}

const CLASS_TO_KEY: Record<string, keyof Counts> = { "coca-cola": "cola", fanta: "fanta", sprite: "sprite" };

/** answer = boxes with conf >= conf_threshold counted per class (problem §4). */
export function answerFromRaw(raw: { boxes: Box[]; conf_threshold: number }): Counts {
  const counts: Counts = { cola: 0, fanta: 0, sprite: 0 };
  const thr = Math.round(raw.conf_threshold * 10000); // both have 4 decimals: compare as integers
  for (const b of raw.boxes) {
    const key = CLASS_TO_KEY[b.cls];
    if (key && Math.round(b.conf * 10000) >= thr) counts[key] += 1;
  }
  return counts;
}

/** R1–R4 + G7 (INVALID > ALERT > WARN > OK). Returns the status and the rules that fired. */
export function evaluate(c: Counts, bug = bugMode()): { status: FinalStatus; reasons: string[] } {
  const T = c.cola + c.fanta + c.sprite;
  const N = Math.min(c.cola, c.fanta, c.sprite);
  const hits: Array<[FinalStatus, string]> = [];

  const tooMany = bug ? T >= 45 : T > 45;
  if (T === 0 || tooMany) hits.push(["INVALID", `R4 T=${T}`]);

  const okLine = bug ? T > 20 : T >= 20;
  if (okLine) hits.push(["OK", `R1 T=${T}`]);
  else if (T >= 10) hits.push(["WARN", `R1 T=${T}`]);
  else hits.push(["ALERT", `R1 T=${T}`]);

  if (N === 0) hits.push(["ALERT", `R2 N=${N}`]);
  if (N === 1 || N === 2) hits.push(["WARN", `R3 N=${N}`]);

  let status: FinalStatus = "OK";
  for (const [s] of hits) if (SEVERITY[s] > SEVERITY[status]) status = s;
  const reasons = hits.filter(([s]) => s === status).map(([, r]) => r);
  return { status, reasons };
}

/** G2: JPG or PNG (by extension, falling back to the browser MIME type), not empty, at most 5 MiB. */
export function imageProblem(name: string, size: number, mime: string): string | null {
  const ext = name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  const okMime = ["image/jpeg", "image/pjpeg", "image/png"].includes(mime);
  // a browser MIME that names another type wins over the name (e.g. a GIF or text file renamed to .jpg)
  const otherType = mime !== "" && mime !== "application/octet-stream" && !okMime;
  const okType = !otherType && (ext ? ["jpg", "jpeg", "png"].includes(ext) : okMime);
  if (!okType) return `ไฟล์ ${name} ไม่ใช่ JPG หรือ PNG`;
  if (size === 0) return `ไฟล์ ${name} ว่าง (0 ไบต์)`;
  if (size > MAX_IMAGE_BYTES) return `ไฟล์ ${name} ใหญ่เกิน 5 MB (${size} ไบต์)`;
  return null;
}

/** G3: an urgent batch may hold at most 5 items. */
export function maxUrgentItems(bug = bugMode()): number {
  return bug ? 6 : 5;
}

/** G6: a normal batch of n is accepted when P + n <= 200. */
export function overPendingLimit(pending: number, n: number): boolean {
  return pending + n > PENDING_LIMIT;
}

export function retryAfterSeconds(pending: number, n: number): number {
  return Math.max(60, Math.ceil((pending + n - PENDING_LIMIT) / 8) * 60);
}

/** G8: reason must be at least 10 Unicode code points after trimming. */
export function reasonOk(reason: string): boolean {
  return codePoints(reason) >= MIN_REASON_CHARS;
}

/** G9: OK / (OK + WARN + ALERT) × 100 rounded half up to 1 decimal, as integer tenths (null = NA). */
export function okRateTenths(ok: number, warn: number, alert: number): number | null {
  const d = ok + warn + alert;
  if (d === 0) return null;
  return Math.floor((2 * 1000 * ok + d) / (2 * d));
}

export function formatRate(tenths: number | null): string {
  if (tenths === null) return "NA";
  return `${Math.floor(tenths / 10)}.${tenths % 10}`;
}

/** G10: red when the rate is below 60.0 (compared in integer tenths). */
export function isRed(tenths: number | null): boolean {
  return tenths !== null && tenths < RED_BELOW_TENTHS;
}
