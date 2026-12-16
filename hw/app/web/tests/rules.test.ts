import assert from "node:assert/strict";
import { test } from "node:test";
import {
  answerFromRaw,
  bugMode,
  codePoints,
  evaluate,
  formatRate,
  imageProblem,
  isRed,
  maxUrgentItems,
  okRateTenths,
  overPendingLimit,
  reasonOk,
  retryAfterSeconds,
} from "../lib/rules.ts";

delete process.env.BUG_MODE;

test("bug mode defaults to off", () => {
  assert.equal(bugMode(), false);
});

test("answerFromRaw counts each brand at or above the confidence threshold", () => {
  const boxes = [
    { cls: "coca-cola", conf: 0.4999 },
    { cls: "coca-cola", conf: 0.5 },
    { cls: "coca-cola", conf: 0.5001 },
    { cls: "fanta", conf: 0.8 },
    { cls: "sprite", conf: 0.6 },
    { cls: "other", conf: 0.9 },
  ].map((box) => ({ ...box, xyxy: [0, 0, 10, 10] }));
  assert.deepEqual(answerFromRaw({ boxes, conf_threshold: 0.5 }), { cola: 2, fanta: 1, sprite: 1 });
  assert.deepEqual(answerFromRaw({ boxes, conf_threshold: 0.8 }), { cola: 0, fanta: 1, sprite: 0 });
});

// Problem 10 §§5, 9 and TEST-DATA §2.2. Only BUG-01 and BUG-02 change a status.
for (const [id, cola, fanta, sprite, expected, withBug = expected] of [
  ["R1-1", 3, 3, 3, "ALERT"],
  ["R1-2", 4, 3, 3, "WARN"],
  ["R1-3", 5, 3, 3, "WARN"],
  ["R1-4", 7, 6, 6, "WARN"],
  ["R1-5", 8, 6, 6, "OK", "WARN"],
  ["R1-6", 9, 6, 6, "OK"],
  ["R2-1", 12, 12, 0, "ALERT"],
  ["R2-2", 0, 12, 12, "ALERT"],
  ["R2-3", 12, 0, 12, "ALERT"],
  ["R3-1", 12, 12, 1, "WARN"],
  ["R3-2", 12, 12, 2, "WARN"],
  ["R3-3", 12, 12, 3, "OK"],
  ["R3-4", 12, 12, 4, "OK"],
  ["R4-1 / G7 PRI-1", 0, 0, 0, "INVALID"],
  ["R4-2", 1, 0, 0, "ALERT"],
  ["R4-3", 1, 1, 0, "ALERT"],
  ["R4-4", 20, 18, 6, "OK"],
  ["R4-5", 20, 19, 6, "OK", "INVALID"],
  ["R4-6", 20, 20, 6, "INVALID"],
  ["G7 PRI-2", 30, 15, 1, "INVALID"],
  ["G7 PRI-3", 4, 4, 1, "ALERT"],
  ["G7 PRI-4", 46, 0, 0, "INVALID"],
  ["G7 PRI-5", 5, 3, 2, "WARN"],
  ["Mock default counts", 8, 8, 8, "OK"],
] as const) {
  test(`${id} a${cola}_f${fanta}_s${sprite} gives ${expected}`, () => {
    const counts = { cola, fanta, sprite };
    assert.equal(evaluate(counts, false).status, expected, "normal mode");
    assert.equal(evaluate(counts, true).status, withBug, "bug mode");
  });
}

test("G2 accepts up to 5 MiB inclusive", () => {
  assert.equal(imageProblem("cooler.jpg", 5_242_879, "image/jpeg"), null);
  assert.equal(imageProblem("cooler.jpg", 5_242_880, "image/jpeg"), null);
  assert.ok(imageProblem("cooler.jpg", 5_242_881, "image/jpeg"));
});

test("G2 accepts JPG, JPEG and PNG by extension and rejects other extensions", () => {
  for (const name of ["cooler.JPG", "cooler.jpeg", "cooler.png"]) {
    assert.equal(imageProblem(name, 100, ""), null, name);
  }
  for (const name of ["cooler.gif", "notes.txt", "cooler.pdf"]) {
    assert.ok(imageProblem(name, 100, "image/jpeg"), name);
  }
});

test("G2 uses the MIME type when there is no extension", () => {
  assert.equal(imageProblem("cooler", 100, "image/jpeg"), null);
  assert.equal(imageProblem("cooler", 100, "image/png"), null);
  assert.ok(imageProblem("cooler", 100, "image/gif"));
});

test("G3 only a six-item urgent batch changes eligibility under BUG-03", () => {
  const normal = maxUrgentItems(false);
  const buggy = maxUrgentItems(true);
  assert.equal(normal, 5);
  assert.equal(buggy, 6);
  const sizes = [4, 5, 6, 7];
  assert.deepEqual(sizes.filter((n) => n <= normal), [4, 5]);
  assert.deepEqual(sizes.filter((n) => n <= buggy), [4, 5, 6]);
});

for (const [pending, n, overLimit, seconds] of [
  [180, 19, false, 60],
  [199, 1, false, 60],
  [200, 1, true, 60],
  [200, 8, true, 60],
  [200, 9, true, 120],
  [190, 26, true, 120],
  [200, 17, true, 180],
  [200, 100, true, 780],
] as const) {
  test(`G6 pending limit and Retry-After formula at P + n = ${pending + n}`, () => {
    assert.equal(overPendingLimit(pending, n), overLimit);
    assert.equal(retryAfterSeconds(pending, n), seconds);
  });
}

for (const [reason, length, valid] of [
  ["นับขวดผิด", 9, false],
  ["นับขวดพลาด", 10, true],
  ["นับขวดขาดไป", 11, true],
  ["  นับขวดผิด  ", 9, false],
  ["123456789", 9, false],
  ["1234567890", 10, true],
  ["12345678901", 11, true],
  ["12345678🍾", 9, false],
] as const) {
  test(`G8 "${reason}" has ${length} code points after trimming`, () => {
    assert.equal(codePoints(reason), length);
    assert.equal(reasonOk(reason), valid);
  });
}

for (const [ok, warn, alert, tenths, display, red] of [
  [82, 55, 0, 599, "59.9", true],
  [3, 2, 0, 600, "60.0", false],
  [83, 55, 0, 601, "60.1", false],
  [3, 1, 1, 600, "60.0", false],
  [1, 15, 0, 63, "6.3", true],
  [1, 11, 0, 83, "8.3", true],
  [2, 1, 0, 667, "66.7", false],
  [5994, 4006, 0, 599, "59.9", true],
  [5995, 4005, 0, 600, "60.0", false],
  [5996, 4004, 0, 600, "60.0", false],
  [1, 0, 0, 1000, "100.0", false],
  [0, 0, 1, 0, "0.0", true],
  [0, 0, 0, null, "NA", false],
] as const) {
  test(`G9/G10 ${ok} OK, ${warn} WARN, ${alert} ALERT gives ${display} (red=${red})`, () => {
    assert.equal(okRateTenths(ok, warn, alert), tenths);
    assert.equal(formatRate(tenths), display);
    assert.equal(isRed(tenths), red);
  });
}
