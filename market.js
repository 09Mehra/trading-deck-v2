/* ==========================================================================
   Trading Command Deck - alerts, funding/OI, live order book, news
   ========================================================================== */

/* -------------------------------------------------------------- alerts ---- */
let alerts = store.get('td2_alerts', []);
if (!Array.isArray(alerts)) alerts = [];

/* ------------------------------------------------------------- telegram ---- */
let tgReady = false;
let tgOn = store.get('td2_tg', false) === true;

async function loadTelegramState() {
  const st = $('tgState');
  try {
    const r = await fetch('/api/status', { cache: 'no-store' });
    const j = await r.json();
    const t = j.telegram || {};
    tgReady = !!t.ready;
    st.textContent = tgReady ? 'Telegram: ready' : 'Telegram: setup';
    st.className = 'mini ' + (tgReady ? 'up' : 'mut');
    st.title = t.hint || '';
  } catch (e) {
    tgReady = false;
    st.textContent = 'Telegram: offline';
    st.className = 'mini mut';
  }
  $('tgOn').checked = tgOn && tgReady;
  $('tgOn').disabled = !tgReady;
}

async function tgSend(text, quiet) {
  try {
    const r = await fetch('/api/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
    if (!quiet) toast('Telegram par bhej diya \u2705', 'ok');
    return true;
  } catch (e) {
    if (!quiet) toast('Telegram: ' + e.message, 'err', 7500);
    return false;
  }
}

function bindTelegram() {
  loadTelegramState();
  $('tgOn').addEventListener('change', e => {
    tgOn = e.target.checked;
    store.set('td2_tg', tgOn);
    if (tgOn && !tgReady) {
      toast('Telegram configured nahi hai — config.json me token aur chat id daalein.', 'warn', 7000);
    }
  });
  $('tgTest').onclick = () => tgSend('\u2705 Trading Command Deck test — alerts yahan aayenge.');
  $('sigTg').onclick = () => {
    if (!tgReady) {
      toast('Telegram set nahi hai. config.json me telegram_bot_token + telegram_chat_id daalein.', 'warn', 8000);
      return;
    }
    const why = ($('why').innerText || '').replace(/\s+/g, ' ').slice(0, 420);
    tgSend(`\ud83d\udcca ${state.cur} \u00b7 ${state.tf}\nSignal: ${$('sig').textContent}\n${why}\n\nTrading Command Deck \u2014 analysis only, not advice.`);
  };
}

function saveAlerts() {
  store.set('td2_alerts', alerts.slice(-100));
}
function syncAlertPricePlaceholder() {
  const d = PR[$('alSym').value];
  $('alPrice').placeholder = d ? 'Price (' + fmtCurPrice($('alSym').value, d.p) + ')' : 'Price';
}
function renderAlerts() {
  const box = $('alList');
  const rows = alerts.slice().sort((a, b) => b.created - a.created);
  if (!rows.length) {
    box.innerHTML = '<div class="mut empty">Koi alert set nahi hai. Price cross hote hi toast + beep + browser notification milega.</div>';
    return;
  }
  const hit = alerts.some(a => a.triggered);
  box.innerHTML = (hit ? '<button class="btn ghost sm" id="alClear" style="align-self:flex-start">Hit alerts clear karo</button>' : '') +
    rows.map(a => {
      const d = PR[a.sym];
      const cur = d ? fmtCurPrice(a.sym, d.p) : '\u2014';
      return `<div class="al-row ${a.triggered ? 'trig' : ''}">
        <span class="al-main"><b>${esc(a.sym)}</b> ${a.dir === 'above' ? '\u25b2 \u2265' : '\u25bc \u2264'}
          <span class="mono">${fmtCurPrice(a.sym, a.price)}</span>
          <span class="mut">(ab ${cur})</span>
          ${a.triggered ? '<span class="tag gold">hit</span>' : ''}</span>
        <button class="xbtn" data-del-alert="${a.id}" title="Alert hatado">\u2715</button>
      </div>`;
    }).join('');
}
function beep() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!beep.ctx) beep.ctx = new AC();
    const ctx = beep.ctx;
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime;
    [0, .18].forEach((off, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = i ? 1175 : 880;
      g.gain.setValueAtTime(.0001, t + off);
      g.gain.exponentialRampToValueAtTime(.18, t + off + .02);
      g.gain.exponentialRampToValueAtTime(.0001, t + off + .22);
      o.connect(g); g.connect(ctx.destination);
      o.start(t + off); o.stop(t + off + .24);
    });
  } catch (e) { /* audio optional */ }
}
function checkAlerts() {
  let changed = false;
  alerts.forEach(a => {
    if (a.triggered) return;
    const d = PR[a.sym];
    if (!d) return;
    const hit = a.dir === 'above' ? d.p >= a.price : d.p <= a.price;
    if (!hit) return;
    a.triggered = Date.now();
    changed = true;
    const msg = `${a.sym} ${a.dir === 'above' ? '\u25b2' : '\u25bc'} ${fmtCurPrice(a.sym, a.price)} cross ho gaya \u2014 ab ${fmtCurPrice(a.sym, d.p)}`;
    toast('\ud83d\udd14 Alert: ' + msg, 'alert', 9000);
    beep();
    if (tgOn && tgReady) tgSend('\ud83d\udd14 Alert: ' + msg, true);
    try {
      if (window.Notification && Notification.permission === 'granted') {
        new Notification('Trading Deck alert', { body: msg, tag: 'td-alert-' + a.id });
      }
    } catch (e) { /* notification optional */ }
  });
  if (changed) { saveAlerts(); renderAlerts(); }
}
function bindAlerts() {
  renderAlerts();
  syncAlertPricePlaceholder();

  $('alSym').addEventListener('change', syncAlertPricePlaceholder);
  $('alAdd').onclick = () => {
    const sym = $('alSym').value, dir = $('alDir').value, price = num($('alPrice').value);
    if (!SYM[sym]) { toast('Symbol chunein.', 'warn'); return; }
    if (!(price > 0)) { toast('Alert price sahi bharo.', 'warn'); return; }
    if (window.Notification && Notification.permission === 'default') {
      try { Notification.requestPermission(); } catch (e) { /* ignore */ }
    }
    alerts.push({ id: uid(), sym, dir, price, created: Date.now(), triggered: null });
    saveAlerts(); renderAlerts();
    $('alPrice').value = '';
    syncAlertPricePlaceholder();
    const d = PR[sym];
    if (d && ((dir === 'above' && d.p >= price) || (dir === 'below' && d.p <= price))) {
      toast('Alert turant trigger hoga \u2014 price already condition par hai.', 'warn');
    } else {
      toast(`Alert set: ${sym} ${dir === 'above' ? '\u2265' : '\u2264'} ${fmtCurPrice(sym, price)}`, 'ok');
    }
    checkAlerts();
    beep.ctx && beep.ctx.resume && beep.ctx.resume();
  };

  $('alList').addEventListener('click', e => {
    const del = e.target.closest('[data-del-alert]');
    if (del) {
      alerts = alerts.filter(a => a.id !== del.dataset.delAlert);
      saveAlerts(); renderAlerts();
      return;
    }
    if (e.target.closest('#alClear')) {
      alerts = alerts.filter(a => !a.triggered);
      saveAlerts(); renderAlerts();
    }
  });
}

/* ------------------------------------------------------- funding / OI ---- */
let FUND = {};
async function pollFunding() {
  if (document.hidden) return;
  try {
    const r = await fetch('/api/funding', { cache: 'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    if (j && typeof j === 'object' && !j.error) { FUND = j; renderFund(); }
  } catch (e) { /* keep old data */ }
}
function renderFund() {
  const box = $('fund');
  if (state.curSrc !== 'delta') {
    box.innerHTML = '<div class="mut empty">Funding rate aur open interest sirf crypto perpetual futures (Delta Exchange) par available hai.</div>';
    return;
  }
  const d = FUND[state.cur];
  if (!d) {
    box.innerHTML = '<div class="mut empty">Funding data load ho raha hai\u2026</div>';
    return;
  }
  const ann = d.funding * 3 * 365;
  box.innerHTML = `<div class="fund-grid">
      <div><span class="k">Mark price</span><span class="v">${fmtPrice(d.mark)}</span></div>
      <div><span class="k">Funding rate</span><span class="v ${d.funding >= 0 ? 'warn' : 'up'}" title="Delta funding rate, per 8h interval">${d.funding >= 0 ? '+' : ''}${d.funding.toFixed(4)}%</span></div>
      <div><span class="k">Open interest</span><span class="v">${fmtUsd(d.oi)}</span></div>
      <div><span class="k">24h range</span><span class="v">${fmtPrice(d.low)} \u2013 ${fmtPrice(d.high)}</span></div>
    </div>
    <div class="mini">Annualised funding ~ ${ann.toFixed(1)}% (8h interval) \u00b7 24h turnover ${fmtUsd(d.volume)} \u00b7 Delta Exchange</div>`;
}

/* --------------------------------------------------------- order book ---- */
let depthBusy = false, depthToken = 0;
function resetDepth() {
  const box = $('depth');
  box.dataset.kind = '';
  box.innerHTML = state.curSrc === 'delta'
    ? '<div class="mut empty">Order book load ho raha hai\u2026</div>'
    : '<div class="mut empty">Live order book sirf crypto perpetuals (Delta Exchange) par milta hai.</div>';
}
async function pollDepth() {
  if (document.hidden) return;
  if (state.curSrc !== 'delta') { renderDepth(); return; }
  if (depthBusy) return;
  depthBusy = true;
  const token = ++depthToken, sym = state.cur;
  try {
    const r = await fetch('/api/depth?symbol=' + encodeURIComponent(sym), { cache: 'no-store' });
    const j = await r.json();
    if (token !== depthToken || sym !== state.cur) return;
    if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
    renderDepth(j);
  } catch (e) { /* keep previous ladder */ }
  finally { depthBusy = false; }
}
function renderDepth(d) {
  const box = $('depth');
  $('obSym').textContent = state.cur + ' \u00b7 Delta \u00b7 top 8';
  if (state.curSrc !== 'delta') {
    if (box.dataset.kind !== 'fx') {
      box.dataset.kind = 'fx';
      box.innerHTML = '<div class="mut empty">Live order book sirf crypto perpetuals (Delta Exchange) par milta hai. Forex/Gold aur Indian market par Yahoo quote use hota hai.</div>';
    }
    return;
  }
  if (box.dataset.kind !== 'ob') {
    box.dataset.kind = 'ob';
    box.innerHTML = '<div class="mut empty">Order book load ho raha hai\u2026</div>';
  }
  if (!d || !Array.isArray(d.bids) || !Array.isArray(d.asks) || !d.bids.length || !d.asks.length) return;

  const asks = d.asks.slice(0, 8), bids = d.bids.slice(0, 8);
  const max = Math.max(...asks.map(x => x[1]), ...bids.map(x => x[1])) || 1;
  const bestAsk = asks[0][0], bestBid = bids[0][0];
  const spread = bestAsk - bestBid;
  const spct = bestBid ? spread / bestBid * 100 : 0;
  const row = (x, cls) => `<div class="ob-row ${cls}">
      <i class="ob-bar" style="width:${(x[1] / max * 100).toFixed(1)}%"></i>
      <span class="ob-p">${fmtPrice(x[0])}</span><span class="ob-s">${fmtQty(x[1])}</span>
    </div>`;
  const sumB = bids.reduce((p, x) => p + x[1], 0);
  const sumA = asks.reduce((p, x) => p + x[1], 0);
  const bp = (sumA + sumB) ? sumB / (sumA + sumB) * 100 : 50;
  box.innerHTML = `<div class="ob">${asks.slice().reverse().map(x => row(x, 'ask')).join('')}</div>
    <div class="ob-mid"><span class="mut">Spread ${fmtPrice(spread)} (${spct.toFixed(3)}%)</span><span class="mut">Mid ${fmtPrice((bestAsk + bestBid) / 2)}</span></div>
    <div class="ob">${bids.map(x => row(x, 'bid')).join('')}</div>
    <div class="imb"><span class="imb-b" style="width:${bp.toFixed(1)}%"></span><span class="imb-a" style="width:${(100 - bp).toFixed(1)}%"></span></div>
    <div class="imb-lbl"><span class="up">Bids ${bp.toFixed(0)}%</span><span class="dn">Asks ${(100 - bp).toFixed(0)}%</span></div>
    <div class="mini" style="margin-top:5px">Depth = top 8 levels \u00b7 size contracts me \u00b7 ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</div>`;
}

/* ---------------------------------------------------------------- news ---- */
let newsCat = 'all', newsBusy = false, newsItems = [], newsSel = null, newsAiView = '';
const newsAiCache = new Map(), newsAiPending = new Map();
function newsKey(it) { return it ? ((it.link || '') + '|' + (it.title || '')) : ''; }

async function loadNews(force) {
  if (newsBusy) return;
  newsBusy = true;
  const box = $('newsW');
  if (!box.children.length) {
    box.innerHTML = '<div class="mut empty" style="padding:10px 8px">News load ho rahi hai\u2026</div>';
  }
  try {
    const r = await fetch('/api/news?cat=' + newsCat + '&limit=60' + (force ? '&force=1' : ''), { cache: 'no-store' });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error((j && j.error) || ('HTTP ' + r.status));
    renderNews(j.items || []);
  } catch (e) {
    box.innerHTML = '<div class="mut empty" style="padding:10px 8px">News load nahi hui: ' + esc(e.message) + '</div>';
  } finally {
    newsBusy = false;
  }
}
function renderNews(items) {
  newsItems = Array.isArray(items) ? items : [];
  const box = $('newsW');
  box.innerHTML = '';
  if (!newsItems.length) {
    box.innerHTML = '<div class="mut empty" style="padding:10px 8px">Is category me abhi news nahi mili.</div>';
    return;
  }
  const frag = document.createDocumentFragment();
  newsItems.forEach((it, i) => {
    const a = document.createElement('a');
    a.className = 'news-item';
    a.href = it.link;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.dataset.newsIdx = String(i);
    a.title = 'Click karo: Hinglish AI summary + market par asar';
    const t = document.createElement('div');
    t.className = 'news-t';
    t.textContent = it.title;
    const m = document.createElement('div');
    m.className = 'news-m mut';
    const tag = document.createElement('span');
    tag.className = 'tag ' + (it.cat === 'crypto' ? 'cy' : 'gold');
    tag.textContent = it.cat === 'crypto' ? 'Crypto' : 'Markets';
    const meta = document.createElement('span');
    meta.textContent = `${it.src} \u00b7 ${ago(it.ts * 1000)}`;
    const hint = document.createElement('span');
    hint.className = 'news-ai-hint';
    hint.textContent = '\u2728 AI summary';
    m.append(tag, meta, hint);
    a.append(t, m);
    frag.appendChild(a);
  });
  box.appendChild(frag);
}

/* ---- news click: Hinglish AI summary + market impact modal ---- */
const NEWS_BIAS = {
  bullish: { label: '\u25b2 Bullish bias', cls: 'up' },
  bearish: { label: '\u25bc Bearish bias', cls: 'dn' },
  volatile: { label: '\u26a1 Volatile', cls: 'gold' },
  neutral: { label: '\u25c6 Neutral', cls: 'mut' }
};
function newsParas(txt) {
  return String(txt || '').split(/\n+/).map(x => x.trim()).filter(Boolean).map(x => `<p>${esc(x)}</p>`).join('');
}
function openNewsModal(it) {
  if (!it || !$('newsModal')) return;
  newsSel = it;
  const modal = $('newsModal');
  $('nmTitle').textContent = it.title || '';
  $('nmTag').textContent = it.cat === 'crypto' ? 'Crypto' : 'Markets';
  $('nmTag').className = 'tag ' + (it.cat === 'crypto' ? 'cy' : 'gold');
  $('nmMeta').textContent = [it.src, ago(it.ts * 1000)].filter(Boolean).join(' \u00b7 ');
  const link = $('nmLink');
  if (it.link) { link.href = it.link; link.style.display = ''; } else { link.style.display = 'none'; link.removeAttribute('href'); }
  const ex = $('nmExcerpt'), exTxt = $('nmExcerptTxt');
  if (it.summary) { ex.style.display = ''; exTxt.textContent = it.summary; } else { ex.style.display = 'none'; exTxt.textContent = ''; }
  modal.classList.add('on');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('nm-open');
  showNewsAi(it, false);
}
function closeNewsModal() {
  const modal = $('newsModal');
  if (!modal || !modal.classList.contains('on')) return;
  modal.classList.remove('on');
  modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('nm-open');
  newsAiView = '';
  newsSel = null;
}
function renderNewsAi(d) {
  const body = $('nmBody');
  const b = NEWS_BIAS[d.bias] || NEWS_BIAS.neutral;
  const assets = (Array.isArray(d.assets) ? d.assets : []).map(a => `<span class="nm-chip">${esc(a)}</span>`).join('');
  body.innerHTML = `
    <div class="nm-src"><span class="tag cy">\u2728 AI Summary</span><span class="mut">Hinglish \u00b7 sirf is news item par based</span></div>
    <div class="nm-biasrow">
      <span class="nm-bias ${b.cls}">${b.label}</span>
      ${d.headline ? `<span class="nm-hl">${esc(d.headline)}</span>` : ''}
    </div>
    <div class="nm-sec"><h4>\ud83d\udcf0 News me kya hai</h4>${newsParas(d.what) || '<p class="mut">\u2014</p>'}</div>
    ${d.impact ? `<div class="nm-sec"><h4>\ud83d\udcc8 Market par kya asar ho sakta hai</h4>${newsParas(d.impact)}</div>` : ''}
    ${assets ? `<div class="nm-sec"><h4>\ud83c\udfaf Kaunse markets / sectors affect ho sakte hain</h4><div class="nm-chips">${assets}</div></div>` : ''}
    ${d.watch ? `<div class="nm-sec nm-watch"><h4>\ud83d\udc40 Kya dekhna / dhyan rakhna hai</h4>${newsParas(d.watch)}</div>` : ''}
    <div class="nm-note">${d.note ? esc(d.note) + ' ' : ''}Ye summary AI-generated hai aur sirf di gayi headline/excerpt par based hai \u2014 details original article me confirm karein. Educational only, financial advice nahi.</div>`;
  $('nmRetry').disabled = false;
}
async function fetchNewsSummary(it, force) {
  const key = newsKey(it);
  if (!force && newsAiCache.has(key)) return newsAiCache.get(key);
  if (!force && newsAiPending.has(key)) return newsAiPending.get(key);
  const p = (async () => {
    const r = await fetch('/api/news/summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: it.title, link: it.link, src: it.src, cat: it.cat, ts: it.ts, summary: it.summary || '', force: !!force })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  })();
  newsAiPending.set(key, p);
  try {
    const data = await p;
    if (newsAiCache.size >= 80) newsAiCache.delete(newsAiCache.keys().next().value);
    newsAiCache.set(key, data);
    return data;
  } finally {
    newsAiPending.delete(key);
  }
}
async function showNewsAi(it, force) {
  const key = newsKey(it);
  newsAiView = key;
  const body = $('nmBody'), retry = $('nmRetry');
  if (!force && newsAiCache.has(key)) { renderNewsAi(newsAiCache.get(key)); return; }
  retry.disabled = true;
  body.innerHTML = `<div class="nm-load"><div class="nm-spin"></div><div><b>AI is news ko samajh raha hai\u2026</b><span class="mut">Hinglish me summary + market par asar ban raha hai (5\u201315 sec lag sakte hain).</span></div></div>`;
  try {
    const data = await fetchNewsSummary(it, force);
    if (newsAiView !== key) return;
    renderNewsAi(data);
  } catch (e) {
    if (newsAiView !== key) return;
    body.innerHTML = `<div class="nm-err"><b>Summary nahi ban payi:</b> ${esc(e && e.message ? e.message : e)}<div class="mut" style="margin-top:5px">Neeche se original article khol sakte ho, ya \u201c\u21bb Dobara summary\u201d try karo.</div></div>`;
    retry.disabled = false;
  }
}
function bindNews() {
  $('newsTabs').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    newsCat = b.dataset.cat;
    $('newsTabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    loadNews();
  });
  $('newsRefresh').onclick = () => loadNews(true);
  $('newsW').addEventListener('click', e => {
    const a = e.target.closest('a.news-item');
    if (!a) return;
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return; // new tab me kholne do
    e.preventDefault();
    const it = newsItems[+a.dataset.newsIdx];
    if (it) openNewsModal(it);
  });
  const modal = $('newsModal');
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target.closest('[data-nm-close]')) { closeNewsModal(); return; }
      if (e.target.closest('#nmRetry')) {
        if (newsSel && !$('nmRetry').disabled) showNewsAi(newsSel, true);
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modal.classList.contains('on')) closeNewsModal();
    });
  }
}

function bindMarket() {
  bindAlerts();
  bindTelegram();
  bindNews();
  renderFund();
  resetDepth();
  pollFunding();
  pollDepth();
  setInterval(() => { if (!document.hidden) pollFunding(); }, 15000);
  setInterval(() => { if (!document.hidden) pollDepth(); }, 2500);
  setInterval(() => { if (!document.hidden) loadNews(); }, 180000);
}
