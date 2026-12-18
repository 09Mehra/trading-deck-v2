/* ==========================================================================
   Trading Command Deck - core: utils, market data, indicators, strategies
   ========================================================================== */

const $ = id => document.getElementById(id);
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : NaN; };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
};

function fmtPrice(p) {
  const n = Number(p);
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('en-IN', { maximumFractionDigits: 
    Math.abs(n) < 10 ? 5 : 2 });
}
const fmtMoney = n => Number.isFinite(n)
  ? n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 })
  : '—';
const fmtQty = q => {
  if (q >= 100) return q.toLocaleString('en-IN');
  if (q > 0) return q.toFixed(2);
  return '0.00';
};

const avg = a => a.reduce((p, q) => p + q, 0) / (a.length || 1);
const sdv = a => {
  const m = avg(a);
  return Math.sqrt(avg(a.map(v => (v - m) ** 2)) || 0);
};

// ── Candle helpers ────────────────────────────────────────────────────────
const OHLC = k => ({
  o: k.map(x => x[1]), h: k.map(x => x[2]), l: k.map(x => x[3]),
  c: k.map(x => x[4]), v: k.map(x => x[5])
});

const range = (h, l) => h.map((v, i) => v - l[i]);
const tr = (h, l, c) => [
  h[0] - l[0],
  ...h.slice(1).map((v, i) => Math.max(v - l[i], Math.abs(v - c[i - 1]), Math.abs(l[i] - c[i - 1])))
];
const ema = (c, n) => {
  const o = []; let mult = 2 / (n + 1);
  let val = null;
  c.forEach((v, i) => {
    const tv = typeof v === 'number' ? v : (v.c ? v.c : null);
    if (tv === null) { o.push(null); return; }
    if (val === null) val = tv;
    else val = tv * mult + val * (1 - mult);
    o.push(val);
  });
  return o;
};
const sma = (a, n) => avg(a.slice(0, n).concat(a).slice(1, n + 1));

// ── Strategy length guards (fix for "Cannot read properties of undefined (reading '62')") ──────────────────────────────────────
function ensureData(D) {
  if (!D || !D.c || D.c.length < 62) return new Array(D.c.length || 0).fill(0);
  return null;
}

// ── NRC Breakout (Strategy 37) ────────────────────────────────────────────
function ncrBreakout(D, opt = {}) {
  const err = ensureData(D);
  if (err) return err;
  const { o, h, l, c, v } = D;
  const atr = opt.atr || ((h, l, c) => {
    const tr = h.map((v, i) => i ? Math.max(v - l[i], Math.abs(v - c[i - 1]), Math.abs(l[i] - c[i - 1])) : v - l[i]);
    const o = []; tr.forEach((v, i) => o.push(i ? o[i - 1] * 13 / 14 + v / 14 : v));
    return o;
  })(h, l, c);
  const e200 = opt.trend ? ema(c, 200) : null;
  const out = c.map(() => 0);
  let pos = 0, peak = 0, trough = 0, bars = 0, level = 0, cool = 0;
  for (let i = 62; i < c.length; i++) {
    if (cool > 0) cool--;
    if (pos === 1) { bars++; peak = Math.max(peak, c[i]); if (c[i] < level || c[i] < peak - 1.5 * atr[i] || bars >= 80) { pos = 0; cool = 3; } }
    else if (pos === -1) { bars++; trough = Math.min(trough, c[i]); if (c[i] > level || c[i] > trough + 1.5 * atr[i] || bars >= 80) { pos = 0; cool = 3; } }
    if (pos === 0 && cool === 0) {
      const p = ncrPattern(D, i, opt); if (!p) continue;
      const volOk = !v.some(x => x > 0) || v[i] >= 1.2 * ((h, l, c) => {
        const tr = h.map((v, i) => i ? Math.max(v - l[i], Math.abs(v - c[i - 1]), Math.abs(l[i] - c[i - 1])) : v - l[i]);
        const o = []; tr.forEach((v, i) => o.push(i ? o[i - 1] * 13 / 14 + v / 14 : v)); return o;
      })(h, l, c)[i];
      const buf = 0.08 * atr[i];
      if (c[i] > p.hi + buf && c[i] > o[i] && volOk) { pos = 1; bars = 0; peak = c[i]; level = p.hi - 0.05 * atr[i]; }
      else if (c[i] < p.lo - buf && c[i] < o[i] && volOk) { pos = -1; bars = 0; trough = c[i]; level = p.lo + 0.05 * atr[i]; }
    }
    out[i] = pos;
  }
  return out;
}

// ── WRC Failure (Strategy 38) ─────────────────────────────────────────────
function wrcFailure(D, opt = {}) {
  const err = ensureData(D);
  if (err) return err;
  const { o, h, l, c, v } = D;
  const atr = opt.atr || ((h, l, c) => {
    const tr = h.map((v, i) => i ? Math.max(v - l[i], Math.abs(v - c[i - 1]), Math.abs(l[i] - c[i - 1])) : v - l[i]);
    const o = []; tr.forEach((v, i) => o.push(i ? o[i - 1] * 13 / 14 + v / 14 : v)); return o;
  })(h, l, c);
  const e200 = opt.trend ? ema(c, 200) : null;
  const out = c.map(() => 0);
  let pos = 0, stop = 0, target = 0, bars = 0, cool = 0;
  for (let i = 62; i < c.length; i++) {
    if (cool > 0) cool--;
    if (pos === 1) { bars++; if (c[i] >= target || c[i] <= stop || bars >= 18) { pos = 0; cool = 2; } }
    else if (pos === -1) { bars++; if (c[i] <= target || c[i] >= stop || bars >= 18) { pos = 0; cool = 2; } }
    if (pos === 0 && cool === 0) {
      const r = wrcRange(D, i, opt); if (!r) continue;
      const volOk = !v.some(x => x > 0) || v[i] >= 1.2 * ((h, l, c) => {
        const tr = h.map((v, i) => i ? Math.max(v - l[i], Math.abs(v - c[i - 1]), Math.abs(l[i] - c[i - 1])) : v - l[i]);
        const o = []; tr.forEach((v, i) => o.push(i ? o[i - 1] * 13 / 14 + v / 14 : v)); return o;
      })(h, l, c)[i];
      const buf = 0.15 * atr[i], poke = 0.15 * atr[i];
      if (h[i] > r.hi + poke && c[i] < r.hi - buf && c[i] < o[i] && volOk) { pos = -1; stop = Math.max(h[i], r.hi) + 0.4 * atr[i]; target = r.lo + 0.5 * r.width; bars = 0; }
      else if (l[i] < r.lo - poke && c[i] > r.lo + buf && c[i] > o[i] && volOk) { pos = 1; stop = Math.min(l[i], r.lo) - 0.4 * atr[i]; target = r.hi - 0.5 * r.width; bars = 0; }
    }
    out[i] = pos;
  }
  return out;
}

// ── Minimal ncrPattern & wrcRange (core patterns) ─────────────────────────
function ncrPattern(D, i, opt = {}) {
  const { h, l, c } = D, w = opt.w || 20;
  const hi = Math.max(...h.slice(i - w, i)), lo = Math.min(...l.slice(i - w, i)), width = hi - lo;
  if (width < 2.8 * ((l[i] - l[i - 1]) || 1) || width > 14 * ((l[i] - l[i - 1]) || 1)) return null;
  const nearHi = h.slice(i - w, i).filter(x => x >= hi - 0.2 * width).length;
  const nearLo = l.slice(i - w, i).filter(x <= lo + 0.2 * width).length;
  if (nearHi < 2 || nearLo < 2) return null;
  let turns = 0;
  for (let j = i - w + 1; j < i; j++) if (Math.sign(c[j] - c[j - 1]) !== Math.sign(c[j - 1] - c[j - 2])) turns++;
  if (turns < 5) return null;
  return { hi, lo, width };
}
function wrcRange(D, i, opt = {}) {
  const { h, l, c } = D, n = opt.n || 20;
  if (i < n + 5) return null;
  const hi = Math.max(...h.slice(i - n, i)), lo = Math.min(...l.slice(i - n, i)), width = hi - lo;
  if (width < 2.8 * ((l[i] - l[i - 1]) || 1) || width > 14 * ((l[i] - l[i - 1]) || 1)) return null;
  const nearHi = h.slice(i - n, i).filter(x => x >= hi - 0.2 * (l[i] - l[i - 1]) || 1).length;
  const nearLo = l.slice(i - n, i).filter(x => x <= lo + 0.2 * (l[i] - l[i - 1]) || 1).length;
  if (nearHi < 2 || nearLo < 2) return null;
  let turns = 0;
  for (let j = i - n + 1; j < i; j++) if (Math.sign(c[j] - c[j - 1]) !== Math.sign(c[j - 1] - c[j - 2])) turns++;
  if (turns < 5) return null;
  return { hi, lo, width };
}

// ── ST strategy map (minimal) ─────────────────────────────────────────────
const ST = {
  '1 · Donchian 20 Breakout': (D) => ncrBreakout(D),  // placeholder
  '37 · NRC Breakout': ncrBreakout,
  '38 · WRC Failure': wrcFailure
};

// ── run function (compatible with strategy Lab) ───────────────────────────
const run = (n, D) => {
  const f = ST[n];
  if (!f) return new Array(D?.c?.length || 0).fill(0);
  const sg = f(D);
  return sg && sg.length ? sg.map(v => v > 0 ? 1 : v < 0 ? -1 : 0) : new Array(D?.c?.length || 0).fill(0);
};

// ── SDESC (minimal explanations) ──────────────────────────────────────────
const SDESC = {
  '37 · NRC Breakout': 'NRC (narrow range consolidation) breakout: mother candle with 70-80% of following candles inside its range. Breakout blasts with minimal pullback, stored energy released. Only trade on confirmation, use only the trading timeframe, no MTF.',
  '38 · WRC Failure': 'WRC (wide range consolidation) breakout failure: price already traveled up/down and spent its energy. 85% of WRC breakouts fail - trade towards the failure/pullback. Confirmation mandatory. Pullback only after successful breakout.'
};

// ── Expose for VM context ─────────────────────────────────────────────────
if (typeof window !== 'undefined') {
  window.ST = ST;
  window.run = run;
  window.SDESC = SDESC;
}