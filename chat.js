/* ==========================================================================
   Trading Command Deck - AI assistant chat + live context
   ========================================================================== */

const hist = [];
let chatBusy = false, chatGreeted = false;
const SUGS = [
  'Is chart ka analysis karo',
  'SL aur position size kaise set karu?',
  'BTC ka short-term outlook',
  'Meri journal stats dekho',
  'Paper portfolio review karo',
  'Features ka kaam samjhao'
];

function fmtChat(text) {
  let s = esc(text || '');
  s = s.replace(/```([\s\S]*?)```/g, (m, c) => `<code>${c.trim()}</code>`);
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/^#{2,3}\s+(.+)$/gm, '<strong>$1</strong>');
  return s;
}
function addMsg(text, who) {
  const d = document.createElement('div');
  d.className = 'm ' + who;
  if (who === 'a') d.innerHTML = fmtChat(text);
  else d.textContent = text;
  $('cm').appendChild(d);
  $('cm').scrollTop = 1e9;
  return d;
}
function renderSugs() {
  $('sug').innerHTML = SUGS.map(s => `<button class="sugchip">${esc(s)}</button>`).join('');
}
function closeChat() { $('cw').classList.remove('on'); }

/* Mobile keyboard ke saath chat panel ko theek jagah rakhne ke liye:
   visualViewport se pata karte hain keyboard kitni jagah le raha hai aur
   panel ki height/bottom CSS variables update karte hain. */
let chatFitRaf = 0, chatKbWasOpen = false;
function fitChatViewport(scrollBottom) {
  const root = document.documentElement;
  const vv = window.visualViewport;
  if (!vv) return;
  const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  const kbOpen = kb > 24;
  const narrow = window.innerWidth <= 760;
  const base = narrow ? (kbOpen ? 8 : 72) : (kbOpen ? 12 : 86);
  const maxH = kbOpen
    ? Math.max(220, Math.min(570, vv.height - 16))
    : Math.max(220, Math.min(570, vv.height * 0.74, vv.height - 96));
  root.style.setProperty('--chat-bottom', Math.round(kb + base) + 'px');
  root.style.setProperty('--chat-maxh', Math.round(maxH) + 'px');
  const cw = $('cw');
  if (cw && cw.classList.contains('on') && (scrollBottom || (kbOpen && !chatKbWasOpen))) {
    const cm = $('cm');
    if (cm) cm.scrollTop = cm.scrollHeight;
  }
  chatKbWasOpen = kbOpen;
}
function scheduleChatFit(scrollBottom) {
  cancelAnimationFrame(chatFitRaf);
  chatFitRaf = requestAnimationFrame(() => fitChatViewport(scrollBottom));
}

function openChat() {
  $('cw').classList.add('on');
  fitChatViewport(true);
  setTimeout(() => fitChatViewport(true), 120);
  setTimeout(() => fitChatViewport(false), 420);
  if (!chatGreeted) {
    chatGreeted = true;
    addMsg('Namaste! Main aapka trading AI assistant hoon. English, Hindi ya Hinglish me kuch bhi poochho \u2014 market, strategy, is chart ka analysis, risk ya journal.', 'a');
  }
}

function buildContext() {
  const s = (typeof jnData === 'function') ? jnData() : null;
  return {
    symbol: state.cur,
    timeframe: state.tf,
    source: srcLabel(state.curSrc),
    currency: ccyOf(state.cur),
    usdInr: usdInr() || null,
    live: PR[state.cur] || null,
    aiSignal: $('sig').textContent,
    signalDetails: ($('why').innerText || '').slice(0, 700),
    multiTimeframe: MTF.filter(x => x.ok).map(x => `${x.t}: score ${x.s}, RSI ${x.r.toFixed(1)}`).join('; '),
    strategyLab: ($('labOut').innerText || '').slice(0, 1600),
    riskCalculator: (typeof rkState !== 'undefined' && rkState.ok) ? {
      side: rkState.side === 1 ? 'LONG' : 'SHORT', entry: rkState.entry, stopLoss: rkState.sl,
      target: rkState.tp, qty: +rkState.qty.toPrecision(6), riskAmount: rkState.riskAmt, rr: rkState.rr
    } : null,
    journal: s ? {
      totalTrades: s.n, open: s.open, closed: s.counted,
      winRatePct: s.winRate != null ? +s.winRate.toFixed(1) : null,
      netPnl: +s.net.toFixed(2), avgR: s.avgR != null ? +s.avgR.toFixed(2) : null,
      profitFactor: s.pf == null ? null : (Number.isFinite(s.pf) ? +s.pf.toFixed(2) : 'inf')
    } : null,
    paperPortfolio: (typeof ppStats === 'function') ? (() => {
      const p = ppStats();
      return {
        equity: +p.eq.toFixed(2), totalPnl: +p.pnl.toFixed(2), pnlPct: +p.pnlPct.toFixed(2),
        openPositions: p.open, closedTrades: p.closed,
        winRatePct: p.win == null ? null : +p.win.toFixed(1), available: +p.avail.toFixed(2)
      };
    })() : null,
    marketScanner: (typeof scanRows !== 'undefined' && scanRows.length)
      ? scanRows.filter(r => !r.err).slice(0, 6)
        .map(r => `${r.sym}: ${r.v}, RSI ${r.rsi.toFixed(0)}, chg ${r.ch == null ? 'n/a' : r.ch.toFixed(2) + '%'}`)
      : null,
    selectedStrategyPlan: (typeof lastStrategyPlan !== 'undefined') ? lastStrategyPlan : null,
    featureGuide: (typeof guideChatContext === 'function') ? guideChatContext() : null
  };
}

async function sendChat(preset) {
  if (chatBusy) return;
  const input = $('ci');
  const q = (preset != null ? preset : input.value).trim();
  if (!q) return;
  chatBusy = true;
  $('cs').disabled = true;
  input.value = '';
  $('sug').classList.add('hide');
  addMsg(q, 'u');
  hist.push({ role: 'user', content: q });
  if (hist.length > 40) hist.splice(0, hist.length - 40);

  const w = addMsg('\u2026', 'a');
  w.classList.add('typing');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 95000);
  try {
    const r = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: hist.slice(-14), context: buildContext() }),
      signal: ctrl.signal
    });
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('Server ne galat jawab diya (HTTP ' + r.status + ')'); }
    if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
    w.classList.remove('typing');
    w.innerHTML = fmtChat(j.reply);
    hist.push({ role: 'assistant', content: j.reply });
    if (hist.length > 40) hist.splice(0, hist.length - 40);
  } catch (e) {
    w.classList.remove('typing');
    let msg;
    if (e.name === 'AbortError') msg = 'Timeout: AI ne 95 second me jawab nahi diya. Dobara try karein.';
    else if (e instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(e.message || '')) {
      msg = 'Network problem: server tak nahi pahuncha. Check karein phone aur PC same Wi-Fi par hain aur server chal raha hai.';
    } else msg = e.message || 'Kuch galat ho gaya \u2014 dobara try karein.';
    w.innerHTML = '\u26a0 ' + esc(msg);
    hist.pop();
  } finally {
    clearTimeout(timer);
    chatBusy = false;
    $('cs').disabled = false;
    $('cm').scrollTop = 1e9;
    /* Touch devices par reply ke baad keyboard dobara force open na karein */
    if ($('cw').classList.contains('on') && window.matchMedia && window.matchMedia('(pointer:fine)').matches) input.focus();
  }
}

async function loadAIStatus() {
  try {
    const r = await fetch('/api/status', { cache: 'no-store' });
    const s = await r.json();
    const badge = $('aiBadge');
    badge.textContent = s.ready ? 'AI \u00b7 ' + s.provider : 'AI \u00b7 setup';
    badge.className = 'pill ' + (s.ready ? 'ok' : 'warn');
    badge.title = (s.ready ? `${s.provider} \u00b7 ${s.model}` : 'AI abhi set nahi hai') + '\n' + (s.hint || '');
    $('chProv').textContent = s.ready ? `${s.provider} \u00b7 ${s.model}` : 'not configured';
  } catch (e) {
    $('aiBadge').textContent = 'AI \u00b7 offline';
    $('aiBadge').className = 'pill warn';
  }
}

function bindChat() {
  renderSugs();
  $('cb').onclick = () => {
    if ($('cw').classList.contains('on')) closeChat();
    else openChat();
  };
  $('cx').onclick = closeChat;
  $('cs').onclick = () => sendChat();
  $('ci').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); sendChat(); }
  });
  $('sug').addEventListener('click', e => {
    const b = e.target.closest('.sugchip');
    if (b) sendChat(b.textContent);
  });
  $('aiBadge').addEventListener('click', openChat);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => scheduleChatFit());
    window.visualViewport.addEventListener('scroll', () => scheduleChatFit());
  }
  window.addEventListener('resize', () => scheduleChatFit());
  window.addEventListener('orientationchange', () => setTimeout(() => scheduleChatFit(true), 300));
  $('ci').addEventListener('focus', () => setTimeout(() => scheduleChatFit(false), 260));
  fitChatViewport(false);
  document.addEventListener('keydown', e => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    const typing = /INPUT|TEXTAREA|SELECT/.test(tag);
    if (e.key === '/' && !typing) {
      e.preventDefault();
      openChat();
      $('ci').focus();
    } else if (e.key === 'Escape') {
      closeChat();
    }
  });
}

/* ---------- optional voice input (browser Web Speech API) ---------- */
let voiceRec = null, voiceOn = false;
function toggleVoiceRecording() {
  const btn = $('voiceBtn'), status = $('voiceStatus');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    if (status) status.textContent = 'Voice is browser me supported nahi hai';
    toast('Voice ke liye Chrome/Edge use karein (browser speech API nahi mila)', 'warn');
    return;
  }
  if (voiceOn && voiceRec) {
    try { voiceRec.stop(); } catch (e) { /* ignore */ }
    return;
  }
  try {
    const rec = new SR();
    rec.lang = 'hi-IN';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    voiceRec = rec; voiceOn = true;
    if (btn) { btn.textContent = '⏹ Stop'; btn.classList.add('on'); }
    if (status) status.textContent = 'Sun raha hoon…';
    rec.onresult = e => {
      let txt = '';
      for (let i = e.resultIndex; i < e.results.length; i++) txt += e.results[i][0].transcript;
      const inp = $('ci');
      if (inp) inp.value = txt.trim();
      if (status) status.textContent = txt.trim() ? 'Voice text mil gaya — Send dabayein' : 'Sun raha hoon…';
    };
    rec.onerror = e => {
      if (btn) btn.classList.remove('on');
      if (status) status.textContent = 'Voice error: ' + (e.error || 'unknown');
      toast('Voice sun nahi paya: ' + (e.error || 'error'), 'warn');
    };
    rec.onend = () => {
      voiceOn = false; voiceRec = null;
      if (btn) { btn.textContent = '🎤 Voice'; btn.classList.remove('on'); }
      if (status && /Sun raha|Voice text/.test(status.textContent || '')) {
        if (!($('ci') && $('ci').value.trim())) status.textContent = 'Tap to speak';
      }
    };
    rec.start();
  } catch (e) {
    voiceOn = false; voiceRec = null;
    if (btn) { btn.textContent = '🎤 Voice'; btn.classList.remove('on'); }
    if (status) status.textContent = 'Voice start nahi hua';
    toast('Voice start nahi hua: ' + e.message, 'warn');
  }
}
