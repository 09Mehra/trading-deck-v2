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
    ['BTCUSD', 'BINANCE:BTCUSDT', 'delta'], ['ETHUSD', 'BINANCE:ETHUSDT', 'delta'],
    ['SOLUSD', 'BINANCE:SOLUSDT', 'delta'], ['XRPUSD', 'BINANCE:XRPUSDT', 'delta'],
    ['BNBUSD', 'BINANCE:BNBUSDT', 'delta']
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

const SRC_LABEL = { delta: 'Delta Exchange', fx: 'Yahoo Finance', in: 'NSE/BSE \u00b7 Yahoo' };
const srcLabel = s => SRC_LABEL[s] || 'Yahoo Finance';
const ccyOf = s => (SYM[s] && SYM[s].ccy) || 'USD';
const ccySym = s => ccyOf(s) === 'INR' ? '\u20b9' : '$';
const fmtCurPrice = (s, p) => ccyOf(s) === 'INR' ? ccySym(s) + fmtPrice(p) : fmtPrice(p);
const usdInr = () => (PR['USD/INR'] && PR['USD/INR'].p > 0 ? PR['USD/INR'].p : 0);

// city, lat, lon, open UTC, close UTC, TradingView symbol, index name, timezone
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

const TF = ['15m', '1h', '4h', '1d'];
const TV_INT = { '15m': '15', '1h': '60', '4h': '240', '1d': 'D' };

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

/* ---------- 26 strategies + AI composite ---------- */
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
  }
};

const SN = Object.keys(ST);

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
  '26 \u00b7 EMA 60/260 Trend': 'Slow institutional trend filter: EMA 60 > EMA 260 aur price EMA 60 ke upar = BUY; EMA 60 < EMA 260 aur price EMA 60 ke neeche = SELL. 260 EMA long-term trend batata hai (daily par ~1 saal, 1h par ~11 din), 60 EMA medium-term. Best 1h/4h/1d par.'
};
const run = (n, D) => ff(ST[n](D).map(v => v || 0));
const OHLC = k => ({
  o: k.map(x => x[1]), h: k.map(x => x[2]), l: k.map(x => x[3]),
  c: k.map(x => x[4]), v: k.map(x => x[5] || 0)
});

function bt(sg, c) {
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
