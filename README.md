# Trading Command Deck

Personal trading dashboard (local Flask app): crypto + **Indian market (NIFTY, BANK NIFTY, SENSEX, NSE stocks)** + forex/gold - live charts, AI signal, multi-timeframe confluence, 52 strategy backtests (36 classic + 2 NRC/WRC + 2 R-Delta approx + 2 Mean Reversal approx + 2 Ignition IGB/IGS approx + 2 OF Momentum approx + 2 High Wave approx + 2 Consumption approx + 2 Wide Pullback approx), a separate **Order Flow** tab (apna chart — Simple/Full canvas ya GoCharting SDK mode — + order-flow strategies), market scanner, paper-trading portfolio, risk calculator, trade journal, price alerts (browser + Telegram), live order book, funding/OI and market news (click any news → AI Hinglish summary + market impact) - sab ek jagah.

> Sirf analysis aur educational purpose ke liye. Ye financial advice nahi hai aur koi order place nahi karta.

> 📘 **Order Flow Master Prompt:** poora order-flow course data (Class 1–11 + doubt sessions), 15 approx strategies ka exact spec, aur dashboard ka full build spec + acceptance checklist ek self-contained file me — [`ORDER_FLOW_MASTER_PROMPT.md`](ORDER_FLOW_MASTER_PROMPT.md). Isse kisi bhi AI/developer ko de kar poora system dobara banwa ya extend karwa sakte hain.

## Chalayein

1. `config.json` kholein (AI optional hai, baaki sab bina key ke chalta hai).
2. `run.bat` par double-click karein.
3. Browser me `http://127.0.0.1:5000` khulega.

Requirements: Python 3.10+ (Windows). `run.bat` khud dependencies (`flask`, `requests`, `pandas`, `yfinance`) install kar leta hai.

Manual chalane ke liye:

```bat
pip install -r requirements.txt
python server.py
```

Alag port par chalana ho to: `set PORT=5055 && python server.py` (ya `config.json` me `"port": 5055`).

## Mobile par kaise use karein

Mobile browser me `127.0.0.1` nahi khulega — phone ko PC ka **local Wi-Fi IP** chahiye.

1. PC aur phone ko **ek hi Wi-Fi** par rakhein.
2. PC par `run.bat` chalayein. Black window me ye line dikhegi:
   `Mobile / same Wi-Fi -> http://192.168.x.x:5000`
3. Phone ke browser me wahi address kholo, jaise `http://192.168.1.10:5000` (https nahi, sirf http).
4. Chrome me menu → **Add to Home screen** se app ki tarah rakh sakte hain
   (chart landscape me sabse achha dikhta hai).
5. PC ka server window band/sleep hua to mobile par bhi band ho jayega. PC ka IP badal
   sakta hai — naya IP server window ya `ipconfig` me dikhega.

`config.json` me `"host": "0.0.0.0"` isliye hai ki phone connect kar sake. Sirf trusted
Wi-Fi par use karein (dashboard me koi login nahi hai). Wapas sirf PC par chalana ho to
`"host": "127.0.0.1"` kar dein. Windows firewall me port 5000 allow hai (LocalSubnet only).

AI (Gemini ya Ollama) bhi phone se kaam karega — model/server PC par chalega, phone sirf dashboard kholta hai.
Chat panel mobile keyboard ke hisaab se khud adjust hota hai (input ke upar aata hai, iOS zoom nahi hota), aur Strategy Lab ki kisi row par tap karne par trade plan mobile par bade chart me dikhta hai (Paper / Chat / ✕ buttons tapable). Agar chat me "Network problem" aaye to phone aur PC same Wi-Fi par hain ya nahi aur PC par server chal raha hai ya nahi check karein; Gemini key sirf PC ke `config.json` me hoti hai.

## Video → Text (local Whisper)

Header me **🎬 Video → Text** button (ya `http://127.0.0.1:5000/transcribe`) se alag page khulta hai:

- Video/audio file **drag & drop** karo (mp4, mkv, mov, webm, mp3, wav, m4a...)
- Model chuno: **Small** (fast), **Medium** (balanced, default), **Turbo** (best & fast)
- Bhasha: Auto detect / Hindi / English
- **“Text me badlo”** dabao — right side me transcript **live** aata jayega, timestamps ke saath
- **Copy** ya **.txt download** (timestamps on/off)
- Sab kuch aapke PC par hota hai (faster-whisper + NVIDIA GPU agar available ho), video internet par upload nahi hoti
- Transcription ke baad uploaded video automatically delete ho jati hai; text `transcribe_jobs/` me bachta hai

Setup (ek baar, agar `.venv-transcribe` folder na ho):

```bat
uv venv .venv-transcribe --python 3.12
uv pip install --python .venv-transcribe\Scripts\python.exe -r requirements-transcribe.txt
```

(Manual: `faster-whisper==1.2.1`, `av==16.1.0`, `nvidia-cublas-cu12`, `nvidia-cudnn-cu12`.)

Pehli baar kisi model ko use karne par wo `.whisper-models/` me download hota hai (Small ~460 MB, Medium ~1.5 GB, Turbo ~1.6 GB).

## AI Brain (persistent memory)

Deck me ek local **🧠 AI Brain** panel add hai jo `brain.db` (SQLite) me sab kuch yaad rakhta hai:

- **Signal Memory** — har BUY/SELL AI signal (symbol, timeframe, score, price, indicators, MTF, reasons) save hota hai. Uska result candles se **automatically evaluate** hota hai (win / loss / neutral + return, MFE, MAE). Isse har setup ka **win rate, avg return aur pending count** banta hai.
- **AI signal me memory** — signal panel me `🧠 Brain` line dikhti hai: setup ka past track record, **confidence %** (history + MTF alignment + score se), aur aapke strategy notes se matched rules.
- **Knowledge Base** — apne strategy rules/notes paste karo, `.txt/.md/.csv/.json` upload karo, ya **🎬 Video → Text** ke transcripts (jo automatically save hote hain) yahan aate hain. Har doc ko ON/OFF ya delete kar sakte hain.
- **AI chat** — chat ko aapke active knowledge docs ke relevant snippets, overall signal stats aur current symbol ke recent signals memory se milte hain, isliye jawab aapki strategy ke hisaab se aata hai.
- **↻ Refresh / Evaluate** — pending signals ko abhi evaluate karo (server background me bhi har ~90s par karta hai).

> Sab data local `brain.db` me rehta hai (`.gitignore` me hai, zip me nahi jata). Knowledge docs AI chat ke liye strategy rules ki tarah use hote hain — ye financial advice nahi hain.

## Feature Assistant (har feature ka guide + live status)

Header ke **🧭 Features** button se ek panel khulta hai jo poore dashboard ka guide deta hai — har feature **kya karta hai** aur **abhi kya kar raha hai**:

- **29 feature cards** — Watchlist, Chart, Studies, Quick LONG/SHORT ticket, AI Signal, AI Brain, Multi-timeframe, Quick Backtest, Strategy Lab (52 + AI Composite), Chart Trade Plan, NRC/WRC, Order Flow approx strategies (RDB/RDS, MR, IGB/IGS, Momentum, High Wave, Consumption, Wide Pullback), Order Flow Tab (alag view + chart), Market Scanner, Paper Portfolio, Risk calculator, Trade Journal, Alerts + Telegram, Funding/OI, Order Book, Global Markets, News + AI summary, AI Chat, Video → Text, CPR + Straddle, Option Payoff, R-Multiple Expectancy, PDF Setups Scanner aur ye panel khud.
- Har card me 3 cheezein: **Kya karta hai** (kaam), **Abhi kya kar raha hai** (live status — seedha dashboard state se: current signal/score, MTF alignment, scanner ka last scan, lab ka last run, portfolio equity, risk calculation, news count, brain signals/docs, AI provider, Whisper ready, etc.), aur **Kaise use karein**.
- **Search** (`scanner`, `WRC`, `RDB`, `risk`...) aur **category filter** (Chart & Signals, Strategies, Market Data, Trading & Risk, Playbook, AI & Tools).
- **📍 Kholo** — panel band karke seedha us feature par scroll + highlight.
- **🤖 Poochho / AI se poochho** — AI chat khulta hai aur us feature ke baare me live status ke saath sawaal bhej deta hai (`guide.js` ka snapshot `/api/chat` ke `featureGuide` context me jata hai).
- Panel khula rehne par live status har 2.5 sec refresh hota hai; `Esc`, ✕ ya backdrop click se band hota hai.

## Kya-kya hai

| Section | Details |
| --- | --- |
| Watchlist + ticker | Crypto (Delta Exchange), **India (NSE/BSE)** aur Forex/Gold (Yahoo Finance) ke live prices, 1h sparklines, 3s refresh |
| Chart | **GoCharting SDK chart** (Crypto, Forex/Gold aur India sab ke liye) — timeframe 5m/15m/30m/1h/4h/1d, candles + volume; indicators, drawings aur chart types SDK ke toolbar se. SDK load/init fail ya offline ho to built-in canvas **fallback** chart (EMA20/50, optional EMA60/260, volume, paper position lines, crosshair OHLC) + **↻ GoCharting** retry chip |
| Quick LONG / SHORT | Chart toolbar ke **▲ Long** / **▼ Short** se paper ticket khulta hai — live entry, ATR-based (ya selected strategy ka) SL/TP, 1% risk ke hisaab se qty, R:R preview. Confirm karte hi position khul jati hai aur chart ke neeche position chip (entry, SL, TP, live P&L) dikhta hai |
| AI signal | EMA 20/50 + MACD + RSI composite score, ATR(14) ke saath explanation; **🧠 Brain memory** se setup ka past win rate, confidence % aur strategy rules; signal ko Telegram par share karein |
| AI Brain | Local SQLite memory (`brain.db`): signals + auto-evaluated outcomes (win/loss/return), win rate, knowledge base (notes + video transcripts), AI chat memory |
| Multi-timeframe | 15m / 1h / 4h / 1d ka alag-alag score aur confluence summary (cell par click karke timeframe badlein) |
| Quick backtest | Koi bhi strategy chun kar last ~1000 candles par test (fees included, buy & hold se compare) |
| Order Flow tab | Header ke **🌊 Order Flow** tab me alag view: apna Order Flow chart — **Simple mode (default)** me candles + levels (Value Area/POC/PDH-PDL ya 20-bar Support/Resistance) + selected strategy ke BUY/SELL/exit markers + niche delta proxy histogram; **Full mode** me EMA20/50 + CVD proxy + volume + absorption markers bhi; **GoCharting mode** me wahi dashboard candles professional **GoCharting SDK chart** me (indicators, drawings, chart types toolbar se — demo SDK key + internet chahiye, production ke liye license; SDK fail ho to Simple/Full fallback) — aur sirf order-flow strategies ka table (RDB, RDS, IGB, IGS, MR Buy/Sell, OF Momentum Buy/Sell, High Wave Buy/Sell, Consumption Breakout/Breakdown, Wide Pullback Buy/Sell, WRC Failure) with live vote + backtest. Order Flow Read card: OF bias, delta proxy, CVD proxy, last candle tag, balance/imbalance day. Symbol/timeframe apne se chuno; chart me Simple/Full/GoCharting switch karo (Full me overlays EMA, Levels, Δ proxy, CVD, Signals, Absorption aur window 80/140/220 toggle karo). **Sab kuch candle-based approx hai** — real per-candle delta/footprint/market-profile feed nahi hai |
| Strategy Lab | 52 strategies + AI composite (36 classic + 2 NRC/WRC + 2 R-Delta approx + 2 Mean Reversal approx + 2 Ignition IGB/IGS approx + 2 OF Momentum approx + 2 High Wave approx + 2 Consumption approx + 2 Wide Pullback approx): abhi ka vote, return, win%, trades, max drawdown aur ATR-based trade plan (SL / Target 1 / Target 2). Rows 39–40 (RDB/RDS) candle-absorption delta proxy use karte hain; rows 41–42 (MR Buy/MR Sell) sirf 30m India (NSE/BSE) symbols par chalti hain (TPO-style value-area approx + IGB/IGS proxy, target = day open, intraday only — crypto/forex/doosre TF par neutral). Rows 47–48 (High Wave Buy/Sell), 49–50 (Consumption Breakout/Breakdown) aur 51–52 (Wide Pullback Buy/Sell) 11th video ke approx setups hain (candle-shape + level + ATR proxy; wide setup candle par trade plan me 50%/75% pullback entry card bhi dikhta hai). **Kisi bhi strategy row par click karo → chart par us strategy ka pura trade dikhta hai: Entry, SL, Target 1/2, side (LONG/SHORT), logic (ye target q? + pichhle setups ka record), aur historical stats (kitne baar setup bani, kitne baar target/SL gaya). Chat ke `▲ LONG paper` / `▼ SHORT paper` buttons chart ka quick ticket usi plan se bhar dete hain. **Chart trade setup: overlay dikhta hai entry/SL/T1/T2 zones, logic card, aur historical stats (setup count, target/SL hit rate, bars ka range). QR code ya setup details chart par directly draw hote hain.** |
| Market scanner | Ek click me poore watchlist par RSI, EMA trend, 20-bar breakout/breakdown, volume spike aur AI score; row par click = chart |
| PDF Playbook · CPR + Straddle | Prev High/Low/Close (daily auto-fill) se Pivot, TC, BC, CPR width, width/ATR aur wide/tight verdict; wide-CPR day ke liye short straddle rules (Bank Nifty 10:05 entry, +40 pts per-leg SL, 3:10 exit; Nifty +50% SL variant) aur optional premium se ATM/BE planner |
| PDF Playbook · Option Payoff | 9 presets — Bull Call / Bear Put (debit), Bear Call / Bull Put (credit), Long/Short Straddle, Long/Short Strangle, Iron Condor. 4 editable legs (Buy/Sell, CE/PE, strike, premium), lot size × lots, net debit/credit, breakevens, max profit/loss, payoff chart + table. Default premiums sirf BS example hain — actual premiums broker se daalein |
| PDF Playbook · R-Multiple Expectancy | Van Tharp expectancy (R per trade), total R, breakeven win rate, edge aur ~return @1% risk; trade journal ke closed trades se auto-fill |
| PDF Setups Scanner | Bollinger Band 1h hammer (lower band) / shooting star (upper band) — Watch/Confirmed + entry/SL/target; daily CPR wide/tight scan; 5m opening gap setups (Full Gap Up, Full Gap Down, Failed Gap Up) with trigger/SL/target/status; row click = chart |
| Paper portfolio | $10,000 virtual balance, live price par long/short, SL/TP auto-close, live P&L, equity curve, win rate; browser me save. **India symbols INR me quote hote hain aur live USD/INR rate se USD accounting hoti hai** |
| Risk calculator | Capital (USD), risk %, entry, SL, target se position size, notional, leverage, R:R. Live price aur ATR se auto-fill; ek click me journal ya paper portfolio me bhejein. India symbol par entry/stop INR me hote hain aur size/risk USD me convert hoke dikhta hai (live USD/INR) |
| Trade journal | Open/closed trades, P&L, win rate, avg R; browser localStorage me save; CSV export |
| Price alerts | Upar/neeche price cross hote hi toast + beep + browser notification; optional Telegram message |
| Funding & OI | Delta Exchange ka mark price, funding rate (annualised ke saath), open interest, 24h range |
| Live order book | Delta Exchange ke top 8 bids/asks, spread aur bid/ask imbalance (2.5s refresh) |
| Global markets | 3D globe (drag/zoom/tap city -> chart), 24h session timeline, city clocks, market open/closed |
| Market news | RSS se latest markets + crypto news, category tabs, har 3 minute refresh; **kisi bhi news par click → Hinglish AI summary + market par asar ka modal** (bias, affected sectors, kya dekhna hai) |
| AI Assistant | `/` dabayein ya 💬 button; chart, signal, MTF, lab, risk, paper portfolio, selected strategy plan aur Feature Assistant ka live snapshot AI ko context milta hai |
| Feature Assistant | Header ke **🧭 Features** button se 29 features ka guide — har feature ka kaam, kaise use karein, aur **abhi live kya kar raha hai** (status dashboard ke live data se); search + category filter, 📍 Kholo (panel par scroll), 🤖 Poochho (AI chat me live status ke saath sawaal) |
| Video → Text | Local Whisper se kisi bhi video/audio ka transcript — live text, timestamps, copy aur .txt download (100% local) |

Keyboard: `/` = AI chat kholo, `Esc` = chat ya chart ticket band karo.

### Strategy 39–42 (8th video — candle-based approx)

- **39 R-Delta Buy (RDB) / 40 R-Delta Sell (RDS):** support/resistance se reversal ke baad absorption candle ka breakout. RDB-1/RDS-2 = green candle + negative delta, RDB-2/RDS-1 = red candle + positive delta (approx: absorption wick). Setup candle inside bar na ho, aas-paas immediate opposing level na ho, opposing extreme pehle na toote. Entry setup candle ke high/low ke paar (0.08×ATR buffer), SL opposite extreme (+buffer), default target 1:1, fresh re-entries allowed; average losers nahi.
- **41 Mean Reversal Buy (MR Buy) / 42 Mean Reversal Sell (MR Sell):** sirf **30m** aur **India (NSE/BSE)** symbols par — crypto/forex ya doosre TF par neutral. Previous day ke 30m candles se TPO-style value area/POC approx; aaj ka open value area ke andar (balance day) + price previous day low/high par ignition candle (IGB/IGS proxy) ke baad entry, SL setup candle ke opposite extreme (+buffer), target = aaj ka opening location (day open), intraday only (din ke end par close).
- **Approx kyun:** dashboard me real per-candle order-flow delta ya market-profile feed nahi hai (sirf OHLCV candles). Isliye delta ko absorption wick se aur value area ko 30m candles ke price bins (24 bins, 70% weight) se approximate kiya gaya hai — rows ke naam me `approx` marker hai aur real footprint data se signals alag ho sakte hain. Backtest karke hi use karein.

### Strategy 43–46 (Order Flow approx — IGB/IGS + Momentum)

- **43 Ignition Buy (IGB) / 44 Ignition Sell (IGS):** Class 7 order-flow reversal at support/resistance. IGB-1 = green candle + negative delta, IGB-2 = red candle + positive delta (approx: lower/upper wick absorption); IGS mirror. Setup candle fall ka lowest (IGB) / rise ka highest (IGS) ho, opposing extreme pehle na toote, support/resistance zone (recent swing + ATR) par ho. Entry setup candle ke high/low ke paar (0.08×ATR buffer), SL setup extreme + buffer, target 1:1, max 20 candles.
- **45 OF Momentum Buy / 46 OF Momentum Sell:** Class 4 momentum candle — green/red candle jo range ke top/bottom 25% me close ho, body ≥ 50% range, opposing wick ≤ 15% range, volume ≥ 1.5× 20-bar average (volume na ho to range ≥ 1.25×ATR). Location filter: 20-bar support/resistance ke paas aur opposing level se door. Entry candle extreme + buffer breakout, SL candle ke doosre extreme, target 2R, max 20 candles.
- **Order Flow tab:** header me **🌊 Order Flow** — alag view + apna chart (Simple default: candles + levels + selected strategy ke entry/exit markers + niche delta proxy histogram; Full: EMA20/50, CVD proxy, volume, absorption markers bhi; GoCharting: wahi candles professional GoCharting SDK chart me — indicators/drawings/chart types SDK toolbar se, demo key + internet chahiye) aur sirf order-flow strategies ka table (15 rows). Delta proxy = CLV × volume (CLV = (2×close − high − low) / range); CVD proxy = cumulative delta; Value Area/POC/PDH/PDL sirf 30m India par TPO-style approx, warna 20-bar S/R. **Real footprint/delta feed nahi hai — sab approx hai.**

### GoCharting chart (main deck + Order Flow tab)

- **Main deck chart:** TradingView ka free widget hata diya (wo NSE/BSE symbols nahi dikhata tha). Ab main deck ka chart **har symbol** (Crypto, Forex/Gold, India NIFTY/BANK NIFTY/SENSEX/stocks) ke liye official **GoCharting SDK** (UMD bundle, `gocharting.com` CDN se, pehli baar ~4 MB) se render hota hai — data dashboard ke apne `/api/candles` (`klFor(src, sym, tf, 1000)`) candles se, SDK datafeed (`resolveSymbol`, `searchSymbols`, `getBars`, `subscribeBars`, `unsubscribeBars`) ke through. Live tick par last candle update hota hai aur 45s me candles cache refresh hota hai. Chart label me `· GoCharting` dikhta hai; indicators/drawings/chart types SDK toolbar se lagte hain.
- **Fallback:** SDK load/init fail (internet/CDN block ya ad-blocker) ya 15s timeout par built-in canvas chart dikhta hai (label `· built-in fallback`, toast warning, `↻ GoCharting` retry chip + fallback studies chips). Retry chip ya symbol/TF badalne par GoCharting dobara try hota hai. Globe se aaye watchlist symbol (jaise `BSE:SENSEX`) bhi GoCharting chart me khulte hain; jo index symbols dashboard feed me nahi hain unke liye overlay message + `↩ Current symbol` button aata hai.
- **Order Flow tab:** chart card me **Simple | Full | GoCharting** chips hain. **GoCharting** chip wahi SDK chart Order Flow ke candles (`OF.k`) se render karta hai; live tick par `ofGcPushTick` se last candle update hota hai. SDK ke toolbar se indicators, drawing tools aur chart types milte hain (22 unavailable indicators SDK config me excluded hain). Overlay chips (EMA, Levels, Δ proxy, CVD, Signals, Absorption) aur window chips (80/140/220) sirf Simple/Full me dikhte hain — **strategy markers + Δ/CVD proxy ke liye Simple ya Full use karo**. Symbol/timeframe badalne par chart dobara ban jata hai; mode `td2_ofmode` me reload ke baad bhi persist hota hai.
- **`autoSave: false` (zaroori):** GoCharting SDK default me sessionStorage layout restore karta hai jo naye `symbol`/`interval` ko purane chart ke interval se override kar deta tha (jaise 1h maangne par 30m). Isliye dono jagah SDK config me `autoSave: false` hai — ab timeframe hamesha dashboard ke TF se match karta hai.
- **Demo key + internet:** abhi SDK ki **demo/evaluation license key** (`demo-550e8400-e29b-41d4-a716-446655440000`) embedded hai aur SDK script internet se aata hai. Public/production use ke liye apna GoCharting SDK license lo aur `orderflow.js` me `OF_GC_LICENSE` (aur zaroorat ho to `OF_GC_SDK`) badlo. Bina internet ke GoCharting load nahi hoga — main deck par built-in canvas fallback aur Order Flow me Simple/Full hamesha offline chalte hain.
- **Fonts local:** SDK apne `IBM Plex Mono` (400/500/600) fonts root-relative `ibm-plex-mono/IBMPlexMono-*.woff2` se maangta hai, isliye `fonts/ibm-plex-mono/` me woff2 files + `OFL.txt` (SIL Open Font License) rakhi hain aur `server.py` ka `GET /ibm-plex-mono/<name>` route unhe serve karta hai — console me 404 nahi aata.
- **Failure handling (Order Flow):** internet/CDN block, init error ya 20s timeout par chart card me error overlay + legend me status dikhta hai; Simple/Full tabhi bhi kaam karte rehte hain, aur GoCharting chip (error state me) ya 🔄 Analyze dobara dabane par retry hota hai.

### Strategy 47–52 (11th video — High Wave, Consumption Breakout, Wide Pullback approx)

- **47 High Wave Buy (HWB) / 48 High Wave Sell (HWS):** high wave candle = chhoti body (≤ 35% range) + dono taraf lambi lagbhag barabar wicks (≥ 25% range each, difference ≤ 30% range) + wide range (≥ 1.2×ATR) — dono side ka exhaustion. Valid sirf jab price pehle against move kar chuka ho: HWB = last 5 candles me ≥ 0.8×ATR fall + close EMA20 ke neeche (downtrend ke bottom par); HWS = ≥ 0.8×ATR rise + close EMA20 ke upar (uptrend ke top par). Entry: candle high/low break + 0.06×ATR buffer (close ka wait nahi); SL doosra extreme + buffer; target 1R; opposing extreme pehle toote to cancel; 10 candles pending, max hold 20.
- **49 Consumption Breakout (CBB) / 50 Consumption Breakdown (CBS):** genuine breakout se pehle price ko level par time bitana padta hai — NRC ya chhota 1–2 candle pullback (opposing orders consume). Direct touch-and-break = fake chance zyada. Level = last 10 candles ka swing high/low (consolidation se pehle); pichhle 5 candles level ke paas simte ho (avg range ≤ 0.8×ATR, koi range > 1.8×ATR nahi, ≥ 2 touches 0.5×ATR ke andar, close level ke paar 0.1×ATR se zyada nahi, poke ≤ 0.5×ATR, dip ≤ 1.6×ATR). Breakout candle momentum candle: range ≥ 1.0×ATR, body ≥ 50%, close top/bottom 32% me, opposing wick ≤ 25%, close level ke paar ≥ 0.08×ATR. Entry breakout candle close; SL consolidation + breakout extreme ± 0.08×ATR; target 2R; max hold 20, 2 candle cooldown.
- **51 Wide Pullback Buy (WPB) / 52 Wide Pullback Sell (WPS):** wide momentum breakout candle (range ≥ 1.4×ATR, body ≥ 50%, close top/bottom 28% me, opposing wick ≤ 20%, 20-bar high/low ka fresh break) ke baad chase mat karo. Pehle activation chahiye (candle high/low 0.08×ATR buffer ke saath break ho), phir **75% pullback** par limit entry (candle extreme se 25% range andar; gap ho to open par fill). SL candle extreme ± 0.08×ATR — isliye risk chase ke mukable bahut kam; target 1R; setup extreme pehle toote to cancel; 12 candles wait, max hold 20. (50% entry safer variant hai.)
- **Trade plan me pullback card:** IGB/IGS, OF Momentum, RDB/RDS ya HWB/HWS row par click karne par agar last setup candle wide (≥ 1.3×ATR) thi to chart trade plan me 50% aur 75% pullback entry + chhota SL + chase risk se comparison dikhta hai.
- **Approx kyun:** yahan bhi sirf OHLCV candles hain — footprint/real order-flow consumption feed nahi. High wave candle-shape proxy hai, consumption level-touch + range contraction proxy hai, aur wide pullback price-action + limit-fill simulation hai. Backtest karke hi use karein.

## Indian market

Naya **India** tab watchlist me add hai:

- **Indices** — NIFTY 50, BANK NIFTY, SENSEX
- **Stocks** — RELIANCE, TCS, HDFC BANK, INFY, ICICI BANK, SBIN, ITC

In sab par chart, AI signal, multi-timeframe, strategy backtests, scanner, alerts aur paper trading sab kaam karte hain. NSE/BSE market timing **9:15–15:30 IST** (Mon–Fri) hai; Yahoo Finance se data aata hai, isliye quotes **15-minute delayed** ho sakte hain (live intraday ke liye broker terminal behtar hai).

> Indian prices **INR (₹)** me dikhte hain. Paper portfolio ka balance USD me hai, isliye NIFTY/stock position ka margin aur P&L live **USD/INR** rate se convert hoke balance me add hote hain — position ke meta me conversion rate dikhta hai.

## PDF Playbook tools (options + risk + scanners)

Aapke 11 attached PDFs ka useful material do jagah save/use hota hai:

1. **AI Brain knowledge (`brain.db`)** — 11 distilled notes (quality investing, Van Tharp position sizing/R-multiples, Graham value investing, technical analysis basics, option basics, Bollinger Band option buying, wide-CPR Bank Nifty short straddle, time-decay short calls, spread strategies, Nifty/Bank Nifty short straddle rules, opening gap setups). AI chat aur signal inhe active knowledge docs ki tarah use karte hain. Notes ko AI Brain panel me ON/OFF/delete kar sakte hain.
2. **Dashboard tools** — upar table me `PDF Playbook` cards aur `PDF Setups Scanner`:
   - **CPR + Straddle Plan:** Prev High/Low/Close bharo ya symbol chun kar `↻ Daily se bharo` dabao. Formula: Pivot=(H+L+C)/3, BC=(H+L)/2, TC=2×Pivot−BC, width=|TC−BC|. Wide CPR filter approx `width ≥ 0.5 × ATR14` (tight/normal iske neeche). Market hours me aaj ka partial daily candle ignore hota hai. Optional combined straddle premium bharne par ATM ke aas-paas upper/lower breakeven aur max-profit points dikhte hain.
   - **Option Payoff:** strategy preset chuno, `↻ ATM se strikes bharo` dabao, phir strikes/premiums/lot/lots edit karo. Calculator expiry payoff (costs se pehle) per leg `side × (intrinsic − premium) × lot size × lots` se nikalta hai; breakevens piecewise-linear payoff se exactly solve hote hain. **Live option chain feed nahi hai**, isliye premiums aapke broker ke hone chahiye (default values sirf Black-Scholes example hain: IV 15%, 7 din).
   - **R-Multiple Expectancy:** E = Win% × AvgWinR − Loss% × AvgLossR. `📒 Journal se bharo` closed trades ke R-multiples (entry, SL, exit) se values bhar deta hai.
   - **PDF Setups Scanner:** `Bollinger + Hammer/Star (1h)` — hammer tab jab lower wick lower Bollinger Band ke bahar ho aur close BB middle ke neeche; shooting star mirror. `Watch` = latest candle ka pattern, `Confirmed` = next candle ne pattern ke high/low ke paar close kiya. Target BB middle band (main pivot ka proxy). `CPR Wide/Tight (1d)` — completed daily candle se sab symbols ka CPR. `Gap Open Setups (5m)` — latest session ke first 5-min candle ko previous day high/low se compare karta hai (open≈low/high tolerance 12% of first-candle range); target = trigger ± first-candle range. Ye scans Yahoo/delta candles par depend karte hain; 5m India data 60 din ka hota hai.

> Ye sab educational tools hain — real orders nahi lagte aur historical PDF examples guarantee nahi hain. Live options me slippage, IV crush aur events ko ignore na karein.

## News → AI Hinglish summary

Market news panel me kisi bhi news par **click** karo (Ctrl/Cmd+click se seedha article new tab me khulega). Ek modal khulta hai jisme:

- Feed ka **excerpt** (agar RSS description mila ho), original headline, source aur time.
- **AI summary (Hinglish):** `📰 News me kya hai` (news kya keh rahi hai), `📈 Market par kya asar ho sakta hai` (Nifty/Bank Nifty/Sensex, sectors/stocks, crypto/forex/gold par possible impact), **bias chip** (Bullish / Bearish / Neutral / Volatile), affected markets ke chips, aur `👀 Kya dekhna / dhyan rakhna hai`.
- **🔗 Original article kholo** link aur **↻ Dobara summary** button (fresh summary generate karta hai).
- `Esc`, `✕` ya backdrop click se band.

Kaam kaise karta hai: browser `POST /api/news/summary` par news ka title/excerpt/source bhejta hai; server aapke configured AI provider (Gemini/DeepSeek/Anthropic/OpenAI/Ollama) se strict JSON format me Hinglish summary mangwata hai (`server.py` me `NEWS_AI_SYS` prompt). Prompt AI ko sirf di gayi news ke facts use karne, numbers na banane aur buy/sell calls na dene ke liye kehta hai — excerpt na hone par wo clearly batata hai ki assessment headline-based hai.

- Summary **server memory me cache** hoti hai (per news link/title, max 80 items) aur browser me bhi — dobara click par turant khulti hai. `↻ Dobara summary` cache bypass karke nayi banata hai.
- AI key active honi chahiye (`AI · gemini` badge); provider fail ho to modal me error + retry + original article link dikhta hai.
- Ye AI-generated summary hai, financial advice nahi — details original article me confirm karein.

## Chart se LONG / SHORT paper trade

1. Chart toolbar me **▲ Long** ya **▼ Short** dabayein.
2. Chart ke upar ticket khulega: live **entry**, qty, **SL**, **TP**.
   - Qty default = paper equity ka 1% risk (SL distance ke hisaab se), balance se zyada ho to auto cap.
   - SL/TP default = 1.5×ATR / 2×ATR. Agar Strategy Lab me koi strategy selected hai to usi ka **plan** use hota hai (chat ke `▲ LONG paper` / `▼ SHORT paper` buttons bhi wahi karte hain).
   - `↻ Levels` = SL/TP dobara auto, `Max` = poora available balance.
3. **Open LONG / SHORT** dabao — virtual position turant khul jati hai.
4. Chart ke neeche **position chip** dikhega: side, qty, entry, SL, TP aur live P&L. Chip par `✕` se close, chip par click se paper portfolio panel.
5. SL/TP hit hote hi position auto-close (beep ke saath).

> Chart GoCharting SDK chart hai (fallback me built-in canvas) — ticket aur position chip chart ke upar/neeche overlay me dikhte hain, SDK ke andar drawing inject nahi hoti. Real order kahin nahi jata.

## AI setup (optional)

`config.json` me `provider` badlein:

- **gemini** (default) — [aistudio.google.com/apikey](https://aistudio.google.com/apikey) se free key le kar `gemini_api_key` daalein. `gemini_model` me koi working flash model likhein (jaise `gemini-3.5-flash-lite`); khaali chhodne par server available model list se stable flash/flash-lite model auto chunta hai (omni / preview / image / tts / live / thinking models skip hote hain). Agar chuna hua model 404, quota ya 5xx de to server khud agla available flash model try karta hai (news summary aur chat dono ke liye). Purane retired models (jaise `gemini-2.5-flash` for new keys) 404 de sakte hain.
- **deepseek** — [platform.deepseek.com/api_keys](https://platform.deepseek.com/api_keys) se key le kar `deepseek_api_key` daalein aur `provider` ko `"deepseek"` karein. Default model `deepseek-flash` hai (thinking mode default; accurate); behtar quality ke liye `deepseek_model` me `deepseek-v4-pro` likh sakte hain. Purane naam `deepseek-chat` / `deepseek-reasoner` 2026 me retire ho chuke hain. DeepSeek API paid hai — naye accounts ke liye koi pakka free credit nahi hai, balance top-up karna padta hai.
- **ollama** (bilkul free/local) — [ollama.com](https://ollama.com) install karein, phir terminal me `ollama serve` aur `ollama pull llama3.2:3b`. Key ki zaroorat nahi. Bada model chahiye to `ollama_model` badal dein.
- **openai** — `openai_api_key` daalein. OpenRouter/Groq jaise OpenAI-compatible endpoint ke liye `openai_base_url` aur `openai_model` badlein.
- **anthropic** — `anthropic_api_key` aur `model` daalein.

Key environment variable se bhi de sakte hain: `GEMINI_API_KEY`, `DEEPSEEK_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`.

Ek hi waqt me Gemini aur DeepSeek dono keys config.json me rakh sakte hain — jo `provider` me likha hoga wahi use hoga; badalne ke liye `provider` change karke server restart karein.

Header me AI badge dekhein: `AI · setup` (yellow) ka matlab key missing hai, `AI · <provider>` (green) ka matlab ready.

## Telegram alerts setup (optional)

Telegram me alerts aur signal bhejne ke liye (bilkul free):

1. Telegram me **@BotFather** ko kholo → `/newbot` → naam do → token milega
   (`123456789:ABC...` jaisa).
2. Apne naye bot ko chat me `/start` bhejo.
3. **@userinfobot** ko message karo — wo tumhari **chat id** batayega (e.g. `123456789`).
4. `config.json` me ye do lines bharo:

```json
"telegram_bot_token": "123456789:ABC...",
"telegram_chat_id": "123456789"
```

5. Server restart karo (`run.bat`). Alerts panel me **Telegram: ready** dikhega.
6. **"Telegram par bhi bhejo"** tick karo (ek baar), phir `Test` button dabao.
   Price alert trigger hote hi Telegram message jayega, aur AI signal card ke
   `📤 Telegram` button se current signal bhi bhej sakte ho.

> Alert check browser me hota hai — dashboard tab khula (ya background me) hona chahiye.
> Telegram sirf message deliver karta hai, alerts server par 24x7 nahi chalte.

## Data sources

- **Delta Exchange** India API — crypto perpetuals: prices, candles, funding/OI, order book. (Crypto symbols: BTCUSD, ETHUSD, SOLUSD, XRPUSD, BNBUSD.)
- **Yahoo Finance** (yfinance) — Forex aur Gold: EUR/USD, GBP/USD, USD/JPY, AUD/USD, USD/INR, Gold.
- **Yahoo Finance — India** — NSE/BSE indices (`^NSEI`, `^NSEBANK`, `^BSESN`) aur `.NS` stocks. Quotes ~15 min delayed; candles 15m/1h/4h/1d.
- **RSS** — Economic Times, LiveMint, Business Standard, Investing.com, CNBC, CoinTelegraph, Decrypt, Yahoo Finance.
- **GoCharting SDK** — main deck ka chart (har symbol: Crypto/Forex/India) aur Order Flow tab ka GoCharting mode dono `https://gocharting.com/sdk/library/demo-550e8400-e29b-41d4-a716-446655440000/index.umd.js` se load hote hain (demo key, internet chahiye; production ke liye license). Data feed hamara hi `/api/candles` hai (crypto candles **Delta Exchange India** se — Binance nahi). SDK fail/offline par main deck built-in canvas fallback dikhata hai. Three.js globe, world-atlas land map (CDN se load hote hain — internet chahiye).
- **TradingView widget hata diya** — free widget NSE/BSE symbols nahi dikhata tha; ab uski jagah GoCharting SDK chart hai. IBM Plex Mono fonts (`fonts/ibm-plex-mono/`, OFL) local serve hote hain.

Server par candles cache hote hain (Delta 20s, Yahoo 60s) taaki APIs par load kam pade. India quotes ~30s aur Forex ~15s cache hote hain. `config.json` aur baaki server files browser ko expose nahi hoti (sirf allowlisted front-end assets serve hote hain).

## Files

```
server.py      Flask server + market data + RSS news + AI providers + Brain routes
brain.py       AI Brain: SQLite memory (signals, outcomes, knowledge base, insights)
brain.js       Brain panel UI + signal insight line
index.html     page structure
style.css      dark neon theme + responsive layout
core.js        helpers, symbols/cities, indicators, 52 strategies (incl. NRC/WRC + R-Delta/MR + IGB/IGS + OF Momentum + High Wave/Consumption/Wide Pullback approx) + backtest
app.js         watchlist, ticker, chart (renderChart → GoCharting/fallback), signal, MTF, quick backtest, Strategy Lab, sessions
chart.js       main deck chart: GoCharting SDK controller (datafeed, live tick, fallback/retry) + built-in canvas fallback (EMA/volume/paper lines/crosshair)
orderflow.js   Order Flow tab: apna canvas chart (Simple/Full: Δ/CVD proxy, levels, markers) + GoCharting SDK chart mode + order-flow strategies table + read card; shared GoCharting SDK helpers (loader/TF/bars)
fonts/ibm-plex-mono/  GoCharting SDK ke IBM Plex Mono fonts (400/500/600 woff2) + OFL.txt license
desk.js        risk calculator + trade journal (+ CSV)
market.js      price alerts, Telegram, funding/OI, order book, news + AI news summary modal
scanner.js     market scanner (RSI, trend, breakout, volume spike)
playbook.js    PDF Playbook: CPR + straddle planner, option payoff calculator, R-multiple expectancy, PDF setups scanner (Bollinger/CPR/Gap)
portfolio.js   paper-trading portfolio + equity curve
chat.js        AI chat panel + live context
globe.js       3D globe (Three.js)
boot.js        app wiring + timers
config.json    AI provider keys + Telegram + port
run.bat        Windows launcher
requirements.txt
```

## API endpoints (local)

`/api/prices`, `/api/candles?src=delta|fx|in&sym=...&tf=5m|15m|30m|1h|4h|1d&limit=...`, `/api/funding`, `/api/depth?symbol=BTCUSD`, `/api/news?cat=all|markets|crypto&limit=60`, `POST /api/news/summary` (`{title, link, src, cat, ts, summary, force}` → Hinglish AI summary JSON), `/api/status`, `/api/chat` (POST), `/api/telegram` (POST `{"text": "..."}`). Static extras: `GET /ibm-plex-mono/<file>` (GoCharting SDK ke local IBM Plex Mono fonts, `fonts/ibm-plex-mono/` se).

Brain: `POST /api/brain/signal` (record signal + insight), `GET /api/brain/summary`, `POST /api/brain/refresh` (evaluate pending), `POST /api/brain/knowledge` (`{title, tags, text, source}`), `DELETE /api/brain/knowledge/<id>`, `POST /api/brain/knowledge/<id>/toggle`, `GET /api/brain/search?q=...&limit=6`.

Video → Text: `GET /transcribe`, `GET /api/transcribe/info`, `POST /api/transcribe`, `GET /api/transcribe/status/<job_id>`, `POST /api/transcribe/cancel/<job_id>`, `GET /api/transcribe/download/<job_id>?timestamps=0|1`.

## Chart Trade Plan - Files & API

The trade plan overlay is driven by `tradeplan.js` which reads strategy data from the Strategy Lab backtest engine (`core.js`). Key API endpoints and files:

- **`/api/status`** — returns provider/model status (Gemini `gemini-3.5-flash-lite`, ready=True)
- **`tradeplan.js`** — tpStats, tpDraw, tpRender, bindTradePlan; generates canvas zones + info cards (plan, logic, history)
- **`boot.js`** — `bindTradePlan()` called in `init()`; `bindLab()` falls back to `showTradePlan()` then `explainStrategy()`
- **`server.py`** — `'tradeplan.js'` in ASSETS allowlist; `/api/status` serves the live state
- **`brain.db`** — local SQLite; **never included in distributable zip** (per `.gitignore`)
- **`config.json`** — AI keys; **never committed to GitHub** (per `.gitignore`)

Historical stats simulation: entry at signal candle close, SL/T1/T2 usi waqt ke ATR(14) se (1.5×ATR risk; T1 = 1.5R, T2 = 3R). Touch basis — fees/slippage nahi. Conservative: ek hi candle me SL aur target dono touch ho to SL pehle maana gaya. Max 60 candles timeout. Past performance future guarantee nahi — sirf educational analysis.

## Troubleshooting

- **Prices "—" ya OFFLINE** — internet check karein; Delta/Yahoo kabhi-kabhi block karte hain, 3 second me retry hota rahega.
- **Main chart GoCharting load nahi hua / built-in fallback dikh raha hai** — `gocharting.com` CDN ke liye internet chahiye (ad-blocker ho to allow karo); demo key evaluation ke liye hai. Fallback me built-in canvas chart (candles + EMA/volume) chalta rehta hai — `↻ GoCharting` chip dabane par SDK dobara load hota hai. Agar chart par galat symbol/timeframe dikhe to page reload karo (SDK sessionStorage layout band karne ke liye `autoSave: false` set hai).
- **Order Flow me GoCharting chart load nahi hua / error overlay** — `gocharting.com` CDN ke liye internet chahiye (ad-blocker ho to allow karo); demo key evaluation ke liye hai. Tabhi bhi **Simple** ya **Full** chart kaam karta hai — GoCharting chip (error state me) ya 🔄 Analyze dabane par retry hota hai. Server restart ke baad bhi font 404 aaye to `fonts/ibm-plex-mono/` folder check karo.
- **3D globe nahi dikha** — browser me WebGL off ho sakta hai; ya CDN block ho. Baaki app normal chalega.
- **AI "setup" dikha raha hai** — `config.json` me key daal kar `run.bat` dobara chalayein. Phone par AI na chale to pehle PC par wahi page kholo: PC par chale aur phone par nahi, to phone/PC same Wi-Fi aur `"host": "0.0.0.0"` check karein (key server-side padhi jaati hai).
- **News summary / AI chat me Gemini quota error aata hai** — free tier me har model ki quota alag hoti hai (kuch naye models jaise `gemini-omni-*` free key par 0 quota dete hain). Server aise models auto-skip karta hai aur ek model fail/quota hone par doosre available flash model par retry karta hai. Agar sab models exhaust ho jayein to message me model ka naam aur reset time dikhta hai — tab `config.json` me `gemini_model` badal kar (jaise `gemini-3.5-flash-lite`) server restart karein ya kuch der baad "↻ Dobara summary" dabayein. Quota server-side hai, isliye PC aur mobile par same hota hai — mobile app me key daalne ki zaroorat nahi.
- **Mobile par chat panel keyboard ke peeche chhup jata tha / Strategy row par tap karne par trade plan nahi dikhta tha** — fix ho chuka hai: chat panel `visualViewport` ke saath keyboard ke upar shift hota hai; trade plan overlay GoCharting SDK ke andar ke high z-index layers ke upar dikhta hai (chart/Order Flow par stacking context) aur mobile par khulte hi bada ho jata hai. Purana page ho to hard refresh karein (server HTML/CSS/JS par `no-store` bhejta hai).
- **Telegram "setup" dikha raha hai** — `telegram_bot_token` aur `telegram_chat_id` dono bharein, phir server restart karein. Bot ko pehle `/start` bhejna zaroori hai.
- **Journal/alerts/paper portfolio gayab** — ye browser ke localStorage me hain; browser ka data clear karne par chale jayenge (isliye journal CSV export karte rahein).
