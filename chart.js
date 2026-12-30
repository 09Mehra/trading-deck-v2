/* ==========================================================================
   Trading Command Deck - main deck chart
   1) GoCharting SDK chart (primary): TradingView ka free widget hata diya —
      wo NSE/BSE symbols nahi dikhata tha. Ab Crypto / Forex / India sab ke
      liye wahi professional GoCharting SDK chart chalta hai, dashboard ke
      /api/candles (klFor) candles datafeed se. SDK ke generic helpers
      (ofGcLoadSdk / ofGcTfFromResolution / ofGcBarsResult) orderflow.js me
      hain aur runtime par available rehte hain.
   2) Built-in canvas chart (fallback): agar GoCharting SDK load/init fail ho
      ya timeout ho jaye to candles + EMA20/50 + volume + paper position
      entry/SL/TP lines + crosshair OHLC wala apna chart dikhta hai.
   ========================================================================== */

const tdc = { sym: '', src: '', tf: '', data: [], at: 0, err: '', busy: false, hover: null, bound: false, fallback: false };
const TDC_LOAD_MS = 45000;

function tdcMode() {
  return !!tdc.fallback;
}

function tdChartShow() {
  const box = $('tdChart');
  if (!box || !tdcMode()) return;
  $('chart').hidden = true;
  box.hidden = false;
  if (!tdc.bound) bindTdc();
  tdcLoad();
}

function tdChartHide() {
  const box = $('tdChart');
  if (box) box.hidden = true;
  tdc.hover = null;
}

async function tdcLoad(force) {
  if (!tdcMode()) return;
  const c = (typeof mgcCtx === 'function') ? mgcCtx() : { sym: state.cur, src: state.curSrc };
  const sym = c.sym, src = c.src, tf = state.tf;
  if (!force && tdc.data.length && tdc.sym === sym && tdc.src === src && tdc.tf === tf && Date.now() - tdc.at < TDC_LOAD_MS) {
    tdcDraw(); return;
  }
  const req = (tdc.req = (tdc.req || 0) + 1);
  tdc.busy = true;
  tdcMsg('Candles load ho rahi hain\u2026');
  try {
    const rows = await klFor(src, sym, tf, 320);
    if (req !== tdc.req) return;
    if (!Array.isArray(rows) || rows.length < 5) throw new Error('Kaafi candles nahi mili');
    tdc.sym = sym; tdc.src = src; tdc.tf = tf; tdc.data = rows; tdc.at = Date.now(); tdc.err = '';
    tdcMsg('');
    tdcDraw();
  } catch (e) {
    if (req !== tdc.req) return;
    tdc.err = e.message || 'Candles load nahi hui';
    tdcMsg(tdc.err + ' \u2014 ' + (tdc.data.length ? 'purana data dikha rahe hain' : 'retry ho raha hai'));
    if (!tdc.data.length) tdcDraw();
    setTimeout(() => { if (tdcMode()) tdcLoad(true); }, 6000);
  } finally {
    if (req === tdc.req) tdc.busy = false;
  }
}

function tdcMsg(t) {
  const el = $('tdcMsg');
  if (!el) return;
  el.textContent = t || '';
  el.hidden = !t;
}

/* live tick: GoCharting chart ko last candle ka update + fallback canvas chart */
function tdChartTick() {
  if (typeof mgcTick === 'function') mgcTick();
  if (!tdcMode()) return;
  const c = (typeof mgcCtx === 'function') ? mgcCtx() : { sym: state.cur, src: state.curSrc };
  const d = PR[c.sym];
  if (d && d.p > 0 && tdc.data.length && tdc.sym === c.sym && tdc.src === c.src && tdc.tf === state.tf) {
    const last = tdc.data[tdc.data.length - 1];
    last[4] = d.p;
    if (d.p > last[2]) last[2] = d.p;
    if (d.p < last[3]) last[3] = d.p;
  }
  if (Date.now() - tdc.at > TDC_LOAD_MS) { tdcLoad(true); return; }
  tdcDraw();
}

function tdcColors() {
  const cs = getComputedStyle(document.documentElement);
  const v = n => (cs.getPropertyValue(n) || '').trim();
  return {
    up: v('--buy') || '#3ddc97', dn: v('--sell') || '#ff5c7a',
    txt: v('--txt') || '#e7eefc', mut: v('--mut') || '#8aa0bd',
    line: v('--line') || '#1d3557', cy: v('--cy') || '#4fd1e8',
    panel: '#081324'
  };
}

function tdcFmtAxis(v) {
  const n = Math.abs(v);
  if (n >= 100000) return (v / 1000).toFixed(0) + 'k';
  if (n >= 10000) return v.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  if (n >= 100) return v.toLocaleString('en-IN', { maximumFractionDigits: 1 });
  if (n >= 1) return v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return v.toLocaleString('en-IN', { maximumFractionDigits: 4 });
}

function tdcFmtTime(ms, tf) {
  const d = new Date(ms);
  try {
    const date = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    if (tf === '1d') return date;
    const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
    return date + ' ' + time;
  } catch (e) { return ''; }
}

function tdcDraw() {
  const box = $('tdChart'), cv = $('tdc');
  if (!box || !cv || box.hidden) return;
  const W = Math.max(240, box.clientWidth), H = Math.max(220, box.clientHeight);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const C = tdcColors();
  const data = tdc.data;
  const emaOn = typeof studies === 'undefined' || studies.includes('ema');
  const emaLong = typeof studies !== 'undefined' && studies.includes('ema60260');
  const volOn = typeof studies === 'undefined' || studies.includes('vol');
  const hasVol = volOn && data.some(r => r[5] > 0);
  const padL = 8, padR = 66, padT = 24, padB = 20, volH = hasVol ? 46 : 0;
  const plotR = W - padR, plotB = H - padB - (volH ? volH + 6 : 0);

  if (!data.length) {
    g.fillStyle = C.mut; g.font = '12px "JetBrains Mono", monospace'; g.textAlign = 'center';
    g.fillText(tdc.err || 'Candles load ho rahi hain\u2026', W / 2, H / 2);
    return;
  }

  const n = data.length;
  const lo = Math.min(...data.map(r => r[3]));
  const hi = Math.max(...data.map(r => r[2]));
  const pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.002 || 1;
  const min = lo - pad, max = hi + pad;
  const step = (plotR - padL) / n;
  const X = i => padL + (i + 0.5) * step;
  const Y = p => plotB - (p - min) / (max - min) * (plotB - padT);

  /* grid + price axis */
  g.font = '10px "JetBrains Mono", monospace'; g.textBaseline = 'middle';
  for (let k = 0; k <= 5; k++) {
    const y = padT + (plotB - padT) * k / 5;
    g.strokeStyle = 'rgba(29,53,87,.45)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(padL, y + .5); g.lineTo(plotR, y + .5); g.stroke();
    const v = max - (max - min) * k / 5;
    g.fillStyle = C.mut; g.textAlign = 'left';
    g.fillText(tdcFmtAxis(v), plotR + 6, y);
  }

  /* time grid */
  g.textAlign = 'center'; g.fillStyle = C.mut;
  const tSteps = Math.max(1, Math.min(5, Math.floor((plotR - padL) / 110)));
  for (let k = 0; k <= tSteps; k++) {
    const i = Math.round((n - 1) * k / tSteps);
    const x = X(i);
    g.strokeStyle = 'rgba(29,53,87,.28)';
    g.beginPath(); g.moveTo(x + .5, padT); g.lineTo(x + .5, plotB); g.stroke();
    const txt = tdcFmtTime(data[i][0], tdc.tf);
    const tw2 = g.measureText(txt).width;
    const lx = Math.max(tw2 / 2 + 2, Math.min(plotR - tw2 / 2 - 2, x));
    g.fillText(txt, lx, plotB + 11);
  }

  /* volume */
  if (volH) {
    const vTop = plotB + 8, vBot = H - padB;
    const vMax = Math.max(...data.map(r => r[5])) || 1;
    for (let i = 0; i < n; i++) {
      const r = data[i], up = r[4] >= r[1];
      const h = (r[5] / vMax) * (vBot - vTop);
      g.fillStyle = up ? 'rgba(61,220,151,.28)' : 'rgba(255,92,122,.28)';
      g.fillRect(X(i) - Math.max(1, step * .3), vBot - h, Math.max(1.4, step * .6), h);
    }
    g.fillStyle = C.mut; g.textAlign = 'left';
    g.fillText('Vol', padL + 2, vTop + 2);
  }

  /* candles */
  const cw = Math.max(1.4, Math.min(14, step * 0.66));
  for (let i = 0; i < n; i++) {
    const r = data[i], up = r[4] >= r[1];
    const col = up ? C.up : C.dn;
    const x = X(i);
    g.strokeStyle = col; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, Y(r[2])); g.lineTo(x, Y(r[3])); g.stroke();
    const yO = Y(r[1]), yC = Y(r[4]);
    g.fillStyle = col;
    g.fillRect(x - cw / 2, Math.min(yO, yC), cw, Math.max(1, Math.abs(yC - yO)));
  }

  /* EMA 20 / 50 */
  const closes = data.map(r => r[4]);
  const drawEma = (per, color) => {
    const e = ema(closes, per);
    g.beginPath();
    let started = false;
    for (let i = 0; i < n; i++) {
      const v = e[i];
      if (!Number.isFinite(v)) continue;
      if (!started) { g.moveTo(X(i), Y(v)); started = true; } else g.lineTo(X(i), Y(v));
    }
    g.strokeStyle = color; g.lineWidth = 1.4; g.globalAlpha = .9; g.stroke(); g.globalAlpha = 1;
  };
  if (emaOn) { drawEma(20, '#63b3ff'); drawEma(50, '#d08bff'); }
  if (emaLong) { drawEma(60, '#ffd166'); drawEma(260, '#ff8fab'); }

  /* legend */
  g.textAlign = 'left'; g.font = '10px "JetBrains Mono", monospace';
  let lgx = padL + 2;
  if (emaOn) {
    g.fillStyle = '#63b3ff'; g.fillText('EMA20', lgx, 11); lgx += 46;
    g.fillStyle = '#d08bff'; g.fillText('EMA50', lgx, 11); lgx += 46;
  }
  if (emaLong) {
    g.fillStyle = '#ffd166'; g.fillText('EMA60', lgx, 11); lgx += 50;
    g.fillStyle = '#ff8fab'; g.fillText('EMA260', lgx, 11);
  }
  g.fillStyle = C.mut; g.textAlign = 'right';
  g.fillText(`${tdc.sym || state.cur} \u00b7 ${tdc.tf}`, plotR, 11);

  /* last price */
  const last = data[n - 1], lastUp = last[4] >= last[1];
  const lastCol = lastUp ? C.up : C.dn;
  const ly = Y(last[4]);
  g.strokeStyle = lastCol; g.setLineDash([4, 4]); g.lineWidth = 1;
  g.beginPath(); g.moveTo(padL, ly + .5); g.lineTo(plotR, ly + .5); g.stroke();
  g.setLineDash([]);
  const tag = tdcFmtAxis(last[4]);
  g.font = 'bold 10px "JetBrains Mono", monospace';
  const tw = g.measureText(tag).width + 10;
  g.fillStyle = lastCol;
  g.fillRect(plotR + 2, ly - 8, Math.max(tw, padR - 8), 16);
  g.fillStyle = '#04121f'; g.textAlign = 'left';
  g.fillText(tag, plotR + 6, ly);

  /* paper positions: entry / SL / TP */
  if (typeof pp !== 'undefined' && Array.isArray(pp.pos)) {
    const list = pp.pos.filter(p => p.sym === (tdc.sym || state.cur));
    list.forEach(p => {
      const line = (price, col, label) => {
        if (!(price > min && price < max)) return;
        const y = Y(price);
        g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([2, 3]);
        g.beginPath(); g.moveTo(padL, y + .5); g.lineTo(plotR, y + .5); g.stroke();
        g.setLineDash([]);
        g.fillStyle = col; g.textAlign = 'left'; g.font = 'bold 9px "JetBrains Mono", monospace';
        g.fillText(label, padL + 2, y - 3);
      };
      line(p.entry, '#9fb3c8', (p.side === 'LONG' ? '\u25b2' : '\u25bc') + ' entry');
      if (p.sl) line(p.sl, C.dn, 'SL');
      if (p.tp) line(p.tp, C.up, 'TP');
    });
  }

  /* crosshair */
  if (tdc.hover != null && tdc.hover >= 0 && tdc.hover < n) {
    const i = tdc.hover, r = data[i];
    const x = X(i), y = Y(r[4]);
    g.strokeStyle = 'rgba(159,179,200,.55)'; g.setLineDash([3, 3]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(x + .5, padT); g.lineTo(x + .5, plotB); g.stroke();
    g.beginPath(); g.moveTo(padL, y + .5); g.lineTo(plotR, y + .5); g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#9fb3c8'; g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill();
    const o = $('tdcOhlc');
    if (o) {
      const up = r[4] >= r[1];
      o.hidden = false;
      o.className = 'tdcohlc ' + (up ? 'up' : 'dn');
      o.textContent = `${tdcFmtTime(r[0], tdc.tf)}  O ${fmtPrice(r[1])}  H ${fmtPrice(r[2])}  L ${fmtPrice(r[3])}  C ${fmtPrice(r[4])}  Vol ${fmtQty(r[5])}`;
    }
  } else {
    const o = $('tdcOhlc');
    if (o) o.hidden = true;
  }
}

function bindTdc() {
  const cv = $('tdc');
  if (!cv) return;
  tdc.bound = true;
  const idxFromEvent = e => {
    const box = $('tdChart');
    if (!box || !tdc.data.length) return null;
    const rect = cv.getBoundingClientRect();
    const padL = 8, padR = 66;
    const step = (rect.width - padR - padL) / tdc.data.length;
    const i = Math.floor((e.clientX - rect.left - padL) / step);
    return i >= 0 && i < tdc.data.length ? i : null;
  };
  cv.addEventListener('pointermove', e => {
    tdc.hover = idxFromEvent(e);
    tdcDraw();
  });
  cv.addEventListener('pointerleave', () => { tdc.hover = null; tdcDraw(); });
  window.addEventListener('resize', () => { if (tdcMode()) tdcDraw(); });
}

/* ==========================================================================
   Main deck GoCharting SDK chart (TradingView widget ka replacement)
   - Datafeed: dashboard candles klFor(src, sym, tf, 1000) -> UDF bars (seconds)
   - Live tick: last candle update (subscribeBars callback) + 45s cache refresh
   - Failure (offline/CDN block/init error/15s timeout): built-in canvas
     fallback + "↻ GoCharting" retry chip; symbol/TF badalne par dobara try
   - Globe se aaya symbol agar watchlist me nahi hai to overlay message
   ========================================================================== */
const MGC = {
  key: '', loading: false, ready: false, error: '', fallback: false, fallbackSig: '',
  chart: null, wrapper: null, subs: {}, timer: null,
  cache: { sig: '', tf: '', at: 0, rows: null }, refreshBusy: false
};
const MGC_REFRESH_MS = 45000;
const MGC_TIMEOUT_MS = 15000;

/* chartSym (TradingView-style, jaise NSE:NIFTY / BSE:SENSEX / FX:EURUSD) ->
   dashboard symbol + source. Watchlist me match na mile to known: false. */
function mgcCtx() {
  const curTv = SYM[state.cur] ? SYM[state.cur].tv : '';
  const tv = (typeof chartSym !== 'undefined' && chartSym) ? chartSym : curTv;
  if (tv === curTv) return { sym: state.cur, src: state.curSrc, tv, known: true };
  const k = Object.keys(SYM).find(n => SYM[n].tv === tv);
  if (k) return { sym: k, src: SYM[k].src, tv, known: true };
  return { sym: String(tv).replace(/^[^:]+:/, '').replace(/\.[^.]+$/, ''), src: 'unknown', tv, known: false };
}
function mgcSig(c) { return c.src + '|' + c.sym + '|' + state.tf; }
function mgcCleanSym(s) { return String(s || 'SYMBOL').replace(/[^A-Za-z0-9._-]+/g, '_'); }

function mgcPrecision(p) {
  const n = Math.abs(+p || 0);
  if (!n) return 2;
  if (n >= 100) return 2;
  if (n >= 10) return 3;
  if (n >= 1) return 4;
  return 5;
}

function mgcSymbolInfo() {
  const c = mgcCtx();
  const india = c.src === 'in';
  const tvEx = String(c.tv.split(':')[0] || '').toUpperCase();
  const exchange = india ? (tvEx === 'BSE' ? 'BSE' : 'NSE') : c.src === 'delta' ? 'DELTA' : 'FX';
  const segment = india ? 'EQUITY' : c.src === 'fx' ? 'FOREX' : 'FUTURE';
  const session = india ? '0915-1530' : '24x7';
  const zone = india ? 'Asia/Kolkata' : 'Etc/UTC';
  const d = (typeof PR !== 'undefined' && PR[c.sym]) || null;
  const prec = mgcPrecision(d && d.p);
  const tick = Math.pow(10, -prec);
  return {
    symbol: c.sym, ticker: c.sym, name: c.sym,
    full_name: exchange + ':' + segment + ':' + mgcCleanSym(c.sym),
    description: c.sym + ' \u00b7 ' + state.tf + ' \u00b7 ' + srcLabel(c.src),
    exchange, segment, type: c.src === 'fx' ? 'forex' : india ? 'stock' : 'crypto',
    session, session_label: session, timezone: zone,
    has_intraday: true, has_daily: true, has_weekly_and_monthly: false,
    intraday_multipliers: ['5', '15', '30', '60', '240'],
    supported_resolutions: ['5', '15', '30', '60', '240', '1D'],
    volume_precision: 2, data_status: 'streaming',
    tick_size: tick, max_tick_precision: prec, quote_currency: india ? 'INR' : 'USD',
    exchange_info: {
      name: exchange.toLowerCase(), code: exchange, country_cd: india ? 'IN' : 'US', zone,
      has_unique_trade_id: true, holidays: null,
      hours: Array.from({ length: 7 }, () => ({ open: true })),
      contains_ambiguous_symbols: false,
      valid_intervals: ['5m', '15m', '30m', '1h', '4h', '1D']
    }
  };
}

/* GoCharting SDK ko hamara datafeed: candles /api/candles se (wahi klFor) */
const mgcDatafeed = {
  resolveSymbol(symbolName, onResolve, onError) {
    try { onResolve(mgcSymbolInfo()); }
    catch (e) { try { onError('Symbol resolve fail: ' + ((e && e.message) || e)); } catch (e2) { /* ignore */ } }
  },
  searchSymbols(userInput, exchange, symbolType, onResult) {
    try {
      const info = mgcSymbolInfo();
      const q = String(userInput || '').trim().toLowerCase();
      const hit = !q || info.symbol.toLowerCase().indexOf(q) >= 0 || info.full_name.toLowerCase().indexOf(q) >= 0 || info.exchange.toLowerCase().indexOf(q) >= 0;
      onResult({
        searchInProgress: false,
        items: hit ? [{ symbol: info.symbol, key: info.full_name, full_name: info.full_name, description: info.description, exchange: info.exchange, segment: info.segment, type: info.type, ticker: info.symbol }] : []
      });
    } catch (e) { try { onResult({ searchInProgress: false, items: [] }); } catch (e2) { /* ignore */ } }
  },
  async getBars(symbolInfo, resolution, periodParams) {
    try {
      const pp = periodParams || {};
      const c = mgcCtx();
      const tf = (typeof ofGcTfFromResolution === 'function') ? ofGcTfFromResolution(resolution) : null;
      if (!tf || !c.known) return { s: 'no_data', nextTime: null };
      const ctxSig = c.src + '|' + c.sym;
      let rows = (MGC.cache.rows && MGC.cache.sig === ctxSig && MGC.cache.tf === tf) ? MGC.cache.rows : null;
      if (!rows) {
        rows = await klFor(c.src, c.sym, tf, 1000);
        if (MGC.key === mgcSig(c)) MGC.cache = { sig: ctxSig, tf, at: Date.now(), rows };
      }
      if (!rows || !rows.length) return { s: 'no_data', nextTime: null };
      return ofGcBarsResult(rows, !!pp.firstDataRequest, pp.from, pp.to);
    } catch (e) {
      return { s: 'error', errmsg: 'Candles fetch nahi hui: ' + ((e && e.message) || e) };
    }
  },
  subscribeBars(symbolInfo, resolution, onRealtimeCallback, subscriberUID) {
    if (typeof onRealtimeCallback === 'function') MGC.subs[subscriberUID] = onRealtimeCallback;
  },
  unsubscribeBars(subscriberUID) { delete MGC.subs[subscriberUID]; }
};

function mgcBarOf(r) {
  return { time: Math.floor((+r[0]) / 1000), open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] || 0 };
}
function mgcPushBar(bar) {
  Object.keys(MGC.subs).forEach(uid => {
    try { MGC.subs[uid](bar); } catch (e) { /* ignore */ }
  });
}

/* live tick + periodic cache refresh (naya candle / gap fill) */
function mgcTick() {
  if (!MGC.ready || MGC.fallback || document.hidden) return;
  const c = mgcCtx();
  if (!c.known) return;
  const ctxSig = c.src + '|' + c.sym;
  const rows = MGC.cache.rows;
  if (!rows || !rows.length || MGC.cache.sig !== ctxSig || MGC.cache.tf !== state.tf) return;
  if (Date.now() - MGC.cache.at > MGC_REFRESH_MS && !MGC.refreshBusy) mgcRefresh();
  const d = PR[c.sym];
  if (d && d.p > 0) {
    const last = rows[rows.length - 1];
    last[4] = d.p;
    if (d.p > last[2]) last[2] = d.p;
    if (d.p < last[3]) last[3] = d.p;
  }
  mgcPushBar(mgcBarOf(rows[rows.length - 1]));
}

async function mgcRefresh() {
  if (MGC.refreshBusy || !MGC.ready) return;
  const c = mgcCtx();
  if (!c.known) return;
  const sig = mgcSig(c), ctxSig = c.src + '|' + c.sym, tf = state.tf;
  MGC.refreshBusy = true;
  try {
    const rows = await klFor(c.src, c.sym, tf, 1000);
    if (!MGC.ready || MGC.key !== sig || !Array.isArray(rows) || !rows.length) return;
    const d = PR[c.sym];
    if (d && d.p > 0) {
      const last = rows[rows.length - 1];
      if (Math.abs(d.p - last[4]) / (Math.abs(last[4]) || 1) < 0.2) {
        last[4] = d.p;
        if (d.p > last[2]) last[2] = d.p;
        if (d.p < last[3]) last[3] = d.p;
      }
    }
    MGC.cache = { sig: ctxSig, tf, at: Date.now(), rows };
    mgcPushBar(mgcBarOf(rows[rows.length - 1]));
  } catch (e) { /* purana cache hi rahega; agla tick phir try karega */ }
  finally { MGC.refreshBusy = false; }
}

/* overlay (#mgcLoad) + retry / fallback / back buttons */
function mgcOverlay(text, isErr, actions) {
  const ov = $('mgcLoad');
  if (!ov) return;
  if (!text && !(actions && actions.length)) { ov.hidden = true; ov.innerHTML = ''; return; }
  ov.hidden = false;
  ov.className = 'ofgc-load' + (isErr ? ' err' : '');
  const acts = (actions || []).map(a => `<button type="button" class="chip ${a.primary ? 'on' : ''}" data-mgc="${esc(a.act)}">${esc(a.label)}</button>`).join('');
  ov.innerHTML = `<div class="mgc-msg"><div>${esc(text)}</div>${acts ? `<div class="mgc-acts">${acts}</div>` : ''}</div>`;
}
function bindMgcOverlay() {
  const ov = $('mgcLoad');
  if (!ov || ov.dataset.bound) return;
  ov.dataset.bound = '1';
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-mgc]');
    if (!b) return;
    const act = b.dataset.mgc;
    if (act === 'retry') mgcRetry();
    else if (act === 'fallback') mgcFallbackNow();
    else if (act === 'back') { if (typeof chart === 'function' && SYM[state.cur]) chart(SYM[state.cur].tv); }
  });
}

function mgcUpdateLabel() {
  const el = $('chartLbl');
  if (!el) return;
  const c = mgcCtx();
  const fromGlobe = typeof chartSym !== 'undefined' && chartSym !== SYM[state.cur].tv;
  let tail;
  if (!c.known) tail = ' \u00b7 feed me nahi';
  else if (MGC.fallback) tail = ' \u00b7 built-in fallback';
  else tail = MGC.ready ? ' \u00b7 GoCharting' : ' \u00b7 GoCharting load\u2026';
  el.textContent = `${chartSym} \u00b7 ${state.tf}${fromGlobe ? ' \u00b7 globe se' : ''}${tail}`;
}

function mgcDestroyChart() {
  MGC.subs = {};
  clearTimeout(MGC.timer);
  const chart = MGC.chart, wrap = MGC.wrapper;
  MGC.chart = null; MGC.wrapper = null; MGC.ready = false;
  try { if (chart && typeof chart.destroy === 'function') chart.destroy(); } catch (e) { /* ignore */ }
  try { if (wrap && wrap !== chart && typeof wrap.destroy === 'function') wrap.destroy(); } catch (e) { /* ignore */ }
  const box = $('mgcChart');
  if (box) {
    try {
      if (window.GoChartingSDK && window.GoChartingSDK.ReactDOM && typeof window.GoChartingSDK.ReactDOM.unmountComponentAtNode === 'function')
        window.GoChartingSDK.ReactDOM.unmountComponentAtNode(box);
    } catch (e) { /* ignore */ }
    box.innerHTML = '';
  }
}

/* Order Flow view me jaate waqt / view switch par main chart band karo */
function mgcSuspend() {
  mgcDestroyChart();
  clearTimeout(MGC.timer);
  MGC.loading = false; MGC.key = '';
}

/* Deck view wapas aane par fresh GoCharting try */
function mgcReset() {
  mgcSuspend();
  MGC.error = ''; MGC.fallback = false; MGC.fallbackSig = ''; MGC.refreshBusy = false;
  tdc.fallback = false;
  const r = $('gcRetry'); if (r) r.hidden = true;
  mgcOverlay('');
}

function mgcFallbackActive() { return !!MGC.fallback; }

/* SDK fail/offline/timeout -> built-in canvas chart dikhao + retry chip */
function mgcFail(msg, auto) {
  const sig = MGC.key;
  clearTimeout(MGC.timer);
  mgcDestroyChart();
  MGC.loading = false; MGC.ready = false;
  MGC.error = msg || 'GoCharting error';
  MGC.fallback = true; MGC.fallbackSig = sig;
  tdc.fallback = true;
  const el = $('chart'); if (el) el.hidden = true;
  const r = $('gcRetry'); if (r) r.hidden = false;
  const st = $('studies'); if (st) st.hidden = false;
  mgcOverlay('');
  mgcUpdateLabel();
  if (typeof tdChartShow === 'function') tdChartShow();
  if (auto !== false) toast('GoCharting load nahi hua \u2014 built-in chart dikha rahe hain. Retry ke liye \u21bb GoCharting dabao.', 'warn', 6500);
}

/* overlay ke "Built-in chart" button ke liye (agar kabhi dikhe) */
function mgcFallbackNow() {
  if (MGC.ready || MGC.loading) mgcFail('Built-in chart chuna gaya', false);
}

/* ↻ GoCharting chip: fallback se wapas SDK chart try karo */
function mgcRetry() {
  MGC.fallback = false; MGC.fallbackSig = ''; MGC.error = '';
  mgcSuspend();
  tdc.fallback = false;
  if (typeof tdChartHide === 'function') tdChartHide();
  const r = $('gcRetry'); if (r) r.hidden = true;
  if (typeof chartKey !== 'undefined') chartKey = '';
  if (typeof renderChart === 'function') renderChart();
}

function mgcCreate(sig) {
  const box = $('mgcChart');
  const SDK = window.GoChartingSDK;
  if (!box || !SDK || typeof SDK.createChart !== 'function') { mgcFail('GoCharting SDK createChart nahi mila', true); return; }
  mgcDestroyChart();
  mgcOverlay('GoCharting chart render ho raha hai\u2026');
  const info = mgcSymbolInfo();
  const cfg = {
    symbol: info.full_name,
    interval: OF_GC_TF[state.tf] || '1h',
    datafeed: mgcDatafeed,
    licenseKey: OF_GC_LICENSE,
    theme: 'dark',
    debugLog: false,
    autoSave: false,   /* SDK sessionStorage layout restore band — warna purana interval/symbol override karta hai */
    exclude: { indicators: OF_GC_EXCLUDE },
    appCallback: () => {},
    onReady: (chart) => {
      clearTimeout(MGC.timer);
      if (MGC.key !== sig) {
        try { if (chart && typeof chart.destroy === 'function') chart.destroy(); } catch (e) { /* ignore */ }
        return;
      }
      MGC.chart = chart; MGC.ready = true; MGC.loading = false; MGC.error = '';
      mgcOverlay('');
      mgcUpdateLabel();
    },
    onError: (err) => {
      if (MGC.key !== sig) return;
      mgcFail('GoCharting chart error: ' + (typeof err === 'string' ? err : ((err && err.message) || 'unknown')), true);
    }
  };
  try { MGC.wrapper = SDK.createChart('#mgcChart', cfg); }
  catch (e) { mgcFail('GoCharting init fail: ' + ((e && e.message) || e), true); return; }
  MGC.timer = setTimeout(() => {
    if (MGC.key === sig && !MGC.ready && !MGC.error) mgcFail('GoCharting chart ready nahi hua (timeout)', true);
  }, MGC_TIMEOUT_MS);
}

/* renderChart() se call hota hai: current chartSym/state.tf ke hisaab se
   GoCharting chart dikhao (ya fallback / unknown-symbol message) */
function mgcShow() {
  const c = mgcCtx();
  if (!c.known) {
    mgcSuspend();
    MGC.loading = false; MGC.error = ''; MGC.fallback = false; MGC.fallbackSig = '';
    tdc.fallback = false;
    if (typeof tdChartHide === 'function') tdChartHide();
    const el = $('chart'); if (el) el.hidden = false;
    const st = $('studies'); if (st) st.hidden = true;
    const r = $('gcRetry'); if (r) r.hidden = true;
    bindMgcOverlay();
    mgcUpdateLabel();
    mgcOverlay('\u26a0 ' + c.tv + ' ka data dashboard feed me nahi hai (sirf watchlist ke symbols: Crypto, India, Forex/Gold). Watchlist se symbol chuno ya current symbol par wapas jao.', true,
      [{ act: 'back', label: '\u21a9 Current symbol', primary: true }]);
    return;
  }
  const sig = mgcSig(c);

  if (MGC.fallback && MGC.fallbackSig === sig) {
    tdc.fallback = true;
    const el = $('chart'); if (el) el.hidden = true;
    const st = $('studies'); if (st) st.hidden = false;
    const r = $('gcRetry'); if (r) r.hidden = false;
    mgcUpdateLabel();
    if (typeof tdChartShow === 'function') tdChartShow();
    return;
  }

  tdc.fallback = false;
  if (typeof tdChartHide === 'function') tdChartHide();
  const el = $('chart'); if (el) el.hidden = false;
  const st = $('studies'); if (st) st.hidden = true;
  const r = $('gcRetry'); if (r) r.hidden = true;
  bindMgcOverlay();
  if (MGC.key === sig && (MGC.ready || MGC.loading)) {
    mgcUpdateLabel();
    if (MGC.ready) mgcOverlay('');
    return;
  }
  MGC.key = sig; MGC.error = ''; MGC.fallback = false; MGC.fallbackSig = ''; MGC.loading = true;
  mgcUpdateLabel();
  mgcOverlay('GoCharting chart load ho raha hai\u2026 (SDK pehli baar internet se aata hai)');
  if (typeof ofGcLoadSdk !== 'function') { mgcFail('GoCharting SDK helper load nahi hua', true); return; }
  ofGcLoadSdk().then(() => {
    if (MGC.key !== sig) {
      if (MGC.key === sig) { MGC.loading = false; MGC.key = ''; }
      return;
    }
    mgcCreate(sig);
  }).catch(err => {
    if (MGC.key !== sig) return;
    mgcFail((err && err.message) || 'GoCharting SDK load nahi hua', true);
  });
}
