"""Trading Command Deck - local server.

Run:  python server.py   (ya run.bat par double-click)
Opens: http://127.0.0.1:5000
"""
import base64
import hashlib
import hmac
import html
import json
import os
import re
import socket
import struct
import subprocess
import threading
import time
import uuid
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import quote

import pandas as pd
import requests
import yfinance as yf
from flask import Flask, jsonify, request, send_from_directory

import brain

BASE = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__)
# Video -> Text uploads (local only): allow badi video files
app.config['MAX_CONTENT_LENGTH'] = 8 * 1024 * 1024 * 1024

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
DTF = {'5m': ('5m', 300), '15m': ('15m', 900), '30m': ('30m', 1800), '1h': ('1h', 3600),
       '4h': ('4h', 14400), '1d': ('1d', 86400)}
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
CANDLE_TTL = {'delta': 20, 'fx': 60, 'in': 30, 'angel': 30}

# ---------------------------------------------------------------------------
# Angel One SmartAPI (live NSE/BSE data + order placement ready)
# Config: config.json me angel_api_key, angel_client_id, angel_password, angel_totp daalein
# ---------------------------------------------------------------------------
ANGEL = {
    'base': 'https://apiconnect.angelone.in',
    'api_key': get_key('angel_api_key', 'ANGEL_API_KEY'),
    'client_id': get_key('angel_client_id', 'ANGEL_CLIENT_ID'),
    'password': get_key('angel_password', 'ANGEL_PASSWORD'),
    'totp_secret': get_key('angel_totp', 'ANGEL_TOTP'),
    'token': None,
    'token_expiry': 0,
    'symbol_tokens': {},   # 'SYMBOL:EXCHANGE' -> token string
}
ANGEL_LOGIN_DONE = False

# Angel One interval names
ANGEL_INTERVAL = {
    '1m': 'ONE_MINUTE',
    '5m': 'FIVE_MINUTE',
    '15m': 'FIFTEEN_MINUTE',
    '30m': 'THIRTY_MINUTE',
    '1h': 'ONE_HOUR',
    '4h': 'FOUR_HOUR',
    '1d': 'ONE_DAY',
}

# Common NSE equity symbol -> Angel One symbol token (fallback cache, may change)
ANGEL_TOKENS_FALLBACK = {
    'NIFTY 50': ('25', 'NSE'), 'BANK NIFTY': ('26', 'NSE'), 'SENSEX': ('1', 'BSE'),
    'RELIANCE': ('2885', 'NSE'), 'TCS': ('11536', 'NSE'), 'HDFC BANK': ('1333', 'NSE'),
    'INFY': ('1594', 'NSE'), 'ICICI BANK': ('4963', 'NSE'), 'SBIN': ('7727', 'NSE'),
    'ITC': ('16603', 'NSE'),
}

def _angel_totp(secret):
    """TOTP code using only stdlib (base32 secret -> 6-digit code).
    Accepts raw base32 secret OR otpauth URL containing ?secret=..."""
    try:
        secret = (secret or '').strip()
        # If it's an otpauth URL, extract the secret query param
        if 'secret=' in secret:
            import urllib.parse as _urlparse
            parsed = _urlparse.urlparse(secret)
            qs = _urlparse.parse_qs(parsed.query)
            secret = (qs.get('secret', [''])[0] or '').strip()
        secret = secret.upper()
        missing = len(secret) % 8
        if missing:
            secret += '=' * (8 - missing)
        key = base64.b32decode(secret)
        counter = struct.pack('>Q', int(time.time()) // 30)
        h = hmac.new(key, counter, hashlib.sha1).digest()
        offset = h[-1] & 0x0F
        truncated = ((h[offset] & 0x7F) << 24 | (h[offset + 1] & 0xFF) << 16 |
                     (h[offset + 2] & 0xFF) << 8 | (h[offset + 3] & 0xFF))
        return f'{truncated % 1000000:06d}'
    except Exception as e:
        print('Angel TOTP error:', e)
        return ''


def _angel_headers(jwt, content_type='application/json'):
    return {
        'Authorization': 'Bearer ' + jwt,
        'Content-Type': content_type,
        'Accept': 'application/json',
        'X-UserType': 'USER',
        'X-SourceID': 'WEB',
        'X-ClientLocalIP': '127.0.0.1',
        'X-ClientPublicIP': lan_ip(),
        'X-MACAddress': '00-00-00-00-00-00',
        'X-PrivateKey': ANGEL['api_key'] or '',
    }


def angel_login():
    """Angel One SmartAPI login -> cache JWT token."""
    global ANGEL_LOGIN_DONE
    if not ANGEL['api_key'] or not ANGEL['client_id'] or not ANGEL['password']:
        return None
    now = time.time()
    if ANGEL['token'] and now < ANGEL['token_expiry'] - 60:
        return ANGEL['token']
    try:
        payload = {'clientcode': ANGEL['client_id'], 'password': ANGEL['password']}
        if ANGEL['totp_secret']:
            payload['totp'] = _angel_totp(ANGEL['totp_secret'])
        r = requests.post(ANGEL['base'] + '/rest/auth/angelbroking/user/v1/loginByPassword',
                          json=payload,
                          headers={'Content-Type': 'application/json', 'Accept': 'application/json',
                                   'X-PrivateKey': ANGEL['api_key'] or '',
                                   'X-UserType': 'USER', 'X-SourceID': 'WEB',
                                   'X-ClientLocalIP': '127.0.0.1',
                                   'X-ClientPublicIP': lan_ip(),
                                   'X-MACAddress': '00-00-00-00-00-00'},
                          timeout=20)
        j = r.json()
        if j.get('status') and j.get('data'):
            tok = j['data'].get('jwtToken') or j['data'].get('access_token')
            if tok:
                ANGEL['token'] = tok
                ANGEL['token_expiry'] = now + 22 * 3600
                ANGEL_LOGIN_DONE = True
                print('Angel One SmartAPI login successful')
                return tok
        print('Angel One login failed:', j.get('message') or j)
        return None
    except Exception as e:
        print('Angel One login error:', e)
        return None


def angel_symbol_token(symbol, exchange='NSE'):
    """Trading symbol -> Angel One symbol token (cached). Falls back to hardcoded map."""
    key = f'{symbol}:{exchange}'
    if key in ANGEL['symbol_tokens']:
        return ANGEL['symbol_tokens'][key]
    # fallback hardcoded
    if symbol in ANGEL_TOKENS_FALLBACK:
        tok, ex = ANGEL_TOKENS_FALLBACK[symbol]
        if ex == exchange:
            ANGEL['symbol_tokens'][key] = tok
            return tok
    jwt = angel_login()
    if not jwt:
        return None
    try:
        r = requests.get(ANGEL['base'] + '/rest/secure/angelbroking/market/v1/searchScrip',
                         params={'exchange': exchange, 'searchscrip': symbol},
                         headers=_angel_headers(jwt), timeout=15)
        j = r.json()
        if j.get('status') and j.get('data'):
            for item in j['data']:
                if (item.get('symbol') == symbol or item.get('trading_symbol') == symbol
                        or item.get('name') == symbol):
                    tok = item.get('token') or item.get('symboltoken')
                    if tok:
                        ANGEL['symbol_tokens'][key] = str(tok)
                        return str(tok)
            if j['data']:
                tok = j['data'][0].get('token') or j['data'][0].get('symboltoken')
                if tok:
                    ANGEL['symbol_tokens'][key] = str(tok)
                    return str(tok)
    except Exception as e:
        print('Angel search scrip error:', e)
    return None


def angel_get_candles(symbol, tf, lim):
    """Angel One historical candles -> [[ms, o, h, l, c, v], ...]"""
    jwt = angel_login()
    if not jwt:
        raise Exception('Angel One login nahi hua — config.json me API keys check karein')
    tok = angel_symbol_token(symbol, 'NSE')
    exch = 'NSE'
    if not tok:
        tok = angel_symbol_token(symbol, 'BSE')
        exch = 'BSE' if tok else 'NSE'
    if not tok:
        if symbol in ANGEL_TOKENS_FALLBACK:
            tok, exch = ANGEL_TOKENS_FALLBACK[symbol]
        else:
            raise Exception(f'{symbol} ka Angel One symbol token nahi mila')
    interval = ANGEL_INTERVAL.get(tf, 'ONE_HOUR')
    now = datetime.now()
    if tf == '1m':
        from_dt = now - timedelta(days=1)
    elif tf in ('5m', '15m', '30m'):
        from_dt = now - timedelta(days=5)
    elif tf == '1h':
        from_dt = now - timedelta(days=30)
    elif tf == '4h':
        from_dt = now - timedelta(days=90)
    else:
        from_dt = now - timedelta(days=365)
    fmt = '%Y-%m-%d %H:%M'
    payload = {
        'exchange': exch,
        'symboltoken': tok,
        'interval': interval,
        'fromdate': from_dt.strftime(fmt),
        'todate': now.strftime(fmt),
    }
    r = requests.get(ANGEL['base'] + '/rest/secure/angelbroking/market/v1/candle',
                     params=payload, headers=_angel_headers(jwt), timeout=20)
    j = r.json()
    if not j.get('status'):
        raise Exception('Angel One candle error: ' + str(j.get('message') or j))
    rows = j.get('data') or []
    data = []
    for c in rows:
        try:
            ts = c[0]
            if isinstance(ts, (int, float)):
                ms = int(ts)
            else:
                ms = int(datetime.strptime(str(ts), fmt).timestamp() * 1000)
            data.append([ms, float(c[1]), float(c[2]), float(c[3]), float(c[4]),
                         float(c[5] or 0)])
        except Exception:
            continue
    data.sort(key=lambda x: x[0])
    return data[-lim:]


def angel_get_quote(symbol, exchange='NSE'):
    """Angel One live quote -> {p, ch, chp} or None."""
    jwt = angel_login()
    if not jwt:
        return None
    tok = angel_symbol_token(symbol, exchange)
    if not tok:
        return None
    try:
        r = requests.get(ANGEL['base'] + '/rest/secure/angelbroking/market/v1/quote',
                         params={'mode': 'CMP', 'exchangeTokens': f'{exchange}:{tok}'},
                         headers=_angel_headers(jwt), timeout=15)
        j = r.json()
        if j.get('status') and j.get('data'):
            for item in j['data']:
                if str(item.get('symboltoken')) == str(tok):
                    return {'p': float(item.get('ltp') or 0),
                            'ch': float(item.get('net_change') or 0),
                            'chp': float(item.get('percent_change') or 0)}
    except Exception as e:
        print('Angel quote error:', e)
    return None


def refresh_angel_prices():
    """Angel One live prices for India symbols. Cached ~30s."""
    now = time.time()
    if now - PRICE_CACHE.get('at', 0) <= 30 and PRICE_CACHE.get('ad'):
        return
    if not (ANGEL['api_key'] and ANGEL['client_id'] and ANGEL['password']):
        PRICE_CACHE['at'] = now
        return
    jwt = angel_login()
    if not jwt:
        PRICE_CACHE['at'] = now
        return
    out = {}
    for name in INDIA:
        q = angel_get_quote(name, 'NSE')
        if q and q['p']:
            out[name] = {'p': q['p'], 'ch': q.get('chp', 0)}
    PRICE_CACHE['ad'] = out
    PRICE_CACHE['at'] = now


PRICE_CACHE = {'t': 0, 'd': {}, 'ft': 0, 'fd': {}, 'it': 0, 'id': {}, 'funding': {},
               'at': 0, 'ad': {}}
MISC_CACHE = {'gm': None}


def _delta_headers():
    return {'User-Agent': UA['User-Agent'], 'Accept': 'application/json'}


@app.route('/')
def index():
    return send_from_directory(BASE, 'index.html')


# only these front-end assets are ever served (config.json etc. stay private)
ASSETS = ('style.css', 'core.js', 'app.js', 'desk.js', 'market.js', 'scanner.js', 'portfolio.js',
          'chart.js', 'chat.js', 'guide.js', 'globe.js', 'brain.js', 'playbook.js', 'tradeplan.js',
          'orderflow.js', 'boot.js')


@app.route('/<any(' + ', '.join("'%s'" % a for a in ASSETS) + '):name>')
def assets(name):
    return send_from_directory(BASE, name)


# GoCharting SDK chart apne IBM Plex Mono fonts root se maangta hai (ibm-plex-mono/...);
# wo files local rakhi hain taaki 404/console error na aaye aur offline bhi chale.
@app.route('/ibm-plex-mono/<path:name>')
def gc_fonts(name):
    return send_from_directory(os.path.join(BASE, 'fonts', 'ibm-plex-mono'), name, max_age=604800)


@app.errorhandler(413)
def too_large(e):
    return jsonify({'error': 'File bahut badi hai (max 8 GB). Chhoti file ya audio-only version try karein.'}), 413


# ---------------------------------------------------------------------------
# Video / Audio -> Text  (local faster-whisper, .venv-transcribe)
# ---------------------------------------------------------------------------
TRANS_PY = os.path.join(BASE, '.venv-transcribe', 'Scripts', 'python.exe')
TRANS_WORKER = os.path.join(BASE, 'transcribe_worker.py')
TRANS_MODEL_DIR = os.path.join(BASE, '.whisper-models')
TRANS_JOBS_DIR = os.path.join(BASE, 'transcribe_jobs')
TRANS_MODELS = ('small', 'medium', 'turbo')
TRANS_EXTS = ('.mp4', '.mkv', '.mov', '.webm', '.avi', '.m4v', '.ts', '.mts', '.mpg', '.mpeg', '.wmv', '.flv', '.3gp',
              '.mp3', '.wav', '.m4a', '.aac', '.ogg', '.oga', '.flac', '.opus', '.wma', '.amr')
TRANS_JOBS = {}
TRANS_LOCK = threading.Lock()


def _trans_tail(path, limit=600):
    try:
        with open(path, 'rb') as f:
            return f.read().decode('utf-8', 'replace').strip()[-limit:]
    except Exception:
        return ''


def _trans_state(job):
    # Worker state.json ko atomically replace karta hai; Windows par file
    # replace ke waqt read adhoori/empty ho sakti hai ? thoda retry karein.
    for attempt in range(4):
        try:
            with open(job['state_path'], encoding='utf-8') as f:
                st = json.load(f)
            if isinstance(st, dict):
                return st
        except FileNotFoundError:
            return {}
        except Exception:
            pass
        time.sleep(0.03 * (attempt + 1))
    return {}


@app.route('/transcribe')
def transcribe_page():
    return send_from_directory(BASE, 'transcribe.html')


@app.route('/api/transcribe/info')
def transcribe_info():
    ready = os.path.exists(TRANS_PY) and os.path.exists(TRANS_WORKER)
    return jsonify({'ok': True, 'ready': ready, 'models': list(TRANS_MODELS),
                    'engine': 'faster-whisper (local)' if ready else None})


@app.route('/api/transcribe', methods=['POST'])
def transcribe_start():
    if not (os.path.exists(TRANS_PY) and os.path.exists(TRANS_WORKER)):
        return jsonify({'error': 'Transcription engine setup nahi hai (.venv-transcribe missing).'}), 503
    f = request.files.get('file')
    if f is None or not (f.filename or '').strip():
        return jsonify({'error': 'Koi video/audio file nahi mili.'}), 400
    orig = os.path.basename(f.filename)
    ext = os.path.splitext(orig)[1].lower()
    if ext not in TRANS_EXTS:
        return jsonify({'error': 'Ye file type support nahi hai. Video (mp4, mkv, mov, webm) ya audio (mp3, wav, m4a) daalein.'}), 400
    model = (request.form.get('model') or 'medium').strip().lower()
    if model not in TRANS_MODELS:
        model = 'medium'
    language = (request.form.get('language') or 'auto').strip().lower()
    if language not in ('auto', 'hi', 'en'):
        language = 'auto'
    job_id = uuid.uuid4().hex[:12]
    jdir = os.path.join(TRANS_JOBS_DIR, job_id)
    os.makedirs(jdir, exist_ok=True)
    in_path = os.path.join(jdir, 'input' + ext)
    try:
        f.save(in_path)
    except Exception as e:
        return jsonify({'error': 'File save nahi ho payi: ' + str(e)}), 500
    size = os.path.getsize(in_path) if os.path.exists(in_path) else 0
    if size <= 0:
        return jsonify({'error': 'File khaali hai.'}), 400
    state_path = os.path.join(jdir, 'state.json')
    txt_path = os.path.join(jdir, 'transcript.txt')
    err_path = os.path.join(jdir, 'stderr.log')
    cmd = [TRANS_PY, TRANS_WORKER, '--input', in_path, '--out', state_path, '--txt', txt_path,
           '--model', model, '--language', language, '--model-dir', TRANS_MODEL_DIR, '--device', 'auto']
    flags = subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0
    try:
        errf = open(err_path, 'wb')
        proc = subprocess.Popen(cmd, cwd=BASE, stdout=errf, stderr=subprocess.STDOUT, creationflags=flags)
        errf.close()
    except Exception as e:
        return jsonify({'error': 'Transcription shuru nahi ho payi: ' + str(e)}), 500
    job = {'job_id': job_id, 'dir': jdir, 'input': in_path, 'state_path': state_path, 'txt_path': txt_path,
           'stderr_path': err_path, 'proc': proc, 'filename': orig, 'model': model, 'started': time.time(),
           'cancelled': False, 'size': size}
    with TRANS_LOCK:
        TRANS_JOBS[job_id] = job
    print('[transcribe] start %s %s (%.1f MB) model=%s lang=%s' % (job_id, orig, size / 1048576.0, model, language))
    return jsonify({'ok': True, 'job_id': job_id, 'filename': orig, 'size': size})


@app.route('/api/transcribe/status/<job_id>')
def transcribe_status(job_id):
    with TRANS_LOCK:
        job = TRANS_JOBS.get(job_id)
    if not job:
        return jsonify({'error': 'Job nahi mila (server restart hua ho sakta hai).'}), 404
    st = _trans_state(job)
    status = st.get('status') or 'loading'
    error = st.get('error')
    rc = job['proc'].poll()
    if rc is not None and status not in ('done', 'error'):
        if job.get('cancelled'):
            status = 'cancelled'
            error = 'Cancel kar diya gaya.'
        else:
            status = 'error'
            tail = _trans_tail(job['stderr_path'])
            error = ('Transcription process band ho gaya (code %s).' % rc) + ((' ' + tail) if tail else '')
    if status == 'error' and not error:
        error = _trans_tail(job['stderr_path']) or 'Transcription fail ho gayi.'
    if status in ('done', 'error'):
        # Kaam khatam/ fail hote hi bhaari upload delete karo (local disk saaf rakhein).
        try:
            if os.path.exists(job['input']):
                os.remove(job['input'])
        except Exception:
            pass
    if status == 'done':
        save_text = None
        with TRANS_LOCK:
            if not job.get('brain_saved'):
                job['brain_saved'] = True
                try:
                    txt = ''
                    if os.path.exists(job['txt_path']):
                        with open(job['txt_path'], encoding='utf-8') as f:
                            txt = f.read()
                    if not txt.strip():
                        txt = '\n'.join(str(s.get('text', '')) for s in (st.get('segments') or []))
                    if txt.strip():
                        save_text = txt
                except Exception as e:
                    print('[brain] transcript read error:', e)
        if save_text:
            try:
                doc = brain.add_knowledge(title=job['filename'], text=save_text, source='video', tags='video transcript')
                print('[brain] transcript saved to knowledge:', job['filename'], 'chunks=', doc.get('chunks'))
            except Exception as e:
                print('[brain] transcript save error:', e)
    return jsonify({
        'ok': True, 'job_id': job_id, 'status': status,
        'progress': st.get('progress', 0), 'segments': st.get('segments', []),
        'language': st.get('language'), 'language_probability': st.get('language_probability'),
        'duration': st.get('duration', 0), 'message': st.get('message', ''),
        'error': error, 'filename': job['filename'], 'model': job['model'],
        'elapsed': round(time.time() - job['started'], 1),
        'brain_saved': bool(job.get('brain_saved')),
    })


@app.route('/api/transcribe/cancel/<job_id>', methods=['POST'])
def transcribe_cancel(job_id):
    with TRANS_LOCK:
        job = TRANS_JOBS.get(job_id)
    if not job:
        return jsonify({'error': 'Job nahi mila.'}), 404
    job['cancelled'] = True
    p = job['proc']
    if p.poll() is None:
        try:
            p.terminate()
            try:
                p.wait(timeout=3)
            except Exception:
                p.kill()
        except Exception:
            pass
    try:
        if os.path.exists(job['input']):
            os.remove(job['input'])
    except Exception:
        pass
    return jsonify({'ok': True})


@app.route('/api/transcribe/download/<job_id>')
def transcribe_download(job_id):
    with TRANS_LOCK:
        job = TRANS_JOBS.get(job_id)
    if not job:
        return jsonify({'error': 'Job nahi mila.'}), 404
    st = _trans_state(job)
    if st.get('status') != 'done':
        return jsonify({'error': 'Transcript abhi taiyaar nahi hai.'}), 400
    segs = st.get('segments') or []
    with_ts = request.args.get('timestamps', '0') in ('1', 'true', 'yes')

    def _fmt(sec):
        sec = int(max(0, float(sec or 0)))
        return '%02d:%02d:%02d' % (sec // 3600, (sec % 3600) // 60, sec % 60)

    if with_ts:
        text = '\n'.join('[%s] %s' % (_fmt(s.get('start', 0)), s.get('text', '')) for s in segs)
    else:
        text = '\n'.join(str(s.get('text', '')) for s in segs)
    text = text + ('\n' if text else '')
    name = (os.path.splitext(job['filename'])[0] or 'transcript') + '.txt'
    resp = app.response_class(text, mimetype='text/plain; charset=utf-8')
    resp.headers['Content-Disposition'] = "attachment; filename=\"transcript.txt\"; filename*=UTF-8''" + quote(name)
    return resp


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
    if src not in ('delta', 'fx', 'in', 'angel'):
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
    if src == 'angel' and sym not in INDIA:
        return jsonify({'error': f'{sym} Angel One ke liye India symbol chunein (NIFTY 50, BANK NIFTY, SENSEX, RELIANCE etc.)'}), 400
    if src == 'angel' and tf not in INDIA_TF:
        return jsonify({'error': 'Angel One timeframe galat hai (5m, 15m, 30m, 1h, 4h, 1d me se ek)'}), 400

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
        elif src == 'angel':
            try:
                data = angel_get_candles(sym, tf, lim)
            except Exception as e:
                raise Exception('Angel One candles nahi aaye: ' + str(e))
            if not data:
                raise Exception('Angel One se candles khaali aayi')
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


PRICE_REFRESH_COND = threading.Condition()
PRICE_REFRESHING = set()


def _run_price_fetch(key, fn):
    try:
        fn()
    except Exception as e:
        print(key, 'prices error:', e)
    finally:
        with PRICE_REFRESH_COND:
            PRICE_REFRESHING.discard(key)
            PRICE_REFRESH_COND.notify_all()


def _refresh_price_feed(key, ttl, time_key, cache_key, fn):
    """Return cached prices immediately; refresh stale feeds in background.

    First ever fetch (empty cache) blocks only until that feed has data;
    /api/prices runs all feeds in parallel so cold start is not sequential.
    Agar koi aur request pehle se fetch kar rahi hai aur cache khaali hai to
    uske complete hone tak wait karo (empty response na jaye).
    """
    if time.time() - PRICE_CACHE.get(time_key, 0) <= ttl:
        return
    with PRICE_REFRESH_COND:
        if key in PRICE_REFRESHING:
            if PRICE_CACHE.get(cache_key):
                return
            # Kisi aur feed ka notify bhi isi condition par aata hai ? apni
            # feed khatam hone (ya timeout) tak loop me wait karo.
            deadline = time.time() + 8.0
            while key in PRICE_REFRESHING and not PRICE_CACHE.get(cache_key):
                remaining = deadline - time.time()
                if remaining <= 0:
                    break
                PRICE_REFRESH_COND.wait(timeout=remaining)
            return
        PRICE_REFRESHING.add(key)
    if PRICE_CACHE.get(cache_key):
        # Stale cache hai: purana data turant do, naya background me aayega.
        threading.Thread(target=_run_price_fetch, args=(key, fn), daemon=True).start()
    else:
        _run_price_fetch(key, fn)


def _fetch_delta_prices():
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
                    'funding': float(t.get('funding_rate') or 0),
                    'oi': float(t.get('oi_value_usd') or 0),
                    'volume': float(t.get('turnover_usd') or 0),
                    'high': float(t.get('high') or p),
                    'low': float(t.get('low') or p),
                    'bid': float((t.get('quotes') or {}).get('best_bid') or 0) or None,
                    'ask': float((t.get('quotes') or {}).get('best_ask') or 0) or None,
                }
            except (TypeError, ValueError):
                pass
    finally:
        PRICE_CACHE['t'] = time.time()


def refresh_delta_prices():
    _refresh_price_feed('delta', 3, 't', 'd', _fetch_delta_prices)


def _fetch_fx_prices():
    try:
        tk = list(FX.values())
        last = yf.download(tk, period='5d', interval='5m', progress=False, auto_adjust=False)['Close'].ffill().iloc[-1]
        prev = yf.download(tk, period='5d', interval='1d', progress=False, auto_adjust=False)['Close'].dropna(how='all').iloc[-2]
        for n, t in FX.items():
            if pd.notna(last.get(t)) and pd.notna(prev.get(t)):
                PRICE_CACHE['fd'][n] = {'p': float(last[t]), 'ch': float((last[t] - prev[t]) / prev[t] * 100)}
    finally:
        PRICE_CACHE['ft'] = time.time()


def refresh_fx_prices():
    _refresh_price_feed('fx', 15, 'ft', 'fd', _fetch_fx_prices)


def _fetch_india_prices():
    try:
        tk = list(INDIA.values())
        last = yf.download(tk, period='5d', interval='5m', progress=False,
                           auto_adjust=False, threads=True)['Close'].ffill().iloc[-1]
        prev = yf.download(tk, period='10d', interval='1d', progress=False,
                           auto_adjust=False, threads=True)['Close'].dropna(how='all').iloc[-2]
        for n, t in INDIA.items():
            if pd.notna(last.get(t)) and pd.notna(prev.get(t)):
                PRICE_CACHE['id'][n] = {'p': float(last[t]), 'ch': float((last[t] - prev[t]) / prev[t] * 100)}
    finally:
        PRICE_CACHE['it'] = time.time()


def refresh_india_prices():
    _refresh_price_feed('in', 30, 'it', 'id', _fetch_india_prices)


def _fetch_angel_prices():
    try:
        if not (ANGEL['api_key'] and ANGEL['client_id'] and ANGEL['password']):
            return
        jwt = angel_login()
        if not jwt:
            return
        out = {}
        for name in INDIA:
            q = angel_get_quote(name, 'NSE')
            if q and q['p']:
                out[name] = {'p': q['p'], 'ch': q.get('chp', 0)}
        PRICE_CACHE['ad'] = out
    finally:
        PRICE_CACHE['at'] = time.time()


def refresh_angel_prices():
    _refresh_price_feed('angel', 30, 'at', 'ad', _fetch_angel_prices)


@app.route('/api/prices')
def prices():
    feeds = [refresh_delta_prices, refresh_fx_prices, refresh_india_prices, refresh_angel_prices]
    with ThreadPoolExecutor(max_workers=len(feeds)) as ex:
        list(ex.map(lambda f: f(), feeds))
    return jsonify({**PRICE_CACHE['d'], **PRICE_CACHE['fd'], **PRICE_CACHE['id'],
                    **PRICE_CACHE['ad']})


@app.route('/api/funding')
def funding():
    refresh_delta_prices()
    return jsonify(PRICE_CACHE['funding'])


@app.route('/api/angel-check')
def angel_status():
    """Angel One config/login status for the frontend."""
    configured = bool(ANGEL['api_key'] and ANGEL['client_id'] and ANGEL['password'])
    logged_in = ANGEL_LOGIN_DONE and bool(ANGEL['token'])
    hint = ''
    if not configured:
        hint = 'config.json me angel_api_key, angel_client_id, angel_password (aur angel_totp) daalein, phir server restart karein.'
    elif not logged_in:
        hint = 'API keys set hain lekin login nahi hua — /api/prices call karne par auto-login hoga.'
    else:
        hint = 'Angel One SmartAPI taiyar hai.'
    return jsonify({'configured': configured, 'logged_in': logged_in,
                    'hint': hint, 'symbols': list(INDIA.keys())})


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
    force = str(request.args.get('force', '')).lower() in ('1', 'true', 'yes')
    now = time.time()
    if not NEWS_CACHE['items'] or force or now - NEWS_CACHE['t'] > NEWS_TTL:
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
# AI news summary (Hinglish: news kya hai + market par kya asar ho sakta hai)
# ---------------------------------------------------------------------------
NEWS_AI_CACHE = {}
NEWS_AI_MAX = 80
NEWS_AI_SYS = (
    "You are a market-news explainer for an Indian retail trader's dashboard. You will get ONE news item as JSON "
    "(headline, source, category, published, excerpt, link).\n"
    "Explain it in simple Hinglish - Hindi written in Roman script mixed with normal English trading terms, "
    "the way Indian traders talk (e.g. 'Nifty par pressure ban sakta hai', 'rate cut se banking stocks ko support milega').\n"
    "Rules:\n"
    "- Use ONLY facts present in the given item. Never invent numbers, levels, dates, prices, quotes or events.\n"
    "- If the excerpt is missing or vague, say clearly that the assessment is based on the headline and details should be "
    "confirmed from the original article.\n"
    "- Do not give buy/sell calls or target prices. Talk about likely market impact, which sectors/assets may react, risks, "
    "and what to watch.\n"
    "- Reply with ONLY one valid JSON object (no markdown, no code fences, no extra text) with exactly these keys:\n"
    '  "headline": short Hinglish headline (max 12 words),\n'
    '  "what": 2-4 simple sentences on what happened / what the news says,\n'
    '  "impact": 2-4 sentences on how it may affect the market - Indian indices (Nifty 50, Bank Nifty, Sensex), sectors/stocks, '
    'crypto, forex, gold/commodities as relevant; short-term vs positional view,\n'
    '  "bias": one word - "bullish", "bearish", "neutral" or "volatile" (overall market bias from this news),\n'
    '  "assets": array of 2-5 affected markets/sectors/assets as short strings (e.g. "Nifty 50", "Banking", "Crude oil", "Bitcoin"),\n'
    '  "watch": 1-2 sentences on what a trader should watch or be careful about (no buy/sell advice),\n'
    '  "note": one short line disclaimer in Hinglish.\n'
)


def _news_key(link, title):
    return hashlib.sha1(((link or '') + '|' + (title or '')).encode('utf-8', 'ignore')).hexdigest()[:24]


def _ai_complete(system, user_text):
    """Single-turn AI reply using the configured provider. Returns (text, error, status)."""
    prov = resolve_provider()
    gk = get_key('gemini_api_key', 'GEMINI_API_KEY')
    dk = get_key('deepseek_api_key', 'DEEPSEEK_API_KEY')
    ak = get_key('anthropic_api_key', 'ANTHROPIC_API_KEY')
    ok_ = get_key('openai_api_key', 'OPENAI_API_KEY')
    m = [{'role': 'user', 'content': user_text}]
    try:
        if prov == 'gemini':
            r = _chat_gemini(gk, system, m)
        elif prov == 'deepseek':
            r = _chat_deepseek(dk, system, m)
        elif prov == 'anthropic':
            r = _chat_anthropic(ak, system, m)
        elif prov in ('openai', 'ollama'):
            r = _chat_openai_like(prov, ok_, system, m)
        else:
            return None, 'Unknown AI provider. config.json me gemini / deepseek / anthropic / openai / ollama me se ek chunein.', 400
    except requests.Timeout:
        return None, 'AI ne time par jawab nahi diya (timeout). Dobara try karein.', 504
    except requests.RequestException as e:
        return None, 'Network problem: ' + str(e), 502
    except Exception as e:
        return None, str(e), 500
    if isinstance(r, tuple):
        resp, code = r[0], r[1]
    else:
        resp, code = r, 200
    data = resp.get_json(silent=True) or {}
    if code != 200 or not data.get('reply'):
        return None, data.get('error') or 'AI se jawab nahi mila.', code if code != 200 else 500
    return data['reply'], None, 200


def _ai_clean(v, limit):
    return re.sub(r'\s+', ' ', str(v or '')).strip()[:limit].rstrip()


def _parse_news_ai(text):
    raw = (text or '').strip()
    if not raw:
        return None
    s = raw
    if s.startswith('```'):
        s = re.sub(r'^```[A-Za-z]*\s*', '', s)
        s = re.sub(r'\s*```\s*$', '', s)
    obj = None
    a, b = s.find('{'), s.rfind('}')
    if a != -1 and b > a:
        cand = s[a:b + 1]
        for attempt in (cand, re.sub(r',\s*([}\]])', r'\1', cand)):
            try:
                obj = json.loads(attempt)
                break
            except Exception:
                obj = None
    if not isinstance(obj, dict):
        return {'headline': '', 'what': _ai_clean(raw, 1500), 'impact': '', 'bias': 'neutral',
                'assets': [], 'watch': '', 'note': '', 'fallback': True}

    def txt(k, limit):
        v = obj.get(k)
        if isinstance(v, list):
            v = ' '.join(str(x) for x in v)
        return _ai_clean(v, limit)

    def arr(k, limit=6):
        v = obj.get(k)
        if isinstance(v, str):
            v = [x.strip() for x in re.split(r'[,\n]', v) if x.strip()]
        if not isinstance(v, list):
            return []
        return [_ai_clean(x, 46) for x in v[:limit] if str(x).strip()]

    bias_raw = str(obj.get('bias') or '').lower()
    if 'volat' in bias_raw or 'mixed' in bias_raw:
        bias = 'volatile'
    elif 'bull' in bias_raw or 'positive' in bias_raw:
        bias = 'bullish'
    elif 'bear' in bias_raw or 'negative' in bias_raw:
        bias = 'bearish'
    else:
        bias = 'neutral'
    return {
        'headline': txt('headline', 150),
        'what': txt('what', 950),
        'impact': txt('impact', 950),
        'bias': bias,
        'assets': arr('assets'),
        'watch': txt('watch', 450),
        'note': txt('note', 220),
    }


@app.route('/api/news/summary', methods=['POST'])
def news_summary():
    d = request.get_json(silent=True) or {}
    title = _clean_text(str(d.get('title') or ''), 300)
    link = str(d.get('link') or '').strip()[:700]
    if not link.startswith(('http://', 'https://')):
        link = ''
    if not title:
        return jsonify({'error': 'News item adhura hai (title nahi mila).'}), 400
    src = _clean_text(str(d.get('src') or ''), 60)
    cat = 'crypto' if str(d.get('cat') or '') == 'crypto' else 'markets'
    excerpt = _clean_text(str(d.get('summary') or ''), 450)
    try:
        ts = int(d.get('ts') or 0)
    except (TypeError, ValueError):
        ts = 0
    when = datetime.fromtimestamp(ts, timezone.utc).strftime('%Y-%m-%d %H:%M UTC') if ts > 0 else ''
    force = d.get('force') is True or str(d.get('force')).lower() in ('1', 'true', 'yes')
    key = _news_key(link, title)
    if not force and key in NEWS_AI_CACHE:
        out = dict(NEWS_AI_CACHE[key])
        out['cached'] = True
        return jsonify(out)
    item_json = json.dumps({
        'headline': title, 'source': src, 'category': cat, 'published': when,
        'excerpt': excerpt or '(no excerpt available - headline only)', 'link': link,
    }, ensure_ascii=False)
    text, err, code = _ai_complete(NEWS_AI_SYS, 'NEWS ITEM (JSON):\n' + item_json)
    if err:
        return jsonify({'error': err}), code
    parsed = _parse_news_ai(text)
    if not parsed or not (parsed.get('what') or parsed.get('headline')):
        return jsonify({'error': 'AI ka jawab samajh nahi aaya. Dobara try karein.'}), 502
    parsed.update({'title': title, 'link': link, 'src': src, 'cat': cat, 'ts': ts})
    NEWS_AI_CACHE[key] = parsed
    while len(NEWS_AI_CACHE) > NEWS_AI_MAX:
        NEWS_AI_CACHE.pop(next(iter(NEWS_AI_CACHE)))
    out = dict(parsed)
    out['cached'] = False
    return jsonify(out)


# ---------------------------------------------------------------------------
# AI Brain: persistent memory (signals + outcomes + knowledge base)
# ---------------------------------------------------------------------------
_BRAIN_EVAL = {'running': False, 'last': 0.0}
_BRAIN_EVAL_LOCK = threading.Lock()


def _local_port():
    try:
        return int(os.environ.get('PORT') or CFG.get('port') or 5000)
    except (TypeError, ValueError):
        return 5000


def _brain_fetch_candles(src, sym, tf, lim):
    r = requests.get('http://127.0.0.1:%d/api/candles' % _local_port(),
                     params={'src': src, 'sym': sym, 'tf': tf, 'limit': lim}, timeout=25)
    try:
        j = r.json()
    except Exception:
        j = {}
    if r.status_code != 200 or not isinstance(j, list):
        msg = j.get('error') if isinstance(j, dict) else None
        raise Exception(msg or ('candles HTTP %s' % r.status_code))
    return j


def _brain_eval_worker():
    try:
        res = brain.evaluate_pending(_brain_fetch_candles, limit=12)
        if res.get('evaluated'):
            print('[brain] evaluated signals:', res.get('evaluated'))
        if res.get('errors'):
            print('[brain] eval errors:', res.get('errors')[:3])
    except Exception as e:
        print('[brain] eval error:', e)
    finally:
        with _BRAIN_EVAL_LOCK:
            _BRAIN_EVAL['running'] = False
            _BRAIN_EVAL['last'] = time.time()


def _brain_eval_async(force=False):
    with _BRAIN_EVAL_LOCK:
        if _BRAIN_EVAL['running']:
            return False
        if not force and time.time() - _BRAIN_EVAL['last'] < 90:
            return False
        _BRAIN_EVAL['running'] = True
    threading.Thread(target=_brain_eval_worker, daemon=True).start()
    return True


@app.route('/api/brain/signal', methods=['POST'])
def brain_signal():
    d = request.get_json(silent=True) or {}
    try:
        stored = brain.remember_signal(d)
    except Exception as e:
        print('[brain] remember_signal error:', e)
        stored = {'stored': False, 'reason': str(e)}
    try:
        ins = brain.signal_insight(
            sym=d.get('sym'), src=d.get('src'), tf=d.get('tf'), side=str(d.get('side') or '').upper(),
            score=d.get('score'), mtf_buy=d.get('mtf_buy'), mtf_sell=d.get('mtf_sell'),
            mtf_total=d.get('mtf_total'), price=d.get('price'))
    except Exception as e:
        print('[brain] insight error:', e)
        ins = {'error': str(e)}
    _brain_eval_async()
    return jsonify({'ok': True, 'stored': bool(stored.get('stored')),
                    'store_reason': stored.get('reason'), 'insight': ins})


@app.route('/api/brain/summary')
def brain_summary():
    _brain_eval_async()
    try:
        s = brain.summary()
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    s['ok'] = True
    s['evaluating'] = bool(_BRAIN_EVAL.get('running'))
    return jsonify(s)


@app.route('/api/brain/refresh', methods=['POST'])
def brain_refresh():
    try:
        res = brain.evaluate_pending(_brain_fetch_candles, limit=20)
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    s = brain.summary()
    s.update({'ok': True, 'eval': res})
    return jsonify(s)


@app.route('/api/brain/knowledge', methods=['POST'])
def brain_knowledge_add():
    d = request.get_json(silent=True) or {}
    title = str(d.get('title') or '').strip()
    tags = str(d.get('tags') or '').strip()
    text = str(d.get('text') or '')
    source = str(d.get('source') or 'note').strip()[:40] or 'note'
    if not text.strip():
        return jsonify({'error': 'Text khaali hai.'}), 400
    if len(text) > 2_500_000:
        return jsonify({'error': 'Text bahut bada hai (max 2.5 MB).'}), 400
    if not title:
        title = next((ln.strip()[:80] for ln in text.splitlines() if ln.strip()), 'Untitled note')
    try:
        r = brain.add_knowledge(title=title, text=text, source=source, tags=tags)
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    return jsonify({'ok': True, 'doc': r})


@app.route('/api/brain/knowledge/<int:doc_id>', methods=['DELETE'])
def brain_knowledge_delete(doc_id):
    try:
        ok = brain.delete_knowledge(doc_id)
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    if not ok:
        return jsonify({'error': 'Doc nahi mila.'}), 404
    return jsonify({'ok': True})


@app.route('/api/brain/knowledge/<int:doc_id>/toggle', methods=['POST'])
def brain_knowledge_toggle(doc_id):
    try:
        new = brain.toggle_knowledge(doc_id)
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    if new is None:
        return jsonify({'error': 'Doc nahi mila.'}), 404
    return jsonify({'ok': True, 'active': bool(new)})


@app.route('/api/brain/search')
def brain_search():
    q = request.args.get('q', '')
    try:
        limit = max(1, min(int(request.args.get('limit', 6)), 12))
    except ValueError:
        limit = 6
    try:
        res = brain.search_knowledge(q, limit=limit, max_chars=600)
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    return jsonify({'ok': True, 'results': res})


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
       "The dashboard has a Feature Assistant guide (header 'Features' button) that explains every feature and its live status; "
       "when the user asks what a feature does or what it is doing right now, use the 'featureGuide' context (catalogue + statuses). "
       "You are not a financial advisor and nothing is guaranteed. Never claim you can place orders.")


def resolve_provider():
    prov = cfg_str('provider').lower()
    if prov in ('gemini', 'deepseek', 'anthropic', 'openai', 'ollama'):
        return prov
    gk = get_key('gemini_api_key', 'GEMINI_API_KEY')
    dk = get_key('deepseek_api_key', 'DEEPSEEK_API_KEY')
    ak = get_key('anthropic_api_key', 'ANTHROPIC_API_KEY')
    ok_ = get_key('openai_api_key', 'OPENAI_API_KEY')
    if key_ok(gk):
        return 'gemini'
    if key_ok(dk):
        return 'deepseek'
    if key_ok(ak):
        return 'anthropic'
    if key_ok(ok_):
        return 'openai'
    return 'gemini'


# Gemini model selection + fallback:
# - sirf stable flash/flash-lite chat models try karo (omni, preview, image, tts, live, thinking etc. nahi)
# - order: config ka gemini_model -> last working model -> available flash-lite/flash models
# - ek model 404 / quota / 5xx de to agla model try hota hai (free tier me har model ki quota alag hoti hai)
GEMINI_PREF = (
    'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest',
    'gemini-2.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest',
    'gemini-2.5-flash',
)
GEMINI_SKIP_WORDS = (
    'preview', 'exp', 'image', 'tts', 'live', 'thinking', 'omni', 'audio',
    'embedding', 'embed', 'robotics', 'computer-use', 'lyria', 'transcribe',
    'deep-research', 'antigravity', 'gemma', 'veo', 'imagen',
)
GEMINI_MODEL_BAD = {}   # model -> timestamp tak skip karna hai


def _gemini_available(key):
    """Account me generateContent wale model names (6 ghante cache)."""
    now = time.time()
    lst = MISC_CACHE.get('gm_list')
    if lst and now - MISC_CACHE.get('gm_at', 0) < 6 * 3600:
        return lst
    try:
        r = requests.get('https://generativelanguage.googleapis.com/v1beta/models', params={'pageSize': 200},
                         headers={'x-goog-api-key': key}, timeout=20)
        j = r.json()
        if r.status_code != 200 or 'error' in j:
            raise Exception((j.get('error') or {}).get('message', 'Gemini model list error'))
        lst = []
        for m in j.get('models', []):
            if isinstance(m, dict) and 'generateContent' in m.get('supportedGenerationMethods', []):
                n = str(m.get('name') or '').split('/')[-1].strip()
                if n:
                    lst.append(n)
        MISC_CACHE['gm_list'] = lst
        MISC_CACHE['gm_at'] = now
        return lst
    except Exception:
        return MISC_CACHE.get('gm_list') or []


def _gemini_models(key):
    order, seen = [], set()

    def add(m):
        if not isinstance(m, str):
            return
        m = m.strip().split('/')[-1]
        if m and m not in seen:
            seen.add(m)
            order.append(m)

    pref = cfg_str('gemini_model')
    if pref:
        add(pref)
    add(MISC_CACHE.get('gm'))   # jo model last baar chala tha
    avail = _gemini_available(key)
    chat = [m for m in avail
            if 'flash' in m.lower() and not any(x in m.lower() for x in GEMINI_SKIP_WORDS)]
    for m in GEMINI_PREF:
        if m in chat:
            add(m)
    for m in sorted(chat, reverse=True):
        add(m)
    if not avail:
        for m in GEMINI_PREF:
            add(m)
    now = time.time()
    fresh = [m for m in order if GEMINI_MODEL_BAD.get(m, 0) <= now]
    return fresh or order


def gemini_model(key):
    models = _gemini_models(key)
    if not models:
        raise Exception('Gemini model nahi mila. config.json me "gemini_model" khud likhein '
                        '(jaise gemini-3.5-flash-lite).')
    return models[0]


def _gemini_retry_secs(j):
    try:
        for d in ((j.get('error') or {}).get('details') or []):
            if isinstance(d, dict) and d.get('retryDelay'):
                return int(float(str(d['retryDelay']).strip().rstrip('s')))
    except Exception:
        pass
    return 0


def _gemini_retry_wait(sec):
    if sec >= 3600:
        return f'{sec // 3600} ghante {(sec % 3600) // 60} minute baad'
    if sec >= 60:
        return f'{max(1, sec // 60)} minute baad'
    return f'{max(1, sec)} second baad'


def _gemini_fail_message(last):
    if not last:
        return 'Gemini se jawab nahi mila. Dobara try karein.'
    mdl = last.get('mdl') or 'Gemini'
    code = last.get('code') or 500
    if last.get('quota'):
        sec = last.get('retrySecs') or 0
        tail = f' {_gemini_retry_wait(sec)} reset hone par dobara try karein.' if sec else ' Thodi der baad dobara try karein.'
        return (f'Gemini ka free quota is waqt khatam hai (model: {mdl}).' + tail +
                ' Ya config.json me doosra gemini_model (jaise gemini-3.5-flash-lite) daal kar server restart karein.')
    if code == 404:
        return (f'Gemini model {mdl} is API key ke liye available nahi hai. '
                'config.json me gemini_model badal kar (jaise gemini-3.5-flash-lite) server restart karein.')
    if last.get('timeout'):
        return 'Gemini ne time par jawab nahi diya (timeout). Dobara try karein.'
    if last.get('network'):
        return 'Gemini network problem: internet check karein aur dobara try karein.'
    msg = re.sub(r'\s+', ' ', str(last.get('msg') or 'error')).strip()
    if len(msg) > 220:
        msg = msg[:217].rstrip() + '...'
    return f'Gemini ({mdl}): {msg}'


@app.route('/api/status')
def status():
    prov = resolve_provider()
    gk = get_key('gemini_api_key', 'GEMINI_API_KEY')
    dk = get_key('deepseek_api_key', 'DEEPSEEK_API_KEY')
    ak = get_key('anthropic_api_key', 'ANTHROPIC_API_KEY')
    ok_ = get_key('openai_api_key', 'OPENAI_API_KEY')
    if prov == 'gemini':
        ready, model = key_ok(gk), (cfg_str('gemini_model') or 'auto (Flash)')
        hint = 'Free key: aistudio.google.com/apikey -> config.json me gemini_api_key'
    elif prov == 'deepseek':
        ready = key_ok(dk)
        model = cfg_str('deepseek_model') or os.environ.get('DEEPSEEK_MODEL') or 'deepseek-flash'
        hint = 'platform.deepseek.com se API key le kar config.json me deepseek_api_key daalein'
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
    models = _gemini_models(gk)
    if not models:
        return jsonify({'error': 'Gemini model nahi mila. config.json me "gemini_model" (jaise gemini-3.5-flash-lite) '
                                 'daalein ya internet check karein.'}), 500
    payload = {
        'systemInstruction': {'parts': [{'text': system}]},
        'contents': [{'role': 'user' if x['role'] == 'user' else 'model',
                      'parts': [{'text': x['content']}]} for x in m],
        'generationConfig': {'maxOutputTokens': 1800},
    }
    last = None
    for mdl in models:
        try:
            r = requests.post(f'https://generativelanguage.googleapis.com/v1beta/models/{mdl}:generateContent',
                              headers={'x-goog-api-key': gk, 'content-type': 'application/json'},
                              json=payload, timeout=75)
        except requests.Timeout:
            last = {'mdl': mdl, 'code': 504, 'timeout': True}
            break
        except requests.RequestException as e:
            last = {'mdl': mdl, 'code': 502, 'network': True, 'msg': str(e)}
            break
        try:
            j = r.json()
        except Exception:
            j = {}
        if r.status_code == 200:
            cand = (j.get('candidates') or [{}])[0]
            parts = (cand.get('content') or {}).get('parts') or []
            reply = ''.join(x.get('text', '') for x in parts).strip()
            if reply:
                MISC_CACHE['gm'] = mdl
                GEMINI_MODEL_BAD.pop(mdl, None)
                return jsonify({'reply': reply})
            reason = cand.get('finishReason') or (j.get('promptFeedback') or {}).get('blockReason')
            return jsonify({'reply': f'Jawab khaali aaya{f" ({reason})" if reason else ""}, sawaal thoda badal kar dobara try karein.'})
        err = j.get('error') if isinstance(j.get('error'), dict) else {}
        emsg = str(err.get('message') or ('error ' + str(r.status_code)))
        low = (str(err.get('status') or '') + ' ' + emsg).lower()
        quota = r.status_code == 429 or 'resource_exhausted' in low or 'quota' in low or 'rate limit' in low
        if quota:
            sec = _gemini_retry_secs(j)
            # daily/long quota ho to model ko kuch der skip karo, per-minute ho to chhota wait
            skip = max(60, min(sec or 600, 12 * 3600))
            GEMINI_MODEL_BAD[mdl] = time.time() + skip
            last = {'mdl': mdl, 'code': 429, 'quota': True, 'retrySecs': sec}
            continue
        if r.status_code == 404 or 'not found' in low or 'not supported' in low:
            GEMINI_MODEL_BAD[mdl] = time.time() + 6 * 3600
            last = {'mdl': mdl, 'code': 404, 'msg': emsg}
            continue
        if r.status_code in (500, 502, 503, 504):
            GEMINI_MODEL_BAD[mdl] = time.time() + 120
            last = {'mdl': mdl, 'code': r.status_code, 'msg': emsg}
            continue
        # 400/401/403 = key ya request problem; doosre model se bhi wahi hoga
        last = {'mdl': mdl, 'code': r.status_code, 'msg': emsg}
        break
    return jsonify({'error': _gemini_fail_message(last)}), 500


def _chat_deepseek(dk, system, m):
    if not key_ok(dk):
        return jsonify({'error': 'DeepSeek key set nahi hai. config.json me deepseek_api_key daalein '
                                 '(platform.deepseek.com se key banti hai), phir server restart karein.'}), 400
    base = (cfg_str('deepseek_base_url') or os.environ.get('DEEPSEEK_BASE_URL') or 'https://api.deepseek.com').rstrip('/')
    model = cfg_str('deepseek_model') or os.environ.get('DEEPSEEK_MODEL') or 'deepseek-flash'
    msgs = [{'role': 'system', 'content': system}] + [{'role': x['role'], 'content': x['content']} for x in m]
    r = requests.post(base + '/chat/completions',
                      headers={'Authorization': 'Bearer ' + dk, 'Content-Type': 'application/json'},
                      json={'model': model, 'messages': msgs, 'max_tokens': 1800, 'stream': False}, timeout=90)
    try:
        j = r.json()
    except Exception:
        j = {}
    if r.status_code != 200:
        err = j.get('error')
        msg = err.get('message') if isinstance(err, dict) else (err or j.get('message') or ('error ' + str(r.status_code)))
        if r.status_code == 402 and not msg:
            msg = 'balance khatam hai (platform.deepseek.com par recharge karein)'
        return jsonify({'error': f'DeepSeek ({model}): {msg}'}), 500
    reply = (((j.get('choices') or [{}])[0].get('message') or {}).get('content') or '').strip()
    return jsonify({'reply': reply or 'Jawab khaali aaya, dobara try karein.'})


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
    ctx = d.get('context', {})
    system = SYS + '\n\nLIVE CONTEXT (from dashboard, JSON):\n' + json.dumps(ctx, ensure_ascii=False)
    try:
        bc = brain.chat_context(m[-1]['content'], sym=ctx.get('symbol') if isinstance(ctx, dict) else None,
                                tf=ctx.get('timeframe') if isinstance(ctx, dict) else None)
        system += ('\n\nBRAIN MEMORY (persistent local memory - past AI signal outcomes and the user\'s own '
                   'strategy notes/transcripts; use it when relevant):\n' + json.dumps(bc, ensure_ascii=False))
    except Exception as e:
        print('[brain] chat context error:', e)
    gk = get_key('gemini_api_key', 'GEMINI_API_KEY')
    dk = get_key('deepseek_api_key', 'DEEPSEEK_API_KEY')
    ak = get_key('anthropic_api_key', 'ANTHROPIC_API_KEY')
    ok_ = get_key('openai_api_key', 'OPENAI_API_KEY')
    prov = resolve_provider()
    try:
        if prov == 'gemini':
            return _chat_gemini(gk, system, m)
        if prov == 'deepseek':
            return _chat_deepseek(dk, system, m)
        if prov == 'anthropic':
            return _chat_anthropic(ak, system, m)
        if prov in ('openai', 'ollama'):
            return _chat_openai_like(prov, ok_, system, m)
        return jsonify({'error': 'Unknown provider. config.json me gemini / deepseek / anthropic / openai / ollama me se ek chunein.'}), 400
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


def cleanup_transcribe_junk(max_age_h=6):
    """Server restart ke baad orphan uploaded inputs / temp state files hatao.

    Job ka status sirf current server ke memory me hota hai; restart ke baad
    adhoore jobs ka bhaari input file disk par pada reh jata hai.
    """
    try:
        if not os.path.isdir(TRANS_JOBS_DIR):
            return
        cutoff = time.time() - max_age_h * 3600
        removed = 0
        for name in os.listdir(TRANS_JOBS_DIR):
            jd = os.path.join(TRANS_JOBS_DIR, name)
            if not os.path.isdir(jd):
                continue
            for fn in os.listdir(jd):
                fp = os.path.join(jd, fn)
                if not os.path.isfile(fp):
                    continue
                if fn.startswith('input.') or fn.endswith('.tmp'):
                    try:
                        if os.path.getmtime(fp) < cutoff:
                            os.remove(fp)
                            removed += 1
                    except OSError:
                        pass
        if removed:
            print('[transcribe] %d purani adhoori input/temp files clean ki' % removed)
    except Exception as e:
        print('[transcribe] cleanup skip:', e)


def prewarm_prices():
    """Server start hote hi prices background me load karo (pehla page fast)."""
    feeds = [refresh_delta_prices, refresh_fx_prices, refresh_india_prices, refresh_angel_prices]
    try:
        with ThreadPoolExecutor(max_workers=len(feeds)) as ex:
            list(ex.map(lambda f: f(), feeds))
    except Exception as e:
        print('[prices] prewarm skip:', e)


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
    cleanup_transcribe_junk()
    threading.Thread(target=prewarm_prices, daemon=True).start()
    try:
        port = int(os.environ.get('PORT') or CFG.get('port') or 5000)
    except ValueError:
        port = 5000
    host = (os.environ.get('HOST') or cfg_str('host') or '0.0.0.0').strip()
    print(f'Trading Command Deck -> http://0.0.0.0:{port}')
    if host not in ('127.0.0.1', 'localhost'):
        print(f'Mobile / same Wi-Fi -> http://{lan_ip()}:{port}')
        print('Sirf apne trusted Wi-Fi par use karein (koi login nahi hai).')
    app.run(host=host, port=port, debug=False, use_reloader=False, threaded=True)
