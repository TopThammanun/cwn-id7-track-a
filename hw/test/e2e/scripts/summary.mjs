// Playwright JSON report -> markdown table (TC id · result · seconds · first error line).
// usage: node scripts/summary.mjs [results.json]
import { readFileSync } from "node:fs";

const report = JSON.parse(readFileSync(process.argv[2] || "results/results.json", "utf8"));

function* walk(suite) {
  for (const s of suite.suites ?? []) yield* walk(s);
  for (const spec of suite.specs ?? []) for (const t of spec.tests) yield { file: suite.file, title: spec.title, results: t.results };
}

const rows = [];
for (const suite of report.suites) for (const t of walk(suite)) rows.push(t);
const clean = (s) => String(s ?? "").replace(/\u001b\[[0-9;]*m/g, "").split("\n").find((l) => l.trim()) ?? "";
let pass = 0;
console.log("| TC | ชื่อ | ผล | วินาที | GIF | ข้อความเมื่อไม่ผ่าน |");
console.log("|---|---|---|---|---|---|");
for (const t of rows) {
  const r = t.results.at(-1);
  const id = t.title.match(/^(TC-[A-Z0-9]+-\d+)/)?.[1] ?? "?";
  const ok = r?.status === "passed";
  if (ok) pass += 1;
  const err = ok ? "" : clean(r?.error?.message).replace(/\|/g, "/").slice(0, 160);
  const title = t.title.slice(id.length).trim().replace(/\|/g, "/");
  console.log(`| ${id} | ${title} | ${ok ? "ผ่าน" : "ไม่ผ่าน"} | ${((r?.duration ?? 0) / 1000).toFixed(1)} | [${id}.gif](../evidence/gif/${id}.gif) | ${err} |`);
}
console.log(`\nรวม ${rows.length} ข้อ · ผ่าน ${pass} · ไม่ผ่าน ${rows.length - pass} · เริ่มรัน ${report.stats?.startTime ?? ""} · ใช้เวลา ${((report.stats?.duration ?? 0) / 1000).toFixed(0)} วินาที`);
