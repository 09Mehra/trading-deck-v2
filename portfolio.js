/* ==========================================================================
   Trading Command Deck - paper trading portfolio
   Virtual balance, long/short entries at live prices, auto SL/TP, equity curve.
   Everything stays in localStorage (no order is ever placed).
   ========================================================================== */

const PP_START = 10000;
const PP_FEE = 0.0005;            // 0.05% per side (0.1% round-trip) - realistic brokerage
const PP_SLIPPAGE = 0.001;        // 0.1% slippage on entry (price worsens slightly)
const PP_FUNDING_RATE = 0.0003/365; // daily funding charge ~0.03% annual per day

function ppFresh() {
  return { start: PP_START, bal: PP_START, pos: [], hist: [], eq: [{ t: Date.now(), v: PP_START }] };
}

let pp = store.get('td2_port', null);
if (!pp || typeof pp !== 'object' || !Array.isArray(pp.pos)) pp = ppFresh();
if (!(pp.start > 0)) pp.start = PP_START;
if (!Number.isFinite(pp.bal)) pp.bal = pp.start;
if (!Array.isArray(pp.hist)) pp.hist = [];
if (!Array.isArray(pp.eq) || !pp.eq.length) pp.eq = [{ t: Date.now(), v: pp.start }];

function ppSave() { store.set('td2_port', pp); }
const ppPx = sym => (PR[sym] && PR[sym].p > 0 ? PR[sym].p : null);
// quote-currency units per USD at entry (INR for India, 1 for USD markets)
const ppFx = p => (p.rate > 0 ? p.rate : 1);
const ppUsed = () => pp.pos.reduce((s, p) => s + p.entry * p.qty / ppFx(p), 0);
const ppUnreal = () => pp.pos.reduce((s, p) => {
  const px = ppPx(p.sym);
  return px ? s + (px - p.entry) * (p.side === 'LONG' ? 1 : -1) * p.qty / ppFx(p) : s;
}, 0);
const ppEquity = () => pp.bal + ppUnreal();

function ppStats() {
  const closed = pp.hist;
  const wins = closed.filter(t => t.pnl > 0).length;
  const eq = ppEquity();
  return {
    eq, pnl: eq - pp.start, pnlPct: pp.start ? (eq / pp.start - 1) * 100 : 0,
    open: pp.pos.length, closed: closed.length,
    win: closed.length ? wins / closed.length * 100 : null,
    avail: pp.bal - ppUsed(), used: ppUsed()
  };
}

function ppDrawEq() {
  const cv = $('ppEq');
  if (!cv) return;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(120, cv.clientWidth || 560), h = 90;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const pts = pp.eq.slice(-240).map(x => x.v);
  pts.push(ppEquity());
  const vals = pts.concat([pp.start]);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const span = (hi - lo) || Math.max(1, Math.abs(hi) * 0.01);
  const X = i => 3 + i / Math.max(1, pts.length - 1) * (w - 6);
  const Y = v => h - 8 - ((v - lo) / span) * (h - 16);

  // starting-capital baseline
  ctx.beginPath();
  ctx.setLineDash([3, 4]);
  ctx.moveTo(0, Y(pp.start));
  ctx.lineTo(w, Y(pp.start));
  ctx.strokeStyle = 'rgba(138,160,191,.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.setLineDash([]);

  const up = pts[pts.length - 1] >= pp.start;
  const col = up ? '#3ddc97' : '#ff5c7a';
  ctx.beginPath();
  pts.forEach((v, i) => i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v)));
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.lineTo(X(pts.length - 1), h);
  ctx.lineTo(X(0), h);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, up ? 'rgba(61,220,151,.22)' : 'rgba(255,92,122,.22)');
  grad.addColorStop(1, 'rgba(5,11,23,0)');
  ctx.fillStyle = grad;
  ctx.fill();
}

function ppHistRows() {
  const rows = pp.hist.slice(-3).reverse();
  if (!rows.length) return '';
  return `<div class="pphist"><div class="mini mut">Recent closed</div>${rows.map(t => {
    const d = new Date(t.exitTs || t.ts);
    const dt = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    return `<div class="pph-row">
      <span>${esc(t.sym)} <span class="dir ${t.side === 'LONG' ? 'long' : 'short'}">${t.side}</span></span>
      <span class="mut">@ ${fmtCurPrice(t.sym, t.exit)} · ${dt}</span>
      <b class="${t.pnl >= 0 ? 'up' : 'dn'}">${signedMoney(t.pnl)}</b>
    </div>`;
  }).join('')}</div>`;
}

function renderPaper() {
  const s = ppStats();
  $('ppStats').innerHTML = `
    <div class="stat"><span class="k">Equity</span><span class="v" id="ppEqV">${fmtMoney(s.eq)}</span></div>
    <div class="stat"><span class="k">Total P&amp;L</span><span class="v ${s.pnl >= 0 ? 'up' : 'dn'}" id="ppPnlV">${signedMoney(s.pnl)}<span class="mini"> (${s.pnlPct >= 0 ? '+' : ''}${s.pnlPct.toFixed(1)}%)</span></span></div>
    <div class="stat"><span class="k">Win rate</span><span class="v">${s.win != null ? s.win.toFixed(0) + '%' : '—'}</span></div>
    <div class="stat"><span class="k">Open</span><span class="v">${s.open}<span class="mini"> · ${s.closed} closed</span></span></div>`;

  const box = $('ppList');
  if (!pp.pos.length) {
    box.innerHTML = '<div class="mut empty">Koi open position nahi. Qty bhar ke Buy/Sell karo — virtual balance se trade lagega.</div>';
  } else {
    box.innerHTML = pp.pos.map(p => {
      const px = ppPx(p.sym);
      const up = px ? (px - p.entry) * (p.side === 'LONG' ? 1 : -1) * p.qty / ppFx(p) : null;
      const upPct = px ? (px / p.entry - 1) * 100 * (p.side === 'LONG' ? 1 : -1) : null;
      return `<div class="pp-item">
        <div class="pp-top">
          <span class="pp-sym">${esc(p.sym)} <span class="dir ${p.side === 'LONG' ? 'long' : 'short'}">${p.side}</span></span>
          <span class="pp-pnl ${up == null ? 'mut' : up >= 0 ? 'up' : 'dn'}" data-pp="${p.id}">${up == null ? '—' : signedMoney(up) + (upPct != null ? ` (${upPct >= 0 ? '+' : ''}${upPct.toFixed(2)}%)` : '')}</span>
          <button class="xbtn" data-ppclose="${p.id}" title="Live price par close karo">✕</button>
        </div>
        <div class="pp-meta">Entry ${fmtCurPrice(p.sym, p.entry)} \u00b7 Qty ${fmtQty(p.qty)} \u00b7 Margin ${fmtMoney(p.entry * p.qty / ppFx(p))}${p.sl ? ` \u00b7 SL ${fmtCurPrice(p.sym, p.sl)}` : ''}${p.tp ? ` \u00b7 TP ${fmtCurPrice(p.sym, p.tp)}` : ''}${px ? ` \u00b7 Now ${fmtCurPrice(p.sym, px)}` : ''}${ccyOf(p.sym) === 'INR' ? ` \u00b7 INR @ ${ppFx(p).toFixed(2)}/USD` : ''}</div>
      </div>`;
    }).join('');
  }
  box.insertAdjacentHTML('beforeend', ppHistRows());
  const av = s.avail;
  box.insertAdjacentHTML('beforeend',
    `<div class="mini" style="margin-top:7px">Available ${fmtMoney(av)} · Margin used ${fmtMoney(s.used)} · Start ${fmtMoney(pp.start)}</div>`);
  ppDrawEq();
}

function ppAdd(sym, side, qty, sl, tp, opts) {
  const o = opts || {};
  const px = ppPx(sym);
  if (!SYM[sym]) { toast('Symbol chunein.', 'warn'); return 0; }
  if (!(px > 0)) { toast('Live price abhi nahi aaya, 2 second baad try karein.', 'warn'); return 0; }
  if (!(qty > 0)) { toast('Qty bharo \u2014 \u201cMax qty\u201d button se auto aa jayegi.', 'warn'); return 0; }
  const rate = ccyOf(sym) === 'INR' ? usdInr() : 1;
  if (!(rate > 0)) { toast('USD/INR rate nahi aaya \u2014 2 second baad try karein.', 'warn'); return 0; }
  const margin = px * qty / rate;
  const avail = pp.bal - ppUsed();
  if (margin > avail + 1e-9) {
    toast(`Balance kam hai \u2014 available ${fmtMoney(avail)}, chahiye ${fmtMoney(margin)}.`, 'warn', 6500);
    return 0;
  }
  if (sl > 0 && side === 'LONG' && sl >= px) { toast('LONG me SL entry se neeche hona chahiye.', 'warn'); return 0; }
  if (sl > 0 && side === 'SHORT' && sl <= px) { toast('SHORT me SL entry se upar hona chahiye.', 'warn'); return 0; }
  if (tp > 0 && side === 'LONG' && tp <= px) { toast('LONG me TP entry se upar hona chahiye.', 'warn'); return 0; }
  if (tp > 0 && side === 'SHORT' && tp >= px) { toast('SHORT me TP entry se neeche hona chahiye.', 'warn'); return 0; }

  // Apply slippage: entry price worsens slightly for the trader
  let entryPx = px;
  if (PP_SLIPPAGE > 0) {
    const slippPct = PP_SLIPPAGE;
    if (side === 'LONG') entryPx = px * (1 + slippPct); // buy at slightly higher price
    if (side === 'SHORT') entryPx = px * (1 - slippPct); // sell at slightly lower price
  }

  pp.pos.push({
    id: uid(), sym, side, entry: entryPx, qty,
    feeOpen: +(margin * PP_FEE).toFixed(6),
    rate: +rate.toFixed(4),
    sl: sl > 0 ? sl : null, tp: tp > 0 ? tp : null, ts: Date.now()
  });
  if (PP_FEE) pp.bal -= margin * PP_FEE;
  ppSave(); renderPaper();
  if (typeof qposRender === 'function') qposRender();
  if (!o.silent) toast(`Paper ${side} open: ${fmtQty(qty)} ${sym} @ ${fmtCurPrice(sym, px)}`, 'ok');
  return px;
}

function ppOpen(side) {
  const sym = $('ppSym').value;
  const qty = num($('ppQty').value);
  const sl = num($('ppSl').value), tp = num($('ppTp').value);
  const px = ppAdd(sym, side, qty, sl, tp);
  if (!px) return;
  $('ppQty').value = ''; $('ppSl').value = ''; $('ppTp').value = '';
}

function ppClose(id, price, reason) {
  const i = pp.pos.findIndex(p => p.id === id);
  if (i < 0) return;
  const p = pp.pos[i];
  const px = price || ppPx(p.sym);
  if (!(px > 0)) { toast('Live price nahi mila, thodi der baad try karein.', 'warn'); return; }
  const dir = p.side === 'LONG' ? 1 : -1;
  let pnl = (px - p.entry) * dir * p.qty / ppFx(p);
  if (PP_FEE) pnl -= px * p.qty / ppFx(p) * PP_FEE;
  // Funding charge: if position held multiple days, deduct daily funding
  if (PP_FUNDING_RATE > 0) {
    const holdDays = Math.max(1, Math.round((Date.now() - p.ts) / 86400000));
    const funding = p.entry * p.qty / ppFx(p) * PP_FUNDING_RATE * holdDays;
    pnl = +(pnl - funding).toFixed(6);
  }
  pnl = +pnl.toFixed(6);
  pp.bal = +(pp.bal + pnl).toFixed(6);
  pp.pos.splice(i, 1);
  pp.hist.push({ ...p, exit: px, exitTs: Date.now(), pnl: +pnl.toFixed(6), reason: reason || 'manual' });
  if (pp.hist.length > 300) pp.hist.splice(0, pp.hist.length - 300);
  pp.eq.push({ t: Date.now(), v: +ppEquity().toFixed(2) });
  if (pp.eq.length > 500) pp.eq.splice(0, pp.eq.length - 500);
  ppSave(); renderPaper();
  if (typeof qposRender === 'function') qposRender();
  toast(`${p.sym} ${p.side} closed @ ${fmtCurPrice(p.sym, px)} · ${signedMoney(pnl)}${reason ? ' (' + reason + ')' : ''}`, pnl >= 0 ? 'ok' : 'err', 6500);
  if (reason === 'SL' || reason === 'TP') beep();
}

function ppMark() {
  for (const p of pp.pos.slice()) {
    const px = ppPx(p.sym);
    if (!px) continue;
    const hitSl = p.sl && (p.side === 'LONG' ? px <= p.sl : px >= p.sl);
    const hitTp = p.tp && (p.side === 'LONG' ? px >= p.tp : px <= p.tp);
    if (hitSl || hitTp) ppClose(p.id, px, hitSl ? 'SL' : 'TP');
  }
  pp.pos.forEach(p => {
    const el = document.querySelector(`[data-pp="${p.id}"]`);
    if (!el) return;
    const px = ppPx(p.sym);
    if (!px) return;
    const up = (px - p.entry) * (p.side === 'LONG' ? 1 : -1) * p.qty / ppFx(p);
    const pct = (px / p.entry - 1) * 100 * (p.side === 'LONG' ? 1 : -1);
    el.className = 'pp-pnl ' + (up >= 0 ? 'up' : 'dn');
    el.textContent = `${signedMoney(up)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
  });

  const s = ppStats();
  const eqEl = $('ppEqV'), pnlEl = $('ppPnlV');
  if (eqEl) eqEl.textContent = fmtMoney(s.eq);
  if (pnlEl) {
    pnlEl.className = 'v ' + (s.pnl >= 0 ? 'up' : 'dn');
    pnlEl.innerHTML = `${signedMoney(s.pnl)}<span class="mini"> (${s.pnlPct >= 0 ? '+' : ''}${s.pnlPct.toFixed(1)}%)</span>`;
  }
  const now = Date.now();
  if (!pp.eq.length || now - pp.eq.at(-1).t > 30000) {
    pp.eq.push({ t: now, v: +s.eq.toFixed(2) });
    if (pp.eq.length > 500) pp.eq.splice(0, pp.eq.length - 500);
    ppSave();
    ppDrawEq();
  }
  if (typeof qposRender === 'function') qposRender();
  if (typeof qposTick === 'function') qposTick();
}

function ppOnSymbolChange() {
  if (!$('ppSym')) return;
  $('ppSym').value = state.cur;
  const px = ppPx(state.cur);
  $('ppQty').placeholder = px ? 'Qty (' + fmtCurPrice(state.cur, px) + ')' : 'Qty';
  if (typeof qposHide === 'function') qposHide();
  if (typeof qposRender === 'function') qposRender();
}

function ppMaxQty() {
  const sym = $('ppSym').value;
  const px = ppPx(sym);
  if (!(px > 0)) { toast('Live price abhi nahi aaya.', 'warn'); return; }
  const rate = ccyOf(sym) === 'INR' ? usdInr() : 1;
  if (!(rate > 0)) { toast('USD/INR rate nahi aaya.', 'warn'); return; }
  const avail = pp.bal - ppUsed();
  const q = avail * rate / px * 0.995;   // small buffer: price move ho jaye to order reject na ho
  if (!(q > 0)) { toast('Available balance nahi hai.', 'warn'); return; }
  $('ppQty').value = +q.toPrecision(6);
  toast(`Max ~${fmtQty(q)} ${sym} (available ${fmtMoney(avail)})`, 'ok', 3500);
}

/* ---------- chart quick position ticket (LONG / SHORT from chart) ---------- */
let qpSide = 'LONG', qpPlan = null;

function qposHide() {
  const p = $('qp');
  if (p) p.hidden = true;
}

function qposPlanFor(side) {
  if (typeof lastStrategyPlan === 'undefined' || !lastStrategyPlan) return null;
  if (lastStrategyPlan.symbol !== state.cur) return null;
  const arr = lastStrategyPlan.plans || [];
  const p = arr.find(x => x.side === side);
  if (!p) return null;
  return { name: lastStrategyPlan.strategy, entry: p.entry, stopLoss: p.stopLoss, target1: p.target1 };
}

function qposLevels(side, px, plan) {
  const dir = side === 'LONG' ? 1 : -1;
  let slDist = 0, tpDist = 0;
  if (plan && plan.entry > 0 && plan.stopLoss > 0) slDist = Math.abs(plan.entry - plan.stopLoss);
  if (!(slDist > 0)) slDist = (state.atr > 0 ? state.atr : px * 0.01) * 1.5;
  if (plan && plan.entry > 0 && plan.target1 > 0) tpDist = Math.abs(plan.target1 - plan.entry);
  if (!(tpDist > 0)) tpDist = slDist * 2;
  return {
    sl: +(px - dir * slDist).toPrecision(8),
    tp: +(px + dir * tpDist).toPrecision(8),
    slDist, tpDist
  };
}

function qposShow(side, preset, scroll) {
  const px = ppPx(state.cur);
  if (!(px > 0)) { toast('Live price abhi nahi aaya, 2 second baad try karein.', 'warn'); return false; }
  const panel = $('qp');
  if (!panel) return false;
  qpSide = side === 'SHORT' ? 'SHORT' : 'LONG';
  qpPlan = preset || qposPlanFor(qpSide);
  panel.hidden = false;
  panel.dataset.side = qpSide.toLowerCase();
  $('qpTitle').textContent = qpSide === 'LONG' ? '\u25b2 Quick LONG' : '\u25bc Quick SHORT';
  $('qpTitle').className = qpSide === 'LONG' ? 'up' : 'dn';
  $('qpSym').textContent = `${state.cur} \u00b7 ${state.tf}`;
  $('qpGo').textContent = qpSide === 'LONG' ? '\u25b2 Open LONG' : '\u25bc Open SHORT';
  $('qpGo').className = 'btn full ' + (qpSide === 'LONG' ? 'buy' : 'sell');
  qposAuto();
  if (scroll) {
    const el = $('chartPanel');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  return true;
}

function qposAuto() {
  const px = ppPx(state.cur);
  if (!(px > 0)) return;
  const L = qposLevels(qpSide, px, qpPlan);
  $('qpSl').value = +L.sl.toFixed(6);
  $('qpTp').value = +L.tp.toFixed(6);
  const rate = ccyOf(state.cur) === 'INR' ? usdInr() : 1;
  const avail = pp.bal - ppUsed();
  const riskAmt = ppEquity() * 0.01;      // default: 1% of paper equity
  let q = rate > 0 && L.slDist > 0 ? riskAmt * rate / L.slDist : 0;
  const maxQ = rate > 0 && avail > 0 ? avail * rate / px * 0.995 : 0;
  q = Math.min(q, maxQ);
  $('qpQty').value = q > 0 ? +q.toPrecision(6) : '';
  qposTick();
}

function qposTick() {
  const panel = $('qp');
  if (!panel || panel.hidden) return;
  const px = ppPx(state.cur);
  if (!(px > 0)) return;
  const rate = ccyOf(state.cur) === 'INR' ? usdInr() : 1;
  const qty = num($('qpQty').value), sl = num($('qpSl').value), tp = num($('qpTp').value);
  const slDist = sl > 0 ? Math.abs(px - sl) : 0;
  const tpDist = tp > 0 ? Math.abs(tp - px) : 0;
  const riskAmt = qty > 0 && slDist > 0 && rate > 0 ? qty * slDist / rate : null;
  const rr = slDist > 0 && tpDist > 0 ? tpDist / slDist : null;
  const eq = ppEquity();
  $('qpMeta').innerHTML =
    `Entry <b>${fmtCurPrice(state.cur, px)}</b> \u00b7 Qty ${qty > 0 ? fmtQty(qty) : '\u2014'}<br>` +
    `Risk ${riskAmt ? '$' + fmtMoney(riskAmt) + (eq > 0 ? ` (${(riskAmt / eq * 100).toFixed(2)}%)` : '') : '\u2014'}` +
    ` \u00b7 R:R ${rr ? '1:' + rr.toFixed(2) : '\u2014'}<br>` +
    `Available ${fmtMoney(pp.bal - ppUsed())}` +
    (ccyOf(state.cur) === 'INR' && rate > 0 ? ` \u00b7 USD/INR ${rate.toFixed(2)}` : '') +
    (qpPlan && qpPlan.name ? `<br><span class="mut">Levels: ${esc(qpPlan.name)}</span>` : '');
}

function qposGo() {
  const qty = num($('qpQty').value), sl = num($('qpSl').value), tp = num($('qpTp').value);
  const px = ppAdd(state.cur, qpSide, qty, sl, tp);
  if (!px) return;
  if ($('ppSym')) $('ppSym').value = state.cur;
  qposHide();
}

function qposMax() {
  const px = ppPx(state.cur);
  if (!(px > 0)) { toast('Live price abhi nahi aaya.', 'warn'); return; }
  const rate = ccyOf(state.cur) === 'INR' ? usdInr() : 1;
  if (!(rate > 0)) { toast('USD/INR rate nahi aaya.', 'warn'); return; }
  const avail = pp.bal - ppUsed();
  const q = avail * rate / px * 0.995;
  if (!(q > 0)) { toast('Available balance nahi hai.', 'warn'); return; }
  $('qpQty').value = +q.toPrecision(6);
  qposTick();
}

function qposRender() {
  const box = $('chartPos');
  if (!box) return;
  const list = pp.pos.filter(p => p.sym === state.cur);
  if (!list.length) {
    if (!box.hidden) { box.hidden = true; box.innerHTML = ''; box.dataset.html = ''; }
    return;
  }
  const html = `<span class="mut mini">Chart positions \u00b7 ${esc(state.cur)}</span>` + list.map(p => {
    const px = ppPx(p.sym);
    const up = px ? (px - p.entry) * (p.side === 'LONG' ? 1 : -1) * p.qty / ppFx(p) : null;
    return `<span class="cpos ${p.side === 'LONG' ? 'long' : 'short'}" title="Paper portfolio kholne ke liye click karo">
      <b>${p.side === 'LONG' ? '\u25b2 LONG' : '\u25bc SHORT'}</b>
      <span>${fmtQty(p.qty)} @ ${fmtCurPrice(p.sym, p.entry)}</span>
      ${p.sl ? `<span class="mut">SL ${fmtCurPrice(p.sym, p.sl)}</span>` : ''}
      ${p.tp ? `<span class="mut">TP ${fmtCurPrice(p.sym, p.tp)}</span>` : ''}
      <span class="cpnl ${up == null ? 'mut' : up >= 0 ? 'up' : 'dn'}">${up == null ? '\u2014' : signedMoney(up)}</span>
      <button class="xbtn" data-cpx="${p.id}" title="Position close karo">\u2715</button>
    </span>`;
  }).join('');
  box.hidden = false;
  if (box.dataset.html !== html) {
    box.innerHTML = html;
    box.dataset.html = html;
  }
}

function bindPortfolio() {
  $('ppSym').innerHTML = ALL.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  $('ppSym').value = state.cur;
  ppOnSymbolChange();
  renderPaper();

  $('ppBuy').onclick = () => ppOpen('LONG');
  $('ppSell').onclick = () => ppOpen('SHORT');
  $('ppMax').onclick = ppMaxQty;
  $('ppSym').addEventListener('change', () => {
    const px = ppPx($('ppSym').value);
    $('ppQty').placeholder = px ? 'Qty (' + fmtCurPrice($('ppSym').value, px) + ')' : 'Qty';
  });
  $('ppList').addEventListener('click', e => {
    const b = e.target.closest('[data-ppclose]');
    if (!b) return;
    const p = pp.pos.find(x => x.id === b.dataset.ppclose);
    if (p && confirm(`Position close karein? ${p.sym} ${p.side} · ${fmtQty(p.qty)} @ market`)) {
      ppClose(p.id, null, 'manual');
    }
  });
  $('ppReset').onclick = () => {
    if (!confirm(`Paper portfolio reset karein? Saari open positions hat jayengi aur balance ${fmtMoney(PP_START)} ho jayega.`)) return;
    pp = ppFresh();
    ppSave(); renderPaper(); qposRender(); qposHide();
    toast('Paper portfolio reset ho gaya.', 'ok');
  };

  /* chart quick LONG / SHORT ticket */
  $('qLong').onclick = () => qposShow('LONG');
  $('qShort').onclick = () => qposShow('SHORT');
  $('qpX').onclick = qposHide;
  $('qpGo').onclick = qposGo;
  $('qpAuto').onclick = qposAuto;
  $('qpMax').onclick = qposMax;
  ['qpQty', 'qpSl', 'qpTp'].forEach(id => $(id).addEventListener('input', qposTick));
  $('chartPos').addEventListener('click', e => {
    const b = e.target.closest('[data-cpx]');
    if (b) {
      const p = pp.pos.find(x => x.id === b.dataset.cpx);
      if (p && confirm(`Position close karein? ${p.sym} ${p.side} · ${fmtQty(p.qty)} @ market`)) {
        ppClose(p.id, null, 'manual');
      }
      return;
    }
    if (e.target.closest('.cpos')) $('paperPanel').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') qposHide();
  });

  let rz = null;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => { ppDrawEq(); qposRender(); }, 180);
  });
}
