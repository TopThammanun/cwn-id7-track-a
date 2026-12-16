import { test as base, expect, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";

export { expect };

export const TAG = "hw-7a-u59f6q";
export const PASSWORD = "Hw-test-pass";
export const TEST_KEY = process.env.TEST_KEY ?? "hw-test-key";
export const APP_DIR = fileURLToPath(new URL("../../../app/", import.meta.url));
export const GPU0 = "127.0.0.1:8101";
export const GPU1 = "127.0.0.1:8201";
export const FINAL = ["OK", "WARN", "ALERT", "INVALID", "ERROR"];

// 96×54 JPEG; bigger fixtures are this image padded after the EOI marker (the web checks type by extension)
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYzLjI0LjEwMAD/2wBDAAgQEBMQExYWFhYWFhoYGhsbGxoaGhobGxsdHR0iIiIdHR0bGx0dICAiIiUmJSMjIiMmJigoKDAwLi44ODpFRVP/xABMAAEBAAAAAAAAAAAAAAAAAAAABgEBAQAAAAAAAAAAAAAAAAAAAAUQAQAAAAAAAAAAAAAAAAAAAAARAQAAAAAAAAAAAAAAAAAAAAD/wAARCAA2AGADASIAAhEAAxEA/9oADAMBAAIRAxEAPwCFAU0sAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//2Q==",
  "base64",
);
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

export interface Fixture {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export function jpg(name: string, size?: number): Fixture {
  if (!size) return { name, mimeType: "image/jpeg", buffer: JPEG };
  const buffer = Buffer.alloc(size);
  JPEG.copy(buffer);
  return { name, mimeType: "image/jpeg", buffer };
}

export function gif(name: string): Fixture {
  return { name, mimeType: "image/gif", buffer: GIF };
}

/** n files named <prefix>_<i>.jpg, e.g. many("a9_f9_s9", 30) */
export function many(prefix: string, n: number, from = 1): Fixture[] {
  return Array.from({ length: n }, (_, i) => jpg(`${prefix}_${String(i + from).padStart(3, "0")}.jpg`));
}

/** Every test shows its TC id in a small banner so each GIF is self-describing. */
export const test = base.extend<{ banner: void }>({
  banner: [
    async ({ page }, use, testInfo) => {
      await page.addInitScript((title: string) => {
        const add = () => {
          if (document.getElementById("tc-banner")) return;
          const d = document.createElement("div");
          d.id = "tc-banner";
          d.textContent = title;
          Object.assign(d.style, {
            position: "fixed", bottom: "30px", right: "8px", zIndex: "99999", background: "rgba(255,214,0,.95)",
            color: "#111", font: "600 13px ui-monospace, Consolas, monospace", padding: "4px 10px",
            borderRadius: "6px", pointerEvents: "none", maxWidth: "60%",
          });
          document.documentElement.appendChild(d);
        };
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add);
        else add();
      }, testInfo.title);
      await use();
    },
    { auto: true },
  ],
});

export async function reset(page: Page): Promise<void> {
  const r = await page.request.post("/api/test/reset", { headers: { "X-Test-Key": TEST_KEY } });
  expect(r.status(), "POST /api/test/reset").toBe(200);
}

export async function setPaused(page: Page, paused: boolean): Promise<void> {
  const r = await page.request.post("/api/test/dispatcher", {
    headers: { "X-Test-Key": TEST_KEY },
    data: { paused },
  });
  expect(r.status(), "POST /api/test/dispatcher").toBe(200);
}

export async function login(page: Page, username: string): Promise<void> {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByTestId("login-username").fill(username);
  await page.getByTestId("login-password").fill(PASSWORD);
  await page.getByTestId("login-submit").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

export interface SubmitResult {
  status: number;
  retryAfter: string | null;
}

/** Submit one batch through the /submit page and wait for its success or error message. */
export async function submitUI(page: Page, files: Fixture[], urgent = false): Promise<SubmitResult> {
  if (!new URL(page.url()).pathname.startsWith("/submit")) await page.goto("/submit");
  await page.getByTestId("submit-files").setInputFiles(files);
  const box = page.getByTestId("submit-urgent");
  if (urgent) await box.check();
  else await box.uncheck();
  const [resp] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname === "/api/batches" && r.request().method() === "POST"),
    page.getByTestId("submit-send").click(),
  ]);
  const ok = resp.status() < 300;
  await expect(page.getByTestId(ok ? "submit-success" : "submit-error")).toBeVisible();
  return { status: resp.status(), retryAfter: resp.headers()["retry-after"] ?? null };
}

/** Bulk setup through the same API the page uses (cookie of the logged-in user). */
export async function submitAPI(page: Page, files: Fixture[], urgent = false): Promise<number> {
  return (await submitAPIFull(page, files, urgent)).status;
}

/** submitAPI plus the Retry-After header (G6). */
export async function submitAPIFull(page: Page, files: Fixture[], urgent = false): Promise<SubmitResult> {
  const fd = new FormData();
  for (const f of files) fd.append("files", new Blob([new Uint8Array(f.buffer)], { type: f.mimeType }), f.name);
  fd.append("urgent", String(urgent));
  const r = await page.request.post("/api/batches", { multipart: fd });
  return { status: r.status(), retryAfter: r.headers()["retry-after"] ?? null };
}

/** How many of the logged-in user's items are in `status` right now (API, no page needed). */
export async function countStatus(page: Page, status: string): Promise<number> {
  const r = await page.request.get("/api/items");
  expect(r.status(), "GET /api/items").toBe(200);
  return ((await r.json()).items as Array<{ status: string }>).filter((i) => i.status === status).length;
}

export interface Row {
  id: string;
  item: string;
  unit: string;
  urgent: boolean;
  status: string;
  original: string;
  seq: number | null;
  attempts: number;
  upstream: string;
  requestId: string;
}

export async function readRows(page: Page): Promise<Row[]> {
  return page.getByTestId("result-row").evaluateAll((els) =>
    els.map((e) => {
      const d = (e as HTMLElement).dataset;
      return {
        id: d.id ?? "",
        item: d.item ?? "",
        unit: d.unit ?? "",
        urgent: d.urgent === "true",
        status: d.status ?? "",
        original: d.originalStatus ?? "",
        seq: d.seq ? Number(d.seq) : null,
        attempts: Number(d.attempts ?? 0),
        upstream: d.upstream ?? "",
        requestId: d.requestId ?? "",
      };
    }),
  );
}

/** Open /results and wait until exactly n rows are visible and all of them have a final status. */
export async function waitFinal(page: Page, n: number, timeout = 60_000): Promise<Row[]> {
  if (!new URL(page.url()).pathname.startsWith("/results")) await page.goto("/results");
  await expect
    .poll(async () => {
      const rows = await readRows(page);
      return rows.length === n ? rows.filter((r) => FINAL.includes(r.status)).length : -rows.length;
    }, { timeout, intervals: [300, 500, 1000] })
    .toBe(n);
  return readRows(page);
}

/** Wait (through the API, no page needed) until every visible item is final. */
export async function waitAllFinalAPI(page: Page, n: number, timeout = 90_000): Promise<void> {
  await expect
    .poll(async () => {
      const r = await page.request.get("/api/items");
      const items = (await r.json()).items as Array<{ status: string }>;
      return items.length === n ? items.filter((i) => FINAL.includes(i.status)).length : -items.length;
    }, { timeout, intervals: [500, 1000] })
    .toBe(n);
}

/** Keep the final screen on the video for a moment. */
export async function hold(page: Page, ms = 1200): Promise<void> {
  await page.waitForTimeout(ms);
}

export async function reportRow(page: Page, unit: string): Promise<Record<string, string>> {
  return page.locator(`[data-testid="report-row"][data-unit="${unit}"]`).evaluate((e) => ({ ...(e as HTMLElement).dataset }));
}
