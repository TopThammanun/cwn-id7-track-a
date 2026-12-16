// Convert each test's Playwright video into hw/evidence/gif/<TC id>.gif
// (README size caps: GIF 10 fps · 960 px wide · <= 20 s · <= 3 MB each).
// usage: node scripts/make-gifs.mjs [results.json] [out dir]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const results = process.argv[2] || "results/results.json";
const outDir = process.argv[3] || path.resolve("../../evidence/gif");
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_SECONDS = 20;

function* walk(suite) {
  for (const s of suite.suites ?? []) yield* walk(s);
  for (const spec of suite.specs ?? []) for (const t of spec.tests) yield { title: spec.title, results: t.results };
}

function duration(file) {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString();
  return Number.parseFloat(out) || 0;
}

function toGif(src, dst, colors) {
  const d = duration(src);
  const speed = d > MAX_SECONDS ? `setpts=PTS*${(MAX_SECONDS - 0.5) / d},` : "";
  const vf = `${speed}fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${colors}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-vf", vf, "-loop", "0", dst]);
  return { seconds: Math.min(d, MAX_SECONDS), sped: d > MAX_SECONDS };
}

const report = JSON.parse(readFileSync(results, "utf8"));
mkdirSync(outDir, { recursive: true });
let n = 0;
let totalBytes = 0;
const problems = [];
for (const suite of report.suites) {
  for (const t of walk(suite)) {
    const id = t.title.match(/^(TC-[A-Z0-9]+-\d+)/)?.[1];
    const last = t.results.at(-1);
    const video = last?.attachments?.find((a) => a.name === "video")?.path;
    if (!id || !video || !existsSync(video)) {
      problems.push(`${t.title}: no TC id or no video`);
      continue;
    }
    const dst = path.join(outDir, `${id}.gif`);
    let info;
    for (const colors of [128, 64, 32, 16]) {
      info = toGif(video, dst, colors);
      if (statSync(dst).size <= MAX_BYTES) break;
    }
    const bytes = statSync(dst).size;
    if (bytes > MAX_BYTES) problems.push(`${id}.gif is ${bytes} bytes (> 3 MB even with 16 colours)`);
    totalBytes += bytes;
    console.log(`${id}.gif ${Math.round(bytes / 1024)} KB ${info.sped ? "(sped up to 20 s)" : ""}`);
    n += 1;
  }
}
console.log(`${n} GIFs · ${(totalBytes / 1024 / 1024).toFixed(1)} MB -> ${outDir}`);
// every test must end with one GIF within the caps (README D4a); the GPU-scene GIFs share the 90 MB total
if (problems.length) {
  for (const p of problems) console.error(p);
  process.exit(1);
}
