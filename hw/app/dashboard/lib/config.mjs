// Config = CLI flags (--key value / --key=value) > environment > .env in this folder > defaults.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export function parseArgs(argv = process.argv.slice(2)) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) args[a.slice(2, eq)] = a.slice(eq + 1);
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) args[a.slice(2)] = argv[++i];
    else args[a.slice(2)] = true;
  }
  return args;
}

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = raw.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '').trim();
    if (process.env[m[1]] === undefined || process.env[m[1]] === '') process.env[m[1]] = v;
  }
}

export function loadConfig(args = parseArgs()) {
  loadDotEnv(args.env ? path.resolve(String(args.env)) : path.join(ROOT, '.env'));
  const pick = (flag, env, def) => {
    const v = args[flag];
    if (v !== undefined && v !== true) return String(v);
    const e = process.env[env];
    return e !== undefined && e !== '' ? e : def;
  };
  const num = (flag, env, def) => Number(pick(flag, env, String(def)));
  const dir = (flag, env, def) => path.resolve(ROOT, pick(flag, env, def));
  const track = pick('track', 'TRACK', 'A').toUpperCase() === 'B' ? 'B' : 'A';
  const dashPort = num('dash-port', 'DASH_PORT', 3555);
  return {
    args,
    demo: args.demo === true || args.demo === '1' || process.env.DEMO === '1',
    track,
    tag: pick('tag', 'TAG', ''),
    nonce: pick('nonce', 'NONCE', ''),
    metricLabel: pick('metric-label', 'METRIC_LABEL', track === 'B' ? 'macro_f1' : 'mAP50'),
    host: pick('host', 'BOX_HOST', ''),
    port: pick('port', 'BOX_PORT', '22'),
    user: pick('user', 'BOX_USER', 'root'),
    key: pick('key', 'SSH_KEY', ''),
    sshOpts: pick('ssh-opts', 'SSH_EXTRA_OPTS', ''),
    remotePython: pick('remote-python', 'REMOTE_PYTHON', 'python3'),
    localPython: pick('python', 'PYTHON', process.platform === 'win32' ? 'python' : 'python3'),
    manifest: pick('manifest', 'MANIFEST', ''),
    dashPort,
    dashUrl: pick('url', 'DASH_URL', `http://127.0.0.1:${dashPort}/`),
    gpuPollS: num('gpu-poll', 'GPU_POLL_S', 3),
    logPollS: num('log-poll', 'LOG_POLL_S', 10),
    snapDir: dir('snap-dir', 'SNAP_DIR', 'shots'),
    framesDir: dir('frames-dir', 'FRAMES_DIR', 'frames'),
    outDir: dir('out', 'OUT_DIR', 'out'),
    remoteFramesDir: pick('remote-frames', 'REMOTE_FRAMES_DIR', 'evidence/evidence/live/timelapse/frames'),
    remoteStageDir: pick('remote-stage', 'REMOTE_STAGE_DIR', 'hw/.frames_incoming'),
    captureIntervalS: num('interval', 'CAPTURE_INTERVAL_S', 20),
    snapIntervalS: num('snap-interval', 'SNAP_INTERVAL_S', 30),
    vastState: pick('state', 'VAST_STATE', ''),
    vastInstanceId: pick('instance-id', 'VAST_INSTANCE_ID', ''),
    vastaiCli: pick('vastai', 'VASTAI_CLI', ''),
    instancesUrl: pick('instances-url', 'INSTANCES_URL', 'https://cloud.vast.ai/instances/'),
    billingUrl: pick('billing-url', 'BILLING_URL', 'https://cloud.vast.ai/billing/'),
    snapViewport: pick('snap-viewport', 'SNAP_VIEWPORT', '1280x800'),
    blurSelectors: pick('blur-selectors', 'BLUR_SELECTORS', '').split(',').map((s) => s.trim()).filter(Boolean),
    blurRects: pick('blur-rects', 'BLUR_RECTS', '').split(';').map((s) => s.split(',').map(Number))
      .filter((r) => r.length === 4 && r.every(Number.isFinite)),
    ffmpeg: pick('ffmpeg', 'FFMPEG', 'ffmpeg'),
  };
}

export function sshArgs(cfg, { scp = false } = {}) {
  const a = [scp ? '-P' : '-p', String(cfg.port), '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ConnectTimeout=10', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3'];
  if (cfg.key) a.push('-i', cfg.key, '-o', 'IdentitiesOnly=yes');
  if (cfg.sshOpts) a.push(...cfg.sshOpts.split(/\s+/).filter(Boolean));
  return a;
}

export const sshTarget = (cfg) => `${cfg.user}@${cfg.host}`;

export function run(cmd, argv, { input, timeoutMs = 60000, cwd } = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, argv, { cwd, windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => { stderr += `\n[timeout ${timeoutMs} ms]`; p.kill(); }, timeoutMs);
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => { stderr += d; });
    p.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, stdout, stderr: String(e.message) }); });
    p.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
    // a child that exits before reading stdin (ssh dropped by the box) gives EOF/EPIPE here; the exit code
    // already reports the failure, unhandled it crashed capture.mjs in the middle of the eval phase (run 2)
    p.stdin.on('error', (e) => { stderr += `\n[stdin ${e.code || e.message}]`; });
    if (input !== undefined) p.stdin.end(input); else p.stdin.end();
  });
}

export function findRepoRoot(start = ROOT) {
  let d = start;
  for (;;) {
    if (fs.existsSync(path.join(d, '.git'))) return d;
    const up = path.dirname(d);
    if (up === d) return null;
    d = up;
  }
}

// Storage state must live outside the repository (README: never commit it, never copy it to the box).
export function checkStatePath(p) {
  if (!p) throw new Error('VAST_STATE is empty: set the path of your Playwright storage state (outside the repo)');
  const abs = path.resolve(p);
  if (!fs.existsSync(abs)) throw new Error('VAST_STATE file not found (path is set but the file does not exist)');
  const repo = findRepoRoot();
  const inside = (root) => {
    const rel = path.relative(root, abs);
    return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
  };
  if (inside(ROOT) || (repo && inside(repo))) throw new Error('VAST_STATE is inside the repository: move it outside (e.g. ~/.vast/)');
  return abs;
}

export const utcStamp = (d = new Date()) => d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
export const log = (...m) => console.log(`[${new Date().toISOString().slice(11, 19)}Z]`, ...m);
