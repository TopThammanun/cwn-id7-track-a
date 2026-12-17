#!/usr/bin/env node
// Close-out video (README ขั้นที่ 7 ลำดับ 4, within 60 min after deleting the instance):
// one continuous Playwright recording, 1280x720, ≤ 60 s: Billing page with this instance's row
// (start, end, amount) → empty Instances page. Fixed UTC clock + nonce overlay; e-mail / balance /
// API keys blurred before the first paint. Converted to out/vast_backcheck.mp4 (H.264, ≤ 10 MB).
//   node backcheck.mjs               record (headless)
//   node backcheck.mjs --manual      headed: you scroll/filter Billing yourself, press Enter to continue
//   node backcheck.mjs --preview     two blurred screenshots only (check the blur before recording)
//   node backcheck.mjs --export-billing   download the billing CSV (do it 1-24 h after deleting)
//   add --fixture to any mode to run against test/fixtures/vast_fake.html instead of Vast.ai
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT, loadConfig, checkStatePath, run, log } from './lib/config.mjs';
import { pageGuard, guardOptions, guardReport, leakSummary } from './lib/blur.mjs';

const cfg = loadConfig();
const A = cfg.args;
const fixture = Boolean(A.fixture);
const label = cfg.tag;
const iid = cfg.vastInstanceId;
const fx = pathToFileURL(path.join(ROOT, 'test', 'fixtures', 'vast_fake.html')).href;
const q = `label=${encodeURIComponent(label || 'hw-demo')}&iid=${encodeURIComponent(iid || '29384756')}`;
const billingUrl = fixture ? `${fx}?view=billing&${q}` : cfg.billingUrl;
const instancesUrl = fixture ? `${fx}?view=empty&${q}` : cfg.instancesUrl;
const MAX_MS = 57000;
const MB10 = 10 * 1024 * 1024;

let statePath;
try {
  statePath = fixture ? undefined : checkStatePath(cfg.vastState);
} catch (e) {
  console.error(String(e.message));
  process.exit(2);
}
if (!label) log('WARNING TAG is empty: the Billing row cannot be found by label');
fs.mkdirSync(cfg.outDir, { recursive: true });

const sleep = (ms) => new Promise((ok) => setTimeout(ok, Math.max(0, ms)));
const isLogin = async (page) => /log-?in|sign-?in/i.test(page.url())
  || page.locator('input[type=password]').first().isVisible().catch(() => false);

function waitEnter(ms, prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const done = () => { clearTimeout(timer); rl.close(); resolve(); };
    const timer = setTimeout(done, ms);
    rl.question(prompt, done);
  });
}

async function newContext(browser, video) {
  const ctx = await browser.newContext({
    storageState: statePath, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'UTC',
    acceptDownloads: true, ...(video ? { recordVideo: { dir: video, size: { width: 1280, height: 720 } } } : {}),
  });
  await ctx.addInitScript(pageGuard, guardOptions(cfg, { overlay: true, curtain: true }));
  return ctx;
}

async function open(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-hw-curtain'), null, { timeout: 10000 }).catch(() => {});
}

// Scroll the Billing row of this instance (by instance id, then label) into the middle, expand it and
// outline it. Vast.ai shows only dates per row; the expanded row adds GPU hours × rate, storage and transfer.
async function focusRow(page) {
  for (const needle of [iid, label].filter(Boolean)) {
    const hit = page.locator('body').getByText(String(needle), { exact: false }).first();
    if (!(await hit.count())) continue;
    const expanded = await hit.evaluate((el) => {
      let e = el.closest('tr,[role=row],li') || el;
      while (e.parentElement && (e.getBoundingClientRect().width < 900 || !e.querySelector('svg'))) e = e.parentElement;
      const chevron = [...e.querySelectorAll('svg')].pop();
      (chevron?.closest('button') || chevron)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return Boolean(chevron);
    });
    await sleep(1500);
    await hit.evaluate((el) => {
      let e = el.closest('tr,[role=row],li') || el;
      while (e.parentElement && (e.getBoundingClientRect().width < 900 || !e.querySelector('svg'))) e = e.parentElement;
      e.scrollIntoView({ block: 'center' });
      e.style.outline = '3px solid #ffd33d';
      e.style.outlineOffset = '2px';
    });
    if (!expanded) log('billing row found but no expand control: the video shows the collapsed row');
    return String(needle);
  }
  return null;
}

async function tryFilter(page) {
  const box = page.locator('input[type=search], input[placeholder*="search" i], input[placeholder*="filter" i]').first();
  if (!(await box.count()) || !(await box.isVisible().catch(() => false))) return false;
  await box.fill(String(iid || label));
  await sleep(1500);
  return true;
}

async function slowScroll(page, ms) {
  const steps = Math.max(1, Math.floor(ms / 700));
  for (let i = 0; i < steps; i += 1) {
    await page.mouse.wheel(0, 220);
    await sleep(700);
  }
}

// skipS > 0 drops the start (page loading) rather than the end, so the empty Instances page stays in.
async function convert(src, out, skipS = 0) {
  const ffprobe = cfg.ffmpeg.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');
  const seek = skipS > 0 ? ['-ss', skipS.toFixed(2)] : [];
  for (const crf of [30, 34, 38]) {
    const r = await run(cfg.ffmpeg, ['-y', '-v', 'error', ...seek, '-i', src, '-t', '59.5', '-an',
      '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=15',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
    { timeoutMs: 600000 });
    if (r.code !== 0) throw new Error(`ffmpeg failed: ${r.stderr.trim().slice(-300)}`);
    const size = fs.statSync(out).size;
    const p = await run(ffprobe, ['-v', 'error', '-show_entries', 'format=duration:stream=width,height,codec_name', '-of', 'json', out]);
    let info = {};
    try { info = JSON.parse(p.stdout); } catch { /* ffprobe missing */ }
    if (size <= MB10) return { size, crf, info };
    log(`mp4 is ${(size / 1048576).toFixed(1)} MB at crf ${crf}: retrying with higher crf`);
  }
  throw new Error('mp4 is still > 10 MB at crf 38');
}

async function record() {
  const vdir = fs.mkdtempSync(path.join(os.tmpdir(), 'hw-backcheck-'));
  const browser = await chromium.launch({ headless: !(A.manual || A.headed) });
  const ctx = await newContext(browser, vdir);
  const page = await ctx.newPage();
  const t0 = Date.now();
  const left = () => MAX_MS - (Date.now() - t0);

  await open(page, billingUrl);
  if (await isLogin(page)) {
    await ctx.close(); await browser.close();
    fs.rmSync(vdir, { recursive: true, force: true });
    throw new Error('Billing opened a login page: the storage state has expired (re-create it, see README)');
  }
  let found = await focusRow(page);
  if (!found && (await tryFilter(page))) found = await focusRow(page);
  const billingHold = Math.min(16000, left() - 18000);
  if (A.manual) {
    await waitEnter(Math.max(5000, left() - 15000), 'Billing: make the instance row visible (start, end, amount), then press Enter... ');
  } else if (found) {
    log(`billing row found by ${found === iid ? 'instance id' : 'label'}: holding ${(billingHold / 1000).toFixed(0)} s`);
    await sleep(billingHold);
  } else {
    log('billing row NOT found automatically: scrolling the page slowly (check the video, or re-run with --manual)');
    await slowScroll(page, billingHold);
  }
  const rep1 = await guardReport(page);

  await open(page, instancesUrl);
  const stillListed = label ? await page.locator('body').getByText(label).count() : 0;
  await sleep(Math.min(10000, left() - 500));
  const rep2 = await guardReport(page);
  const video = page.video();
  await ctx.close();
  await browser.close();
  const webm = await video.path();
  const recordedS = (Date.now() - t0) / 1000;

  const out = path.join(cfg.outDir, 'vast_backcheck.mp4');
  const skip = Math.max(0, recordedS + 1 - 59);
  if (skip > 0) log(`pages were slow (${recordedS.toFixed(1)} s recorded): cutting the first ${skip.toFixed(1)} s so the video stays ≤ 60 s`);
  const res = await convert(webm, out, skip);
  fs.rmSync(vdir, { recursive: true, force: true });
  const dur = Number(res.info?.format?.duration);
  const st = (res.info?.streams || [])[0] || {};
  log(`wrote ${out}: ${(res.size / 1048576).toFixed(2)} MB · ${Number.isFinite(dur) ? dur.toFixed(1) : '?'} s · ${st.codec_name || '?'} ${st.width || '?'}x${st.height || '?'} · crf ${res.crf} · recorded ${recordedS.toFixed(1)} s`);
  log(`billing row: ${found ? `found (${found === iid ? 'instance id' : 'label'})` : 'NOT found automatically'} · instances page lists label: ${stillListed ? 'YES (instance not deleted?)' : 'no (empty)'}`);
  const leaks = rep1.leaks.concat(rep2.leaks);
  log(leaks.length ? `BLUR CHECK FAILED: ${leakSummary(leaks)} visible → do not submit, fix BLUR_SELECTORS/BLUR_RECTS and record again`
    : `blur check ok (billing ${JSON.stringify(rep1.blurred)} · instances ${JSON.stringify(rep2.blurred)})`);
  log('watch the video once before committing it to evidence-live/evidence/live/');
  if (leaks.length || (Number.isFinite(dur) && dur > 60)) process.exitCode = 1;
}

async function preview() {
  const browser = await chromium.launch();
  const ctx = await newContext(browser, null);
  const page = await ctx.newPage();
  for (const [name, url] of [['billing', billingUrl], ['instances', instancesUrl]]) {
    await open(page, url);
    if (await isLogin(page)) throw new Error('login page shown: the storage state has expired');
    const found = name === 'billing' ? await focusRow(page) : null;
    const rep = await guardReport(page);
    const file = path.join(cfg.outDir, `preview_${name}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
    log(`${file} · ${name === 'billing' ? `row ${found ? 'found' : 'NOT found'} · ` : ''}${rep.leaks.length ? `LEAKS: ${leakSummary(rep.leaks)}` : 'blur ok'} ${JSON.stringify(rep.blurred)}`);
  }
  await browser.close();
}

async function exportBilling() {
  log('reminder: vast_billing.csv must be exported 1-24 h AFTER deleting the instance (Vast bills late)');
  const browser = await chromium.launch({ headless: fixture });
  const ctx = await newContext(browser, null);
  const page = await ctx.newPage();
  await open(page, billingUrl);
  const dl = page.waitForEvent('download', { timeout: fixture ? 5000 : 180000 });
  // Vast.ai (Dec 2026): "Export All" of the Transaction History opens a menu with "Export CSV" / "Export PDF"
  const btn = page.locator('[data-testid="charges-export-all-button"]').or(page.getByRole('button', { name: /csv|export|download/i })).first();
  if (await btn.count()) {
    await btn.click().catch(() => {});
    const item = page.getByRole('menuitem', { name: /csv/i }).first();
    if (await item.waitFor({ timeout: 3000 }).then(() => true, () => false)) await item.click().catch(() => {});
  }
  else log('no CSV/Export button found automatically: click the billing CSV download in the browser window (waiting 3 min)');
  let download;
  try { download = await dl; } catch {
    await browser.close();
    throw new Error('no download received');
  }
  const out = path.join(cfg.outDir, 'vast_billing.csv');
  await download.saveAs(out);
  await browser.close();
  const text = fs.readFileSync(out, 'utf8');
  const emails = (text.match(/[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi) || []).length;
  log(`saved ${out} (${text.split(/\r?\n/).filter(Boolean).length} lines)${emails ? ` · WARNING: contains ${emails} e-mail address(es): remove them before committing` : ''}`);
  if (label && !text.includes(label) && !(iid && text.includes(iid))) log('WARNING: neither the label nor the instance id appears in the CSV (bill not ready yet?)');
}

try {
  if (A['export-billing']) await exportBilling();
  else if (A.preview) await preview();
  else await record();
} catch (e) {
  console.error(String(e.message));
  process.exit(1);
}
