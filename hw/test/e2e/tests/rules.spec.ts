// Problem 10 §9 minimum test cases (R1–R4, G7, mock default) — one image per test, status after processing.
import { expect, hold, jpg, login, reset, submitUI, test, waitFinal } from "./helpers";

const CASES: Array<[string, string, string, string]> = [
  ["TC-R1-1", "a3_f3_s3", "ALERT", "T 9"],
  ["TC-R1-2", "a4_f3_s3", "WARN", "T 10"],
  ["TC-R1-3", "a5_f3_s3", "WARN", "T 11"],
  ["TC-R1-4", "a7_f6_s6", "WARN", "T 19"],
  ["TC-R1-5", "a8_f6_s6", "OK", "T 20"],
  ["TC-R1-6", "a9_f6_s6", "OK", "T 21"],
  ["TC-R2-1", "a12_f12_s0", "ALERT", "N 0"],
  ["TC-R3-1", "a12_f12_s1", "WARN", "N 1"],
  ["TC-R3-2", "a12_f12_s2", "WARN", "N 2"],
  ["TC-R3-3", "a12_f12_s3", "OK", "N 3"],
  ["TC-R3-4", "a12_f12_s4", "OK", "N 4"],
  ["TC-R4-1", "a0_f0_s0", "INVALID", "T 0"],
  ["TC-R4-2", "a1_f0_s0", "ALERT", "T 1 (R1 · R2)"],
  ["TC-R4-3", "a1_f1_s0", "ALERT", "T 2 (R1 · R2)"],
  ["TC-R4-4", "a20_f18_s6", "OK", "T 44"],
  ["TC-R4-5", "a20_f19_s6", "OK", "T 45"],
  ["TC-R4-6", "a20_f20_s6", "INVALID", "T 46"],
  ["TC-PRI-1", "a0_f0_s0", "INVALID", "R2 + R4 → G7"],
  ["TC-PRI-2", "a30_f15_s1", "INVALID", "T 46 · N 1 → G7"],
  ["TC-MOCK-1", "cooler", "OK", "default a8_f8_s8"],
];

for (const [id, name, expected, note] of CASES) {
  test(`${id} ${name}.jpg (${note}) → ${expected}`, async ({ page }) => {
    await reset(page);
    await login(page, "staff1");
    const r = await submitUI(page, [jpg(`${name}.jpg`)]);
    expect(r.status).toBe(201);
    const [row] = await waitFinal(page, 1, 30_000);
    expect(row.item).toBe(`${name}.jpg`);
    expect(row.status).toBe(expected);
    expect(row.original).toBe(expected);
    await hold(page);
  });
}
