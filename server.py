"""Trading Command Deck - local server.

Run:  python server.py   (ya run.bat par double-click)
Opens: http://127.0.0.1:5000
"""
import html
import json
import os
import re
import socket
import time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

import pandas as pd
import requests
import yfinance as yf
from flask import Flask, jsonify, request, send_from_directory

BASE = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__)

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
def _load_config():
    path = os.path.join(BASE, 'config.json')
    if not os.path.exists(path):
        return {}
    try:
        with open(path, encoding='utf-8-sig') as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception as e:
        print('config.json padhne me error:', e)
        return {}


CFG = _load_config()


def cfg_str(name, default=''):
    v = CFG.get(name)
    return v.strip() if isinstance(v, str) else (v if v is not None else default)


def get_key(cfg_name, env_name):
    v = cfg_str(cfg_name) or (os.environ.get(env_name) or '').strip()
    return v


def cfg_any(name, env_name=''):
    """Config value as a trimmed string (works for numeric chat ids too)."""
    v = CFG.get(name)
    if v is None or v == '':
        v = os.environ.get(env_name, '')
    return str(v).strip() if v is not None else ''


def key_ok(k):
    return bool(k) and 'YOUR' not in k.upper()


# ---------------------------------------------------------------------------
# Market data: Delta Exchange (crypto perps) + Yahoo Finance (forex / gold)
# ---------------------------------------------------------------------------
DELTA = 'https://api.india.delta.exchange'
DTF = {'15m': ('15m', 900), '1h': ('1h', 3600), '4h': ('4h', 14400), '1d': ('1d', 86400)}
DSYM = ['BTCUSD', 'ETHUSD', 'SOLUSD', 'XRPUSD', 'BNBUSD']
FX = {'EUR/USD': 'EURUSD=X', 'GBP/USD': 'GBPUSD=X', 'USD/JPY': 'USDJPY=X', 'AUD/USD': 'AUDUSD=X',
      'USD/INR': 'USDINR=X', 'Gold': 'GC=F'}
# Indian market (NSE / BSE) via Yahoo Finance with improved intervals.
# Format: 'display_name': 'yahoo_symbol'
# Quotes ~15 min delayed for intraday, end-of-day for 1d interval.
# For better intraday data, consider True Data/Fyers API integration.
INDIA = {
    'NIFTY 50': '^NSEI',
    'BANK NIFTY': '^NSEBANK',
    'SENSEX': '^BSESN',
    'RELIANCE': 'RELIANCE.NS',
    'TCS': 'TCS.NS',
    'HDFC BANK': 'HDFCBANK.NS',
    'INFY': 'INFY.NS',
    'ICICI BANK': 'ICICIBANK.NS',
    'SBIN': 'SBIN.NS',
    'ITC': 'ITC.NS'
}

# Enhanced timeframes with better intraday resolution
# 5m, 15m, 30m for intraday; 1h, 4h, 1d for positional
INDIA_TF = {
    '5m': ('5m', '60d', None),     # intraday ultra-short
    '15m': ('15m', '60d', None),   # intraday short
    '30m': ('30m', '60d', None),   # intraday medium
    '1h': ('1h', '180d', None),    # positional short
    '4h': ('4h', '730d', '4h'),    # positional medium
    '1d': ('1d', '10y', None)      # positional long
}

YAHOO = {'fx': FX, 'in': INDIA}
YTF = {'5m': ('5m', '60d', None), '15m': ('15m', '60d', None),
       '30m': ('30m', '60d', None), '1h': ('1h', '180d', None),
       '4h': ('4h', '730d', '4h'), '1d': ('1d', '10y', None)}
UA = {'User-Agent': 'Mozilla/5.0 (TradingDeck local dashboard)'}

# candle cache: (src, sym, tf, limit) -> (saved_at, rows)
CANDLE_CACHE = {}
# TTL: delta=20s, fx=60s, india=30s (reduced for fresher prices)
CANDLE_TTL = {'delta': 20, 'fx': 60, 'in': 30}

PRICE_CACHE = {'t': 0, 'd': {}, 'ft': 0, 'fd': {}, 'it': 0, 'id': {}, 'funding': {}}
MISC_CACHE = {'gm': None}


def _delta_headers():
    return {'User-Agent': UA['User-Agent'], 'Accept': 'application/json'}


@app.route('/')
def index():
    return send_from_directory(BASE, 'index.html')


# only these front-end assets are ever served (config.json etc. stay private)
ASSETS = ('style.css', 'core.js', 'app.js', 'desk.js', 'market.js', 'scanner.js', 'portfolio.js',
          'chart.js', 'chat.js', 'globe.js', 'boot.js')


@app.route('/<any(' + ', '.join("'%s'" % a for a in ASSETS) + '):name>')
def assets(name):
    return send_from_directory(BASE, name)


@app.after_request
def add_headers(resp):
    # local app: always serve the freshest UI files after an update
    if request.path in ('/', '/index.html', '/style.css') or request.path.endswith('.js'):
        resp.headers['Cache-Control'] = 'no-store'
    return resp


@app.route('/api/candles')
def candles():
    src = request.args.get('src', 'delta')
    sym = request.args.get('sym', '')
    tf = request.args.get('tf', '1h')
    try:
        lim = int(request.args.get('limit', 300))
    except ValueError:
        lim = 300
    lim = max(20, min(lim, 1500))

    if tf not in DTF and tf not in INDIA_TF:
        return jsonify({'error': 'Timeframe galat hai (15m, 1h, 4h, 1d, 5m, 30m me se ek)'}), 400
    if src not in ('delta', 'fx', 'in'):
        return jsonify({'error': 'Data source galat hai'}), 400
    if src == 'delta' and sym not in DSYM:
        return jsonify({'error': f'{sym} Delta Exchange par supported nahi hai'}), 400
    if src in YAHOO and sym not in YAHOO[src]:
        where = 'Yahoo Finance (Forex/Gold)' if src == 'fx' else 'Yahoo Finance (NSE/BSE)'
        return jsonify({'error': f'{sym} {where} par supported nahi hai'}), 400
    if src == 'in' and sym not in INDIA:
        return jsonify({'error': f'{sym} India symbols me se ek chunein (NIFTY, BANK NIFTY, SENSEX, RELIANCE etc.)'}), 400
    if src == 'in' and tf not in INDIA_TF:
        return jsonify({'error': 'India timeframe galat hai (5m, 15m, 30m, 1h, 4h, 1d me se ek)'}), 400

    ckey = (src, sym, tf, lim)
    hit = CANDLE_CACHE.get(ckey)
    if hit and time.time() - hit[0] < CANDLE_TTL[src]:
        return jsonify(hit[1])

    try:
        if src == 'delta':
            res, sec = DTF[tf]
            end = int(time.time())
            r = requests.get(DELTA + '/v2/history/candles',
                             params={'symbol': sym, 'resolution': res, 'start': end - sec * lim, 'end': end},
                             headers=_delta_headers(), timeout=15).json()
            if not r.get('success', True) and r.get('error'):
                raise Exception(r['error'] if isinstance(r['error'], str) else 'Delta se candles nahi mile')
            rows = sorted(r.get('result') or [], key=lambda c: c['time'])
            data = [[c['time'] * 1000, float(c['open']), float(c['high']), float(c['low']),
                     float(c['close']), float(c.get('volume') or 0)] for c in rows]
        elif src == 'in':
            iv, per, rs = INDIA_TF[tf]
            tick = INDIA[sym]
            last_err = None
            df = None
            for _ in range(2):
                try:
                    df = yf.Ticker(tick).history(period=per, interval=iv)[['Open', 'High', 'Low', 'Close', 'Volume']]
                    df = df.dropna(subset=['Close'])
                    if not df.empty:
                        break
                except Exception as e:
                    last_err = e
                time.sleep(0.4)
            if df is None or df.empty:
                raise Exception('Yahoo Finance se India data nahi aaya' + (f' ({last_err})' if last_err else ''))
            if rs:
                df = df.resample(rs).agg({'Open': 'first', 'High': 'max', 'Low': 'min',
                                          'Close': 'last', 'Volume': 'sum'}).dropna(subset=['Close'])
            df = df.tail(lim)
            if df.empty:
                raise Exception('Yahoo Finance se data nahi aaya')
            data = [[int(i.timestamp() * 1000), float(r.Open), float(r.High), float(r.Low),
                     float(r.Close), float(r.Volume)] for i, r in df.iterrows()]
        else:
            iv, per, rs = YTF[tf]
            tick = YAHOO[src][sym]
            last_err = None
            df = None
            for _ in range(2):
                try:
                    df = yf.Ticker(tick).history(period=per, interval=iv)[['Open', 'High', 'Low', 'Close', 'Volume']]
                    df = df.dropna(subset=['Close'])
                    if not df.empty:
                        break
                except Exception as e:
                    last_err = e
                time.sleep(0.4)
            if df is None or df.empty:
                raise Exception('Yahoo Finance se data nahi aaya' + (f' ({last_err})' if last_err else ''))
            if rs:
                df = df.resample(rs).agg({'Open': 'first', 'High': 'max', 'Low': 'min',
                                          'Close': 'last', 'Volume': 'sum'}).dropna(subset=['Close'])
            df = df.tail(lim)
            if df.empty:
                raise Exception('Yahoo Finance se data nahi aaya')
            data = [[int(i.timestamp() * 1000), float(r.Open), float(r.High), float(r.Low),
                     float(r.Close), float(r.Volume)] for i, r in df.iterrows()]
        if not data:
            raise Exception('Candles khaali aayi')
        CANDLE_CACHE[ckey] = (time.time(), data)
        return jsonify(data)
    except Exception as e:
        # serve slightly stale data if we have it, better than a blank chart
        if hit:
            return jsonify(hit[1])
        return jsonify({'error': str(e)}), 500


def refresh_delta_prices():
    now = time.time()
    if now - PRICE_CACHE['t'] <= 3 and PRICE_CACHE['d']:
        return
    try:
        r = requests.get(DELTA + '/v2/tickers', params={'contract_types': 'perpetual_futures'},
                         headers=_delta_headers(), timeout=10).json()
        for t in r.get('result') or []:
            s = t.get('symbol')
            if s not in DSYM:
                continue
            p = float(t.get('close') or t.get('mark_price') or 0)
            if not p:
                continue
            o = float(t.get('open') or p)
            PRICE_CACHE['d'][s] = {'p': p, 'ch': (p - o) / o * 100 if o else 0}
            try:
                PRICE_CACHE['funding'][s] = {
                    'mark': float(t.get('mark_price') or p),
                    'funding': float(t.get('funding_rate') or 0),      # percent per interval (usually 8h)
                    'oi': float(t.get('oi_value_usd') or 0),
                    'volume': float(t.get('turnover_usd') or 0),
                    'high': float(t.get('high') or p),
                    'low': float(t.get('low') or p),
                    'bid': float((t.get('quotes') or {}).get('best_bid') or 0) or None,
                    'ask': float((t.get('quotes') or {}).get('best_ask') or 0) or None,
                }
            except (TypeError, ValueError):
                pass
    except Exception as e:
        print('Delta prices error:', e)
    PRICE_CACHE['t'] = now


def refresh_fx_prices():
    now = time.time()
    if now - PRICE_CACHE['ft'] <= 15 and PRICE_CACHE['fd']:
        return
    try:
        tk = list(FX.values())
        last = yf.download(tk, period='5d', interval='5m', progress=False, auto_adjust=False)['Close'].ffill().iloc[-1]
        prev = yf.download(tk, period='5d', interval='1d', progress=False, auto_adjust=False)['Close'].dropna(how='all').iloc[-2]
        for n, t in FX.items():
            if pd.notna(last.get(t)) and pd.notna(prev.get(t)):
                PRICE_CACHE['fd'][n] = {'p': float(last[t]), 'ch': float((last[t] - prev[t]) / prev[t] * 100)}
    except Exception as e:
        print('Forex prices error:', e)
    PRICE_CACHE['ft'] = now


def refresh_india_prices():
    """NSE/BSE quotes via Yahoo Finance (indices + large caps). Cached ~30s."""
    now = time.time()
    if now - PRICE_CACHE['it'] <= 30 and PRICE_CACHE['id']:
        return
    try:
        tk = list(INDIA.values())
        last = yf.download(tk, period='5d', interval='5m', progress=False,
                           auto_adjust=False, threads=True)['Close'].ffill().iloc[-1]
        prev = yf.download(tk, period='10d', interval='1d', progress=False,
                           auto_adjust=False, threads=True)['Close'].dropna(how='all').iloc[-2]
        for n, t in INDIA.items():
            if pd.notna(last.get(t)) and pd.notna(prev.get(t)):
                PRICE_CACHE['id'][n] = {'p': float(last[t]), 'ch': float((last[t] - prev[t]) / prev[t] * 100)}
    except Exception as e:
        print('India prices error:', e)
    PRICE_CACHE['it'] = now


@app.route('/api/prices')
def prices():
    refresh_delta_prices()
    refresh_fx_prices()
    refresh_india_prices()
    return jsonify({**PRICE_CACHE['d'], **PRICE_CACHE['fd'], **PRICE_CACHE['id']})


@app.route('/api/funding')
def funding():
    refresh_delta_prices()
    return jsonify(PRICE_CACHE['funding'])


@app.route('/api/depth')
def depth():
    sym = request.args.get('symbol', 'BTCUSD')
    if sym not in DSYM:
        return jsonify({'error': 'Live order book sirf crypto perpetuals ke liye hai'}), 400
    try:
        r = requests.get(f'{DELTA}/v2/l2orderbook/{sym}', headers=_delta_headers(), timeout=10).json()
        res = r.get('result') or {}
        if not res.get('buy') and not res.get('sell'):
            raise Exception('Order book khaali aaya')

        def top(rows, n=10):
            out, total = [], 0.0
            for x in rows[:n]:
                p, s = float(x['price']), float(x['size'])
                total += s
                out.append([p, s, total])
            return out

        return jsonify({'symbol': sym, 'bids': top(res.get('buy') or []), 'asks': top(res.get('sell') or [])})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ---------------------------------------------------------------------------
# News: RSS aggregation (no API key needed)
# ---------------------------------------------------------------------------
FEEDS = [
    ('ET Markets', 'markets', 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms'),
    ('LiveMint', 'markets', 'https://www.livemint.com/rss/markets'),
    ('Business Standard', 'markets', 'https://www.business-standard.com/rss/markets-106.rss'),
    ('Investing.com', 'markets', 'https://www.investing.com/rss/news_25.rss'),
    ('CNBC', 'markets', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114'),
    ('Yahoo Finance', 'crypto', 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=BTC-USD&region=US&lang=en-US'),
    ('CoinTelegraph', 'crypto', 'https://cointelegraph.com/rss'),
    ('Decrypt', 'crypto', 'https://decrypt.co/feed'),
]
NEWS_CACHE = {'t': 0, 'items': []}
NEWS_TTL = 180


def _clean_text(text, limit=220):
    if not text:
        return ''
    t = re.sub(r'<[^>]+>', ' ', text)
    t = html.unescape(t)
    t = re.sub(r'\s+', ' ', t).strip()
    return t[:limit].rstrip()


def _parse_ts(s):
    if not s:
        return None
    s = s.strip()
    try:
        dt = parsedate_to_datetime(s)
    except Exception:
        try:
            dt = datetime.fromisoformat(s.replace('Z', '+00:00'))
        except Exception:
            return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return int(dt.timestamp())


def _fetch_feed(feed):
    src, cat, url = feed
    try:
        r = requests.get(url, headers=UA, timeout=7)
        r.raise_for_status()
        root = ET.fromstring(r.content)
        items = []
        if root.tag.endswith('feed'):  # Atom
            ns = {'a': 'http://www.w3.org/2005/Atom'}
            for e in root.findall('a:entry', ns)[:14]:
                title = _clean_text(e.findtext('a:title', '', ns), 220)
                le = e.find('a:link', ns)
                link = (le.get('href') if le is not None else '') or ''
                ts = _parse_ts(e.findtext('a:updated', '', ns) or e.findtext('a:published', '', ns))
                if title and link.startswith('http') and ts:
                    items.append({'title': title, 'link': link, 'src': src, 'cat': cat, 'ts': ts,
                                  'summary': _clean_text(e.findtext('a:summary', '', ns), 180)})
        else:  # RSS 2.0
            ch = root.find('channel')
            nodes = ch.findall('item') if ch is not None else root.findall('.//item')
            for it in nodes[:14]:
                title = _clean_text(it.findtext('title'), 220)
                link = (it.findtext('link') or '').strip()
                ts = _parse_ts(it.findtext('pubDate') or it.findtext('{http://purl.org/dc/elements/1.1/}date')
                               or it.findtext('date'))
                if title and link.startswith('http') and ts:
                    items.append({'title': title, 'link': link, 'src': src, 'cat': cat, 'ts': ts,
                                  'summary': _clean_text(it.findtext('description'), 180)})
        return items
    except Exception as e:
        print(f'News feed skip ({src}):', e)
        return []


@app.route('/api/news')
def news():
    cat = request.args.get('cat', 'all')
    try:
        limit = max(5, min(int(request.args.get('limit', 60)), 120))
    except ValueError:
        limit = 60
    now = time.time()
    if not NEWS_CACHE['items'] or now - NEWS_CACHE['t'] > NEWS_TTL:
        fresh = []
        with ThreadPoolExecutor(max_workers=len(FEEDS)) as ex:
            for res in ex.map(_fetch_feed, FEEDS):
                fresh.extend(res)
        if fresh:
            seen, uniq = set(), []
            for it in sorted(fresh, key=lambda x: -x['ts']):
                k = re.sub(r'\W+', '', it['title'].lower())[:80]
                if k in seen:
                    continue
                seen.add(k)
                uniq.append(it)
            NEWS_CACHE.update(t=now, items=uniq[:160])
    items = NEWS_CACHE['items']
    if not items:
        return jsonify({'error': 'News feeds se abhi data nahi aaya. Thodi der baad refresh karein.'}), 502
    if cat in ('markets', 'crypto'):
        items = [x for x in items if x['cat'] == cat]
    return jsonify({'items': items[:limit], 'updated': int(NEWS_CACHE['t'])})


# ---------------------------------------------------------------------------
# AI chat: Gemini / Anthropic / OpenAI-compatible / Ollama (local, free)
# ---------------------------------------------------------------------------
SYS = ("You are the AI assistant inside a personal trading dashboard called Trading Command Deck. "
       "Answer ANY question the user asks (markets, trading, strategies, finance, or general topics). "
       "The dashboard covers crypto (Delta Exchange), forex/gold and the Indian market (NIFTY 50, BANK NIFTY, SENSEX and NSE stocks via Yahoo Finance). "
       "Indian prices are in INR; the paper portfolio balance is in USD and converts INR positions using the live USD/INR rate. "
       "Reply in the language the user writes in: English, Hindi (Devanagari) or Hinglish (Hindi in Roman letters), matching their style. "
       "Be clear and concise; use short paragraphs or bullet points. "
       "The dashboard's live context is given below as JSON; use it when the question is about the current chart, signal, trade idea, "
       "risk calculator, journal or strategy lab. For trade questions explain the reasoning and the risk (stop-loss, position size). "
       "You are not a financial advisor and nothing is guaranteed. Never claim you can place orders.")


def resolve_provider():
    prov = cfg_str('provider').lower()
    if prov in ('gemini', 'anthropic', 'openai', 'ollama'):
        return prov
    gk = get_key('gemini_api_key', 'GEMINI_API_KEY')
    ak = get_key('anthropic_api_key', 'ANTHROPIC_API_KEY')
    ok_ = get_key('openai_api_key', 'OPENAI_API_KEY')
    if key_ok(gk):
        return 'gemini'
    if key_ok(ak):
        return 'anthropic'
    if key_ok(ok_):
        return 'openai'
    return 'gemini'


def gemini_model(key):
    if cfg_str('gemini_model'):
        return cfg_str('gemini_model')
    if not MISC_CACHE.get('gm'):
        r = requests.get('https://generativelanguage.googleapis.com/v1beta/models', params={'pageSize': 200},
                         headers={'x-goog-api-key': key}, timeout=20).json()
        if 'error' in r:
            raise Exception(r['error'].get('message', 'Gemini key galat lag rahi hai'))
        c = [m['name'].split('/')[-1] for m in r.get('models', [])
             if 'generateContent' in m.get('supportedGenerationMethods', [])
             and 'flash' in m['name'] and not any(x in m['name'] for x in
                                                  ('preview', 'exp', 'image', 'tts', 'live', 'lite', 'thinking'))]
        if not c:
            raise Exception('Gemini model nahi mila. config.json me "gemini_model" khud likhein '
                            '(aistudio.google.com par naam dikhta hai).')
        MISC_CACHE['gm'] = sorted(c)[-1]
    return MISC_CACHE['gm']


@app.route('/api/status')
def status():
    prov = resolve_provider()
    gk = get_key('gemini_api_key', 'GEMINI_API_KEY')
    ak = get_key('anthropic_api_key', 'ANTHROPIC_API_KEY')
    ok_ = get_key('openai_api_key', 'OPENAI_API_KEY')
    if prov == 'gemini':
        ready, model = key_ok(gk), (cfg_str('gemini_model') or 'auto (Flash)')
        hint = 'Free key: aistudio.google.com/apikey -> config.json me gemini_api_key'
    elif prov == 'anthropic':
        ready, model = key_ok(ak), (cfg_str('model') or 'default')
        hint = 'console.anthropic.com se key le kar config.json me anthropic_api_key daalein'
    elif prov == 'openai':
        ready = key_ok(ok_)
        model = cfg_str('openai_model') or cfg_str('model') or 'gpt-4o-mini'
        hint = 'config.json me openai_api_key (aur agar OpenRouter/Groq hai to openai_base_url + openai_model)'
    else:
        ready, model = True, (cfg_str('ollama_model') or 'llama3.1')
        hint = f'Local Ollama: terminal me "ollama serve" aur "ollama pull {model}". Key ki zaroorat nahi.'
    if not ready:
        hint = 'AI abhi set nahi hai. ' + hint + ' | Ya bilkul free/local: provider "ollama" karein.'
    tg_token = cfg_any('telegram_bot_token', 'TELEGRAM_BOT_TOKEN')
    tg_chat = cfg_any('telegram_chat_id', 'TELEGRAM_CHAT_ID')
    tg_ready = key_ok(tg_token) and bool(tg_chat)
    tg_hint = ('Telegram ready. Alerts panel me "Telegram par bhi bhejo" on karein.'
               if tg_ready else
               'Telegram set nahi hai: @BotFather se bot banao, token config.json ke telegram_bot_token me '
               'aur apni chat id (e.g. @userinfobot se) telegram_chat_id me daalein.')
    return jsonify({'provider': prov, 'ready': bool(ready), 'model': model, 'hint': hint,
                    'telegram': {'ready': tg_ready, 'hint': tg_hint}})


def _chat_gemini(gk, system, m):
    if not key_ok(gk):
        return jsonify({'error': 'Gemini key set nahi hai. config.json me gemini_api_key daalein '
                                 '(aistudio.google.com/apikey se free banti hai), phir run.bat dobara chalayein. '
                                 'Ya bilkul free/local AI ke liye config.json me provider "ollama" karein.'}), 400
    mdl = gemini_model(gk)
    r = requests.post(f'https://generativelanguage.googleapis.com/v1beta/models/{mdl}:generateContent',
                      headers={'x-goog-api-key': gk, 'content-type': 'application/json'},
                      json={'systemInstruction': {'parts': [{'text': system}]},
                            'contents': [{'role': 'user' if x['role'] == 'user' else 'model',
                                          'parts': [{'text': x['content']}]} for x in m],
                            'generationConfig': {'maxOutputTokens': 1800}}, timeout=75)
    try:
        j = r.json()
    except Exception:
        j = {}
    if r.status_code != 200:
        msg = (j.get('error') or {}).get('message') or ('error ' + str(r.status_code))
        return jsonify({'error': f'Gemini ({mdl}): {msg}'}), 500
    cand = (j.get('candidates') or [{}])[0]
    parts = (cand.get('content') or {}).get('parts') or []
    reply = ''.join(x.get('text', '') for x in parts).strip()
    if not reply:
        reason = cand.get('finishReason') or (j.get('promptFeedback') or {}).get('blockReason')
        reply = f'Jawab khaali aaya{f" ({reason})" if reason else ""}, sawaal thoda badal kar dobara try karein.'
    return jsonify({'reply': reply})


def _chat_anthropic(ak, system, m):
    if not key_ok(ak):
        return jsonify({'error': 'config.json me anthropic_api_key daalein, ya provider ko "gemini" / "ollama" rakhein.'}), 400
    model = cfg_str('model') or 'claude-sonnet-4-5'
    r = requests.post('https://api.anthropic.com/v1/messages',
                      headers={'x-api-key': ak, 'anthropic-version': '2023-06-01', 'content-type': 'application/json'},
                      json={'model': model, 'max_tokens': 1500, 'system': system, 'messages': m}, timeout=75)
    try:
        j = r.json()
    except Exception:
        j = {}
    if r.status_code != 200:
        msg = (j.get('error') or {}).get('message') or ('error ' + str(r.status_code))
        return jsonify({'error': f'Anthropic ({model}): {msg}'}), 500
    reply = ''.join(b.get('text', '') for b in j.get('content', []) if b.get('type') == 'text').strip()
    return jsonify({'reply': reply or 'Jawab khaali aaya, dobara try karein.'})


def _chat_openai_like(prov, key, system, m):
    if prov == 'openai':
        if not key_ok(key):
            return jsonify({'error': 'config.json me openai_api_key daalein (ya provider "gemini"/"ollama" karein).'}), 400
        base = (cfg_str('openai_base_url') or 'https://api.openai.com/v1').rstrip('/')
        model = cfg_str('openai_model') or 'gpt-4o-mini'
        url = base + '/chat/completions'
        headers = {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'}
        timeout = 75
    else:  # ollama (OpenAI-compatible endpoint)
        base = (cfg_str('ollama_base_url') or os.environ.get('OLLAMA_BASE_URL') or 'http://127.0.0.1:11434/v1').rstrip('/')
        model = cfg_str('ollama_model') or os.environ.get('OLLAMA_MODEL') or 'llama3.1'
        url = base + '/chat/completions'
        headers = {'Authorization': 'Bearer ollama', 'Content-Type': 'application/json'}
        timeout = 180
    msgs = [{'role': 'system', 'content': system}] + [{'role': x['role'], 'content': x['content']} for x in m]
    try:
        r = requests.post(url, headers=headers, json={'model': model, 'messages': msgs, 'max_tokens': 1800},
                          timeout=timeout)
    except requests.ConnectionError:
        if prov == 'ollama':
            return jsonify({'error': 'Ollama local par nahi chal raha. Terminal me "ollama serve" chalayein aur '
                                     'pehli baar "ollama pull llama3.1" se model download karein. '
                                     'Ya config.json me provider "gemini" + free API key use karein.'}), 502
        raise
    try:
        j = r.json()
    except Exception:
        j = {}
    if r.status_code != 200:
        err = j.get('error')
        msg = err.get('message') if isinstance(err, dict) else (err or j.get('message') or f'error {r.status_code}')
        return jsonify({'error': f'{prov} ({model}): {msg}'}), 500
    reply = (((j.get('choices') or [{}])[0].get('message') or {}).get('content') or '').strip()
    return jsonify({'reply': reply or 'Jawab khaali aaya, dobara try karein.'})


@app.route('/api/chat', methods=['POST'])
def chat():
    d = request.get_json(silent=True) or {}
    m = [x for x in (d.get('messages') or [])
         if isinstance(x, dict) and x.get('role') in ('user', 'assistant') and isinstance(x.get('content'), str)]
    while m and m[0]['role'] != 'user':
        m = m[1:]
    m = m[-14:]
    if not m:
        return jsonify({'error': 'Message khaali hai.'}), 400
    system = SYS + '\n\nLIVE CONTEXT (from dashboard, JSON):\n' + json.dumps(d.get('context', {}), ensure_ascii=False)
    gk = get_key('gemini_api_key', 'GEMINI_API_KEY')
    ak = get_key('anthropic_api_key', 'ANTHROPIC_API_KEY')
    ok_ = get_key('openai_api_key', 'OPENAI_API_KEY')
    prov = resolve_provider()
    try:
        if prov == 'gemini':
            return _chat_gemini(gk, system, m)
        if prov == 'anthropic':
            return _chat_anthropic(ak, system, m)
        if prov in ('openai', 'ollama'):
            return _chat_openai_like(prov, ok_, system, m)
        return jsonify({'error': 'Unknown provider. config.json me gemini / anthropic / openai / ollama me se ek chunein.'}), 400
    except requests.Timeout:
        return jsonify({'error': 'AI ne time par jawab nahi diya (timeout). Dobara try karein.'}), 504
    except requests.RequestException as e:
        return jsonify({'error': 'Network problem: ' + str(e)}), 502
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/telegram', methods=['POST'])
def telegram():
    token = cfg_any('telegram_bot_token', 'TELEGRAM_BOT_TOKEN')
    chat_id = cfg_any('telegram_chat_id', 'TELEGRAM_CHAT_ID')
    if not key_ok(token) or not chat_id:
        return jsonify({'error': 'Telegram set nahi hai. config.json me telegram_bot_token aur telegram_chat_id daalein '
                                 '(@BotFather se bot token, @userinfobot se chat id), phir server restart karein.'}), 400
    d = request.get_json(silent=True) or {}
    text = str(d.get('text') or '').strip()
    if not text:
        return jsonify({'error': 'Message khaali hai.'}), 400
    if len(text) > 3800:
        text = text[:3790] + '\u2026'
    try:
        r = requests.post(f'https://api.telegram.org/bot{token}/sendMessage',
                          json={'chat_id': chat_id, 'text': text, 'disable_web_page_preview': True},
                          timeout=12)
        j = r.json()
    except Exception as e:
        return jsonify({'error': 'Telegram network problem: ' + str(e)}), 502
    if not j.get('ok'):
        return jsonify({'error': 'Telegram: ' + str(j.get('description') or 'send fail')}), 502
    return jsonify({'ok': True})


def lan_ip():
    """Best-effort local network IP of this PC (for phone access)."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('8.8.8.8', 80))
        return s.getsockname()[0]
    except Exception:
        return '127.0.0.1'
    finally:
        s.close()


if __name__ == '__main__':
    try:
        port = int(os.environ.get('PORT') or CFG.get('port') or 5000)
    except ValueError:
        port = 5000
    host = (os.environ.get('HOST') or cfg_str('host') or '127.0.0.1').strip()
    print(f'Trading Command Deck -> http://127.0.0.1:{port}')
    if host not in ('127.0.0.1', 'localhost'):
        print(f'Mobile / same Wi-Fi -> http://{lan_ip()}:{port}')
        print('Sirf apne trusted Wi-Fi par use karein (koi login nahi hai).')
    app.run(host=host, port=port, debug=False, use_reloader=False)
