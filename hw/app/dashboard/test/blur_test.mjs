#!/usr/bin/env node
// Offline test of the privacy guard against test/fixtures/vast_fake.html (fake e-mails, "$12.34"
// balance, a 64-hex API key). Never opens a real Vast.ai page.
// usage: node test/blur_test.mjs [--out <dir>]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT, parseArgs } from '../lib/config.mjs';
import { pageGuard, guardReport, leakSummary } from '../lib/blur.mjs';

const args = parseArgs();
const out = path.resolve(String(args.out || path.join(ROOT, 'out', 'blur-test')));
fs.mkdirSync(out, { recursive: true });
const fixture = pathToFileURL(path.join(ROOT, 'test', 'fixtures', 'vast_fake.html')).href;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await context.addInitScript(pageGuard, { nonce: 'testnonce000', tag: 'hw-7a-u59f6q', overlay: true, curtain: false, rects: [], selectors: [] });
const page = await context.newPage();

const isBlurred = (sel) => page.locator(sel).evaluate((el) => {
  for (let e = el; e && e.nodeType === 1; e = e.parentElement) if (getComputedStyle(e).filter.includes('blur')) return true;
  return false;
});

let failed = 0;
const expect = async (what, sel, want) => {
  const got = await isBlurred(sel);
  const ok = got === want;
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(34)} ${want ? 'blurred' : 'visible'} (got ${got ? 'blurred' : 'visible'})`);
};

await page.goto(`${fixture}?view=instances`);
await page.waitForTimeout(2200);
await expect('header balance "$12.34"', '#hdr-balance', true);
await expect('header e-mail', '#hdr-email', true);
await expect('balance in main "$12.34"', '#balance-amount', true);
await expect('API key text (64 hex)', '#apikey', true);
await expect('API key in <input>', '#apikey-input', true);
await expect('e-mail added 1.5 s after load', '#late-email', true);
await expect('instance label', '#label', false);
await expect('price "$0.812/hr"', '#price', false);
await expect('uptime', '#uptime', false);
let rep = await guardReport(page);
console.log(`${rep.leaks.length ? 'FAIL' : 'PASS'}  leak check (instances)              ${rep.leaks.length ? leakSummary(rep.leaks) : 'no unblurred e-mail/key/balance'}`);
if (rep.leaks.length) failed += 1;
await page.screenshot({ path: path.join(out, 'blur_instances.jpg'), type: 'jpeg', quality: 80 });

await page.goto(`${fixture}?view=billing`);
await page.waitForTimeout(500);
await expect('billing balance "$12.34"', '#billing-balance', true);
await expect('instance charge "$2.61"', '#row-target .amount', false);
await expect('instance row', '#row-target', false);
await expect('card descriptor "MASTERCARD ...4242"', '#card-desc', true);
rep = await guardReport(page);
console.log(`${rep.leaks.length ? 'FAIL' : 'PASS'}  leak check (billing)                ${rep.leaks.length ? leakSummary(rep.leaks) : 'no unblurred e-mail/key/balance'}`);
if (rep.leaks.length) failed += 1;
await page.screenshot({ path: path.join(out, 'blur_billing.jpg'), type: 'jpeg', quality: 80 });

await browser.close();
console.log(`${failed ? 'FAILED' : 'ALL PASSED'} · screenshots in ${out}`);
process.exit(failed ? 1 : 0);
