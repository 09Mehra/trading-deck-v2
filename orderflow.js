/* ==========================================================================
   Trading Command Deck - Order Flow tab (alag view)
   Alag Order Flow chart: candles + EMA20/50 + absorption candles + delta proxy
   histogram + CVD proxy + volume + levels (prev-day Value Area/PDH/PDL ya
   20-bar S/R) + selected strategy ke BUY/SELL/exit markers.
   Saath me Order Flow ki 9 approx strategies ka live vote + backtest table.

   NOTE: Dashboard me real per-candle order-flow / footprint / market-profile
   feed nahi hai (sirf OHLCV candles). Isliye sab kuch candle-based approx hai:
     - Delta proxy = CLV x volume (CLV = (2*close - high - low) / range);
       volume na ho to sirf CLV (-1..+1).
     - CVD proxy = delta proxy ka cumulative sum (window start se relative).
     - Absorption = green candle + lower wick >= 25% range ya red candle +
       upper wick >= 25% range (body >= 12% range) — wahi proxy jo RDB/IGB me hai.
     - Momentum candle = close top/bottom 25% + body >= 50% range + chhoti
       opposing wick + volume/range surge (Class 4 approx).
     - Value area (sirf 30m India) = previous day ke 30m candles se TPO-style
       24 bins, 70% weight, POC expansion (core.js marketProfileVA).
   Ye educational approx hai — real footprint/order-flow data se signals alag
   ho sakte hain. Real money se pehle backtest karein.
   ========================================================================== */

const OF_OPTS_DEF = { ema: true, levels: true, delta: true, cvd: true, signals: true, absorb: true };
/* Simple view (default): candles + levels + selected strategy ke markers + niche delta proxy histogram.
   Full view: upar ke saare overlays (EMA, CVD, volume, absorption bhi). */
const OF_SIMPLE_OPTS = { ema: false, levels: true, delta: true, cvd: false, signals: true, absorb: false };
const OF = {
  view: false, busy: false, queued: false, req: 0,
  sym: '', tf: '', src: '', at: 0, lastTick: 0,
  k: null, D: null, m: null, rows: [], sgn: {}, sel: null, bias: null,
  levels: { list: [], kind: 'sr' }, hover: null, bound: false, layout: null, msg: '',
  mode: ['simple', 'full', 'gchart'].includes(store.get('td2_ofmode', 'simple')) ? store.get('td2_ofmode', 'simple') : 'simple',
  win: store.get('td2_ofwin', 140),
  opts: Object.assign({}, OF_OPTS_DEF, store.get('td2_ofopts', {}) || {})
};
if (![80, 140, 220].includes(OF.win)) OF.win = 140;
function ofActiveOpts() { return OF.mode === 'simple' ? OF_SIMPLE_OPTS : OF.opts; }
function ofShortName(name) { return String(name || '').replace(/ \u00b7 approx/g, ''); }

/* ---------- formatting ---------- */
function ofCompact(v) {
  const a = Math.abs(v);
  if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return (v / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return (v / 1e3).toFixed(1) + 'K';
  if (a >= 100) return v.toFixed(0);
  if (a >= 1) return v.toFixed(2);
  return v.toFixed(3);
}
function ofFmtDelta(v, hasVol) {
  if (!Number.isFinite(v)) return '\u2014';
  const s = v > 0 ? '+' : '';
  return hasVol ? s + ofCompact(v) : s + v.toFixed(2);
}
function ofCat(name) {
  if (/R-Delta/.test(name)) return 'R-Delta';
  if (/Ignition/.test(name)) return 'Ignition';
  if (/Mean Reversal/.test(name)) return 'Market Profile';
  if (/OF Momentum/.test(name)) return 'Momentum';
  if (/WRC/.test(name)) return 'Failed Breakout';
  if (/High Wave/.test(name)) return 'High Wave';
  if (/Consumption/.test(name)) return 'Breakout';
  if (/Wide Pullback/.test(name)) return 'Pullback Entry';
  return 'Order Flow';
}
function ofTag(m, i) {
  if (m.absNeg[i]) return { short: 'Selling absorbed', note: 'green + lower wick (IGB-1 / RDB-1 shape)', cls: 'up' };
  if (m.absPos[i]) return { short: 'Buying absorbed', note: 'red + upper wick (IGB-2 / RDB-2 shape)', cls: 'dn' };
  if (m.momBuy[i]) return { short: 'Buying momentum', note: 'top-close + vol/range surge', cls: 'up' };
  if (m.momSell[i]) return { short: 'Selling momentum', note: 'bottom-close + vol/range surge', cls: 'dn' };
  return { short: 'Normal candle', note: 'koi absorption/momentum flag nahi', cls: 'mut' };
}

/* ---------- candle-based order flow metrics (approx) ---------- */
function ofMetrics(D) {
  const n = D.c.length;
  const v = D.v || new Array(n).fill(0);
  const hasVol = v.some(x => x > 0);
  const a = rma(trueRange(D.h, D.l, D.c), 14);
  const clv = new Array(n).fill(0), delta = new Array(n).fill(0), cvd = new Array(n).fill(0);
  const absNeg = new Array(n).fill(false), absPos = new Array(n).fill(false);
  const momBuy = new Array(n).fill(false), momSell = new Array(n).fill(false);
  const volAvg = new Array(n).fill(NaN);
  let runVol = 0;
  for (let i = 0; i < n; i++) {
    const rng = D.h[i] - D.l[i];
    const c0 = rng > 0 ? (2 * D.c[i] - D.h[i] - D.l[i]) / rng : 0;
    clv[i] = c0;
    const vol = hasVol ? (v[i] || 0) : 1;
    delta[i] = vol * c0;
    cvd[i] = (i ? cvd[i - 1] : 0) + delta[i];
    if (hasVol) {
      runVol += vol;
      if (i >= 20) runVol -= (v[i - 20] || 0);
      if (i >= 19) volAvg[i] = runVol / 20;
    }
    const p = rDeltaProxy(D, i);
    absNeg[i] = p.neg; absPos[i] = p.pos;
    const ai = a[i] || 0;
    if (rng > 0 && rng >= ai) {
      const body = Math.abs(D.c[i] - D.o[i]);
      const upW = D.h[i] - Math.max(D.o[i], D.c[i]);
      const loW = Math.min(D.o[i], D.c[i]) - D.l[i];
      const volOk = hasVol ? (Number.isFinite(volAvg[i]) && v[i] >= 1.5 * volAvg[i]) : rng >= 1.25 * ai;
      if (D.c[i] > D.o[i] && (D.c[i] - D.l[i]) / rng >= 0.75 && body >= 0.5 * rng && upW <= 0.15 * rng && volOk) momBuy[i] = true;
      if (D.c[i] < D.o[i] && (D.h[i] - D.c[i]) / rng >= 0.75 && body >= 0.5 * rng && loW <= 0.15 * rng && volOk) momSell[i] = true;
    }
  }
  return { hasVol, a, clv, delta, cvd, absNeg, absPos, momBuy, momSell, volAvg };
}

function ofDayGroups(D) {
  if (!Array.isArray(D.t) || D.t.length !== D.c.length) return [];
  const groups = [];
  for (let i = 0; i < D.c.length; i++) {
    const key = istDayKey(D.t[i]);
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, idx: [] });
    groups[groups.length - 1].idx.push(i);
  }
  return groups;
}

/* Levels: 30m India par previous day Value Area (TPO approx) + PDH/PDL + aaj ka
   Day Open; baaki sab par last 20-bar Support/Resistance zone. */
function ofLevels(D) {
  const out = { list: [], kind: 'sr', va: null, pdh: null, pdl: null, dayOpen: null, balanced: null, prevKey: null, sup: null, res: null };
  if (mrAllowed(D)) {
    const groups = ofDayGroups(D);
    if (groups.length) {
      const todayKey = istDayKey(Date.now());
      const last = groups[groups.length - 1];
      let prev = null, cur = null;
      if (groups.length >= 2 && last.key === todayKey) { prev = groups[groups.length - 2]; cur = last; }
      else prev = last;
      if (prev && prev.idx.length >= 4) {
        const idx = prev.idx;
        const va = marketProfileVA(D, idx);
        if (va) {
          const hi = Math.max(...idx.map(j => D.h[j])), lo = Math.min(...idx.map(j => D.l[j]));
          out.kind = 'va'; out.va = va; out.pdh = hi; out.pdl = lo; out.prevKey = prev.key;
          out.list.push({ v: va.vah, label: 'VA High', color: '#d08bff', dash: [4, 4] });
          out.list.push({ v: va.poc, label: 'POC', color: '#ffc857', dash: [2, 3] });
          out.list.push({ v: va.val, label: 'VA Low', color: '#d08bff', dash: [4, 4] });
          out.list.push({ v: hi, label: 'PDH', color: '#63b3ff', dash: [5, 4] });
          out.list.push({ v: lo, label: 'PDL', color: '#63b3ff', dash: [5, 4] });
          if (cur && cur.idx.length) {
            out.dayOpen = D.o[cur.idx[0]];
            out.balanced = out.dayOpen >= va.val && out.dayOpen <= va.vah;
            out.list.push({ v: out.dayOpen, label: 'Day Open', color: '#4fd1e8', dash: [2, 2] });
          }
        }
      }
    }
  }
  if (!out.list.length) {
    const n = D.c.length;
    if (n >= 22) {
      const s0 = n - 21, s1 = n - 2;
      const sup = Math.min(...D.l.slice(s0, s1 + 1)), res = Math.max(...D.h.slice(s0, s1 + 1));
      out.kind = 'sr'; out.sup = sup; out.res = res;
      out.list.push({ v: res, label: 'R (20-bar)', color: '#ff5c7a', dash: [5, 4] });
      out.list.push({ v: sup, label: 'S (20-bar)', color: '#3ddc97', dash: [5, 4] });
    }
  }
  return out;
}

function ofBias(m, i, rows) {
  let bull = 0, bear = 0;
  if (m.delta[i] > 0) bull++; else if (m.delta[i] < 0) bear++;
  const c20 = m.cvd[i] - m.cvd[Math.max(0, i - 20)];
  if (c20 > 0) bull++; else if (c20 < 0) bear++;
  if (m.absNeg[i]) bull++; else if (m.absPos[i]) bear++;
  if (m.momBuy[i]) bull++; else if (m.momSell[i]) bear++;
  const buy = rows.filter(r => r.now > 0).length, sell = rows.filter(r => r.now < 0).length;
  if (buy > sell) bull++; else if (sell > buy) bear++;
  let label = 'Mixed / Sideways', cls = 'mut';
  if (bull >= bear + 2) { label = 'Bullish (buying pressure)'; cls = 'up'; }
  else if (bear >= bull + 2) { label = 'Bearish (selling pressure)'; cls = 'dn'; }
  return { label, cls, bull, bear, buy, sell };
}

/* ---------- header / controls sync ---------- */
function ofRenderLegend() {
  const lg = $('ofLegend');
  if (!lg) return;
  if (OF.mode === 'gchart') {
    const st = OF_GC.error ? '\u26a0 ' + OF_GC.error : (!OF_GC.ready ? (OF_GC.loading ? 'load ho raha hai\u2026' : 'GoCharting chip dabao') : 'ready');
    lg.innerHTML = [
      '<span><b style="color:#4fd1e8">\ud83d\udcc8</b> GoCharting SDK chart \u2014 candles dashboard data se</span>',
      '<span>Toolbar: indicators \u00b7 drawings \u00b7 chart type</span>',
      '<span>Strategy markers + \u0394 proxy ke liye Simple / Full</span>',
      `<span class="mut">Demo SDK key \u00b7 internet chahiye \u00b7 ${esc(st)}</span>`
    ].join('');
    return;
  }
  if (OF.mode === 'simple') {
    const lvTxt = OF.levels && OF.levels.kind === 'va' ? 'Value Area (VAH/POC/VAL) + PDH/PDL' : '20-bar Support / Resistance';
    const selTxt = OF.sel ? ' \u2014 ' + ofShortName(OF.sel) : '';
    lg.innerHTML = [
      `<span><b style="color:#4fd1e8">\u2501</b> ${esc(lvTxt)}</span>`,
      `<span><b class="up">\u25b2</b> BUY <b class="dn">\u25bc</b> SELL <b class="mut">\u25cf</b> exit${esc(selTxt)}</span>`,
      '<span><b class="up">\u25ae</b>/<b class="dn">\u25ae</b> \u0394 proxy (approx, niche)</span>',
      '<span>Simple view \u2014 Full view me EMA, CVD, volume, absorption bhi</span>'
    ].join('');
    return;
  }
  lg.innerHTML = [
    '<span><b style="color:#63b3ff">\u2501</b> EMA20 <b style="color:#d08bff">\u2501</b> EMA50</span>',
    '<span><b style="color:#ffc857">\u25c6</b> Absorption (wick proxy)</span>',
    '<span><b class="up">\u25b2</b> BUY entry <b class="dn">\u25bc</b> SELL entry <b class="mut">\u25cf</b> exit (selected strategy)</span>',
    '<span><b style="color:#d08bff">\u2505</b> VA High/Low <b style="color:#ffc857">\u2505</b> POC <b style="color:#63b3ff">\u2505</b> PDH/PDL</span>',
    '<span><b class="up">\u25ae</b>/<b class="dn">\u25ae</b> \u0394 proxy bars <b style="color:#4fd1e8">\uff5e</b> CVD proxy line (approx)</span>'
  ].join('');
}
function ofSyncChips() {
  document.querySelectorAll('#ofMode [data-ofmode]').forEach(b => b.classList.toggle('on', b.dataset.ofmode === OF.mode));
  document.querySelectorAll('#ofOpts [data-ofopt]').forEach(b => b.classList.toggle('on', !!OF.opts[b.dataset.ofopt]));
  /* Overlay chips sirf Full me; window chips Simple/Full me (GoCharting khud zoom/pan karta hai) */
  const opts = $('ofOpts'); if (opts) opts.hidden = OF.mode !== 'full';
  const wins = $('ofWins'); if (wins) wins.hidden = OF.mode === 'gchart';
  document.querySelectorAll('#ofWins [data-ofwin]').forEach(b => b.classList.toggle('on', +b.dataset.ofwin === OF.win));
  ofRenderLegend();
}
function ofSyncControls() {
  const sel = $('ofSym'); if (sel && SYM[state.cur]) sel.value = state.cur;
  document.querySelectorAll('#ofTf [data-oftf]').forEach(b => b.classList.toggle('on', b.dataset.oftf === state.tf));
  const lbl = $('ofChartLbl');
  if (lbl) lbl.textContent = `${state.cur} \u00b7 ${state.tf} \u00b7 ${srcLabel(state.curSrc)}`;
}
function ofUpdateHeader() {
  ofSyncControls();
  ofRenderLegend();
  const meta = $('ofMeta');
  if (meta) meta.textContent = OF.k && OF.at
    ? `${OF.k.length} candles \u00b7 updated ${new Date(OF.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
    : 'load ho raha hai\u2026';
}
function ofMsg(t) {
  const el = $('ofMsg');
  if (!el) return;
  el.textContent = t || '';
  el.hidden = !t;
}

/* ---------- profile snapshot ---------- */
function ofRenderProfile() {
  const box = $('ofProfile');
  if (!box || !OF.D || !OF.m || !OF.k || !OF.k.length) return;
  const D = OF.D, m = OF.m, n = D.c.length, li = n - 1;
  const bias = ofBias(m, li, OF.rows); OF.bias = bias;
  const tag = ofTag(m, li);
  const dTxt = ofFmtDelta(m.delta[li], m.hasVol);
  const dCls = m.delta[li] > 0 ? 'up' : m.delta[li] < 0 ? 'dn' : 'mut';
  const c20 = m.cvd[li] - m.cvd[Math.max(0, li - 20)];
  const cCls = c20 > 0 ? 'up' : c20 < 0 ? 'dn' : 'mut';
  const bArrow = bias.cls === 'up' ? '\u25b2 ' : bias.cls === 'dn' ? '\u25bc ' : '\u25c6 ';
  const lv = OF.levels || { list: [], kind: 'sr' };
  let sTitle = '\u2014', sSub = '';
  if (lv.kind === 'va' && lv.va) {
    const va = lv.va;
    if (lv.balanced === true) {
      sTitle = '<span class="up">Balance day</span> \u2014 open prev VA ke andar';
      sSub = `MR Buy prev-day low / MR Sell prev-day high plan (IGB/IGS confirm) \u00b7 VAH ${fmtPrice(va.vah)} \u00b7 POC ${fmtPrice(va.poc)} \u00b7 VAL ${fmtPrice(va.val)} \u00b7 PDH ${fmtPrice(lv.pdh)} / PDL ${fmtPrice(lv.pdl)}`;
    } else if (lv.balanced === false) {
      sTitle = '<span class="warn">Imbalance day</span> \u2014 open prev VA ke bahar';
      sSub = `MR avoid; R-Delta (RDB/RDS) setups dekho \u00b7 VAH ${fmtPrice(va.vah)} \u00b7 POC ${fmtPrice(va.poc)} \u00b7 VAL ${fmtPrice(va.val)} \u00b7 PDH ${fmtPrice(lv.pdh)} / PDL ${fmtPrice(lv.pdl)}`;
    } else {
      sTitle = 'Previous day Value Area (TPO approx)';
      sSub = `VAH ${fmtPrice(va.vah)} \u00b7 POC ${fmtPrice(va.poc)} \u00b7 VAL ${fmtPrice(va.val)} \u00b7 PDH ${fmtPrice(lv.pdh)} / PDL ${fmtPrice(lv.pdl)}${lv.dayOpen != null ? ' \u00b7 Day open ' + fmtPrice(lv.dayOpen) : ''}`;
    }
  } else if (lv.kind === 'sr' && lv.sup != null) {
    sTitle = '20-bar Support / Resistance';
    const aLast = m.a[li] || 0;
    const dS = (D.c[li] - lv.sup) / (aLast || 1), dR = (lv.res - D.c[li]) / (aLast || 1);
    sSub = `Support ${fmtPrice(lv.sup)} (${dS.toFixed(1)}\u00d7ATR neeche) \u00b7 Resistance ${fmtPrice(lv.res)} (${dR.toFixed(1)}\u00d7ATR upar) \u00b7 Value Area sirf 30m India par`;
  } else sTitle = 'Levels load nahi hue';
  const deltaNote = m.hasVol ? 'CLV \u00d7 volume (approx)' : 'CLV proxy (volume data nahi)';
  box.innerHTML = `
    <div class="ofstat"><span class="mut">OF Bias (approx)</span><b class="${bias.cls}">${bArrow}${esc(bias.label)}</b><em>${bias.bull} bull vs ${bias.bear} bear signals \u00b7 votes ${bias.buy}B/${bias.sell}S</em></div>
    <div class="ofstat"><span class="mut">Delta proxy (last candle)</span><b class="${dCls}">${dTxt}</b><em>${deltaNote}</em></div>
    <div class="ofstat"><span class="mut">CVD proxy (20-bar change)</span><b class="${cCls}">${c20 > 0 ? '\u25b2' : c20 < 0 ? '\u25bc' : '\u2022'} ${ofFmtDelta(c20, m.hasVol)}</b><em>cumulative delta approx</em></div>
    <div class="ofstat"><span class="mut">Last candle</span><b class="${tag.cls}">${esc(tag.short)}</b><em>${esc(tag.note)} \u00b7 CLV ${m.clv[li].toFixed(2)}</em></div>
    <div class="ofstat wide"><span class="mut">Structure / Value Area</span><b>${sTitle}</b><em>${sSub}</em></div>`;
  const stamp = $('ofStamp');
  if (stamp) stamp.textContent = 'Updated ' + new Date(OF.at || Date.now()).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

/* ---------- strategy table + selected detail ---------- */
function ofRenderStrategies() {
  const out = $('ofStratOut');
  if (!out) return;
  const cnt = $('ofStratCount');
  if (cnt) cnt.textContent = OF.rows.length ? `${OF.rows.length} strategies \u00b7 ${OF.sym} \u00b7 ${OF.tf}` : '';
  if (!OF.rows.length) {
    out.innerHTML = '<p class="mut empty">Abhi koi Order Flow strategy result nahi \u2014 Analyze dabao ya symbol/timeframe badlo.</p>';
    return;
  }
  out.innerHTML = `<div class="lab-tbl of-tbl"><table class="tbl">
    <thead><tr><th>Strategy</th><th>Setup</th><th>Abhi</th><th class="num">Return</th><th class="num">Win%</th><th class="num">Trades</th><th class="num">Max DD</th></tr></thead>
    <tbody>${OF.rows.map(r => `<tr class="strat-row ${OF.sel === r.name ? 'sel' : ''}" data-ofstrat="${esc(r.name)}" title="Click: Order Flow chart par iske entry/exit markers + logic dekho">
      <td>${esc(r.name)}</td>
      <td><span class="ofbadge">${esc(ofCat(r.name))}</span></td>
      <td class="${r.now > 0 ? 'up' : r.now < 0 ? 'dn' : 'mut'}">${r.now > 0 ? 'BUY' : r.now < 0 ? 'SELL' : '\u2013'}</td>
      <td class="num ${r.ret >= 0 ? 'up' : 'dn'}">${r.ret.toFixed(1)}%</td>
      <td class="num">${r.win.toFixed(0)}%</td>
      <td class="num">${r.n}</td>
      <td class="num">${r.dd.toFixed(1)}%</td>
    </tr>`).join('')}</tbody></table></div>`;
}

function ofRenderSel() {
  const box = $('ofSelInfo'), voteEl = $('ofSelVote');
  if (!box) return;
  const r = OF.rows.find(x => x.name === OF.sel), sg = OF.sgn[OF.sel];
  if (!r || !Array.isArray(sg)) {
    if (voteEl) voteEl.textContent = '';
    box.innerHTML = '<span class="mut">Kisi strategy row par click karo \u2014 uske signals Order Flow chart par dikhenge.</span>';
    return;
  }
  if (voteEl) {
    voteEl.textContent = r.now > 0 ? 'BUY' : r.now < 0 ? 'SELL' : 'NEUTRAL';
    voteEl.className = r.now > 0 ? 'up' : r.now < 0 ? 'dn' : 'mut';
  }
  let li = -1;
  for (let i = sg.length - 1; i > 0; i--) {
    if ((sg[i] || 0) !== (sg[i - 1] || 0)) { li = i; break; }
  }
  let trans = 'Is data me koi signal transition nahi.';
  if (li > 0) {
    const cur = sg[li] || 0;
    const act = cur > 0 ? 'BUY entry' : cur < 0 ? 'SELL entry' : 'EXIT';
    trans = `${act} \u00b7 ${tdcFmtTime(OF.k[li][0], OF.tf)} \u00b7 close ${fmtPrice(OF.k[li][4])}`;
  }
  const mrWarn = /Mean Reversal/.test(OF.sel) && !mrAllowed(OF.D)
    ? '<div class="rkwarn">\u26a0 MR Buy/Sell sirf 30m + India (NSE/BSE) symbol par chalti hain \u2014 abhi neutral rahegi.</div>' : '';
  const sampleWarn = r.n < 5 ? `<div class="rkwarn">\u26a0 Sirf ${r.n} trade(s) ka sample \u2014 backtest ko strong proof na samjhein.</div>` : '';
  box.innerHTML = `
    <div class="ofsel-top"><b>${esc(r.name)}</b><span class="${r.now > 0 ? 'up' : r.now < 0 ? 'dn' : 'mut'}">${r.now > 0 ? '\u25b2 BUY' : r.now < 0 ? '\u25bc SELL' : '\u2013 NEUTRAL'}</span></div>
    <div class="ofsel-stats"><span>Return <b class="${r.ret >= 0 ? 'up' : 'dn'}">${r.ret.toFixed(1)}%</b></span><span>Win <b>${r.win.toFixed(0)}%</b></span><span>Trades <b>${r.n}</b></span><span>Max DD <b>${r.dd.toFixed(1)}%</b></span></div>
    <div class="mut">Last signal: ${esc(trans)}</div>
    ${mrWarn}${sampleWarn}
    <div class="ofsel-logic">${esc(SDESC[OF.sel] || '')}</div>
    <div class="mut">Chart par: <b class="up">\u25b2</b> BUY entry \u00b7 <b class="dn">\u25bc</b> SELL entry \u00b7 <b class="mut">\u25cf</b> exit; halka shaded area = position active (approx signals).</div>`;
  ofRenderLegend();
}

/* ---------- analysis (fetch + all OF strategies) ---------- */
async function ofAnalyze() {
  if (OF.busy) { OF.queued = true; return; }
  const sym = state.cur, tf = state.tf, src = state.curSrc;
  const req = ++OF.req;
  OF.busy = true;
  OF.msg = '';
  const btn = $('ofGo'), old = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '\u23f3 Analyze\u2026'; }
  if (!OF.k || OF.sym !== sym || OF.tf !== tf) ofMsg('Candles load ho rahi hain\u2026');
  try {
    const k = await klFor(src, sym, tf, 1000);
    if (req !== OF.req) return;
    if (!Array.isArray(k) || k.length < 70) throw new Error('Kaafi candles nahi mili');
    if (sym !== state.cur || tf !== state.tf || src !== state.curSrc) { OF.queued = true; return; }
    const D = OHLC(k);
    D.tf = tf; D.sym = sym; D.src = src;
    OF.k = k; OF.D = D; OF.sym = sym; OF.tf = tf; OF.src = src; OF.at = Date.now();
    OF.m = ofMetrics(D);
    OF.levels = ofLevels(D);
    OF.sgn = {};
    OF.rows = OF_STRATS.filter(n => ST[n]).map(name => {
      const sg = run(name, D);
      OF.sgn[name] = sg;
      return { name, now: sg.at(-1), ...bt(sg, D.c) };
    });
    if (!OF.sel || !OF.sgn[OF.sel]) {
      const act = OF.rows.find(r => r.now !== 0);
      const best = OF.rows.slice().sort((a, b) => b.ret - a.ret)[0];
      OF.sel = (act || best || {}).name || null;
    }
    OF.hover = null;
    ofMsg('');
    ofUpdateHeader();
    ofRenderProfile();
    ofRenderStrategies();
    ofRenderSel();
    ofDraw();
  } catch (e) {
    if (req === OF.req) {
      OF.msg = 'Order flow data nahi aaya: ' + ((e && e.message) || 'error');
      ofMsg(OF.msg);
      ofDraw();
    }
  } finally {
    if (req === OF.req) {
      OF.busy = false;
      if (btn) { btn.disabled = false; btn.textContent = old; }
      if (OF.queued) { OF.queued = false; setTimeout(ofAnalyze, 30); }
    }
  }
}

/* live price tick: sirf last candle update karo (strategy signals analyze tak same) */
function ofTick() {
  if (!OF.view || !OF.k || !OF.D || OF.busy) return;
  if (OF.sym !== state.cur || OF.tf !== state.tf || OF.src !== state.curSrc) return;
  const d = PR[state.cur];
  if (!d || !(d.p > 0)) return;
  const now = Date.now();
  if (now - OF.lastTick < 1200) return;
  OF.lastTick = now;
  const n = OF.k.length;
  if (!n) return;
  const last = OF.k[n - 1];
  last[4] = d.p;
  if (d.p > last[2]) last[2] = d.p;
  if (d.p < last[3]) last[3] = d.p;
  OF.D.c[n - 1] = last[4]; OF.D.h[n - 1] = last[2]; OF.D.l[n - 1] = last[3];
  OF.m = ofMetrics(OF.D);
  ofRenderProfile();
  if (OF.mode === 'gchart') ofGcPushTick();
  else ofDraw();
}

function ofAutoRefresh() {
  if (!OF.view || OF.busy || document.hidden) return;
  if (!OF.k || OF.sym !== state.cur || OF.tf !== state.tf || OF.src !== state.curSrc || Date.now() - OF.at > 45000) ofAnalyze();
}

let ofStateTimer = null;
function ofStateChanged() {
  if (!OF.view) return;
  clearTimeout(ofStateTimer);
  ofStateTimer = setTimeout(() => {
    if (!OF.view) return;
    ofSyncControls();
    ofAnalyze();
  }, 150);
}

/* ---------- Order Flow chart (canvas) ---------- */
function ofDraw() {
  const wrap = $('ofChart'), cv = $('ofCanvas');
  if (!wrap || !cv || !OF.view) return;
  /* GoCharting mode: canvas chhupa kar SDK chart dikhao (Simple/Full pehle jaise) */
  if (OF.mode === 'gchart') {
    cv.hidden = true;
    const oh = $('ofOhlc'); if (oh) oh.hidden = true;
    const gc = $('ofGcChart'); if (gc) gc.hidden = false;
    ofGcShow();
    return;
  }
  const gcOff = $('ofGcChart'); if (gcOff) gcOff.hidden = true;
  const gclOff = $('ofGcLoad'); if (gclOff) gclOff.hidden = true;
  cv.hidden = false;
  const W = Math.max(300, wrap.clientWidth || 0), H = Math.max(320, wrap.clientHeight || 0);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const C = (typeof tdcColors === 'function') ? tdcColors() : {
    up: '#3ddc97', dn: '#ff5c7a', txt: '#e6edf7', mut: '#8aa0bf', line: '#1d3557', cy: '#4fd1e8'
  };
  if (!OF.k || !OF.D || !OF.m) {
    g.fillStyle = C.mut; g.font = '12px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(OF.msg || 'Order flow load ho raha hai\u2026', W / 2, H / 2);
    return;
  }
  const data = OF.k, n = data.length, m = OF.m, lv = OF.levels || { list: [] };
  const hasVol = m.hasVol;
  const O = ofActiveOpts();
  const win = Math.min(Math.max(30, OF.win), n), start = n - win;
  const showDelta = !!O.delta, showCvd = !!O.cvd;
  const padL = 8, padR = 74, padT = 24, padB = 22, gap = 8;
  const plotL = padL, plotR = W - padR, plotW = plotR - plotL;
  const totalH = H - padT - padB;
  const deltaH = showDelta ? Math.max(46, Math.round(totalH * 0.16)) : 0;
  const cvdH = showCvd ? Math.max(44, Math.round(totalH * 0.15)) : 0;
  const priceH = Math.max(110, totalH - deltaH - cvdH - (showDelta ? gap : 0) - (showCvd ? gap : 0));
  const priceTop = padT, priceBot = priceTop + priceH;
  const deltaTop = priceBot + (showDelta ? gap : 0), deltaBot = deltaTop + deltaH;
  const cvdTop = showDelta ? deltaBot + (showCvd ? gap : 0) : priceBot + (showCvd ? gap : 0), cvdBot = cvdTop + cvdH;
  const bottom = showCvd ? cvdBot : (showDelta ? deltaBot : priceBot);
  const step = plotW / win;
  const X = i => plotL + (i - start + 0.5) * step;

  /* price range visible window se */
  let lo = Infinity, hi = -Infinity;
  for (let i = start; i < n; i++) { lo = Math.min(lo, data[i][3]); hi = Math.max(hi, data[i][2]); }
  const pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.002 || 1;
  const pMin = lo - pad, pMax = hi + pad;
  const Y = p => priceBot - (p - pMin) / (pMax - pMin) * priceH;

  const pane = (top, bot) => {
    g.fillStyle = 'rgba(8,19,36,.55)'; g.fillRect(plotL, top, plotW, bot - top);
    g.strokeStyle = 'rgba(29,53,87,.55)'; g.lineWidth = 1; g.strokeRect(plotL + .5, top + .5, plotW - 1, bot - top - 1);
  };
  pane(priceTop, priceBot);
  if (showDelta) pane(deltaTop, deltaBot);
  if (showCvd) pane(cvdTop, cvdBot);

  /* price grid + right axis */
  g.font = '10px "JetBrains Mono", monospace'; g.textBaseline = 'middle';
  for (let k = 0; k <= 4; k++) {
    const y = priceTop + priceH * k / 4;
    g.strokeStyle = 'rgba(29,53,87,.45)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(plotL, y + .5); g.lineTo(plotR, y + .5); g.stroke();
    const v = pMax - (pMax - pMin) * k / 4;
    g.fillStyle = C.mut; g.textAlign = 'left';
    g.fillText(tdcFmtAxis(v), plotR + 6, y);
  }
  /* time grid + labels */
  const tSteps = Math.max(1, Math.min(5, Math.floor(plotW / 120)));
  g.textAlign = 'center'; g.fillStyle = C.mut;
  for (let k = 0; k <= tSteps; k++) {
    const i = Math.round(start + (n - 1 - start) * k / tSteps);
    const x = X(i);
    g.strokeStyle = 'rgba(29,53,87,.22)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x + .5, priceTop); g.lineTo(x + .5, bottom); g.stroke();
    const txt = tdcFmtTime(data[i][0], OF.tf), tw2 = g.measureText(txt).width;
    const lx = Math.max(tw2 / 2 + 4, Math.min(plotR - tw2 / 2 - 2, x));
    g.fillStyle = C.mut; g.textAlign = 'center';
    g.fillText(txt, lx, bottom + 11);
  }

  /* levels */
  if (O.levels) {
    lv.list.forEach(L => {
      if (!(L.v >= pMin && L.v <= pMax)) return;
      const y = Y(L.v);
      g.strokeStyle = L.color; g.globalAlpha = .6; g.setLineDash(L.dash || [4, 4]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(plotL, y + .5); g.lineTo(plotR, y + .5); g.stroke();
      g.setLineDash([]); g.globalAlpha = 1;
      g.font = 'bold 9px "JetBrains Mono", monospace'; g.fillStyle = L.color; g.textAlign = 'left'; g.textBaseline = 'bottom';
      const ly = Math.max(priceTop + 20, y - 2);
      g.fillText(`${L.label} ${tdcFmtAxis(L.v)}`, plotL + 4, ly);
    });
  }

  /* EMA 20 / 50 */
  if (O.ema) {
    const closes = data.map(r => r[4]);
    const drawEma = (per, col) => {
      const e = ema(closes, per);
      g.beginPath(); let started = false;
      for (let i = start; i < n; i++) {
        const v = e[i]; if (!Number.isFinite(v)) continue;
        const x = X(i), y = Y(v);
        if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y);
      }
      g.strokeStyle = col; g.lineWidth = 1.3; g.globalAlpha = .88; g.stroke(); g.globalAlpha = 1;
    };
    drawEma(20, '#63b3ff'); drawEma(50, '#d08bff');
    g.font = '9px "JetBrains Mono", monospace'; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillStyle = '#63b3ff'; g.fillText('EMA20', plotL + 4, priceTop + 4);
    g.fillStyle = '#d08bff'; g.fillText('EMA50', plotL + 44, priceTop + 4);
  }

  /* selected strategy position shading (candles ke peeche) */
  const sg = (O.signals && OF.sel && OF.sgn[OF.sel]) ? OF.sgn[OF.sel] : null;
  if (sg) {
    for (let i = start; i < n; i++) {
      const p = sg[i] || 0;
      if (!p) continue;
      const x0 = plotL + (i - start) * step;
      g.fillStyle = p > 0 ? 'rgba(61,220,151,.06)' : 'rgba(255,92,122,.06)';
      g.fillRect(x0, priceTop + 1, step, priceH - 2);
    }
  }

  /* candles */
  const cw = Math.max(1.2, Math.min(10, step * 0.62));
  for (let i = start; i < n; i++) {
    const r = data[i], up = r[4] >= r[1], col = up ? C.up : C.dn, x = X(i);
    g.strokeStyle = col; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, Y(r[2])); g.lineTo(x, Y(r[3])); g.stroke();
    const yO = Y(r[1]), yC = Y(r[4]);
    g.fillStyle = col;
    g.fillRect(x - cw / 2, Math.min(yO, yC), cw, Math.max(1, Math.abs(yC - yO)));
  }

  /* last price */
  const lastRow = data[n - 1], lastCol = lastRow[4] >= lastRow[1] ? C.up : C.dn;
  const ly = Y(lastRow[4]);
  if (ly >= priceTop && ly <= priceBot) {
    g.strokeStyle = lastCol; g.setLineDash([4, 4]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(plotL, ly + .5); g.lineTo(plotR, ly + .5); g.stroke();
    g.setLineDash([]);
    const tag = tdcFmtAxis(lastRow[4]);
    g.font = 'bold 10px "JetBrains Mono", monospace';
    const tw = g.measureText(tag).width + 10;
    g.fillStyle = lastCol; g.fillRect(plotR + 2, ly - 8, Math.max(tw, padR - 10), 16);
    g.fillStyle = '#04121f'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(tag, plotR + 6, ly);
  }

  /* absorption markers (amber diamond) */
  if (O.absorb) {
    for (let i = start; i < n; i++) {
      if (!m.absNeg[i] && !m.absPos[i]) continue;
      const x = X(i);
      const y = m.absNeg[i]
        ? Math.min(priceBot - 6, Y(data[i][3]) + 6)
        : Math.max(priceTop + 6, Y(data[i][2]) - 6);
      g.fillStyle = '#ffc857'; g.strokeStyle = '#081324'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y - 3.2); g.lineTo(x + 3.2, y); g.lineTo(x, y + 3.2); g.lineTo(x - 3.2, y); g.closePath();
      g.fill(); g.stroke();
    }
  }

  /* selected strategy entry/exit markers */
  if (sg) {
    for (let i = Math.max(1, start); i < n; i++) {
      const cur = sg[i] || 0, prev = sg[i - 1] || 0;
      if (cur === prev) continue;
      const x = X(i);
      if (cur > 0) {
        const y = Math.min(priceBot - 13, Y(data[i][3]) + 13);
        g.fillStyle = C.up; g.strokeStyle = '#04121f'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 5, y + 3); g.lineTo(x - 5, y + 3); g.closePath();
        g.fill(); g.stroke();
      } else if (cur < 0) {
        const y = Math.max(priceTop + 13, Y(data[i][2]) - 13);
        g.fillStyle = C.dn; g.strokeStyle = '#04121f'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y + 5); g.lineTo(x + 5, y - 3); g.lineTo(x - 5, y - 3); g.closePath();
        g.fill(); g.stroke();
      } else {
        const y = Y(data[i][4]);
        g.fillStyle = '#9fb3c8'; g.strokeStyle = '#081324'; g.lineWidth = 1;
        g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill(); g.stroke();
      }
    }
  }

  /* delta proxy histogram */
  if (showDelta) {
    g.fillStyle = '#ffc857'; g.font = '9px "JetBrains Mono", monospace'; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText('\u0394 proxy (approx)', plotL + 4, deltaTop + 3);
    const zeroY = deltaTop + deltaH / 2;
    g.strokeStyle = 'rgba(138,160,191,.45)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(plotL, zeroY + .5); g.lineTo(plotR, zeroY + .5); g.stroke();
    let dmax = 0;
    for (let i = start; i < n; i++) dmax = Math.max(dmax, Math.abs(m.delta[i] || 0));
    dmax = dmax || 1;
    const half = deltaH / 2 - 5;
    for (let i = start; i < n; i++) {
      const d = m.delta[i] || 0, h = d / dmax * half;
      if (Math.abs(h) < 0.5) continue;
      const x = X(i), bw = Math.max(1, step * 0.55);
      g.fillStyle = d >= 0 ? 'rgba(61,220,151,.82)' : 'rgba(255,92,122,.82)';
      g.fillRect(x - bw / 2, d >= 0 ? zeroY - h : zeroY, bw, Math.abs(h));
      if (m.absNeg[i] || m.absPos[i]) {
        g.strokeStyle = '#ffc857'; g.lineWidth = 1;
        g.strokeRect(x - bw / 2 - .5, (d >= 0 ? zeroY - h : zeroY) - .5, bw + 1, Math.abs(h) + 1);
      }
    }
    g.fillStyle = C.mut; g.font = '8.5px "JetBrains Mono", monospace'; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText(ofFmtDelta(dmax, hasVol), plotR + 6, deltaTop + 4);
    g.textBaseline = 'bottom';
    g.fillText(ofFmtDelta(-dmax, hasVol), plotR + 6, deltaBot - 3);
  }

  /* CVD proxy + volume */
  if (showCvd) {
    g.fillStyle = '#4fd1e8'; g.font = '9px "JetBrains Mono", monospace'; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText(hasVol ? 'CVD proxy + Volume' : 'CVD proxy (CLV cum \u00b7 no volume)', plotL + 4, cvdTop + 3);
    const base = m.cvd[Math.max(0, start - 1)] || 0;
    if (hasVol) {
      let vmax = 0;
      for (let i = start; i < n; i++) vmax = Math.max(vmax, data[i][5] || 0);
      vmax = vmax || 1;
      for (let i = start; i < n; i++) {
        const vol = data[i][5] || 0;
        if (!(vol > 0)) continue;
        const h = (vol / vmax) * (cvdH - 8), x = X(i), bw = Math.max(1, step * 0.55);
        g.fillStyle = (m.delta[i] || 0) >= 0 ? 'rgba(61,220,151,.20)' : 'rgba(255,92,122,.20)';
        g.fillRect(x - bw / 2, cvdBot - 2 - h, bw, h);
      }
    }
    const vals = []; let cmin = Infinity, cmax = -Infinity;
    for (let i = start; i < n; i++) {
      const v = m.cvd[i] - base;
      vals.push(v); cmin = Math.min(cmin, v); cmax = Math.max(cmax, v);
    }
    const cpad = (cmax - cmin) * 0.12 || Math.abs(cmax) * 0.1 || 1;
    const cMin = cmin - cpad, cMax = cmax + cpad;
    const CY = v => cvdBot - 4 - (v - cMin) / (cMax - cMin) * (cvdH - 10);
    if (0 >= cMin && 0 <= cMax) {
      g.strokeStyle = 'rgba(138,160,191,.3)'; g.setLineDash([3, 3]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(plotL, CY(0) + .5); g.lineTo(plotR, CY(0) + .5); g.stroke();
      g.setLineDash([]);
    }
    g.beginPath();
    for (let q = 0; q < vals.length; q++) {
      const i = start + q, x = X(i), y = CY(vals[q]);
      if (q === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.strokeStyle = '#4fd1e8'; g.lineWidth = 1.6; g.lineJoin = 'round'; g.stroke();
  }

  /* crosshair + hover readout */
  const o = $('ofOhlc');
  if (OF.hover != null && OF.hover >= start && OF.hover < n) {
    const i = OF.hover, x = X(i), y = Y(data[i][4]);
    g.strokeStyle = 'rgba(159,179,200,.55)'; g.setLineDash([3, 3]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(x + .5, priceTop); g.lineTo(x + .5, bottom); g.stroke();
    g.beginPath(); g.moveTo(plotL, y + .5); g.lineTo(plotR, y + .5); g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#9fb3c8'; g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill();
    if (o) {
      const r = data[i], up = r[4] >= r[1];
      const sgv = sg ? (sg[i] || 0) : null;
      const sigTxt = sgv == null ? '' : ` \u00b7 Signal ${sgv > 0 ? 'LONG' : sgv < 0 ? 'SHORT' : 'flat'}`;
      o.hidden = false;
      o.className = 'tdcohlc ' + (up ? 'up' : 'dn');
      if (OF.mode === 'simple') {
        o.textContent = `${tdcFmtTime(r[0], OF.tf)}  O ${fmtPrice(r[1])}  H ${fmtPrice(r[2])}  L ${fmtPrice(r[3])}  C ${fmtPrice(r[4])}  \u0394 ${ofFmtDelta(m.delta[i], hasVol)}${sigTxt}`;
      } else {
        const tag = ofTag(m, i);
        const base = m.cvd[Math.max(0, start - 1)] || 0;
        o.textContent = `${tdcFmtTime(r[0], OF.tf)}  O ${fmtPrice(r[1])}  H ${fmtPrice(r[2])}  L ${fmtPrice(r[3])}  C ${fmtPrice(r[4])}  Vol ${hasVol ? fmtQty(r[5] || 0) : 'n/a'}  \u0394 ${ofFmtDelta(m.delta[i], hasVol)}  CVD ${ofFmtDelta(m.cvd[i] - base, hasVol)}  \u00b7 ${tag.short}${sigTxt}`;
      }
    }
  } else if (o) o.hidden = true;

  OF.layout = { start, win, step, plotL, plotR, priceTop, priceBot, bottom, n };
}

/* ---------- GoCharting SDK chart (Order Flow ka teesra chart mode) ----------
   GoCharting ka professional chart SDK (UMD bundle, demo license key) hamare
   hi /api/candles data se feed hota hai — wahi OHLCV jo Simple/Full chart me
   dikhta hai. Indicators / drawings / chart types SDK ke toolbar se milte hain.
   NOTE: SDK script internet se gocharting.com se aata hai (pehli baar ~4 MB)
   aur demo key sirf evaluation ke liye hai — production ke liye GoCharting
   license chahiye. Load/init fail ho to Simple/Full chart pehle jaise chalte hain. */
const OF_GC_SDK = 'https://gocharting.com/sdk/library/demo-550e8400-e29b-41d4-a716-446655440000/index.umd.js';
const OF_GC_LICENSE = 'demo-550e8400-e29b-41d4-a716-446655440000';
const OF_GC_TF = { '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1d': '1D' };
const OF_GC_EXCLUDE = ['ACC', 'CHAIKINMFI', 'CHAIKINVOLATILITY', 'COPPOCK', 'EOM', 'FORCEINDEX', 'KLINGER', 'KST',
  'MFI', 'ONBALANCEVOLUME', 'ROC', 'SMA', 'TWIGGSMONEYFLOW', 'VOLUMEUNDERLAY', 'VWAP', 'VWMA', 'WMFI', 'OI',
  'SANBAND', 'TRADEVOLUMEINDEX', 'VOLUMEOSCILLATOR', 'VOLUMEROC'];
const OF_GC = {
  key: '', loading: false, ready: false, error: '',
  chart: null, wrapper: null, subs: {}, scriptP: null, timer: null
};

function ofGcOverlay(text, isErr) {
  const ov = $('ofGcLoad');
  if (!ov) return;
  if (!text) { ov.hidden = true; ov.textContent = ''; return; }
  ov.hidden = false;
  ov.className = 'ofgc-load' + (isErr ? ' err' : '');
  ov.textContent = text;
}

function ofGcDestroy() {
  OF_GC.subs = {};
  clearTimeout(OF_GC.timer);
  const chart = OF_GC.chart, wrap = OF_GC.wrapper;
  OF_GC.chart = null; OF_GC.wrapper = null; OF_GC.ready = false;
  try { if (chart && typeof chart.destroy === 'function') chart.destroy(); } catch (e) { /* ignore */ }
  try { if (wrap && wrap !== chart && typeof wrap.destroy === 'function') wrap.destroy(); } catch (e) { /* ignore */ }
  const box = $('ofGcChart');
  if (box) {
    try {
      if (window.GoChartingSDK && window.GoChartingSDK.ReactDOM && typeof window.GoChartingSDK.ReactDOM.unmountComponentAtNode === 'function')
        window.GoChartingSDK.ReactDOM.unmountComponentAtNode(box);
    } catch (e) { /* ignore */ }
    box.innerHTML = '';
  }
}

function ofGcFail(msg) {
  clearTimeout(OF_GC.timer);
  OF_GC.loading = false; OF_GC.ready = false;
  OF_GC.error = msg || 'GoCharting error';
  const box = $('ofGcChart');
  if (box) { try { box.innerHTML = ''; } catch (e) { /* ignore */ } }
  ofGcOverlay('\u26a0 ' + OF_GC.error + ' \u2014 Simple ya Full view use karo (ya GoCharting / \ud83d\udd04 Analyze dobara dabao).', true);
  ofRenderLegend();
}

function ofGcLoadSdk() {
  if (window.GoChartingSDK && typeof window.GoChartingSDK.createChart === 'function') return Promise.resolve();
  if (OF_GC.scriptP) return OF_GC.scriptP;
  OF_GC.scriptP = new Promise((resolve, reject) => {
    try { window.passiveeventlisteners = false; } catch (e) { /* ignore */ }
    const s = document.createElement('script');
    s.src = OF_GC_SDK; s.async = true;
    s.setAttribute('data-gc-sdk', '1');
    s.onload = () => {
      if (window.GoChartingSDK && typeof window.GoChartingSDK.createChart === 'function') resolve();
      else reject(new Error('GoCharting SDK load hua par createChart nahi mila'));
    };
    s.onerror = () => reject(new Error('GoCharting SDK load nahi hua (internet ya CDN block check karo)'));
    document.head.appendChild(s);
  }).catch(e => { OF_GC.scriptP = null; throw e; });
  return OF_GC.scriptP;
}

/* Symbol info jo SDK ko resolveSymbol me milta hai (hamara hi current symbol) */
function ofGcSymbolInfo() {
  const sym = OF.sym || state.cur || 'SYMBOL';
  const src = OF.src || state.curSrc || 'delta';
  const india = src === 'in' || src === 'angel';
  const exchange = src === 'delta' ? 'DELTA' : src === 'fx' ? 'FX' : 'NSE';
  const session = india ? '0915-1530' : '24x7';
  const zone = india ? 'Asia/Kolkata' : 'Etc/UTC';
  const segment = india ? 'EQUITY' : src === 'fx' ? 'FOREX' : 'FUTURE';
  const full = exchange + ':' + segment + ':' + String(sym).replace(/\s+/g, '_');
  return {
    symbol: sym, ticker: sym, name: sym, full_name: full,
    description: sym + ' \u00b7 ' + (OF.tf || state.tf) + ' \u00b7 ' + srcLabel(src),
    exchange, segment, type: src === 'fx' ? 'forex' : india ? 'stock' : 'crypto',
    session, session_label: session, timezone: zone,
    has_intraday: true, has_daily: true, has_weekly_and_monthly: false,
    intraday_multipliers: ['5', '15', '30', '60', '240'],
    supported_resolutions: ['5', '15', '30', '60', '240', '1D'],
    volume_precision: 2, data_status: 'streaming',
    tick_size: 0.01, max_tick_precision: 4, quote_currency: india ? 'INR' : 'USD',
    exchange_info: {
      name: exchange.toLowerCase(), code: exchange, country_cd: india ? 'IN' : 'US', zone,
      has_unique_trade_id: true, holidays: null,
      hours: Array.from({ length: 7 }, () => ({ open: true })),
      contains_ambiguous_symbols: false,
      valid_intervals: ['5m', '15m', '30m', '1h', '4h', '1D']
    }
  };
}

/* SDK resolution (string ya object) -> hamara TF ('5m'..'1d'); unknown par null */
function ofGcTfFromResolution(res) {
  if (res && typeof res === 'object') {
    const a = res.scale, b = res.units;
    const num = typeof a === 'number' ? a : (typeof b === 'number' ? b : NaN);
    const unit = String(typeof a === 'string' ? a : (typeof b === 'string' ? b : '')).toLowerCase();
    if (unit.indexOf('min') === 0) return num === 5 ? '5m' : num === 15 ? '15m' : num === 30 ? '30m' : (num === 60 ? '1h' : null);
    if (unit.indexOf('hour') === 0) return num === 1 ? '1h' : num === 4 ? '4h' : null;
    if (unit.indexOf('day') === 0) return num === 1 ? '1d' : null;
    return null;
  }
  const s = String(res == null ? '' : res).trim().toLowerCase();
  const map = { '5': '5m', '5m': '5m', '15': '15m', '15m': '15m', '30': '30m', '30m': '30m', '60': '1h', '1h': '1h', '240': '4h', '4h': '4h', '1d': '1d', 'd': '1d' };
  return map[s] || null;
}

/* hamare candles ([ms, o, h, l, c, v]) -> SDK ka UDF response (time seconds me) */
function ofGcBarsResult(k, firstDataRequest, from, to) {
  const toSec = v => {
    if (v == null) return null;
    let ms;
    if (v instanceof Date) ms = v.getTime();
    else if (typeof v === 'number') ms = v > 1e12 ? v : v * 1000;
    else { const n = Date.parse(v); ms = Number.isFinite(n) ? n : NaN; }
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
  };
  const a = firstDataRequest ? null : toSec(from), b = firstDataRequest ? null : toSec(to);
  const t = [], o = [], h = [], l = [], c = [], v = [];
  const seen = new Set();
  for (const r of k) {
    const ts = Math.floor((+r[0]) / 1000);
    if (!Number.isFinite(ts) || seen.has(ts)) continue;
    if (a != null && ts < a) continue;
    if (b != null && ts > b) continue;
    const oo = +r[1], hh = +r[2], ll = +r[3], cc = +r[4], vv = +r[5] || 0;
    if (![oo, hh, ll, cc].every(Number.isFinite)) continue;
    seen.add(ts); t.push(ts); o.push(oo); h.push(hh); l.push(ll); c.push(cc); v.push(vv);
  }
  if (!t.length) return { s: 'no_data', nextTime: null };
  return { s: 'ok', t, o, h, l, c, v };
}

/* GoCharting SDK ko hamara datafeed: current symbol ka OHLCV /api/candles se */
const ofGcDatafeed = {
  resolveSymbol(symbolName, onResolve, onError) {
    try { onResolve(ofGcSymbolInfo()); }
    catch (e) { try { onError('Symbol resolve fail: ' + ((e && e.message) || e)); } catch (e2) { /* ignore */ } }
  },
  searchSymbols(userInput, exchange, symbolType, onResult) {
    try {
      const info = ofGcSymbolInfo();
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
      const tf = ofGcTfFromResolution(resolution);
      let k = null;
      if (tf && tf === OF.tf && OF.k && OF.k.length) k = OF.k;
      else if (tf && OF.sym) k = await klFor(OF.src || state.curSrc, OF.sym, tf, 1000);
      if (!k || !k.length) return { s: 'no_data', nextTime: null };
      return ofGcBarsResult(k, !!pp.firstDataRequest, pp.from, pp.to);
    } catch (e) {
      return { s: 'error', errmsg: 'Candles fetch nahi hui: ' + ((e && e.message) || e) };
    }
  },
  subscribeBars(symbolInfo, resolution, onRealtimeCallback, subscriberUID) {
    if (typeof onRealtimeCallback === 'function') OF_GC.subs[subscriberUID] = onRealtimeCallback;
  },
  unsubscribeBars(subscriberUID) { delete OF_GC.subs[subscriberUID]; }
};

/* live price tick -> SDK ko last candle ka update (bar format) */
function ofGcPushTick() {
  if (OF.mode !== 'gchart' || !OF_GC.ready || !OF.k || !OF.k.length) return;
  const r = OF.k[OF.k.length - 1];
  const bar = { time: Math.floor(r[0] / 1000), open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] || 0 };
  Object.keys(OF_GC.subs).forEach(uid => {
    try { OF_GC.subs[uid](bar); } catch (e) { /* ignore */ }
  });
}

function ofGcCreate(key) {
  const box = $('ofGcChart');
  const SDK = window.GoChartingSDK;
  if (!box || !SDK || typeof SDK.createChart !== 'function') { ofGcFail('GoCharting SDK createChart nahi mila'); return; }
  ofGcDestroy();
  ofGcOverlay('GoCharting chart render ho raha hai\u2026');
  const info = ofGcSymbolInfo();
  const cfg = {
    symbol: info.full_name,
    interval: OF_GC_TF[OF.tf] || '1h',
    datafeed: ofGcDatafeed,
    licenseKey: OF_GC_LICENSE,
    theme: 'dark',
    debugLog: false,
    autoSave: false,   /* SDK sessionStorage layout restore band — warna purana interval/symbol override karta hai */
    exclude: { indicators: OF_GC_EXCLUDE },
    appCallback: () => {},
    onReady: (chart) => {
      clearTimeout(OF_GC.timer);
      if (OF_GC.key !== key || OF.mode !== 'gchart') {
        try { if (chart && typeof chart.destroy === 'function') chart.destroy(); } catch (e) { /* ignore */ }
        if (OF_GC.key === key) { OF_GC.loading = false; OF_GC.key = ''; }
        return;
      }
      OF_GC.chart = chart; OF_GC.ready = true; OF_GC.loading = false; OF_GC.error = '';
      ofGcOverlay('');
      ofRenderLegend();
    },
    onError: (err) => {
      if (OF_GC.key !== key) return;
      ofGcFail('GoCharting chart error: ' + (typeof err === 'string' ? err : ((err && err.message) || 'unknown')));
    }
  };
  try {
    OF_GC.wrapper = SDK.createChart('#ofGcChart', cfg);
  } catch (e) {
    ofGcFail('GoCharting init fail: ' + ((e && e.message) || e));
    return;
  }
  OF_GC.timer = setTimeout(() => {
    if (OF_GC.key === key && !OF_GC.ready && !OF_GC.error) ofGcFail('GoCharting chart ready nahi hua (timeout)');
  }, 20000);
}

/* GoCharting mode ka controller: data/symbol/timeframe badle to SDK chart dobara banao */
function ofGcShow() {
  if (OF.mode !== 'gchart' || !OF.view) return;
  const box = $('ofGcChart');
  if (!box) return;
  if (!OF.k || !OF.D || !OF.k.length) {
    if (OF_GC.key) { ofGcDestroy(); OF_GC.key = ''; OF_GC.loading = false; OF_GC.error = ''; ofRenderLegend(); }
    ofGcOverlay(OF.msg || 'Order flow data load ho raha hai\u2026');
    return;
  }
  const first = OF.k[0], last = OF.k[OF.k.length - 1];
  const key = [OF.sym, OF.tf, OF.src, OF.k.length, first[0], last[0]].join('|');
  if (OF_GC.key === key && (OF_GC.ready || OF_GC.loading)) { if (OF_GC.ready) ofGcOverlay(''); return; }
  OF_GC.key = key;
  OF_GC.error = '';
  OF_GC.loading = true;
  ofGcOverlay('GoCharting chart load ho raha hai\u2026 (SDK pehli baar internet se aata hai)');
  ofRenderLegend();
  ofGcLoadSdk().then(() => {
    if (OF.mode !== 'gchart' || !OF.view || OF_GC.key !== key) {
      if (OF_GC.key === key) { OF_GC.loading = false; OF_GC.key = ''; }
      return;
    }
    ofGcCreate(key);
  }).catch(err => {
    if (OF_GC.key !== key) return;
    ofGcFail((err && err.message) || 'GoCharting SDK load nahi hua');
  });
}

/* ---------- view switch ---------- */
function showView(view, silent) {
  const of = view === 'orderflow';
  const main = document.querySelector('main');
  if (main) main.classList.toggle('of-mode', of);
  const sec = $('ofView');
  if (sec) sec.hidden = !of;
  document.querySelectorAll('#viewTabs [data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === (of ? 'orderflow' : 'deck')));
  OF.view = of;
  if (!silent) store.set('td2_view', of ? 'orderflow' : 'deck');
  if (of) {
    /* main deck ka GoCharting chart band karo (hidden container me zero-size render na ho) */
    if (typeof mgcSuspend === 'function') mgcSuspend();
    ofSyncControls();
    if (!silent) window.scrollTo({ top: 0, behavior: 'auto' });
    ofAnalyze();
  } else if (!silent) {
    try { chartKey = ''; } catch (e) { /* ignore */ }
    if (typeof mgcReset === 'function') mgcReset();
    if (typeof renderChart === 'function') renderChart();
    if (typeof tdcDraw === 'function' && typeof tdcMode === 'function' && tdcMode()) tdcDraw();
  }
}

/* ---------- wiring ---------- */
function ofBindCanvas() {
  const cv = $('ofCanvas');
  if (!cv || OF.bound) return;
  OF.bound = true;
  cv.addEventListener('pointermove', e => {
    const L = OF.layout;
    if (!L) return;
    const rect = cv.getBoundingClientRect();
    const q = Math.floor((e.clientX - rect.left - L.plotL) / L.step);
    const i = L.start + q;
    OF.hover = (q >= 0 && i >= L.start && i < L.n) ? i : null;
    ofDraw();
  });
  cv.addEventListener('pointerleave', () => { OF.hover = null; ofDraw(); });
  window.addEventListener('resize', () => { if (OF.view) ofDraw(); });
}

function bindOrderFlow() {
  const symSel = $('ofSym');
  if (symSel) {
    let html = '';
    Object.keys(L).forEach(g => {
      html += `<optgroup label="${esc(g)}">` + L[g].map(([n]) => `<option value="${esc(n)}">${esc(n)}</option>`).join('') + '</optgroup>';
    });
    symSel.innerHTML = html;
    symSel.value = state.cur;
    symSel.addEventListener('change', () => { if (SYM[symSel.value]) pick(symSel.value); });
  }
  const tfBox = $('ofTf');
  if (tfBox) {
    tfBox.innerHTML = TF.map(t => `<button type="button" class="chip" data-oftf="${t}">${t}</button>`).join('');
    tfBox.addEventListener('click', e => {
      const b = e.target.closest('[data-oftf]');
      if (b && b.dataset.oftf !== state.tf) setTf(b.dataset.oftf);
    });
  }
  const modeBox = $('ofMode');
  if (modeBox) modeBox.addEventListener('click', e => {
    const b = e.target.closest('[data-ofmode]');
    if (!b) return;
    const m = ['simple', 'full', 'gchart'].includes(b.dataset.ofmode) ? b.dataset.ofmode : 'simple';
    if (m === OF.mode && !(m === 'gchart' && OF_GC.error)) return;
    OF.mode = m;
    store.set('td2_ofmode', OF.mode);
    ofSyncChips(); ofDraw();
  });
  const opts = $('ofOpts');
  if (opts) opts.addEventListener('click', e => {
    const b = e.target.closest('[data-ofopt]');
    if (!b) return;
    const k = b.dataset.ofopt;
    OF.opts[k] = !OF.opts[k];
    store.set('td2_ofopts', OF.opts);
    ofSyncChips(); ofDraw();
  });
  const wins = $('ofWins');
  if (wins) wins.addEventListener('click', e => {
    const b = e.target.closest('[data-ofwin]');
    if (!b) return;
    OF.win = +b.dataset.ofwin;
    store.set('td2_ofwin', OF.win);
    ofSyncChips(); ofDraw();
  });
  const go = $('ofGo');
  if (go) go.addEventListener('click', () => ofAnalyze());
  const tabs = $('viewTabs');
  if (tabs) tabs.addEventListener('click', e => {
    const b = e.target.closest('[data-view]');
    if (b) showView(b.dataset.view);
  });
  const out = $('ofStratOut');
  if (out) out.addEventListener('click', e => {
    const tr = e.target.closest('[data-ofstrat]');
    if (!tr) return;
    OF.sel = tr.dataset.ofstrat;
    ofRenderStrategies(); ofRenderSel(); ofDraw();
  });
  ofBindCanvas();
  ofSyncChips();
  ofSyncControls();
  const saved = store.get('td2_view', 'deck');
  showView(saved === 'orderflow' ? 'orderflow' : 'deck', true);
}
