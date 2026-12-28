/* ==========================================================================
   Trading Command Deck - dashboard panels:
   prices, watchlist, chart, AI signal, multi-timeframe, sessions, strategy lab
   ========================================================================== */

let PR = {};
let liveFails = 0, offlineToast = false;
let rkPending = false;            // risk calculator waits for first live price

/* ---------- header clock ---------- */
function tickClock() {
  const d = new Date();
  const date = d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' });
  const time = d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  });
  $('clock').textContent = `${date} \u00b7 ${time} IST`;
}

/* ---------- ticker tape ---------- */
function buildTicker() {
  const one = ALL.map(n => `<span data-tk="${esc(n)}">${esc(n)} <b class="mut">\u2014</b></span>`).join('');
  $('tp').innerHTML = one + one;
  $('tp').style.animationDuration = Math.max(40, ALL.length * 5.5) + 's';
}
function paintTicker() {
  document.querySelectorAll('#tp [data-tk]').forEach(el => {
    const d = PR[el.dataset.tk];
    if (!d) return;
    const b = el.querySelector('b');
    if (!b) return;
    b.className = d.ch >= 0 ? 'up' : 'dn';
    b.textContent = `${fmtCurPrice(el.dataset.tk, d.p)} ${d.ch >= 0 ? '\u25b2' : '\u25bc'}${Math.abs(d.ch).toFixed(2)}%`;
  });
}

/* ---------- live prices ---------- */
function setLive(on) {
  $('livePill').classList.toggle('off', !on);
  $('st').textContent = on ? 'LIVE' : 'OFFLINE';
}
let pollBusy = false;
async function poll() {
  if (document.hidden || pollBusy) return;
  pollBusy = true;
  try {
    const r = await fetch('/api/prices', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    if (!d || typeof d !== 'object' || d.error) throw new Error((d && d.error) || 'Prices galat aaye');
    const flash = {};
    for (const n in d) {
      if (PR[n] && d[n].p !== PR[n].p) flash[n] = d[n].p - PR[n].p;
    }
    PR = d; liveFails = 0; offlineToast = false;
    setLive(true);
    paint(flash); paintTicker();
    if (typeof checkAlerts === 'function') checkAlerts();
    onPricesUpdated();
  } catch (e) {
    if (++liveFails >= 2) {
      setLive(false);
      if (!offlineToast) {
        offlineToast = true;
        toast('Server se connection nahi aa raha. run.bat wali window check karein.', 'err', 6000);
      }
    }
  } finally {
    pollBusy = false;
  }
}
function onPricesUpdated() {
  const d = PR[state.cur];
  if (!d) return;
  $('rkEntryHint').textContent = 'Live: ' + fmtCurPrice(state.cur, d.p);
  if (rkPending) {
    $('rkEntry').value = +d.p.toFixed(6);
    rkPending = false;
    if (typeof rkCalc === 'function') rkCalc();
  }
  if (typeof syncAlertPricePlaceholder === 'function') syncAlertPricePlaceholder();
  if (typeof ppMark === 'function') ppMark();
  if (typeof tdChartTick === 'function') tdChartTick();
  if (typeof ofTick === 'function') ofTick();
  if (!$('jnEntry').value && document.activeElement !== $('jnEntry')) $('jnEntry').value = +d.p.toFixed(6);
}

/* ---------- watchlist + sparklines ---------- */
function renderTabs() {
  $('tabs').innerHTML = Object.keys(L).map(k =>
    `<button class="${k === state.tab ? 'on' : ''}" data-tab="${k}">${k}</button>`).join('');
  renderList();
}
function renderList() {
  $('list').innerHTML = L[state.tab].map(([n]) => `
    <div class="row ${n === state.cur ? 'sel' : ''}" data-sym="${esc(n)}">
      <div class="rtop"><span class="rn">${esc(n)}</span><span class="rp mono mut">\u2026</span></div>
      <canvas class="spk" width="224" height="40" aria-hidden="true"></canvas>
    </div>`).join('');
  $('wlCount').textContent = L[state.tab].length + ' symbols';
  paint();
  loadSparklines();
}
function paint(flash) {
  document.querySelectorAll('#list .row').forEach(row => {
    const n = row.dataset.sym, d = PR[n];
    if (!d) return;
    const el = row.querySelector('.rp');
    if (!el) return;
    el.className = 'rp mono ' + (d.ch >= 0 ? 'up' : 'dn');
    el.textContent = `${fmtCurPrice(n, d.p)} ${d.ch >= 0 ? '\u25b2' : '\u25bc'}${Math.abs(d.ch).toFixed(2)}%`;
    if (flash && flash[n]) {
      el.classList.remove('fu', 'fd');
      void el.offsetWidth;
      el.classList.add(flash[n] > 0 ? 'fu' : 'fd');
    }
  });
}
const sparkCache = {};
let sparkToken = 0;
async function loadSparklines() {
  const token = ++sparkToken;
  const items = L[state.tab];
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const [n, , src] = items[next++];
      if (token !== sparkToken) return;
      const c = sparkCache[n];
      if (c && Date.now() - c.t < 180000) { if (token === sparkToken) drawSpark(n, c.data); continue; }
      try {
        const r = await fetch(`/api/candles?src=${src}&sym=${encodeURIComponent(n)}&tf=1h&limit=48`);
        const j = await r.json();
        if (token !== sparkToken) return;
        if (Array.isArray(j) && j.length > 2) {
          const data = j.map(x => x[4]);
          sparkCache[n] = { t: Date.now(), data };
          drawSpark(n, data);
        }
      } catch (e) { /* sparkline optional */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, items.length) }, worker));
}
function drawSpark(name, data) {
  const row = document.querySelector(`#list .row[data-sym="${CSS.escape(name)}"]`);
  if (!row) return;
  const cv = row.querySelector('canvas');
  if (!cv || data.length < 2) return;
  const ctx = cv.getContext('2d');
  const w = cv.width, h = cv.height;
  ctx.clearRect(0, 0, w, h);
  const lo = Math.min(...data), hi = Math.max(...data), span = (hi - lo) || 1;
  const X = i => i / (data.length - 1) * (w - 4) + 2, Y = v => h - 3 - ((v - lo) / span) * (h - 6);
  const up = data[data.length - 1] >= data[0];
  ctx.beginPath();
  data.forEach((v, i) => i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v)));
  ctx.strokeStyle = up ? '#3ddc97' : '#ff5c7a';
  ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.lineTo(X(data.length - 1), h); ctx.lineTo(X(0), h); ctx.closePath();
  ctx.fillStyle = up ? 'rgba(61,220,151,.13)' : 'rgba(255,92,122,.13)';
  ctx.fill();
}

/* ---------- TradingView chart + studies ---------- */
const STUDY_DEFS = [
  ['ema', 'EMA 20/50', [
    { id: 'MAExp@tv-basicstudies', inputs: { length: 20 } },
    { id: 'MAExp@tv-basicstudies', inputs: { length: 50 } }
  ]],
  ['ema60260', 'EMA 60/260', [
    { id: 'MAExp@tv-basicstudies', inputs: { length: 60 } },
    { id: 'MAExp@tv-basicstudies', inputs: { length: 260 } }
  ]],
  ['bb', 'Bollinger', ['BB@tv-basicstudies']],
  ['rsi', 'RSI', ['RSI@tv-basicstudies']],
  ['macd', 'MACD', ['MACD@tv-basicstudies']],
  ['vol', 'Volume', []],   // built-in volume pane (widget option), not a study
  ['srsi', 'Stoch RSI', ['StochRSI@tv-basicstudies']]
];
const STUDY_MAP = {};
STUDY_DEFS.forEach(s => { STUDY_MAP[s[0]] = s[2]; });
let studies = store.get('td2_studies', ['ema', 'vol']);
if (!Array.isArray(studies)) studies = ['ema', 'vol'];
studies = studies.filter(id => STUDY_MAP[id]);
if (!studies.length) studies = ['ema'];

let chartSym = SYM[state.cur].tv;
let chartKey = '';

function renderStudyChips() {
  $('studies').innerHTML = STUDY_DEFS.map(([id, label]) =>
    `<button class="chip ${studies.includes(id) ? 'on' : ''}" data-study="${id}" title="TradingView study on/off">${label}</button>`).join('');
}
function renderChart() {
  const india = state.curSrc === 'in' && chartSym === SYM[state.cur].tv;
  const key = (india ? 'tdc' : 'tv') + '|' + chartSym + '|' + state.tf + '|' + studies.join(',');
  if (key === chartKey) return;
  chartKey = key;
  const fromGlobe = chartSym !== SYM[state.cur].tv;
  $('chartLbl').textContent = `${chartSym} \u00b7 ${state.tf}${fromGlobe ? ' \u00b7 globe se' : ''}${india ? ' \u00b7 built-in chart' : ''}`;
  $('tvLink').href = 'https://www.tradingview.com/chart/?symbol=' + encodeURIComponent(chartSym);
  $('studies').hidden = india;
  if (india) {
    if (typeof tdChartShow === 'function') tdChartShow();
    return;
  }
  if (typeof tdChartHide === 'function') tdChartHide();
  const el = $('chart');
  el.hidden = false;
  if (!window.TradingView) {
    el.innerHTML = '<p class="mut" style="padding:16px">Chart load nahi hua: internet ya ad-blocker check karein (s3.tradingview.com).</p>';
    return;
  }
  el.innerHTML = '';
  const st = [];
  studies.forEach(id => (STUDY_MAP[id] || []).forEach(x => st.push(x)));
  try {
    new TradingView.widget({
      container_id: 'chart', symbol: chartSym, interval: TV_INT[state.tf], theme: 'dark', autosize: true,
      timezone: 'Asia/Kolkata', allow_symbol_change: false, withdateranges: true, hide_side_toolbar: false,
      studies: st, volume: studies.includes('vol'), enable_publishing: false, save_image: false,
      backgroundColor: 'rgba(10, 22, 40, 0.35)', gridColor: 'rgba(29, 53, 87, 0.35)'
    });
  } catch (e) {
    el.innerHTML = '<p class="mut" style="padding:16px">Chart render error: ' + esc(e.message) + '</p>';
    chartKey = '';
  }
}
function chart(tvSym) {
  if (!tvSym) return;
  if (typeof tpHide === 'function') tpHide();
  chartSym = tvSym;
  renderChart();
}

/* ---------- AI signal ---------- */
let sigToken = 0;
async function signal() {
  const token = ++sigToken;
  $('symLbl').textContent = `${state.cur} \u00b7 ${state.tf} \u00b7 ${srcLabel(state.curSrc)} live`;
  const stale = !state.candles || state.candlesTf !== state.tf || state.candlesSym !== state.cur;
  if (stale) {
    $('sig').textContent = '\u2026'; $('sig').className = 'mut';
    $('why').textContent = 'Candles load ho rahi hain\u2026';
    if ($('brainSig')) { $('brainSig').textContent = '\ud83e\udde0 Brain: soch raha hai\u2026'; $('brainSig').className = 'brainsig'; }
  }
  try {
    const k = await kl(state.tf, 300);
    if (token !== sigToken) return;
    if (k.length < 60) throw new Error('Kaafi candles nahi mili');
    const c = k.map(x => x[4]);
    const x = calc(c).at(-1);
    state.candles = k; state.candlesTf = state.tf; state.candlesSym = state.cur;
    state.atr = atr(k.map(r => r[2]), k.map(r => r[3]), c, 14).at(-1) || 0;
    // Smart RSI Logic: oversold (<30) या overbought (>70) तभी सिग्नल दें जब ट्रेंड मजबूत हो (EMA20 > EMA50 for BUY, opposite for SELL)
    const rsiOk = x.r > 30 && x.r < 70; // RSI extreme zone me nahi hai
    const trendOk = (x.s >= 0 && x.e20 > x.e50) || (x.s < 0 && x.e20 < x.e50); // ट्रेंड एमा के साथ मैच करता है
    let v = 'HOLD';
    let cls = '';
    let reason = '';
    if (rsiOk && trendOk) {
      v = x.s >= 2 ? 'BUY' : x.s <= -2 ? 'SELL' : 'HOLD';
      reason = rsiOk ? (trendOk ? 'Trend + RSI valid' : 'Trend कमजोर') : 'RSI extreme zone';
    } else if (!rsiOk && trendOk) {
      v = 'HOLD (RSI extreme)';
      reason = 'RSI ' + (x.r > 70 ? 'overbought' : 'oversold') + ' par HOLD';
    } else if (rsiOk && !trendOk) {
      v = 'HOLD (trend weak)';
      reason = 'Trend weak, RSI valid';
    }
    const el = $('sig');
    el.textContent = v;
    el.className = v === 'BUY' ? 'up' : v === 'SELL' ? 'dn' : '';
    $('mk').style.left = ((x.s + 3) / 6 * 100) + '%';
    $('why').innerHTML = `Price <b>${fmtCurPrice(state.cur, c.at(-1))}</b> \u00b7 EMA20 ${fmtPrice(x.e20)} vs EMA50 ${fmtPrice(x.e50)}<br>` +
      `MACD ${x.m.toFixed(3)} / signal ${x.sg.toFixed(3)} \u00b7 RSI ${x.r.toFixed(1)}<br>` +
      `Score <b>${x.s >= 0 ? '+' : ''}${x.s}</b> (\u2265 +2 BUY, \u2264 \u22122 SELL) \u00b7 ATR ${fmtPrice(state.atr)}<br>` +
      `${reason}`;
    $('sigTime').textContent = 'Updated ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const side = v === 'BUY' ? 'BUY' : v === 'SELL' ? 'SELL' : 'HOLD';
    const mtfOk = (typeof MTF !== 'undefined' ? MTF : []).filter(m => m.ok);
    if (typeof brainSignal === 'function') {
      brainSignal({
        sym: state.cur, src: state.curSrc, tf: state.tf, side, score: x.s, price: c.at(-1),
        atr: state.atr, rsi: x.r, ema20: x.e20, ema50: x.e50, macd: x.m, macd_sig: x.sg,
        mtf_buy: mtfOk.filter(m => m.s >= 2).length,
        mtf_sell: mtfOk.filter(m => m.s <= -2).length,
        mtf_total: mtfOk.length,
        reasons: [reason, 'RSI ' + x.r.toFixed(1), 'EMA20 ' + (x.e20 > x.e50 ? '>' : '<') + ' EMA50', 'Score ' + x.s]
      });
    }
  } catch (e) {
    if (token !== sigToken) return;
    $('sig').textContent = '\u2014'; $('sig').className = 'mut';
    $('why').textContent = 'Data nahi aaya: ' + e.message;
    $('sigTime').textContent = '';
    if ($('brainSig')) { $('brainSig').textContent = '\ud83e\udde0 Brain: signal data nahi mila'; $('brainSig').className = 'brainsig'; }
  }
}

/* ---------- multi-timeframe confluence ---------- */
let MTF = [];
let mtfToken = 0;
async function mtfLoad(fresh) {
  const token = ++mtfToken;
  if (fresh) { MTF = []; renderMTF(); }
  const sym = state.cur, src = state.curSrc;
  const res = await Promise.all(TF.map(async t => {
    try {
      const k = await klFor(src, sym, t, 300);
      if (k.length < 60) return { t, ok: false };
      const x = calc(k.map(r => r[4])).at(-1);
      return { t, s: x.s, r: x.r, ok: true };
    } catch (e) { return { t, ok: false }; }
  }));
  if (token !== mtfToken) return;
  MTF = res;
  renderMTF();
}
function renderMTF() {
  $('mtf').innerHTML = TF.map(t => {
    const m = MTF.find(x => x.t === t);
    const on = t === state.tf ? 'on' : '';
    if (!m) return `<div class="mtf-c ${on}" data-mtf="${t}"><b>${t}</b><span class="mut">\u2026</span></div>`;
    if (!m.ok) return `<div class="mtf-c ${on}" data-mtf="${t}"><b>${t}</b><span class="mut">n/a</span></div>`;
    const v = m.s >= 2 ? 'BUY' : m.s <= -2 ? 'SELL' : 'HOLD';
    const cl = v === 'BUY' ? 'up' : v === 'SELL' ? 'dn' : 'mut';
    const ic = v === 'BUY' ? '\u25b2' : v === 'SELL' ? '\u25bc' : '\u2022';
    return `<div class="mtf-c ${on}" data-mtf="${t}" title="Score ${m.s >= 0 ? '+' : ''}${m.s} \u00b7 RSI ${m.r.toFixed(1)} \u00b7 click karke ${t} chart kholo">` +
      `<b>${t}</b><span class="${cl}">${ic} ${v}</span></div>`;
  }).join('');
  const ok = MTF.filter(x => x.ok);
  const buy = ok.filter(x => x.s >= 2).length, sell = ok.filter(x => x.s <= -2).length;
  let txt = '\u2014', cls = 'mut';
  if (ok.length) {
    const strong = Math.max(3, Math.ceil(ok.length * 0.66));
    if (buy >= strong) { txt = `\u25b2 ${buy}/${ok.length} timeframes BUY \u2014 strong bullish alignment`; cls = 'up'; }
    else if (sell >= strong) { txt = `\u25bc ${sell}/${ok.length} timeframes SELL \u2014 strong bearish alignment`; cls = 'dn'; }
    else if (buy > sell) { txt = `Bullish bias (${buy} BUY vs ${sell} SELL) \u2014 full confirmation nahi`; cls = 'up'; }
    else if (sell > buy) { txt = `Bearish bias (${sell} SELL vs ${buy} BUY) \u2014 full confirmation nahi`; cls = 'dn'; }
    else txt = 'Mixed timeframes \u2014 koi clear alignment nahi';
  }
  const el = $('mtfSum');
  el.className = 'mtfsum ' + cls;
  el.textContent = txt;
}
function setTf(t) {
  if (!TF.includes(t)) return;
  state.tf = t;
  $('tf').value = t;
  saveState();
  renderChart(); renderMTF();
  signal(); mtfLoad();
  if (typeof ofStateChanged === 'function') ofStateChanged();
  if (typeof tpHide === 'function') tpHide();
  lastStrategyPlan = null;
  $('labOut').innerHTML = '<p class="mut">Naya timeframe \u2014 dobara \u201cLive chart analyze karo\u201d dabayein.</p>';
  $('labSym').textContent = '';
}

/* ---------- symbol / timeframe picking ---------- */
function pick(n) {
  if (!SYM[n]) return;
  state.cur = n; state.curSrc = SYM[n].src;
  state.tab = SYM[n].group;
  state.candles = null; state.atr = 0;
  saveState();
  renderTabs();
  chart(SYM[n].tv);
  $('alSym').value = n;
  $('jnSym').value = n;
  if (PR[n]) $('jnEntry').value = +PR[n].p.toFixed(6);
  if (typeof rkOnSymbolChange === 'function') rkOnSymbolChange();
  if (typeof resetDepth === 'function') resetDepth();
  if (typeof renderFund === 'function') renderFund();
  if (typeof pollDepth === 'function') pollDepth();
  if (typeof syncAlertPricePlaceholder === 'function') syncAlertPricePlaceholder();
  if (typeof ppOnSymbolChange === 'function') ppOnSymbolChange();
  if (typeof tpHide === 'function') tpHide();
  signal(); mtfLoad(true);
  if (typeof ofStateChanged === 'function') ofStateChanged();
  lastStrategyPlan = null;
  $('labOut').innerHTML = '<p class="mut">Naya symbol \u2014 dobara \u201cLive chart analyze karo\u201d dabayein.</p>';
  $('labSym').textContent = '';
}

/* ---------- quick backtest ---------- */
function bindBacktest() {
  $('strat').innerHTML = SN.map(n => `<option>${esc(n)}</option>`).join('');
  $('bt').onclick = async () => {
    const btn = $('bt');
    if (btn.disabled) return;
    const oldLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Calculating\u2026';
    $('btOut').textContent = '';
    try {
      // Increased candle limit for complete backtesting data
      // Adaptive: 15m->500, 1h->1000, 4h->1500, 1d->3000
      const tf = state.tf;
      let lim = 1000; // default
      if (tf === '15m') lim = 500;
      else if (tf === '30m') lim = 600;
      else if (tf === '5m') lim = 300;
      else if (tf === '1h') lim = 1000;
      else if (tf === '4h') lim = 1500;
      else if (tf === '1d') lim = 3000;
      
      const k = await kl(state.tf, lim);
      if (k.length < 70) throw new Error('Backtest ke liye kaafi candles nahi hain');
      const D = OHLC(k), n = $('strat').value;
      D.tf = state.tf; D.sym = state.cur; D.src = state.curSrc;
      const r = bt(run(n, D), D.c);
      const base = D.c[Math.min(60, D.c.length - 1)];
      const bh = (D.c.at(-1) / base - 1) * 100;
      const srcDisplay = state.curSrc === 'delta' ? 'Delta Exchange' : state.curSrc === 'fx' ? 'Yahoo Finance' : 'NSE/BSE \u00b7 Yahoo';
      $('btOut').innerHTML = `<b>${esc(n)}</b> \u00b7 ${esc(state.cur)} ${state.tf}<br>` +
        `Trades <b>${r.n}</b> \u00b7 Win <b>${r.win.toFixed(0)}%</b> \u00b7 Max DD <b>${r.dd.toFixed(1)}%</b><br>` +
        `Return <b class="${r.ret >= 0 ? 'up' : 'dn'}">${r.ret.toFixed(1)}%</b> vs buy&amp;hold <b>${bh.toFixed(1)}%</b><br>` +
        `<span class="mut">Long+short \u00b7 0.1% fee per side \u00b7 last ${k.length} candles (${srcDisplay})</span>`;
    } catch (e) {
      $('btOut').textContent = 'Backtest fail: ' + e.message;
    } finally {
      btn.disabled = false; btn.textContent = oldLabel;
    }
  };
}

/* ---------- strategy lab ---------- */
let labRows = [], labCtx = null, lastStrategyPlan = null;

function resetLab() {
  labRows = []; labCtx = null; lastStrategyPlan = null;
  if (typeof tpHide === 'function') tpHide();
  $('labOut').innerHTML = `<p class="mut">Button dabao \u2014 ${SN.length} strategies live candles par chalenge aur backtest + trade plan milega.</p>`;
  $('labSym').textContent = '';
}

function labPlanFor(name) {
  const r = labRows.find(x => x.name === name);
  const ctx = labCtx;
  if (!r || !ctx) return null;
  const live = (ctx.sym === state.cur && PR[ctx.sym] && PR[ctx.sym].p > 0) ? PR[ctx.sym].p : ctx.last;
  const a = ctx.atr > 0 ? ctx.atr : live * 0.01;
  const slDist = 1.5 * a;
  const mk = dir => ({
    dir, entry: live,
    sl: live - dir * slDist,
    tp1: live + dir * slDist * 1.5,
    tp2: live + dir * slDist * 3
  });
  return {
    r, ctx, live, a, slDist,
    plan: r.now > 0 ? [mk(1)] : r.now < 0 ? [mk(-1)] : [mk(1), mk(-1)]
  };
}

function explainStrategy(name) {
  const data = (typeof stratPlanInfo === 'function' ? stratPlanInfo(name) : null) || labPlanFor(name);
  if (!data) { toast('Pehle \u201cLive chart analyze karo\u201d dabao, phir kisi strategy par click karein.', 'warn'); return; }
  const { r, ctx, live, a, slDist, plan } = data;
  const sigTxt = r.now > 0 ? '\ud83d\udfe2 BUY' : r.now < 0 ? '\ud83d\udd34 SELL' : '\u26aa NEUTRAL / WAIT';
  const cap = num($('rkCap').value), rp = num($('rkRisk').value);
  const riskAmt = cap > 0 && rp > 0 ? cap * rp / 100 : null;
  const qty = riskAmt ? riskAmt / slDist : null;
  lastStrategyPlan = data.record || {
    strategy: name, symbol: ctx.sym, timeframe: ctx.tf,
    signal: r.now > 0 ? 'BUY' : r.now < 0 ? 'SELL' : 'NEUTRAL',
    logic: SDESC[name] || '',
    backtest: { returnPct: +r.ret.toFixed(1), winRatePct: +r.win.toFixed(0), trades: r.n, maxDrawdownPct: +r.dd.toFixed(1) },
    atr: +a.toPrecision(6), slDistance: +slDist.toPrecision(6),
    plans: plan.map(p => ({
      side: p.dir > 0 ? 'LONG' : 'SHORT', entry: +p.entry.toPrecision(8),
      stopLoss: +p.sl.toPrecision(8), target1: +p.tp1.toPrecision(8), target2: +p.tp2.toPrecision(8)
    })),
    suggestedQty: qty ? +qty.toPrecision(6) : null
  };
  const L = [];
  L.push(`**\ud83d\udcca ${name}**`);
  L.push(`**${ctx.sym} \u00b7 ${ctx.tf}** \u00b7 ${ctx.candles} candles \u00b7 ${srcLabel(ctx.src)}`);
  L.push('');
  L.push(`**Kaise kaam karti hai:** ${SDESC[name] || '\u2014'}`);
  L.push('');
  L.push(`**Abhi ka signal:** ${sigTxt}`);
  L.push(`**Backtest (historical):** ${r.ret >= 0 ? '+' : ''}${r.ret.toFixed(1)}% return \u00b7 ${r.win.toFixed(0)}% win rate \u00b7 ${r.n} trades \u00b7 ${r.dd.toFixed(1)}% max drawdown`);
  if (r.n < 5) L.push(`\u26a0 Sirf ${r.n} trade(s) ka sample hai \u2014 backtest ko strong proof na samjhein.\n`);
  else L.push('');
  plan.forEach(p => {
    const long = p.dir > 0;
    L.push(`**${long ? '\ud83d\udfe2 LONG / BUY' : '\ud83d\udd34 SHORT / SELL'} plan**`);
    L.push(`\u2022 Entry: **${fmtCurPrice(ctx.sym, p.entry)}** (live price)`);
    L.push(`\u2022 Stop-loss: **${fmtCurPrice(ctx.sym, p.sl)}** (${(slDist / p.entry * 100).toFixed(2)}% = 1.5\u00d7ATR)`);
    L.push(`\u2022 Target 1 (1.5R): **${fmtCurPrice(ctx.sym, p.tp1)}**`);
    L.push(`\u2022 Target 2 (3R): **${fmtCurPrice(ctx.sym, p.tp2)}**`);
    L.push(`\u2022 Risk : Reward = 1 : 1.5 / 1 : 3`);
    if (riskAmt && qty > 0) {
      L.push(`\u2022 Risk ${rp}% of ${fmtMoney(cap)} = ${fmtMoney(riskAmt)} \u2192 approx qty **${fmtQty(qty)}**`);
    }
    L.push('');
  });
  if (!r.now) L.push('**Strategy abhi neutral hai** \u2014 jab tak BUY/SELL signal confirm na ho, tab tak trade na lein. Upar ke dono levels sirf reference hain.\n');
  L.push(`**Invalidation:** SL hit ya is strategy ka opposite signal aana = setup cancel.`);
  L.push(`**ATR(14):** ${fmtCurPrice(ctx.sym, a)} \u00b7 SL distance ${fmtCurPrice(ctx.sym, slDist)}`);
  L.push('');
  L.push('Ye historical backtest + technical levels hain, guarantee nahi. Ek trade me capital ka 1\u20132% se zyada risk na lein.');

  openChat();
  const el = addMsg(L.join('\n'), 'a');

  const acts = document.createElement('div');
  acts.className = 'chat-acts';
  const ai = document.createElement('button');
  ai.className = 'sugchip';
  ai.textContent = '\ud83e\udd16 AI se aur samjho';
  ai.onclick = () => sendChat(
    `Strategy "${name}" ko ${ctx.sym} ${ctx.tf} par simple Hinglish me samjhao. Logic: ${SDESC[name] || ''} ` +
    `Current signal: ${sigTxt}. Plan: ${plan.map(p => `${p.dir > 0 ? 'LONG' : 'SHORT'} entry ${fmtCurPrice(ctx.sym, p.entry)}, SL ${fmtCurPrice(ctx.sym, p.sl)}, T1 ${fmtCurPrice(ctx.sym, p.tp1)}, T2 ${fmtCurPrice(ctx.sym, p.tp2)}`).join(' | ')}. ` +
    `Batao ye levels kaise nikle, kya risk hai, aur kis market condition me ye strategy fail hoti hai.`
  );
  acts.appendChild(ai);
  const sides = ['LONG', 'SHORT'].sort((a, b) => {
    const pa = plan.find(p => (p.dir > 0 ? 'LONG' : 'SHORT') === a);
    const pb = plan.find(p => (p.dir > 0 ? 'LONG' : 'SHORT') === b);
    return (pb ? 1 : 0) - (pa ? 1 : 0);
  });
  sides.forEach(side => {
    const p = plan.find(x => (x.dir > 0 ? 'LONG' : 'SHORT') === side);
    const long = side === 'LONG';
    const b = document.createElement('button');
    b.className = 'sugchip qp-btn ' + (long ? 'long' : 'short');
    b.textContent = (long ? '\u25b2 LONG paper' : '\u25bc SHORT paper') + (p ? '' : ' (ATR)');
    b.title = p
      ? `Chart par quick ${side} ticket kholo \u2014 ${long ? 'LONG' : 'SHORT'} plan ke entry, SL, TP bhare hue`
      : `Ye strategy ${side} signal nahi de rahi \u2014 chart par sirf ATR levels ke saath ${side} ticket khulega`;
    b.onclick = () => {
      closeChat();
      const preset = p ? { name, entry: p.entry, stopLoss: p.sl, target1: p.tp1 } : null;
      if (typeof qposShow === 'function') qposShow(side, preset, true);
      else toast('Chart ticket load nahi hua \u2014 page refresh karein.', 'err');
    };
    acts.appendChild(b);
  });
  el.appendChild(acts);
  const cm = $('cm');
  const rel = el.getBoundingClientRect().top - cm.getBoundingClientRect().top + cm.scrollTop;
  cm.scrollTop = Math.max(0, rel - 6);
}

function bindLab() {
  $('labOut').addEventListener('click', e => {
    const tr = e.target.closest('[data-strat]');
    if (!tr) return;
    const name = tr.dataset.strat;
    if (typeof showTradePlan === 'function' && showTradePlan(name)) {
      $('labOut').querySelectorAll('tr.strat-row.sel').forEach(x => x.classList.remove('sel'));
      tr.classList.add('sel');
      return;
    }
    explainStrategy(name);
  });
  $('lab').onclick = async () => {
    const btn = $('lab'), out = $('labOut');
    if (btn.disabled) return;
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = '\u23f3 Analyze ho raha hai\u2026';
    out.textContent = 'Live chart par saari strategies chal rahi hain\u2026';
    labRows = []; labCtx = null; lastStrategyPlan = null;
    if (typeof tpHide === 'function') tpHide();
    try {
      const k = await kl(state.tf, 1000);
      if (k.length < 70) throw new Error('Kaafi candles nahi mili');
      const D = OHLC(k), c = D.c, last = c.at(-1);
      D.tf = state.tf; D.sym = state.cur; D.src = state.curSrc;
      $('labSym').textContent = `${state.cur} \u00b7 ${state.tf} \u00b7 ${srcLabel(state.curSrc)} \u00b7 ${k.length} candles`;
      const rows = SN.map(name => {
        const sg = run(name, D);
        return { name, now: sg.at(-1), ...bt(sg, c) };
      }).sort((a, b) => b.ret - a.ret);
      const buy = rows.filter(r => r.now > 0).length, sell = rows.filter(r => r.now < 0).length;
      const tv = rows.slice(0, 5).reduce((p, r) => p + Math.sign(r.now), 0);
      const sc = (buy - sell) + tv, dir = Math.sign(sc);
      const a = atr(D.h, D.l, c, 14).at(-1), rk = 1.5 * a;
      labRows = rows;
      labCtx = { sym: state.cur, tf: state.tf, last, atr: a, candles: k.length, src: state.curSrc, k, D };
      const agree = Math.max(buy, sell) / rows.length * 100;
      const side = dir > 0 ? 'BUY / LONG' : dir < 0 ? 'SELL / SHORT' : 'NO TRADE';
      const cl = dir > 0 ? 'up' : dir < 0 ? 'dn' : '';
      const plan = dir
        ? `<table class="plan">
             <tr><td>Entry (live)</td><td>${fmtCurPrice(state.cur, last)}</td></tr>
             <tr><td>Stop-loss</td><td class="dn">${fmtCurPrice(state.cur, last - dir * rk)} (${(rk / last * 100).toFixed(2)}%)</td></tr>
             <tr><td>Target 1 (1:1.5)</td><td class="up">${fmtCurPrice(state.cur, last + dir * rk * 1.5)}</td></tr>
             <tr><td>Target 2 (1:3)</td><td class="up">${fmtCurPrice(state.cur, last + dir * rk * 3)}</td></tr>
           </table>
           <button class="btn sm" id="labRisk" style="margin-top:8px">Risk calculator me bhejo \u2192</button>`
        : '<p class="mut">Strategies mixed hain, abhi clear trade nahi.</p>';
      out.innerHTML = `<div class="lab-grid">
        <div>
          <div class="mut">Trade idea</div>
          <div class="lab-side ${cl}">${side}</div>
          <div class="lab-meta">${buy} BUY \u00b7 ${sell} SELL \u00b7 ${rows.length - buy - sell} neutral \u00b7 agreement ${agree.toFixed(0)}%<br>
          Top-5 backtest strategies: ${rows.slice(0, 5).map(r => r.now > 0 ? '\u25b2' : r.now < 0 ? '\u25bc' : '\u2013').join(' ')}<br>
          ATR(14) ${fmtPrice(a)} \u00b7 SL 1.5\u00d7ATR</div>
          ${plan}
          <p class="lab-note">Sirf analysis hai, financial advice nahi. Order aap khud lagayein. SL zaroor lagayein aur ek trade me capital ka 1\u20132% hi risk lein.</p>
          <p class="lab-note">\ud83d\udcc8 <b>Kisi bhi strategy row par click karo</b> \u2014 chart par us strategy ka pura trade (Entry, SL, Target 1/2, LONG/SHORT) dikhega, saath me logic (ye target q?) aur pichhle setups ka record (kitne baar bana, kitne baar target hit / SL hit).</p>
          <p class="lab-note">\u2248 <b>Rows 39\u201352 approx hain:</b> real order-flow delta / market-profile feed dashboard me nahi hai \u2014 RDB/RDS aur IGB/IGS candle absorption (wick) proxy use karte hain; MR Buy/Sell sirf 30m India (NSE/BSE) par TPO value-area approx + IGB/IGS proxy se chalti hain (crypto/forex ya doosre TF par neutral rehti hain); OF Momentum Buy/Sell price-action + volume/range surge proxy se; High Wave Buy/Sell (HWB/HWS) wide high-wave candle + prior move proxy se; Consumption Breakout/Breakdown (CBB/CBS) level ke paas consolidation + momentum candle proxy se; Wide Pullback Buy/Sell (WPB/WPS) wide breakout candle ke 75% pullback par limit entry proxy se. In sab ka alag chart + markers header ke \ud83c\udf0a Order Flow tab me hai; trade plan me wide setup candle ka 50%/75% pullback entry card bhi milta hai.</p>
        </div>
        <div class="lab-tbl"><table class="tbl">
          <thead><tr><th>Strategy</th><th>Abhi</th><th class="num">Return</th><th class="num">Win%</th><th class="num">Trades</th><th class="num">Max DD</th></tr></thead>
          <tbody>${rows.map((r, i) => `<tr class="strat-row ${i === 0 ? 'top' : ''}" data-strat="${esc(r.name)}" title="Click: chart par trade plan \u2014 Entry/SL/Target + logic + past setup stats">
            <td>${esc(r.name)}</td>
            <td class="${r.now > 0 ? 'up' : r.now < 0 ? 'dn' : 'mut'}">${r.now > 0 ? 'BUY' : r.now < 0 ? 'SELL' : '\u2013'}</td>
            <td class="num ${r.ret >= 0 ? 'up' : 'dn'}">${r.ret.toFixed(1)}%</td>
            <td class="num">${r.win.toFixed(0)}%</td>
            <td class="num">${r.n}</td>
            <td class="num">${r.dd.toFixed(1)}%</td>
          </tr>`).join('')}</tbody>
        </table></div>
      </div>`;
      const lr = $('labRisk');
      if (lr) lr.onclick = () => {
        $('rkSide').value = dir > 0 ? '1' : '-1';
        $('rkEntry').value = +last.toFixed(6);
        $('rkSl').value = +(last - dir * rk).toFixed(6);
        $('rkTp').value = +(last + dir * rk * 1.5).toFixed(6);
        rkPending = false;
        rkCalc(); saveRisk();
        $('riskPanel').scrollIntoView({ behavior: 'smooth', block: 'center' });
        toast('Strategy Lab se risk calculator me bhar diya (Target = 1.5R)', 'ok');
      };
    } catch (e) {
      out.textContent = 'Lab fail: ' + e.message;
    } finally {
      btn.disabled = false; btn.textContent = old;
    }
  };
}

/* ---------- market sessions (timeline + open/closed pills) ---------- */
const SESS_HUE = [190, 45, 265, 330, 20, 160, 210, 90, 300];
const fmtHour = x => {
  const hh = Math.floor(x) % 24, mm = Math.round((x % 1) * 60);
  return String(hh).padStart(2, '0') + ':' + String(mm % 60).padStart(2, '0');
};
function renderSessions() {
  const now = new Date();
  const h = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  let segs = '';
  CITIES.forEach((c, i) => {
    const o = c[3], cl = c[4];
    const col = `hsl(${SESS_HUE[i % SESS_HUE.length]} 85% 65%)`;
    const add = (a, b) => {
      segs += `<i class="sseg" style="left:${(a / 24 * 100).toFixed(3)}%;width:${((b - a) / 24 * 100).toFixed(3)}%;background:${col}" title="${esc(c[0])} session: ${fmtHour(o)}\u2013${fmtHour(cl)} UTC"></i>`;
    };
    if (o < cl) add(o, cl); else { add(o, 24); add(0, cl); }
  });
  let ticks = '';
  for (let t = 0; t <= 24; t += 3) {
    ticks += `<span class="stick" style="left:${(t / 24 * 100).toFixed(3)}%">${String(t % 24).padStart(2, '0')}</span>`;
  }
  $('sessBar').innerHTML = `<div class="sbar" title="24-hour UTC session map">${segs}` +
    `<b class="snow" style="left:${(h / 24 * 100).toFixed(3)}%" title="Abhi ${fmtHour(h)} UTC"></b></div>` +
    `<div class="sticks">${ticks}</div>`;
  $('sess').innerHTML = CITIES.map(c => {
    const on = h >= c[3] && h < c[4];
    let tm = '';
    try {
      tm = now.toLocaleTimeString('en-IN', { timeZone: c[7], hour: '2-digit', minute: '2-digit', hour12: false });
    } catch (e) { /* ignore */ }
    return `<span class="spill ${on ? 'on' : ''}" data-tv="${esc(c[5])}" title="${esc(c[6])} \u2192 TradingView chart"><i></i>${esc(c[0])} <span class="mono">${tm}</span></span>`;
  }).join('');
}
