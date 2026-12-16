#!/usr/bin/env node
// Panel 1 source: opens the Vast.ai Instances page with YOUR saved storage state, blurs e-mail /
// balance / API keys (lib/blur.mjs, injected before the site's scripts), checks nothing sensitive is
// left unblurred, then writes shots/vast_latest.jpg (+ .json) every SNAP_INTERVAL_S seconds.
// The storage state is only handed to Playwright as a path: it is never printed, copied or written.
// usage: node vast_snap.mjs [--once] [--headed] [--fixture] [--url <url>]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT, loadConfig, checkStatePath, log } from './lib/config.mjs';
import { pageGuard, guardOptions, guardReport, leakSummary } from './lib/blur.mjs';

const cfg = loadConfig();
const A = cfg.args;
const fixture = Boolean(A.fixture);
const label = cfg.tag;
const url = A.url ? String(A.url)
  : fixture ? `${pathToFileURL(path.join(ROOT, 'test', 'fixtures', 'vast_fake.html')).href}?view=instances&label=${encodeURIComponent(label || 'hw-demo')}`
    : cfg.instancesUrl;
let statePath;
try {
  statePath = fixture ? undefined : checkStatePath(cfg.vastState);
} catch (e) {
  console.error(String(e.message));
  process.exit(2);
}
const [vw, vh] = cfg.snapViewport.split('x').map(Number);
fs.mkdirSync(cfg.snapDir, { recursive: true });
const jpg = path.join(cfg.snapDir, 'vast_latest.jpg');
const meta = path.join(cfg.snapDir, 'vast_latest.json');

function writeAtomic(file, data) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, data);
  for (let i = 0; ; i += 1) {
    try { fs.renameSync(tmp, file); return; } catch (e) { if (i >= 5) throw e; }
  }
}
const writeMeta = (m) => writeAtomic(meta, JSON.stringify({ interval_s: cfg.snapIntervalS, ...m }, null, 1));

const browser = await chromium.launch({ headless: !A.headed });
const context = await browser.newContext({ storageState: statePath, viewport: { width: vw || 1280, height: vh || 800 },
  deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'UTC' });
await context.addInitScript(pageGuard, guardOptions(cfg));
const page = await context.newPage();
log(`vast_snap: ${fixture ? 'FIXTURE' : 'storage state OK (outside repo)'} · label ${label || '-'} · every ${cfg.snapIntervalS}s → ${jpg}`);

async function findCard() {
  if (!label) return null;
  const hit = page.locator('body').getByText(label, { exact: false }).first();
  if (!(await hit.count())) return null;
  await hit.scrollIntoViewIfNeeded().catch(() => {});
  const ok = await hit.evaluate((el, minW) => {
    document.querySelectorAll('[data-hw-card]').forEach((e) => e.removeAttribute('data-hw-card'));
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const r = e.getBoundingClientRect();
      if (r.width >= minW && r.height >= 48) { e.setAttribute('data-hw-card', ''); return true; }
    }
    return false;
  }, Math.round((vw || 1280) * 0.45));
  return ok ? page.locator('[data-hw-card]').first() : null;
}

let first = true;
async function snapOnce() {
  if (first) await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  else await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  first = false;
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  if (label) await page.locator('body').getByText(label).first().waitFor({ timeout: 15000 }).catch(() => {});
  const loginPage = /log-?in|sign-?in/i.test(page.url()) || (await page.locator('input[type=password]').first().isVisible().catch(() => false));
  if (loginPage) {
    writeMeta({ status: 'login_required', checked_utc: new Date().toISOString() });
    log('login page shown: the storage state has expired. Re-create it (README) and restart vast_snap.');
    return;
  }
  const rep = await guardReport(page);
  if (rep.leaks.length) {
    writeMeta({ status: 'blur_failed', checked_utc: new Date().toISOString() });
    log(`blur check failed: ${leakSummary(rep.leaks)} still visible → snapshot NOT saved (add BLUR_SELECTORS / BLUR_RECTS)`);
    return;
  }
  const card = await findCard();
  const buf = card ? await card.screenshot({ type: 'jpeg', quality: 80 }) : await page.screenshot({ type: 'jpeg', quality: 80 });
  const captured = new Date().toISOString();
  writeAtomic(jpg, buf);
  writeMeta({ status: 'ok', captured_utc: captured, clip: card ? 'card' : 'viewport', label_found: Boolean(card), blurred: rep.blurred });
  log(`snap ${card ? 'instance card' : 'full page (label not found)'} · ${(buf.length / 1024).toFixed(0)} KB · blurred ${JSON.stringify(rep.blurred)}`);
}

let running = true;
const stop = async () => { running = false; await browser.close().catch(() => {}); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

while (running) {
  const t = Date.now();
  try {
    await snapOnce();
  } catch (e) {
    log(`snap failed: ${String(e.message).split('\n')[0]}`);
    first = true;
  }
  if (A.once) break;
  await new Promise((ok) => setTimeout(ok, Math.max(1000, cfg.snapIntervalS * 1000 - (Date.now() - t))));
}
await browser.close();
