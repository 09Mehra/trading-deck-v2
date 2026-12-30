/* ==========================================================================
   Trading Command Deck - Strategy → Chart trade plan overlay
   Strategy Lab me kisi bhi strategy row par click karo:
     - Chart par pura trade: LONG/SHORT side, Entry, SL, Target 1, Target 2
     - Risk/reward zones + right side price tags + NOW entry line
     - Logic: ye target q de raha hai (ATR-based R multiples + strategy logic)
     - Setup history: kitne baar setup bana, kitne baar target hit / SL hit
       (loaded candles par; har entry ka ATR us waqt ka, touch basis)
   ========================================================================== */

const TP_MAX_HOLD = 60;      // ek setup ko max itni candles tak track karte hain
let tpState = null;          // { name, info, ctx, stats, side, neutral } jab overlay open ho

/* ---------- small helpers ---------- */
function tpRfmt(v) {
  if (v == null || !Number.isFinite(v)) return '\u2014';
  const a = Math.abs(v);
  return (v >= 0 ? '+' : '\u2212') + (Math.abs(a - Math.round(a)) < 0.005 ? Math.round(a) : a.toFixed(1)) + 'R';
}
function tpDate(ms, withTime) {
  const d = new Date(ms);
  if (!Number.isFinite(d.getTime())) return '';
  try {
    const dt = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
    if (!withTime) return dt;
    return dt + ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
  } catch (e) { return ''; }
}
function tpTimeShort(ms) {
  const d = new Date(ms);
  if (!Number.isFinite(d.getTime())) return '';
  try {
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
  } catch (e) { return ''; }
}
function tpLevel(sym, p) { return fmtCurPrice(sym, p); }
function tpAxis(v) {
  if (typeof tdcFmtAxis === 'function') return tdcFmtAxis(v);
  return fmtPrice(v);
}

/* ---------- plan info (lab plan + record jo chat/AI/paper use karte hain) ---------- */
function stratPlanInfo(name) {
  const data = labPlanFor(name);
  if (!data) return null;
  const { r, ctx, live, a, slDist, plan } = data;
  const cap = num($('rkCap').value), rp = num($('rkRisk').value);
  const riskAmt = cap > 0 && rp > 0 ? cap * rp / 100 : null;
  const qty = riskAmt ? riskAmt / slDist : null;
  const record = {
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
  return { ...data, record };
}

/* ---------- historical setup stats (same entry timing as bt()) ---------- */
function tpStats(name, ctx) {
  if (!ctx || !ctx.D || !Array.isArray(ctx.k)) return null;
  const D = ctx.D, k = ctx.k, n = D.c.length;
  if (!ctx.sgCache) ctx.sgCache = {};
  if (!ctx.atrS) ctx.atrS = atr(D.h, D.l, D.c, 14);
  const sg = ctx.sgCache[name] || (ctx.sgCache[name] = run(name, D));
  const A = ctx.atrS;
  const setups = [];
  let pv = 0;
  for (let i = 61; i < n; i++) {
    const p = sg[i - 1] || 0;
    if (p !== pv && p !== 0) {
      const e = i - 1, aE = A[e], entry = D.c[e];
      if (Number.isFinite(aE) && aE > 0 && Number.isFinite(entry)) {
        const dist = 1.5 * aE;
        const sl = entry - p * dist;
        const tp1 = entry + p * dist * 1.5;
        const tp2 = entry + p * dist * 3;
        const last = Math.min(n - 1, e + TP_MAX_HOLD);
        let hit1 = false, hit2 = false, hitSl = false, exitJ = null, exitWhy = '', hitJ = null;
        for (let j = e + 1; j <= last; j++) {
          const hi = D.h[j], lo = D.l[j];
          const slT = p > 0 ? lo <= sl : hi >= sl;
          const t1T = p > 0 ? hi >= tp1 : lo <= tp1;
          const t2T = p > 0 ? hi >= tp2 : lo <= tp2;
          if (!hit1) {
            // Conservative: ek hi candle me SL aur target dono touch ho to SL pehle maana.
            if (slT) { hitSl = true; exitJ = j; exitWhy = 'sl'; break; }
            if (t1T) {
              hit1 = true; hitJ = j; exitJ = j; exitWhy = 'tp1';
              if (t2T) { hit2 = true; exitWhy = 'tp2'; break; }
            }
          } else {
            if (t2T) { hit2 = true; hitJ = j; exitJ = j; exitWhy = 'tp2'; break; }
            if (slT) { exitJ = j; exitWhy = 'tp1_then_sl'; break; }
          }
          if (sg[j] !== p) { exitJ = j; if (!hit1) exitWhy = 'exit'; break; }
          // Timeout sirf tab jab poore 60 candles mile; data jaldi khatam ho to setup 'open' hai.
          if (j === last && !hit1 && last === e + TP_MAX_HOLD) { exitJ = j; exitWhy = 'timeout'; break; }
        }
        let outcome;
        if (hit2) outcome = 'tp2';
        else if (hit1) outcome = 'tp1';
        else if (hitSl) outcome = 'sl';
        else if (exitJ == null) outcome = (sg[n - 1] === p) ? 'open' : 'exit';
        else outcome = exitWhy === 'timeout' ? 'timeout' : 'exit';
        let rMult = null;
        if (outcome === 'tp2') rMult = 3;
        else if (outcome === 'tp1') rMult = 1.5;          // T1 hit = +1.5R model
        else if (outcome === 'sl') rMult = -1;
        else if (exitJ != null) rMult = (D.c[exitJ] - entry) * p / dist;
        setups.push({
          e, dir: p, entry, sl, tp1, tp2, atr: aE, dist, outcome,
          exitJ, hitJ, bars: hitJ != null ? hitJ - e : exitJ != null ? exitJ - e : null, rMult, ts: k[e][0]
        });
      }
    }
    pv = p;
  }
  const c = { total: setups.length, tp2: 0, tp1: 0, target: 0, sl: 0, exit: 0, timeout: 0, open: 0, winRate: null };
  setups.forEach(s => { c[s.outcome] = (c[s.outcome] || 0) + 1; });
  c.target = c.tp1 + c.tp2;
  const resolved = c.target + c.sl + c.exit + c.timeout;
  if (resolved > 0) c.winRate = c.target / resolved * 100;
  return {
    setups, cnt: c, resolved, bars: n,
    firstTs: k.length ? k[0][0] : null, lastTs: n ? k[n - 1][0] : null
  };
}

/* ---------- overlay open / close ---------- */
function tpPlanFor() {
  if (!tpState) return null;
  const d = tpState.side === 'LONG' ? 1 : -1;
  return tpState.info.plan.find(p => p.dir === d) || tpState.info.plan[0];
}
function showTradePlan(name) {
  const info = stratPlanInfo(name);
  if (!info) return false;
  const ctx = info.ctx;
  if (!ctx || !Array.isArray(ctx.k) || !ctx.D) return false;
  const stats = tpStats(name, ctx);
  if (!stats) return false;
  const r = info.r;
  const side = r.now < 0 ? 'SHORT' : 'LONG';
  tpState = { name, info, ctx, stats, side, neutral: !r.now };
  if (typeof lastStrategyPlan !== 'undefined') lastStrategyPlan = info.record;
  if (typeof qposHide === 'function') qposHide();
  const box = $('tradePlan');
  if (!box) return false;
  box.hidden = false;
  document.body.classList.add('tp-open');   /* mobile par chart ko bada karta hai */
  tpRender();
  /* Sticky header ke neeche overlay ka top dikhe — panel ke center par scroll
     karne se mobile par trade plan ka header/close button chhup jata tha. */
  const wrap = box.parentElement;
  const hdr = document.querySelector('header');
  const off = (hdr ? Math.round(hdr.getBoundingClientRect().height) : 0) + 8;
  if (wrap) {
    const top = Math.max(0, wrap.getBoundingClientRect().top + window.scrollY - off);
    try { window.scrollTo({ top, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, top); }
  }
  return true;
}
function tpHide() {
  tpState = null;
  document.body.classList.remove('tp-open');
  const box = $('tradePlan');
  if (box) box.hidden = true;
  const out = $('labOut');
  if (out) out.querySelectorAll('tr.strat-row.sel').forEach(x => x.classList.remove('sel'));
}
function tpSelectSide(side) {
  if (!tpState || !tpState.neutral) return;
  tpState.side = side === 'SHORT' ? 'SHORT' : 'LONG';
  tpRender();
}
function tpRender() {
  tpRenderHead();
  tpRenderInfo();
  tpDraw();
}

/* ---------- overlay header + info cards ---------- */
function tpRenderHead() {
  const st = tpState, head = $('tpHead');
  if (!st || !head) return;
  const cls = st.neutral ? 'neutral' : (st.side === 'LONG' ? 'long' : 'short');
  const badge = st.neutral ? '\u25c6 NEUTRAL' : (st.side === 'LONG' ? '\u25b2 LONG / BUY' : '\u25bc SHORT / SELL');
  head.innerHTML = `
    <div class="tp-title">
      <span class="tp-badge ${cls}">${badge}</span>
      <b>${esc(st.name)}</b>
      <span class="mut">${esc(st.ctx.sym)} \u00b7 ${esc(st.ctx.tf)} \u00b7 ${esc(srcLabel(st.ctx.src))}</span>
    </div>
    <div class="tp-acts">
      ${st.neutral ? `<div class="tp-sidepick" title="Signal neutral hai \u2014 reference plan ka side badlo">
        <button type="button" data-tp-side="LONG" class="${st.side === 'LONG' ? 'on' : ''}">\u25b2 LONG ref</button>
        <button type="button" data-tp-side="SHORT" class="${st.side === 'SHORT' ? 'on' : ''}">\u25bc SHORT ref</button>
      </div>` : ''}
      <button class="btn ghost sm" type="button" id="tpPaper" title="Is plan ke levels se paper ticket kholo">\ud83d\udcc8 Paper</button>
      <button class="btn ghost sm" type="button" id="tpChat" title="Chat me full explanation + AI se samjho">\ud83d\udcac Chat</button>
      <button class="xbtn" type="button" id="tpClose" title="Band karo (Esc)" aria-label="Band karo">\u2715</button>
    </div>`;
}
/* Class 11 (11th video) helper: last setup/breakout candle wide ho (range >= 1.3×ATR)
   to 50% aur 75% pullback entry levels + chhota SL dikhao. Sirf setup-candle
   breakout wali order-flow strategies par (IGB/IGS, OF Momentum, RDB/RDS, HWB/HWS). */
function tpPullbackHint(name, ctx) {
  if (!ctx || !ctx.D || !Array.isArray(ctx.D.c)) return null;
  if (!/Ignition|OF Momentum|R-Delta|High Wave/.test(name)) return null;
  const A = ctx.atrS || atr(ctx.D.h, ctx.D.l, ctx.D.c, 14);
  const sg = (ctx.sgCache && ctx.sgCache[name]) || run(name, ctx.D);
  if (!Array.isArray(sg)) return null;
  let t = -1;
  for (let i = sg.length - 1; i > 0; i--) {
    if ((sg[i] || 0) !== (sg[i - 1] || 0) && sg[i] !== 0) { t = i; break; }
  }
  if (t < 1) return null;
  const D = ctx.D, a = A[t], rng = D.h[t] - D.l[t];
  if (!(a > 0) || !(rng >= 1.3 * a)) return null;
  const dir = sg[t] > 0 ? 1 : -1, buf = 0.08 * a, trigBuf = 0.06 * a;
  const sl = dir > 0 ? D.l[t] - buf : D.h[t] + buf;
  const e50 = dir > 0 ? D.h[t] - 0.5 * rng : D.l[t] + 0.5 * rng;
  const e75 = dir > 0 ? D.h[t] - 0.75 * rng : D.l[t] + 0.75 * rng;
  const chase = dir > 0 ? D.h[t] + trigBuf : D.l[t] - trigBuf;
  const r50 = Math.abs(e50 - sl), r75 = Math.abs(e75 - sl), rChase = Math.abs(chase - sl);
  if (!(r50 > 0) || !(r75 > 0) || !(rChase > r75)) return null;
  return { t, dir, ts: ctx.k[t][0], rng, rngK: rng / a, sl, e50, e75, chase, r50, r75, rChase, cut: (1 - r75 / rChase) * 100 };
}

function tpRenderInfo() {
  const st = tpState, box = $('tpInfo');
  if (!st || !box) return;
  const p = tpPlanFor();
  if (!p) return;
  const long = p.dir > 0;
  const ctx = st.ctx, stats = st.stats, c = stats.cnt, r = st.info.r;
  const a = st.info.a, slDist = st.info.slDist, live = p.entry;
  const pct = d => (d / live * 100).toFixed(2);
  const slSign = long ? '\u2212' : '+', tpSign = long ? '+' : '\u2212';
  const R1 = slDist * 1.5, R2 = slDist * 3;

  const planCard = `
    <div class="tp-card">
      <h4>\ud83c\udfaf Trade plan \u00b7 ${long ? 'LONG' : 'SHORT'}</h4>
      <div class="tp-lv">
        <span class="k">Side</span><span class="v ${long ? 'up' : 'dn'}">${long ? '\u25b2 LONG / BUY' : '\u25bc SHORT / SELL'}</span>
        <span class="k">Entry</span><span class="v">${tpLevel(ctx.sym, p.entry)}</span>
        <span class="k">Stop-loss</span><span class="v dn">${tpLevel(ctx.sym, p.sl)} <small>(${slSign}${pct(slDist)}%)</small></span>
        <span class="k">Target 1</span><span class="v up">${tpLevel(ctx.sym, p.tp1)} <small>(${tpSign}${pct(R1)}%)</small></span>
        <span class="k">Target 2</span><span class="v cy">${tpLevel(ctx.sym, p.tp2)} <small>(${tpSign}${pct(R2)}%)</small></span>
        <span class="k">Risk : Reward</span><span class="v">1 : 1.5 / 1 : 3</span>
        <span class="k">ATR(14)</span><span class="v">${tpLevel(ctx.sym, a)}</span>
      </div>
      ${st.neutral ? `<div class="tp-warn">Signal abhi NEUTRAL hai \u2014 ye sirf ${long ? 'LONG' : 'SHORT'} reference levels hain. Trade tabhi jab BUY/SELL confirm ho.</div>` : ''}
    </div>`;

  const logicCard = `
    <div class="tp-card">
      <h4>\ud83e\udde0 Ye target q de raha hai?</h4>
      <div class="tp-logic">
        <p><b>Entry:</b> live price / signal candle ka close \u2014 yahin se trade assume kiya gaya hai.</p>
        <p><b>SL = 1.5\u00d7ATR(14)</b> = 1.5 \u00d7 ${tpAxis(a)} = <b>${tpAxis(slDist)}</b> points \u2014 itna door ki normal candle noise se stop na lage, par galat trade jaldi cut ho.</p>
        <p><b>Target 1 = 1.5R</b> = 2.25\u00d7ATR = <b>${tpAxis(R1)}</b> points \u2014 risk se 1.5 guna; pehla / partial target (1 : 1.5).</p>
        <p><b>Target 2 = 3R</b> = 4.5\u00d7ATR = <b>${tpAxis(R2)}</b> points \u2014 runner target, move continue kare to (1 : 3).</p>
        <p><b>Strategy logic:</b> ${esc(SDESC[st.name] || '\u2014')}</p>
        <p><b>Note:</b> direction strategy ke signal se aata hai; SL/T1/T2 levels deck ke universal ATR risk model se hain (har strategy par same).</p>
      </div>
    </div>`;

  /* Class 11: wide setup candle ka 50% / 75% pullback entry card */
  const pb = tpPullbackHint(st.name, ctx);
  const pbLong = pb && pb.dir > 0;
  const pbCard = pb ? `
    <div class="tp-card">
      <h4>\ud83e\uddf2 Class 11 \u00b7 Wide candle pullback entry (50% / 75%)</h4>
      <div class="tp-logic">
        <p>Last setup candle (${tpDate(pb.ts, ctx.tf !== '1d')} \u00b7 ${pbLong ? 'LONG' : 'SHORT'}) wide thi \u2014 range <b>${tpAxis(pb.rng)}</b> = <b>${pb.rngK.toFixed(1)}\u00d7ATR</b>. Breakout ke baad chase karne ki jagah pullback par limit entry se SL bahut chhota ho jata hai (11th video rule):</p>
        <p><b>\u25cf 50% entry</b> ${tpLevel(ctx.sym, pb.e50)} \u00b7 SL ${tpLevel(ctx.sym, pb.sl)} \u00b7 risk <b>${tpAxis(pb.r50)}</b> pts (${(pb.r50 / pb.e50 * 100).toFixed(2)}%) \u2014 safer fill, thoda bada SL.</p>
        <p><b>\u25cf 75% entry (aggressive)</b> ${tpLevel(ctx.sym, pb.e75)} \u00b7 SL ${tpLevel(ctx.sym, pb.sl)} \u00b7 risk <b>${tpAxis(pb.r75)}</b> pts (${(pb.r75 / pb.e75 * 100).toFixed(2)}%) \u2014 ${pbLong ? 'candle low' : 'candle high'} se sirf 25% range andar.</p>
        <p><b>Chase (candle ${pbLong ? 'high' : 'low'} + 0.06\u00d7ATR)</b> ${tpLevel(ctx.sym, pb.chase)} \u00b7 risk <b>${tpAxis(pb.rChase)}</b> pts \u2192 75% pullback se risk <b>${pb.cut.toFixed(0)}% kam</b>.</p>
        <p><b>Note:</b> ye last setup candle ka reference hai \u2014 fill tabhi jab price pullback kare (limit order); SL hamesha candle ke doosre extreme ke bahar; pullback aane se pehle opposing extreme toot gaya to setup cancel. Target 1R (pullback entry se) ya strategy ka normal target.</p>
      </div>
    </div>` : '';

  const chips = (stats.setups || []).slice(-7).reverse().map(s => {
    const longS = s.dir > 0;
    let cls = '', lbl = '';
    if (s.outcome === 'tp2') { cls = 'win'; lbl = 'T2 +3R'; }
    else if (s.outcome === 'tp1') { cls = 'win'; lbl = 'T1 +1.5R'; }
    else if (s.outcome === 'sl') { cls = 'sl'; lbl = 'SL \u22121R'; }
    else if (s.outcome === 'open') { cls = 'open'; lbl = 'Active'; }
    else if (s.outcome === 'timeout') { cls = ''; lbl = 'Timeout' + (s.rMult != null ? ' ' + tpRfmt(s.rMult) : ''); }
    else { cls = ''; lbl = 'Exit' + (s.rMult != null ? ' ' + tpRfmt(s.rMult) : ''); }
    const tip = `${longS ? 'LONG' : 'SHORT'} entry ${tpDate(s.ts, ctx.tf !== '1d')} \u00b7 Entry ${tpLevel(ctx.sym, s.entry)} \u00b7 SL ${tpLevel(ctx.sym, s.sl)} \u00b7 T1 ${tpLevel(ctx.sym, s.tp1)} \u00b7 T2 ${tpLevel(ctx.sym, s.tp2)}`;
    return `<span class="tp-chip ${cls}" title="${esc(tip)}">${longS ? '\u25b2' : '\u25bc'} ${tpDate(s.ts, false)} \u00b7 ${lbl}</span>`;
  }).join('');

  const histCard = `
    <div class="tp-card hist">
      <h4>\ud83d\udcdc Pichhle ${stats.bars} candles me is setup ka record</h4>
      ${c.total ? `
        <div class="tp-stats">
          <div class="tp-stat"><b>${c.total}</b><span>Setup bane</span></div>
          <div class="tp-stat g"><b>${c.target}</b><span>\ud83c\udfaf Target hit</span></div>
          <div class="tp-stat r"><b>${c.sl}</b><span>\ud83d\uded1 SL hit</span></div>
          <div class="tp-stat y"><b>${c.exit + c.timeout}</b><span>Exit / timeout</span></div>
        </div>
        <div class="tp-rate">
          Target rate: <b>${c.winRate == null ? '\u2014' : c.winRate.toFixed(0) + '%'}</b> (${c.target}/${stats.resolved} resolved)
          \u00b7 T1: <b>${c.tp1}</b> \u00b7 T2: <b>${c.tp2}</b>${c.open ? ` \u00b7 Abhi active: <b>${c.open}</b>` : ''}<br>
          Sample data: ${tpDate(stats.firstTs, false)} \u2013 ${tpDate(stats.lastTs, false)} \u00b7 Lab backtest: ${r.n} trades \u00b7 ${r.win.toFixed(0)}% win
        </div>
        ${chips ? `<div class="tp-chips" title="Recent setups (newest first)">${chips}</div>` : ''}
        ${stats.resolved > 0 && stats.resolved < 5 ? '<div class="tp-warn">Sample chhota hai (&lt;5 resolved setups) \u2014 ise strong proof na samjhein.</div>' : ''}
      ` : `<div class="tp-rate">In ${stats.bars} candles me is strategy ka koi setup nahi bana. Doosra timeframe ya zyada candles try karein.</div>`}
    </div>`;

  const note = `<div class="tp-note">\u26a0 Historical simulation: har setup ka entry signal candle ke close par, SL/T1/T2 us waqt ke ATR(14) se (1.5\u00d7ATR risk; T1 1.5R, T2 3R). Touch basis \u2014 fees/slippage nahi; ek hi candle me SL aur target dono touch ho to SL pehle maana gaya (conservative); setup strategy ke exit signal, max ${TP_MAX_HOLD} candles ya data end par band hota hai. Chart markers: \u25b2\u25bc setup entry \u00b7 <span class="up">green</span> target hit \u00b7 <span class="dn">red</span> SL \u00b7 grey exit/timeout \u00b7 gold active. Past performance future guarantee nahi \u2014 sirf educational analysis, financial advice nahi.</div>`;

  box.innerHTML = planCard + pbCard + logicCard + histCard + note;
}

/* ---------- canvas: candles + Entry/SL/T1/T2 zones + historical setup markers ---------- */
function tpDraw() {
  const st = tpState, cv = $('tpCanvas');
  if (!st || !cv) return;
  const wrap = cv.parentElement;
  const W = Math.max(200, Math.floor(wrap.clientWidth)), H = Math.max(150, Math.floor(wrap.clientHeight));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const ctx = st.ctx, k = ctx.k, D = ctx.D, n = k.length;
  const p = tpPlanFor();
  if (!p || n < 2) return;
  const long = p.dir > 0;
  const C = {
    up: '#3ddc97', dn: '#ff5c7a', txt: '#e6edf7', mut: '#8aa0bf', line: '#1d3557',
    cy: '#4fd1e8', gold: '#ffc857', t2: '#8be9fd', panel: '#081324'
  };

  const lv = {
    e: 'ENTRY ' + tpAxis(p.entry), sl: 'SL ' + tpAxis(p.sl),
    t1: 'T1 ' + tpAxis(p.tp1), t2: 'T2 ' + tpAxis(p.tp2)
  };
  g.font = 'bold 9.5px "JetBrains Mono", monospace';
  const tagW = Math.max(...Object.values(lv).map(t => g.measureText(t).width));
  const padL = 8, padR = Math.max(62, Math.min(150, Math.ceil(tagW + 16))), padT = 24, padB = 24;
  const plotR = W - padR, plotT = padT, plotB = H - padB;
  if (plotR - padL < 80 || plotB - plotT < 60) return;
  const planW = Math.max(68, Math.min(124, (plotR - padL) * 0.24));
  const lastX = plotR - planW;
  const availW = Math.max(60, lastX - padL);
  const showN = Math.max(30, Math.min(96, Math.floor(availW / 6.2)));
  const from = Math.max(0, n - showN);
  const count = n - from;
  const step = availW / count;
  const cw = Math.max(1.4, Math.min(9, step * 0.62));
  const X = i => padL + (i - from + 0.5) * step;

  /* price scale: visible candles + plan levels */
  let lo = Infinity, hi = -Infinity;
  for (let i = from; i < n; i++) { lo = Math.min(lo, D.l[i]); hi = Math.max(hi, D.h[i]); }
  [p.entry, p.sl, p.tp1, p.tp2].forEach(v => { if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
  const span = (hi - lo) || Math.abs(hi) * 0.01 || 1;
  const yMin = lo - span * 0.07, yMax = hi + span * 0.07;
  const Y = v => plotB - (v - yMin) / (yMax - yMin) * (plotB - plotT);

  const yE = Y(p.entry), ySL = Y(p.sl), yT1 = Y(p.tp1), yT2 = Y(p.tp2);
  const tagYs = [yE, ySL, yT1, yT2];

  /* horizontal grid + right axis labels (level tags ke saath overlap ho to skip) */
  g.font = '10px "JetBrains Mono", monospace'; g.textBaseline = 'middle';
  for (let q = 0; q <= 4; q++) {
    const y = plotT + (plotB - plotT) * q / 4;
    g.strokeStyle = 'rgba(29,53,87,.55)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(padL, Math.round(y) + .5); g.lineTo(plotR, Math.round(y) + .5); g.stroke();
    if (tagYs.every(ty => Math.abs(ty - y) > 12)) {
      const v = yMax - (yMax - yMin) * (y - plotT) / (plotB - plotT);
      g.fillStyle = C.mut; g.textAlign = 'left';
      g.fillText(tpAxis(v), plotR + 5, y);
    }
  }

  /* time labels — mobile par narrow width me sirf time / kam labels taaki overlap na ho */
  g.textAlign = 'center'; g.fillStyle = C.mut;
  g.font = (availW < 185 ? '8.5px' : '9.5px') + ' "JetBrains Mono", monospace';
  const compactTime = availW < 175 && ctx.tf !== '1d';
  const tSteps = Math.max(1, Math.min(6, Math.floor(availW / 105)));
  for (let q = 0; q <= tSteps; q++) {
    const i = from + Math.round((count - 1) * q / tSteps);
    const txt = compactTime ? tpTimeShort(k[i][0]) : tpDate(k[i][0], ctx.tf !== '1d');
    const half = Math.max(20, g.measureText(txt).width / 2 + 2);
    const x = Math.max(padL + half, Math.min(lastX - half, X(i)));
    g.fillText(txt, x, plotB + 12);
  }

  /* candles */
  for (let i = from; i < n; i++) {
    const up = D.c[i] >= D.o[i];
    const col = up ? C.up : C.dn;
    const x = X(i);
    g.strokeStyle = col; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, Y(D.h[i])); g.lineTo(x, Y(D.l[i])); g.stroke();
    const yo = Y(D.o[i]), yc = Y(D.c[i]);
    g.fillStyle = col;
    g.fillRect(x - cw / 2, Math.min(yo, yc), cw, Math.max(1, Math.abs(yc - yo)));
  }

  /* plan zone: risk (entry↔SL), reward (entry↔T1), extension (T1↔T2) */
  const zw = plotR - lastX;
  const zone = (y1, y2, fill) => {
    const a = Math.min(y1, y2), b = Math.max(y1, y2);
    g.fillStyle = fill;
    g.fillRect(lastX, a, zw, Math.max(1, b - a));
  };
  zone(yE, ySL, 'rgba(255,92,122,.14)');
  zone(yE, yT1, 'rgba(61,220,151,.14)');
  zone(yT1, yT2, 'rgba(79,209,232,.10)');

  /* separators + labels */
  g.strokeStyle = 'rgba(79,209,232,.4)'; g.setLineDash([3, 3]); g.lineWidth = 1;
  g.beginPath(); g.moveTo(lastX + .5, plotT); g.lineTo(lastX + .5, plotB); g.stroke();
  g.setLineDash([]);
  g.font = 'bold 8.5px "JetBrains Mono", monospace'; g.textBaseline = 'middle';
  g.fillStyle = C.cy; g.textAlign = 'right';
  g.fillText('NOW', lastX - 3, 11);
  g.fillStyle = long ? C.up : C.dn; g.textAlign = 'center';
  g.fillText((long ? '\u25b2 LONG' : '\u25bc SHORT') + ' PLAN', lastX + zw / 2, 11);
  g.fillStyle = C.mut; g.font = '8.5px "JetBrains Mono", monospace';
  g.fillText('R:R 1:1.5', lastX + zw / 2, plotB - 17);
  g.fillText('& 1:3', lastX + zw / 2, plotB - 7);

  /* historical setup markers (entry candle ke neeche/upar) */
  (st.stats.setups || []).forEach(s => {
    if (s.e < from || s.e >= n) return;
    const x = X(s.e), upDir = s.dir > 0;
    const col = (s.outcome === 'tp2' || s.outcome === 'tp1') ? C.up : s.outcome === 'sl' ? C.dn : s.outcome === 'open' ? C.gold : '#7d93b0';
    const baseY = upDir ? Y(D.l[s.e]) + 6 : Y(D.h[s.e]) - 6;
    g.fillStyle = col; g.strokeStyle = '#04101f'; g.lineWidth = 1;
    g.beginPath();
    if (upDir) { g.moveTo(x, baseY - 2); g.lineTo(x - 3.6, baseY + 4); g.lineTo(x + 3.6, baseY + 4); }
    else { g.moveTo(x, baseY + 2); g.lineTo(x - 3.6, baseY - 4); g.lineTo(x + 3.6, baseY - 4); }
    g.closePath(); g.fill(); g.stroke();
    const code = s.outcome === 'tp2' ? 'T2' : s.outcome === 'tp1' ? 'T1' : s.outcome === 'sl' ? 'SL' : s.outcome === 'open' ? 'ON' : 'EX';
    g.font = 'bold 7.5px "JetBrains Mono", monospace'; g.fillStyle = col; g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillText(code, x, upDir ? baseY + 6 : baseY - 14);
  });
  g.textBaseline = 'middle';

  /* plan level lines */
  const line = (y, col, w) => {
    g.strokeStyle = col; g.lineWidth = w || 1.25; g.setLineDash([5, 4]);
    g.beginPath(); g.moveTo(padL, Math.round(y) + .5); g.lineTo(plotR, Math.round(y) + .5); g.stroke();
    g.setLineDash([]);
  };
  line(ySL, C.dn); line(yT2, C.t2); line(yT1, C.up); line(yE, C.txt, 1.5);

  /* right axis price tags */
  const tag = (y, col, txt, filled) => {
    g.font = 'bold 9.5px "JetBrains Mono", monospace';
    const tw = Math.min(padR - 4, g.measureText(txt).width + 9);
    const x = W - tw - 2, th = 14, r = 3, yy = y - th / 2;
    g.fillStyle = filled ? col : '#081324f2';
    g.strokeStyle = col; g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x + r, yy); g.lineTo(x + tw - r, yy); g.quadraticCurveTo(x + tw, yy, x + tw, yy + r);
    g.lineTo(x + tw, yy + th - r); g.quadraticCurveTo(x + tw, yy + th, x + tw - r, yy + th);
    g.lineTo(x + r, yy + th); g.quadraticCurveTo(x, yy + th, x, yy + th - r);
    g.lineTo(x, yy + r); g.quadraticCurveTo(x, yy, x + r, yy); g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = filled ? '#04121f' : col; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(txt, x + 4.5, y + .5);
  };
  tag(yE, C.txt, lv.e, true);
  tag(ySL, C.dn, lv.sl, false);
  tag(yT1, C.up, lv.t1, false);
  tag(yT2, C.t2, lv.t2, false);
}

/* ---------- wiring ---------- */
function bindTradePlan() {
  const el = $('tradePlan');
  if (!el || el.dataset.bound === '1') return;
  el.dataset.bound = '1';
  el.addEventListener('click', e => {
    if (!tpState) return;
    if (e.target.closest('#tpClose')) { tpHide(); return; }
    const sb = e.target.closest('[data-tp-side]');
    if (sb) { tpSelectSide(sb.dataset.tpSide); return; }
    if (e.target.closest('#tpChat')) {
      if (typeof explainStrategy === 'function') explainStrategy(tpState.name);
      return;
    }
    if (e.target.closest('#tpPaper')) {
      const p = tpPlanFor();
      if (p && typeof qposShow === 'function') {
        qposShow(tpState.side, { name: tpState.name, entry: p.entry, stopLoss: p.sl, target1: p.tp1 }, false);
      }
      return;
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !tpState) return;
    const nm = $('newsModal');
    if (nm && nm.classList.contains('on')) return;   // news modal apna Esc khud handle karega
    tpHide();
  });
  let rz = null;
  window.addEventListener('resize', () => {
    if (!tpState) return;
    clearTimeout(rz);
    rz = setTimeout(() => {
      if (!tpState) return;
      tpRender();
    }, 150);
  });
}
