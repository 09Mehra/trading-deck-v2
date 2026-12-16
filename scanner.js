/* ==========================================================================
   Trading Command Deck - market scanner
   One-click scan of the whole watchlist: trend, RSI, breakout, volume spike.
   ========================================================================== */

let scanBusy = false, scanRows = [], scanTfUsed = '';

function scanTags(r) {
  const t = [];
  if (r.rsi < 30) t.push(['RSI oversold', 'up']);
  else if (r.rsi > 70) t.push(['RSI overbought', 'dn']);
  if (r.breakout === 1) t.push(['20-bar breakout', 'up']);
  else if (r.breakout === -1) t.push(['20-bar breakdown', 'dn']);
  if (r.volSpike) t.push(['Volume spike', 'warn']);
  if (r.trend === 1) t.push(['Uptrend', 'up']);
  else if (r.trend === -1) t.push(['Downtrend', 'dn']);
  return t;
}

async function scanOne(sym, tf) {
  const k = await klFor(SYM[sym].src, sym, tf, 320);
  if (k.length < 60) throw new Error('kaafi candles nahi');
  const D = OHLC(k), c = D.c, last = c.at(-1);
  const x = calc(c).at(-1);
  const rv = rsi(c).at(-1);
  const e20 = ema(c, 20).at(-1), e50 = ema(c, 50).at(-1);
  const H = mxx(D.h, 20), L = mnn(D.l, 20);
  const prevH = H.at(-2), prevL = L.at(-2);
  const vol = D.v.some(v => v > 0) ? D.v : null;
  let volSpike = false;
  if (vol && vol.length > 21) {
    const avg = vol.slice(-21, -1).reduce((a, b) => a + b, 0) / 20;
    volSpike = avg > 0 && vol.at(-1) > avg * 1.8;
  }
  const a = atr(D.h, D.l, c, 14).at(-1) || 0;
  const ch = c.length > 25 ? (last / c[c.length - 25] - 1) * 100 : null;
  return {
    sym, last, ch, rsi: rv, score: x.s,
    v: x.s >= 2 ? 'BUY' : x.s <= -2 ? 'SELL' : 'HOLD',
    trend: e20 > e50 && last > e20 ? 1 : e20 < e50 && last < e20 ? -1 : 0,
    breakout: last > prevH ? 1 : last < prevL ? -1 : 0,
    volSpike, atrPct: last ? a / last * 100 : null
  };
}

async function runScan() {
  if (scanBusy) return;
  const btn = $('scanBtn'), out = $('scanOut');
  const tf = $('scanTf').value;
  scanBusy = true;
  btn.disabled = true;
  const old = btn.textContent;
  btn.textContent = 'Scanning…';
  const rows = [];
  try {
    for (let i = 0; i < ALL.length; i++) {
      if (i === 0 || i % 2 === 0) {
        out.innerHTML = `<div class="mut empty">Scanning ${i + 1}/${ALL.length} · ${esc(ALL[i])}…</div>`;
      }
      try {
        rows.push(await scanOne(ALL[i], tf));
      } catch (e) {
        rows.push({ sym: ALL[i], err: true });
      }
      await sleep(60);
    }
    scanRows = rows;
    scanTfUsed = tf;
    renderScan();
  } catch (e) {
    out.innerHTML = '<div class="rkerr">Scan fail: ' + esc(e.message) + '</div>';
  } finally {
    scanBusy = false;
    btn.disabled = false;
    btn.textContent = old;
  }
}

function renderScan() {
  const out = $('scanOut');
  const ok = scanRows.filter(r => !r.err);
  const bad = scanRows.filter(r => r.err);
  if (!ok.length) {
    out.innerHTML = '<div class="mut empty">Scan me data nahi aaya. Dobara try karein.</div>';
    return;
  }
  ok.sort((a, b) => Math.abs(b.score) - Math.abs(a.score) || Math.abs(b.ch || 0) - Math.abs(a.ch || 0));
  const buys = ok.filter(r => r.v === 'BUY').length, sells = ok.filter(r => r.v === 'SELL').length;
  const stamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  out.innerHTML = `<div class="scan-sum mut">${scanTfUsed} · ${ok.length} symbols · <b class="up">${buys} BUY</b> · <b class="dn">${sells} SELL</b> · ${ok.length - buys - sells} neutral${bad.length ? ` · ${bad.length} n/a` : ''} · ${stamp}<br>Row par click karo — chart usi symbol par khul jayega.</div>
    <div class="scan-tbl"><table class="tbl">
      <thead><tr><th>Symbol</th><th class="num">Price</th><th class="num">Change</th><th class="num">RSI</th><th>Signal</th><th>Tags</th></tr></thead>
      <tbody>${ok.map(r => {
        const tags = scanTags(r);
        return `<tr data-scan="${esc(r.sym)}" class="scan-row">
          <td><b>${esc(r.sym)}</b></td>
          <td class="num">${fmtCurPrice(r.sym, r.last)}</td>
          <td class="num ${r.ch == null ? 'mut' : r.ch >= 0 ? 'up' : 'dn'}">${r.ch == null ? '—' : (r.ch >= 0 ? '+' : '') + r.ch.toFixed(2) + '%'}</td>
          <td class="num ${r.rsi < 30 ? 'up' : r.rsi > 70 ? 'dn' : ''}" title="RSI 14">${r.rsi.toFixed(0)}</td>
          <td class="${r.v === 'BUY' ? 'up' : r.v === 'SELL' ? 'dn' : 'mut'}"><b>${r.v}</b></td>
          <td class="scan-tags">${tags.map(t => `<span class="tag ${t[1] === 'up' ? 'cy' : t[1] === 'dn' ? 'sell' : 'gold'}">${esc(t[0])}</span>`).join('') || '<span class="mut">—</span>'}</td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
}

function bindScanner() {
  $('scanBtn').onclick = runScan;
  $('scanTf').addEventListener('change', () => { if (scanRows.length && !scanBusy) runScan(); });
  $('scanOut').addEventListener('click', e => {
    const tr = e.target.closest('[data-scan]');
    if (!tr) return;
    pick(tr.dataset.scan);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  // first scan once prices + candles have settled
  setTimeout(() => { if (!scanRows.length && !scanBusy) runScan(); }, 4500);
}
