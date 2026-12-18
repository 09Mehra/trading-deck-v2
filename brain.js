/* ==========================================================================
   Trading Command Deck - AI Brain UI
   Signal memory (track record) + knowledge base (notes / transcripts)
   ========================================================================== */

let brainSigToken = 0;
let brainSummaryCache = null;
let brainBusy = false;

function fmtBrainTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts * 1000);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) + ' ' +
    d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/* ---------- insight shown inside AI signal panel ---------- */
async function brainSignal(payload) {
  const el = $('brainSig');
  if (!el) return;
  const token = ++brainSigToken;
  el.textContent = '🧠 Brain memory check ho raha hai…';
  el.className = 'brainsig';
  el.title = '';
  try {
    const r = await fetch('/api/brain/signal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('Server ne galat jawab diya (HTTP ' + r.status + ')'); }
    if (token !== brainSigToken) return;
    if (!r.ok || j.error || !j.insight || j.insight.error) {
      throw new Error(j.error || (j.insight && j.insight.error) || ('HTTP ' + r.status));
    }
    renderBrainSig(payload, j);
    if (j.stored) setTimeout(() => { if (typeof loadBrain === 'function') loadBrain(); }, 500);
  } catch (e) {
    if (token !== brainSigToken) return;
    el.textContent = '🧠 Brain: ' + (e.message || 'offline');
    el.className = 'brainsig';
  }
}

function renderBrainSig(payload, j) {
  const el = $('brainSig');
  if (!el) return;
  const ins = j.insight || {};
  const ov = ins.overall || {};
  const side = payload.side;
  const parts = [];
  if (side === 'BUY' || side === 'SELL') {
    parts.push(`<b class="${side === 'BUY' ? 'up' : 'dn'}">${side}</b> · ${esc(ins.memory_note || '')}`);
    if (ins.confidence != null) parts.push(`Confidence <b>${ins.confidence}%</b>`);
  } else {
    const dec = (ov.wins || 0) + (ov.losses || 0);
    const wr = ov.win_rate != null ? `${ov.win_rate}% win (${dec} trades)` : 'abhi koi evaluated trade nahi';
    parts.push(`HOLD — koi trade record nahi · Overall: ${wr}`);
  }
  const rules = ins.rules || [];
  if (rules.length) parts.push(`📚 ${rules.length} rule${rules.length > 1 ? 's' : ''} matched`);
  if (ins.knowledge_docs) parts.push(`${ins.knowledge_docs} doc${ins.knowledge_docs > 1 ? 's' : ''} active`);
  el.innerHTML = '🧠 ' + parts.join(' · ');
  el.title = rules.length
    ? rules.map(r => '📚 ' + (r.title || '') + ': ' + (r.snippet || '').slice(0, 240)).join('\n\n')
    : 'Brain memory: signals ka track record aur strategy notes';
  el.className = 'brainsig on' + (side === 'BUY' ? ' buy' : side === 'SELL' ? ' sell' : '');
}

/* ---------- Brain panel ---------- */
function brainCard(label, value, sub, cls) {
  return `<div class="bstat"><div class="bl">${esc(label)}</div>` +
    `<div class="bv ${cls || ''}">${value}</div><div class="bs">${esc(sub || '')}</div></div>`;
}

async function loadBrain(showErr) {
  if (!$('brainPanel')) return;
  try {
    const r = await fetch('/api/brain/summary', { cache: 'no-store' });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
    brainSummaryCache = j;
    renderBrain(j);
  } catch (e) {
    if (showErr) toast('Brain load fail: ' + e.message, 'err');
    if ($('brainStats')) $('brainStats').innerHTML = '<div class="mut">Brain load nahi hua: ' + esc(e.message) + '</div>';
  }
}

function renderBrain(j) {
  const ov = j.overall || {};
  const dec = (ov.wins || 0) + (ov.losses || 0);
  const docs = j.knowledge || [];
  const chunks = docs.reduce((a, d) => a + (d.chunks || 0), 0);
  const wrCls = ov.win_rate == null ? '' : (ov.win_rate >= 55 ? 'up' : ov.win_rate < 45 ? 'dn' : '');
  $('brainStats').innerHTML = [
    brainCard('Signals Tracked', String(ov.total || 0), `${ov.pending || 0} pending · ${ov.evaluated || 0} evaluated`),
    brainCard('Win Rate', ov.win_rate != null ? ov.win_rate + '%' : '—', `${ov.wins || 0}W / ${ov.losses || 0}L · ${dec} decided · ${ov.neutral || 0} neutral`, wrCls),
    brainCard('Avg Return', ov.avg_ret != null ? (ov.avg_ret >= 0 ? '+' : '') + ov.avg_ret + '%' : '—', 'per evaluated signal', ov.avg_ret == null ? '' : (ov.avg_ret >= 0 ? 'up' : 'dn')),
    brainCard('Knowledge Docs', String(docs.length), `${chunks} chunks · ${j.db_kb || 0} KB · ${j.evaluating ? 'evaluating…' : 'ready'}`),
  ].join('');

  const sigs = j.recent_signals || [];
  if (!sigs.length) {
    $('brainSignals').innerHTML = '<p class="mut empty">Abhi koi signal record nahi. Chart kholo — AI signal BUY/SELL de to yahan track hoga aur uska result candles se automatically evaluate hoga.</p>';
  } else {
    $('brainSignals').innerHTML = '<div class="brain-tblw"><table class="tbl"><thead><tr>' +
      '<th>Time</th><th>Symbol</th><th>TF</th><th>Side</th><th class="num">Entry</th><th>Result</th><th class="num">Return</th>' +
      '</tr></thead><tbody>' + sigs.map(s => {
        const oc = s.outcome || 'pending';
        const ocl = oc === 'win' ? 'up' : oc === 'loss' ? 'dn' : oc === 'neutral' ? 'warn' : 'mut';
        const ret = s.ret_pct == null ? '—' : (s.ret_pct >= 0 ? '+' : '') + (+s.ret_pct).toFixed(2) + '%';
        return `<tr><td class="mut">${fmtBrainTime(s.ts)}</td><td>${esc(s.sym)}</td><td class="mut">${esc(s.tf)}</td>` +
          `<td class="${s.side === 'BUY' ? 'up' : 'dn'}"><b>${esc(s.side)}</b></td>` +
          `<td class="num">${fmtPrice(s.price)}</td><td class="${ocl}">${esc(oc)}</td>` +
          `<td class="num ${ocl}">${ret}</td></tr>`;
      }).join('') + '</tbody></table></div>';
  }

  if (!docs.length) {
    $('brainDocs').innerHTML = '<p class="mut empty">Koi strategy note ya transcript nahi. Upar note add karo ya .txt upload karo — AI signal aur AI chat dono ise use karenge.</p>';
  } else {
    $('brainDocs').innerHTML = docs.map(d => {
      const ic = d.source === 'video' ? '🎬' : d.source === 'file' ? '📄' : '📝';
      return `<div class="bdoc ${d.active ? '' : 'off'}" data-doc="${d.id}">` +
        `<div class="bdoc-top"><b>${ic} ${esc(d.title)}</b>` +
        `<span class="mut mini">${(d.chars || 0).toLocaleString()} chars · ${d.chunks || 0} chunks · ${esc(d.source || 'note')}</span>` +
        `<span class="sp"></span>` +
        `<button class="btn ghost sm" data-act="toggle" title="${d.active ? 'AI use band karo' : 'AI use chalu karo'}">${d.active ? '🟢 ON' : '⚪ OFF'}</button>` +
        `<button class="btn ghost sm" data-act="del" title="Delete">🗑</button></div>` +
        (d.tags ? `<div class="mini" style="margin-top:3px">tags: ${esc(d.tags)}</div>` : '') +
        '</div>';
    }).join('');
  }
  $('brainUpdated').textContent = j.ts ? ('Updated ' + new Date(j.ts * 1000).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })) : '';
}

function bindBrain() {
  if (!$('brainPanel')) return;

  $('brainRefresh').onclick = async () => {
    if (brainBusy) return;
    brainBusy = true;
    const btn = $('brainRefresh');
    btn.disabled = true; btn.textContent = '⏳ Evaluate ho raha hai…';
    try {
      const r = await fetch('/api/brain/refresh', { method: 'POST' });
      const j = await r.json();
      if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
      brainSummaryCache = j; renderBrain(j);
      const ev = j.eval || {};
      toast(`Brain evaluate: ${ev.evaluated || 0} signals update hue` + (ev.errors && ev.errors.length ? ` · ${ev.errors.length} fetch fail` : ''), 'ok');
    } catch (e) { toast('Refresh fail: ' + e.message, 'err'); }
    finally { brainBusy = false; btn.disabled = false; btn.textContent = '↻ Refresh / Evaluate'; }
  };

  $('bkAdd').onclick = async () => {
    const title = $('bkTitle').value.trim(), tags = $('bkTags').value.trim(), text = $('bkText').value;
    if (!text.trim()) { toast('Pehle strategy rules / notes likho ya paste karo.', 'warn'); return; }
    $('bkAdd').disabled = true;
    try {
      const r = await fetch('/api/brain/knowledge', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, tags, text })
      });
      const j = await r.json();
      if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
      $('bkTitle').value = ''; $('bkTags').value = ''; $('bkText').value = '';
      toast(`🧠 Brain me save ho gaya (${j.doc.chunks} chunks)`, 'ok');
      loadBrain();
    } catch (e) { toast('Save fail: ' + e.message, 'err'); }
    finally { $('bkAdd').disabled = false; }
  };

  $('bkFile').onchange = () => {
    const f = $('bkFile').files[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { toast('File 2 MB se badi hai — chhota .txt daalein.', 'warn'); $('bkFile').value = ''; return; }
    const fr = new FileReader();
    fr.onload = async () => {
      try {
        const r = await fetch('/api/brain/knowledge', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: f.name.replace(/\.[^.]+$/, ''), tags: 'file', source: 'file', text: String(fr.result || '') })
        });
        const j = await r.json();
        if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
        toast(`📄 ${f.name} Brain me add ho gayi (${j.doc.chunks} chunks)`, 'ok');
        loadBrain();
      } catch (e) { toast('Upload fail: ' + e.message, 'err'); }
      $('bkFile').value = '';
    };
    fr.readAsText(f);
  };

  $('brainDocs').onclick = async e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const row = b.closest('.bdoc');
    const id = row && row.dataset.doc;
    if (!id) return;
    const act = b.dataset.act;
    try {
      if (act === 'del') {
        if (!confirm('Is knowledge doc ko delete karna hai?')) return;
        const r = await fetch('/api/brain/knowledge/' + id, { method: 'DELETE' });
        const j = await r.json();
        if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
        toast('Doc delete ho gaya', 'ok');
      } else {
        const r = await fetch('/api/brain/knowledge/' + id + '/toggle', { method: 'POST' });
        const j = await r.json();
        if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
      }
      loadBrain();
    } catch (err) { toast('Fail: ' + err.message, 'err'); }
  };
}
