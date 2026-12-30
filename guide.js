/* ==========================================================================
   Trading Command Deck - Feature Assistant (guide)
   Har feature ka kaam (kya karta hai) + abhi live kya kar raha hai (status).
   Status seedha dashboard ke live state se aata hai, isliye hamesha current
   rehta hai. AI chat bhi yahi snapshot context me use karta hai.
   ========================================================================== */

const GM_CATS = [
  ['all', 'Sab'],
  ['chart', 'Chart & Signals'],
  ['strat', 'Strategies'],
  ['market', 'Market Data'],
  ['trade', 'Trading & Risk'],
  ['pb', 'Playbook'],
  ['ai', 'AI & Tools']
];

let gmCat = 'all', gmQuery = '', gmOpen = false, gmTimer = null;
const gmSrv = { status: null, transcribe: null };

/* ---------- chhote helpers ---------- */
function gmTxt(id, max) {
  const el = $(id);
  if (!el) return '';
  const t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const m = max || 120;
  if (t.length <= m) return t;
  const cut = t.slice(0, m);
  const sp = cut.lastIndexOf(' ');
  return (sp > m * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:\u00b7\/-]+$/, '') + '\u2026';
}
function gmCatLabel(c) {
  const x = GM_CATS.find(k => k[0] === c);
  return x ? x[1] : c;
}
function gmClock() {
  return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}
function gmStudyLabels() {
  const defs = (typeof STUDY_DEFS !== 'undefined') ? STUDY_DEFS : [];
  return (typeof studies !== 'undefined' ? studies : []).map(id => {
    const d = defs.find(s => s[0] === id);
    return d ? d[1] : id;
  });
}
function gmPct(n, d) {
  return Number.isFinite(n) ? (n >= 0 ? '+' : '') + n.toFixed(d == null ? 2 : d) : '\u2014';
}

/* ==========================================================================
   Feature catalogue: what + how + live status
   ========================================================================== */
const GUIDE_FEATURES = [
  {
    id: 'watchlist', cat: 'market', icon: '\ud83d\udccb', title: 'Watchlist + Ticker',
    what: 'Left panel me Crypto, India aur Forex/Gold ke live prices, % change aur 1h ka sparkline. Upar ka ticker poore market ka snapshot scroll karta hai. Prices har 3 second par update hote hain (Crypto Delta Exchange se, Forex/Gold aur India Yahoo Finance se).',
    how: 'Crypto / India / Forex tab chuno aur kisi bhi row par click karo \u2014 chart, AI signal, MTF, scanner aur trade tools sab usi symbol par switch ho jayenge. Ticker par mouse le jao to scroll ruk jata hai.',
    target: '.watch', block: 'start',
    st() {
      const tab = state.tab, sym = state.cur;
      const live = Object.keys(PR || {}).length;
      const off = $('livePill') && $('livePill').classList.contains('off');
      const d = PR[sym];
      const px = d && d.p > 0 ? fmtCurPrice(sym, d.p) : 'price abhi nahi';
      return {
        tone: off ? 'dn' : 'ok',
        text: `${off ? 'OFFLINE \u2014 server se prices nahi aa rahe' : 'LIVE'} \u00b7 ${live} live prices aa rahe hain \u00b7 selected: ${sym} (${px}) \u00b7 active tab: ${tab}`
      };
    }
  },
  {
    id: 'chart', cat: 'chart', icon: '\ud83d\udcc8', title: 'Chart Panel',
    what: 'GoCharting SDK chart (Crypto, Forex/Gold aur India sab ke liye) \u2014 6 timeframes (5m, 15m, 30m, 1h, 4h, 1d), candles, volume aur SDK toolbar se indicators/drawings/chart types. Data dashboard ke apne candles se aata hai. Agar GoCharting SDK load na ho (internet/CDN block) to built-in canvas chart fallback dikhta hai. Globe ya watchlist se symbol badalne par chart turant switch ho jata hai. \u201cGoCharting \u2197\u201d web terminal naye tab me kholta hai.',
    how: 'AI signal panel ke timeframe dropdown se TF badlo; watchlist/globe se symbol chuno. Indicators/drawings GoCharting chart ke toolbar se lagao. Strategy Lab me kisi row par click karne par isi chart par trade plan overlay khulta hai.',
    target: '#chartPanel', block: 'start',
    st() {
      const fb = typeof MGC !== 'undefined' && MGC.fallback;
      const label = gmTxt('chartLbl', 90) || (chartSym + ' \u00b7 ' + state.tf);
      const n = state.candles ? state.candles.length + ' candles loaded' : 'candles load ho rahi hain';
      return {
        tone: 'cy',
        text: `${label} \u00b7 source: ${srcLabel(state.curSrc)} \u00b7 ${fb ? 'built-in fallback' : 'GoCharting SDK'} \u00b7 ${n}`
      };
    }
  },
  {
    id: 'studies', cat: 'chart', icon: '\ud83e\uddea', title: 'Chart Studies (Indicators)',
    what: 'Built-in fallback chart ke indicator chips \u2014 EMA 20/50, EMA 60/260 aur Volume. GoCharting SDK chart me indicators, drawings aur chart types SDK ke toolbar se lagte hain, isliye ye chips sirf fallback (built-in canvas) chart par dikhte hain. Jo chip ON hai wo fallback chart par draw hota hai.',
    how: 'Chip par click = ON/OFF (fallback chart par). Kam se kam ek study ON rehti hai; aapki choice browser me save hoti hai.',
    target: '#chartPanel', block: 'start',
    st() {
      const on = gmStudyLabels();
      const fb = typeof MGC !== 'undefined' && MGC.fallback;
      if (!fb) {
        return { tone: 'cy', text: `GoCharting SDK chart active \u2014 indicators/drawings SDK toolbar se lagao. Fallback studies saved: ${on.length ? on.join(', ') : 'koi nahi'}` };
      }
      return { tone: on.length ? 'ok' : 'mut', text: `ON fallback studies: ${on.length ? on.join(', ') : 'koi nahi'} \u00b7 chart: ${chartSym} \u00b7 ${state.tf}` };
    }
  },
  {
    id: 'quick-ticket', cat: 'trade', icon: '\ud83c\udfab', title: 'Quick LONG / SHORT Ticket',
    what: 'Chart toolbar ke \u25b2 Long / \u25bc Short buttons seedha paper trade ticket kholte hain \u2014 live entry, ATR ya selected strategy plan se SL/TP, 1% risk ke hisaab se qty aur R:R preview. Confirm karne par virtual position khulti hai; koi real order nahi jata.',
    how: 'Chart ke \u25b2 Long ya \u25bc Short dabao \u2192 Qty / SL / TP check karo \u2192 \u201cOpen LONG/SHORT\u201d dabao. \u201c\u21bb Levels\u201d ATR (ya strategy plan) se SL/TP dobara bharta hai, \u201cMax\u201d balance se quantity nikalta hai.',
    target: '#chartPanel', block: 'start',
    st() {
      const p = $('qp');
      if (!p || p.hidden) {
        return { tone: 'mut', text: `Band hai \u2014 abhi koi ticket khula nahi. Chart toolbar se \u25b2 Long ya \u25bc Short dabane par ${state.cur} ka ticket khulega.` };
      }
      const side = (typeof qpSide !== 'undefined') ? qpSide : 'LONG';
      const plan = (typeof qpPlan !== 'undefined' && qpPlan && qpPlan.name) ? ' \u00b7 plan: ' + qpPlan.name : ' \u00b7 levels: ATR';
      return { tone: 'cy', text: `Khula hai: ${side} ticket \u00b7 ${state.cur} \u00b7 ${state.tf}${plan} \u00b7 Qty ${$('qpQty').value || '\u2014'} \u00b7 SL ${$('qpSl').value || '\u2014'} \u00b7 TP ${$('qpTp').value || '\u2014'}` };
    }
  },
  {
    id: 'ai-signal', cat: 'chart', icon: '\ud83c\udfaf', title: 'AI Signal + Score Meter',
    what: 'EMA 20/50 trend + MACD + RSI ka composite score (\u2265 +2 BUY, \u2264 \u22122 SELL, beech me HOLD). RSI extreme (overbought/oversold) ya trend weak ho to signal HOLD ho jata hai. Meter score ki position dikhata hai aur neeche price, EMA, MACD, RSI, ATR ka reason aata hai.',
    how: 'Right panel me symbol/timeframe chuno; signal har 45 second par dobara banta hai. \ud83e\udde0 Brain line batati hai ki isi setup ka past win rate kya raha; \ud83d\udce4 Telegram se signal bhej sakte ho.',
    target: '.side', block: 'start',
    st() {
      const sig = gmTxt('sig', 40) || '\u2014';
      const why = (($('why') && $('why').innerText) || '').replace(/\s+/g, ' ').trim();
      const m = why.match(/Score\s*([+-]?\d+)/);
      const upd = gmTxt('sigTime', 30);
      const brain = gmTxt('brainSig', 120);
      const tone = /^BUY/.test(sig) ? 'ok' : /^SELL/.test(sig) ? 'dn' : /HOLD/.test(sig) ? 'warn' : 'mut';
      return {
        tone,
        text: `${state.cur} \u00b7 ${state.tf}: ${sig}${m ? ' (score ' + m[1] + ')' : ''}${upd ? ' \u00b7 ' + upd : ''}${brain ? ' \u00b7 ' + brain : ''}`
      };
    }
  },
  {
    id: 'brain', cat: 'ai', icon: '\ud83e\udde0', title: 'AI Brain (Memory + Knowledge Base)',
    what: 'Local SQLite memory (brain.db): har BUY/SELL signal record hota hai aur uska result candles se automatically evaluate hota hai (win / loss / neutral + return). Isse win rate banti hai. Knowledge Base me aapke strategy notes, uploaded .txt/.md files aur Video \u2192 Text ke transcripts rehte hain, jinhe AI signal aur AI chat use karte hain.',
    how: '\u201c\u21bb Refresh / Evaluate\u201d pending signals ko abhi evaluate karta hai. Note add karo, file upload karo, ya har doc ko ON/OFF/delete karo. Ye memory AI signal aur AI chat dono me automatically judti hai.',
    target: '#brainPanel', block: 'start',
    st() {
      if (typeof brainBusy !== 'undefined' && brainBusy) return { tone: 'busy', text: 'Brain summary load / evaluate ho rahi hai\u2026' };
      const c = brainSummaryCache;
      if (!c) return { tone: 'mut', text: 'Brain summary abhi load nahi hui \u2014 panel khulte hi aa jati hai.' };
      const ov = c.overall || {};
      const docs = c.knowledge || [];
      const on = docs.filter(d => d.active).length;
      return {
        tone: (ov.total || 0) > 0 ? 'ok' : 'mut',
        text: `${ov.total || 0} signals tracked (${ov.evaluated || 0} evaluated, ${ov.pending || 0} pending) \u00b7 win rate ${ov.win_rate != null ? ov.win_rate + '%' : '\u2014'}${ov.avg_ret != null ? ' \u00b7 avg return ' + gmPct(ov.avg_ret) + '%' : ''} \u00b7 knowledge docs: ${docs.length} (${on} active) \u00b7 DB: brain.db (local)`
      };
    }
  },
  {
    id: 'mtf', cat: 'chart', icon: '\ud83d\udd2d', title: 'Multi-Timeframe Confluence',
    what: '15m, 1h, 4h aur 1d par alag-alag score aur RSI nikalta hai. Neeche ka summary batata hai ki timeframes ek hi direction me align hain (strong bullish/bearish) ya mixed hain.',
    how: 'Kisi bhi timeframe cell par click karo \u2014 chart aur AI signal usi timeframe par switch ho jayenge. Cells par hover karke exact score/RSI dekh sakte ho.',
    target: '#mtf', block: 'center',
    st() {
      const arr = (typeof MTF !== 'undefined') ? MTF : [];
      const ok = arr.filter(x => x.ok);
      if (!ok.length) return { tone: 'mut', text: `${state.cur} ke liye timeframes load ho rahe hain\u2026 15m/1h/4h/1d ke scores aate hi yahan dikhenge.` };
      const parts = arr.map(m => `${m.t}: ${m.ok ? (m.s >= 2 ? 'BUY' : m.s <= -2 ? 'SELL' : 'HOLD') + ' (' + (m.s >= 0 ? '+' : '') + m.s + ')' : 'n/a'}`).join(' \u00b7 ');
      const sum = gmTxt('mtfSum', 110) || '\u2014';
      const tone = /strong bullish/.test(sum) ? 'ok' : /strong bearish/.test(sum) ? 'dn' : 'warn';
      return { tone, text: `${sum} \u2014 ${parts}` };
    }
  },
  {
    id: 'quick-backtest', cat: 'strat', icon: '\u26a1', title: 'Quick Backtest',
    what: 'Chuni hui strategy ko current symbol/timeframe ke last ~1000 candles (5m par 300, 15m par 500, 4h par 1500, 1d par 3000) par test karta hai \u2014 trades, win %, max drawdown aur return vs buy & hold (0.1% fee per side, long + short).',
    how: 'Dropdown se strategy chuno aur \u201cChuni hui strategy test karo\u201d dabao. Result me \u201clast N candles\u201d aur data source bhi dikhta hai.',
    target: '#strat', block: 'center',
    st() {
      const sel = $('strat') ? $('strat').value : '\u2014';
      if ($('bt') && $('bt').disabled) return { tone: 'busy', text: `Backtest chal raha hai: \u201c${sel}\u201d on ${state.cur} \u00b7 ${state.tf}\u2026` };
      const out = gmTxt('btOut', 190);
      return out
        ? { tone: 'ok', text: `Last run: ${out}` }
        : { tone: 'mut', text: `Selected strategy: ${sel} \u00b7 abhi test nahi chalaya. Button dabane par ${state.cur} (${state.tf}) par backtest chalega.` };
    }
  },
  {
    id: 'lab', cat: 'strat', icon: '\ud83e\uddea', title: 'Strategy Lab (52 + AI Composite)',
    what: '36 classic strategies + Strategy 37 NRC Breakout + Strategy 38 WRC Failure + Strategy 39\u201340 R-Delta Buy/Sell (approx) + Strategy 41\u201342 Mean Reversal Buy/Sell (approx, sirf 30m India) + Strategy 43\u201344 Ignition Buy/Sell IGB/IGS (approx) + Strategy 45\u201346 OF Momentum Buy/Sell (approx) + Strategy 47\u201348 High Wave Candle Buy/Sell (approx) + Strategy 49\u201350 Consumption Breakout/Breakdown (approx) + Strategy 51\u201352 Wide Pullback Buy/Sell (approx) + AI Composite \u2014 sab par live vote, backtest (return, win%, trades, max DD) aur ATR-based trade plan. Trade idea me BUY/SELL/NO TRADE, agreement % aur risk calculator link milta hai. Order Flow wali saari strategies ke liye header ka \ud83c\udf0a Order Flow tab alag chart ke saath hai.',
    how: '\u201c\ud83d\udd0d Live chart analyze karo\u201d dabao. Kisi bhi row par click karo \u2192 chart par us strategy ka trade plan (Entry, SL, T1/T2, logic aur past setups ka record) khulta hai.',
    target: '#lab', block: 'center',
    st() {
      if ($('lab') && $('lab').disabled) return { tone: 'busy', text: `Analyze chal raha hai \u2014 ${state.cur} \u00b7 ${state.tf} par ${SN.length} strategies compute ho rahi hain\u2026` };
      if (labRows.length && labCtx) {
        const buy = labRows.filter(r => r.now > 0).length, sell = labRows.filter(r => r.now < 0).length;
        const top = labRows[0];
        return {
          tone: 'ok',
          text: `Last run: ${labRows.length} strategies on ${labCtx.sym} \u00b7 ${labCtx.tf} (${labCtx.candles} candles) \u00b7 ${buy} BUY / ${sell} SELL / ${labRows.length - buy - sell} neutral \u00b7 top backtest: ${top.name} (${gmPct(top.ret, 1)}%)`
        };
      }
      return { tone: 'mut', text: 'Live analyze abhi nahi chala \u2014 \u201c\ud83d\udd0d Live chart analyze karo\u201d dabao (ya is card se \ud83d\udccd Kholo).' };
    }
  },
  {
    id: 'tradeplan', cat: 'strat', icon: '\ud83d\uddfa\ufe0f', title: 'Chart Trade Plan Overlay',
    what: 'Strategy row par click karne par chart ke upar us strategy ka pura trade plan draw hota hai \u2014 Entry, Stop-loss, Target 1/2 zones, LONG/SHORT badge, logic card (\u201cye target kyun?\u201d) aur historical stats (kitne baar setup bana, kitne baar target/SL hit hua).',
    how: 'Strategy Lab analyze karo \u2192 kisi strategy row par click karo. Overlay ke \u25b2 LONG paper / \u25bc SHORT paper buttons chart ka quick ticket usi plan se bhar dete hain. \u2715 ya Esc se band.',
    target: '#chartPanel', block: 'start',
    st() {
      const tp = (typeof tpState !== 'undefined') ? tpState : null;
      if (!tp) return { tone: 'mut', text: 'Abhi band hai \u2014 Strategy Lab me live analyze karke kisi strategy row par click karo, phir chart par plan khulega.' };
      const c = tp.ctx || {};
      return {
        tone: 'cy',
        text: `Khula hai: ${tp.name || 'strategy'} \u00b7 ${c.sym || state.cur} \u00b7 ${c.tf || state.tf}${tp.side ? ' \u00b7 side: ' + tp.side : tp.neutral ? ' \u00b7 neutral/WAIT' : ''} \u2014 chart par zones aur logic card dikh rahe hain.`
      };
    }
  },
  {
    id: 'nrcwrc', cat: 'strat', icon: '\ud83d\udd37', title: 'Strategy 37 NRC + 38 WRC',
    what: 'NRC (narrow range consolidation) breakout: mother candle ke andar 3\u20136 candles simatne ke baad high/low breakout + volume surge par entry, 1.5\u00d7ATR trail. WRC (wide range consolidation) failure: 20-candle wide range ke failed breakout ko fade karta hai (stop 0.4\u00d7ATR, target range mid, max 18 candles) \u2014 kyunki 85\u201386% wide breakouts fail hote hain.',
    how: 'Strategy Lab me rows 37 aur 38 ka live vote dekho; row par click karke chart par NRC/WRC ka trade plan aur history kholo. Quick Backtest me inhe alag-alag test bhi kar sakte ho.',
    target: '#lab', block: 'center',
    st() {
      const rows = labRows.filter(r => /NRC|WRC/.test(r.name));
      if (!rows.length) return { tone: 'mut', text: 'Live analyze chalne par Strategy 37 (NRC Breakout) aur 38 (WRC Failure) ka abhi ka vote, win% aur return yahan dikhega.' };
      return {
        tone: 'cy',
        text: rows.map(r => `${r.name}: ${r.now > 0 ? 'BUY' : r.now < 0 ? 'SELL' : 'neutral'} \u00b7 win ${r.win.toFixed(0)}% \u00b7 ${r.n} trades \u00b7 return ${gmPct(r.ret, 1)}%`).join('  |  ')
      };
    }
  },
  {
    id: 'rdelta', cat: 'strat', icon: '\ud83d\udd00', title: 'Strategy 39\u201352 Order Flow approx (RDB/RDS, MR, IGB/IGS, Momentum, High Wave, Consumption, Wide Pullback)',
    what: 'R-Delta Buy (RDB) aur R-Delta Sell (RDS): support/resistance se reversal ke baad absorption candle ka high/low breakout \u2014 entry setup candle ke high/low ke paar (+0.08\u00d7ATR buffer), SL opposite extreme (+buffer), default target 1:1. Mean Reversal Buy (MR Buy) aur Mean Reversal Sell (MR Sell): sirf 30m India (NSE/BSE) symbols par \u2014 open previous day value area ke andar ho (balance day) to previous day low/high par ignition (IGB/IGS) candle ke baad entry, target = day open, intraday only. Ignition Buy/Sell (IGB/IGS): support/resistance par absorption candle (wick proxy), fresh swing low/high, high/low pehle break ho to entry, SL setup extreme + buffer, target 1:1. OF Momentum Buy/Sell: strong momentum candle (top/bottom close, body \u226550%, chhoti opposing wick, volume/range surge) support/resistance ke paas, entry break + buffer, SL candle extreme, target 2R. High Wave Buy/Sell (HWB/HWS): chhoti body + dono taraf lambi lagbhag barabar wicks wali wide candle, valid sirf jab price pehle against move kar chuka ho (HWB = pehle fall + close EMA20 ke neeche, HWS = pehle rise + close EMA20 ke upar) \u2014 entry candle high/low break + 0.06\u00d7ATR buffer, SL doosra extreme + buffer, target 1R. Consumption Breakout/Breakdown (CBB/CBS): level ke paas 5 candles ka consolidation (NRC/chhota pullback = opposing orders consume) ke baad momentum candle ka breakout \u2014 entry candle close, SL consolidation + breakout extreme \u00b1 0.08\u00d7ATR, target 2R. Wide Pullback Buy/Sell (WPB/WPS): wide momentum breakout candle ke baad chase nahi \u2014 pehle high/low break (activation), phir 75% pullback par limit entry (candle extreme se 25% range andar), SL candle extreme \u00b1 0.08\u00d7ATR, target 1R. \u26a0 APPROX: real order-flow delta, footprint aur market-profile feed dashboard me nahi hai \u2014 delta absorption wick proxy se, value area 30m candles ke TPO bins se, momentum price+volume/range proxy se, aur 11th-video wali High Wave/Consumption/Wide Pullback sirf candle-shape + level + ATR proxy se approx hain.',
    how: 'Strategy Lab me rows 39\u201352 ka live vote/backtest dekho (MR rows doosre TF/symbol par neutral rehti hain \u2014 MR ke liye India symbol + 30m chuno). Row par click karke chart par trade plan aur history kholo; Order Flow wala sab kuch alag chart + markers ke saath header ke \ud83c\udf0a Order Flow tab me hai. Quick Backtest me alag-alag test karo.',
    target: '#lab', block: 'center',
    st() {
      const rows = labRows.filter(r => /RDB|RDS|MR Buy|MR Sell|Ignition|OF Momentum|High Wave|Consumption|Wide Pullback/.test(r.name));
      if (!rows.length) return { tone: 'mut', text: 'Live analyze chalne par rows 39\u201352 (RDB, RDS, IGB, IGS, MR Buy, MR Sell, OF Momentum, High Wave, Consumption, Wide Pullback) ka vote, win% aur return yahan dikhega.' };
      const mrOk = labCtx && labCtx.tf === '30m' && labCtx.src === 'in';
      const tail = mrOk ? '' : `  \u2014 MR Buy/Sell neutral: ye sirf 30m India (NSE/BSE) symbol par chalti hain (abhi ${labCtx ? labCtx.sym + ' \u00b7 ' + labCtx.tf : 'n/a'})`;
      return {
        tone: 'cy',
        text: rows.map(r => `${r.name.replace(/ \u00b7 approx/, '')}: ${r.now > 0 ? 'BUY' : r.now < 0 ? 'SELL' : 'neutral'} \u00b7 win ${r.win.toFixed(0)}% \u00b7 ${r.n} trades \u00b7 return ${gmPct(r.ret, 1)}%`).join('  |  ') + tail
      };
    }
  },
  {
    id: 'orderflow', cat: 'strat', icon: '\ud83c\udf0a', title: 'Order Flow Tab (alag view + chart)',
    what: 'Header ke \ud83c\udf0a Order Flow tab me alag view khulta hai \u2014 apna Order Flow chart aur sirf order-flow strategies (RDB, RDS, IGB, IGS, MR Buy/Sell, OF Momentum Buy/Sell, High Wave Buy/Sell, Consumption Breakout/Breakdown, Wide Pullback Buy/Sell, WRC Failure) ka live vote + backtest table. Chart ke 3 mode hain: Simple (default) me candles + levels (Value Area/POC/PDH-PDL ya 20-bar S/R) + selected strategy ke BUY/SELL/exit markers + niche delta proxy histogram; Full me isi ke saath EMA20/50, CVD proxy, volume aur absorption markers bhi; GoCharting me wahi candles professional GoCharting SDK chart me (indicators, drawing tools, chart types SDK toolbar se \u2014 demo SDK key + internet chahiye, production ke liye license). Order Flow Read card OF bias, delta proxy, CVD proxy, last candle tag aur balance/imbalance day batata hai. \u26a0 APPROX: real per-candle delta/footprint/market-profile feed nahi hai \u2014 sab candle-based proxy hai (delta proxy = CLV \u00d7 volume, CVD proxy = cumulative delta, absorption = wick proxy, Value Area = 30m TPO bins).',
    how: 'Header me \ud83c\udf0a Order Flow dabao. Symbol/timeframe chuno (MR aur Value Area ke liye India symbol + 30m). \ud83d\udd04 Analyze dabao; strategy row par click karke chart par uske markers + logic dekho. Chart me Simple/Full/GoCharting switch karo; Full mode me overlay chips (EMA, Levels, \u0394 proxy, CVD, Signals, Absorption) aur window 80/140/220 se customize karo. GoCharting mode pehli baar internet se SDK load karta hai (demo key); load/init fail ho to Simple ya Full use karo, error ke baad GoCharting / \ud83d\udd04 Analyze dobara dabane par retry hota hai. \ud83c\udfe0 Dashboard tab se wapas main deck par jao.',
    target: '#ofView', block: 'start',
    go() { if (typeof showView === 'function') showView('orderflow'); },
    st() {
      if (typeof OF === 'undefined') return { tone: 'mut', text: 'Order Flow module load nahi hua.' };
      const head = OF.view ? 'Order Flow tab KHULA hai' : 'Order Flow tab band hai (Dashboard active)';
      if (OF.busy) return { tone: 'busy', text: `${head} \u00b7 ${state.cur} \u00b7 ${state.tf} ke liye candles + order flow strategies compute ho rahi hain\u2026` };
      if (!OF.rows || !OF.rows.length) return { tone: 'mut', text: `${head} \u00b7 abhi koi OF analysis nahi \u2014 tab kholo ya \ud83d\udd04 Analyze dabao.` };
      const buy = OF.rows.filter(r => r.now > 0).length, sell = OF.rows.filter(r => r.now < 0).length;
      const bias = OF.bias ? OF.bias.label : '\u2014';
      const lv = OF.levels && OF.levels.kind === 'va' ? 'Value Area (TPO approx)' : '20-bar S/R levels';
      return { tone: OF.rows.some(r => r.now !== 0) ? 'cy' : 'mut', text: `${head} \u00b7 last run: ${OF.rows.length} strategies on ${OF.sym} \u00b7 ${OF.tf} (${OF.k ? OF.k.length : 0} candles) \u00b7 ${buy} BUY / ${sell} SELL \u00b7 bias: ${bias} \u00b7 levels: ${lv}${OF.sel ? ' \u00b7 selected: ' + OF.sel.replace(/ \u00b7 approx/, '') : ''}` };
    }
  },
  {
    id: 'scanner', cat: 'market', icon: '\ud83d\udd0e', title: 'Market Scanner',
    what: 'Ek click me poore watchlist par RSI, EMA trend, 20-bar breakout/breakdown, volume spike aur AI score check karta hai. Result table me har symbol ka price, % change, RSI, signal (BUY/SELL/neutral) aur tags aate hain.',
    how: 'Timeframe (15m/1h/4h/1d) chuno aur \u201cScan karo\u201d dabao; page khulne par pehla auto-scan ~4.5 sec me chalta hai. Kisi row par click karo \u2192 chart us symbol par khul jayega.',
    target: '#scanPanel', block: 'start',
    st() {
      if (typeof scanBusy !== 'undefined' && scanBusy) return { tone: 'busy', text: `Scan chal raha hai (${$('scanTf') ? $('scanTf').value : ''}) \u2014 poore watchlist par indicators compute ho rahe hain\u2026` };
      const rows = (typeof scanRows !== 'undefined') ? scanRows : [];
      const ok = rows.filter(r => !r.err);
      if (!ok.length) return { tone: 'mut', text: 'Abhi koi scan result nahi \u2014 pehla auto-scan khulne ke ~4.5 sec baad chalta hai, ya \u201cScan karo\u201d dabao.' };
      const buys = ok.filter(r => r.v === 'BUY').length, sells = ok.filter(r => r.v === 'SELL').length;
      const bad = rows.length - ok.length;
      return {
        tone: sells && buys ? 'cy' : buys ? 'ok' : sells ? 'dn' : 'mut',
        text: `Last scan (${scanTfUsed}): ${ok.length} symbols scanned \u00b7 ${buys} BUY \u00b7 ${sells} SELL \u00b7 ${ok.length - buys - sells} neutral${bad ? ' \u00b7 ' + bad + ' n/a' : ''}`
      };
    }
  },
  {
    id: 'portfolio', cat: 'trade', icon: '\ud83d\udcbc', title: 'Paper Portfolio',
    what: '$10,000 virtual balance par live price se long/short positions. SL/TP hit hote hi position auto-close, 0.05% fee per side + 0.1% slippage, live P&L, equity curve aur win rate. India symbols INR me quote hote hain aur live USD/INR rate se USD me convert hote hain. Data browser ke localStorage me rehta hai.',
    how: 'Symbol, Qty, SL, TP bharo aur \u25b2 Buy / \u25bc Sell dabao; ya chart ke Quick ticket se position open karo. Positions yahin se close kar sakte ho. \u201cReset\u201d sab positions band karke balance $10,000 kar deta hai.',
    target: '#paperPanel', block: 'start',
    st() {
      if (typeof ppStats !== 'function') return { tone: 'mut', text: 'Portfolio load nahi hua.' };
      const s = ppStats();
      return {
        tone: s.pnl >= 0 ? 'ok' : 'dn',
        text: `Equity $${fmtMoney(s.eq)} (${s.pnl >= 0 ? '+' : '\u2212'}$${fmtMoney(Math.abs(s.pnl))} \u00b7 ${gmPct(s.pnlPct)}%) \u00b7 open positions: ${s.open} \u00b7 closed trades: ${s.closed}${s.win != null ? ' \u00b7 win rate ' + s.win.toFixed(0) + '%' : ''} \u00b7 available $${fmtMoney(s.avail)}`
      };
    }
  },
  {
    id: 'risk', cat: 'trade', icon: '\ud83d\udee1\ufe0f', title: 'Risk & Position Size',
    what: 'Capital (USD), risk %, direction, entry, stop-loss aur optional target se position size, risk amount, notional, leverage aur R:R nikalta hai. India symbols par entry/SL INR me hote hain aur size/risk live USD/INR se USD me convert hote hain.',
    how: '\u201cLive price bharo\u201d ya \u201cAuto SL/TP (ATR)\u201d dabao, phir capital/risk % set karo. Result se ek click me journal ya paper portfolio me bhej sakte ho.',
    target: '#riskPanel', block: 'start',
    st() {
      const r = (typeof rkState !== 'undefined') ? rkState : null;
      if (!r || !r.ok) {
        return { tone: 'mut', text: 'Abhi koi calculation nahi \u2014 capital, risk % aur entry/SL bharo (ya \u201cLive price bharo\u201d / \u201cAuto SL/TP (ATR)\u201d dabao).' };
      }
      return {
        tone: 'cy',
        text: `${r.side === 1 ? 'LONG' : 'SHORT'} \u00b7 Entry ${fmtPrice(r.entry)} \u00b7 SL ${fmtPrice(r.sl)}${r.tp > 0 ? ' \u00b7 TP ' + fmtPrice(r.tp) : ''} \u00b7 Qty ${fmtQty(r.qty)} \u00b7 Risk $${fmtMoney(r.riskAmt)}${r.rr != null && Number.isFinite(r.rr) ? ' \u00b7 R:R 1:' + r.rr.toFixed(2) : ''}`
      };
    }
  },
  {
    id: 'journal', cat: 'trade', icon: '\ud83d\udcd2', title: 'Trade Journal',
    what: 'Apni real/paper trades ka record \u2014 open aur closed trades, P&L, win rate, avg R aur profit factor. Trade add karte waqt symbol, side, entry, qty, SL, target aur note daal sakte ho; closed trade par exit price daal kar result nikalta hai. Data browser me save hota hai aur CSV export ho jata hai.',
    how: 'Form bharo aur \u201c\uff0b Trade add karo\u201d dabao. Risk calculator se \u201c\ud83d\udcd2 Journal me bhejo\u201d se trade seedha yahan aa jata hai. \u201c\u2b07 CSV\u201d se poora journal download karo.',
    target: '#journalPanel', block: 'start',
    st() {
      const s = (typeof jnData === 'function') ? jnData() : null;
      if (!s) return { tone: 'mut', text: 'Journal load nahi hua.' };
      const pf = s.pf == null ? '\u2014' : (Number.isFinite(s.pf) ? s.pf.toFixed(2) : '\u221e');
      return {
        tone: s.counted ? (s.net >= 0 ? 'ok' : 'dn') : 'mut',
        text: `${s.n} trades (${s.open} open \u00b7 ${s.counted} closed) \u00b7 net P&L ${s.counted ? signedMoney(s.net) : '\u2014'} \u00b7 win rate ${s.winRate != null ? s.winRate.toFixed(0) + '%' : '\u2014'} \u00b7 avg R ${s.avgR != null ? (s.avgR >= 0 ? '+' : '') + s.avgR.toFixed(2) + 'R' : '\u2014'} \u00b7 profit factor ${pf}`
      };
    }
  },
  {
    id: 'alerts', cat: 'market', icon: '\ud83d\udd14', title: 'Price Alerts + Telegram',
    what: 'Symbol ke liye \u201cupar cross\u201d ya \u201cneeche cross\u201d price alert set karta hai. Trigger hote hi toast + beep + browser notification milta hai; optional Telegram message bhi jata hai.',
    how: 'Symbol, condition (\u25b2 upar / \u25bc neeche), price bharo aur \u201cSet\u201d dabao. Telegram ke liye checkbox ON karo (pehle config.json me bot token/chat id hona chahiye). Hit alerts clear kar sakte ho.',
    target: '#alSym', block: 'center',
    st() {
      const list = (typeof alerts !== 'undefined' && Array.isArray(alerts)) ? alerts : [];
      const active = list.filter(a => !a.triggered).length;
      const hit = list.length - active;
      const tg = (typeof tgReady !== 'undefined') ? tgReady : false;
      const tgEnabled = (typeof tgOn !== 'undefined') ? tgOn : false;
      const tgTxt = tg ? (tgEnabled ? 'ON \u2014 Telegram par bhi jayenge' : 'ready hai, par is panel me OFF') : 'setup nahi (optional)';
      return {
        tone: list.length ? 'cy' : 'mut',
        text: `${list.length} alert set (${active} active${hit ? ', ' + hit + ' hit' : ''}) \u00b7 Telegram: ${tgTxt}`
      };
    }
  },
  {
    id: 'funding', cat: 'market', icon: '\ud83d\udcb0', title: 'Funding & Open Interest',
    what: 'Delta Exchange ke crypto perpetual futures ka mark price, funding rate (per 8h + annualised), open interest aur 24h range. Har 15 second refresh hota hai. Sirf crypto perpetuals par available hai.',
    how: 'Crypto symbol (BTCUSD, ETHUSD...) chuno \u2014 data apne aap aa jata hai. Forex/Gold/India symbol par ye panel batata hai ki data available nahi hai.',
    target: '#fund', block: 'center',
    st() {
      if (state.curSrc !== 'delta') return { tone: 'mut', text: `${state.cur} (${srcLabel(state.curSrc)}) par funding/OI available nahi \u2014 ye sirf crypto perpetuals (Delta Exchange) ke liye hai.` };
      const d = (typeof FUND !== 'undefined') ? FUND[state.cur] : null;
      if (!d) return { tone: 'mut', text: `${state.cur}: funding/OI data load ho raha hai (har 15 sec refresh).` };
      return {
        tone: 'ok',
        text: `${state.cur}: mark ${fmtPrice(d.mark)} \u00b7 funding ${d.funding >= 0 ? '+' : ''}${d.funding.toFixed(4)}% (8h) \u00b7 OI ${fmtUsd(d.oi)} \u00b7 24h range ${fmtPrice(d.low)}\u2013${fmtPrice(d.high)}`
      };
    }
  },
  {
    id: 'orderbook', cat: 'market', icon: '\ud83d\udcd6', title: 'Live Order Book',
    what: 'Delta Exchange ke top 8 bids/asks, spread, mid price aur bid/ask imbalance (kaunsi side me zyada depth hai). Har 2.5 second par refresh hota hai \u2014 sirf crypto perpetuals par.',
    how: 'Crypto symbol chuno aur order book panel dekho; bids green aur asks red bars me depth dikhti hai. Price par click nahi hota \u2014 ye sirf market depth dikhata hai.',
    target: '#depth', block: 'center',
    st() {
      if (state.curSrc !== 'delta') return { tone: 'mut', text: `${state.cur} (${srcLabel(state.curSrc)}) par live order book available nahi \u2014 sirf crypto perpetuals par milta hai.` };
      const box = $('depth');
      if (!box) return { tone: 'mut', text: 'Order book panel nahi mila.' };
      if (box.dataset.kind !== 'ob') return { tone: 'busy', text: `${state.cur}: order book load ho raha hai\u2026 (har 2.5 sec refresh)` };
      return { tone: 'ok', text: `${state.cur} \u00b7 Delta Exchange ke top 8 bids/asks live dikh rahe hain (spread, mid price aur bid/ask imbalance, har 2.5 sec refresh).` };
    }
  },
  {
    id: 'globe', cat: 'market', icon: '\ud83c\udf0d', title: 'Global Markets (3D Globe + Sessions)',
    what: 'Interactive 3D globe (drag, zoom, city par tap) \u2014 city par click karne se us market ka chart khulta hai (watchlist symbol ho to GoCharting chart; baaki index symbols par feed-na-hone ka message). Saath me 24-hour session timeline, city clocks aur market open/closed pills; header me \ud83d\ude80 3000pt move easter egg bhi hai.',
    how: 'City pill par click karo \u2192 chart us index par switch ho jata hai. Globe ko drag/zoom karke ghumao; session timeline har 15 sec update hoti hai.',
    target: '#globe', block: 'center',
    st() {
      const now = new Date();
      const h = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
      const open = CITIES.filter(c => h >= c[3] && h < c[4]).map(c => c[0]);
      const canvas = $('globe') && $('globe').querySelector('canvas');
      return {
        tone: open.length ? 'ok' : 'mut',
        text: `Abhi khule markets: ${open.length ? open.join(', ') : 'koi nahi'} (${open.length}/${CITIES.length}) \u00b7 3D globe ${canvas ? 'render ho gaya hai' : 'load ho raha hai'} \u00b7 session timeline har 15 sec update hoti hai`
      };
    }
  },
  {
    id: 'news', cat: 'market', icon: '\ud83d\udcf0', title: 'Market News + AI Summary',
    what: 'RSS se latest markets aur crypto news (har 3 minute refresh; All/Markets/Crypto tabs). Kisi bhi news par click karne se modal khulta hai jisme Hinglish AI summary, market par asar (bias chip, affected sectors), aur \u201ckya dekhna hai\u201d likha aata hai.',
    how: 'News par click karo \u2192 AI summary ka intezaar karo (\u2192 5\u201315 sec) \u2192 \u201c\ud83d\udd17 Original article kholo\u201d ya \u201c\u21bb Dobara summary\u201d. Ctrl/Cmd+click se seedha article naye tab me khulta hai.',
    target: '.newspanel', block: 'center',
    st() {
      const items = (typeof newsItems !== 'undefined' && Array.isArray(newsItems)) ? newsItems : [];
      const busy = (typeof newsBusy !== 'undefined') && newsBusy;
      const cat = (typeof newsCat !== 'undefined') ? newsCat : 'all';
      const s = gmSrv.status;
      const ai = s ? (s.ready ? 'AI summary ready (' + s.provider + ' \u00b7 ' + s.model + ')' : 'AI summary ke liye AI key set nahi hai') : 'AI status check ho raha hai';
      const cached = (typeof newsAiCache !== 'undefined' && newsAiCache.size) ? ' \u00b7 ' + newsAiCache.size + ' summary is session me cached' : '';
      return {
        tone: busy ? 'busy' : items.length ? 'ok' : 'mut',
        text: `${busy ? 'News load ho rahi hai\u2026' : items.length + ' news loaded'} \u00b7 category: ${cat} \u00b7 har 3 min auto-refresh \u00b7 ${ai}${cached}`
      };
    }
  },
  {
    id: 'ai-chat', cat: 'ai', icon: '\ud83d\udcac', title: 'AI Chat Assistant',
    what: 'Dashboard ka AI assistant \u2014 \ud83d\udcac button ya \u201c/\u201d dabao. Chart, AI signal, MTF, strategy lab, risk calculator, journal, paper portfolio, scanner, brain memory aur Feature Assistant ka live status AI ko context me milta hai, isliye jawab current data par based hota hai. English, Hindi ya Hinglish me poochho; \ud83c\udfa4 Voice se bol kar bhi poochh sakte ho.',
    how: '\u201c/\u201d dabao ya neeche-right \ud83d\udcac button; suggestion chips par click karo ya apna sawaal likho. Features ke baare me poochhne ke liye Feature Assistant me \u201c\ud83e\udd16 AI se poochho\u201d bhi hai.',
    go() { if (typeof openChat === 'function') openChat(); },
    st() {
      const s = gmSrv.status;
      const prov = s
        ? (s.ready ? `${s.provider} \u00b7 ${s.model} \u2014 ready` : `${s.provider} \u2014 setup pending (AI key nahi)`)
        : (gmTxt('chProv', 60) || 'check ho raha hai\u2026');
      const n = (typeof hist !== 'undefined') ? hist.length : 0;
      const voice = (window.SpeechRecognition || window.webkitSpeechRecognition) ? 'voice supported' : 'voice is browser me nahi';
      const busy = (typeof chatBusy !== 'undefined') && chatBusy;
      return {
        tone: busy ? 'busy' : s ? (s.ready ? 'ok' : 'warn') : 'mut',
        text: `AI: ${prov}${busy ? ' \u00b7 jawab aa raha hai\u2026' : ''} \u00b7 is session me ${n} messages \u00b7 ${voice} \u00b7 live context attach hota hai`
      };
    }
  },
  {
    id: 'guide', cat: 'ai', icon: '\ud83e\udded', title: 'Feature Assistant (Yeh Panel)',
    what: 'Har feature ka kaam (\u201ckya karta hai\u201d) aur abhi live kya kar raha hai (\u201cstatus\u201d) ek jagah. Search aur category filter se feature dhundo; \ud83d\udccd Kholo se seedha us panel par jao; \ud83e\udd16 Poochho se AI chat me us feature ke baare me sawaal bhejo. Status dashboard ke live data se aata hai.',
    how: 'Header ke \u201c\ud83e\udded Features\u201d button se kholo (Esc ya \u2715 se band). Panel khula rehne par live status har 2.5 sec refresh hota hai aur AI status har ~10 sec.',
    st() {
      return {
        tone: 'cy',
        text: gmOpen
          ? `Khula hai \u00b7 ${GUIDE_FEATURES.length} features ka catalogue \u00b7 last live refresh ${gmClock()} \u00b7 AI chat context me bhi ye snapshot jata hai`
          : `Filhal band hai (header ke \ud83e\udded Features button se khulta hai) \u00b7 ${GUIDE_FEATURES.length} features ka catalogue taiyar hai`
      };
    }
  },
  {
    id: 'video', cat: 'ai', icon: '\ud83c\udfac', title: 'Video \u2192 Text (Local Whisper)',
    what: 'Alag page (/transcribe): kisi bhi video/audio file (mp4, mkv, mov, mp3, wav...) ka transcript local Whisper se banata hai \u2014 model Small/Medium/Turbo, language Auto/Hindi/English, live text timestamps ke saath, copy aur .txt download. Video internet par upload nahi hoti aur transcript Brain knowledge me save ho jata hai.',
    how: 'Header ke \u201c\ud83c\udfac Video \u2192 Text\u201d button se page kholo, file drag & drop karo, model/bhasha chuno aur \u201cText me badlo\u201d dabao.',
    href: '/transcribe',
    st() {
      const t = gmSrv.transcribe;
      if (!t) return { tone: 'mut', text: 'Whisper ka status check ho raha hai\u2026' };
      return t.ready || t.ok
        ? { tone: 'ok', text: `Local Whisper ready (${t.engine || 'faster-whisper'}) \u00b7 models: ${(t.models || ['small', 'medium', 'turbo']).join(', ')} \u00b7 alag page /transcribe par khulta hai` }
        : { tone: 'warn', text: 'Whisper abhi ready nahi \u2014 README ke \u201cVideo \u2192 Text\u201d section me setup steps hain.' };
    }
  },
  {
    id: 'cpr', cat: 'pb', icon: '\ud83d\udcd0', title: 'CPR + Straddle Plan',
    what: 'Prev High/Low/Close (ya daily auto-fill) se Pivot, TC, BC, CPR width, width/ATR ratio aur wide/tight verdict nikalta hai. Wide-CPR day ke liye short straddle rules (entry time, per-leg SL, exit time) aur optional premium se ATM ke aas-paas breakeven/max-profit points dikhata hai.',
    how: 'Symbol chuno aur \u201c\u21bb Daily se bharo\u201d dabao (ya H/L/C khud bharo). Straddle premium optional hai \u2014 broker ki option chain se daal kar plan dekho.',
    target: '#pbcPanel', block: 'center',
    st() {
      const out = gmTxt('pbcOut', 150);
      if (!out) return { tone: 'mut', text: 'Abhi koi calculation nahi \u2014 Prev High/Low/Close bharo ya \u201c\u21bb Daily se bharo\u201d dabao (symbol: ' + (typeof pbcLoadedSym !== 'undefined' && pbcLoadedSym ? pbcLoadedSym : state.cur) + ').' };
      const plan = gmTxt('pbcPlan', 90);
      return { tone: 'cy', text: `${out}${plan ? ' \u00b7 ' + plan : ''}` };
    }
  },
  {
    id: 'payoff', cat: 'pb', icon: '\ud83e\uddee', title: 'Option Payoff Calculator',
    what: '9 option strategy presets \u2014 Bull Call / Bear Put (debit), Bear Call / Bull Put (credit), Long/Short Straddle, Long/Short Strangle, Iron Condor. 4 editable legs (Buy/Sell, CE/PE, strike, premium), lot size \u00d7 lots, net debit/credit, breakevens, max profit/loss, payoff chart aur table. Default premiums sirf Black-Scholes example hain \u2014 live option chain feed nahi hai.',
    how: 'Preset chuno \u2192 \u201c\u21bb ATM se strikes bharo\u201d dabao \u2192 strikes/premiums edit karo (apne broker ki option chain se). \u201cLive spot\u201d selected underlying ka latest price bharta hai.',
    target: '#opPanel', block: 'center',
    st() {
      const sel = $('opPreset');
      const preset = sel && sel.selectedOptions && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '\u2014';
      const out = gmTxt('opOut', 160);
      return out
        ? { tone: 'cy', text: `Preset: ${preset} \u00b7 ${out}` }
        : { tone: 'mut', text: `Preset: ${preset} \u00b7 output abhi nahi bana \u2014 strikes/premium bharo ya \u201c\u21bb ATM se strikes bharo\u201d dabao.` };
    }
  },
  {
    id: 'expectancy', cat: 'pb', icon: '\ud83c\udfaf', title: 'R-Multiple Expectancy (Van Tharp)',
    what: 'Win rate %, avg win (R), avg loss (R) aur trades se expectancy (R per trade), total R, breakeven win rate, edge aur ~return @1% risk nikalta hai. Positions ko R-multiples me sochne ka tool.',
    how: 'Values bharo ya \u201c\ud83d\udcd2 Journal se bharo\u201d dabao \u2014 closed trades ke R-multiples se auto-fill ho jata hai.',
    target: '#exPanel', block: 'center',
    st() {
      const out = gmTxt('exOut', 170);
      return out
        ? { tone: 'cy', text: out }
        : { tone: 'mut', text: 'Abhi koi calculation nahi \u2014 win rate/R values bharo ya \u201c\ud83d\udcd2 Journal se bharo\u201d dabao.' };
    }
  },
  {
    id: 'pb-scanner', cat: 'pb', icon: '\ud83d\udd0d', title: 'PDF Setups Scanner',
    what: 'Aapke PDF notes ke rules par poore watchlist ka scan: (1) Bollinger + Hammer/Star (1h), (2) CPR Wide/Tight (1d), (3) Gap Open Setups (5m). Har setup ke saath entry/SL/target aur status (Watch/Confirmed, trigger etc.) milta hai; sirf educational scans hain.',
    how: 'Mode chuno aur \u201cScan karo\u201d dabao. Row par click karke chart kholo. Live option premiums nahi aate \u2014 apne broker ki option chain se daalo.',
    target: '#pbScanPanel', block: 'start',
    st() {
      if (typeof pbScanBusy !== 'undefined' && pbScanBusy) return { tone: 'busy', text: 'PDF setups scan chal raha hai \u2014 watchlist ke symbols par candles fetch ho rahi hain\u2026' };
      const rows = (typeof pbScanRows !== 'undefined') ? pbScanRows : [];
      if (!rows.length) return { tone: 'mut', text: 'Abhi scan nahi chala \u2014 mode chuno (Bollinger / CPR / Gap) aur \u201cScan karo\u201d dabao.' };
      const modeTxt = ({ bb: 'Bollinger + Hammer/Star (1h)', cpr: 'CPR Wide/Tight (1d)', gap: 'Gap Open Setups (5m)' })[pbScanModeUsed] || pbScanModeUsed || '\u2014';
      const ok = rows.filter(r => r && !r.err).length;
      const bad = rows.length - ok;
      return { tone: 'cy', text: `Last scan: ${modeTxt} \u00b7 ${rows.length} symbols scanned${bad ? ' \u00b7 ' + bad + ' n/a' : ''} \u00b7 results neeche panel me hain` };
    }
  }
];

/* ==========================================================================
   Status snapshot + chat context
   ========================================================================== */
function gmStatus(f) {
  try {
    const r = f.st();
    const tone = (r && r.tone) || 'mut';
    return { tone, text: (r && r.text) || '\u2014' };
  } catch (e) {
    return { tone: 'mut', text: 'Status abhi nahi padha ja saka: ' + (e && e.message ? e.message : e) };
  }
}

/* AI chat ke live context me jata hai: catalogue (kya karta hai) + abhi ka status */
function guideChatContext() {
  const statuses = {}, catalogue = [];
  GUIDE_FEATURES.forEach(f => {
    statuses[f.title] = gmStatus(f).text;
    const w = f.what.length > 170 ? f.what.slice(0, 170) + '\u2026' : f.what;
    catalogue.push(f.title + ': ' + w);
  });
  return {
    note: 'Feature Assistant catalogue: har feature ka kaam aur ABHI KA LIVE STATUS. "Kaunsa feature kya karta hai / abhi kya kar raha hai" wale sawaalon me yahi use karo.',
    catalogue,
    statuses
  };
}

/* ==========================================================================
   Rendering
   ========================================================================== */
function gmFiltered() {
  const q = gmQuery.trim().toLowerCase();
  return GUIDE_FEATURES.filter(f => {
    if (gmCat !== 'all' && f.cat !== gmCat) return false;
    if (!q) return true;
    return (f.title + ' ' + f.what + ' ' + f.how + ' ' + gmCatLabel(f.cat)).toLowerCase().includes(q);
  });
}

function gmStHtml(s) {
  const tone = ['ok', 'cy', 'warn', 'dn', 'mut', 'busy'].includes(s.tone) ? s.tone : 'mut';
  return `<i class="gm-dot ${tone}"></i><span>${esc(s.text)}</span>`;
}

function gmCardHtml(f) {
  const s = gmStatus(f);
  const acts = [];
  acts.push(`<button class="gm-ask" type="button" data-gm-ask="${f.id}" title="AI chat me is feature ke baare me poochho">\ud83e\udd16 Poochho</button>`);
  if (f.target || f.go || f.href) {
    acts.push(`<button class="btn ghost sm gm-go" type="button" data-gm-go="${f.id}" title="Is feature ko kholo / wahan scroll karo">\ud83d\udccd Kholo</button>`);
  }
  return `<article class="gm-feat" data-gm-card="${f.id}">
    <div class="gm-fhead">
      <span class="gm-ico" aria-hidden="true">${f.icon}</span>
      <b class="gm-name">${esc(f.title)}</b>
      <span class="gm-tag">${esc(gmCatLabel(f.cat))}</span>
      <span class="gm-acts">${acts.join('')}</span>
    </div>
    <div class="gm-row"><span class="gm-lbl">Kya karta hai</span><span class="gm-what">${esc(f.what)}</span></div>
    <div class="gm-row gm-live"><span class="gm-lbl">Abhi kya kar raha hai</span><span class="gm-st" data-gm-live="${f.id}">${gmStHtml(s)}</span></div>
    <div class="gm-row"><span class="gm-lbl">Kaise use karein</span><span class="gm-how">${esc(f.how)}</span></div>
  </article>`;
}

function gmHeroHtml() {
  const chips = [];
  const off = $('livePill') && $('livePill').classList.contains('off');
  chips.push([off ? 'dn' : 'ok', off ? 'Prices OFFLINE' : 'Prices LIVE']);
  const d = PR[state.cur];
  chips.push(['cy', `${state.cur} \u00b7 ${state.tf}${d && d.p > 0 ? ' \u00b7 ' + fmtCurPrice(state.cur, d.p) : ''}`]);
  const sig = gmTxt('sig', 26);
  chips.push([/^BUY/.test(sig) ? 'ok' : /^SELL/.test(sig) ? 'dn' : 'mut', `AI signal: ${sig || '\u2014'}`]);
  const s = gmSrv.status;
  chips.push([s ? (s.ready ? 'ok' : 'warn') : 'mut', s ? `AI: ${s.provider}${s.ready ? ' ready' : ' setup'}` : 'AI: check\u2026']);
  const br = (typeof brainSummaryCache !== 'undefined') ? brainSummaryCache : null;
  chips.push([br ? 'cy' : 'mut', br ? `Brain: ${(br.overall || {}).total || 0} signals \u00b7 ${(br.knowledge || []).length} docs` : 'Brain: load\u2026']);
  if (typeof ppStats === 'function') {
    const p = ppStats();
    chips.push([p.pnl >= 0 ? 'ok' : 'dn', `Paper equity $${fmtMoney(p.eq)}`]);
  }
  return chips.map(([t, txt]) => `<span class="gm-chip ${t}"><i class="gm-dot ${t}"></i>${esc(txt)}</span>`).join('');
}

function gmUpdateLive() {
  const hero = $('gmHero');
  if (hero) hero.innerHTML = gmHeroHtml();
  document.querySelectorAll('[data-gm-live]').forEach(el => {
    const f = GUIDE_FEATURES.find(x => x.id === el.dataset.gmLive);
    if (f) el.innerHTML = gmStHtml(gmStatus(f));
  });
  const meta = $('gmMeta');
  if (meta) meta.textContent = `Har feature kya karta hai + abhi live kya kar raha hai \u00b7 ${GUIDE_FEATURES.length} features \u00b7 refreshed ${gmClock()}`;
}

function gmRender() {
  const cats = $('gmCats');
  if (cats) {
    cats.innerHTML = GM_CATS.map(([id, label]) => {
      const n = id === 'all' ? GUIDE_FEATURES.length : GUIDE_FEATURES.filter(f => f.cat === id).length;
      return `<button type="button" class="gm-cat ${gmCat === id ? 'on' : ''}" data-gm-cat="${id}" aria-pressed="${gmCat === id}">${esc(label)} <span>${n}</span></button>`;
    }).join('');
  }
  const list = $('gmList');
  if (!list) return;
  const items = gmFiltered();
  list.innerHTML = items.length
    ? items.map(gmCardHtml).join('')
    : '<div class="gm-none">Koi feature nahi mila \u2014 search saaf karo ya \u201cSab\u201d category chuno.</div>';
  gmUpdateLive();
}

/* ==========================================================================
   Server status (AI provider + Whisper) - guide khula ho tabhi fetch
   ========================================================================== */
async function gmRefresh() {
  const jobs = [];
  jobs.push(fetch('/api/status', { cache: 'no-store' }).then(r => r.json()).then(j => {
    if (j && !j.error) gmSrv.status = j;
  }).catch(() => {}));
  jobs.push(fetch('/api/transcribe/info', { cache: 'no-store' }).then(r => r.json()).then(j => {
    if (j && typeof j === 'object') gmSrv.transcribe = j;
  }).catch(() => {}));
  await Promise.all(jobs);
  if (gmOpen) gmUpdateLive();
}

/* ==========================================================================
   Open / close / actions
   ========================================================================== */
function openGuide() {
  const m = $('guideModal');
  if (!m) return;
  gmOpen = true;
  gmCat = 'all';
  gmQuery = '';
  if ($('gmSearch')) $('gmSearch').value = '';
  m.classList.add('on');
  m.setAttribute('aria-hidden', 'false');
  document.body.classList.add('gm-open');
  gmRender();
  gmRefresh();
  if (gmTimer) clearInterval(gmTimer);
  let n = 0;
  gmTimer = setInterval(() => {
    if (!gmOpen) return;
    gmUpdateLive();
    if (++n % 4 === 0) gmRefresh();
  }, 2500);
  setTimeout(() => { if ($('gmSearch')) $('gmSearch').focus(); }, 40);
}

function closeGuide() {
  gmOpen = false;
  const m = $('guideModal');
  if (m) { m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); }
  document.body.classList.remove('gm-open');
  if (gmTimer) { clearInterval(gmTimer); gmTimer = null; }
}

function gmGo(id) {
  const f = GUIDE_FEATURES.find(x => x.id === id);
  if (!f) return;
  closeGuide();
  if (f.href) { window.open(f.href, '_blank', 'noopener'); return; }
  if (f.go) { try { f.go(); } catch (e) { /* ignore */ } }
  if (f.target) {
    const el = document.querySelector(f.target);
    if (el) {
      setTimeout(() => {
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const smooth = !document.hidden && !reduce;   // background tab me smooth scroll ruk jata hai
        el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: f.block || 'center' });
        el.classList.add('gm-hit');
        setTimeout(() => el.classList.remove('gm-hit'), 1900);
      }, 70);
    }
  }
}

function gmAsk(id) {
  const f = GUIDE_FEATURES.find(x => x.id === id);
  const q = f
    ? `"${f.title}" feature kya karta hai aur abhi kya kar raha hai? Live status ke saath short me samjhao.`
    : 'Is dashboard ke saare features ka kaam aur abhi kya kar rahe hain \u2014 short aur clear Hinglish me samjhao.';
  closeGuide();
  if (typeof openChat === 'function') openChat();
  if (typeof sendChat === 'function') sendChat(q);
  else toast('AI chat load nahi hua.', 'warn');
}

/* ==========================================================================
   Wiring
   ========================================================================== */
function bindGuide() {
  const btn = $('guideBtn');
  if (btn) btn.onclick = openGuide;
  const m = $('guideModal');
  if (!m) return;
  m.addEventListener('click', e => {
    if (e.target.closest('[data-gm-close]')) { closeGuide(); return; }
    if (e.target.closest('#gmRefresh')) { gmUpdateLive(); gmRefresh(); return; }
    if (e.target.closest('#gmAsk')) { gmAsk(null); return; }
    const go = e.target.closest('[data-gm-go]');
    if (go) { gmGo(go.dataset.gmGo); return; }
    const ask = e.target.closest('[data-gm-ask]');
    if (ask) { gmAsk(ask.dataset.gmAsk); return; }
    const c = e.target.closest('[data-gm-cat]');
    if (c) { gmCat = c.dataset.gmCat; gmRender(); return; }
  });
  const search = $('gmSearch');
  if (search) search.addEventListener('input', e => { gmQuery = e.target.value; gmRender(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && gmOpen) closeGuide();
  });
}
