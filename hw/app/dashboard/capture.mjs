#!/usr/bin/env node
// Timelapse capture: every CAPTURE_INTERVAL_S (20 s) while the box phase is train or eval, screenshot
// the dashboard at 1280x720 → JPEG q70 → frames/<phase>_NNNN.jpg (≤ 150 KB, lower quality only if
// needed), then copy it to the box right away: scp into a staging dir + ssh mv, so the recorder never
// hashes a half-written frame. Stops when the phase leaves train/eval, or when frames/STOP exists
// (create it before switching phase, so the last frame is hashed inside the phase it shows).
// K15: in `train` the recorder writes one heartbeat every 60 s and a frame first hashed > 60 s after its
// capture time is outside the chain, so train frames are taken at beat + 6 s, + 26 s, + 46 s (re-anchored
// on the box's latest heartbeat line every frame): each one is hashed 14-54 s after capture.
// usage: node capture.mjs [--no-upload] [--count N] [--interval S] [--phase train|eval] [--keep-going]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { loadConfig, sshArgs, sshTarget, run, log } from './lib/config.mjs';

const cfg = loadConfig();
const A = cfg.args;
const upload = !A['no-upload'];
const maxFrames = A.count ? Number(A.count) : Infinity;
const forcePhase = typeof A.phase === 'string' ? A.phase : null;
const intervalMs = cfg.captureIntervalS * 1000;
const FRAME_LIMIT = 150 * 1000;
const TOTAL_LIMIT = 30 * 1000 * 1000;
const LATE_MS = 60 * 1000;
const QUALITIES = [70, 62, 55, 48, 40];
const NAME = /^(train|eval)_(\d{4,})\.jpg$/;
const BEAT_MS = 60 * 1000;
const BEAT_OFFSETS_MS = [6000, 26000, 46000];
const HEARTBEAT = '~/evidence/evidence/live/heartbeat.jsonl';

if (upload && !cfg.host) {
  console.error('BOX_HOST is empty: set it in .env, or run with --no-upload for a dry run');
  process.exit(2);
}
fs.mkdirSync(cfg.framesDir, { recursive: true });
const csvPath = path.join(cfg.framesDir, 'capture-log.csv');
if (!fs.existsSync(csvPath)) fs.writeFileSync(csvPath, 'frame,phase,captured_utc,bytes,quality,width,height,uploaded,upload_s,note\n');

function jpegSize(buf) {
  for (let i = 2; i < buf.length - 9;) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return null;
}

const remote = (cmd) => run('ssh', [...sshArgs(cfg), sshTarget(cfg), cmd], { timeoutMs: 30000 });

async function prepareRemote() {
  const r = await remote(`mkdir -p ${cfg.remoteStageDir} ${cfg.remoteFramesDir} && ls -1 ${cfg.remoteFramesDir}`);
  if (r.code !== 0) throw new Error(`ssh to the box failed: ${r.stderr.trim().split('\n').pop()}`);
  return r.stdout.split(/\r?\n/).filter((n) => NAME.test(n));
}

function startIndex(phase, remoteNames) {
  let max = 0;
  for (const n of fs.readdirSync(cfg.framesDir).concat(remoteNames)) {
    const m = n.match(NAME);
    if (m && m[1] === phase) max = Math.max(max, Number(m[2]));
  }
  return max + 1;
}

async function dashboardState() {
  const r = await fetch(new URL('api/state', cfg.dashUrl), { signal: AbortSignal.timeout(5000) });
  return r.json();
}

async function lastBeat() {
  const r = await run('ssh', [...sshArgs(cfg), sshTarget(cfg), `tail -n 1 ${HEARTBEAT}`], { timeoutMs: 12000 });
  try {
    const b = JSON.parse(r.stdout);
    const at = Date.parse(b.ts_utc);
    return Number.isFinite(at) ? { at, phase: b.phase } : null;
  } catch { return null; }
}

// Latest known `train` heartbeat time. Beats are ~60 s apart, so an anchor a few minutes old still predicts
// the next one to within a second; it is refreshed in the background so a slow or failed SSH read
// (seen once at 28 s) never delays a frame.
let anchor = null;
let anchorBusy = false;
function refreshAnchor() {
  if (anchorBusy) return Promise.resolve();
  anchorBusy = true;
  return lastBeat().then((b) => { if (b?.phase === 'train') anchor = b.at; }).finally(() => { anchorBusy = false; });
}

function alignedDue(beatAt, now) {
  for (let k = 0; ; k += 1) {
    for (const o of BEAT_OFFSETS_MS) if (beatAt + k * BEAT_MS + o > now + 500) return beatAt + k * BEAT_MS + o;
  }
}

// One SSH connection per frame (stdin -> staging file -> mv): scp + a second ssh for the mv took 9-25 s to a
// far-away box, too slow for the beat + 46 s slot
async function uploadFrame(name) {
  const buf = fs.readFileSync(path.join(cfg.framesDir, name));
  const r = await run('ssh', [...sshArgs(cfg), sshTarget(cfg),
    `cat > ${cfg.remoteStageDir}/${name} && mv -f ${cfg.remoteStageDir}/${name} ${cfg.remoteFramesDir}/${name}`],
  { input: buf, timeoutMs: 40000 });
  return r.code === 0 ? null : `ssh: ${r.stderr.trim().split('\n').pop()}`;
}

const pending = new Set();
const retry = [];
function track(p) { pending.add(p); p.finally(() => pending.delete(p)); }

function startUpload(f) {
  track((async () => {
    let err = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      err = await uploadFrame(f.name);
      if (!err) break;
      if (Date.now() - f.at > LATE_MS - 10000) break;
      await new Promise((ok) => setTimeout(ok, 3000));
    }
    const s = (Date.now() - f.at) / 1000;
    const late = s * 1000 > LATE_MS;
    if (err) {
      log(`UPLOAD FAILED ${f.name}: ${err} (will retry next ticks)`);
      retry.push(f);
    } else {
      log(`uploaded ${f.name} in ${s.toFixed(1)} s${late ? '  LATE: > 60 s, this frame is outside the chain' : ''}`);
    }
    fs.appendFileSync(csvPath, `${f.name},${f.phase},${new Date(f.at).toISOString()},${f.bytes},${f.q},${f.w},${f.h},${err ? 'no' : 'yes'},${s.toFixed(2)},${err ? 'failed' : late ? 'late' : ''}\n`);
  })());
}

let remoteNames = [];
if (upload) {
  remoteNames = await prepareRemote();
  log(`box frames dir ok (${remoteNames.length} frame(s) already there)`);
}
let st0 = null;
try { st0 = await dashboardState(); } catch (e) {
  console.error(`dashboard not reachable at ${cfg.dashUrl}: start it first (npm run dashboard)`);
  process.exit(2);
}
if (st0.skewMs != null && Math.abs(st0.skewMs) > 2000) log(`WARNING clock skew vs box ${(st0.skewMs / 1000).toFixed(1)} s: sync this PC clock (w32tm /resync or timedatectl)`);

const browser = await chromium.launch({ args: ['--disable-lcd-text'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await page.goto(cfg.dashUrl, { waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__refresh === 'function');

const next = {};
let totalBytes = fs.readdirSync(cfg.framesDir).filter((n) => NAME.test(n))
  .reduce((s, n) => s + fs.statSync(path.join(cfg.framesDir, n)).size, 0);
let count = 0;
let started = false;
let lastWait = '';
let stopping = false;
process.on('SIGINT', () => { stopping = true; log('stopping after the current frame...'); });

log(`capture every ${cfg.captureIntervalS}s from ${cfg.dashUrl} → ${cfg.framesDir}${upload ? ` → ${sshTarget(cfg)}:~/${cfg.remoteFramesDir}/` : ' (no upload)'}`);
const stopPath = path.join(cfg.framesDir, 'STOP');
fs.rmSync(stopPath, { force: true });
let nextDue = Date.now();
let lastPhase = null;
while (!stopping && count < maxFrames) {
  let due = nextDue;
  if (upload && lastPhase === 'train') {
    if (anchor === null) await refreshAnchor();
    else refreshAnchor();
    if (anchor !== null) due = alignedDue(anchor, Date.now());
    else log('no train heartbeat read yet: keeping the plain 20 s grid for this frame');
  }
  if (Date.now() - due > intervalMs) {
    log('fell behind schedule (sleep or slow screenshot?): resyncing the 20 s grid');
    due = Date.now();
  }
  await new Promise((ok) => setTimeout(ok, Math.max(0, due - Date.now())));
  nextDue = due + intervalMs;
  if (stopping) break;
  if (fs.existsSync(stopPath)) { log('frames/STOP found: capture finished'); break; }
  for (const f of retry.splice(0)) startUpload(f);

  let phase = forcePhase;
  if (!phase) {
    try { phase = (await dashboardState()).fast?.phase || null; } catch { phase = null; }
  }
  if (phase !== 'train' && phase !== 'eval') {
    if (started && !A['keep-going']) { log(`phase is now "${phase}": capture finished`); break; }
    const msg = `waiting for phase train/eval (now "${phase}")`;
    if (msg !== lastWait) log(msg);
    lastWait = msg;
    continue;
  }
  if (upload && phase === 'train' && lastPhase !== 'train') {
    lastPhase = phase;           // first train frame waits for its heartbeat slot instead of firing at once
    nextDue = Date.now();
    continue;
  }
  lastPhase = phase;
  started = true;
  next[phase] ??= startIndex(phase, remoteNames);
  const name = `${phase}_${String(next[phase]).padStart(4, '0')}.jpg`;
  await page.evaluate((n) => window.__setFrame(n), name);
  const fresh = await page.evaluate(() => Promise.race([window.__refresh(),
    new Promise((ok) => setTimeout(() => ok('no answer in 3 s'), 3000))]));
  if (fresh !== true) log(`dashboard refresh failed (${fresh}): frame shows the last known data`);
  const at = Date.now();
  let buf;
  let q;
  for (q of QUALITIES) {
    buf = await page.screenshot({ type: 'jpeg', quality: q });
    if (buf.length <= FRAME_LIMIT) break;
  }
  const dim = jpegSize(buf) || { w: 0, h: 0 };
  if (buf.length > FRAME_LIMIT) log(`WARNING ${name} is ${(buf.length / 1024).toFixed(0)} KB even at quality ${q}`);
  else if (q !== 70) log(`${name}: quality lowered to ${q} to stay ≤ 150 KB`);
  if (dim.w !== 1280) log(`WARNING ${name} width is ${dim.w}, expected 1280`);
  fs.writeFileSync(path.join(cfg.framesDir, name), buf);
  next[phase] += 1;
  count += 1;
  totalBytes += buf.length;
  log(`${name} ${(buf.length / 1024).toFixed(1)} KB q${q} ${dim.w}x${dim.h} · total ${(totalBytes / 1e6).toFixed(1)} MB`);
  if (totalBytes > TOTAL_LIMIT * 0.85) log(`WARNING frames total ${(totalBytes / 1e6).toFixed(1)} MB (limit 30 MB)`);
  const f = { name, phase, at, bytes: buf.length, q, w: dim.w, h: dim.h };
  if (upload) startUpload(f);
  else fs.appendFileSync(csvPath, `${name},${phase},${new Date(at).toISOString()},${buf.length},${q},${dim.w},${dim.h},skipped,,no-upload\n`);
}

if (pending.size) { log(`waiting for ${pending.size} upload(s)...`); await Promise.allSettled([...pending]); }
for (const f of retry.splice(0)) { startUpload(f); }
await Promise.allSettled([...pending]);
await browser.close();
log(`done: ${count} frame(s) this run · frames total ${(totalBytes / 1e6).toFixed(1)} MB`);
