// Privacy guard injected with context.addInitScript() so it runs in every document BEFORE the site's
// own scripts: blurs e-mail addresses, API-key-like strings and account balance/credit amounts, keeps
// blurring new DOM (MutationObserver runs before the next paint), optional UTC+nonce overlay and a
// "curtain" that hides the page until the first scan is done (used while recording video).

export function pageGuard(o) {
  if (window.__hwGuard) return;
  const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/i;
  const PREFIXED = /(?:github_pat_|ghp_|gho_|sk-|sk_|pk_|hf_|xox[abp]-)[A-Za-z0-9_-]{12,}/;
  const LONG = /[A-Za-z0-9_-]{32,}/g;
  const DOLLAR = /\$\s?-?\d[\d,]*(?:\.\d+)?/g;
  const RATE_AFTER = /^\s*\/\s*(?:hr|h|hour|mo|month|day|gb|tb)\b/i;
  const ACCOUNT_WORDS = /balance|credit|funds|wallet|remaining/i;
  // payment-card descriptors such as "MASTERCARD ...1234" in the Billing page's invoice list
  const CARD = /\b(?:visa|master\s?card|amex|american express|discover|jcb|union\s?pay|diners)\b[^\n]{0,24}\d{4}\b|(?:\.{2,}|\u2022{2,}|\*{2,}|x{4,})\s?\d{4}\b/i;
  const ACCOUNT_AREAS = 'header,nav,aside,[role=banner],[role=navigation],[class*="sidebar" i],[class*="topbar" i],[class*="navbar" i],[class*="appbar" i]';
  const DEFAULT_SELECTORS = ['input[type=password]', 'input[type=email]', '[class*="balance" i]', '[class*="email" i]',
    '[class*="apikey" i]', '[class*="api-key" i]', '[class*="api_key" i]'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
  const counts = { email: 0, key: 0, balance: 0, input: 0, card: 0 };
  const top = window.top === window;

  const isKey = (s) => {
    if (PREFIXED.test(s)) return true;
    for (const m of s.match(LONG) || []) if (/\d/.test(m) && /[A-Za-z]/.test(m)) return true;
    return false;
  };
  const hasAmount = (s) => {
    for (const m of s.matchAll(DOLLAR)) if (!RATE_AFTER.test(s.slice(m.index + m[0].length))) return true;
    return /\d[\d,]*(?:\.\d+)?\s?(?:USD|credits?)\b/i.test(s);
  };
  const accountContext = (el) => {
    if (el.closest(ACCOUNT_AREAS)) return true;
    let e = el;
    for (let i = 0; i < 4 && e && e !== document.body; i += 1, e = e.parentElement) {
      const t = e.textContent || '';
      if (t.length > 160) break;
      if (ACCOUNT_WORDS.test(t)) return true;
    }
    return false;
  };
  const kindOf = (s, el) => {
    if (EMAIL.test(s)) return 'email';
    if (isKey(s)) return 'key';
    if (CARD.test(s)) return 'card';
    if (hasAmount(s) && accountContext(el)) return 'balance';
    return null;
  };
  const inputKind = (el) => {
    const v = el.value || '';
    return el.type === 'password' || EMAIL.test(v) || isKey(v) ? 'input' : null;
  };
  const mark = (el, kind) => {
    if (!el.hasAttribute('data-hw-blur')) { el.setAttribute('data-hw-blur', kind); counts[kind] += 1; }
  };
  const ownNode = (el) => !el || SKIP.has(el.tagName) || el.closest('#__hw_overlay');
  const checkText = (node) => {
    const s = node.nodeValue;
    const el = node.parentElement;
    if (!s || s.length < 3 || ownNode(el)) return;
    const kind = kindOf(s, el);
    if (kind) mark(el, kind);
  };
  const checkInput = (el) => { const k = inputKind(el); if (k) mark(el, k); };
  const scanTree = (root) => {
    if (!root) return;
    if (root.nodeType === 3) { checkText(root); return; }
    if (![1, 9, 11].includes(root.nodeType)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) checkText(n);
    if (root.matches && root.matches('input,textarea')) checkInput(root);
    if (root.querySelectorAll) root.querySelectorAll('input,textarea').forEach(checkInput);
  };

  const sel = DEFAULT_SELECTORS.concat(o.selectors || []).join(',');
  const style = document.createElement('style');
  style.textContent = `[data-hw-blur]{filter:blur(7px)!important}
input[data-hw-blur],textarea[data-hw-blur]{filter:blur(6px)!important;color:transparent!important;text-shadow:0 0 9px #999!important}
${sel}{filter:blur(7px)!important}
html[data-hw-curtain] body{visibility:hidden!important}
.__hw_rect{position:fixed;z-index:2147483646;pointer-events:none;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);background:rgba(120,120,120,.35)}
#__hw_overlay{position:fixed;top:8px;right:8px;z-index:2147483647;pointer-events:none;background:rgba(0,0,0,.82);color:#fff;font:600 15px/1.35 Consolas,"DejaVu Sans Mono",monospace;padding:6px 10px;border-radius:6px;border:1px solid #ffd33d;text-align:right;white-space:pre}`;

  let overlay = null;
  let curtainDone = !o.curtain;
  const attach = () => {
    const html = document.documentElement;
    if (!html) return;
    if (!style.isConnected) html.appendChild(style);
    if (!curtainDone && !html.hasAttribute('data-hw-curtain')) html.setAttribute('data-hw-curtain', '');
    if (top && o.overlay && (!overlay || !overlay.isConnected)) {
      overlay = overlay || document.createElement('div');
      overlay.id = '__hw_overlay';
      html.appendChild(overlay);
    }
    if (top && (o.rects || []).length && !document.querySelector('.__hw_rect')) {
      for (const [x, y, w, h] of o.rects) {
        const d = document.createElement('div');
        d.className = '__hw_rect';
        d.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
        html.appendChild(d);
      }
    }
  };
  const lift = () => {
    if (curtainDone) return;
    scanTree(document);
    curtainDone = true;
    setTimeout(() => document.documentElement && document.documentElement.removeAttribute('data-hw-curtain'), 300);
  };

  const mo = new MutationObserver((muts) => {
    attach();
    for (const m of muts) {
      if (m.type === 'characterData') checkText(m.target);
      else if (m.type === 'attributes') { if (m.target.matches && m.target.matches('input,textarea')) checkInput(m.target); }
      else m.addedNodes.forEach(scanTree);
    }
  });
  mo.observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['value', 'type'] });
  document.addEventListener('input', (e) => { if (e.target && e.target.matches && e.target.matches('input,textarea')) checkInput(e.target); }, true);
  for (const proto of [HTMLInputElement.prototype, HTMLTextAreaElement.prototype]) {
    const d = Object.getOwnPropertyDescriptor(proto, 'value');
    if (!d || !d.set) continue;
    Object.defineProperty(proto, 'value', { ...d, set(v) { d.set.call(this, v); try { checkInput(this); } catch { /* keep page working */ } } });
  }
  attach();
  if (o.curtain) {
    window.addEventListener('load', () => setTimeout(lift, 400));
    setTimeout(lift, 8000);
  }
  setInterval(() => { attach(); scanTree(document); }, 1000);
  if (top && o.overlay) {
    setInterval(() => {
      if (overlay) overlay.textContent = `${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC\nnonce ${o.nonce || '-'}  ·  ${o.tag || ''}`;
    }, 200);
  }

  const blurred = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const f = getComputedStyle(e).filter;
      if (f && f.includes('blur')) return true;
    }
    const r = el.getBoundingClientRect();
    for (const [x, y, w, h] of o.rects || []) if (r.left >= x && r.top >= y && r.right <= x + w && r.bottom <= y + h) return true;
    return false;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  window.__hwGuard = {
    // Applies the blur again, then lists anything sensitive that is still visible and not blurred.
    // Only kinds and lengths are returned, never the text itself.
    report() {
      attach();
      scanTree(document);
      const leaks = [];
      const w = document.createTreeWalker(document, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const el = n.parentElement;
        if (!n.nodeValue || n.nodeValue.length < 3 || ownNode(el)) continue;
        const kind = kindOf(n.nodeValue, el);
        if (kind && visible(el) && !blurred(el)) leaks.push({ kind, len: n.nodeValue.trim().length });
      }
      document.querySelectorAll('input,textarea').forEach((el) => {
        if (inputKind(el) && visible(el) && !blurred(el)) leaks.push({ kind: 'input', len: (el.value || '').length });
      });
      return { blurred: { ...counts }, leaks, curtain: !curtainDone };
    },
  };
}

export function guardOptions(cfg, extra = {}) {
  return { nonce: cfg.nonce, tag: cfg.tag, selectors: cfg.blurSelectors, rects: cfg.blurRects, overlay: false, curtain: false, ...extra };
}

// Runs the check in every frame of the page; a main frame without the guard counts as a leak.
export async function guardReport(page) {
  const total = { blurred: { email: 0, key: 0, balance: 0, input: 0, card: 0 }, leaks: [] };
  for (const frame of page.frames()) {
    let r;
    try {
      r = await frame.evaluate(() => (window.__hwGuard ? window.__hwGuard.report() : null));
    } catch {
      continue;
    }
    if (!r) {
      if (frame === page.mainFrame()) total.leaks.push({ kind: 'guard-missing', len: 0 });
      continue;
    }
    for (const k of Object.keys(total.blurred)) total.blurred[k] += r.blurred[k] || 0;
    total.leaks.push(...r.leaks);
  }
  return total;
}

export const leakSummary = (leaks) => leaks.map((l) => `${l.kind}(${l.len} chars)`).join(', ');
