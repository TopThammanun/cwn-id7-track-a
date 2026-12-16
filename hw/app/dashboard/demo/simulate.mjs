// --demo: builds a fake box home in a temp dir from demo/sample-*, then keeps appending
// rows so the dashboard (and the timelapse) move like a real run.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRACKS, trainRow, valRow, predRow, sampleName } from './make_demo_box.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export function startDemo({ track = 'A', tag = '', phase = 'train', stepMs = 1000 } = {}) {
  const t = TRACKS[track] || TRACKS.A;
  const sample = path.join(HERE, track === 'B' ? 'sample-b' : 'sample-a');
  const home = path.join(os.tmpdir(), `hw-dash-demo-${track === 'B' ? 'b' : 'a'}`);
  fs.rmSync(home, { recursive: true, force: true });
  const trainDir = path.join(home, 'hw', 'results', 'train');
  const qDir = path.join(home, 'hw', 'results', 'quality');
  fs.mkdirSync(trainDir, { recursive: true });
  fs.mkdirSync(qDir, { recursive: true });
  fs.mkdirSync(path.join(home, 'evidence', 'evidence', 'live'), { recursive: true });
  fs.writeFileSync(path.join(home, 'evidence', 'evidence', 'live', 'vast_instance_start.json'), JSON.stringify({
    id: 29384756, label: tag || 'hw-demo', num_gpus: 2, gpu_name: 'RTX 4090', dph_total: 0.812,
    start_date: Date.now() / 1000 - 3725, actual_status: 'running', extra_env: 'removed', ssh_key: 'removed' }));
  const files = [['train-log.csv', trainDir], ['val-log.csv', trainDir], ['manifest.csv', qDir]];
  if (phase === 'eval') files.push(['baseline_predictions.jsonl', qDir], ['predictions.jsonl', qDir]);
  // shift the sample's fixed timestamps so the copied history ends one second ago
  const ISO = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g;
  const texts = files.map(([name]) => fs.readFileSync(path.join(sample, sampleName(name)), 'utf8'));
  const maxTs = Math.max(...texts.flatMap((s) => (s.match(ISO) || []).map(Date.parse)));
  const delta = Date.now() - 1000 - maxTs;
  files.forEach(([name, dir], i) => fs.writeFileSync(path.join(dir, name),
    texts[i].replace(ISO, (m) => new Date(Date.parse(m) + delta).toISOString())));
  const phaseFile = path.join(home, 'hw', 'PHASE');
  const setPhase = (p) => { phase = p; fs.writeFileSync(phaseFile, p + '\n'); };

  const total = t.stepsPerEpoch * t.epochs;
  let step = t.sampleSteps;
  let nBase = phase === 'eval' ? t.evalN : 0;
  let nTrained = phase === 'eval' ? t.sampleTrained : 0;
  setPhase(phase);
  const append = (file, line) => fs.appendFileSync(file, line + '\n');

  const timer = setInterval(() => {
    const now = Date.now();
    if (phase === 'train') {
      step += 1;
      append(path.join(trainDir, 'train-log.csv'), trainRow(track, step, now));
      if (step % t.stepsPerEpoch === 0) append(path.join(trainDir, 'val-log.csv'), valRow(track, step / t.stepsPerEpoch, now + 50));
      if (step >= total) setPhase('eval');
    } else if (phase === 'eval') {
      for (let k = 0; k < 2; k++) {
        if (nBase < t.evalN) append(path.join(qDir, 'baseline_predictions.jsonl'), predRow(track, 'baseline', nBase++, now));
        else if (nTrained < t.evalN) append(path.join(qDir, 'predictions.jsonl'), predRow(track, 'trained', nTrained++, now));
        else { setPhase('serve'); break; }
      }
    }
  }, stepMs);

  return {
    home,
    stop() {
      clearInterval(timer);
      try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* temp dir */ }
    },
  };
}
