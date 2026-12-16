// Fake GPU-box data for --demo mode. Deterministic: row k depends only on (track, k).
// CLI: node demo/make_demo_box.mjs  -> rewrites demo/sample-a and demo/sample-b
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEMO_TAG = 'hw-demo';
const BASE_MS = Date.parse('2026-12-20T08:00:00.000Z');

export const TRACKS = {
  A: { stepsPerEpoch: 40, epochs: 20, sampleSteps: 480, stepSec: 4.5, loss: [1.15, 2.6, 260], valGap: 0.12,
       metric: (e) => 0.86 - 0.62 * Math.exp(-e / 4.5), mem: 9800, lr: 0.01, evalN: 200, sampleTrained: 120,
       upstreams: ['8101', '8102', '8103', '8104', '8201', '8202', '8203', '8204'] },
  B: { stepsPerEpoch: 90, epochs: 3, sampleSteps: 170, stepSec: 9, loss: [0.32, 1.7, 60], valGap: 0.05,
       metric: (e) => 0.91 - 0.5 * Math.exp(-e / 0.9), mem: 15200, lr: 2e-4, evalN: 200, sampleTrained: 120,
       upstreams: ['8001', '8002'] },
};

function noise(...parts) {
  const h = crypto.createHash('sha256').update(parts.join(':')).digest();
  return h.readUInt32BE(0) / 0xffffffff;
}
const iso = (ms) => new Date(ms).toISOString();

export function trainRow(track, step, tsMs) {
  const t = TRACKS[track];
  const [floor, amp, tau] = t.loss;
  const loss = floor + amp * Math.exp(-step / tau) + (noise(track, 'l', step) - 0.5) * 0.35 * (floor + 0.3);
  const total = t.stepsPerEpoch * t.epochs;
  const lr = t.lr * 0.5 * (1 + Math.cos(Math.PI * Math.min(step, total) / total));
  const epoch = Math.floor((step - 1) / t.stepsPerEpoch) + 1;
  const mem = t.mem + Math.round(noise(track, 'm', step) * 300);
  return `${DEMO_TAG},${iso(tsMs)},${step},${epoch},${loss.toFixed(6)},${lr.toExponential(4)},${mem}`;
}

export function valRow(track, epoch, tsMs) {
  const t = TRACKS[track];
  const step = epoch * t.stepsPerEpoch;
  const [floor, amp, tau] = t.loss;
  const vloss = floor + t.valGap + amp * Math.exp(-step / tau) + (noise(track, 'v', epoch) - 0.5) * 0.05;
  const metric = Math.min(0.99, t.metric(epoch) + (noise(track, 'mt', epoch) - 0.5) * 0.02);
  return `${DEMO_TAG},${iso(tsMs)},${epoch},${step},${vloss.toFixed(6)},${metric.toFixed(4)}`;
}

export const evalId = (track, i) => crypto.createHash('sha256').update(`demo-${track}-${i}`).digest('hex').slice(0, 8);

export function predRow(track, model, i, tsMs) {
  const t = TRACKS[track];
  const id = evalId(track, i);
  const port = t.upstreams[Math.floor(noise(track, model, 'u', i) * t.upstreams.length)];
  const rid = crypto.createHash('md5').update(`${model}-${track}-${i}`).digest('hex');
  const failed = model === 'trained' && (i === 17 || i === 63);
  const base = { tag: DEMO_TAG, id, model, request_id: rid, x_upstream: failed ? '' : `127.0.0.1:${port}`,
    t_send: iso(tsMs - 180), t_recv: iso(tsMs), status: failed ? 0 : 200 };
  if (failed) return JSON.stringify({ ...base, raw: null, answer: null, error: 'timeout after 60 s (attempt 3)' });
  if (track === 'A') {
    const n = 1 + Math.floor(noise(id, 'n') * 4);
    const boxes = Array.from({ length: n }, (_, k) => ({
      cls: ['coca-cola', 'fanta', 'sprite'][k % 3], conf: Number((0.3 + noise(id, k) * 0.69).toFixed(4)),
      xyxy: [20 + k * 90, 40, 100 + k * 90, 160] }));
    const answer = { cola: 0, fanta: 0, sprite: 0 };
    for (const b of boxes) if (b.conf >= 0.25) answer[{ 'coca-cola': 'cola', fanta: 'fanta', sprite: 'sprite' }[b.cls]]++;
    return JSON.stringify({ ...base, raw: { boxes, conf_threshold: 0.25, imgsz: 640 }, answer, error: null });
  }
  const cat = ['REFUND', 'ORDER', 'ACCOUNT', 'DELIVERY'][Math.floor(noise(id, 'c') * 4)];
  const text = `{"category": "${cat}", "intent": "demo_intent", "reply": "demo reply"}`;
  const lp = -0.02 - noise(id, 'lp') * 0.3;
  return JSON.stringify({ ...base, raw: { text, logprobs: [{ token: cat, logprob: Number(lp.toFixed(5)) }], completion_tokens: 28 },
    answer: { category: cat, intent: 'demo_intent', conf_pct: Math.floor(Math.exp(lp) * 100), reply_len: 10 }, error: null });
}

// Samples carry a ".sample" infix so they never share a name with the graded files in hw/results/.
export const sampleName = (name) => name.replace(/\.(csv|jsonl)$/, '.sample.$1');

export function writeSample(track, dir) {
  const t = TRACKS[track];
  fs.mkdirSync(dir, { recursive: true });
  const train = ['tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb'];
  const val = ['tag,ts_utc,epoch,step,val_loss,val_metric'];
  for (let s = 1; s <= t.sampleSteps; s++) {
    const ts = BASE_MS + s * t.stepSec * 1000;
    train.push(trainRow(track, s, ts));
    if (s % t.stepsPerEpoch === 0) val.push(valRow(track, s / t.stepsPerEpoch, ts + 15000));
  }
  const manifest = ['id,sha256'];
  for (let i = 0; i < t.evalN; i++) manifest.push(`${evalId(track, i)},${crypto.createHash('sha256').update(`f${i}`).digest('hex')}`);
  const evalStart = BASE_MS + 4000 * 1000;
  const baseline = [];
  const trained = [];
  for (let i = 0; i < t.evalN; i++) baseline.push(predRow(track, 'baseline', i, evalStart + i * 600));
  for (let i = 0; i < t.sampleTrained; i++) trained.push(predRow(track, 'trained', i, evalStart + 200000 + i * 600));
  const w = (name, lines) => fs.writeFileSync(path.join(dir, sampleName(name)), lines.join('\n') + '\n');
  w('train-log.csv', train);
  w('val-log.csv', val);
  w('manifest.csv', manifest);
  w('baseline_predictions.jsonl', baseline);
  w('predictions.jsonl', trained);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeSample('A', path.join(HERE, 'sample-a'));
  writeSample('B', path.join(HERE, 'sample-b'));
  console.log('wrote demo/sample-a and demo/sample-b');
}
