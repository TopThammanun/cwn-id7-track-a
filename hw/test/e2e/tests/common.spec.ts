// Central-rule test cases G1–G12, login, telemetry and failover (TC ids in hw/test/TEST-PLAN.md).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import {
  APP_DIR, expect, gif, GPU0, GPU1, hold, jpg, login, many, readRows, reportRow, reset, setPaused,
  countStatus, submitAPI, submitAPIFull, submitUI, TAG, test, waitAllFinalAPI, waitFinal,
} from "./helpers";

const MIB5 = 5 * 1024 * 1024;

function compose(...args: string[]): void {
  execFileSync("docker", ["compose", ...args], { cwd: APP_DIR, stdio: "pipe" });
}

function rowOf(page: Page, item: string) {
  return page.locator(`[data-testid="result-row"][data-item="${item}"]`);
}

test("TC-ENV-1 /api/health ตอบ ok และ build-stamp ครบ", async ({ page }) => {
  const h = await page.request.get("/api/health");
  expect(h.status()).toBe(200);
  expect(await h.json()).toEqual({ status: "ok" });
  await page.goto("/api/health");
  await hold(page, 800);
  await page.goto("/login");
  const stamp = page.getByTestId("build-stamp");
  await expect(stamp).toContainText(TAG);
  await expect(stamp).toContainText("AI_MODE=mock");
  await expect(stamp).toContainText(/commit [0-9a-f]{7}/);
  await expect(stamp).toContainText(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/);
  await hold(page);
});

test("TC-AUTH-1 เข้าสู่ระบบได้ครบ 4 บัญชีและไปหน้าตามบทบาท", async ({ page }) => {
  for (const [user, home] of [["staff1", "/submit"], ["staff2", "/submit"], ["reviewer1", "/results"], ["admin1", "/telemetry"]]) {
    await login(page, user);
    await expect(page).toHaveURL(new RegExp(`${home}$`));
    await hold(page, 600);
  }
});

test("TC-AUTH-2 รหัสผ่านผิดเข้าไม่ได้", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByTestId("login-username").fill("staff1");
  await page.getByTestId("login-password").fill("wrong-pass");
  await page.getByTestId("login-submit").click();
  await expect(page.getByTestId("login-error")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
  await hold(page);
});

test("TC-G1-1 ชุด 30 ภาพรับ และได้สถานะสุดท้ายครบใน 60 วินาที", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  const t0 = Date.now();
  const r = await submitUI(page, many("a9_f9_s9", 30));
  expect(r.status).toBe(201);
  const rows = await waitFinal(page, 30, 60_000);
  expect(Date.now() - t0).toBeLessThan(60_000);
  expect(rows.every((x) => x.status === "OK")).toBe(true);
  await hold(page);
});

test("TC-G1-2 ชุด 31 ภาพถูกปฏิเสธทั้งชุด", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  const r = await submitUI(page, many("a9_f9_s9", 31));
  expect(r.status).toBe(400);
  await expect(page.getByTestId("submit-error")).toContainText("30");
  await hold(page, 800);
  await page.goto("/results");
  await page.waitForTimeout(1500);
  expect(await readRows(page)).toHaveLength(0);
  await hold(page);
});

test("TC-G1-3 ชุดว่าง (0 ภาพ) ถูกปฏิเสธ", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  const r = await submitUI(page, []);
  expect(r.status).toBe(400);
  await page.goto("/results");
  await page.waitForTimeout(1500);
  expect(await readRows(page)).toHaveLength(0);
  await hold(page);
});

test("TC-G2-1 ภาพขนาด 5,242,880 ไบต์พอดีรับ", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  const f = jpg("a9_f9_s9_5mib.jpg", MIB5);
  expect(f.buffer.length).toBe(5_242_880);
  const r = await submitUI(page, [f]);
  expect(r.status).toBe(201);
  const [row] = await waitFinal(page, 1, 30_000);
  expect(row.status).toBe("OK");
  await hold(page);
});

test("TC-G2-2 มีภาพ 5,242,881 ไบต์ 1 ภาพ ปฏิเสธทั้งชุด", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  const r = await submitUI(page, [jpg("a9_f9_s9_ok.jpg"), jpg("a9_f9_s9_big.jpg", MIB5 + 1)]);
  expect(r.status).toBe(400);
  await expect(page.getByTestId("submit-error")).toContainText("5 MB");
  await page.goto("/results");
  await page.waitForTimeout(1500);
  expect(await readRows(page)).toHaveLength(0);
  await hold(page);
});

test("TC-G2-3 มีไฟล์ชนิด GIF 1 ไฟล์ ปฏิเสธทั้งชุด", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  const r = await submitUI(page, [jpg("a9_f9_s9_ok.jpg"), gif("a9_f9_s9_x.gif")]);
  expect(r.status).toBe(400);
  await expect(page.getByTestId("submit-error")).toContainText("JPG");
  await page.goto("/results");
  await page.waitForTimeout(1500);
  expect(await readRows(page)).toHaveLength(0);
  await hold(page);
});

test("TC-G3-1 ชุดด่วน 5 ภาพรับ และ data-urgent=true", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  const r = await submitUI(page, many("a9_f9_s9_u", 5), true);
  expect(r.status).toBe(201);
  const rows = await waitFinal(page, 5, 30_000);
  expect(rows.every((x) => x.urgent)).toBe(true);
  await hold(page);
});

test("TC-G3-2 ชุดด่วน 6 ภาพถูกปฏิเสธทั้งชุด", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  const r = await submitUI(page, many("a9_f9_s9_u", 6), true);
  expect(r.status).toBe(400);
  await page.goto("/results");
  await page.waitForTimeout(1500);
  expect(await readRows(page)).toHaveLength(0);
  await hold(page);
});

test("TC-G4-1 ลำดับ 4:1 ด่วนติดกันไม่เกิน 4 ขณะมีงานปกติรอ", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  await setPaused(page, true);
  expect((await submitUI(page, many("a9_f9_s9_n", 10))).status).toBe(201);
  expect((await submitUI(page, many("a9_f9_s9_u", 5, 1), true)).status).toBe(201);
  expect((await submitUI(page, many("a9_f9_s9_u", 5, 6), true)).status).toBe(201);
  await setPaused(page, false);
  const rows = await waitFinal(page, 20, 60_000);
  const picks = [...rows].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  expect(picks.map((r) => r.seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  const pattern = picks.map((r) => (r.urgent ? "U" : "N")).join("");
  // never more than 4 urgent in a row while a normal item is still waiting
  let streak = 0;
  picks.forEach((r, i) => {
    streak = r.urgent ? streak + 1 : 0;
    const normalWaiting = picks.slice(i + 1).some((x) => !x.urgent);
    if (normalWaiting) expect(streak, `pattern ${pattern}`).toBeLessThanOrEqual(4);
  });
  const thirdNormal = picks.filter((r) => !r.urgent)[2].seq ?? 0;
  expect(picks.filter((r) => r.urgent).every((r) => (r.seq ?? 0) < thirdNormal)).toBe(true);
  expect(pattern).toBe("UUUUNUUUUNUUNNNNNNNN");
  await hold(page);
});

test("TC-G5-1 fail1 ล้ม 1 ครั้ง · fail2 ล้ม 2 ครั้ง แล้วสำเร็จ data-attempts=2 และ 3", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  expect((await submitUI(page, [jpg("fail1_a.jpg"), jpg("fail2_a.jpg")])).status).toBe(201);
  const rows = await waitFinal(page, 2, 30_000);
  const by = Object.fromEntries(rows.map((r) => [r.item, r]));
  expect(by["fail1_a.jpg"]).toMatchObject({ status: "OK", attempts: 2 });
  expect(by["fail2_a.jpg"]).toMatchObject({ status: "OK", attempts: 3 });
  await hold(page);
});

test("TC-G5-2 poison ล้มครบ 3 ครั้งเป็น ERROR รายการอื่นได้ผลครบ", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  expect((await submitUI(page, [jpg("poison_a.jpg"), jpg("a9_f9_s9_1.jpg"), jpg("a8_f6_s6_2.jpg")])).status).toBe(201);
  const rows = await waitFinal(page, 3, 30_000);
  const poison = rows.find((r) => r.item === "poison_a.jpg")!;
  expect(poison.status).toBe("ERROR");
  expect(poison.attempts).toBe(3);
  expect(rows.filter((r) => r.item !== "poison_a.jpg").map((r) => r.status)).toEqual(["OK", "OK"]);
  await hold(page);
});

test("TC-G6-1 งานปกติค้าง 199/200 รับ · 201 ได้ 429 Retry-After 60 · ชุดด่วนยังรับ", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  await setPaused(page, true);
  try {
    for (let i = 0; i < 6; i += 1) expect(await submitAPI(page, many(`a9_f9_s9_b${i}`, 30))).toBe(201);
    expect(await submitAPI(page, many("a9_f9_s9_b6", 19))).toBe(201); // P = 199
    const at200 = await submitUI(page, [jpg("a9_f9_s9_200.jpg")]); // P + n = 200
    expect(at200.status).toBe(201);
    const at201 = await submitUI(page, [jpg("a9_f9_s9_201.jpg")]); // P + n = 201
    expect(at201.status).toBe(429);
    expect(at201.retryAfter).toBe("60");
    await expect(page.getByTestId("submit-error")).toContainText("Retry-After: 60");
    await hold(page, 800);
    const urgent = await submitUI(page, many("a9_f9_s9_urg", 5), true);
    expect(urgent.status).toBe(201);
    await login(page, "admin1");
    await expect(page.getByTestId("telemetry-pending")).toHaveText("200");
    await hold(page);
  } finally {
    await setPaused(page, false);
  }
});

test("TC-G6-2 P นับทั้งระบบ (2 เขต + PROCESSING) · P + n = 208/209/216/217 ได้ Retry-After 60/120/120/180", async ({ page }) => {
  await reset(page);
  // 10 items of U2 in flight: the mock answers hold50 after ~50 s, so they stay PROCESSING during the checks
  await login(page, "staff2");
  expect(await submitAPI(page, many("hold50_a9_f9_s9", 10))).toBe(201);
  await expect.poll(() => countStatus(page, "PROCESSING"), { timeout: 15_000 }).toBe(10);
  await setPaused(page, true);
  try {
    for (let i = 0; i < 3; i += 1) expect(await submitAPI(page, many(`a9_f9_s9_u2b${i}`, 30))).toBe(201);
    await login(page, "staff1");
    for (let i = 0; i < 3; i += 1) expect(await submitAPI(page, many(`a9_f9_s9_u1b${i}`, 30))).toBe(201);
    expect(await submitAPI(page, many("a9_f9_s9_u1b3", 10))).toBe(201); // P = 10 PROCESSING + 190 QUEUED = 200
    for (const [n, seconds] of [[8, "60"], [9, "120"], [16, "120"]] as const) {
      const r = await submitAPIFull(page, many(`a9_f9_s9_x${n}`, n));
      expect(r.status, `P + n = ${200 + n}`).toBe(429);
      expect(r.retryAfter, `Retry-After at P + n = ${200 + n}`).toBe(seconds);
    }
    const at217 = await submitUI(page, many("a9_f9_s9_x17", 17));
    expect(at217.status).toBe(429);
    expect(at217.retryAfter).toBe("180");
    await expect(page.getByTestId("submit-error")).toContainText("Retry-After: 180");
    await hold(page, 800);
    // still in flight after the checks (so they were counted), and the rejected batches stored nothing
    await login(page, "staff2");
    expect(await countStatus(page, "PROCESSING")).toBe(10);
    await login(page, "admin1");
    await expect(page.getByTestId("telemetry-pending")).toHaveText("200");
    await hold(page);
  } finally {
    await setPaused(page, false);
  }
});

test("TC-G8-1 เหตุผล 9 ตัวอักษรถูกปฏิเสธ สถานะไม่เปลี่ยน", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  await submitUI(page, [jpg("a8_f6_s6.jpg")]);
  await waitFinal(page, 1, 30_000);
  await login(page, "reviewer1");
  await waitFinal(page, 1);
  await rowOf(page, "a8_f6_s6.jpg").getByTestId("override-open").click();
  await page.getByTestId("override-status").selectOption("WARN");
  const reason9 = "ภาพไม่ชัด"; // 9 code points
  expect([...reason9].length).toBe(9);
  await page.getByTestId("override-reason").fill(reason9);
  await page.getByTestId("override-submit").click();
  await expect(page.getByTestId("override-error")).toBeVisible();
  await hold(page, 800);
  await page.goto("/results");
  await expect(rowOf(page, "a8_f6_s6.jpg")).toHaveAttribute("data-status", "OK");
  await hold(page);
});

test("TC-G8-2 เหตุผล 10 และ 11 ตัวอักษรรับ สถานะเดิมยังอยู่ · แก้ซ้ำได้ประวัติครบ 2 แถว", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  await submitUI(page, [jpg("a8_f6_s6.jpg"), jpg("a7_f6_s6.jpg")]);
  await waitFinal(page, 2, 30_000);
  await login(page, "reviewer1");
  await waitFinal(page, 2);
  const reason10 = "นับขวดผิด1"; // 10 code points
  const reason11 = "นับขวดขาดไป"; // 11 code points
  expect([...reason10].length).toBe(10);
  expect([...reason11].length).toBe(11);
  for (const [item, to, reason, from] of [["a8_f6_s6.jpg", "WARN", reason10, "OK"], ["a7_f6_s6.jpg", "OK", reason11, "WARN"]]) {
    const row = rowOf(page, item);
    await row.getByTestId("override-open").click();
    await page.getByTestId("override-status").selectOption(to);
    await page.getByTestId("override-reason").fill(reason);
    await page.getByTestId("override-submit").click();
    await expect(page.getByTestId("override-dialog")).toHaveCount(0);
    await expect(row).toHaveAttribute("data-status", to);
    await expect(row).toHaveAttribute("data-original-status", from);
    await hold(page, 600);
  }
  // second override of the same item: both changes are kept with who, when and why; the model's status stays
  const reason2 = "ตรวจซ้ำพบขวดไม่ครบ";
  const row = rowOf(page, "a8_f6_s6.jpg");
  await row.getByTestId("override-open").click();
  await page.getByTestId("override-status").selectOption("ALERT");
  await page.getByTestId("override-reason").fill(reason2);
  await page.getByTestId("override-submit").click();
  await expect(page.getByTestId("override-dialog")).toHaveCount(0);
  await expect(row).toHaveAttribute("data-status", "ALERT");
  await expect(row).toHaveAttribute("data-original-status", "OK");
  await page.goto(`/items/${await row.getAttribute("data-id")}`);
  await expect(page.getByTestId("item-status")).toHaveAttribute("data-status", "ALERT");
  const entries = page.getByTestId("override-entry");
  await expect(entries).toHaveCount(2);
  const history = await entries.evaluateAll((els) => els.map((e) => ({ ...(e as HTMLElement).dataset })));
  expect(history.map((h) => [h.from, h.to, h.user, h.reason])).toEqual([
    ["OK", "WARN", "reviewer1", reason10],
    ["WARN", "ALERT", "reviewer1", reason2],
  ]);
  const at = history.map((h) => h.at ?? "");
  for (const t of at) expect(t).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  expect(at[0] <= at[1], `${at[0]} then ${at[1]}`).toBe(true);
  await hold(page);
});

test("TC-G8-3 staff ไม่เห็นปุ่มแก้ผล และ staff/admin เรียก API แก้ผลได้ 403", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  await submitUI(page, [jpg("a8_f6_s6.jpg")]);
  const [row] = await waitFinal(page, 1, 30_000);
  await expect(page.getByTestId("override-open")).toHaveCount(0);
  const asStaff = await page.request.post(`/api/items/${row.id}/override`, { data: { status: "WARN", reason: "staff tries to edit" } });
  expect(asStaff.status()).toBe(403);
  await login(page, "admin1");
  const asAdmin = await page.request.post(`/api/items/${row.id}/override`, { data: { status: "WARN", reason: "admin tries to edit" } });
  expect(asAdmin.status()).toBe(403);
  await hold(page);
});

test("TC-G9-1 อัตราปกติไม่นับ INVALID/ERROR · NA เมื่อไม่มีข้อมูล · เปลี่ยนตามการแก้ผล", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  await submitUI(page, [
    jpg("a8_f6_s6.jpg"), jpg("a9_f6_s6.jpg"), jpg("a7_f6_s6.jpg"), jpg("a3_f3_s3.jpg"), jpg("a0_f0_s0.jpg"), jpg("poison_x.jpg"),
  ]);
  await waitFinal(page, 6, 30_000);
  await login(page, "reviewer1");
  await page.goto("/report");
  await expect.poll(async () => (await reportRow(page, "U1")).total).toBe("6");
  const before = await reportRow(page, "U1");
  expect(before).toMatchObject({ nOk: "2", nWarn: "1", nAlert: "1", nInvalid: "1", nError: "1", okRate: "50.0", alert: "red" });
  expect(await reportRow(page, "U2")).toMatchObject({ total: "0", okRate: "NA", alert: "none" });
  await hold(page, 1000);
  await page.goto("/results");
  const row = rowOf(page, "a7_f6_s6.jpg");
  await row.getByTestId("override-open").click();
  await page.getByTestId("override-status").selectOption("OK");
  await page.getByTestId("override-reason").fill("ตู้นี้ของยังพอขาย");
  await page.getByTestId("override-submit").click();
  await expect(row).toHaveAttribute("data-status", "OK");
  await page.goto("/report");
  await expect.poll(async () => (await reportRow(page, "U1")).okRate).toBe("75.0");
  expect(await reportRow(page, "U1")).toMatchObject({ nOk: "3", nWarn: "0", alert: "none" });
  await hold(page);
});

test("TC-G10-1 สีแดงที่ 59.9 · ไม่แดงที่ 60.0 และ 60.1", async ({ page }) => {
  test.setTimeout(240_000);
  await reset(page);
  await login(page, "staff1");
  const u1 = [...many("a8_f6_s6_ok", 82), ...many("a7_f6_s6_warn", 55)];
  for (let i = 0; i < u1.length; i += 30) expect(await submitAPI(page, u1.slice(i, i + 30))).toBe(201);
  await waitAllFinalAPI(page, 137);
  await login(page, "staff2");
  expect(await submitAPI(page, [...many("a8_f6_s6_ok", 3), ...many("a7_f6_s6_warn", 2)])).toBe(201);
  await waitAllFinalAPI(page, 5);
  await login(page, "reviewer1");
  await page.goto("/report");
  await expect.poll(async () => (await reportRow(page, "U1")).okRate).toBe("59.9");
  expect((await reportRow(page, "U1")).alert).toBe("red");
  expect(await reportRow(page, "U2")).toMatchObject({ okRate: "60.0", alert: "none" });
  await hold(page, 1500);
  await login(page, "staff1");
  expect(await submitAPI(page, [jpg("a8_f6_s6_extra.jpg")])).toBe(201);
  await waitAllFinalAPI(page, 138);
  await login(page, "reviewer1");
  await page.goto("/report");
  await expect.poll(async () => (await reportRow(page, "U1")).okRate).toBe("60.1");
  expect((await reportRow(page, "U1")).alert).toBe("none");
  await hold(page);
});

test("TC-G11-1 ปุ่มดาวน์โหลด CSV คอลัมน์และตัวเลขตรงกับ report-row", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  await submitUI(page, [jpg("a8_f6_s6.jpg"), jpg("a7_f6_s6.jpg"), jpg("a0_f0_s0.jpg")]);
  await waitFinal(page, 3, 30_000);
  await login(page, "staff2");
  await submitUI(page, [jpg("a3_f3_s3.jpg")]);
  await waitFinal(page, 1, 30_000);
  await login(page, "reviewer1");
  await page.goto("/report");
  await expect.poll(async () => (await reportRow(page, "U2")).total).toBe("1");
  const date = await page.getByTestId("report-date").inputValue();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("report-export-csv").click()]);
  const csv = readFileSync(await download.path(), "utf8").trim().split(/\r?\n/);
  expect(csv[0]).toBe("date,unit,total,ok,warn,alert,invalid,error,ok_rate");
  for (const unit of ["U1", "U2"]) {
    const r = await reportRow(page, unit);
    const line = csv.find((l) => l.split(",")[1] === unit)!;
    expect(line).toBe([date, unit, r.total, r.nOk, r.nWarn, r.nAlert, r.nInvalid, r.nError, r.okRate].join(","));
  }
  await hold(page);
});

test("TC-G12-1 staff2 ไม่เห็นรายการของ U1", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  await submitUI(page, [jpg("a8_f6_s6.jpg"), jpg("a9_f6_s6.jpg")]);
  await waitFinal(page, 2, 30_000);
  await login(page, "staff2");
  await submitUI(page, [jpg("a7_f6_s6.jpg")]);
  const rows = await waitFinal(page, 1, 30_000);
  expect(rows.map((r) => r.unit)).toEqual(["U2"]);
  await expect(page.locator('[data-testid="result-row"][data-unit="U1"]')).toHaveCount(0);
  await hold(page);
});

test("TC-G12-2 admin1 ส่งงาน ดูผล ดูรายงานไม่ได้", async ({ page }) => {
  await login(page, "admin1");
  for (const p of ["/submit", "/results", "/report"]) {
    await page.goto(p);
    await expect(page).toHaveURL(/\/login/);
    await hold(page, 500);
  }
  const fd = new FormData();
  fd.append("files", new Blob([new Uint8Array(jpg("a8_f6_s6.jpg").buffer)], { type: "image/jpeg" }), "a8_f6_s6.jpg");
  const r = await page.request.post("/api/batches", { multipart: fd });
  expect(r.status()).toBe(403);
  await hold(page);
});

test("TC-G12-3 staff1 เปิด /telemetry และ /report ไม่ได้", async ({ page }) => {
  await login(page, "staff1");
  for (const p of ["/telemetry", "/report"]) {
    await page.goto(p);
    await expect(page).toHaveURL(/\/login/);
    await hold(page, 500);
  }
  expect((await page.request.get("/api/telemetry")).status()).toBe(403);
  await hold(page);
});

test("TC-TEL-1 ส่ง 30 ภาพ upstream 2 กลุ่ม GPU ได้งานทั้งคู่ และ request id อยู่ใน nginx_access.log", async ({ page }) => {
  await reset(page);
  await login(page, "staff1");
  await submitUI(page, many("a9_f9_s9", 30));
  const rows = await waitFinal(page, 30, 60_000);
  await login(page, "admin1");
  await expect(page.getByTestId("upstream-row")).toHaveCount(2);
  await expect(page.getByTestId("telemetry-pending")).toHaveText("0");
  for (const up of [GPU0, GPU1]) {
    const c = Number(await page.locator(`[data-testid="upstream-row"][data-upstream="${up}"]`).getAttribute("data-count"));
    expect(c, up).toBeGreaterThan(0);
  }
  const log = readFileSync(path.join(APP_DIR, "logs", "nginx_access.log"), "utf8").split("\n");
  const byId = new Map(log.filter(Boolean).map((l) => [l.split("|")[0], l.split("|")]));
  const seen = new Set<string>();
  for (const r of rows) {
    const line = byId.get(r.requestId);
    expect(line, `request ${r.requestId} in nginx_access.log`).toBeTruthy();
    expect(line![8]).toBe(TAG);
    seen.add(line![2]);
  }
  expect([...seen].sort()).toEqual([GPU0, GPU1]);
  await hold(page);
});

test("TC-FO-1 หยุด mock-ai-1 แล้วส่ง 20 ภาพ ได้ผลครบไม่มี ERROR", async ({ page }) => {
  test.setTimeout(150_000);
  await reset(page);
  try {
    compose("stop", "mock-ai-1");
    await login(page, "admin1");
    await page.waitForTimeout(10_000);
    await login(page, "staff1");
    expect((await submitUI(page, many("a9_f9_s9_fo", 20))).status).toBe(201);
    const rows = await waitFinal(page, 20, 60_000);
    expect(rows.filter((r) => r.status === "ERROR")).toHaveLength(0);
    expect(rows.every((r) => r.status === "OK")).toBe(true);
    await login(page, "admin1");
    await expect(page.locator(`[data-testid="upstream-row"][data-upstream="${GPU1}"]`)).toHaveAttribute("data-state", "down");
    await expect(page.locator(`[data-testid="upstream-row"][data-upstream="${GPU0}"]`)).toHaveAttribute("data-state", "up");
    await hold(page);
  } finally {
    compose("start", "mock-ai-1");
  }
});
