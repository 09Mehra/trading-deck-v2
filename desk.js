/* ==========================================================================
   Trading Command Deck - desk tools: risk calculator + trade journal
   ========================================================================== */

/* ---------------------------------------------------------------- risk ---- */
let rkState = { ok: false };

function rkCalc() {
  const cap = num($('rkCap').value), riskPct = num($('rkRisk').value), side = +$('rkSide').value;
  const entry = num($('rkEntry').value), sl = num($('rkSl').value), tp = num($('rkTp').value);
  const out = $('rkOut');
  let err = '';
  if (!(entry > 0) || (!(sl > 0) && !(tp > 0))) {
    out.innerHTML = '<div class="mut">Capital, risk % aur entry bhar ke position size dekhein. Live price ya ATR se SL/TP auto-fill bhi kar sakte hain.</div>';
    rkState = { ok: false };
    return;
  }
  if (!(cap > 0)) err = 'Capital 0 se bada hona chahiye.';
  else if (!(riskPct > 0) || riskPct > 100) err = 'Risk % 0 se bada aur 100 se kam hona chahiye.';
  else if (!(entry > 0)) err = 'Entry price bharo (ya \u201cLive price bharo\u201d dabayein).';
  else if (!(sl > 0)) err = 'Stop-loss bharo.';
  else if (side === 1 && sl >= entry) err = 'LONG me stop-loss entry se neeche hona chahiye.';
  else if (side === -1 && sl <= entry) err = 'SHORT me stop-loss entry se upar hona chahiye.';
  else if (tp > 0 && side === 1 && tp <= entry) err = 'LONG target entry se upar hona chahiye.';
  else if (tp > 0 && side === -1 && tp >= entry) err = 'SHORT target entry se neeche hona chahiye.';

  rkState = { ok: false };
  if (err) {
    out.innerHTML = `<div class="rkerr">${esc(err)}</div>`;
    return;
  }
  const riskAmt = cap * riskPct / 100;
  const dist = Math.abs(entry - sl);
  // quote currency -> account currency (paper balance is USD)
  const rate = ccyOf(state.cur) === 'INR' && usdInr() > 0 ? usdInr() : 1;
  const qty = riskAmt / (dist / rate);
  const notional = qty * entry / rate;
  const lev = notional / cap;
  let rr = null, rew = null;
  if (tp > 0) {
    rew = Math.abs(tp - entry) * qty / rate;
    rr = Math.abs(tp - entry) / dist;
  }
  rkState = { ok: true, side, entry, sl, tp: tp > 0 ? tp : null, qty, riskAmt, riskPct, rr, rate };
  out.innerHTML = `
    <div class="rk-grid">
      <div><span class="k">Risk amount</span><span class="v">${fmtMoney(riskAmt)}</span></div>
      <div><span class="k">Position size</span><span class="v">${fmtQty(qty)}</span></div>
      <div><span class="k">Notional value</span><span class="v">${fmtMoney(notional)}</span></div>
      <div><span class="k">Leverage</span><span class="v">${lev.toFixed(2)}\u00d7</span></div>
      <div><span class="k">Reward</span><span class="v ${rew != null ? 'up' : ''}">${rew != null ? fmtMoney(rew) : '\u2014'}</span></div>
      <div><span class="k">R : R</span><span class="v ${rr != null ? (rr >= 1 ? 'up' : 'warn') : ''}">${rr != null ? '1 : ' + rr.toFixed(2) : '\u2014'}</span></div>
    </div>
    <div class="rk-note mut">SL distance <b>${fmtCurPrice(state.cur, dist)}</b> (${(dist / entry * 100).toFixed(2)}%) \u00b7 ${side === 1 ? 'LONG' : 'SHORT'} \u00b7
      SL hit par ~<b class="dn">${fmtMoney(riskAmt)}</b> loss${rew != null ? ` \u00b7 target hit par ~<b class="up">${fmtMoney(rew)}</b> profit` : ''}.${rate > 1 ? ` <span class="mut">(INR \u2192 USD @ ${rate.toFixed(2)})</span>` : ''}</div>
    ${rr != null && rr < 1 ? '<div class="rkwarn">\u26a0 R:R 1 se kam hai \u2014 risk ke mukable reward kamzor hai.</div>' : ''}`;
}

function saveRisk() {
  store.set('td2_risk', {
    cap: $('rkCap').value, riskPct: $('rkRisk').value, side: $('rkSide').value,
    entry: $('rkEntry').value, sl: $('rkSl').value, tp: $('rkTp').value
  });
}

function rkOnSymbolChange() {
  $('rkSl').value = '';
  $('rkTp').value = '';
  const d = PR[state.cur];
  if (d) { $('rkEntry').value = +d.p.toFixed(6); rkPending = false; }
  else { $('rkEntry').value = ''; rkPending = true; }
  rkCalc(); saveRisk();
}

function bindRisk() {
  const r = store.get('td2_risk', null) || {};
  const has = v => v !== undefined && v !== null && v !== '';
  $('rkCap').value = has(r.cap) ? r.cap : 50000;
  $('rkRisk').value = has(r.riskPct) ? r.riskPct : 1;
  $('rkSide').value = r.side === '-1' ? '-1' : '1';
  $('rkEntry').value = has(r.entry) ? r.entry : '';
  $('rkSl').value = has(r.sl) ? r.sl : '';
  $('rkTp').value = has(r.tp) ? r.tp : '';
  rkPending = !$('rkEntry').value && !PR[state.cur];
  rkCalc();

  ['rkCap', 'rkRisk', 'rkSide', 'rkEntry', 'rkSl', 'rkTp'].forEach(id => {
    $(id).addEventListener('input', () => { rkCalc(); saveRisk(); });
    $(id).addEventListener('change', () => { rkCalc(); saveRisk(); });
  });

  $('rkUseLive').onclick = () => {
    const d = PR[state.cur];
    if (!d) { toast('Live price abhi nahi aaya, 2 second baad try karein.', 'warn'); return; }
    $('rkEntry').value = +d.p.toFixed(6);
    rkPending = false;
    rkCalc(); saveRisk();
    toast('Live entry bhar diya: ' + fmtCurPrice(state.cur, d.p), 'ok');
  };

  $('rkAuto').onclick = () => {
    const d = PR[state.cur];
    const entry = num($('rkEntry').value) || (d && d.p);
    if (!entry) { toast('Pehle entry ya live price chahiye.', 'warn'); return; }
    if (!(state.atr > 0)) { toast('ATR abhi load nahi hua \u2014 signal ka intezar karein.', 'warn'); return; }
    const side = +$('rkSide').value, a = state.atr;
    $('rkEntry').value = +entry.toFixed(6);
    $('rkSl').value = +(entry - side * 1.5 * a).toFixed(6);
    $('rkTp').value = +(entry + side * 3 * a).toFixed(6);
    rkPending = false;
    rkCalc(); saveRisk();
    toast(`ATR ${fmtCurPrice(state.cur, a)} \u00b7 SL 1.5\u00d7ATR aur TP 3\u00d7ATR bhar diya (R:R 1:2)`, 'ok');
  };

  $('rkToJournal').onclick = () => {
    if (!rkState.ok) { toast('Pehle risk calculator ke fields sahi bharo.', 'warn'); return; }
    $('jnSym').value = state.cur;
    $('jnSide').value = rkState.side === 1 ? 'LONG' : 'SHORT';
    $('jnEntry').value = +rkState.entry.toFixed(6);
    $('jnQty').value = +rkState.qty.toPrecision(6);
    $('jnSl').value = rkState.sl ? +rkState.sl.toFixed(6) : '';
    $('jnTp').value = rkState.tp ? +rkState.tp.toFixed(6) : '';
    $('jnNote').value = `${state.cur} ${state.tf} \u00b7 risk ${rkState.riskPct}% (${fmtMoney(rkState.riskAmt)})`;
    $('journalPanel').scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('Risk calculator se journal form me bhar diya \u2014 \u201cTrade add karo\u201d dabayein.', 'ok');
  };

  $('rkToPaper').onclick = () => {
    if (!rkState.ok) { toast('Pehle risk calculator ke fields sahi bharo.', 'warn'); return; }
    if (!$('ppSym')) { toast('Paper portfolio load nahi hua.', 'err'); return; }
    $('ppSym').value = state.cur;
    const live = PR[state.cur];
    let q = rkState.qty, adjusted = false;
    if (live && live.p > 0 && typeof pp !== 'undefined' && typeof ppUsed === 'function') {
      const rate = ccyOf(state.cur) === 'INR' && usdInr() > 0 ? usdInr() : 1;
      const maxQ = (pp.bal - ppUsed()) * rate / live.p * 0.995;
      if (q > maxQ) { q = maxQ; adjusted = true; }
    }
    $('ppQty').value = q > 0 ? +q.toPrecision(6) : '';
    $('ppSl').value = rkState.sl ? +rkState.sl.toFixed(6) : '';
    $('ppTp').value = rkState.tp ? +rkState.tp.toFixed(6) : '';
    $('paperPanel').scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast(adjusted
      ? 'Paper balance ke hisaab se qty kam kar di \u2014 phir Buy/Sell dabayein.'
      : 'Paper portfolio me bhar diya \u2014 Buy ya Sell dabayein.', adjusted ? 'warn' : 'ok');
  };
}

/* ------------------------------------------------------------- journal ---- */
let journal = store.get('td2_journal', []);
if (!Array.isArray(journal)) journal = [];
let closingId = null;

function saveJournal() {
  store.set('td2_journal', journal.slice(0, 300));
}
function jnCalc(t) {
  if (t.status !== 'CLOSED' || !(t.exit > 0)) return { pnl: null, r: null };
  const dir = t.side === 'LONG' ? 1 : -1;
  const pnl = (t.exit - t.entry) * dir * t.qty;
  let r = null;
  if (t.sl > 0) {
    const risk = Math.abs(t.entry - t.sl);
    if (risk > 0) r = ((t.exit - t.entry) * dir) / risk;
  }
  return { pnl, r: r != null && Number.isFinite(r) ? r : null };
}
function jnData() {
  const closed = journal.filter(t => t.status === 'CLOSED');
  let wins = 0, net = 0, gp = 0, gl = 0, rsum = 0, rn = 0, counted = 0;
  closed.forEach(t => {
    const { pnl, r } = jnCalc(t);
    if (pnl == null) return;
    counted++;
    net += pnl;
    if (pnl > 0) { wins++; gp += pnl; } else if (pnl < 0) gl += pnl;
    if (r != null) { rsum += r; rn++; }
  });
  return {
    n: journal.length, open: journal.length - closed.length, counted, wins,
    winRate: counted ? wins / counted * 100 : null,
    net, avgR: rn ? rsum / rn : null,
    pf: gl ? gp / Math.abs(gl) : (gp > 0 ? Infinity : null)
  };
}
function renderJournal() {
  const s = jnData();
  $('jnStats').innerHTML = `
    <div class="stat"><span class="k">Net P&amp;L</span><span class="v ${s.net > 0 ? 'up' : s.net < 0 ? 'dn' : ''}">${s.counted ? signedMoney(s.net) : '\u2014'}</span></div>
    <div class="stat"><span class="k">Win rate</span><span class="v">${s.winRate != null ? s.winRate.toFixed(0) + '%' : '\u2014'}</span></div>
    <div class="stat"><span class="k">Avg R</span><span class="v ${s.avgR > 0 ? 'up' : s.avgR < 0 ? 'dn' : ''}">${s.avgR != null ? (s.avgR >= 0 ? '+' : '') + s.avgR.toFixed(2) + 'R' : '\u2014'}</span></div>
    <div class="stat"><span class="k">Trades</span><span class="v">${s.n}<span class="mut" style="font-size:10px"> \u00b7 ${s.open} open</span></span></div>`;

  const box = $('jnList');
  if (!journal.length) {
    box.innerHTML = '<div class="mut empty">Abhi koi trade nahi. Risk calculator se ya upar form se apna pehla trade add karein.</div>';
    return;
  }
  box.innerHTML = journal.slice(0, 100).map(t => {
    const { pnl, r } = jnCalc(t);
    const d = new Date(t.ts);
    const date = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) + ' ' +
      d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const open = t.status !== 'CLOSED';
    const closeUI = !open ? '' : closingId === t.id
      ? `<div class="jn-close"><input id="jnExit" class="inp" type="number" step="any" inputmode="decimal" placeholder="Exit price"
           value="${PR[t.sym] ? +PR[t.sym].p.toFixed(6) : ''}">
         <button class="btn sm" data-save="${t.id}">Save</button>
         <button class="btn ghost sm" data-cancel="1">Cancel</button></div>`
      : `<div class="jn-act"><button class="btn ghost sm" data-close="${t.id}">Close @ exit</button></div>`;
    return `<div class="jn-item">
      <div class="jn-top">
        <span class="jn-sym">${esc(t.sym)} <span class="dir ${t.side === 'LONG' ? 'long' : 'short'}">${t.side}</span></span>
        <span class="jn-date mut">${date}</span>
        <span class="jn-pnl ${pnl == null ? 'mut' : pnl >= 0 ? 'up' : 'dn'}">${open ? 'OPEN' : signedMoney(pnl)}</span>
        <button class="xbtn" data-del="${t.id}" title="Delete">\u2715</button>
      </div>
      <div class="jn-meta">E ${fmtCurPrice(t.sym, t.entry)} \u00b7 SL ${t.sl ? fmtCurPrice(t.sym, t.sl) : '\u2014'} \u00b7 TP ${t.tp ? fmtCurPrice(t.sym, t.tp) : '\u2014'} \u00b7 Qty ${fmtQty(t.qty)}${r != null ? ` \u00b7 <b class="${r >= 0 ? 'up' : 'dn'}">${r >= 0 ? '+' : ''}${r.toFixed(2)}R</b>` : ''}</div>
      ${t.note ? `<div class="jn-note">${esc(t.note)}</div>` : ''}
      ${closeUI}
    </div>`;
  }).join('');
  if (closingId) {
    const inp = $('jnExit');
    if (inp) { inp.focus(); inp.select(); }
  }
}

function fillSymbolSelects() {
  const opts = ALL.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  $('jnSym').innerHTML = opts;
  $('alSym').innerHTML = opts;
  $('jnSym').value = state.cur;
  $('alSym').value = state.cur;
}

function bindJournal() {
  fillSymbolSelects();
  const d = PR[state.cur];
  if (d) $('jnEntry').value = +d.p.toFixed(6);
  renderJournal();

  $('jnSym').addEventListener('change', () => {
    const live = PR[$('jnSym').value];
    if (live && !$('jnEntry').value) $('jnEntry').value = +live.p.toFixed(6);
  });

  $('jnAdd').onclick = () => {
    const sym = $('jnSym').value, side = $('jnSide').value;
    const entry = num($('jnEntry').value), qty = num($('jnQty').value);
    const sl = num($('jnSl').value), tp = num($('jnTp').value);
    const note = $('jnNote').value.trim();
    if (!SYM[sym]) { toast('Symbol chunein.', 'warn'); return; }
    if (!(entry > 0)) { toast('Entry price sahi bharo.', 'warn'); return; }
    if (!(qty > 0)) { toast('Qty sahi bharo \u2014 risk calculator se auto aa sakti hai.', 'warn'); return; }
    if (sl > 0 && side === 'LONG' && sl >= entry) { toast('LONG me SL entry se neeche hona chahiye.', 'warn'); return; }
    if (sl > 0 && side === 'SHORT' && sl <= entry) { toast('SHORT me SL entry se upar hona chahiye.', 'warn'); return; }
    journal.unshift({
      id: uid(), ts: Date.now(), sym, side, entry, qty,
      sl: sl > 0 ? sl : null, tp: tp > 0 ? tp : null, note: note.slice(0, 160),
      status: 'OPEN', exit: null, exitTs: null
    });
    saveJournal(); renderJournal();
    $('jnNote').value = '';
    toast(`${sym} ${side} journal me add ho gaya`, 'ok');
  };

  $('jnList').addEventListener('click', e => {
    const del = e.target.closest('[data-del]');
    if (del) {
      const t = journal.find(x => x.id === del.dataset.del);
      if (t && confirm(`Ye trade delete karein? (${t.sym} ${t.side})`)) {
        journal = journal.filter(x => x.id !== t.id);
        saveJournal(); renderJournal();
      }
      return;
    }
    const cl = e.target.closest('[data-close]');
    if (cl) { closingId = cl.dataset.close; renderJournal(); return; }
    const cancel = e.target.closest('[data-cancel]');
    if (cancel) { closingId = null; renderJournal(); return; }
    const save = e.target.closest('[data-save]');
    if (save) {
      const t = journal.find(x => x.id === save.dataset.save);
      if (!t) return;
      const ex = num($('jnExit').value);
      if (!(ex > 0)) { toast('Sahi exit price daalein.', 'warn'); return; }
      t.exit = ex; t.exitTs = Date.now(); t.status = 'CLOSED';
      closingId = null;
      saveJournal(); renderJournal();
      const c = jnCalc(t);
      toast(`Trade closed \u00b7 ${signedMoney(c.pnl)}${c.r != null ? ` (${c.r >= 0 ? '+' : ''}${c.r.toFixed(2)}R)` : ''}`, 'ok');
      return;
    }
  });

  $('jnExport').onclick = () => {
    if (!journal.length) { toast('Journal khaali hai \u2014 export ke liye koi trade nahi.', 'warn'); return; }
    const head = ['date', 'symbol', 'side', 'entry', 'stop', 'target', 'qty', 'status', 'exit', 'exit_date', 'pnl', 'r_multiple', 'note'];
    const rows = journal.map(t => {
      const c = jnCalc(t);
      return [
        new Date(t.ts).toISOString(), t.sym, t.side, t.entry, t.sl == null ? '' : t.sl,
        t.tp == null ? '' : t.tp, t.qty, t.status, t.exit == null ? '' : t.exit,
        t.exitTs ? new Date(t.exitTs).toISOString() : '', c.pnl == null ? '' : c.pnl,
        c.r == null ? '' : c.r, t.note || ''
      ];
    });
    const csv = [head, ...rows].map(r => r.map(v => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'trading-journal-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Journal CSV export ho gaya', 'ok');
  };
}

function bindDesk() {
  bindRisk();
  bindJournal();
}
