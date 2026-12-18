"""AI Brain - persistent local memory for Trading Command Deck.

Stores (SQLite: brain.db):
  - AI signals + their auto-evaluated outcomes (win/loss/neutral)
  - Knowledge base: strategy notes, rules, video transcripts (chunked)

Used by:
  - /api/brain/signal   -> records signal, returns historical insight/confidence
  - /api/brain/summary  -> dashboard stats, recent signals, knowledge docs
  - /api/chat           -> injects relevant memory + strategy notes into AI context
"""
import os
import re
import sqlite3
import threading
import time
from contextlib import closing

BASE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get('TDC_BRAIN_DB') or os.path.join(BASE, 'brain.db')

BAR_SEC = {'5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1d': 86400}
HORIZON = {'5m': 12, '15m': 8, '30m': 6, '1h': 6, '4h': 4, '1d': 5}

_lock = threading.RLock()


def _conn():
    c = sqlite3.connect(DB_PATH, timeout=15)
    c.row_factory = sqlite3.Row
    try:
        c.execute('PRAGMA journal_mode=WAL')
        c.execute('PRAGMA foreign_keys=ON')
    except Exception:
        pass
    return c


def _rows(sql, args=()):
    with closing(_conn()) as c:
        return c.execute(sql, args).fetchall()


def _row(sql, args=()):
    r = _rows(sql, args)
    return r[0] if r else None


def init_db():
    with _lock, closing(_conn()) as c:
        with c:
            c.executescript('''
            CREATE TABLE IF NOT EXISTS signals (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ts INTEGER NOT NULL,
                sym TEXT NOT NULL,
                src TEXT NOT NULL DEFAULT 'delta',
                tf TEXT NOT NULL,
                side TEXT NOT NULL,
                score REAL,
                price REAL NOT NULL,
                atr REAL,
                rsi REAL,
                ema20 REAL,
                ema50 REAL,
                macd REAL,
                macd_sig REAL,
                mtf_buy INTEGER DEFAULT 0,
                mtf_sell INTEGER DEFAULT 0,
                mtf_total INTEGER DEFAULT 0,
                reasons TEXT,
                outcome TEXT NOT NULL DEFAULT 'pending',
                eval_ts INTEGER,
                eval_price REAL,
                ret_pct REAL,
                mfe_pct REAL,
                mae_pct REAL,
                horizon_bars INTEGER,
                created_at INTEGER,
                UNIQUE(ts, sym, tf, side)
            );
            CREATE INDEX IF NOT EXISTS idx_sig_sym_tf ON signals(sym, tf, ts);
            CREATE INDEX IF NOT EXISTS idx_sig_outcome ON signals(outcome);
            CREATE TABLE IF NOT EXISTS knowledge (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                source TEXT,
                tags TEXT,
                text TEXT NOT NULL,
                active INTEGER NOT NULL DEFAULT 1,
                created_at INTEGER,
                chars INTEGER
            );
            CREATE TABLE IF NOT EXISTS knowledge_chunks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                doc_id INTEGER NOT NULL,
                seq INTEGER,
                text TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_chunk_doc ON knowledge_chunks(doc_id);
            ''')


init_db()


# ---------------------------------------------------------------------------
# Signals memory
# ---------------------------------------------------------------------------
def _f(v, default=0.0):
    try:
        x = float(v)
        return x if x == x else default  # NaN check
    except (TypeError, ValueError):
        return default


def remember_signal(sig):
    """Store a BUY/SELL signal once per bar. Returns {'stored': bool, 'reason': str}."""
    sym = str(sig.get('sym') or '').strip()
    src = str(sig.get('src') or 'delta').strip() or 'delta'
    tf = str(sig.get('tf') or '1h').strip()
    side = str(sig.get('side') or '').strip().upper()
    if side not in ('BUY', 'SELL'):
        return {'stored': False, 'reason': 'HOLD signal record nahi hota'}
    if tf not in BAR_SEC:
        tf = '1h'
    price = _f(sig.get('price'))
    if not sym or price <= 0:
        return {'stored': False, 'reason': 'invalid signal'}
    bar = BAR_SEC[tf]
    ts = int(time.time() // bar * bar)
    reasons = sig.get('reasons')
    if isinstance(reasons, (list, tuple)):
        reasons = json_dumps(reasons)
    elif not isinstance(reasons, str):
        reasons = ''
    now = int(time.time())
    with _lock, closing(_conn()) as c:
        with c:
            cur = c.execute('''
                INSERT OR IGNORE INTO signals
                (ts, sym, src, tf, side, score, price, atr, rsi, ema20, ema50, macd, macd_sig,
                 mtf_buy, mtf_sell, mtf_total, reasons, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ''', (ts, sym, src, tf, side, _f(sig.get('score')), price, _f(sig.get('atr')),
                  _f(sig.get('rsi')), _f(sig.get('ema20')), _f(sig.get('ema50')),
                  _f(sig.get('macd')), _f(sig.get('macd_sig')),
                  int(_f(sig.get('mtf_buy'))), int(_f(sig.get('mtf_sell'))), int(_f(sig.get('mtf_total'))),
                  reasons, now))
            stored = cur.rowcount > 0
    return {'stored': bool(stored), 'reason': 'saved' if stored else 'is bar ka signal pehle se hai'}


def json_dumps(x):
    import json
    return json.dumps(x, ensure_ascii=False)


def due_signals(now=None, limit=20):
    now = now or time.time()
    rows = _rows("SELECT * FROM signals WHERE outcome='pending' ORDER BY ts ASC LIMIT 400")
    due = []
    for r in rows:
        bar = BAR_SEC.get(r['tf'], 3600)
        hor = HORIZON.get(r['tf'], 6)
        if now >= r['ts'] + bar * (hor + 1):
            due.append(r)
        if len(due) >= limit:
            break
    return due


def evaluate_pending(fetch_candles, now=None, limit=15):
    """Evaluate pending signals whose horizon has passed using candle data.

    fetch_candles(src, sym, tf, limit) -> [[ms, o, h, l, c, v], ...]
    Outcome: win/loss if move > 0.15*ATR% (min 0.03%), else neutral.
    """
    now = now or time.time()
    due = due_signals(now, limit)
    done = 0
    errors = []
    cache = {}
    for s in due:
        key = (s['src'], s['sym'], s['tf'])
        try:
            if key not in cache:
                lim = max(40, HORIZON.get(s['tf'], 6) * 3 + 10)
                cache[key] = fetch_candles(s['src'], s['sym'], s['tf'], lim) or []
            rows = cache[key]
        except Exception as e:
            errors.append('%s %s: %s' % (s['sym'], s['tf'], e))
            continue
        bar = BAR_SEC.get(s['tf'], 3600)
        hor = HORIZON.get(s['tf'], 6)
        sig_bar_end = (int(s['ts']) + bar) * 1000
        after = [r for r in rows if int(r[0]) >= sig_bar_end]
        if len(after) < hor:
            continue  # market closed / not enough bars yet
        after = after[:hor]
        entry = float(s['price'])
        if entry <= 0:
            continue
        highs = [float(r[2]) for r in after]
        lows = [float(r[3]) for r in after]
        final = float(after[-1][4])
        if s['side'] == 'BUY':
            ret = (final - entry) / entry * 100.0
            mfe = (max(highs) - entry) / entry * 100.0
            mae = (min(lows) - entry) / entry * 100.0
        else:
            ret = (entry - final) / entry * 100.0
            mfe = (entry - min(lows)) / entry * 100.0
            mae = (entry - max(highs)) / entry * 100.0
        atr = float(s['atr'] or 0)
        thr = max((atr / entry * 100.0) * 0.15, 0.03)
        outcome = 'win' if ret > thr else 'loss' if ret < -thr else 'neutral'
        with _lock, closing(_conn()) as c:
            with c:
                c.execute('''UPDATE signals SET outcome=?, eval_ts=?, eval_price=?, ret_pct=?,
                             mfe_pct=?, mae_pct=?, horizon_bars=? WHERE id=?''',
                          (outcome, int(now), final, round(ret, 4), round(mfe, 4), round(mae, 4), hor, s['id']))
        done += 1
    return {'evaluated': done, 'checked': len(due), 'errors': errors}


def compute_stats(sym=None, tf=None, side=None, src=None):
    conds = ["side IN ('BUY','SELL')"]
    args = []
    if sym:
        conds.append('sym=?')
        args.append(sym)
    if tf:
        conds.append('tf=?')
        args.append(tf)
    if side:
        conds.append('side=?')
        args.append(side)
    if src:
        conds.append('src=?')
        args.append(src)
    rows = _rows('SELECT outcome, ret_pct FROM signals WHERE ' + ' AND '.join(conds), args)
    wins = sum(1 for r in rows if r['outcome'] == 'win')
    losses = sum(1 for r in rows if r['outcome'] == 'loss')
    neutral = sum(1 for r in rows if r['outcome'] == 'neutral')
    pending = sum(1 for r in rows if r['outcome'] == 'pending')
    evaluated = wins + losses + neutral
    decided = wins + losses
    rets = [float(r['ret_pct']) for r in rows if r['ret_pct'] is not None]
    return {
        'total': len(rows), 'evaluated': evaluated, 'pending': pending,
        'wins': wins, 'losses': losses, 'neutral': neutral,
        'win_rate': round(wins / decided * 100.0, 1) if decided else None,
        'avg_ret': round(sum(rets) / len(rets), 2) if rets else None,
    }


# ---------------------------------------------------------------------------
# Knowledge base
# ---------------------------------------------------------------------------
_STOP = set(('the a an and or of to in on for with is are be this that from by at as it its your you we our '
             'me my karo karein karna ka ki ke ko me se par hai hain ho aur ya ye yeh is us iska uske liye '
             'please kya koi kuch bhi kar do').split())


def _tokens(text):
    toks = re.findall(r'[A-Za-z0-9\u0900-\u097F]+', str(text or '').lower())
    return [w for w in toks if w not in _STOP and (len(w) >= 3 or re.search(r'[\u0900-\u097F]', w))]


def _chunks(text, size=900, overlap=120):
    text = re.sub(r'\r\n?', '\n', str(text or '')).strip()
    if not text:
        return []
    paras = [p.strip() for p in re.split(r'\n\s*\n+', text) if p.strip()]
    chunks = []
    cur = ''
    for p in paras:
        if len(cur) + len(p) + 2 <= size:
            cur = (cur + '\n\n' + p).strip() if cur else p
            continue
        if cur:
            chunks.append(cur)
            cur = ''
        while len(p) > size:
            cut = p.rfind(' ', 0, size)
            if cut < size * 0.5:
                cut = size
            chunks.append(p[:cut].strip())
            p = p[max(0, cut - overlap):].strip()
        if p:
            cur = p
    if cur:
        chunks.append(cur)
    return chunks


def add_knowledge(title, text, source='note', tags=''):
    title = (str(title or 'Untitled note').strip() or 'Untitled note')[:200]
    text = str(text or '').strip()
    if not text:
        raise ValueError('Text khaali hai')
    if len(text) > 2_000_000:
        text = text[:2_000_000]
    chunks = _chunks(text)
    now = int(time.time())
    with _lock, closing(_conn()) as c:
        with c:
            cur = c.execute('INSERT INTO knowledge (title, source, tags, text, active, created_at, chars) '
                            'VALUES (?,?,?,?,1,?,?)', (title, str(source or 'note')[:40], str(tags or '')[:200],
                                                       text, now, len(text)))
            doc_id = cur.lastrowid
            c.executemany('INSERT INTO knowledge_chunks (doc_id, seq, text) VALUES (?,?,?)',
                          [(doc_id, i, ch) for i, ch in enumerate(chunks)])
    return {'id': doc_id, 'title': title, 'chunks': len(chunks), 'chars': len(text)}


def list_knowledge():
    rows = _rows('''SELECT k.id, k.title, k.source, k.tags, k.active, k.created_at, k.chars,
                    (SELECT COUNT(*) FROM knowledge_chunks c WHERE c.doc_id=k.id) AS chunks
                    FROM knowledge k ORDER BY k.id DESC''')
    return [dict(r) for r in rows]


def delete_knowledge(doc_id):
    with _lock, closing(_conn()) as c:
        with c:
            c.execute('DELETE FROM knowledge_chunks WHERE doc_id=?', (doc_id,))
            cur = c.execute('DELETE FROM knowledge WHERE id=?', (doc_id,))
            return cur.rowcount > 0


def toggle_knowledge(doc_id, active=None):
    with _lock, closing(_conn()) as c:
        with c:
            r = c.execute('SELECT active FROM knowledge WHERE id=?', (doc_id,)).fetchone()
            if not r:
                return None
            new = (1 - int(r['active'])) if active is None else (1 if active else 0)
            c.execute('UPDATE knowledge SET active=? WHERE id=?', (new, doc_id))
            return new


def count_active_docs():
    r = _row('SELECT COUNT(*) AS n FROM knowledge WHERE active=1')
    return int(r['n']) if r else 0


def search_knowledge(query, limit=4, max_chars=500):
    toks = list(dict.fromkeys(_tokens(query)))[:14]
    if not toks:
        return []
    rows = _rows('''SELECT k.id AS doc_id, k.title, k.tags, c.seq, c.text
                    FROM knowledge_chunks c JOIN knowledge k ON k.id=c.doc_id
                    WHERE k.active=1''')
    scored = []
    for r in rows:
        body = (r['text'] or '').lower()
        title = (r['title'] or '').lower()
        tags = (r['tags'] or '').lower()
        sc = 0
        for t in toks:
            sc += body.count(t) + 3 * title.count(t) + 2 * tags.count(t)
        if sc > 0:
            scored.append((sc, r))
    scored.sort(key=lambda x: -x[0])
    out = []
    for sc, r in scored:
        txt = (r['text'] or '').strip()
        if len(txt) > max_chars:
            txt = txt[:max_chars].rstrip() + '…'
        out.append({'doc_id': r['doc_id'], 'title': r['title'], 'tags': r['tags'],
                    'seq': r['seq'], 'snippet': txt, 'score': sc})
        if len(out) >= limit:
            break
    return out


def active_knowledge_preview(limit=2, max_chars=320):
    rows = _rows('''SELECT k.id AS doc_id, k.title, k.tags, c.seq, c.text
                    FROM knowledge k JOIN knowledge_chunks c ON c.doc_id=k.id AND c.seq=0
                    WHERE k.active=1 ORDER BY k.id DESC LIMIT ?''', (limit,))
    out = []
    for r in rows:
        txt = (r['text'] or '').strip()
        if len(txt) > max_chars:
            txt = txt[:max_chars].rstrip() + '…'
        out.append({'doc_id': r['doc_id'], 'title': r['title'], 'tags': r['tags'],
                    'seq': 0, 'snippet': txt, 'score': 0})
    return out


# ---------------------------------------------------------------------------
# Insights (for AI signal + chat)
# ---------------------------------------------------------------------------
def signal_insight(sym=None, src=None, tf=None, side=None, score=0, mtf_buy=0, mtf_sell=0,
                   mtf_total=0, price=None):
    side = str(side or '').upper()
    setup = compute_stats(sym=sym, tf=tf, side=side) if side in ('BUY', 'SELL') else None
    side_all = compute_stats(side=side) if side in ('BUY', 'SELL') else None
    overall = compute_stats()
    q = ' '.join([str(sym or ''), side, 'entry exit stop loss target strategy order flow absorption support resistance'])
    rules = search_knowledge(q, limit=2, max_chars=420)
    if not rules:
        rules = active_knowledge_preview(limit=1, max_chars=260)
    confidence = None
    if side in ('BUY', 'SELL'):
        sc = _f(score)
        conf = 50.0 + (abs(sc) - 2.0) * 12.0
        tot = max(1, int(_f(mtf_total)))
        align = ((_f(mtf_buy) - _f(mtf_sell)) / tot) if mtf_total else 0.0
        if side == 'SELL':
            align = -align
        conf += align * 12.0
        basis = ''
        s_dec = (setup['wins'] + setup['losses']) if setup else 0
        a_dec = (side_all['wins'] + side_all['losses']) if side_all else 0
        if setup and setup['win_rate'] is not None and s_dec >= 5:
            conf += (setup['win_rate'] - 50.0) * 0.5
            basis = 'setup history (%d decided)' % s_dec
        elif side_all and side_all['win_rate'] is not None and a_dec >= 8:
            conf += (side_all['win_rate'] - 50.0) * 0.4
            basis = 'all %s signals (%d decided)' % (side, a_dec)
        confidence = int(max(5, min(95, round(conf))))
        if setup and setup['total']:
            wr = ('%s%%' % setup['win_rate']) if setup['win_rate'] is not None else '—'
            note = 'Setup %s %s: %dW/%dL (%s win, n=%d, %d pending)' % (
                sym or '', side, setup['wins'], setup['losses'], wr, setup['total'], setup['pending'])
        else:
            note = 'Is symbol/timeframe ka pehla %s signal — Brain seekhna shuru karega' % side
        if basis:
            note += ' · confidence basis: ' + basis
    else:
        note = 'HOLD — koi trade record nahi hota. Brain sirf BUY/SELL signals se seekhta hai.'
    return {
        'setup': setup, 'side_overall': side_all, 'overall': overall,
        'confidence': confidence, 'memory_note': note,
        'rules': [{'title': r.get('title'), 'snippet': r.get('snippet'), 'tags': r.get('tags')} for r in rules],
        'knowledge_docs': count_active_docs(),
    }


def summary(recent_limit=15):
    overall = compute_stats()
    docs = list_knowledge()
    recent = [dict(r) for r in _rows('''SELECT id, ts, sym, src, tf, side, score, price, atr, rsi,
                                        outcome, eval_ts, eval_price, ret_pct, mfe_pct, mae_pct
                                        FROM signals ORDER BY id DESC LIMIT ?''', (recent_limit,))]
    by_sym = []
    for r in _rows('''SELECT sym, COUNT(*) AS n,
                      SUM(CASE WHEN outcome='win' THEN 1 ELSE 0 END) AS wins,
                      SUM(CASE WHEN outcome='loss' THEN 1 ELSE 0 END) AS losses
                      FROM signals WHERE side IN ('BUY','SELL') GROUP BY sym ORDER BY n DESC LIMIT 8'''):
        d = dict(r)
        dec = (d['wins'] or 0) + (d['losses'] or 0)
        d['win_rate'] = round(d['wins'] / dec * 100.0, 1) if dec else None
        by_sym.append(d)
    try:
        db_kb = round(os.path.getsize(DB_PATH) / 1024.0, 1)
    except Exception:
        db_kb = 0
    return {
        'overall': overall, 'knowledge': docs, 'recent_signals': recent, 'by_symbol': by_sym,
        'db_kb': db_kb, 'ts': int(time.time()),
    }


def chat_context(question, sym=None, tf=None):
    hits = search_knowledge(question, limit=4, max_chars=480)
    if not hits:
        hits = active_knowledge_preview(limit=2, max_chars=300)
    recent = []
    if sym:
        recent = [dict(r) for r in _rows('''SELECT ts, sym, tf, side, score, outcome, ret_pct
                                            FROM signals WHERE sym=? ORDER BY id DESC LIMIT 5''', (sym,))]
    return {
        'overall_signal_stats': compute_stats(),
        'current_symbol_tf_stats': compute_stats(sym=sym, tf=tf) if sym else None,
        'recent_signals_for_symbol': recent,
        'knowledge_snippets': [{'title': h.get('title'), 'text': h.get('snippet')} for h in hits],
        'note': "Persistent local Brain memory: past AI signal outcomes + the user's own strategy notes/transcripts. "
                "Use knowledge_snippets as the user's strategy rules when giving trade analysis.",
    }
