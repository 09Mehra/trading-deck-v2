/* ==========================================================================
   Trading Command Deck - built-in candle chart
   TradingView ka free widget NSE/BSE symbols nahi dikhata, isliye Indian
   market ke liye apna canvas chart: candles + EMA20/50 + volume + paper
   position ke entry/SL/TP lines + crosshair OHLC.
   ========================================================================== */

const tdc = { sym: '', tf: '', data: [], at: 0, err: '', busy: false, hover: null, bound: false };
const TDC_LOAD_MS = 45000;

function tdcMode() {
  return state.curSrc === 'in' && typeof chartSym !== 'undefined' && chartSym === SYM[state.cur].tv;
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
  const sym = state.cur, tf = state.tf;
  if (!force && tdc.data.length && tdc.sym === sym && tdc.tf === tf && Date.now() - tdc.at < TDC_LOAD_MS) {
    tdcDraw(); return;
  }
  const req = (tdc.req = (tdc.req || 0) + 1);
  tdc.busy = true;
  tdcMsg('Candles load ho rahi hain\u2026');
  try {
    const rows = await kl(tf, 320);
    if (req !== tdc.req) return;
    if (!Array.isArray(rows) || rows.length < 5) throw new Error('Kaafi candles nahi mili');
    tdc.sym = sym; tdc.tf = tf; tdc.data = rows; tdc.at = Date.now(); tdc.err = '';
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

/* live tick: last candle ko current price se update karo (candles cache 60s) */
function tdChartTick() {
  if (!tdcMode()) return;
  const d = PR[state.cur];
  if (d && d.p > 0 && tdc.data.length && tdc.sym === state.cur && tdc.tf === state.tf) {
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
  const hasVol = data.some(r => r[5] > 0);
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
  drawEma(20, '#63b3ff');
  drawEma(50, '#d08bff');
  if (typeof studies !== 'undefined' && studies.includes('ema60260')) {
    drawEma(60, '#ffd166'); drawEma(260, '#ff8fab');
  }

  /* legend */
  g.textAlign = 'left'; g.font = '10px "JetBrains Mono", monospace';
  g.fillStyle = '#63b3ff'; g.fillText('EMA20', padL + 2, 11);
  g.fillStyle = '#d08bff'; g.fillText('EMA50', padL + 48, 11);
  if (studies.includes('ema60260')) {
    g.fillStyle = '#ffd166'; g.fillText('EMA60', padL + 94, 11);
    g.fillStyle = '#ff8fab'; g.fillText('EMA260', padL + 144, 11);
  }
  g.fillStyle = C.mut; g.textAlign = 'right';
  g.fillText(`${state.cur} \u00b7 ${tdc.tf}`, plotR, 11);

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
    const list = pp.pos.filter(p => p.sym === state.cur);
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
