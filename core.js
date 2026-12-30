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
  if (!Number.isFinite(n)) return '\u2014';
  return n.toLocaleString('en-IN', { maximumFractionDigits: Math.abs(n) < 10 ? 5 : 2 });
}
const fmtMoney = n => Number.isFinite(n)
  ? n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 })
  : '\u2014';
const fmtQty = q => {
  if (!Number.isFinite(q)) return '\u2014';
  if (q >= 100) return q.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  if (q >= 1) return q.toLocaleString('en-IN', { maximumFractionDigits: 4 });
  return q.toLocaleString('en-IN', { maximumFractionDigits: 8 });
};
const fmtUsd = n => {
  if (!Number.isFinite(n) || n <= 0) return '\u2014';
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + n.toFixed(0);
};
const signedMoney = n => (n == null || !Number.isFinite(n)) ? '\u2014'
  : (n >= 0 ? '+' : '\u2212') + fmtMoney(Math.abs(n));

function ago(ms) {
  const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (sec < 60) return 'abhi';
  const m = Math.round(sec / 60);
  if (m < 60) return m + 'm pehle';
  const h = Math.round(m / 60);
  if (h < 24) return h + 'h pehle';
  return Math.round(h / 24) + 'd pehle';
}

/* ---------- toasts ---------- */
function toast(msg, type, ms) {
  const box = $('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast ' + (type || 'info');
  el.textContent = msg;
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 320); }, ms || 4200);
}

/* ---------- symbols / static data ---------- */
const L = {
  Crypto: [
    ['BTCUSD', 'DELTAIN:BTCUSD.P', 'delta'], ['ETHUSD', 'DELTAIN:ETHUSD.P', 'delta'],
    ['SOLUSD', 'DELTAIN:SOLUSD.P', 'delta'], ['XRPUSD', 'DELTAIN:XRPUSD.P', 'delta'],
    ['BNBUSD', 'DELTAIN:BNBUSD.P', 'delta']
  ],
  India: [
    ['NIFTY 50', 'NSE:NIFTY', 'in'], ['BANK NIFTY', 'NSE:BANKNIFTY', 'in'], ['SENSEX', 'BSE:SENSEX', 'in'],
    ['RELIANCE', 'NSE:RELIANCE', 'in'], ['TCS', 'NSE:TCS', 'in'], ['HDFC BANK', 'NSE:HDFCBANK', 'in'],
    ['INFY', 'NSE:INFY', 'in'], ['ICICI BANK', 'NSE:ICICIBANK', 'in'], ['SBIN', 'NSE:SBIN', 'in'],
    ['ITC', 'NSE:ITC', 'in']
  ],
  Forex: [
    ['EUR/USD', 'FX:EURUSD', 'fx'], ['GBP/USD', 'FX:GBPUSD', 'fx'], ['USD/JPY', 'FX:USDJPY', 'fx'],
    ['AUD/USD', 'FX:AUDUSD', 'fx'], ['USD/INR', 'FX_IDC:USDINR', 'fx'], ['Gold', 'OANDA:XAUUSD', 'fx']
  ]
};
const SYM = {};
const ALL = [];
Object.keys(L).forEach(group => L[group].forEach(([name, tv, src]) => {
  SYM[name] = { tv, src, group, ccy: group === 'India' ? 'INR' : 'USD' };
  ALL.push(name);
}));

const SRC_LABEL = { delta: 'Delta Exchange', fx: 'Yahoo Finance', in: 'NSE/BSE \u00b7 Yahoo', angel: 'Angel One' };
const srcLabel = s => SRC_LABEL[s] || 'Yahoo Finance';
const ccyOf = s => (SYM[s] && SYM[s].ccy) || 'USD';
const ccySym = s => ccyOf(s) === 'INR' ? '\u20b9' : '$';
const fmtCurPrice = (s, p) => ccyOf(s) === 'INR' ? ccySym(s) + fmtPrice(p) : fmtPrice(p);
const usdInr = () => (PR['USD/INR'] && PR['USD/INR'].p > 0 ? PR['USD/INR'].p : 0);

// city, lat, lon, open UTC, close UTC, chart symbol (watchlist ke tv se match hota hai), index name, timezone
const CITIES = [
  ['Mumbai', 19, 73, 3.75, 10, 'BSE:SENSEX', 'BSE Sensex', 'Asia/Kolkata'],
  ['New York', 40.7, -74, 14.5, 21, 'SP:SPX', 'S&P 500 \u00b7 NYSE', 'America/New_York'],
  ['London', 51.5, 0, 13.5, 22, 'TVC:UKX', 'FTSE 100 \u00b7 LSE', 'Europe/London'],
  ['Tokyo', 35.7, 139.7, 5.5, 11.5, 'TVC:NI225', 'Nikkei 225 \u00b7 TSE', 'Asia/Tokyo'],
  ['Frankfurt', 50.1, 8.7, 12.5, 20.5, 'XETR:DAX', 'DAX \u00b7 Xetra', 'Europe/Berlin'],
  ['Hong Kong', 22.3, 114.2, 7, 13.5, 'TVC:HSI', 'Hang Seng \u00b7 HKEX', 'Asia/Hong_Kong'],
  ['Singapore', 1.3, 103.8, 6.5, 14.5, 'TVC:STI', 'STI \u00b7 SGX', 'Asia/Singapore'],
  ['Sydney', -33.9, 151.2, 4.5, 11, 'ASX:XJO', 'ASX 200', 'Australia/Sydney'],
  ['Dubai', 25.2, 55.3, 6.5, 14.5, 'DFM:DFMGI', 'DFM Index', 'Asia/Dubai']
];

const TF = ['5m', '15m', '30m', '1h', '4h', '1d'];
const TV_INT = { '5m': '5', '15m': '15', '30m': '30', '1h': '60', '4h': '240', '1d': 'D' };

const savedState = store.get('td2_state', {}) || {};
const state = {
  cur: Object.prototype.hasOwnProperty.call(SYM, savedState.cur) ? savedState.cur : 'BTCUSD',
  tf: TF.includes(savedState.tf) ? savedState.tf : '1h',
  tab: '',
  curSrc: '',
  candles: null,
  candlesTf: null,
  candlesSym: null,
  atr: 0
};
state.curSrc = SYM[state.cur].src;
state.tab = SYM[state.cur].group;

function saveState() {
  store.set('td2_state', { cur: state.cur, tf: state.tf });
}

/* ---------- candle API ---------- */
async function klFor(src, sym, tf, lim) {
  const url = `/api/candles?src=${src}&sym=${encodeURIComponent(sym)}&tf=${tf}&limit=${lim}`;
  const r = await fetch(url, { cache: 'no-store' });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Server ka jawab samajh nahi aaya'); }
  if (!r.ok || (j && j.error)) throw new Error((j && j.error) || ('HTTP ' + r.status));
  if (!Array.isArray(j)) throw new Error('Candles galat format me aayi');
  return j;
}
const kl = (tf, lim) => klFor(state.curSrc, state.cur, tf, lim);

/* ---------- indicators ---------- */
const ema = (a, n) => {
  const k = 2 / (n + 1), o = [];
  a.forEach((v, i) => o.push(i ? v * k + o[i - 1] * (1 - k) : v));
  return o;
};
const rma = (a, n) => {
  const o = [];
  a.forEach((v, i) => o.push(i ? o[i - 1] * (n - 1) / n + v / n : v));
  return o;
};
function rsi(c, n = 14) {
  const o = Array(c.length).fill(50);
  let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; }
    if (i >= n) o[i] = l ? 100 - 100 / (1 + g / l) : 100;
  }
  return o;
}
function calc(c) {
  const e12 = ema(c, 12), e26 = ema(c, 26), e20 = ema(c, 20), e50 = ema(c, 50);
  const m = e12.map((v, i) => v - e26[i]), sg = ema(m, 9), r = rsi(c);
  return c.map((_, i) => {
    const s = (e20[i] > e50[i] ? 1 : -1) + (m[i] > sg[i] ? 1 : -1) + (r[i] < 30 ? 1 : r[i] > 70 ? -1 : 0);
    return { s, e20: e20[i], e50: e50[i], m: m[i], sg: sg[i], r: r[i] };
  });
}

const avg = a => a.reduce((p, q) => p + q, 0) / (a.length || 1);
const roll = (a, n, f) => a.map((_, i) => i < n - 1 ? NaN : f(a.slice(i - n + 1, i + 1)));
const sma = (a, n) => roll(a, n, w => w.reduce((p, q) => p + q, 0) / n);
const sdv = (a, n) => roll(a, n, w => {
  const m = w.reduce((p, q) => p + q, 0) / n;
  return Math.sqrt(w.reduce((p, q) => p + (q - m) ** 2, 0) / n);
});
const mxx = (a, n) => roll(a, n, w => Math.max(...w));
const mnn = (a, n) => roll(a, n, w => Math.min(...w));
const atr = (h, l, c, n = 14) => ema(h.map((_, i) => i
  ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]))
  : h[i] - l[i]), n);
const X = (a, b) => a.map((v, i) => isNaN(v) || isNaN(b[i]) ? 0 : v > b[i] ? 1 : v < b[i] ? -1 : 0);
const ff = a => { let p = 0; return a.map(v => v ? (p = v) : p); };
const th = (a, hi, lo) => a.map(v => isNaN(v) ? 0 : v > hi ? 1 : v < lo ? -1 : 0);
const mid = (h, l) => h.map((v, i) => (v + l[i]) / 2);
const lvl = (arr, n, m) => arr.map((_, i) => {
  if (i < n - 1) return NaN;
  let pv = 0, sv = 0;
  for (let j = i - n + 1; j <= i; j++) { pv += arr[j] * m[j]; sv += m[j]; }
  return sv ? pv / sv : NaN;
});

/* ---------- strategy data guard (short / malformed OHLC -> zeros) ---------- */
function ensureData(D) {
  const n = D && Array.isArray(D.c) ? D.c.length : 0;
  if (!D || !Array.isArray(D.c) || n < 62 ||
      !Array.isArray(D.o) || !Array.isArray(D.h) || !Array.isArray(D.l) || !Array.isArray(D.v)) {
    return new Array(n).fill(0);
  }
  return null;
}
const trueRange = (h, l, c) => h.map((v, i) =>
  i ? Math.max(v - l[i], Math.abs(v - c[i - 1]), Math.abs(l[i] - c[i - 1])) : v - l[i]);

/* ---------- NRC / WRC pattern detection ---------- */
function ncrPattern(D, i, opt = {}) {
  if (ensureData(D) || !D.h || !D.l || !D.o || !D.c || i < 26 || i >= D.c.length) return null;
  const { o, h, l, c } = D;
  const a = opt.atr || rma(trueRange(h, l, c), 14);
  const minK = opt.minK || 3, maxK = opt.maxK || 6;
  for (let k = maxK; k >= minK; k--) {
    const m = i - k - 1; if (m < 25) continue;
    const mr = h[m] - l[m], mb = Math.abs(c[m] - o[m]);
    if (!(mr > 0) || mr < 1.0 * a[i] || mb < 0.5 * mr) continue;
    let ok = true; const bodies = [], ranges = [], rngs = [];
    for (let j = m + 1; j < i; j++) {
      const b1 = Math.min(o[j], c[j]), b2 = Math.max(o[j], c[j]), bb = b2 - b1, rr = h[j] - l[j];
      const br = bb > 0 ? Math.max(0, Math.min(b2, h[m]) - Math.max(b1, l[m])) / bb : 0;
      const rr2 = rr > 0 ? Math.max(0, Math.min(h[j], h[m]) - Math.max(l[j], l[m])) / rr : 0;
      bodies.push(br); ranges.push(rr2); rngs.push(rr);
      if (h[j] > h[m] + 0.05 * mr || l[j] < l[m] - 0.05 * mr || br < 0.8 || rr2 < 0.65) { ok = false; break; }
    }
    if (!ok || bodies.length < 2) continue;
    const avgBody = bodies.reduce((p, q) => p + q, 0) / bodies.length;
    const avgRange = ranges.reduce((p, q) => p + q, 0) / ranges.length;
    if (avgBody < 0.85 || avgRange < 0.75) continue;
    if (avg(rngs) > 0.55 * mr || Math.abs(c[i - 1] - c[m]) > 0.35 * mr) continue;
    return { m, k, hi: h[m], lo: l[m], mr };
  }
  return null;
}
function ncrBreakout(D, opt = {}) {
  const guard = ensureData(D); if (guard) return guard;
  const { o, h, l, c, v } = D;
  const a = opt.atr || rma(trueRange(h, l, c), 14);
  const out = c.map(() => 0); let pos = 0, peak = 0, trough = 0, bars = 0, level = 0, cool = 0;
  const hasVol = Array.isArray(v) && v.some(x => x > 0);
  for (let i = 62; i < c.length; i++) {
    if (cool > 0) cool--;
    if (pos === 1) { bars++; peak = Math.max(peak, c[i]); if (c[i] < level || c[i] < peak - 1.5 * a[i] || bars >= 80) { pos = 0; cool = 3; } }
    else if (pos === -1) { bars++; trough = Math.min(trough, c[i]); if (c[i] > level || c[i] > trough + 1.5 * a[i] || bars >= 80) { pos = 0; cool = 3; } }
    if (pos === 0 && cool === 0) {
      const p = ncrPattern(D, i, { ...opt, atr: a }); if (!p) continue;
      const volOk = !hasVol || v[i] >= 1.2 * avg(v.slice(Math.max(0, i - 20), i));
      const buf = 0.08 * a[i];
      if (c[i] > p.hi + buf && c[i] > o[i] && volOk) { pos = 1; bars = 0; peak = c[i]; level = p.hi - 0.05 * a[i]; }
      else if (c[i] < p.lo - buf && c[i] < o[i] && volOk) { pos = -1; bars = 0; trough = c[i]; level = p.lo + 0.05 * a[i]; }
    }
    out[i] = pos;
  }
  return out;
}
function wrcRange(D, i, opt = {}) {
  if (ensureData(D) || !D.h || !D.l || !D.c) return null;
  const { h, l, c } = D, a = opt.atr || rma(trueRange(h, l, c), 14), n = opt.n || 20;
  if (i < n + 5 || i >= c.length) return null;
  const hi = Math.max(...h.slice(i - n, i)), lo = Math.min(...l.slice(i - n, i)), width = hi - lo;
  if (width < 2.8 * a[i] || width > 14 * a[i]) return null;
  const nearHi = h.slice(i - n, i).filter(x => x >= hi - 0.2 * a[i]).length;
  const nearLo = l.slice(i - n, i).filter(x => x <= lo + 0.2 * a[i]).length;
  if (nearHi < 2 || nearLo < 2) return null;
  let turns = 0;
  for (let j = i - n + 1; j < i; j++) if (Math.sign(c[j] - c[j - 1]) !== Math.sign(c[j - 1] - c[j - 2])) turns++;
  if (turns < 5) return null;
  return { hi, lo, width };
}
function wrcFailure(D, opt = {}) {
  const guard = ensureData(D); if (guard) return guard;
  const { o, h, l, c, v } = D;
  const a = opt.atr || rma(trueRange(h, l, c), 14);
  const out = c.map(() => 0); let pos = 0, stop = 0, target = 0, bars = 0, cool = 0;
  const hasVol = Array.isArray(v) && v.some(x => x > 0);
  for (let i = 62; i < c.length; i++) {
    if (cool > 0) cool--;
    if (pos === 1) { bars++; if (c[i] >= target || c[i] <= stop || bars >= 18) { pos = 0; cool = 2; } }
    else if (pos === -1) { bars++; if (c[i] <= target || c[i] >= stop || bars >= 18) { pos = 0; cool = 2; } }
    if (pos === 0 && cool === 0) {
      const r = wrcRange(D, i, { ...opt, atr: a }); if (!r) continue;
      const volOk = !hasVol || v[i] >= 1.2 * avg(v.slice(Math.max(0, i - 20), i));
      const buf = 0.15 * a[i], poke = 0.15 * a[i];
      if (h[i] > r.hi + poke && c[i] < r.hi - buf && c[i] < o[i] && volOk) { pos = -1; stop = Math.max(h[i], r.hi) + 0.4 * a[i]; target = r.lo + 0.5 * r.width; bars = 0; }
      else if (l[i] < r.lo - poke && c[i] > r.lo + buf && c[i] > o[i] && volOk) { pos = 1; stop = Math.min(l[i], r.lo) - 0.4 * a[i]; target = r.hi - 0.5 * r.width; bars = 0; }
    }
    out[i] = pos;
  }
  return out;
}

/* ---------- shared helpers for advanced strategies ---------- */
function supertrend(h, l, c, n = 10, mult = 3) {
  const a = atr(h, l, c, n);
  let fu = 0, fl = 0, dr = 1;
  const dir = c.map((_, i) => {
    const m = (h[i] + l[i]) / 2;
    let u = m + mult * a[i], d = m - mult * a[i];
    if (i) {
      if (!(u < fu || c[i - 1] > fu)) u = fu;
      if (!(d > fl || c[i - 1] < fl)) d = fl;
    }
    fu = u; fl = d;
    dr = dr == 1 ? (c[i] < fl ? -1 : 1) : (c[i] > fu ? 1 : -1);
    return i < n ? 0 : dr;
  });
  return { dir, atr: a };
}
function adxDI(D, n = 14) {
  const { h, l, c } = D;
  const tr = h.map((v, i) => i ? Math.max(v - l[i], Math.abs(v - c[i - 1]), Math.abs(l[i] - c[i - 1])) : v - l[i]);
  const pdm = h.map((v, i) => i ? Math.max(v - h[i - 1], 0) : 0);
  const ndm = l.map((v, i) => i ? Math.max(l[i - 1] - l[i], 0) : 0);
  const pos = pdm.map((v, i) => v > ndm[i] ? v : 0), neg = ndm.map((v, i) => v > pdm[i] ? v : 0);
  const at = rma(tr, n), sv = at.map(x => x || 1);
  const P = rma(pos, n).map((v, i) => 100 * v / sv[i]), M = rma(neg, n).map((v, i) => 100 * v / sv[i]);
  const dx = P.map((v, i) => 100 * Math.abs(v - M[i]) / ((v + M[i]) || 1));
  return { adx: rma(dx, n), plus: P, minus: M };
}
const roc = (c, n) => c.map((v, i) => i < n ? NaN : (v / c[i - n] - 1) * 100);
const bb = (c, n = 20, k = 2) => {
  const m = sma(c, n), s = sdv(c, n);
  return { m, s, u: m.map((v, i) => v + k * s[i]), l: m.map((v, i) => v - k * s[i]) };
};

/* ---------- 27-36: advanced strategies (real entry + exit, flat when no setup) ---------- */
/* 27. Connors RSI(2) mean reversion with EMA 200 trend filter */
function stratRsi2(D) {
  const c = D.c, r2 = rsi(c, 2), e200 = ema(c, 200), out = c.map(() => 0);
  let pos = 0, bars = 0;
  for (let i = 1; i < c.length; i++) {
    if (i >= 200) {
      if (pos === 1) { bars++; if (r2[i] > 65 || c[i] < e200[i] || bars >= 10) { pos = 0; bars = 0; } }
      else if (pos === -1) { bars++; if (r2[i] < 35 || c[i] > e200[i] || bars >= 10) { pos = 0; bars = 0; } }
      if (pos === 0) {
        if (r2[i] < 10 && c[i] > e200[i]) { pos = 1; bars = 0; }
        else if (r2[i] > 90 && c[i] < e200[i]) { pos = -1; bars = 0; }
      }
    }
    out[i] = pos;
  }
  return out;
}
stratRsi2.raw = true;

/* 28. Bollinger mean reversion: fade 2-SD band, exit at mid-band / 2 ATR stop / 15 bars */
function stratBbRev(D) {
  const { c, h, l } = D, b = bb(c, 20, 2), a = atr(h, l, c, 14), r = rsi(c, 14), out = c.map(() => 0);
  let pos = 0, entry = 0, bars = 0;
  for (let i = 1; i < c.length; i++) {
    if (!isNaN(b.m[i])) {
      if (pos === 1) { bars++; if (c[i] >= b.m[i] || c[i] <= entry - 2 * a[i] || bars >= 15) { pos = 0; bars = 0; } }
      else if (pos === -1) { bars++; if (c[i] <= b.m[i] || c[i] >= entry + 2 * a[i] || bars >= 15) { pos = 0; bars = 0; } }
      if (pos === 0) {
        if (c[i] < b.l[i] && r[i] < 38) { pos = 1; entry = c[i]; bars = 0; }
        else if (c[i] > b.u[i] && r[i] > 62) { pos = -1; entry = c[i]; bars = 0; }
      }
    }
    out[i] = pos;
  }
  return out;
}
stratBbRev.raw = true;

/* 29. Donchian 20 breakout + EMA 200 filter + 2.5xATR trailing stop */
function stratDonchianTrail(D) {
  const { c, h, l } = D, H = mxx(h, 20), L = mnn(l, 20), a = atr(h, l, c, 14), e200 = ema(c, 200), out = c.map(() => 0);
  let pos = 0, peak = 0, trough = 0;
  for (let i = 21; i < c.length; i++) {
    if (pos === 1) {
      peak = Math.max(peak, c[i]);
      if (c[i] < peak - 2.5 * a[i] || c[i] < e200[i]) pos = 0;
    } else if (pos === -1) {
      trough = Math.min(trough, c[i]);
      if (c[i] > trough + 2.5 * a[i] || c[i] > e200[i]) pos = 0;
    }
    if (pos === 0) {
      if (c[i] > H[i - 1] && c[i] > e200[i]) { pos = 1; peak = c[i]; }
      else if (c[i] < L[i - 1] && c[i] < e200[i]) { pos = -1; trough = c[i]; }
    }
    out[i] = pos;
  }
  return out;
}
stratDonchianTrail.raw = true;

/* 30. Supertrend flip + ADX(14) > 22 strength filter */
function stratStAdx(D) {
  const { c } = D, st = supertrend(D.h, D.l, c, 10, 3).dir, ad = adxDI(D, 14).adx, out = c.map(() => 0);
  let pos = 0;
  for (let i = 1; i < c.length; i++) {
    if (st[i] !== 0 && st[i] !== st[i - 1]) {
      if (pos !== 0) pos = 0;            // exit on flip
      if (ad[i] > 22) pos = st[i];        // enter only if trend is strong
    }
    out[i] = pos;
  }
  return out;
}
stratStAdx.raw = true;

/* 31. EMA 20/50 cross with EMA 200 trend filter: only longs above EMA 200, only shorts below */
function stratEmaCross200(D) {
  const { c } = D, e20 = ema(c, 20), e50 = ema(c, 50), e200 = ema(c, 200), out = c.map(() => 0);
  for (let i = 200; i < c.length; i++) {
    if (e20[i] > e50[i] && c[i] > e200[i]) out[i] = 1;
    else if (e20[i] < e50[i] && c[i] < e200[i]) out[i] = -1;
  }
  return out;
}
stratEmaCross200.raw = true;

/* 32. Bollinger squeeze breakout: low volatility contraction then band breakout, exit at mid-band or 2xATR trail */
function stratSqueeze(D) {
  const { c, o, h, l } = D, b = bb(c, 20, 2), a = atr(h, l, c, 14), out = c.map(() => 0);
  const bw = b.m.map((v, i) => (isNaN(v) || !v || isNaN(b.s[i])) ? NaN : (4 * b.s[i]) / v);
  const bwAvg = sma(bw.map(v => isNaN(v) ? 0 : v), 50);
  let pos = 0, peak = 0, trough = 0;
  for (let i = 60; i < c.length; i++) {
    const squeeze = bw[i] < bwAvg[i] * 0.8;
    if (pos === 1) {
      peak = Math.max(peak, c[i]);
      if (c[i] < b.m[i] || c[i] < peak - 2 * a[i]) pos = 0;
    } else if (pos === -1) {
      trough = Math.min(trough, c[i]);
      if (c[i] > b.m[i] || c[i] > trough + 2 * a[i]) pos = 0;
    }
    if (pos === 0) {
      let recent = false;
      for (let j = Math.max(0, i - 4); j < i; j++) if (bw[j] < bwAvg[j] * 0.8) { recent = true; break; }
      if (recent && c[i] > b.u[i] && c[i] > o[i]) { pos = 1; peak = c[i]; }
      else if (recent && c[i] < b.l[i] && c[i] < o[i]) { pos = -1; trough = c[i]; }
    }
    out[i] = pos;
  }
  return out;
}
stratSqueeze.raw = true;

/* 33. VWAP(20) trend: ADX > 20 + two closes above/below VWAP with EMA 20/50 alignment, exit on VWAP cross or EMA cross */
function stratVwapTrend(D) {
  const { c, o, h, l } = D;
  const tp = c.map((v, i) => (h[i] + l[i] + v) / 3);
  const vol = D.v.some(x => x > 0) ? D.v : c.map(() => 1);
  const vw = lvl(tp, 20, vol), e20 = ema(c, 20), e50 = ema(c, 50), ad = adxDI(D, 14).adx, out = c.map(() => 0);
  let pos = 0;
  for (let i = 21; i < c.length; i++) {
    if (isNaN(vw[i])) continue;
    if (pos === 1) { if (c[i] < vw[i] || e20[i] < e50[i]) pos = 0; }
    else if (pos === -1) { if (c[i] > vw[i] || e20[i] > e50[i]) pos = 0; }
    if (pos === 0 && ad[i] > 20) {
      if (c[i] > vw[i] && c[i - 1] > vw[i - 1] && e20[i] > e50[i] && c[i] > o[i]) pos = 1;
      else if (c[i] < vw[i] && c[i - 1] < vw[i - 1] && e20[i] < e50[i] && c[i] < o[i]) pos = -1;
    }
    out[i] = pos;
  }
  return out;
}
stratVwapTrend.raw = true;

/* 34. Dual momentum: ROC 20 + ROC 60 both positive and above EMA 200 (mirror for shorts) */
function stratDualMom(D) {
  const c = D.c, r20 = roc(c, 20), r60 = roc(c, 60), e200 = ema(c, 200), out = c.map(() => 0);
  for (let i = 200; i < c.length; i++) {
    if (r20[i] > 0 && r60[i] > 0 && c[i] > e200[i]) out[i] = 1;
    else if (r20[i] < 0 && r60[i] < 0 && c[i] < e200[i]) out[i] = -1;
  }
  return out;
}
stratDualMom.raw = true;

/* 35. MACD histogram momentum: rising positive histogram above EMA 200, exit when histogram flips */
function stratMacdHist(D) {
  const c = D.c, e12 = ema(c, 12), e26 = ema(c, 26);
  const macd = e12.map((v, i) => v - e26[i]), sig = ema(macd, 9);
  const hist = macd.map((v, i) => v - sig[i]), e200 = ema(c, 200), out = c.map(() => 0);
  let pos = 0;
  for (let i = 201; i < c.length; i++) {
    if (pos === 1) { if (hist[i] < 0 || c[i] < e200[i] * 0.98) pos = 0; }
    else if (pos === -1) { if (hist[i] > 0 || c[i] > e200[i] * 1.02) pos = 0; }
    if (pos === 0) {
      if (hist[i] > 0 && hist[i] > hist[i - 1] && c[i] > e200[i]) pos = 1;
      else if (hist[i] < 0 && hist[i] < hist[i - 1] && c[i] < e200[i]) pos = -1;
    }
    out[i] = pos;
  }
  return out;
}
stratMacdHist.raw = true;

/* 36. Turtle System 2: 55-bar breakout entry, 20-bar opposite channel exit */
function stratTurtle55(D) {
  const { c, h, l } = D, H55 = mxx(h, 55), L55 = mnn(l, 55), H20 = mxx(h, 20), L20 = mnn(l, 20), out = c.map(() => 0);
  let pos = 0;
  for (let i = 56; i < c.length; i++) {
    if (pos === 1) { if (c[i] < L20[i - 1]) pos = 0; }
    else if (pos === -1) { if (c[i] > H20[i - 1]) pos = 0; }
    if (pos === 0) {
      if (c[i] > H55[i - 1]) pos = 1;
      else if (c[i] < L55[i - 1]) pos = -1;
    }
    out[i] = pos;
  }
  return out;
}
stratTurtle55.raw = true;

/* ==========================================================================
   8th video (approx): R-Delta Buy/Sell (RDB/RDS) + Mean Reversal Buy/Sell
   NOTE: Dashboard me real per-candle order-flow delta / footprint data nahi
   hai (sirf OHLCV candles). Isliye:
     - Delta proxy: absorption wick. Green candle + lower wick heavy = negative
       delta absorbed (RDB1/RDS2 shape); red candle + upper wick heavy = positive
       delta absorbed (RDB2/RDS1 shape). Real delta isse alag ho sakta hai.
     - Market profile value area: previous day ke 30m candles se TPO-style
       approx (24 price bins, 70% weight, POC se expansion).
   ========================================================================== */
function rDeltaProxy(D, i) {
  const o = D.o[i], h = D.h[i], l = D.l[i], c = D.c[i];
  const rng = h - l;
  if (!(rng > 0)) return { neg: false, pos: false };
  const body = Math.abs(c - o), upW = h - Math.max(o, c), loW = Math.min(o, c) - l;
  return {
    // RDB1 / RDS2 shape: green candle + negative delta (approx) -> lower wick me selling absorb
    neg: c > o && loW >= 0.25 * rng && body >= 0.12 * rng,
    // RDB2 / RDS1 shape: red candle + positive delta (approx) -> upper wick me buying absorb
    pos: c < o && upW >= 0.25 * rng && body >= 0.12 * rng
  };
}

/* Reversal context approx: dir=1 support (RDB), dir=-1 resistance (RDS).
   Last 22 candles ka swing low/high zone; pichhle 6 candles me price ne zone
   ko touch kiya ho aur close basis par zone break na hua ho. */
function rdContext(D, i, dir, a) {
  const { h, l, c } = D;
  const from = Math.max(0, i - 25), to = i - 3;
  if (to - from < 10) return false;
  const zone = dir > 0 ? Math.min(...l.slice(from, to)) : Math.max(...h.slice(from, to));
  const w0 = Math.max(0, i - 5);
  let touched = false;
  for (let j = w0; j <= i; j++) {
    if (dir > 0) {
      if (l[j] <= zone + 0.5 * a) touched = true;
      if (c[j] < zone - 0.25 * a) return false;
    } else {
      if (h[j] >= zone - 0.5 * a) touched = true;
      if (c[j] > zone + 0.25 * a) return false;
    }
  }
  return touched;
}

/* "Immediate opposing level nahi" approx: setup ke 1.2 ATR ke andar koi
   opposing swing pivot (2-bar each side) na ho. */
function rdNoImmediateOpp(D, i, dir, a) {
  const { h, l } = D;
  const lo = Math.max(2, i - 32);
  for (let j = i - 3; j >= lo; j--) {
    if (dir > 0) {
      if (h[j] > h[i] && h[j] - h[i] < 1.2 * a &&
        h[j] >= h[j - 1] && h[j] >= h[j - 2] && h[j] >= h[j + 1] && h[j] >= h[j + 2]) return false;
    } else {
      if (l[j] < l[i] && l[i] - l[j] < 1.2 * a &&
        l[j] <= l[j - 1] && l[j] <= l[j - 2] && l[j] <= l[j + 1] && l[j] <= l[j + 2]) return false;
    }
  }
  return true;
}

/* R-Delta state machine: dir=1 RDB (long), dir=-1 RDS (short).
   - Setup candle: absorption candle (proxy) + reversal context + not inside bar
   - Pending setup: opposing extreme pehle toota = invalid; trigger level cross = entry
   - Entry: setup high/low + 0.08*ATR buffer; SL: opposite extreme + buffer; Target 1:1
   - Trade exit ke baad naya setup bane to fresh re-entry allowed; max hold 20 candles */
function rDeltaBacktest(D, dir) {
  const guard = ensureData(D); if (guard) return guard;
  const { h, l, c } = D;
  const a = rma(trueRange(h, l, c), 14);
  const out = c.map(() => 0);
  let pos = 0, stop = 0, target = 0, bars = 0, pend = null;
  for (let i = 62; i < c.length; i++) {
    const ai = a[i] || 0;
    if (pos !== 0) {
      bars++;
      const hitSL = pos > 0 ? l[i] <= stop : h[i] >= stop;
      const hitTP = pos > 0 ? h[i] >= target : l[i] <= target;
      if (hitSL || hitTP || bars >= 20) { pos = 0; bars = 0; }
    }
    if (pos === 0 && pend) {
      const buf = 0.08 * ai;
      const trig = dir > 0 ? pend.hi + buf : pend.lo - buf;
      const inv = dir > 0 ? pend.lo - buf : pend.hi + buf;
      const invHit = dir > 0 ? l[i] <= inv : h[i] >= inv;
      const trigHit = dir > 0 ? h[i] >= trig : l[i] <= trig;
      if (invHit) pend = null;            // opposing extreme pehle (ya same bar both) -> invalid/skip
      else if (trigHit) {
        const entry = trig;
        if (dir > 0) { stop = pend.lo - buf; target = entry + (entry - stop); pos = 1; }
        else { stop = pend.hi + buf; target = entry - (stop - entry); pos = -1; }
        bars = 0; pend = null;
      } else if (++pend.age > 8) pend = null;
    }
    if (pos === 0 && i < c.length - 1) {
      const p = rDeltaProxy(D, i);
      const inside = h[i] <= h[i - 1] && l[i] >= l[i - 1];
      if ((p.neg || p.pos) && !inside && rdContext(D, i, dir, ai) && rdNoImmediateOpp(D, i, dir, ai)) {
        pend = { hi: h[i], lo: l[i], age: 0 };
      }
    }
    out[i] = pos;
  }
  return out;
}
function stratRdB(D) { return rDeltaBacktest(D, 1); }
function stratRdS(D) { return rDeltaBacktest(D, -1); }
stratRdB.raw = true; stratRdS.raw = true;

/* ---------- Market profile (30m TPO approx) + Mean Reversal ---------- */
const IST_OFF_MS = 19800000;   // UTC+5:30 (IST, no DST)
const istDayKey = ms => new Date(ms + IST_OFF_MS).toISOString().slice(0, 10);

/* Previous day ke 30m candles se value area approx:
   har candle ka time uske range ke price bins me barabar baanta jata hai (TPO),
   POC = sabse zyada weight wala bin, value area = POC se expansion jab tak
   70% weight cover na ho jaye. (Real market profile tick / order-flow nahi.) */
function marketProfileVA(D, idxs) {
  if (!idxs || idxs.length < 4) return null;
  let hi = -Infinity, lo = Infinity;
  for (const j of idxs) { hi = Math.max(hi, D.h[j]); lo = Math.min(lo, D.l[j]); }
  if (!(hi > lo)) return null;
  const BINS = 24, step = (hi - lo) / BINS, w = new Array(BINS).fill(0);
  for (const j of idxs) {
    const a0 = Math.max(0, Math.min(BINS - 1, Math.floor((D.l[j] - lo) / step)));
    const b0 = Math.max(0, Math.min(BINS - 1, Math.floor((D.h[j] - lo) / step)));
    const n = b0 - a0 + 1;
    for (let k = a0; k <= b0; k++) w[k] += 1 / n;
  }
  const total = w.reduce((p, q) => p + q, 0);
  let poc = 0;
  for (let k = 1; k < BINS; k++) if (w[k] > w[poc]) poc = k;
  let up = poc, dn = poc, acc = w[poc];
  const tgt = 0.7 * total;
  while (acc < tgt && (up < BINS - 1 || dn > 0)) {
    const au = up < BINS - 1 ? w[up + 1] : -1, ad = dn > 0 ? w[dn - 1] : -1;
    if (au >= ad) { up++; acc += w[up]; } else { dn--; acc += w[dn]; }
  }
  return { vah: lo + (up + 1) * step, val: lo + dn * step, poc: lo + (poc + 0.5) * step };
}

/* Video rule: market profile sirf 30m par, NSE/MCX (India) me; crypto/24x7 par nahi. */
function mrAllowed(D) {
  return !!(D && D.tf === '30m' && (D.src === 'in' || D.src === 'angel') &&
    Array.isArray(D.t) && D.t.length === D.c.length);
}

/* Mean Reversal state machine: dir=1 MR Buy (prev day low par IGB proxy),
   dir=-1 MR Sell (prev day high par IGS proxy).
   - Sirf 30m India symbols par; warna neutral (0).
   - Balance day = aaj ka open previous day value area ke andar.
   - Level par absorption candle (proxy) = pending; high/low break = entry.
   - SL setup candle ke opposite extreme + buffer; Target = aaj ka opening
     location (day open); din ke last candle par position close (intraday only). */
function meanRevBacktest(D, dir) {
  const guard = ensureData(D); if (guard) return guard;
  const out = D.c.map(() => 0);
  if (!mrAllowed(D)) return out;
  const { o, h, l, c, t } = D;
  const a = rma(trueRange(h, l, c), 14);
  // IST date ke hisaab se din-wise groups
  const groups = [];
  for (let i = 0; i < c.length; i++) {
    const key = istDayKey(t[i]);
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, idx: [] });
    groups[groups.length - 1].idx.push(i);
  }
  const liveLast = Date.now() - t[c.length - 1] < 45 * 60000;  // forming candle = day-end flat force na karein
  let pos = 0, stop = 0, target = 0, pend = null;
  for (let g = 1; g < groups.length; g++) {
    const prev = groups[g - 1].idx, cur = groups[g].idx;
    if (prev.length < 5 || cur.length < 2) continue;
    const va = marketProfileVA(D, prev);
    if (!va) continue;
    const prevHi = Math.max(...prev.map(j => h[j])), prevLo = Math.min(...prev.map(j => l[j]));
    const dayOpen = o[cur[0]];
    const balanced = dayOpen >= va.val && dayOpen <= va.vah;   // open inside previous value area
    pos = 0; pend = null;
    for (let q = 0; q < cur.length; q++) {
      const i = cur[q], ai = a[i] || 0, lastBar = q === cur.length - 1;
      const dayClose = lastBar && !(g === groups.length - 1 && i === c.length - 1 && liveLast);
      if (pos !== 0) {
        const hitSL = pos > 0 ? l[i] <= stop : h[i] >= stop;
        const hitTP = pos > 0 ? h[i] >= target : l[i] <= target;
        if (hitSL || hitTP || dayClose) pos = 0;
      }
      if (balanced && pos === 0 && pend && !lastBar) {
        const buf = 0.08 * ai;
        const trig = dir > 0 ? pend.hi + buf : pend.lo - buf;
        const inv = dir > 0 ? pend.lo - buf : pend.hi + buf;
        const invHit = dir > 0 ? l[i] <= inv : h[i] >= inv;
        const trigHit = dir > 0 ? h[i] >= trig : l[i] <= trig;
        if (invHit) pend = null;
        else if (trigHit) {
          const entry = trig, tgt = dayOpen;
          const room = dir > 0 ? tgt > entry + 0.1 * ai : tgt < entry - 0.1 * ai;
          if (room) {
            if (dir > 0) { stop = pend.lo - buf; target = tgt; pos = 1; }
            else { stop = pend.hi + buf; target = tgt; pos = -1; }
          }
          pend = null;
        } else if (++pend.age > 8) pend = null;
      }
      if (balanced && pos === 0 && !pend && !lastBar) {
        const p = rDeltaProxy(D, i);
        const w0 = Math.max(cur[0], i - 3);
        const lowOk = dir > 0 ? l[i] <= Math.min(...l.slice(w0, i + 1)) : h[i] >= Math.max(...h.slice(w0, i + 1));
        const atLevel = dir > 0
          ? l[i] <= prevLo + 0.6 * ai && c[i] >= prevLo - 0.4 * ai
          : h[i] >= prevHi - 0.6 * ai && c[i] <= prevHi + 0.4 * ai;
        if (atLevel && lowOk && (p.neg || p.pos)) pend = { hi: h[i], lo: l[i], age: 0 };
      }
      out[i] = pos;
    }
  }
  return out;
}
function stratMrBuy(D) { return meanRevBacktest(D, 1); }
function stratMrSell(D) { return meanRevBacktest(D, -1); }
stratMrBuy.raw = true; stratMrSell.raw = true;

/* ==========================================================================
   Order Flow (Class 4/7) approx: Ignition Buy/Sell (IGB/IGS) + OF Momentum
   ========================================================================== */
/* Ignition (Class 7 IGB/IGS): support/resistance par reversal candle.
   IGB1 = green + negative delta (approx: lower-wick absorption), IGB2 = red + positive
   delta (approx: upper-wick absorption) — dono me se koi ek shape support par.
   Setup candle fall ka lowest (IGB) / rise ka highest (IGS) ho, aur opposing
   extreme pehle toote to invalid. Entry break + 0.08×ATR buffer par, SL setup
   extreme + buffer, default target 1:1 (1R), max hold 20 candles. */
function ignitionBacktest(D, dir) {
  const guard = ensureData(D); if (guard) return guard;
  const { o, h, l, c } = D;
  const a = rma(trueRange(h, l, c), 14);
  const out = c.map(() => 0);
  let pos = 0, stop = 0, target = 0, bars = 0, pend = null;
  for (let i = 62; i < c.length; i++) {
    const ai = a[i] || 0;
    if (pos !== 0) {
      bars++;
      const hitSL = pos > 0 ? l[i] <= stop : h[i] >= stop;
      const hitTP = pos > 0 ? h[i] >= target : l[i] <= target;
      if (hitSL || hitTP || bars >= 20) { pos = 0; bars = 0; }
    }
    if (pos === 0 && pend) {
      const buf = 0.08 * ai;
      const trig = dir > 0 ? pend.hi + buf : pend.lo - buf;
      const inv = dir > 0 ? pend.lo - buf : pend.hi + buf;
      const invHit = dir > 0 ? l[i] <= inv : h[i] >= inv;
      const trigHit = dir > 0 ? h[i] >= trig : l[i] <= trig;
      if (invHit) pend = null;
      else if (trigHit) {
        const entry = trig;
        if (dir > 0) { stop = pend.lo - buf; target = entry + (entry - stop); pos = 1; }
        else { stop = pend.hi + buf; target = entry - (stop - entry); pos = -1; }
        bars = 0; pend = null;
      } else if (++pend.age > 8) pend = null;
    }
    if (pos === 0 && i < c.length - 1) {
      const p = rDeltaProxy(D, i);
      if (p.neg || p.pos) {
        const from = Math.max(0, i - 28), to = i - 3;
        if (to - from >= 10) {
          const zone = dir > 0 ? Math.min(...l.slice(from, to)) : Math.max(...h.slice(from, to));
          const w0 = Math.max(0, i - 7);
          const fresh = dir > 0 ? l[i] <= Math.min(...l.slice(w0, i + 1)) : h[i] >= Math.max(...h.slice(w0, i + 1));
          const atZone = dir > 0
            ? l[i] <= zone + 0.7 * ai && c[i] >= zone - 0.8 * ai
            : h[i] >= zone - 0.7 * ai && c[i] <= zone + 0.8 * ai;
          if (fresh && atZone) pend = { hi: h[i], lo: l[i], age: 0 };
        }
      }
    }
    out[i] = pos;
  }
  return out;
}
function stratIgB(D) { return ignitionBacktest(D, 1); }
function stratIgS(D) { return ignitionBacktest(D, -1); }
stratIgB.raw = true; stratIgS.raw = true;

/* OF Momentum candle (Class 4):
   Buying momentum = green candle, close top 25% of range, body >= 50% range,
   upper wick <= 15%, volume >= 1.5× 20-bar avg (volume data na ho to range >= 1.25×ATR),
   20-bar support ke paas (1.2×ATR) aur resistance se door (>= 0.4×ATR neeche).
   Entry: momentum candle high + 0.08×ATR buffer; SL: candle low - buffer; target 2R.
   Low pehle toota = setup invalid. Selling momentum mirror (resistance ke paas,
   support se door). Approx hai kyunki real order-flow imbalance feed nahi hai. */
function ofMomentumBacktest(D, dir) {
  const guard = ensureData(D); if (guard) return guard;
  const { o, h, l, c, v } = D;
  const a = rma(trueRange(h, l, c), 14);
  const hasVol = v.some(x => x > 0);
  const va = c.map((_, i) => {
    if (i < 19 || !hasVol) return NaN;
    let s = 0; for (let j = i - 19; j <= i; j++) s += v[j] || 0;
    return s / 20;
  });
  const out = c.map(() => 0);
  let pos = 0, stop = 0, target = 0, bars = 0, pend = null;
  for (let i = 62; i < c.length; i++) {
    const ai = a[i] || 0;
    if (pos !== 0) {
      bars++;
      const hitSL = pos > 0 ? l[i] <= stop : h[i] >= stop;
      const hitTP = pos > 0 ? h[i] >= target : l[i] <= target;
      if (hitSL || hitTP || bars >= 20) { pos = 0; bars = 0; }
    }
    if (pos === 0 && pend) {
      const buf = 0.08 * ai;
      const trig = dir > 0 ? pend.hi + buf : pend.lo - buf;
      const inv = dir > 0 ? pend.lo - buf : pend.hi + buf;
      const invHit = dir > 0 ? l[i] <= inv : h[i] >= inv;
      const trigHit = dir > 0 ? h[i] >= trig : l[i] <= trig;
      if (invHit) pend = null;
      else if (trigHit) {
        const entry = trig;
        if (dir > 0) { stop = pend.lo - buf; target = entry + 2 * (entry - stop); pos = 1; }
        else { stop = pend.hi + buf; target = entry - 2 * (stop - entry); pos = -1; }
        bars = 0; pend = null;
      } else if (++pend.age > 6) pend = null;
    }
    if (pos === 0 && i < c.length - 1) {
      const rng = h[i] - l[i], body = Math.abs(c[i] - o[i]);
      if (!(rng > 0) || rng < ai) { out[i] = pos; continue; }
      const upW = h[i] - Math.max(o[i], c[i]), loW = Math.min(o[i], c[i]) - l[i];
      const volOk = hasVol ? (Number.isFinite(va[i]) && v[i] >= 1.5 * va[i]) : rng >= 1.25 * ai;
      let flag;
      if (dir > 0) {
        const closePos = (c[i] - l[i]) / rng;
        flag = c[i] > o[i] && closePos >= 0.75 && body >= 0.5 * rng && upW <= 0.15 * rng && volOk;
      } else {
        const closePos = (h[i] - c[i]) / rng;
        flag = c[i] < o[i] && closePos >= 0.75 && body >= 0.5 * rng && loW <= 0.15 * rng && volOk;
      }
      if (flag) {
        const s0 = Math.max(0, i - 25), s1 = i - 1;
        const sup = Math.min(...l.slice(s0, s1)), res = Math.max(...h.slice(s0, s1));
        const spatialOk = dir > 0 ? (l[i] <= sup + 1.2 * ai && res - h[i] >= 0.4 * ai)
          : (h[i] >= res - 1.2 * ai && l[i] - sup >= 0.4 * ai);
        if (spatialOk) pend = { hi: h[i], lo: l[i], age: 0 };
      }
    }
    out[i] = pos;
  }
  return out;
}
function stratOfMomB(D) { return ofMomentumBacktest(D, 1); }
function stratOfMomS(D) { return ofMomentumBacktest(D, -1); }
stratOfMomB.raw = true; stratOfMomS.raw = true;

/* ==========================================================================
   11th video (Order Flow special / "Beyond Footprints") approx:
   47-48 High Wave Candle (HWB/HWS), 49-50 Consumption Breakout (CBB/CBS),
   51-52 Wide Candle Pullback entry (WPB/WPS).
   NOTE: dashboard me sirf OHLCV candles hain (real footprint/delta feed nahi),
   isliye ye sab candle-shape + level + ATR proxy (approx) hai.
   ========================================================================== */
/* High Wave Candle (Class 11): chhoti body + dono taraf lambi lagbhag barabar
   wicks (dono side exhaustion — na strong buyers na strong sellers). Valid tabhi
   jab price pehle iske against move kar chuka ho:
     HWB = pehle girawat (last 5 candles me >= 0.8×ATR fall + close EMA20 ke neeche)
     HWS = pehle chadhai (>= 0.8×ATR rise + close EMA20 ke upar)
   Candle: range >= 1.2×ATR, body <= 35% range, dono wicks >= 25% range,
   wick difference <= 30% range.
   Entry: candle high (HWB) / low (HWS) ke paar 0.06×ATR buffer par (close ka
   wait nahi); SL candle ke doosre extreme + buffer; target 1R; opposing
   extreme pehle toote to setup invalid; pending 10 candles, max hold 20. */
function highWaveBacktest(D, dir) {
  const guard = ensureData(D); if (guard) return guard;
  const { o, h, l, c } = D;
  const a = rma(trueRange(h, l, c), 14);
  const e20 = ema(c, 20);
  const out = c.map(() => 0);
  let pos = 0, stop = 0, target = 0, bars = 0, pend = null;
  for (let i = 62; i < c.length; i++) {
    const ai = a[i] || 0;
    if (pos !== 0) {
      bars++;
      const hitSL = pos > 0 ? l[i] <= stop : h[i] >= stop;
      const hitTP = pos > 0 ? h[i] >= target : l[i] <= target;
      if (hitSL || hitTP || bars >= 20) { pos = 0; bars = 0; }
    }
    if (pos === 0 && pend) {
      const buf = 0.06 * ai;
      const trig = dir > 0 ? pend.hi + buf : pend.lo - buf;
      const inv = dir > 0 ? pend.lo - buf : pend.hi + buf;
      const invHit = dir > 0 ? l[i] <= inv : h[i] >= inv;
      const trigHit = dir > 0 ? h[i] >= trig : l[i] <= trig;
      if (invHit) pend = null;
      else if (trigHit) {
        const entry = trig;
        if (dir > 0) { stop = pend.lo - buf; target = entry + (entry - stop); pos = 1; }
        else { stop = pend.hi + buf; target = entry - (stop - entry); pos = -1; }
        bars = 0; pend = null;
      } else if (++pend.age > 10) pend = null;
    }
    if (pos === 0 && !pend && i < c.length - 1) {
      const rng = h[i] - l[i];
      if (rng >= 1.2 * ai) {
        const body = Math.abs(c[i] - o[i]);
        const upW = h[i] - Math.max(o[i], c[i]), loW = Math.min(o[i], c[i]) - l[i];
        const wave = body <= 0.35 * rng && upW >= 0.25 * rng && loW >= 0.25 * rng && Math.abs(upW - loW) <= 0.30 * rng;
        if (wave) {
          const mv = dir > 0
            ? c[i - 1] <= c[i - 6] - 0.8 * ai && c[i - 1] < e20[i - 1]
            : c[i - 1] >= c[i - 6] + 0.8 * ai && c[i - 1] > e20[i - 1];
          if (mv) pend = { hi: h[i], lo: l[i], age: 0 };
        }
      }
    }
    out[i] = pos;
  }
  return out;
}
function stratHwB(D) { return highWaveBacktest(D, 1); }
function stratHwS(D) { return highWaveBacktest(D, -1); }
stratHwB.raw = true; stratHwS.raw = true;

/* Consumption Breakout (Class 11): genuine breakout se pehle price ko level par
   time bitana padta hai (NRC / chhota 1-2 candle pullback = opposing orders
   consume). Direct touch-and-break = fake hone ka chance zyada.
   - Level: last 10 candles ka swing high (CBB) / swing low (CBS), consolidation
     bars se pehle.
   - Consumption zone: pichhle 5 candles level ke paas simte ho — avg range
     <= 0.8×ATR, koi range > 1.8×ATR nahi, kam se kam 2 touches (0.5×ATR),
     koi close level ke paar 0.1×ATR se zyada nahi, high poke <= 0.5×ATR,
     neeche dip <= 1.6×ATR.
   - Breakout candle: momentum candle — range >= 1.0×ATR, body >= 50% range,
     close top/bottom 32% me, opposing wick <= 25%, level ke paar >= 0.08×ATR.
   Entry: breakout candle close; SL: consolidation + breakout candle ke extreme
   se 0.08×ATR bahar; target 2R; max hold 20, exit ke baad 2 candle cooldown. */
function consumptionBacktest(D, dir) {
  const guard = ensureData(D); if (guard) return guard;
  const { o, h, l, c } = D;
  const a = rma(trueRange(h, l, c), 14);
  const out = c.map(() => 0);
  const K = 5, LB = 10;
  let pos = 0, stop = 0, target = 0, bars = 0, cool = 0;
  for (let i = 62; i < c.length; i++) {
    const ai = a[i] || 0;
    if (cool > 0) cool--;
    if (pos !== 0) {
      bars++;
      const hitSL = pos > 0 ? l[i] <= stop : h[i] >= stop;
      const hitTP = pos > 0 ? h[i] >= target : l[i] <= target;
      if (hitSL || hitTP || bars >= 20) { pos = 0; bars = 0; cool = 2; }
    }
    if (pos === 0 && cool === 0) {
      const s = i - K;
      const lvl = dir > 0 ? Math.max(...h.slice(s - LB, s)) : Math.min(...l.slice(s - LB, s));
      let avgR = 0, maxR = 0, touches = 0, ok = true;
      for (let j = s; j < i; j++) {
        const rr0 = h[j] - l[j]; avgR += rr0; maxR = Math.max(maxR, rr0);
        const top = Math.max(o[j], c[j]), bot = Math.min(o[j], c[j]);
        if (dir > 0) {
          if (h[j] >= lvl - 0.5 * ai) touches++;
          if (bot > lvl + 0.1 * ai || h[j] > lvl + 0.5 * ai || l[j] < lvl - 1.6 * ai) ok = false;
        } else {
          if (l[j] <= lvl + 0.5 * ai) touches++;
          if (top < lvl - 0.1 * ai || l[j] < lvl - 0.5 * ai || h[j] > lvl + 1.6 * ai) ok = false;
        }
      }
      avgR /= K;
      const rng = h[i] - l[i], body = Math.abs(c[i] - o[i]);
      const upW = h[i] - Math.max(o[i], c[i]), loW = Math.min(o[i], c[i]) - l[i];
      if (ok && touches >= 2 && avgR <= 0.8 * ai && maxR <= 1.8 * ai && rng >= ai) {
        let sig = false;
        if (dir > 0) sig = c[i] > o[i] && body >= 0.5 * rng && (c[i] - l[i]) >= 0.68 * rng && upW <= 0.25 * rng && c[i] > lvl + 0.08 * ai;
        else sig = c[i] < o[i] && body >= 0.5 * rng && (h[i] - c[i]) >= 0.68 * rng && loW <= 0.25 * rng && c[i] < lvl - 0.08 * ai;
        if (sig) {
          const entry = c[i];
          const consLo = Math.min(...l.slice(s, i + 1)), consHi = Math.max(...h.slice(s, i + 1));
          if (dir > 0) { stop = Math.min(consLo, l[i]) - 0.08 * ai; target = entry + 2 * (entry - stop); pos = 1; }
          else { stop = Math.max(consHi, h[i]) + 0.08 * ai; target = entry - 2 * (stop - entry); pos = -1; }
          bars = 0;
        }
      }
    }
    out[i] = pos;
  }
  return out;
}
function stratCbB(D) { return consumptionBacktest(D, 1); }
function stratCbS(D) { return consumptionBacktest(D, -1); }
stratCbB.raw = true; stratCbS.raw = true;

/* Wide Candle Pullback entry (Class 11): setup candle bada ho to breakout ke
   baad chase mat karo — 50%/75% pullback par limit entry se SL bahut chhota ho
   jata hai. Yahan aggressive 75% variant (candle ke extreme se 25% andar):
   - Setup candle: range >= 1.4×ATR, body >= 50% range, close top/bottom 28%
     me, opposing wick <= 20%, aur 20-bar high/low ka fresh breakout.
   - Activation: pehle setup candle ka high (WPB) / low (WPS) 0.08×ATR buffer
     ke saath break kare — tabhi pullback entry valid.
   - Entry: long me high - 0.75×range (= low + 0.25×range); short me mirror.
     (Gap ho to open par fill — better price.)
   - SL: setup candle ke doosre extreme se 0.08×ATR bahar; target 1R; setup
     extreme pehle toot gaya to cancel; wait max 12 candles, hold max 20. */
function widePullbackBacktest(D, dir) {
  const guard = ensureData(D); if (guard) return guard;
  const { o, h, l, c } = D;
  const a = rma(trueRange(h, l, c), 14);
  const out = c.map(() => 0);
  let pos = 0, stop = 0, target = 0, bars = 0, pend = null;
  for (let i = 62; i < c.length; i++) {
    const ai = a[i] || 0;
    if (pos !== 0) {
      bars++;
      const hitSL = pos > 0 ? l[i] <= stop : h[i] >= stop;
      const hitTP = pos > 0 ? h[i] >= target : l[i] <= target;
      if (hitSL || hitTP || bars >= 20) { pos = 0; bars = 0; }
    }
    if (pos === 0 && pend) {
      const buf = 0.08 * ai;
      pend.age++;
      if (dir > 0) {
        if (l[i] <= pend.lo - buf) pend = null;
        else {
          if (!pend.act && h[i] >= pend.hi + buf) pend.act = true;
          if (pend.act && l[i] <= pend.entry) {
            const entry = Math.min(pend.entry, o[i]);
            stop = pend.lo - buf; target = entry + (entry - stop); pos = 1; bars = 0; pend = null;
          }
        }
      } else {
        if (h[i] >= pend.hi + buf) pend = null;
        else {
          if (!pend.act && l[i] <= pend.lo - buf) pend.act = true;
          if (pend.act && h[i] >= pend.entry) {
            const entry = Math.max(pend.entry, o[i]);
            stop = pend.hi + buf; target = entry - (stop - entry); pos = -1; bars = 0; pend = null;
          }
        }
      }
      if (pend && pend.age > 12) pend = null;
    }
    if (pos === 0 && !pend && i < c.length - 1) {
      const rng = h[i] - l[i];
      if (rng >= 1.4 * ai) {
        const body = Math.abs(c[i] - o[i]);
        const upW = h[i] - Math.max(o[i], c[i]), loW = Math.min(o[i], c[i]) - l[i];
        const prevHi = Math.max(...h.slice(i - 20, i)), prevLo = Math.min(...l.slice(i - 20, i));
        let ok;
        if (dir > 0) ok = c[i] > o[i] && body >= 0.5 * rng && (c[i] - l[i]) >= 0.72 * rng && upW <= 0.2 * rng && h[i] > prevHi;
        else ok = c[i] < o[i] && body >= 0.5 * rng && (h[i] - c[i]) >= 0.72 * rng && loW <= 0.2 * rng && l[i] < prevLo;
        if (ok) {
          const entry = dir > 0 ? h[i] - 0.75 * rng : l[i] + 0.75 * rng;
          pend = { hi: h[i], lo: l[i], entry, act: false, age: 0 };
        }
      }
    }
    out[i] = pos;
  }
  return out;
}
function stratWpB(D) { return widePullbackBacktest(D, 1); }
function stratWpS(D) { return widePullbackBacktest(D, -1); }
stratWpB.raw = true; stratWpS.raw = true;

/* ---------- 52 strategies + AI composite ---------- */
const ST = {
  'AI Composite (EMA+MACD+RSI)': D => calc(D.c).map(x => x.s >= 2 ? 1 : x.s <= -2 ? -1 : 0),

  '1 \u00b7 EMA 20/50 Cross': D => X(ema(D.c, 20), ema(D.c, 50)),
  '2 \u00b7 EMA 9/21 Fast Cross': D => X(ema(D.c, 9), ema(D.c, 21)),
  '3 \u00b7 SMA 50/200 Golden Cross': D => X(sma(D.c, 50), sma(D.c, 200)),
  '4 \u00b7 MACD Cross': D => {
    const e = ema(D.c, 12), f = ema(D.c, 26), m = e.map((v, i) => v - f[i]);
    return X(m, ema(m, 9));
  },
  '5 \u00b7 Triple EMA 8/21/55': D => {
    const a = ema(D.c, 8), b = ema(D.c, 21), c = ema(D.c, 55);
    return a.map((v, i) => v > b[i] && b[i] > c[i] ? 1 : v < b[i] && b[i] < c[i] ? -1 : 0);
  },
  '6 \u00b7 Supertrend (10,3)': D => {
    const { h, l, c } = D, a = atr(h, l, c, 10);
    let fu = 0, fl = 0, dr = 1;
    return c.map((_, i) => {
      const m = (h[i] + l[i]) / 2;
      let u = m + 3 * a[i], d = m - 3 * a[i];
      if (i) {
        if (!(u < fu || c[i - 1] > fu)) u = fu;
        if (!(d > fl || c[i - 1] < fl)) d = fl;
      }
      fu = u; fl = d;
      dr = dr == 1 ? (c[i] < fl ? -1 : 1) : (c[i] > fu ? 1 : -1);
      return i < 10 ? 0 : dr;
    });
  },
  '7 \u00b7 Donchian 20 Breakout (Turtle)': D => {
    const H = mxx(D.h, 20), L = mnn(D.l, 20);
    return D.c.map((v, i) => i < 21 ? 0 : v > H[i - 1] ? 1 : v < L[i - 1] ? -1 : 0);
  },
  '8 \u00b7 Keltner Channel Breakout': D => {
    const m = ema(D.c, 20), a = atr(D.h, D.l, D.c, 10);
    return D.c.map((v, i) => v > m[i] + 2 * a[i] ? 1 : v < m[i] - 2 * a[i] ? -1 : 0);
  },
  '9 \u00b7 Aroon 25': D => X(
    roll(D.h, 26, w => w.lastIndexOf(Math.max(...w)) * 4),
    roll(D.l, 26, w => w.lastIndexOf(Math.min(...w)) * 4)
  ),
  '10 \u00b7 Heikin-Ashi Trend': D => {
    const { o, h, l, c } = D;
    const hc = c.map((v, i) => (o[i] + h[i] + l[i] + v) / 4), ho = [];
    hc.forEach((v, i) => ho.push(i ? (ho[i - 1] + hc[i - 1]) / 2 : (o[0] + c[0]) / 2));
    return X(hc, ho);
  },
  '11 \u00b7 ROC Momentum 12': D => D.c.map((v, i) => i < 12 ? 0 : v > D.c[i - 12] ? 1 : -1),
  '12 \u00b7 Linear Regression Slope 20': D => roll(D.c, 20, w => {
    const y = w.reduce((p, q) => p + q, 0) / 20;
    let s = 0, t = 0;
    w.forEach((v, i) => { s += (i - 9.5) * (v - y); t += (i - 9.5) ** 2; });
    return s / t;
  }).map(v => isNaN(v) ? 0 : Math.sign(v)),
  '13 \u00b7 RSI Reversion 30/70': D => th(rsi(D.c), 70, 30).map(v => -v),
  '14 \u00b7 RSI 50 Momentum': D => th(rsi(D.c), 55, 45),
  '15 \u00b7 Bollinger Reversion': D => {
    const m = sma(D.c, 20), s = sdv(D.c, 20);
    return D.c.map((v, i) => v < m[i] - 2 * s[i] ? 1 : v > m[i] + 2 * s[i] ? -1 : 0);
  },
  '16 \u00b7 Bollinger Breakout': D => {
    const m = sma(D.c, 20), s = sdv(D.c, 20);
    return D.c.map((v, i) => v > m[i] + 2 * s[i] ? 1 : v < m[i] - 2 * s[i] ? -1 : 0);
  },
  '17 \u00b7 Stochastic 14,3': D => {
    const H = mxx(D.h, 14), L = mnn(D.l, 14);
    const k = D.c.map((v, i) => 100 * (v - L[i]) / (H[i] - L[i])), d = sma(k, 3);
    return k.map((v, i) => v < 20 && v > d[i] ? 1 : v > 80 && v < d[i] ? -1 : 0);
  },
  '18 \u00b7 CCI 20': D => {
    const t = D.c.map((v, i) => (D.h[i] + D.l[i] + v) / 3), m = sma(t, 20);
    const md = roll(t, 20, w => {
      const a = w.reduce((p, q) => p + q, 0) / 20;
      return w.reduce((p, q) => p + Math.abs(q - a), 0) / 20;
    });
    return th(t.map((v, i) => (v - m[i]) / (.015 * md[i])), 100, -100);
  },
  '19 \u00b7 Williams %R 14': D => {
    const H = mxx(D.h, 14), L = mnn(D.l, 14);
    return D.c.map((v, i) => {
      const w = -100 * (H[i] - v) / (H[i] - L[i]);
      return w < -80 ? 1 : w > -20 ? -1 : 0;
    });
  },
  '20 \u00b7 Z-Score Reversion': D => {
    const m = sma(D.c, 20), s = sdv(D.c, 20);
    return D.c.map((v, i) => {
      const z = (v - m[i]) / s[i];
      return z < -2 ? 1 : z > 2 ? -1 : 0;
    });
  },
  '21 \u00b7 Ichimoku 9/26/52': D => {
    const mp = mid(D.h, D.l), t = sma(mp, 9), k = sma(mp, 26), b = sma(mp, 52);
    const sa = t.map((v, i) => (v + k[i]) / 2), sb = k.map((v, i) => (v + b[i]) / 2);
    return D.c.map((v, i) => {
      if (i < 52) return 0;
      const top = Math.max(sa[i], sb[i]), bot = Math.min(sa[i], sb[i]);
      return t[i] > k[i] && v > top ? 1 : t[i] < k[i] && v < bot ? -1 : 0;
    });
  },
  '22 \u00b7 ADX 14 + DI': D => {
    const { h, l, c } = D, n = 14;
    const tr = h.map((v, i) => i ? Math.max(v - l[i], Math.abs(v - c[i - 1]), Math.abs(l[i] - c[i - 1])) : v - l[i]);
    const pdm = h.map((v, i) => i ? Math.max(v - h[i - 1], 0) : 0);
    const ndm = l.map((v, i) => i ? Math.max(l[i - 1] - l[i], 0) : 0);
    const pos = pdm.map((v, i) => v > ndm[i] ? v : 0), neg = ndm.map((v, i) => v > pdm[i] ? v : 0);
    const at = rma(tr, n), sv = at.map(x => x || 1);
    const P = rma(pos, n).map((v, i) => 100 * v / sv[i]), M = rma(neg, n).map((v, i) => 100 * v / sv[i]);
    const dx = P.map((v, i) => 100 * Math.abs(v - M[i]) / ((v + M[i]) || 1)), adx = rma(dx, n);
    return P.map((v, i) => i < n * 2 ? 0 : adx[i] > 25 && v > M[i] ? 1 : adx[i] > 25 && M[i] > v ? -1 : 0);
  },
  '23 \u00b7 VWAP Reversion 20': D => {
    const tp = D.c.map((v, i) => (D.h[i] + D.l[i] + v) / 3);
    const vol = D.v.some(x => x > 0) ? D.v : D.c.map(() => 1);
    const vw = lvl(tp, 20, vol);
    const sd = tp.map((_, i) => {
      if (i < 19 || isNaN(vw[i])) return NaN;
      let s = 0;
      for (let j = i - 19; j <= i; j++) s += (tp[j] - vw[i]) ** 2;
      return Math.sqrt(s / 20);
    });
    return D.c.map((v, i) => {
      if (isNaN(vw[i])) return 0;
      const z = (v - vw[i]) / (sd[i] || 1);
      return z < -2 ? 1 : z > 2 ? -1 : 0;
    });
  },
  '24 \u00b7 Parabolic SAR': D => {
    const { h, l, c } = D, out = c.map(() => 0);
    let bull = true, af = .02, ep = h[0], sar = l[0];
    for (let i = 1; i < c.length; i++) {
      sar = sar + af * (ep - sar);
      if (bull) {
        sar = Math.min(sar, l[i - 1], i > 1 ? l[i - 2] : l[i - 1]);
        if (l[i] < sar) { bull = false; sar = ep; ep = l[i]; af = .02; }
        else if (h[i] > ep) { ep = h[i]; af = Math.min(.2, af + .02); }
      } else {
        sar = Math.max(sar, h[i - 1], i > 1 ? h[i - 2] : h[i - 1]);
        if (h[i] > sar) { bull = true; sar = ep; ep = h[i]; af = .02; }
        else if (l[i] < ep) { ep = l[i]; af = Math.min(.2, af + .02); }
      }
      out[i] = bull ? 1 : -1;
    }
    return out;
  },
  '25 \u00b7 Chaikin Money Flow 20': D => {
    const vol = D.v.some(x => x > 0) ? D.v : D.c.map(() => 1);
    const mf = D.c.map((v, i) => {
      const r = D.h[i] - D.l[i];
      return r ? ((v - D.l[i]) - (D.h[i] - v)) / r * vol[i] : 0;
    });
    const cmf = D.c.map((_, i) => {
      if (i < 19) return 0;
      let s = 0, vs = 0;
      for (let j = i - 19; j <= i; j++) { s += mf[j]; vs += vol[j]; }
      return s / (vs || 1);
    });
    return cmf.map(v => v > .05 ? 1 : v < -.05 ? -1 : 0);
  },
  '26 \u00b7 EMA 60/260 Trend': D => {
    // slow institutional trend: EMA 60 vs EMA 260 bias + close on the right side of EMA 60
    const a = ema(D.c, 60), b = ema(D.c, 260);
    return D.c.map((v, i) => {
      if (i < 260) return 0;
      if (a[i] > b[i] && v > a[i]) return 1;
      if (a[i] < b[i] && v < a[i]) return -1;
      return 0;
    });
  },
  '27 \u00b7 RSI 2 Connors (EMA 200)': stratRsi2,
  '28 \u00b7 Bollinger Mean Reversion': stratBbRev,
  '29 \u00b7 Donchian Breakout + ATR Trail': stratDonchianTrail,
  '30 \u00b7 Supertrend + ADX Filter': stratStAdx,
  '31 \u00b7 EMA 20/50 + EMA 200 Filter': stratEmaCross200,
  '32 \u00b7 Bollinger Squeeze Breakout': stratSqueeze,
  '33 \u00b7 VWAP Trend (20)': stratVwapTrend,
  '34 \u00b7 Dual Momentum (ROC 20/60)': stratDualMom,
  '35 \u00b7 MACD Histogram Momentum': stratMacdHist,
  '36 \u00b7 Turtle 55/20 Breakout': stratTurtle55,
  '37 \u00b7 NRC Breakout': ncrBreakout,
  '38 \u00b7 WRC Failure': wrcFailure,
  '39 \u00b7 R-Delta Buy (RDB \u00b7 approx)': stratRdB,
  '40 \u00b7 R-Delta Sell (RDS \u00b7 approx)': stratRdS,
  '41 \u00b7 Mean Reversal Buy (MR Buy \u00b7 approx)': stratMrBuy,
  '42 \u00b7 Mean Reversal Sell (MR Sell \u00b7 approx)': stratMrSell,
  '43 \u00b7 Ignition Buy (IGB \u00b7 approx)': stratIgB,
  '44 \u00b7 Ignition Sell (IGS \u00b7 approx)': stratIgS,
  '45 \u00b7 OF Momentum Buy (approx)': stratOfMomB,
  '46 \u00b7 OF Momentum Sell (approx)': stratOfMomS,
  '47 \u00b7 High Wave Buy (HWB \u00b7 approx)': stratHwB,
  '48 \u00b7 High Wave Sell (HWS \u00b7 approx)': stratHwS,
  '49 \u00b7 Consumption Breakout (CBB \u00b7 approx)': stratCbB,
  '50 \u00b7 Consumption Breakdown (CBS \u00b7 approx)': stratCbS,
  '51 \u00b7 Wide Pullback Buy (WPB \u00b7 approx)': stratWpB,
  '52 \u00b7 Wide Pullback Sell (WPS \u00b7 approx)': stratWpS
};

const SN = Object.keys(ST);

/* Order Flow tab ke strategies (same ST engine, curated list) */
const OF_STRATS = [
  '39 \u00b7 R-Delta Buy (RDB \u00b7 approx)',
  '40 \u00b7 R-Delta Sell (RDS \u00b7 approx)',
  '43 \u00b7 Ignition Buy (IGB \u00b7 approx)',
  '44 \u00b7 Ignition Sell (IGS \u00b7 approx)',
  '41 \u00b7 Mean Reversal Buy (MR Buy \u00b7 approx)',
  '42 \u00b7 Mean Reversal Sell (MR Sell \u00b7 approx)',
  '45 \u00b7 OF Momentum Buy (approx)',
  '46 \u00b7 OF Momentum Sell (approx)',
  '47 \u00b7 High Wave Buy (HWB \u00b7 approx)',
  '48 \u00b7 High Wave Sell (HWS \u00b7 approx)',
  '49 \u00b7 Consumption Breakout (CBB \u00b7 approx)',
  '50 \u00b7 Consumption Breakdown (CBS \u00b7 approx)',
  '51 \u00b7 Wide Pullback Buy (WPB \u00b7 approx)',
  '52 \u00b7 Wide Pullback Sell (WPS \u00b7 approx)',
  '38 \u00b7 WRC Failure'
];

/* Strategy explanations (shown in chat when a Strategy Lab row is clicked) */
const SDESC = {
  'AI Composite (EMA+MACD+RSI)': 'Teen classic indicators ka combination: EMA 20 vs EMA 50 trend, MACD vs signal line, aur RSI. Har ek +1/-1/0 deta hai; total score +2 ya usse zyada = BUY, -2 ya usse kam = SELL, beech me HOLD.',
  '1 \u00b7 EMA 20/50 Cross': 'Fast EMA 20 jab slow EMA 50 ke upar jaye to bullish trend, neeche jaye to bearish. Trend-following setup hai — sideays market me whipsaw de sakta hai.',
  '2 \u00b7 EMA 9/21 Fast Cross': 'EMA 9 aur EMA 21 ka short-term cross. Intraday momentum pakadta hai, lekin noise zyada hota hai — confirmation ke liye volume ya higher timeframe dekhein.',
  '3 \u00b7 SMA 50/200 Golden Cross': 'SMA 50 jab SMA 200 ke upar aata hai to golden cross (long-term bullish), neeche aata hai to death cross. Bahut slow signal hai, position/swing trading ke liye.',
  '4 \u00b7 MACD Cross': 'MACD line (EMA12 - EMA26) jab signal line (EMA9) ke upar cross kare to BUY, neeche cross kare to SELL. Momentum ke saath trend change pakadta hai.',
  '5 \u00b7 Triple EMA 8/21/55': 'Teen EMAs ka stack: 8 > 21 > 55 = strong uptrend, ulta = downtrend. Trend ki strength aur alignment dono check karta hai.',
  '6 \u00b7 Supertrend (10,3)': 'ATR (10) ke 3x band se bana trailing Supertrend. Price band ke upar = bullish, neeche = bearish. Trend ke saath chalta hai aur SL bhi trail karta hai.',
  '7 \u00b7 Donchian 20 Breakout (Turtle)': 'Last 20 candles ka high tootne par BUY, low tootne par SELL. Classic Turtle breakout — strong trend ka start pakadta hai, range me false breakout a sakta hai.',
  '8 \u00b7 Keltner Channel Breakout': 'EMA 20 ke around ATR-based channel (2x ATR). Upper band ke upar close = BUY, lower band ke neeche = SELL. Volatility ke saath breakout filter karta hai.',
  '9 \u00b7 Aroon 25': 'Aroon batata hai ki last 25 candles me highest high ya lowest low kitne recent hai. Aroon Up > Aroon Down = bullish momentum.',
  '10 \u00b7 Heikin-Ashi Trend': 'Heikin-Ashi candles price ko smooth karke noise kam karti hain. Green/up candles = BUY bias, red/down = SELL bias. Trend continuation ke liye achha.',
  '11 \u00b7 ROC Momentum 12': '12 candles ka rate of change (momentum). Positive = price upar ja raha hai, negative = neeche. Simple momentum filter hai.',
  '12 \u00b7 Linear Regression Slope 20': 'Last 20 closes par linear regression line ka slope. Slope positive = uptrend, negative = downtrend. Price direction ka statistical measure.',
  '13 \u00b7 RSI Reversion 30/70': 'Contrarian: RSI 30 se neeche = oversold (BUY), 70 se upar = overbought (SELL). Range-bound market me achha, strong trend me early entry ho sakti hai.',
  '14 \u00b7 RSI 50 Momentum': 'RSI 55 ke upar = bullish momentum, 45 ke neeche = bearish. RSI ko trend filter ki tarah use karta hai, reversion ki tarah nahi.',
  '15 \u00b7 Bollinger Reversion': 'Price lower Bollinger band (SMA20 - 2 SD) ke neeche = BUY, upper band ke upar = SELL. Mean reversion — price ko average ki taraf wapas aane ki expectation.',
  '16 \u00b7 Bollinger Breakout': 'Lower band ke neeche = SELL, upper band ke upar = BUY. Volatility breakout — band squeeze ke baad bade move me kaam karta hai.',
  '17 \u00b7 Stochastic 14,3': 'Stochastic %K 20 se neeche aur %D se upar cross = BUY; 80 se upar aur %D se neeche cross = SELL. Short-term overbought/oversold reversal.',
  '18 \u00b7 CCI 20': 'Commodity Channel Index +100 ke upar = strong bullish, -100 ke neeche = strong bearish. Price ko average se compare karta hai.',
  '19 \u00b7 Williams %R 14': '-80 se neeche = oversold (BUY), -20 se upar = overbought (SELL). RSI jaisa hi oscillator, direction ulta scale par.',
  '20 \u00b7 Z-Score Reversion': 'Price ka 20-candle mean se standard deviation ke hisaab se distance. Z < -2 = oversold BUY, Z > +2 = overbought SELL. Statistical mean reversion.',
  '21 \u00b7 Ichimoku 9/26/52': 'Tenkan (9) vs Kijun (26) cross aur price ka cloud (Senkou A/B) ke upar/neeche hona. Japanese trend system — trend + support/resistance dono deta hai.',
  '22 \u00b7 ADX 14 + DI': 'ADX 25 se upar = strong trend. +DI > -DI = BUY, -DI > +DI = SELL. Sirf trending market me signal deta hai, range me neutral rehta hai.',
  '23 \u00b7 VWAP Reversion 20': '20-period volume-weighted average price se price ka deviation. VWAP se 2 SD neeche = BUY, upar = SELL. Intraday mean reversion ke liye.',
  '24 \u00b7 Parabolic SAR': 'Price ke neeche SAR dots = uptrend, upar = downtrend. SAR flip hone par signal change hota hai; trailing stop ki tarah bhi use hota hai.',
  '25 \u00b7 Chaikin Money Flow 20': 'Volume ke saath buying/selling pressure. CMF +0.05 se upar = accumulation (BUY), -0.05 se neeche = distribution (SELL).',
  '26 \u00b7 EMA 60/260 Trend': 'Slow institutional trend filter: EMA 60 > EMA 260 aur price EMA 60 ke upar = BUY; EMA 60 < EMA 260 aur price EMA 60 ke neeche = SELL. 260 EMA long-term trend batata hai (daily par ~1 saal, 1h par ~11 din), 60 EMA medium-term. Best 1h/4h/1d par.',
  '27 \u00b7 RSI 2 Connors (EMA 200)': 'Connors ki classic high-win-rate mean reversion: sirf EMA 200 ke upar (long-term uptrend) me RSI(2) 10 se neeche aane par BUY, aur RSI(2) 65+ ya EMA 200 break par exit. Downtrend me RSI(2) 90+ par SELL. Flat reh sakti hai jab setup na ho — best 15m/1h/4h par.',
  '28 \u00b7 Bollinger Mean Reversion': 'Price lower Bollinger band (20, 2SD) ke neeche + RSI 38 se neeche = BUY (oversold bounce); upper band ke upar + RSI 62+ = SELL. Exit middle band par, 2xATR stop-loss, ya max 15 candles. Range-bound market ke liye — strong trend me stop hit ho sakta hai.',
  '29 \u00b7 Donchian Breakout + ATR Trail': '20-candle high tootne par BUY (sirf EMA 200 ke upar), low tootne par SELL (EMA 200 ke neeche). Entry ke baad 2.5xATR trailing stop aur EMA 200 exit — trend ko pakad ke chalti hai, sideways me chhote losses.',
  '30 \u00b7 Supertrend + ADX Filter': 'Supertrend (10, 3) flip par entry, lekin sirf tab jab ADX(14) 22 se upar ho (strong trend). Flip hone par exit; kamzor trend me flat rehti hai — false signals kam.',
  '31 \u00b7 EMA 20/50 + EMA 200 Filter': 'EMA 20/50 cross ka classic trend signal, lekin EMA 200 ke saath filter: BUY sirf tab jab EMA 20 > EMA 50 aur price EMA 200 ke upar ho; SELL sirf jab EMA 20 < EMA 50 aur price EMA 200 ke neeche ho. Warna flat. Counter-trend whipsaw kam karta hai — best 4h/1d par.',
  '32 \u00b7 Bollinger Squeeze Breakout': 'Jab Bollinger band width (volatility) apne 50-bar average se 20% se zyada sikud jaye, phir uske baad upper band ke upar bullish close = BUY, lower band ke neeche = SELL. Exit mid-band ya 2xATR trail. Squeeze ke baad bade moves pakadti hai.',
  '33 \u00b7 VWAP Trend (20)': '20-period rolling VWAP ke upar do lagatar close + EMA 20 > EMA 50 + bullish candle + ADX 20 se upar = BUY; VWAP ke neeche do close + EMA 20 < EMA 50 + bearish candle = SELL. VWAP ya EMA 20/50 cross par exit. ADX filter ke saath intraday trend-following — sideways whipsaw kam.',
  '34 \u00b7 Dual Momentum (ROC 20/60)': 'Dono timeframes ka momentum ek saath positive ho (20 aur 60 candle ROC > 0) aur price EMA 200 ke upar = BUY; dono negative aur price EMA 200 ke neeche = SELL; warna flat. Strong trend confirmation, kam whipsaw.',
  '35 \u00b7 MACD Histogram Momentum': 'MACD histogram positive aur badh raha ho + price EMA 200 ke upar = BUY; histogram negative aur gir raha ho + price EMA 200 ke neeche = SELL. Histogram flip hone ya EMA 200 break par exit. Momentum acceleration pakadti hai.',
  '36 \u00b7 Turtle 55/20 Breakout': 'Classic Turtle System 2: 55-candle high tootne par BUY, 55-candle low tootne par SELL; exit opposite 20-candle channel par. Bahut slow, bade trends ke liye — best 4h/1d par, jyada patience chahiye.',
  '37 \u00b7 NRC Breakout': 'NRC (narrow range consolidation) breakout: mother candle jiske andar agle 3–6 candles ka 70–80%+ body/range simat jaye — ye energy storage zone hai, iske andar trade nahi karte. Confirmation ke baad mother candle ke high/low breakout par entry: high break + bullish close + volume surge = BUY, low break + bearish close + volume surge = SELL. Sirf trading timeframe use karein (koi MTF nahi). 1.5×ATR trail, NRC level invalidation; tight range ke breakout me pullback minimal hota hai.',
  '38 \u00b7 WRC Failure': 'WRC (wide range consolidation) failure: 20-candle wide range jisme price dono taraf travel kar chuka hota hai (energy spent). 85–86% WRC breakouts fail hote hain — isliye failed breakout ko fade karte hain: upper range se upar poke karke close wapas range ke andar + bearish candle = SELL; lower range se neeche poke karke close wapas range ke andar + bullish candle = BUY. Confirmation mandatory; stop breakout extreme ke bahar (0.4×ATR), target range ka mid (50%), max 18 candles. Pullback tabhi trade karein jab breakout successful ho; range ke andar breakout trade nahi.',
  '39 \u00b7 R-Delta Buy (RDB \u00b7 approx)': 'R-Delta = Reversal Delta. Support se reversal ke baad buy setup: RDB-1 = green candle + negative delta, RDB-2 = red candle + positive delta. Conditions: setup candle inside bar na ho, aas-paas koi immediate resistance na ho, aur setup ka low pehle break na ho (low pehle toota = invalid). Entry: setup candle ke high ke upar (0.08\u00d7ATR buffer), SL: setup candle ke low ke neeche (buffer ke saath), default target 1:1. RDB ko trail bhi kar sakte hain; exit ke baad naya setup bane to fresh re-entry allowed. Average losers mat karo \u2014 pyramiding sirf positive trade me. \u26a0 APPROX: dashboard me real per-candle order-flow delta nahi hai \u2014 delta ko candle ke absorption wick se proxy kiya gaya hai (green + lower wick = negative delta absorbed; red + upper wick = positive delta absorbed). Footprint delta se signal thoda alag ho sakta hai. Intraday ke liye; real money se pehle backtest karein.',
  '40 \u00b7 R-Delta Sell (RDS \u00b7 approx)': 'R-Delta Sell = resistance se reversal ke baad ka sell setup: RDS-1 = red candle + positive delta, RDS-2 = green candle + negative delta. Conditions: setup candle inside bar na ho, aas-paas koi immediate support na ho, aur setup ka high pehle break na ho (high pehle toota = invalid). Entry: setup candle ke low ke neeche (0.08\u00d7ATR buffer), SL: setup candle ke high ke upar (buffer ke saath), default target 1:1. RDS ko trail bhi kar sakte hain; exit ke baad naya setup bane to fresh re-entry allowed. Average losers mat karo \u2014 pyramiding sirf positive trade me. \u26a0 APPROX: real order-flow delta available nahi \u2014 absorption wick proxy use hota hai (red + upper wick = positive delta absorbed; green + lower wick = negative delta absorbed). Intraday ke liye; real money se pehle backtest karein.',
  '41 \u00b7 Mean Reversal Buy (MR Buy \u00b7 approx)': 'Market profile balance-day play (8th video): sirf 30m timeframe aur India (NSE/BSE) symbols par \u2014 crypto/forex ya doosre TF par ye strategy neutral rehti hai. Previous day ke 30m candles se TPO-style market profile approx banta hai (24 price bins, 70% value area, POC). Aaj ka open previous day value area ke andar ho = balance day. Phir price previous day low par aaye aur wahan ignition buy (IGB proxy: green+negative ya red+positive absorption candle) bane to uske high ke upar entry (0.08\u00d7ATR buffer), SL setup candle ke low ke neeche (+buffer), Target = aaj ka opening location (day open). Din khatam hote hi position close \u2014 intraday only, no overnight. \u26a0 APPROX: real market-profile / order-flow feed nahi hai; value area candles se TPO approx hai aur IGB candle-absorption proxy hai.',
  '42 \u00b7 Mean Reversal Sell (MR Sell \u00b7 approx)': 'Market profile balance-day play (8th video, mirror): sirf 30m timeframe aur India (NSE/BSE) symbols par \u2014 crypto/forex ya doosre TF par neutral. Previous day ke 30m candles se TPO-style market profile approx (24 bins, 70% value area, POC). Aaj ka open previous day value area ke andar ho = balance day. Phir price previous day high par aaye aur wahan ignition sell (IGS proxy: red+positive ya green+negative absorption candle) bane to uske low ke neeche entry (0.08\u00d7ATR buffer), SL setup candle ke high ke upar (+buffer), Target = aaj ka opening location (day open). Din khatam hote hi position close \u2014 intraday only, no overnight. \u26a0 APPROX: real market-profile / order-flow feed nahi hai; value area TPO approx hai aur IGS candle-absorption proxy hai.',
  '43 \u00b7 Ignition Buy (IGB \u00b7 approx)': 'Ignition Buy (Class 7 order flow reversal at support): IGB-1 = green candle + negative delta, IGB-2 = red candle + positive delta (approx: wick absorption). Context: price support par aaya ho, setup candle is fall ka lowest ho (fresh swing low), aur high pehle break ho \u2014 agar low pehle toota to setup invalid. Entry: setup candle high ke upar (0.08\u00d7ATR buffer), SL: setup low ke neeche (buffer ke saath), target 1:1, max 20 candles. Sirf major support par. \u26a0 APPROX: real delta feed nahi hai \u2014 absorption wick proxy use hota hai; support zone recent swing low + ATR se approx hai. Intraday; backtest karke use karein.',
  '44 \u00b7 Ignition Sell (IGS \u00b7 approx)': 'Ignition Sell (Class 7 order flow reversal at resistance, mirror): IGS-1 = red candle + positive delta, IGS-2 = green candle + negative delta (approx: wick absorption). Context: price resistance par aaya ho, setup candle is rise ka highest ho (fresh swing high), aur low pehle break ho \u2014 agar high pehle toota to setup invalid. Entry: setup candle low ke neeche (0.08\u00d7ATR buffer), SL: setup high ke upar (buffer ke saath), target 1:1, max 20 candles. Sirf major resistance par. \u26a0 APPROX: real delta feed nahi hai \u2014 absorption wick proxy use hota hai; resistance zone recent swing high + ATR se approx hai. Intraday; backtest karke use karein.',
  '45 \u00b7 OF Momentum Buy (approx)': 'Order Flow Momentum Buy (Class 4): buying momentum candle = green candle jo range ke top 25% me close ho, body range ka 50%+ ho, upper wick 15% se chhoti ho, aur volume 20-bar average se 1.5\u00d7 zyada ho (volume data na ho to range >= 1.25\u00d7ATR). Location filter: 20-bar support ke paas ho aur resistance se thoda door ho (resistance par momentum buy nahi). Entry: candle high + 0.08\u00d7ATR buffer; SL: candle low - buffer; target 2R; low pehle toota = invalid; max 20 candles. \u26a0 APPROX: real order-flow imbalance/imbalance clusters nahi hain \u2014 momentum candle ko price action + volume/range proxy se pakda gaya hai. Intraday; backtest karke use karein.',
  '46 \u00b7 OF Momentum Sell (approx)': 'Order Flow Momentum Sell (Class 4, mirror): selling momentum candle = red candle jo range ke bottom 25% me close ho, body range ka 50%+, lower wick 15% se chhoti, aur volume 20-bar average se 1.5\u00d7 (volume na ho to range >= 1.25\u00d7ATR). Location filter: 20-bar resistance ke paas ho aur support se thoda door ho (support par momentum sell nahi). Entry: candle low - 0.08\u00d7ATR buffer; SL: candle high + buffer; target 2R; high pehle toota = invalid; max 20 candles. \u26a0 APPROX: real order-flow imbalance feed nahi hai \u2014 price action + volume/range proxy. Intraday; backtest karke use karein.',
  '47 \u00b7 High Wave Buy (HWB \u00b7 approx)': 'High Wave Candle Buy (11th video): high wave candle = chhoti body (range ka 35% ya kam) + dono taraf lambi lagbhag barabar wicks (\u226525% range each, difference \u226430% range) + wide range (\u22651.2\u00d7ATR). Matlab dono side ke traders exhausted hain \u2014 na strong buyers na strong sellers. Valid sirf tab jab price pehle iske against gir chuka ho: last 5 candles me \u22650.8\u00d7ATR fall aur close EMA20 ke neeche (downtrend ke bottom par high wave). Entry: candle high ke upar 0.06\u00d7ATR buffer par (close ka wait nahi, intraday trigger); SL: candle low ke neeche + buffer; target 1R; low pehle toot gaya to setup cancel; 10 candles tak pending, max hold 20. Chhoti body + equal wicks = dono taraf ka exhaustion, isliye breakout side me trade. \u26a0 APPROX: candle-shape + ATR proxy hai, real order-flow footprint nahi. Intraday ke liye; backtest karein.',
  '48 \u00b7 High Wave Sell (HWS \u00b7 approx)': 'High Wave Candle Sell (11th video, mirror): high wave candle = chhoti body (\u226435% range) + dono taraf lambi lagbhag barabar wicks (\u226525% each, difference \u226430% range) + range \u22651.2\u00d7ATR. Valid sirf tab jab price pehle upar chadh chuka ho: last 5 candles me \u22650.8\u00d7ATR rise aur close EMA20 ke upar (uptrend ke top par high wave = buyers bhi exhausted, sellers bhi). Entry: candle low ke neeche 0.06\u00d7ATR buffer par; SL: candle high ke upar + buffer; target 1R; high pehle toot gaya to setup cancel; 10 candles tak pending, max hold 20. \u26a0 APPROX: candle-shape + ATR proxy, real order-flow nahi. Intraday ke liye; backtest karein.',
  '49 \u00b7 Consumption Breakout (CBB \u00b7 approx)': 'Consumption Breakout (11th video): asli breakout se pehle price ko resistance par time bitana padta hai \u2014 NRC ya chhota 1\u20132 candle pullback se opposing orders consume hote hain. Direct touch-and-break (bina consumption ke) fake hone ka chance zyada. Yahan: last 10 candles ka swing high level liya jata hai; pichhle 5 candles us level ke paas simte ho (avg range \u22640.8\u00d7ATR, koi range >1.8\u00d7ATR nahi, kam se kam 2 touches 0.5\u00d7ATR ke andar, koi close level se 0.1\u00d7ATR se zyada upar nahi, high poke \u22640.5\u00d7ATR, neeche dip \u22641.6\u00d7ATR). Breakout candle momentum candle honi chahiye: range \u22651.0\u00d7ATR, body \u226550% range, close top 32% me, upper wick \u226425%, close level ke 0.08\u00d7ATR upar. Entry: breakout candle close; SL: consolidation + breakout ka lowest point \u2212 0.08\u00d7ATR; target 2R; max hold 20, exit ke baad 2 candle cooldown. \u26a0 APPROX: real order-flow consumption/footprint data nahi \u2014 price action + range contraction proxy. Intraday; backtest karein.',
  '50 \u00b7 Consumption Breakdown (CBS \u00b7 approx)': 'Consumption Breakdown (11th video, mirror): support todne se pehle price ko wahan time bitana padta hai \u2014 NRC ya chhota pullback se buying orders consume. Yahan: last 10 candles ka swing low level; pichhle 5 candles us level ke paas simte ho (avg range \u22640.8\u00d7ATR, koi range >1.8\u00d7ATR nahi, kam se kam 2 touches 0.5\u00d7ATR ke andar, koi close level se 0.1\u00d7ATR se zyada neeche nahi, low poke \u22640.5\u00d7ATR, upar dip \u22641.6\u00d7ATR). Breakdown candle: range \u22651.0\u00d7ATR, body \u226550% range, close bottom 32% me, lower wick \u226425%, close level ke 0.08\u00d7ATR neeche. Entry: candle close; SL: consolidation + breakout ka highest point + 0.08\u00d7ATR; target 2R; max hold 20, 2 candle cooldown. \u26a0 APPROX: OHLCV proxy, real footprint nahi. Intraday; backtest karein.',
  '51 \u00b7 Wide Pullback Buy (WPB \u00b7 approx)': 'Wide Candle 75% Pullback Buy (11th video entry technique): jab setup candle badi (wide) ho to breakout ke baad chase mat karo \u2014 50% ya 75% pullback par limit entry se SL bahut chhota ho jata hai. Setup candle: range \u22651.4\u00d7ATR, body \u226550% range, close top 28% me, upper wick \u226420%, aur last 20 candles ke high ka fresh breakout. Pehle activation chahiye: candle high 0.08\u00d7ATR buffer ke saath break ho. Phir 75% pullback level (high \u2212 0.75\u00d7range = low + 25% range) par limit entry; agar gap se open neeche ho to open par fill. SL: setup candle ke low se 0.08\u00d7ATR neeche (chhota SL); target 1R; setup low pehle toot gaya to cancel; 12 candles tak wait, max hold 20. (50% entry ek safer variant hai \u2014 thoda bada SL, zyada fill chance.) \u26a0 APPROX: OHLCV price-action proxy. Intraday; backtest karein.',
  '52 \u00b7 Wide Pullback Sell (WPS \u00b7 approx)': 'Wide Candle 75% Pullback Sell (11th video, mirror): bade red breakdown candle ke baad chase mat karo \u2014 75% pullback par limit entry se SL chhota. Setup: range \u22651.4\u00d7ATR, body \u226550% range, close bottom 28% me, lower wick \u226420%, last 20 candles ke low ka fresh breakdown. Activation: candle low 0.08\u00d7ATR buffer ke saath toote. Entry: 75% pullback level (low + 0.75\u00d7range = high \u2212 25% range) par limit sell; gap se open upar ho to open par fill. SL: setup candle ke high + 0.08\u00d7ATR; target 1R; setup high pehle toot gaya to cancel; 12 candles tak wait, max hold 20. (50% entry safer variant.) \u26a0 APPROX: OHLCV price-action proxy. Intraday; backtest karein.'
};
const run = (n, D) => {
  const f = ST[n];
  const len = D && Array.isArray(D.c) ? D.c.length : 0;
  if (!f) return new Array(len).fill(0);
  const guard = ensureData(D);
  if (guard) return guard;
  const raw = f(D);
  const sig = (Array.isArray(raw) ? raw : new Array(len).fill(0)).map(v => v > 0 ? 1 : v < 0 ? -1 : 0);
  return f.raw ? sig : ff(sig);
};
const OHLC = k => ({
  o: k.map(x => x[1]), h: k.map(x => x[2]), l: k.map(x => x[3]),
  c: k.map(x => x[4]), v: k.map(x => x[5] || 0), t: k.map(x => x[0])
});

function bt(sg, c) {
  if (!Array.isArray(sg) || !Array.isArray(c) || c.length < 2) return { ret: 0, n: 0, win: 0, dd: 0 };
  let eq = 1, pk = 1, dd = 0, n = 0, w = 0, tr = 1, pv = 0;
  for (let i = 61; i < c.length; i++) {
    const p = sg[i - 1] || 0;
    if (p !== pv) {
      if (pv) { n++; if (tr > 1) w++; }
      tr = 1;
      eq *= 1 - .001 * Math.abs(p - pv);
    }
    const r = p * (c[i] / c[i - 1] - 1);
    eq *= 1 + r; tr *= 1 + r; pv = p;
    pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk);
  }
  if (pv) { n++; if (tr > 1) w++; }
  return { ret: (eq - 1) * 100, n, win: n ? w / n * 100 : 0, dd: dd * 100 };
}
