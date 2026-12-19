/* ==========================================================================
   Trading Command Deck - PDF Playbook:
   CPR + straddle planner, option payoff calculator (spreads/straddles/condor),
   Van Tharp R-multiple expectancy, and PDF setup scanners (Bollinger,
   CPR wide/tight, opening gap 5m). All levels come from live fetched candles;
   option premiums are user inputs (or clearly-labelled BS examples).
   ========================================================================== */

const PB_STEP = 19800000; // IST offset in ms

function pbIstParts(ts) {
  const d = new Date(ts + PB_STEP);
  return {
    date: d.toISOString().slice(0, 10),
    hm: d.getUTCHours() * 60 + d.getUTCMinutes(),
    hhmm: String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0')
  };
}
function pbIstNow() {
  const d = new Date(Date.now() + PB_STEP);
  return { date: d.toISOString().slice(0, 10), mins: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
/* Indian daily data me market hours ke dauran aaj ka partial candle aa sakta hai.
   Use last COMPLETED daily candle (after 15:35 IST today's bar is treated complete).
   Non-India (crypto/forex) daily bars: complete only when the bar opened >= 24h ago. */
function pbDailyComplete(k, sym) {
  if (!Array.isArray(k) || !k.length) return [];
  const now = pbIstNow();
  const lastTs = k[k.length - 1][0];
  const last = pbIstParts(lastTs);
  const src = (SYM[sym] && SYM[sym].src) || 'in';
  if (src === 'in') {
    if (last.date === now.date && now.mins < 15 * 60 + 35) return k.slice(0, -1);
    return k;
  }
  if (Date.now() - lastTs < 24 * 3600 * 1000 - 60000) return k.slice(0, -1);
  return k;
}
/* Latest CLOSED candle index for a timeframe (skips forming candle).
   NSE/BSE session 09:15-15:30 IST; non-India (crypto/forex) trades round the clock. */
function pbLastClosedIdx(k, sym, tfMs) {
  const n = k.length;
  const src = (SYM[sym] && SYM[sym].src) || 'in';
  const lastTs = k[n - 1][0];
  if (src === 'in') {
    const now = pbIstNow();
    const open = now.mins >= 9 * 60 + 15 && now.mins < 15 * 60 + 30;
    if (open && Date.now() - lastTs < tfMs) return Math.max(0, n - 2);
    return n - 1;
  }
  return Date.now() - lastTs < tfMs - 5000 ? Math.max(0, n - 2) : n - 1;
}
function pbFmtDate(ts) {
  return new Date(ts).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' });
}

/* ==========================================================================
   1) CPR (Central Pivot Range) + short straddle planner
   ========================================================================== */
let pbcAtr = null, pbcToken = 0, pbcLoadedSym = '';

function pbCprCalc(h, l, c, atrVal) {
  const pivot = (h + l + c) / 3;
  const bcRaw = (h + l) / 2;
  const tcRaw = 2 * pivot - bcRaw;               // TC = Pivot + (Pivot - BC)
  const tc = Math.max(tcRaw, bcRaw), bc = Math.min(tcRaw, bcRaw);
  const width = Math.abs(tcRaw - bcRaw);          // CPR width = |TC - BC|
  const atrOk = Number.isFinite(atrVal) && atrVal > 0;
  const ratio = atrOk ? width / atrVal : null;
  const wide = atrOk ? width >= 0.5 * atrVal : null; // wide CPR filter (approx: >= 0.5 x ATR14)
  return { pivot, bc, tc, width, widthPct: pivot ? width / pivot * 100 : 0, ratio, wide, atr: atrOk ? atrVal : null };
}

function pbAtmStep(sym, spot) {
  if (sym === 'NIFTY 50') return 50;
  if (sym === 'BANK NIFTY') return 100;
  if (sym === 'SENSEX') return 100;
  if (!(spot > 0)) return 50;
  if (spot < 500) return 10;
  if (spot < 1000) return 20;
  if (spot < 5000) return 50;
  if (spot < 20000) return 100;
  return 500;
}
function pbAtmStrike(sym, spot) {
  const step = pbAtmStep(sym, spot);
  return Math.round(spot / step) * step;
}

function pbcCalc() {
  const out = $('pbcOut'), plan = $('pbcPlan');
  if (!out) return;
  const h = num($('pbcH').value), l = num($('pbcL').value), c = num($('pbcC').value);
  const sym = $('pbcSym').value, spot = num($('pbcSpot').value), prem = num($('pbcPrem').value);
  if (!(h > 0) || !(l > 0) || !(c > 0)) {
    out.innerHTML = '<div class="mut">Prev High, Low, Close bharo (ya \u201cDaily se bharo\u201d dabayein).</div>';
    plan.innerHTML = '';
    return;
  }
  if (l > h) { out.innerHTML = '<div class="rkerr">Prev Low, High se bada nahi ho sakta.</div>'; plan.innerHTML = ''; return; }
  const r = pbCprCalc(h, l, c, pbcAtr);
  let verdict, cls;
  if (r.wide === null) {
    verdict = 'ATR abhi load nahi hua \u2014 symbol select karke \u201cDaily se bharo\u201d dabayein taaki wide/tight CPR classify ho sake.';
    cls = 'mut';
  } else if (r.wide) {
    verdict = 'WIDE CPR (width \u2265 0.5\u00d7ATR) \u2014 sideways / range-bound day expected. Wide-CPR short straddle ka setup; directional breakout chase na karein.';
    cls = 'pb-gold';
  } else {
    verdict = 'TIGHT / NORMAL CPR (width < 0.5\u00d7ATR) \u2014 trending day possible. Wide-CPR short straddle avoid karein; directional breakout dekhein.';
    cls = 'pb-cy';
  }
  out.innerHTML = `
    <div class="rk-grid pb-grid6">
      <div><span class="k">TC (top)</span><span class="v">${fmtPrice(r.tc)}</span></div>
      <div><span class="k">Pivot</span><span class="v">${fmtPrice(r.pivot)}</span></div>
      <div><span class="k">BC (bottom)</span><span class="v">${fmtPrice(r.bc)}</span></div>
      <div><span class="k">CPR width</span><span class="v">${fmtPrice(r.width)}</span></div>
      <div><span class="k">Width %</span><span class="v">${r.widthPct.toFixed(2)}%</span></div>
      <div><span class="k">vs ATR14</span><span class="v">${r.ratio == null ? '\u2014' : r.ratio.toFixed(2) + '\u00d7'}</span></div>
    </div>
    <div class="pb-verdict ${cls}">${esc(verdict)}</div>`;

  let dyn = '';
  if (spot > 0) {
    const atm = pbAtmStrike(sym, spot);
    dyn += `<div><b>Approx ATM:</b> ${fmtPrice(atm)} <span class="mut">(strike step ${pbAtmStep(sym, spot)})</span></div>`;
    if (prem > 0) {
      dyn += `<div><b>Short straddle BEs:</b> upper <b class="up">${fmtPrice(atm + prem)}</b> \u00b7 lower <b class="dn">${fmtPrice(atm - prem)}</b>
        <span class="mut">(combined premium ${fmtPrice(prem)} pts; optional spot ${fmtPrice(spot)})</span></div>
        <div><b>Max profit:</b> ${fmtPrice(prem)} points \u00d7 lot (agar expiry par index ATM strike par pin ho; costs se pehle). Breakevens ke bahar loss badhta jata hai.</div>`;
    } else {
      dyn += `<div class="mut">Combined straddle premium (points) bharo \u2192 breakeven aur max-profit points dikh jayenge.</div>`;
    }
  }
  plan.innerHTML = `
    ${dyn ? `<div class="pb-rules">${dyn}</div>` : ''}
    <div class="pb-rules">
      <div><b>PDF rules \u00b7 Bank Nifty wide-CPR short straddle:</b> ATM CE + ATM PE sell karo; entry <b>10:05 AM</b>, per-leg SL = entry premium <b>+40 points</b>, exit <b>3:10 PM</b>.</div>
      <div><b>Nifty variant:</b> per-leg SL = entry premium <b>+50%</b>, exit ~<b>3:15 PM</b> (ya achha profit dikhe to jaldi book karo \u2014 PDF example Rs.1,500\u20132,000).</div>
      <div><b>Risk:</b> short straddle me unlimited upside risk + margin chahiye; gap/news/event days skip karein. Historical PDF rules hain \u2014 live use se pehle backtest/paper karein.</div>
    </div>`;
}

async function pbcFill(manual) {
  const sym = $('pbcSym').value;
  if (!SYM[sym]) return;
  const btn = $('pbcFill'), token = ++pbcToken;
  btn.disabled = true;
  btn.textContent = 'Loading\u2026';
  try {
    const k = await klFor(SYM[sym].src, sym, '1d', 70);
    if (token !== pbcToken) return;
    const bars = pbDailyComplete(k, sym);
    if (bars.length < 5) throw new Error('daily candles kam hain');
    const D = OHLC(bars), i = bars.length - 1;
    pbcAtr = bars.length >= 15 ? (atr(D.h, D.l, D.c, 14).at(-1) || null) : null;
    pbcLoadedSym = sym;
    $('pbcH').value = +D.h[i].toFixed(6);
    $('pbcL').value = +D.l[i].toFixed(6);
    $('pbcC').value = +D.c[i].toFixed(6);
    const live = PR[sym];
    $('pbcSpot').value = +(live && live.p > 0 ? live.p : D.c[i]).toFixed(6);
    pbcCalc();
    if (manual) toast(`${sym}: daily candle (${pbFmtDate(bars[i][0])}) se H/L/C bhar diya`, 'ok');
  } catch (e) {
    if (token !== pbcToken) return;
    pbcAtr = null;
    pbcCalc();
    if (manual) toast('Daily candles nahi mile: ' + (e.message || e), 'warn');
  } finally {
    if (token === pbcToken) { btn.disabled = false; btn.textContent = '\u21bb Daily se bharo'; }
  }
}

function bindCpr() {
  const sel = $('pbcSym');
  sel.innerHTML = ALL.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  sel.value = SYM['BANK NIFTY'] ? 'BANK NIFTY' : ALL[0];
  ['pbcH', 'pbcL', 'pbcC', 'pbcSpot', 'pbcPrem'].forEach(id => {
    $(id).addEventListener('input', pbcCalc);
    $(id).addEventListener('change', pbcCalc);
  });
  sel.addEventListener('change', () => { pbcAtr = null; pbcLoadedSym = ''; pbcCalc(); pbcFill(false); });
  $('pbcFill').onclick = () => pbcFill(true);
  pbcFill(false);
}

/* ==========================================================================
   2) Option strategy payoff calculator
   ========================================================================== */
const OP_PRESETS = {
  bull_call: {
    label: 'Bull Call Spread \u00b7 debit \u00b7 bullish',
    note: 'Buy lower-strike CE + sell higher-strike CE. Debit spread \u2014 bullish directional view; max loss = net debit, max profit = width \u2212 debit. Time decay (theta) long options ko nuksan pahunchata hai, isliye jaldi move chahiye.',
    legs: [{ s: 1, t: 'C', off: 0 }, { s: -1, t: 'C', off: 1 }]
  },
  bear_put: {
    label: 'Bear Put Spread \u00b7 debit \u00b7 bearish',
    note: 'Buy higher-strike PE + sell lower-strike PE. Debit spread \u2014 bearish directional view; max loss = net debit, max profit = width \u2212 debit. PDF example: CROMPTON 430/420 PE, debit 4, BEP 426.',
    legs: [{ s: 1, t: 'P', off: 0 }, { s: -1, t: 'P', off: -1 }]
  },
  bear_call: {
    label: 'Bear Call Spread \u00b7 credit \u00b7 bearish',
    note: 'Sell lower-strike CE + buy higher-strike CE. Credit spread \u2014 neutral-to-bearish view; theta favourable, max profit = net credit, max loss = width \u2212 credit. PDF: credit spreads time decay kamane ke liye, debit spreads directional view ke liye.',
    legs: [{ s: -1, t: 'C', off: 0 }, { s: 1, t: 'C', off: 1 }]
  },
  bull_put: {
    label: 'Bull Put Spread \u00b7 credit \u00b7 bullish',
    note: 'Sell higher-strike PE + buy lower-strike PE. Credit spread \u2014 neutral-to-bullish view; theta favourable, max profit = net credit, max loss = width \u2212 credit.',
    legs: [{ s: -1, t: 'P', off: 0 }, { s: 1, t: 'P', off: -1 }]
  },
  long_straddle: {
    label: 'Long Straddle \u00b7 debit \u00b7 big move expected',
    note: 'Buy ATM CE + buy ATM PE. Bada move kisi bhi direction me chahiye; max loss = net debit (dono premium), upper BEP = strike + debit, lower BEP = strike \u2212 debit. Time decay aur IV crush nuksan karte hain.',
    legs: [{ s: 1, t: 'C', off: 0 }, { s: 1, t: 'P', off: 0 }]
  },
  short_straddle: {
    label: 'Short Straddle \u00b7 credit \u00b7 sideways',
    note: 'Sell ATM CE + sell ATM PE. Sideways/range-bound view; max profit = net credit (expiry par ATM par), BEs = strike \u00b1 credit; unlimited upside risk + margin. Wide CPR days ka PDF setup.',
    legs: [{ s: -1, t: 'C', off: 0 }, { s: -1, t: 'P', off: 0 }]
  },
  long_strangle: {
    label: 'Long Strangle \u00b7 debit \u00b7 big move expected',
    note: 'Buy OTM PE (ATM\u22121) + buy OTM CE (ATM+1). Straddle se sasta debit, par move bada chahiye; max loss = net debit; BEs premiums ke bahar.',
    legs: [{ s: 1, t: 'P', off: -1 }, { s: 1, t: 'C', off: 1 }]
  },
  short_strangle: {
    label: 'Short Strangle \u00b7 credit \u00b7 sideways range',
    note: 'Sell OTM PE (ATM\u22121) + sell OTM CE (ATM+1). Straddle se kam credit, par wider breakevens; unlimited risk, margin zaroori.',
    legs: [{ s: -1, t: 'P', off: -1 }, { s: -1, t: 'C', off: 1 }]
  },
  iron_condor: {
    label: 'Iron Condor \u00b7 credit \u00b7 range-bound',
    note: 'Sell OTM PE (ATM\u22121) + buy further OTM PE (ATM\u22122), aur sell OTM CE (ATM+1) + buy further OTM CE (ATM+2). Range-bound credit spread; max profit = net credit, max loss = wing width \u2212 credit.',
    legs: [{ s: 1, t: 'P', off: -2 }, { s: -1, t: 'P', off: -1 }, { s: -1, t: 'C', off: 1 }, { s: 1, t: 'C', off: 2 }]
  }
};

/* tiny Black-Scholes (r=0) sirf example premiums ke liye */
function pbNormCdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp(-x * x / 2);
  const p = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - p : p;
}
function pbBS(S, K, T, vol, isCall) {
  if (!(S > 0) || !(K > 0) || !(T > 0) || !(vol > 0)) return 0;
  const v = vol * Math.sqrt(T), d1 = (Math.log(S / K) + v * v / 2) / v, d2 = d1 - v;
  return isCall ? S * pbNormCdf(d1) - K * pbNormCdf(d2) : K * pbNormCdf(-d2) - S * pbNormCdf(-d1);
}
function pbExamplePremium(S, K, type) {
  return Math.max(0.05, pbBS(S, K, 7 / 365, 0.15, type === 'C'));
}

/* Expiry payoff (P&L, account currency) for legs [{side:+1/-1,type:'C'/'P',strike,premium}], multiplied by unit multiplier */
function pbAnalyzePayoff(legs, mult) {
  const strikes = [...new Set(legs.map(l => l.strike))].sort((a, b) => a - b);
  const f = S => legs.reduce((a, l) => a + l.side * ((l.type === 'C' ? Math.max(S - l.strike, 0) : Math.max(l.strike - S, 0)) - l.prem), 0) * mult;
  const netCredit = -legs.reduce((a, l) => a + l.side * l.prem, 0) * mult;
  const slopeInf = legs.reduce((a, l) => a + (l.type === 'C' ? l.side : 0), 0) * mult;
  const f0 = f(0);
  const vals = [f0, ...strikes.map(f)];
  const maxProfit = slopeInf > 0 ? Infinity : Math.max(...vals);
  const minPayoff = slopeInf < 0 ? -Infinity : Math.min(...vals);
  const maxLoss = minPayoff === -Infinity ? Infinity : Math.max(0, -minPayoff);

  const roots = [];
  const knots = [0, ...strikes];
  for (let i = 0; i < knots.length - 1; i++) {
    const a = knots[i], b = knots[i + 1], fa = f(a), fb = f(b);
    if (Math.abs(fa) < 1e-9) roots.push(a);
    if (fa * fb < 0) roots.push(a + (b - a) * (-fa) / (fb - fa));
  }
  const lastK = strikes[strikes.length - 1];
  if (Math.abs(f(lastK)) < 1e-9) roots.push(lastK);
  if (Math.abs(slopeInf) > 1e-9) {
    const root = lastK - f(lastK) / slopeInf;
    if (root > lastK + 1e-9) roots.push(root);
  }
  const seen = [];
  roots.map(r => +r.toFixed(4)).sort((a, b) => a - b).forEach(r => {
    if (!seen.length || Math.abs(r - seen[seen.length - 1]) > 0.01) seen.push(r);
  });
  return { netCredit, maxProfit, minPayoff, maxLoss, breakevens: seen, strikes, payoff: f, slopeInf };
}

let opLegsBuilt = false, opSpotTouched = false;
const PB_OP_SYM_KEY = 'td2_pb_op_sym';

function pbLegRow(i) {
  return `<div class="op-leg" id="opRow${i}">
    <input type="checkbox" id="opOn${i}" title="Leg on/off">
    <select id="opSide${i}" class="inp" title="Buy / Sell"><option value="1">BUY</option><option value="-1">SELL</option></select>
    <select id="opType${i}" class="inp" title="Call / Put"><option value="C">CE</option><option value="P">PE</option></select>
    <input id="opStrike${i}" class="inp" type="number" step="any" inputmode="decimal" placeholder="Strike" aria-label="Strike ${i + 1}">
    <input id="opPrem${i}" class="inp" type="number" step="any" inputmode="decimal" placeholder="Premium" aria-label="Premium ${i + 1}">
  </div>`;
}

function opSyncLegs() {
  for (let i = 0; i < 4; i++) {
    const on = $('opOn' + i).checked;
    ['opSide', 'opType', 'opStrike', 'opPrem'].forEach(p => { $(p + i).disabled = !on; });
    $('opRow' + i).classList.toggle('off', !on);
  }
}

function opNote(key) {
  const el = $('opNote');
  if (!el) return;
  const p = OP_PRESETS[key];
  el.innerHTML = `${p ? `<b>${esc(p.label.split(' \u00b7 ')[0])}:</b> ${esc(p.note)}<br>` : ''}<span class="mut">Default premiums sirf example hain (Black-Scholes approx: IV 15%, 7 din) \u2014 apne broker ki option chain ke actual premiums daalein. Payoff expiry par, costs/brokerage se pehle; strikes/premiums legs me edit kar sakte hain.</span>`;
}

function opApplyPreset(announce) {
  const spot = num($('opSpot').value);
  const key = $('opPreset').value, p = OP_PRESETS[key];
  if (!p) return;
  if (!(spot > 0)) { toast('Pehle Spot / underlying price bharo.', 'warn'); return; }
  const sym = $('opSym').value || 'NIFTY 50';
  const step = pbAtmStep(sym, spot), atm = Math.round(spot / step) * step;
  for (let i = 0; i < 4; i++) {
    const on = $('opOn' + i), leg = p.legs[i];
    on.checked = !!leg;
    if (leg) {
      $('opSide' + i).value = String(leg.s);
      $('opType' + i).value = leg.t;
      const K = atm + leg.off * step;
      $('opStrike' + i).value = +K.toFixed(6);
      $('opPrem' + i).value = +pbExamplePremium(spot, K, leg.t).toFixed(2);
    } else {
      $('opStrike' + i).value = '';
      $('opPrem' + i).value = '';
    }
  }
  opSyncLegs();
  opNote(key);
  opRecalc();
  if (announce) toast(`${p.label.split(' \u00b7 ')[0]} example values bhar di gayi (spot ${fmtPrice(spot)}, ATM ${fmtPrice(atm)})`, 'ok');
}

function opDraw(res, spot) {
  const cv = $('opChart');
  if (!cv) return;
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  if (!res || !(spot > 0)) return;
  const strikes = res.strikes, minK = strikes[0], maxK = strikes[strikes.length - 1];
  const span = Math.max(maxK - minK, maxK * 0.03, 1);
  const lo = Math.max(0, Math.min(spot, minK) - span), hi = Math.max(spot, maxK) + span;
  const N = 180, xs = [], ys = [];
  for (let i = 0; i <= N; i++) {
    const x = lo + (hi - lo) * i / N;
    xs.push(x); ys.push(res.payoff(x));
  }
  let ymin = Math.min(0, ...ys), ymax = Math.max(0, ...ys);
  if (ymax - ymin < 1e-9) { ymax += 1; ymin -= 1; }
  const pad = (ymax - ymin) * 0.12;
  ymax += pad; ymin -= pad;
  const PL = 42, PR = 10, PT = 10, PBm = 18;
  const X = v => PL + (v - lo) / (hi - lo) * (W - PL - PR);
  const Y = v => PT + (ymax - v) / (ymax - ymin) * (H - PT - PBm);
  ctx.font = '10px "JetBrains Mono", monospace';
  // zero line
  const y0 = Y(0);
  ctx.strokeStyle = '#4fd1e855'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(PL, y0); ctx.lineTo(W - PR, y0); ctx.stroke();
  // strikes
  ctx.strokeStyle = '#1d355788'; ctx.setLineDash([3, 4]);
  strikes.forEach(k => {
    if (k < lo || k > hi) return;
    ctx.beginPath(); ctx.moveTo(X(k), PT); ctx.lineTo(X(k), H - PBm); ctx.stroke();
  });
  ctx.setLineDash([]);
  // spot line
  ctx.strokeStyle = '#a78bfa88'; ctx.setLineDash([2, 3]);
  ctx.beginPath(); ctx.moveTo(X(spot), PT); ctx.lineTo(X(spot), H - PBm); ctx.stroke();
  ctx.setLineDash([]);
  // payoff curve
  ctx.strokeStyle = '#4fd1e8'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
  ctx.beginPath();
  xs.forEach((x, i) => i ? ctx.lineTo(X(x), Y(ys[i])) : ctx.moveTo(X(x), Y(ys[i])));
  ctx.stroke();
  // breakeven markers
  ctx.fillStyle = '#ffc857';
  res.breakevens.forEach(b => {
    if (b < lo || b > hi) return;
    ctx.beginPath(); ctx.arc(X(b), y0, 3, 0, Math.PI * 2); ctx.fill();
  });
  // labels
  ctx.fillStyle = '#8aa0bf';
  ctx.textAlign = 'left';
  ctx.fillText(fmtPrice(ymax), 2, PT + 8);
  ctx.fillText(fmtPrice(ymin), 2, H - PBm - 2);
  ctx.fillText(fmtPrice(lo), PL, H - 5);
  ctx.textAlign = 'right';
  ctx.fillText(fmtPrice(hi), W - PR, H - 5);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a78bfa';
  ctx.fillText('Spot', X(spot), H - 5);
  if (res.breakevens.length) {
    ctx.fillStyle = '#ffc857';
    const bx = X(res.breakevens[0]);
    ctx.fillText('BE ' + fmtPrice(res.breakevens[0]), Math.max(PL + 20, Math.min(W - PR - 24, bx)), Math.max(PT + 9, y0 - 5));
  }
}

function opRecalc() {
  const out = $('opOut');
  if (!out) return;
  const spot = num($('opSpot').value), lot = num($('opLot').value), lots = num($('opLots').value);
  const legs = [];
  let bad = '';
  for (let i = 0; i < 4; i++) {
    if (!$('opOn' + i).checked) continue;
    const side = +$('opSide' + i).value, type = $('opType' + i).value;
    const K = num($('opStrike' + i).value), prem = num($('opPrem' + i).value);
    if (!(K > 0)) { bad = `Leg ${i + 1}: strike sahi bharo.`; break; }
    if (!(prem >= 0)) { bad = `Leg ${i + 1}: premium sahi bharo.`; break; }
    legs.push({ side, type, strike: K, prem });
  }
  if (!bad && !legs.length) bad = 'Kam se kam ek leg ON karo.';
  if (!bad && !(spot > 0)) bad = 'Spot (underlying price) bharo.';
  if (!bad && !(lot > 0)) bad = 'Lot size 1 ya zyada hona chahiye.';
  if (!bad && !(lots > 0)) bad = 'Lots 1 ya zyada hone chahiye.';
  if (bad) {
    out.innerHTML = `<div class="rkerr">${esc(bad)}</div>`;
    opDraw(null, spot);
    return;
  }
  const mult = lot * lots;
  const res = pbAnalyzePayoff(legs, mult);
  const ncLabel = res.netCredit >= 0 ? 'Net credit' : 'Net debit';
  const mp = res.maxProfit === Infinity ? 'Unlimited' : '\u20b9' + fmtMoney(res.maxProfit);
  const ml = res.maxLoss === Infinity ? 'Unlimited' : '\u20b9' + fmtMoney(res.maxLoss);
  const be = res.breakevens.length ? res.breakevens.map(v => fmtPrice(v)).join(' \u00b7 ') : '\u2014';
  const rr = Number.isFinite(res.maxProfit) && Number.isFinite(res.maxLoss) && res.maxLoss > 0 ? res.maxProfit / res.maxLoss : null;
  const pnlAtSpot = res.payoff(spot);
  const span = Math.max(res.strikes[res.strikes.length - 1] - res.strikes[0], res.strikes[res.strikes.length - 1] * 0.02, 1);
  const lo = Math.max(0, Math.min(spot, res.strikes[0]) - span * 0.6);
  const hi = Math.max(spot, res.strikes[res.strikes.length - 1]) + span * 0.6;
  const pts = [];
  for (let i = 0; i < 7; i++) pts.push(lo + (hi - lo) * i / 6);
  out.innerHTML = `
    <div class="rk-grid">
      <div><span class="k">${ncLabel}</span><span class="v ${res.netCredit >= 0 ? 'up' : ''}">\u20b9${fmtMoney(Math.abs(res.netCredit))}</span></div>
      <div><span class="k">Max profit</span><span class="v up">${mp}</span></div>
      <div><span class="k">Max loss</span><span class="v dn">${ml}</span></div>
      <div><span class="k">Breakeven${res.breakevens.length > 1 ? 's' : ''}</span><span class="v pb-be">${be}</span></div>
      <div><span class="k">Reward / risk</span><span class="v ${rr != null && rr >= 1 ? 'up' : rr != null ? 'warn' : ''}">${rr != null ? rr.toFixed(2) + '\u00d7' : '\u2014'}</span></div>
      <div><span class="k">Lot \u00d7 lots</span><span class="v">${fmtQty(lot)} \u00d7 ${fmtQty(lots)}</span></div>
    </div>
    <div class="rk-note">Spot <b>${fmtPrice(spot)}</b> par expiry P&amp;L: <b class="${pnlAtSpot >= 0 ? 'up' : 'dn'}">${signedMoney(pnlAtSpot).replace('\u2212', '-\u20b9').replace('+', '+\u20b9')}</b>
      ${res.breakevens.length ? ` \u00b7 BE: <b>${be}</b>` : ''} \u00b7 Payoff expiry par, costs se pehle (1 unit points \u00d7 lot size \u00d7 lots).</div>
    <div class="pb-tblwrap"><table class="tbl pb-tbl">
      <thead><tr><th>Expiry spot</th><th class="num">P&amp;L</th><th class="num">Per lot</th></tr></thead>
      <tbody>${pts.map(p => {
        const v = res.payoff(p);
        return `<tr><td class="mono">${fmtPrice(p)}</td><td class="num ${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '+' : '\u2212'}\u20b9${fmtMoney(Math.abs(v))}</td><td class="num ${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '+' : '\u2212'}\u20b9${fmtMoney(Math.abs(v / lots))}</td></tr>`;
      }).join('')}</tbody>
    </table></div>`;
  opDraw(res, spot);
}

function opLoadLiveSpot(announce) {
  const sym = $('opSym').value;
  const d = PR[sym];
  if (!d || !(d.p > 0)) { if (announce) toast('Live price abhi nahi aaya, 2 second baad try karein.', 'warn'); return false; }
  $('opSpot').value = +d.p.toFixed(6);
  if (announce) toast(`${sym} live spot: ${fmtCurPrice(sym, d.p)}`, 'ok');
  return true;
}

function bindOptionCalc() {
  if ($('opLegs')) {
    $('opLegs').innerHTML = pbLegRow(0) + pbLegRow(1) + pbLegRow(2) + pbLegRow(3);
  }
  const symSel = $('opSym');
  symSel.innerHTML = ALL.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  symSel.value = SYM['NIFTY 50'] ? 'NIFTY 50' : ALL[0];
  $('opPreset').innerHTML = Object.keys(OP_PRESETS).map(k => `<option value="${k}">${esc(OP_PRESETS[k].label)}</option>`).join('');
  $('opLot').value = store.get('td2_pb_lot', 75);
  $('opLots').value = store.get('td2_pb_lots', 1);
  ['opSpot', 'opLot', 'opLots'].forEach(id => $(id).addEventListener('input', opRecalc));
  ['opLot', 'opLots'].forEach(id => $(id).addEventListener('change', () => {
    store.set('td2_pb_lot', num($('opLot').value) || 75);
    store.set('td2_pb_lots', num($('opLots').value) || 1);
  }));
  $('opSpot').addEventListener('input', () => { opSpotTouched = true; opRecalc(); });
  $('opLegs').addEventListener('input', opRecalc);
  $('opLegs').addEventListener('change', e => { if (e.target.type === 'checkbox') opSyncLegs(); opRecalc(); });
  $('opPreset').addEventListener('change', () => opApplyPreset(true));
  $('opApply').onclick = () => opApplyPreset(true);
  $('opLive').onclick = () => { if (opLoadLiveSpot(true)) { opRecalc(); } };
  symSel.addEventListener('change', () => { if (opLoadLiveSpot(false)) { opSpotTouched = false; opApplyPreset(false); } });

  // initial spot: live price if already polled, else fetch /api/prices once (warm cache = fast)
  const initSpot = (useLive) => {
    if (opSpotTouched && !useLive) return;
    if (opLoadLiveSpot(false)) { opSpotTouched = false; opApplyPreset(false); return; }
    $('opSpot').value = $('opSpot').value || 25000;
    opApplyPreset(false);
  };
  initSpot(false);
  setTimeout(() => {
    if (!opSpotTouched && !(PR[symSel.value] && PR[symSel.value].p > 0)) {
      fetch('/api/prices', { cache: 'no-store' }).then(r => r.json()).then(d => {
        if (d && !d.error && d[symSel.value] && !opSpotTouched && !(PR[symSel.value] && PR[symSel.value].p > 0)) {
          $('opSpot').value = +d[symSel.value].p.toFixed(6);
          opApplyPreset(false);
        }
      }).catch(() => {});
    }
  }, 900);
}

/* ==========================================================================
   3) R-multiple expectancy (Van Tharp)
   ========================================================================== */
function pbExpectancy(winPct, avgWinR, avgLossR, n) {
  const w = winPct / 100, l = 1 - w;
  const expectancyR = w * avgWinR - l * avgLossR;
  const beWinPct = avgLossR / (avgWinR + avgLossR) * 100;
  const edgePP = winPct - beWinPct;
  const totalR = expectancyR * n;
  return { expectancyR, beWinPct, edgePP, totalR, simplePctAt1Risk: totalR };
}
function exCalc() {
  const out = $('exOut');
  if (!out) return;
  const w = num($('exWin').value), aw = num($('exWinR').value), al = num($('exLossR').value), n = Math.round(num($('exN').value));
  let bad = '';
  if (!(w >= 0 && w <= 100)) bad = 'Win rate 0\u2013100% ke beech daalein.';
  else if (!(aw > 0)) bad = 'Avg win (R) 0 se bada chahiye.';
  else if (!(al > 0)) bad = 'Avg loss (R) 0 se bada chahiye.';
  else if (!(n >= 1)) bad = 'Trades 1 ya zyada chahiye.';
  if (bad) { out.innerHTML = `<div class="rkerr">${esc(bad)}</div>`; return; }
  const e = pbExpectancy(w, aw, al, n);
  out.innerHTML = `
    <div class="rk-grid">
      <div><span class="k">Expectancy</span><span class="v ${e.expectancyR > 0 ? 'up' : e.expectancyR < 0 ? 'dn' : ''}">${e.expectancyR >= 0 ? '+' : ''}${e.expectancyR.toFixed(2)}R</span></div>
      <div><span class="k">Total ${n} trades</span><span class="v ${e.totalR >= 0 ? 'up' : 'dn'}">${e.totalR >= 0 ? '+' : ''}${e.totalR.toFixed(1)}R</span></div>
      <div><span class="k">Breakeven win rate</span><span class="v">${e.beWinPct.toFixed(1)}%</span></div>
      <div><span class="k">Aapki win rate</span><span class="v ${e.edgePP >= 0 ? 'up' : 'dn'}">${w.toFixed(1)}%</span></div>
      <div><span class="k">Edge vs breakeven</span><span class="v ${e.edgePP >= 0 ? 'up' : 'dn'}">${e.edgePP >= 0 ? '+' : ''}${e.edgePP.toFixed(1)} pp</span></div>
      <div><span class="k">~Return @1% risk</span><span class="v ${e.totalR >= 0 ? 'up' : 'dn'}">${e.totalR >= 0 ? '+' : ''}${e.totalR.toFixed(1)}%</span></div>
    </div>
    <div class="rk-note">${e.expectancyR > 0
      ? 'Positive expectancy \u2014 winners losers se bade hain, isliye win rate 50% se kam hone par bhi system paisa bana sakta hai.'
      : e.expectancyR < 0
        ? 'Negative expectancy \u2014 is combination me long run me loss hoga; avg win badhao, avg loss ghatao ya win rate improve karo.'
        : 'Zero expectancy \u2014 breakeven; costs/slippage ke baad loss.'}
      <span class="mut">~Return = total R \u00d7 1% risk (fixed risk, simple estimate; compounding nahi). Formula: E = Win% \u00d7 AvgWinR \u2212 Loss% \u00d7 AvgLossR. PDF example: 20% \u00d7 +10R, 70% \u00d7 \u22121R, 10% \u00d7 \u22125R \u2192 win rate 20%, avg win 10R, avg loss 1.5R \u2192 +0.8R.</span></div>`;
}
function bindExpectancy() {
  ['exWin', 'exWinR', 'exLossR', 'exN'].forEach(id => $(id).addEventListener('input', exCalc));
  $('exJournal').onclick = () => {
    const rs = journal.filter(t => t.status === 'CLOSED').map(t => jnCalc(t)).filter(x => x && x.r != null).map(x => x.r);
    const wins = rs.filter(r => r > 0), losses = rs.filter(r => r < 0);
    if (!rs.length) { toast('Journal me closed trades (SL ke saath) nahi hain.', 'warn'); return; }
    if (!wins.length || !losses.length) { toast('Expectancy ke liye kam se kam ek win aur ek loss trade chahiye.', 'warn'); return; }
    $('exWin').value = (wins.length / rs.length * 100).toFixed(1);
    $('exWinR').value = (wins.reduce((a, b) => a + b, 0) / wins.length).toFixed(2);
    $('exLossR').value = (Math.abs(losses.reduce((a, b) => a + b, 0)) / losses.length).toFixed(2);
    $('exN').value = rs.length;
    exCalc();
    toast(`Journal se ${rs.length} closed trades ke R-multiples bhar diye`, 'ok');
  };
  exCalc();
}

/* ==========================================================================
   4) PDF setups scanner: Bollinger hammer/star (1h), CPR (1d), gap (5m)
   ========================================================================== */
let pbScanBusy = false, pbScanRows = [], pbScanModeUsed = '', pbScanToken = 0;

async function pbMapLimit(items, limit, fn, onProg) {
  const out = new Array(items.length);
  let next = 0, done = 0;
  async function worker() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      try { out[i] = await fn(items[i], i); }
      catch (e) { out[i] = { sym: items[i], err: e && e.message ? e.message : String(e) }; }
      done++;
      if (onProg) { try { onProg(done, items.length, items[i]); } catch (e) { /* prog optional */ } }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/* ---- (a) Bollinger Band + Hammer / Shooting Star on 1h ---- */
async function pbScanBB(sym) {
  const k = await klFor(SYM[sym].src, sym, '1h', 160);
  if (!Array.isArray(k) || k.length < 46) throw new Error('candles kam');
  const D = OHLC(k), c = D.c, n = k.length;
  const mid = sma(c, 20), sd = sdv(c, 20);
  const at = i => ({ o: D.o[i], h: D.h[i], l: D.l[i], c: D.c[i], mid: mid[i], up: mid[i] + 2 * sd[i], dn: mid[i] - 2 * sd[i] });
  const isHammer = x => {
    if (!(Number.isFinite(x.mid) && Number.isFinite(x.dn))) return false;
    const rng = x.h - x.l; if (!(rng > 0)) return false;
    const body = Math.abs(x.c - x.o), lower = Math.min(x.o, x.c) - x.l, upper = x.h - Math.max(x.o, x.c);
    return x.c < x.mid && x.l < x.dn && body <= 0.4 * rng && lower >= Math.max(2 * body, 0.5 * rng) && upper <= 0.2 * rng;
  };
  const isStar = x => {
    if (!(Number.isFinite(x.mid) && Number.isFinite(x.up))) return false;
    const rng = x.h - x.l; if (!(rng > 0)) return false;
    const body = Math.abs(x.c - x.o), lower = Math.min(x.o, x.c) - x.l, upper = x.h - Math.max(x.o, x.c);
    return x.c > x.mid && x.h > x.up && body <= 0.4 * rng && upper >= Math.max(2 * body, 0.5 * rng) && lower <= 0.2 * rng;
  };
  const mk = (x, kind, status, pIdx) => {
    const dir = kind === 'LONG' ? 1 : -1;
    const entry = dir === 1 ? x.h : x.l;
    const sl = dir === 1 ? x.l : x.h;
    const tgt = x.mid;
    const okTgt = dir === 1 ? tgt > entry : tgt < entry;
    const risk = Math.abs(entry - sl);
    const rr = okTgt && risk > 0 ? Math.abs(tgt - entry) / risk : null;
    return {
      sym, price: c[n - 1], kind, status, pIdx,
      pattern: kind === 'LONG' ? 'Hammer @ lower BB' : 'Shooting Star @ upper BB',
      entry, sl, target: okTgt ? tgt : null, rr, band: dir === 1 ? x.dn : x.up,
      barTs: k[pIdx][0], statusTs: k[last][0]
    };
  };
  const cands = [];
  const last = pbLastClosedIdx(k, sym, 3600000), prev = last - 1;
  const xl = at(last), xp = at(prev);
  if (isHammer(xl)) cands.push(mk(xl, 'LONG', 'Watch', last));
  if (isStar(xl)) cands.push(mk(xl, 'SHORT', 'Watch', last));
  if (isHammer(xp) && xl.c > xp.h) cands.push(mk(xp, 'LONG', 'Confirmed', prev));
  if (isStar(xp) && xl.c < xp.l) cands.push(mk(xp, 'SHORT', 'Confirmed', prev));
  if (!cands.length) return null;
  cands.sort((a, b) => (a.status === 'Confirmed' ? 0 : 1) - (b.status === 'Confirmed' ? 0 : 1));
  return cands[0];
}

/* ---- (b) CPR wide/tight scan on daily candles ---- */
async function pbScanCPR(sym) {
  const k = await klFor(SYM[sym].src, sym, '1d', 70);
  if (!Array.isArray(k) || k.length < 22) throw new Error('daily candles kam');
  const bars = pbDailyComplete(k, sym);
  if (bars.length < 21) throw new Error('completed daily candles kam');
  const D = OHLC(bars), i = bars.length - 1;
  const h = D.h[i], l = D.l[i], c = D.c[i];
  const a = atr(D.h, D.l, D.c, 14).at(-1) || null;
  const r = pbCprCalc(h, l, c, a);
  return { sym, price: c, dt: bars[i][0], tc: r.tc, pivot: r.pivot, bc: r.bc, width: r.width, atr: r.atr, ratio: r.ratio, wide: r.wide };
}

/* ---- (c) Opening gap setups on first 5m candle vs previous day's high/low ---- */
async function pbScanGap(sym) {
  const k = await klFor(SYM[sym].src, sym, '5m', 500);
  if (!Array.isArray(k) || k.length < 20) throw new Error('5m candles kam');
  const days = new Map();
  for (const b of k) {
    const key = pbIstParts(b[0]).date;
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(b);
  }
  const keys = [...days.keys()].sort();
  if (keys.length < 2) throw new Error('2 din ka 5m data nahi');
  const cur = days.get(keys[keys.length - 1]), prev = days.get(keys[keys.length - 2]);
  if (cur.length < 2 || prev.length < 10) throw new Error('5m data adhura');
  const pdh = Math.max(...prev.map(b => b[2])), pdl = Math.min(...prev.map(b => b[3]));
  const f = cur[0], fo = f[1], fh = f[2], fl = f[3], fc = f[4];
  const range = fh - fl;
  if (!(range > 0)) throw new Error('first candle range 0');
  const openNearLow = (fo - fl) <= 0.12 * range;   // "Open = Low" (tolerance 12% of range)
  const openNearHigh = (fh - fo) <= 0.12 * range;  // "Open = High"
  let type = '', dir = 0, trigger = 0, sl = 0;
  if (fo > pdh) {
    if (fc > fo && openNearLow) { type = 'Full Gap Up'; dir = 1; trigger = fh; sl = fl; }
    else if (fc < fo && openNearHigh) { type = 'Failed Gap Up'; dir = -1; trigger = fl; sl = fh; }
    else return null;
  } else if (fo < pdl) {
    if (fc < fo && openNearHigh) { type = 'Full Gap Down'; dir = -1; trigger = fl; sl = fh; }
    else return null;
  } else return null;
  const target = dir === 1 ? trigger + range : trigger - range;
  const rest = cur.slice(1);
  let status = 'Watch', triggered = false, trigTs = null, exitTs = null, exitPx = null;
  for (const b of rest) {
    const hi = b[2], lo = b[3];
    if (dir === 1) {
      if (!triggered) {
        if (hi >= trigger) {
          triggered = true; trigTs = b[0];
          if (lo <= sl) { status = 'SL hit'; exitTs = b[0]; exitPx = sl; break; }
          if (hi >= target) { status = 'Target hit'; exitTs = b[0]; exitPx = target; break; }
          status = 'Active';
        } else if (lo <= sl) { status = 'Invalid (SL broke)'; exitTs = b[0]; break; }
      } else {
        if (lo <= sl) { status = 'SL hit'; exitTs = b[0]; exitPx = sl; break; }
        if (hi >= target) { status = 'Target hit'; exitTs = b[0]; exitPx = target; break; }
      }
    } else {
      if (!triggered) {
        if (lo <= trigger) {
          triggered = true; trigTs = b[0];
          if (hi >= sl) { status = 'SL hit'; exitTs = b[0]; exitPx = sl; break; }
          if (lo <= target) { status = 'Target hit'; exitTs = b[0]; exitPx = target; break; }
          status = 'Active';
        } else if (hi >= sl) { status = 'Invalid (SL broke)'; exitTs = b[0]; break; }
      } else {
        if (hi >= sl) { status = 'SL hit'; exitTs = b[0]; exitPx = sl; break; }
        if (lo <= target) { status = 'Target hit'; exitTs = b[0]; exitPx = target; break; }
      }
    }
  }
  return {
    sym, type, dir, status, trigger, sl, target, range, pdh, pdl, day: keys[keys.length - 1],
    firstTs: f[0], firstClose: fc, openNearLow, openNearHigh, triggered, trigTs, exitTs, exitPx, spot: cur[cur.length - 1][4]
  };
}

function pbGapStatusClass(s) {
  if (s === 'Active' || s === 'Target hit') return 'cy';
  if (s === 'Watch') return 'gold';
  if (s === 'SL hit') return 'sell';
  return '';
}

function renderPbScan() {
  const out = $('pbScanOut');
  if (!out) return;
  const mode = pbScanModeUsed, rows = pbScanRows;
  const errs = rows.filter(r => r && r.err).length;
  if (mode === 'bb') {
    const found = rows.filter(r => r && !r.err && !r.none && r.kind);
    found.sort((a, b) => (a.status === 'Confirmed' ? 0 : 1) - (b.status === 'Confirmed' ? 0 : 1) || (b.rr || 0) - (a.rr || 0));
    const conf = found.filter(r => r.status === 'Confirmed').length;
    const stamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    let html = `<div class="scan-sum">1h closed-candle scan \u00b7 ${rows.length - errs} symbols \u00b7 <b>${found.length} setup${found.length === 1 ? '' : 's'}</b> (${conf} confirmed, ${found.length - conf} watch)${errs ? ` \u00b7 ${errs} n/a` : ''} \u00b7 ${stamp}<br>
      <span class="mut">Hammer = lower wick BB ke bahar + body chhoti; Shooting Star = upper wick BB ke bahar. Confirmed = next candle ne trigger ke paar close kiya. Entry/SL pattern candle se; Target = BB middle band (main pivot ka proxy \u2014 chart par pivot confirm karein). Row par click = chart.</span></div>`;
    if (!found.length) return void (out.innerHTML = html + '<div class="mut empty">Koi Bollinger hammer/shooting-star setup nahi mila. Doosre timeframe ya thodi der baad try karein.</div>');
    html += `<div class="scan-tbl"><table class="tbl">
      <thead><tr><th>Symbol</th><th class="num">Price</th><th>Setup</th><th>Status</th><th class="num">Entry trigger</th><th class="num">SL</th><th class="num">Target</th><th class="num">R:R</th></tr></thead>
      <tbody>${found.map(r => `<tr class="scan-row" data-pb="${esc(r.sym)}" data-tf="1h">
        <td><b>${esc(r.sym)}</b></td>
        <td class="num">${fmtCurPrice(r.sym, r.price)}</td>
        <td><span class="${r.kind === 'LONG' ? 'up' : 'dn'}"><b>${r.kind === 'LONG' ? '\u25b2 LONG' : '\u25bc SHORT'}</b></span><br><span class="mut" style="font-size:10.5px">${esc(r.pattern)}</span></td>
        <td><span class="tag ${r.status === 'Confirmed' ? 'cy' : 'gold'}">${esc(r.status)}</span></td>
        <td class="num">${fmtCurPrice(r.sym, r.entry)}</td>
        <td class="num">${fmtCurPrice(r.sym, r.sl)}</td>
        <td class="num">${r.target != null ? fmtCurPrice(r.sym, r.target) : '\u2014'}</td>
        <td class="num ${r.rr != null && r.rr < 1 ? 'warn' : r.rr != null ? 'up' : 'mut'}">${r.rr != null ? '1:' + r.rr.toFixed(2) : '\u2014'}</td>
      </tr>`).join('')}</tbody></table></div>`;
    out.innerHTML = html;
    return;
  }
  if (mode === 'cpr') {
    const ok = rows.filter(r => r && !r.err && r.width != null);
    ok.sort((a, b) => (b.wide === a.wide ? (b.ratio || 0) - (a.ratio || 0) : (b.wide ? 1 : 0) - (a.wide ? 1 : 0)));
    const wide = ok.filter(r => r.wide === true).length, tight = ok.filter(r => r.wide === false).length;
    const srcDate = ok.length ? pbFmtDate(ok[0].dt) : '\u2014';
    let html = `<div class="scan-sum">Daily CPR scan \u00b7 ${ok.length} symbols \u00b7 <b class="warn">${wide} wide CPR</b> (\u2265 0.5\u00d7ATR) \u00b7 ${tight} tight/normal${errs ? ` \u00b7 ${errs} n/a` : ''} \u00b7 source candle: ${esc(srcDate)}<br>
      <span class="mut">CPR: Pivot=(H+L+C)/3, BC=(H+L)/2, TC=2\u00d7Pivot\u2212BC, width=|TC\u2212BC|. Market hours me aaj ka partial candle ignore karke last completed candle use hoti hai. Wide CPR = sideways/option-selling bias; tight = trend possible. Row par click = chart.</span></div>`;
    if (!ok.length) return void (out.innerHTML = html + '<div class="mut empty">CPR data nahi mila. Dobara try karein.</div>');
    html += `<div class="scan-tbl"><table class="tbl">
      <thead><tr><th>Symbol</th><th class="num">Close</th><th class="num">TC</th><th class="num">Pivot</th><th class="num">BC</th><th class="num">Width</th><th class="num">Width/ATR</th><th>Bias</th></tr></thead>
      <tbody>${ok.map(r => `<tr class="scan-row" data-pb="${esc(r.sym)}" data-tf="1d">
        <td><b>${esc(r.sym)}</b></td>
        <td class="num">${fmtCurPrice(r.sym, r.price)}</td>
        <td class="num">${fmtPrice(r.tc)}</td>
        <td class="num">${fmtPrice(r.pivot)}</td>
        <td class="num">${fmtPrice(r.bc)}</td>
        <td class="num">${fmtPrice(r.width)}</td>
        <td class="num">${r.ratio == null ? '\u2014' : r.ratio.toFixed(2) + '\u00d7'}</td>
        <td>${r.wide === true ? '<span class="tag gold">Wide \u00b7 sideways</span>' : r.wide === false ? '<span class="tag cy">Tight \u00b7 trend</span>' : '<span class="mut">\u2014</span>'}</td>
      </tr>`).join('')}</tbody></table></div>`;
    out.innerHTML = html;
    return;
  }
  if (mode === 'gap') {
    const found = rows.filter(r => r && !r.err && r.type);
    const rank = { 'Active': 0, 'Watch': 1, 'Target hit': 2, 'SL hit': 3, 'Invalid (SL broke)': 4 };
    found.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));
    const stamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    let html = `<div class="scan-sum">5m opening-gap scan \u00b7 ${rows.length - errs} symbols \u00b7 <b>${found.length} gap setup${found.length === 1 ? '' : 's'}</b>${errs ? ` \u00b7 ${errs} n/a (5m data nahi/adhura)` : ''} \u00b7 ${stamp}<br>
      <span class="mut">Latest session's first 5-min candle vs previous day's high/low. Full Gap Up = open &gt; PDH + open\u2248low; Full Gap Down = open &lt; PDL + open\u2248high; Failed Gap Up = open &gt; PDH par candle open\u2248high (bearish). Entry = first candle high/low break, SL = opposite end, target = entry \u00b1 first-candle range (1:1). Same bar me target+SL dono hit ho to SL maana gaya. Row par click = chart.</span></div>`;
    if (!found.length) return void (out.innerHTML = html + '<div class="mut empty">Aaj/latest session me koi clean gap setup nahi mila (open above PDH / below PDL hona chahiye). Intraday markets me hi ye setup banta hai.</div>');
    html += `<div class="scan-tbl"><table class="tbl">
      <thead><tr><th>Symbol</th><th>Setup</th><th>Status</th><th class="num">Trigger</th><th class="num">SL</th><th class="num">Target</th><th class="num">PDH / PDL</th><th class="num">First 5m</th></tr></thead>
      <tbody>${found.map(r => {
        const nm = r.type === 'Full Gap Up' ? 'up' : 'dn';
        const arrow = r.type === 'Full Gap Up' ? '\u25b2' : '\u25bc';
        return `<tr class="scan-row" data-pb="${esc(r.sym)}" data-tf="5m">
          <td><b>${esc(r.sym)}</b><br><span class="mut" style="font-size:10px">${esc(r.day)}</span></td>
          <td><span class="${nm}"><b>${arrow} ${esc(r.type)}</b></span></td>
          <td><span class="tag ${pbGapStatusClass(r.status)}">${esc(r.status)}</span></td>
          <td class="num">${fmtPrice(r.trigger)}</td>
          <td class="num">${fmtPrice(r.sl)}</td>
          <td class="num">${fmtPrice(r.target)}</td>
          <td class="num">${fmtPrice(r.pdh)} / ${fmtPrice(r.pdl)}</td>
          <td class="num">${pbIstParts(r.firstTs).hhmm}<br><span class="mut" style="font-size:10px">range ${fmtPrice(r.range)}</span></td>
        </tr>`;
      }).join('')}</tbody></table></div>`;
    out.innerHTML = html;
    return;
  }
}

async function pbRunScan() {
  if (pbScanBusy) return;
  const btn = $('pbScanBtn'), out = $('pbScanOut'), mode = $('pbScanMode').value;
  pbScanBusy = true;
  const old = btn.textContent;
  btn.disabled = true; btn.textContent = 'Scanning\u2026';
  const token = ++pbScanToken;
  const prog = (done, total, sym) => {
    if (token !== pbScanToken) return;
    out.innerHTML = `<div class="mut empty">Scanning ${done}/${total} \u00b7 ${esc(sym)}\u2026</div>`;
  };
  try {
    const fn = mode === 'bb' ? pbScanBB : mode === 'cpr' ? pbScanCPR : pbScanGap;
    const rows = await pbMapLimit(ALL, mode === 'gap' ? 3 : 4, fn, prog);
    if (token !== pbScanToken) return;
    pbScanRows = rows; pbScanModeUsed = mode;
    renderPbScan();
  } catch (e) {
    out.innerHTML = '<div class="rkerr">Scan fail: ' + esc(e && e.message ? e.message : e) + '</div>';
  } finally {
    if (token === pbScanToken) { pbScanBusy = false; btn.disabled = false; btn.textContent = old; }
  }
}

function bindPbScanner() {
  if (!$('pbScanBtn')) return;
  $('pbScanBtn').onclick = pbRunScan;
  $('pbScanMode').addEventListener('change', () => {
    if (pbScanBusy) return;
    $('pbScanOut').innerHTML = '<div class="mut empty">Mode badal gaya \u2014 \u201cScan karo\u201d dabayein.</div>';
  });
  $('pbScanOut').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-pb]');
    if (!tr) return;
    const sym = tr.dataset.pb, tf = tr.dataset.tf;
    if (!SYM[sym]) return;
    pick(sym);
    if (tf && state.tf !== tf) setTf(tf);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

/* ==========================================================================
   Bind all PDF Playbook tools
   ========================================================================== */
function bindPlaybook() {
  if (!$('pbcSym')) return;
  bindCpr();
  bindOptionCalc();
  bindExpectancy();
  bindPbScanner();
}
