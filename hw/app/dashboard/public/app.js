'use strict';
// Every dynamic value is passed through esc() (text) or num() (numbers) before it reaches setHTML.
const $ = (id) => document.getElementById(id);
const C = { green: '#3fb950', blue: '#58a6ff', orange: '#f0883e', purple: '#bc8cff', grid: '#233041', axis: '#3a4a5c' };
let S = null;
let snapKey = '';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const utc = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
const hhmmss = (ms) => new Date(ms).toISOString().slice(11, 19) + 'Z';
const ago = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 120 ? `${s}s ago` : `${Math.round(s / 60)}m ago`; };
const int = (v) => (v == null ? '-' : Math.round(num(v)).toLocaleString('en-US'));
const dur = (sec) => {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); const s = sec % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};
const isoMs = (s) => { const t = Date.parse(s); return Number.isFinite(t) ? t : null; };

function setHTML(el, html) {
  const range = document.createRange();
  range.selectNodeContents(el);
  el.replaceChildren(range.createContextualFragment(html));
}

function tickClock() { $('clock').textContent = utc(Date.now()); }
setInterval(tickClock, 200);
tickClock();

function niceTicks(lo, hi, n) {
  if (!(hi > lo)) hi = lo + 1;
  const raw = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) ticks.push(Number(v.toPrecision(12)));
  return { ticks, step };
}
function fmtTick(v, step) {
  if (Math.abs(v) >= 10000) return `${Math.round(v / 1000)}k`;
  const d = Math.max(0, Math.min(4, -Math.floor(Math.log10(step) + 1e-9)));
  return v.toFixed(d);
}

function chart(svg, o) {
  const { w, h } = o;
  const m = { l: 44, r: 10, t: 20, b: 20 };
  svg.setAttribute('width', w);
  svg.setAttribute('height', h);
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const series = o.series.map((s) => ({ ...s, x: s.x.map(num), y: s.y.map((v) => (v == null ? null : num(v))),
    lo: s.lo ? s.lo.map(num) : null, hi: s.hi ? s.hi.map(num) : null }));
  const xs = [];
  const ys = [];
  for (const s of series) {
    xs.push(...s.x);
    ys.push(...s.y.filter((v) => v != null));
    if (s.lo) ys.push(...s.lo, ...s.hi);
  }
  const out = [`<rect x="${m.l}" y="${m.t}" width="${w - m.l - m.r}" height="${h - m.t - m.b}" fill="#0f151c" stroke="${C.axis}" stroke-width="1"/>`];
  let lx = m.l;
  for (const s of series) {
    const label = esc(s.label);
    out.push(`<rect x="${lx}" y="5" width="10" height="3" fill="${s.color}"/><text class="lg" x="${lx + 14}" y="12" style="fill:${s.color}">${label}</text>`);
    lx += 22 + String(s.label).length * 6.6;
  }
  if (!xs.length || !ys.length) {
    out.push(`<text x="${w / 2}" y="${h / 2}" text-anchor="middle">${esc(o.empty || 'no data yet')}</text>`);
    setHTML(svg, out.join(''));
    return;
  }
  let x0 = o.xMin ?? Math.min(...xs);
  let x1 = o.xMax ?? Math.max(...xs);
  if (x1 === x0) { x0 -= 1; x1 += 1; }
  let y0 = o.yMin ?? Math.min(...ys);
  let y1 = o.yMax ?? Math.max(...ys);
  if (o.yMin == null || o.yMax == null) {
    const pad = (y1 - y0 || Math.abs(y1) || 1) * 0.06;
    if (o.yMin == null) y0 -= pad;
    if (o.yMax == null) y1 += pad;
  }
  const X = (v) => (m.l + ((v - x0) / (x1 - x0)) * (w - m.l - m.r)).toFixed(1);
  const Y = (v) => (h - m.b - ((v - y0) / (y1 - y0)) * (h - m.t - m.b)).toFixed(1);
  const yt = niceTicks(y0, y1, 4);
  for (const v of yt.ticks) {
    if (v < y0 || v > y1) continue;
    out.push(`<line x1="${m.l}" x2="${w - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${C.grid}"/><text x="${m.l - 4}" y="${num(Y(v)) + 3.5}" text-anchor="end">${fmtTick(v, yt.step)}</text>`);
  }
  const xt = niceTicks(x0, x1, o.xTicks || 5);
  for (const v of xt.ticks) {
    if (v < x0 || v > x1) continue;
    out.push(`<text x="${X(v)}" y="${h - 6}" text-anchor="middle">${fmtTick(v, xt.step)}</text>`);
  }
  if (o.xLabel) out.push(`<text x="${w - m.r}" y="${m.t + 12}" text-anchor="end">${esc(o.xLabel)}</text>`);
  for (const s of series) {
    if (s.lo && s.x.length > 1) {
      const up = s.x.map((x, i) => `${X(x)},${Y(s.hi[i])}`);
      const dn = s.x.map((x, i) => `${X(x)},${Y(s.lo[i])}`).reverse();
      out.push(`<polygon points="${up.concat(dn).join(' ')}" fill="${s.color}" fill-opacity="0.16" stroke="none"/>`);
    }
    const pts = s.x.map((x, i) => [x, s.y[i]]).filter((p) => p[1] != null);
    if (pts.length > 1) out.push(`<polyline points="${pts.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="${s.width || 1.6}" stroke-linejoin="round"/>`);
    if (s.dots) for (const p of pts) out.push(`<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="2.6" fill="${s.color}"/>`);
  }
  setHTML(svg, out.join(''));
}

function spark(hist, w, h) {
  const now = S.now;
  const span = 10 * 60 * 1000;
  const X = (t) => (w - ((now - t) / span) * w).toFixed(1);
  const Y = (v) => (h - 2 - (num(v) / 100) * (h - 4)).toFixed(1);
  const line = (idx, color, width) => {
    const pts = hist.filter((p) => p[idx] != null).map((p) => `${X(num(p[0]))},${Y(p[idx])}`);
    return pts.length > 1 ? `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="${width}"/>` : '';
  };
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<rect width="${w}" height="${h}" fill="#0f151c" stroke="${C.axis}"/>`
    + `<line x1="0" x2="${w}" y1="${Y(50)}" y2="${Y(50)}" stroke="${C.grid}"/>`
    + line(2, C.blue, 1.2) + line(1, C.green, 1.6)
    + `<text x="4" y="11">util % (green) / mem % (blue) · last 10 min</text></svg>`;
}

function renderHeader() {
  const { cfg, fast } = S;
  $('tag').textContent = cfg.tag || '(TAG not set)';
  const phase = String(fast?.phase || 'unknown');
  $('phase').textContent = `phase ${phase}`;
  $('phase').className = `phase ${phase.replace(/[^a-z]/gi, '')}`;
  $('track').textContent = `track ${cfg.track} · metric ${cfg.metricLabel}`;
  $('demo').hidden = !cfg.demo;
  setHTML($('sub'), `nonce <b>${esc(cfg.nonce || '-')}</b> · evidence <b>${esc(fast?.sha || '-')}</b> · inst <b>${esc(fast?.instance_id || S.vast?.id || '-')}</b>`);
}

function renderVast() {
  const { snap, vast, cfg, fast } = S;
  const img = $('vastimg');
  const msg = $('vastmsg');
  const key = `${snap.image}|${snap.captured_utc || ''}`;
  if (snap.image && key !== snapKey) {
    snapKey = key;
    img.src = `/vast.jpg?v=${encodeURIComponent(snap.captured_utc || Date.now())}`;
  }
  img.className = snap.image ? 'on' : '';
  const capturedMs = isoMs(snap.captured_utc);
  const age = capturedMs ? S.now - capturedMs : null;
  const late = age != null && age > 3 * 1000 * num(snap.interval_s, 30);
  $('p1cap').className = `cap${late ? ' bad' : ''}`;
  $('p1cap').textContent = capturedMs ? `snap ${hhmmss(capturedMs)} · ${ago(age)}` : 'no snapshot';
  if (snap.status === 'login_required') msg.textContent = 'Vast.ai login expired: re-create the storage state';
  else if (!snap.image) msg.textContent = 'no snapshot yet: run  npm run snap';
  else msg.textContent = '';
  if (vast) {
    const up = vast.start_date ? dur(S.now / 1000 - num(vast.start_date)) : '-';
    const price = vast.dph_total != null ? `$${num(vast.dph_total).toFixed(3)}/hr` : '-';
    const src = vast.source === 'cli' ? `${esc(vast.actual_status || vast.cur_state || '')} · vastai CLI ${esc(ago(S.now - S.vastAt))}`
      : 'from vast_instance_start.json on the box';
    setHTML($('vastinfo'), `<span class="k">label</span> <b>${esc(vast.label)}</b> · <b>${esc(vast.num_gpus)}× ${esc(vast.gpu_name)}</b>`
      + ` · <span class="k">up</span> <b>${esc(up)}</b> · <b>${esc(price)}</b><br><span class="k">instance ${esc(vast.id)} · ${src}</span>`);
  } else {
    setHTML($('vastinfo'), `<span class="k">label</span> <b>${esc(cfg.tag)}</b> · <span class="k">instance</span> <b>${esc(fast?.instance_id || '-')}</b>`
      + `<br><span class="k">${esc(S.vastErr || 'GPU count, uptime and $/hr: see the snapshot above')}</span>`);
  }
}

function renderGpus() {
  const { fast, cfg } = S;
  const age = S.fastAt ? S.now - S.fastAt : null;
  const stale = age == null || age > Math.max(15000, cfg.gpuPollS * 4000);
  $('p2cap').className = `cap${stale ? ' bad' : ''}`;
  $('p2cap').textContent = fast ? `sampled ${hhmmss(fast.t * 1000)} · every ${cfg.gpuPollS}s${stale ? ' · STALE' : ''}` : 'waiting for box';
  if (!fast) { setHTML($('gpus'), `<div class="msg">${esc(S.connErr || 'connecting...')}</div>`); return; }
  if (!fast.gpus?.length) { setHTML($('gpus'), `<div class="bad mono">${esc(fast.gpu_err || 'no GPU')}</div>`); return; }
  setHTML($('gpus'), fast.gpus.map((g) => {
    const pct = g.mem_total ? (100 * num(g.mem_used)) / num(g.mem_total, 1) : 0;
    const extra = [g.temp != null ? `${num(g.temp)}°C` : null, g.power != null ? `${num(g.power)} W` : null].filter(Boolean).join(' · ');
    return `<div class="gpu"><div class="gl"><span class="name"><b>GPU${num(g.index)}</b> ${esc(g.name)} <span class="muted">${esc((g.uuid || '').slice(0, 12))}</span></span><span>${extra}</span></div>`
      + `<div class="bar"><span class="lbl">util</span><div class="track"><div class="fill" style="width:${num(g.util)}%"></div></div><span class="val"><b>${g.util == null ? '-' : num(g.util)} %</b></span></div>`
      + `<div class="bar mem"><span class="lbl">mem</span><div class="track"><div class="fill" style="width:${pct.toFixed(1)}%"></div></div><span class="val">${int(g.mem_used)} / ${int(g.mem_total)} MiB</span></div>`
      + spark(S.gpuHist[g.index] || [], 606, 44) + '</div>';
  }).join(''));
}

function renderTrain() {
  const { slow, cfg, fast } = S;
  const tr = slow?.train;
  const val = slow?.val?.rows || [];
  const loss = tr?.loss || { x: [], mean: [], min: [], max: [], bucket: 1 };
  const banded = loss.bucket > 1;
  chart($('lossChart'), {
    w: 404, h: 222, xLabel: 'step', empty: tr?.exists === false ? 'train-log.csv not found yet' : 'no data yet',
    series: [
      { label: banded ? `train_loss (mean of ${num(loss.bucket)} steps)` : 'train_loss', color: C.blue, x: loss.x, y: loss.mean,
        lo: banded ? loss.min : null, hi: banded ? loss.max : null, dots: loss.x.length === 1 },
      { label: 'val_loss', color: C.orange, x: val.map((r) => r.step), y: val.map((r) => r.val_loss), dots: true, width: 1.4 },
    ],
  });
  const mv = val.map((r) => r.val_metric).filter((v) => v != null);
  const unit = mv.length && mv.every((v) => v >= 0 && v <= 1);
  chart($('metricChart'), {
    w: 198, h: 222, xLabel: 'epoch', xTicks: 4, yMin: unit ? 0 : undefined, yMax: unit ? 1 : undefined, empty: 'no val rows yet',
    series: [{ label: `val ${cfg.metricLabel}`, color: C.green, x: val.map((r) => r.epoch), y: val.map((r) => r.val_metric), dots: true }],
  });
  const last = tr?.last;
  setHTML($('trainlast'), last
    ? `<span class="k">last </span> step <b>${esc(last.step)}</b> · ep ${esc(last.epoch)} · train_loss <b>${esc(last.train_loss)}</b> · lr ${esc(last.lr)} · ${esc((last.ts_utc || '').slice(11))}`
    : '<span class="k">last </span> -');
  const lv = val[val.length - 1];
  let best = null;
  for (const r of val) if (r.val_metric != null && (!best || r.val_metric > best.val_metric)) best = r;
  setHTML($('vallast'), lv
    ? `<span class="k">val  </span> ep <b>${esc(lv.epoch)}</b> · val_loss ${esc(lv.val_loss ?? '-')} · ${esc(cfg.metricLabel)} <b>${esc(lv.val_metric ?? '-')}</b> · best ${best ? `${esc(best.val_metric)} (ep ${esc(best.epoch)})` : '-'}`
    : '<span class="k">val  </span> -');
  const first = isoMs(tr?.first_ts);
  const lastMs = isoMs(last?.ts_utc);
  let cap = `rows ${num(tr?.rows)} · logs ${S.slowAt ? ago(S.now - S.slowAt) : '-'}`;
  let cls = 'cap';
  if (first && lastMs) {
    const end = fast?.phase === 'train' ? S.now : lastMs;
    const el = (end - first) / 1000;
    cap = `train ${dur(el)} / 60:00 · ${cap}`;
    if (el > 55 * 60) cls += ' warn';
  }
  $('p3cap').className = cls;
  $('p3cap').textContent = cap;
}

function evalBlock(title, file, f, total) {
  const n = num(f?.answered);
  const pct = total ? Math.min(100, (100 * n) / total) : 0;
  const ups = Object.entries(f?.by_upstream || {});
  const common = ups.length && ups.every(([u]) => u.startsWith('127.0.0.1:'));
  const chips = ups.map(([u, c]) => `<span class="chip">${esc(common ? u.slice(9) : u)} <b>${num(c)}</b></span>`).join('');
  const errCls = f?.errors ? 'bad' : 'ok';
  return `<div class="ev"><div class="evh"><span><b>${esc(title)}</b> <span class="file">${esc(file)}</span></span>`
    + `<span><span class="cnt">${n} / ${total == null ? '?' : num(total)}</span>  <span class="${errCls}">errors ${num(f?.errors)}</span>  <span class="muted">${num(f?.per_min)}/min</span></span></div>`
    + `<div class="track"><div class="fill${total && n >= total ? ' done' : ''}" style="width:${pct.toFixed(1)}%"></div></div>`
    + `<div class="chips">${ups.length ? `<span class="muted">${common ? 'per upstream 127.0.0.1' : 'per upstream'}</span>${chips}` : '<span class="muted">per upstream: -</span>'}</div></div>`;
}

function renderEval() {
  const { slow, fast } = S;
  const ev = slow?.eval;
  const total = ev?.manifest?.total ?? null;
  const files = ev?.files || {};
  const phase = fast?.phase;
  $('p4cap').className = `cap${phase === 'eval' ? ' ok' : ''}`;
  $('p4cap').textContent = `${phase === 'eval' ? 'phase eval · running' : 'waiting for phase eval'} · manifest ${total ?? 'not found'}`;
  const v = files.val;
  const valLine = v ? `<div class="evline">val_predictions.jsonl · ${num(v.answered)} answered · <span class="${v.errors ? 'bad' : ''}">errors ${num(v.errors)}</span> · ${num(v.per_min)}/min</div>` : '';
  setHTML($('evals'), valLine
    + evalBlock('baseline', 'baseline_predictions.jsonl', files.baseline, total)
    + evalBlock('trained', 'predictions.jsonl', files.trained, total));
  $('tail').textContent = (slow?.train?.tail || []).join('\n') || '-';
}

function renderFooter() {
  const { cfg } = S;
  const src = cfg.demo ? 'demo box' : 'ssh';
  const ok = S.conn === 'ok';
  $('conn').className = ok ? '' : 'bad';
  $('conn').textContent = ok
    ? `source ${src} ok · gpu ${S.fastAt ? ago(S.now - S.fastAt) : '-'} · logs ${S.slowAt ? ago(S.now - S.slowAt) : '-'}`
    : `source ${src} ${S.conn}: ${S.connErr || ''}`;
  const skew = S.skewMs == null ? '-' : `${S.skewMs < -49 ? '-' : '+'}${Math.abs(S.skewMs / 1000).toFixed(1)}s`;
  $('foot2').textContent = `clock skew vs box ${skew} · capture every ${cfg.captureIntervalS}s`;
  $('foot2').className = S.skewMs != null && Math.abs(S.skewMs) > 3000 ? 'warn' : '';
}

function render() {
  for (const fn of [renderHeader, renderVast, renderGpus, renderTrain, renderEval, renderFooter]) {
    try { fn(); } catch (e) { console.error(fn.name, e); }
  }
}

async function refresh() {
  const r = await fetch('/api/state', { cache: 'no-store' });
  S = await r.json();
  render();
  const img = $('vastimg');
  if (img.classList.contains('on') && !img.complete) await Promise.race([img.decode().catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);
}

window.__refresh = () => refresh().then(() => true, (e) => String(e));
window.__setFrame = (name) => { $('frame').textContent = `frame ${name}`; };
refresh().catch(() => {});
setInterval(() => refresh().catch(() => {}), 1000);
