import { defineConfig } from "@playwright/test";

// One shared mock-mode stack (hw/app, port 3430) → tests run one at a time and reset the data first.
const RESULTS = process.env.RESULTS_FILE || "results/results.json";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  outputDir: process.env.OUTPUT_DIR || "test-results",
  reporter: [["list"], ["json", { outputFile: RESULTS }]],
  use: {
    baseURL: process.env.BASE_URL || "http://127.0.0.1:3430",
    viewport: { width: 1280, height: 720 },
    video: { mode: "on", size: { width: 1280, height: 720 } },
    trace: "off",
    screenshot: "only-on-failure",
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
  },
});
