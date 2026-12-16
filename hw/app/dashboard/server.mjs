#!/usr/bin/env node
// Live Training Dashboard server: one 1280x720 page on 127.0.0.1, data from the GPU box over one
// long-lived SSH session (probe.py piped into the box's python3), or from a fake box with --demo.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, loadConfig, sshArgs, sshTarget, run, log } from './lib/config.mjs';
import { startDemo } from './demo/simulate.mjs';

const cfg = loadConfig();
if (!cfg.demo && !cfg.host) {
  console.error('BOX_HOST is empty: set it in .env or pass --host <ip> --port <ssh port> (or run with --demo)');
  process.exit(2);
}

const HIST_MS = 10 * 60 * 1000;
const state = { conn: 'starting', connErr: '', fast: null, fastAt: 0, slow: null, slowAt: 0, skewMs: null,
  gpuHist: {}, vast: null, vastAt: 0, vastErr: '', startedAt: Date.now() };

let demo = null;
if (cfg.demo) {
  demo = startDemo({ track: cfg.track, tag: cfg.tag, phase: String(cfg.args['demo-phase'] || process.env.DEMO_PHASE || 'train'),
    stepMs: Number(cfg.args['demo-step-ms'] || process.env.DEMO_STEP_MS || 1000) });
  log('demo box (temp):', demo.home);
}

const probeSrc = fs.readFileSync(path.join(ROOT, 'probe.py'), 'utf8');
let child = null;
let backoff = 2000;
let stopping = false;

function probeCommand() {
  const common = ['--gpu-interval', String(cfg.gpuPollS), '--log-interval', String(cfg.logPollS)];
  if (cfg.manifest) common.push('--manifest', cfg.manifest);
  if (cfg.demo) {
    return [cfg.localPython, ['-', '--home', demo.home, '--fake-gpu', '--fake-sha', '--instance-id', 'demo', ...common]];
  }
  const py = cfg.remotePython === 'python3'
    ? 'p=$(command -v python3 || ls /opt/conda/bin/python3 /venv/main/bin/python3 2>/dev/null | head -n1); exec "$p"'
    : `exec ${cfg.remotePython}`;
  return ['ssh', [...sshArgs(cfg), sshTarget(cfg), `${py} - ${common.join(' ')}`]];
}

function onMessage(msg) {
  const now = Date.now();
  if (msg.k === 'fast') {
    state.fast = msg;
    state.fastAt = now;
    state.skewMs = Math.round(now - msg.t * 1000);
    for (const g of msg.gpus || []) {
      const h = (state.gpuHist[g.index] ||= []);
      h.push([now, g.util, g.mem_total ? Math.round((100 * g.mem_used) / g.mem_total) : null]);
      while (h.length && h[0][0] < now - HIST_MS) h.shift();
    }
  } else if (msg.k === 'slow') {
    state.slow = msg;
    state.slowAt = now;
  }
}

function startProbe() {
  const [cmd, argv] = probeCommand();
  state.conn = 'connecting';
  child = spawn(cmd, argv, { windowsHide: true });
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        onMessage(JSON.parse(line));
        state.conn = 'ok';
        state.connErr = '';
        backoff = 2000;
      } catch { /* ignore banner / non-JSON lines */ }
    }
  });
  child.stderr.on('data', (d) => {
    const s = String(d).trim();
    if (s) state.connErr = s.split(/\r?\n/).pop().slice(0, 160);
  });
  child.stdin.on('error', () => {});
  child.stdin.end(probeSrc);
  child.on('error', (e) => { state.connErr = String(e.message).slice(0, 160); });
  child.on('close', (code) => {
    child = null;
    state.conn = 'down';
    if (!state.connErr) state.connErr = `probe exited (code ${code})`;
    if (stopping) return;
    log(`probe stopped (${state.connErr}); retry in ${backoff / 1000}s`);
    setTimeout(startProbe, backoff);
    backoff = Math.min(backoff * 2, 30000);
  });
}

// Optional live source for the panel-1 info line; without it the line comes from the box's
// ~/evidence/evidence/live/vast_instance_start.json (whitelisted fields, read by probe.py).
async function pollVast() {
  if (cfg.demo || !cfg.vastaiCli || !/^\d+$/.test(cfg.vastInstanceId)) return;
  const [bin, ...pre] = cfg.vastaiCli.split(/\s+/).filter(Boolean);
  const r = await run(bin, [...pre, 'show', 'instance', cfg.vastInstanceId, '--raw'], { timeoutMs: 30000 });
  if (r.code !== 0) { state.vastErr = 'vastai CLI failed'; return; }
  try {
    const j = JSON.parse(r.stdout.slice(r.stdout.indexOf('{')));
    const keep = ['id', 'label', 'num_gpus', 'gpu_name', 'dph_total', 'start_date', 'actual_status', 'cur_state'];
    state.vast = Object.fromEntries(keep.map((k) => [k, j[k] ?? null]));
    state.vastAt = Date.now();
    state.vastErr = '';
  } catch { state.vastErr = 'vastai CLI output is not JSON'; }
}

function snapMeta() {
  const image = fs.existsSync(path.join(cfg.snapDir, 'vast_latest.jpg'));
  try {
    return { ...JSON.parse(fs.readFileSync(path.join(cfg.snapDir, 'vast_latest.json'), 'utf8')), image };
  } catch {
    return { image };
  }
}

function apiState() {
  return {
    now: Date.now(),
    cfg: { tag: cfg.tag, nonce: cfg.nonce, track: cfg.track, metricLabel: cfg.metricLabel, demo: cfg.demo,
      gpuPollS: cfg.gpuPollS, logPollS: cfg.logPollS, captureIntervalS: cfg.captureIntervalS },
    conn: state.conn, connErr: state.connErr, fast: state.fast, fastAt: state.fastAt, slow: state.slow,
    slowAt: state.slowAt, skewMs: state.skewMs, gpuHist: state.gpuHist,
    vast: state.vast ? { ...state.vast, source: 'cli' } : state.slow?.vast_start ? { ...state.slow.vast_start, source: 'start_json' } : null,
    vastAt: state.vastAt, vastErr: state.vastErr, snap: snapMeta(),
  };
}

const STATIC = { '/': ['index.html', 'text/html; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'] };

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const send = (code, type, body) => {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
  };
  try {
    if (pathname === '/api/state') return send(200, 'application/json', JSON.stringify(apiState()));
    if (pathname === '/vast.jpg') {
      const f = path.join(cfg.snapDir, 'vast_latest.jpg');
      return fs.existsSync(f) ? send(200, 'image/jpeg', fs.readFileSync(f)) : send(404, 'text/plain', 'no snapshot');
    }
    const s = STATIC[pathname];
    if (s) return send(200, s[1], fs.readFileSync(path.join(ROOT, 'public', s[0])));
    return send(404, 'text/plain', 'not found');
  } catch (e) {
    return send(500, 'text/plain', String(e.message));
  }
});

server.listen(cfg.dashPort, '127.0.0.1', () => {
  log(`dashboard http://127.0.0.1:${cfg.dashPort}/  track ${cfg.track}  tag ${cfg.tag || '-'}  ${cfg.demo ? 'DEMO' : `ssh ${cfg.user}@${cfg.host} -p ${cfg.port}`}`);
  startProbe();
  pollVast();
  setInterval(pollVast, 60000);
});

function shutdown() {
  stopping = true;
  if (child) child.kill();
  if (demo) demo.stop();
  server.close();
  setTimeout(() => process.exit(0), 300);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
