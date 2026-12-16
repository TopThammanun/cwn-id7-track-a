// FR coverage beyond the central rules: item detail page (FR-08), GPU-side scripts rehearsal
// (FR-16–FR-18, offline) and the Live Training Dashboard in demo mode (FR-19).
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, hold, jpg, login, reset, submitUI, TAG, test, waitFinal } from "./helpers";

const AI_DIR = fileURLToPath(new URL("../../../app/ai/", import.meta.url));
const DASH_DIR = fileURLToPath(new URL("../../../app/dashboard/", import.meta.url));

test("TC-ITEM-1 หน้ารายละเอียดแสดงจำนวน 3 ยี่ห้อ กรอบ และสถานะ · staff เขตอื่นเปิดไม่ได้", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  await submitUI(page, [jpg("a9_f7_s5.jpg")]);
  const [row] = await waitFinal(page, 1, 30_000);
  await page.getByTestId("result-open").first().click();
  await page.waitForURL(new RegExp(`/items/${row.id}$`));
  await expect(page.getByTestId("item-status")).toHaveAttribute("data-status", "OK");
  await expect(page.locator(".counts b")).toHaveText(["9", "7", "5", "21"]); // cola · fanta · sprite · total
  await expect(page.locator(".photo .box")).toHaveCount(21); // only boxes with conf >= conf_threshold
  await hold(page, 1500);
  await login(page, "staff2");
  await page.goto(`/items/${row.id}`);
  await expect(page).toHaveURL(/\/login/);
  expect((await page.request.get(`/api/items/${row.id}/image`)).status()).toBe(403);
  await hold(page);
});

test("TC-AI-1 ซ้อมสคริปต์ฝั่ง GPU แบบออฟไลน์ (เทรน · serving · วัดผล · loadgen · failover) ผ่านทุกข้อ", async ({ page }) => {
  test.setTimeout(300_000);
  // E4: Python >= 3.10 with hw/app/ai/requirements-offline.txt (pytest · PyYAML · FastAPI · Uvicorn)
  try {
    execFileSync("python", ["-c", "import sys, pytest, yaml, fastapi, uvicorn; assert sys.version_info >= (3, 10)"], {
      cwd: AI_DIR, stdio: "pipe",
    });
  } catch (err) {
    throw new Error(`E4 not met: pip install -r hw/app/ai/requirements-offline.txt (Python >= 3.10)
${err}`);
  }
  let out = "";
  let ok = true;
  try {
    out = execFileSync("python", ["-m", "pytest", "-q", "-p", "no:cacheprovider"], {
      cwd: AI_DIR, encoding: "utf8", stdio: "pipe", timeout: 280_000,
    });
  } catch (err) {
    ok = false;
    out = String((err as { stdout?: string }).stdout ?? err);
  }
  const summary = out.trim().split("\n").at(-1) ?? "";
  await page.setContent(
    `<body style="font:14px ui-monospace,Consolas,monospace;background:#111;color:#e6e6e6;padding:16px">
     <h3 style="color:#ffd600">${TAG} · hw/app/ai · python -m pytest</h3><pre id="out"></pre></body>`,
  );
  await page.locator("#out").evaluate((el, text) => { el.textContent = text; }, out.split("\n").slice(-25).join("\n"));
  await hold(page, 2500);
  expect(ok, out.slice(-2000)).toBe(true);
  expect(summary).toMatch(/\d+ passed/);
  expect(summary).not.toMatch(/failed|error|skipped|xfail|xpass|deselected/);
});

test("TC-DASH-1 Live Training Dashboard โหมด demo มี 4 ช่องและมุมจอครบ", async ({ page }) => {
  test.setTimeout(120_000);
  const server = spawn("node", ["server.mjs", "--demo"], {
    cwd: DASH_DIR,
    env: { ...process.env, TRACK: "A", TAG, NONCE: "u59f6qdhnzm1", DASH_PORT: "3555" },
    stdio: "ignore",
  });
  try {
    await expect.poll(async () => {
      try {
        return (await page.request.get("http://127.0.0.1:3555/")).status();
      } catch {
        return 0;
      }
    }, { timeout: 60_000 }).toBe(200);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("http://127.0.0.1:3555/");
    for (const id of ["#p1", "#p2", "#p3", "#p4"]) await expect(page.locator(id)).toBeVisible();
    await expect(page.locator("#tag")).toContainText(TAG);
    await expect(page.locator("body")).toContainText("u59f6qdhnzm1");
    await expect(page.locator("#clock")).toContainText(/\d{2}:\d{2}:\d{2}/);
    await expect(page.locator("#gpus")).not.toBeEmpty({ timeout: 20_000 });
    await hold(page, 6000);
  } finally {
    server.kill();
  }
});
