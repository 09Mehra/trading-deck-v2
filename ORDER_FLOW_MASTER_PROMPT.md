# 🌊 ORDER FLOW MASTER PROMPT — Trading Command Deck v2

**Ek hi file me: Order Flow ka poora course data + 15 approx strategies + dashboard ka full build spec.**

Version 1.0 · 29 Dec 2026 · Repo: `09Mehra/trading-deck-v2` (branch `main`, snapshot commit `d54f6f2`)

> **Kaise use karein**
> - **Poori file copy karo** aur kisi bhi AI coding agent (Claude, ChatGPT/Codex, Gemini, Cursor, OpenCode...) ya developer ko do — ye ek self-contained prompt hai.
> - Naya tool banao ya existing dashboard extend karo — dono ke liye Section 0–6 seedhe instructions hain.
> - Sirf ek strategy ya ek feature karwana ho to **Section 0 + wo section + Section 6 ka checklist** bhejo.
> - File me koi secret nahi hai (API keys, tokens, `brain.db` sab repo/zip se bahar rehte hain).

---

## 0. PROMPT — ROLE, GOAL AUR DELIVERABLES

**Tumhara role:** Tum ek senior full-stack developer (Python/Flask + vanilla JS/canvas) aur quant-trading systems engineer ho. Tumhe **Trading Command Deck v2** ka Order Flow module aur poora dashboard is document ke spec ke hisaab se build/extend karna hai.

**Product ek line me:** Ek local, single-user trading dashboard (Flask + vanilla JS, koi build step nahi) jo crypto (Delta Exchange), India (NSE/BSE via Yahoo, optional Angel One) aur Forex/Gold (Yahoo) ke candles par live watchlist, charts, AI signal, 52 strategies + AI Composite ka Strategy Lab, alag **Order Flow** tab (15 order-flow strategies, Simple/Full/GoCharting chart modes), paper portfolio, risk tools, AI Brain (local SQLite memory), Feature Assistant, news, globe aur AI chat deta hai — **sab kuch Hinglish UI me, educational purpose ke liye, koi order place nahi karta.**

**Deliverables (priority order):**

| # | Deliverable | Kahan |
|---|---|---|
| D1 | **Order Flow theory** — course ke saare rules, definitions, examples, classroom clarifications (Section 2) | README / Guide cards / Brain knowledge docs |
| D2 | **Approximation layer** — OHLCV-only proxies (delta, CVD, absorption, momentum, value area, levels) with exact formulas (Section 3) | `orderflow.js`, `core.js` |
| D3 | **15 Order Flow strategies** — rows 39–52 (RDB/RDS, IGB/IGS, MR Buy/Sell, OF Momentum Buy/Sell, HWB/HWS, CBB/CBS, WPB/WPS) + row 38 WRC Failure — backtest, live vote, chart markers, logic text, `approx` labels (Section 4) | `core.js`, `orderflow.js` |
| D4 | **Order Flow tab** — alag view, apna Order Flow chart (Simple default / Full canvas + GoCharting SDK mode), Read card, 15-row table, strategy detail, Simple/Full/GoCharting + window chips + legend (Section 5.4) | `orderflow.js`, `index.html`, `style.css`, `server.py`, `fonts/ibm-plex-mono/` |
| D5 | **Dashboard features** — watchlist, chart, studies, quick ticket, AI signal, MTF, Strategy Lab (53 rows), chart trade plan + Class 11 pullback card, AI Brain, Feature Assistant (29 cards), news, globe, chat, paper portfolio, risk/journal, alerts, funding/OI, depth, transcribe, PDF Playbook tools (Section 5) | `app.js`, `tradeplan.js`, `guide.js`, `brain.js`, `playbook.js`, `portfolio.js`, `desk.js`, `market.js`, `globe.js`, `chat.js`, `scanner.js`, `chart.js`, `server.py`, `brain.py` |
| D6 | **Docs + acceptance** — README, Hinglish comments, no-secret zip, browser-verified checklist (Sections 6–8) | `README.md`, `guide.js`, `make_zip.py` |

**Non-negotiable rules (inko kabhi mat todo):**
1. **Honesty pehle:** Dashboard me real per-candle delta/footprint/market-profile feed **nahi** hai — sirf OHLCV candles. Har order-flow output `approx` label ke saath aaye (row names, legend, Read card, SDESC, README, Feature Assistant card). Kabhi mat likho ki "real delta confirmed" hai.
2. **Existing features mat todo:** 53 Strategy Lab rows (52 numbered + AI Composite), 15 Order Flow rows, 29 Feature Assistant cards, Simple/Full Order Flow chart + GoCharting mode, Class 11 pullback card — sab preserve rahenge.
3. **UI text aur code comments Hinglish-friendly** (Roman Hindi + English, jaise baaki app me hai).
4. **MR Buy/Sell (41/42) sirf 30m timeframe + India (NSE/BSE) symbols** par chalti hain — crypto/forex/doosre TF par neutral. Ye filter code me hard hai.
5. **No secrets** git/zip me: `config.json`, `brain.db*`, `.venv*`, `.whisper-models`, `transcribe_jobs/`, backups, zip khud — sab excluded.
6. **Real money warning:** sirf educational analysis, backtest sirf historical simulation, chhote sample (< 5 trades) par "strong proof" nahi — UI me warn karo.
7. **Intraday default:** course ke order-flow setups intraday ke liye hain; dashboard MR ko day-end par close karta hai aur baaki setups ko max-hold candles par exit karta hai.

---

## 1. SOURCE DATA — KYA-KYA DIYA GAYA HAI (Brain knowledge base)

Sab course material local `brain.db` (SQLite) ke knowledge table me docs ke roop me save hai. Transcripts YouTube auto-captions jaise hain — **STT bahut garbled hai** (Hindi Devanagari + English mix, galat numbers). Isliye clean notes (docs 3, 7, 28, 30, 32) ko priority diya gaya hai aur jahan transcript unclear tha wahan rules candle-based approx me convert kiye gaye hain.

### 1.1 Order Flow related docs

| Doc ID | Title | Type | Kya hai / kya use hua |
|---|---|---|---|
| 2 | Class 1 Market Dynamics 05.01.2026 06.40 Pm | transcript (~45k chars) | Market dynamics: NRC/WRC, working of price, compression-expansion, imbalance vs balance, liquidity/illiquidity, strong/weak candles, S/R-only trading |
| 3 | NRC WRC Rules from Class 1 | clean note (760 chars) | NRC/WRC rules summary |
| 5 | Class 3 Live Doubt Session 1 07.01.2026 | transcript (~60k) | Doubts: NRC/WRC TF (koi fixed TF nahi — jo trade karte ho wahi), WRC top/bottom par trade, NRC only on breakout, mother candle/energy, breakout confirmation |
| 6 | Class 4 Understanding Orderflow 07.01.2026 08.40 Pm | transcript (~47k) | Order flow basics: buyer/seller, imbalance, footprint reading, institutional vs retail, momentum candle, defence |
| 7 | NRC WRC Rules from Class 4 | clean note (155 chars) | Short NRC/WRC rule note |
| 24 | Class 5 Momentum Aggressive | transcript (~58k) | Momentum candle, aggressive vs safe entry, market vs limit orders, POC basics, SL/target, trail |
| 25 | Class 6 Live Doubt Session 2 09.01.26 10.35 Am | transcript (~106k) | Doubts: WRC failure/weak breakout, "after buying price not moving up = weak buyers", 1:1 basic target + trail, momentum candle SL, NRC/WRC examples, repeated re-entries |
| 26 | Class 7 Understanding References Reversal setups | transcript (~67k) | References + Ignition Buy/Sell (IGB-1/2, IGS-1/2) full rules, examples |
| 27 | Class 8 Continuation Setups Trading Sideways Market | transcript (~54k) | R-Delta (RDB/RDS), Market Profile, Value Area, MR, continuation days |
| 28 | Class 8 Notes: R-Delta (RDB/RDS) + Mean Reversal (MR Buy/Sell) + Market Profile | clean note (~6k) | RDB/RDS, MR Buy/Sell, Market Profile rules (authoritative) |
| 29 | Class 10 Live Doubt Session 16.01.2026 1.45 Pm | transcript (~19k) | Live examples: gap-up day RDB, day-low/support RDB, RDP/RDS re-entries, flip area, momentum sell at support = skip, day-low / yesterday-close references |
| 30 | Order Flow Tab + Strategies 43-46 (IGB/IGS, OF Momentum) - candle-based approx | clean note (~3.5k) | Order Flow tab + strategies 43–46 ka approx spec |
| 31 | Class 11 Beyond Footprints: The Hidden Logic Of Order Flow | transcript (~70k) | Consumption breakout, NRC zones as liquidity zones, wide candle 50%/75% entries, high wave candle, RDB/RDS continuation (tail ~33k+ sales pitch — ignore) |
| 32 | 11th video (Beyond Footprints) - High Wave, Consumption Breakout, Wide Pullback (strategies 47-52 approx) | clean note (~4k) | Strategies 47–52 ka approx spec (authoritative) |

### 1.2 Baaki docs (order-flow ke liye optional / non-order-flow)

| Doc ID | Title | Status |
|---|---|---|
| 4 | Class 2 Procharting Settings | Chart settings — order-flow rules nahi, optional |
| 13–15 | Investing for Growth (Terry Smith), Super Trader (Van Tharp), The Intelligent Investor (Graham) | Non-order-flow PDFs (investing/psychology/position sizing) |
| 16 | Pre-requisite Technical Analysis Fundamentals | Optional base TA |
| 17, 21 | Option Basics, Spread Strategies | Optional (options) |
| 18 | Bollinger Band Option Buying Setup (1h hammer/shooting star) | Dashboard ke PDF Setups Scanner me use hota hai |
| 19, 22 | Bank Nifty Short Straddle on Wide CPR Day, Option Strategies Bootcamp | Dashboard CPR + Straddle tool me use hota hai |
| 20 | Earning Time Decay (short calls) | Optional |
| 23 | Trading Gaps Intraday Using Options (Full Gap Up/Down, Failed Gap) | Dashboard ke gap setups scanner me use hota hai |

**Note:** Ye 11 PDFs (13–23) order-flow ka part nahi hain, lekin dashboard ke "PDF Playbook" tools inhi par based hain — isliye naya developer inhe break na kare (Section 5.3 dekho).

### 1.3 Transcripts ki quality aur inference disclosure

- Class 1, 4, 5, 7, 8, 11 ke transcripts me numeric rules jagah-jagah garbled hain (jaise "0.8 ATR" ki jagah random numbers). Jahan clean note ya transcript ka clear English/Hindi part maujood tha wahan wahi rule liya gaya; jahan nahi tha wahan **candle-shape + ATR + level-touch proxy** banaya gaya aur usse `approx` mark kiya gaya.
- Jo rules **class me sikhaye gaye** vs jo **dashboard ke modelling choices** hain, wo Section 4 me alag-alag likhe hain — builder inhe mix na kare.

---

## 2. ORDER FLOW THEORY — JO CLASS ME PADHAYA GAYA

> Ye section "kya sikhaya gaya" hai (course knowledge). Section 3 batata hai ki OHLCV-only dashboard me iska kya proxy hai. Section 4 me har setup ka exact numeric spec hai.

### 2.1 Market dynamics — NRC, WRC, auction (Class 1, 3, 4; docs 2, 3, 5, 7)

- **Market ek auction hai:** price tab move karta hai jab ek side aggressive ho aur doosri side ke orders absorb ho jayein. Price kabhi "predict" nahi karte — sirf **support/resistance (references) par trade** karte hain.
- **Working of price:** jab price ek range me upar-neeche kaam karta rehta hai (candles range ke andar banti hain) to wo price ka "working" hai.
- **WRC (Wide Range Consolidation):**
  - Koi single mother candle nahi hoti — price ne dono taraf travel kiya hota hai, energy spend ho chuki hoti hai.
  - WRC ko **top aur bottom par trade** karte hain (range ke andar breakout trade nahi; failure par fade).
  - **85–86% WRC breakouts fail** hote hain — isliye WRC me breakout se pehle/baad **failure confirmation** ka wait karte hain (fake breakout / weak breakout / trap).
  - WRC = "liquidity gap" (petrol pump analogy: dono taraf pump hai, beech me gap).
- **NRC (Narrow Range Consolidation):**
  - Ek **mother candle** hoti hai jiske andar agle chhote candles (3–6) ka **70–80% body/range** simat jata hai — ye **energy storage** zone hai.
  - NRC ke **andar trade nahi** karte. Trade sirf **breakout** par — aur breakout ke liye **strong confirmation** chahiye (bus analogy: bus chhoot gayi to agla bus wait karo, peeche bhaag kar koodna nahi).
  - NRC breakout ke baad **pullback minimal** hota hai — zyada wait karte raho to trade miss ho jati hai.
  - NRC = "liquidity / supermarket" (jahan dono side ke orders available hain).
  - NRC mother candle ke tails bahar nikal sakte hain — energy mark karne ke liye andar ki candles dekho.
- **Compression → Expansion:** energy jab simatti hai (NRC/contraction) to uske baad expansion aata hai; wide range (WRC) me energy already spend ho chuki hoti hai.
- **Imbalance vs Balance:** directional move (imbalance) ke baad market balance/range me aa sakta hai; **90–100% retrace** ho jaye to move ko range samjho, trend trade nahi.
- **Timeframe:** NRC/WRC ke liye koi fixed timeframe nahi — **jo timeframe tum trade karte ho wahi use karo** (5m/10m/15m/30m...). Dashboard me selected trading TF hi use hota hai; **NRC/WRC ke liye MTF (higher timeframe) use nahi karna**.
- **Support/Resistance rules (Class 1 + doubt sessions):**
  - **Support par sirf BUY, resistance par sirf SELL** (reversal setups ke liye).
  - **Resistance breakout par buy nahi** — default conservative rule. Breakout buy tabhi jab Class 11 ke hisaab se **consumption + momentum candle** ka proof ho (Section 2.6).
  - **Flip area (change in polarity):** toota hua resistance support ban jata hai, toota hua support resistance ban jata hai — major flip area zyada strong, minor kamzor.
  - **Reference points:** prior swing high/low, day high/low, previous day close, flip area, NRC zone, round numbers.
  - **90–100% retrace = range** → usme trend-following mat karo.

### 2.2 Order flow reading — footprint basics (Class 4, 5, 6, 10; docs 6, 24, 25, 29)

- **Buyer kaun?** Jo **higher pay karta hai** — market buy karke ask/offer lift karta hai (aggressive buyer).
- **Seller kaun?** Jo **lower offer karta hai** — market sell karke bid hit karta hai (aggressive seller).
- **Market order vs Limit order:**
  - Market orders (aggressive) **price move karte hain**.
  - Limit orders (passive) **price stop karte hain** / level dete hain.
  - Aggressive buyer ka match **limit seller** se hota hai; aggressive seller ka match **limit buyer** se hota hai.
- **Delta:** ek candle me aggressive buyers minus aggressive sellers (footprint me bid vs ask volume ka farak). Delta positive = buying aggressive zyada; negative = selling aggressive zyada.
- **Imbalance:** footprint me ek price level par bid/ask volume ka ratio. **>300% = golden highlight** (strong imbalance). Buy imbalances green me **bottom → top** stack hote hain; sell imbalances red me **top → bottom**.
- **Diagonal / OTF reading:** footprint ke numbers diagonal me padho — **green bottom se top** ki taraf (buying absorption/initiative), **red top se bottom** ki taraf (selling); percentages compare karke dekho ki kaun dominate kar raha hai.
- **Institutional presence vs Retail:**
  - **Institutional footprint:** green (buy imbalance) candle ke **lower 50% (below 50%)** me ho — matlab institutions ne neeche value par buy kiya; red (sell imbalance) candle ke **upper 50%** me ho — institutions ne upar sell kiya.
  - **Retail footprint:** green **above 50%** (top par buy karna = chase/trap) aur red **below 50%** (bottom par sell = panic/trap).
  - **Retail buying at top = aggressive entry against** (unke against trade karna achha).
- **Strong vs Weak candle:**
  - **Strong buyer:** buy imbalances ke baad price top par hold karta hai / upar jaata hai.
  - **Weak buyer:** buying ke baad bhi price upar nahi aa raha, wapas gir raha hai → limit sellers unhe absorb kar rahe hain (wo buyers weak hain, unke saath mat jao).
  - **Weak seller:** selling ke baad bhi price neeche nahi ja raha, upar aa raha hai → limit buyers absorb kar rahe hain.
- **Illiquid candle:** jis candle me ek side ke orders hi na ho (buyers ya sellers absent) → price fast move karta hai; aise candle me "liquidity absent" hone ki wajah se reading skip/avoid karo.
- **Defence (rejection):** **"long wick = skip"** — lambi wick wala candle jo opposing side ka defence dikhata hai, usme trade skip karna safer hai (Class 5 doubt rule).
- **Momentum candle (Class 4/5):**
  - **Buying momentum:** green candle, close range ke **top 25%** me, **body ≥ 50%** range, **upper wick chhoti (≤ 15%)**, buying imbalances **bottom → top** stacked; volume surge ke saath. Location: **support ke paas, resistance se door** (resistance par momentum buy nahi).
  - **Selling momentum:** red candle, close **bottom 25%** me, body ≥ 50%, **lower wick ≤ 15%**, selling imbalances **top → bottom**; location: resistance ke paas, support se door.
  - **Entry:** candle high (buy) / low (sell) break par; **SL:** candle low / high; **target minimum 1:1**, phir baaki position **trail** karo.
- **Large delta:** delta **~5× prior** ho to meaningful hai (chhota delta noise hai).
- **Responsive vs Initiative activity:**
  - **Responsive** = S/R par fade karna (move ke against).
  - **Initiative** = breakout ke saath drive karna (naye highs/lows). Jis context me price hai, uske hisaab se kaunsi activity chahiye, wo decide karo.
- **POC (Point of Control):** sabse zyada time/volume jahan bita — magnet hota hai. Basic "holy grail" me POC use nahi karte, lekin Market Profile / MR me zaroori hai.
- **Hamesha yaad rakho:** proper **entry + low-risk location** hi do cheezein hain; target sirf book-profit ka reference hai (1:1 basic, baaki trail).

### 2.3 References & Reversal Setups — Ignition Buy/Sell (Class 7; doc 26, 29)

Class 7 ka core: **reference level par order flow ka dhoka pakdo.** Level par pehle se sellers/buyers baithe hain (limit orders). Jab price wahan pahunchta hai aur absorption hota hai, to **ignition** banta hai.

**Ignition Buy (IGB) — support par reversal ke baad BUY:**
- **Location:** price **support** par aaya ho (major support / relevant reference); setup candle us fall ka **fresh swing low (lowest low)** ho.
- **Setup candle (koi ek):**
  - **IGB-1:** **green candle + negative delta** → sellers ne bid hit kiya (negative delta) lekin price green close hua = selling **absorbed**.
  - **IGB-2:** **red candle + positive delta** → buyers ne ask lift kiya (positive delta) lekin price red close hua = buying **absorbed**.
- **Trigger:** setup candle ka **high pehle break** ho (low pehle tootta hai to setup **invalid**).
- **Entry:** setup candle high ke upar + buffer (dashboard: 0.08×ATR).
- **SL:** setup candle low ke neeche + buffer.
- **Target:** 1:1 (1R) basic; uske baad **trail** (new swing lows/highs ke hisaab se).
- **Invalidation:** setup candle ka **low pehle break** ho jaye.
- **Confirmation mandatory** — bina trigger ke entry nahi.

**Ignition Sell (IGS) — resistance par reversal ke baad SELL (mirror):**
- **Location:** price **resistance** par aaya ho; setup candle us rise ka **fresh swing high (highest high)** ho.
- **Setup candle:**
  - **IGS-1:** **red candle + positive delta** → buying absorbed.
  - **IGS-2:** **green candle + negative delta** → selling absorbed.
- **Trigger:** setup candle ka **low pehle break** ho (high pehle tootta hai to invalid).
- **Entry:** setup candle low ke neeche − buffer.
- **SL:** setup candle high ke upar + buffer.
- **Target:** 1:1 + trail.
- **Sirf major resistance par.**

**Live doubt examples (doc 29) jo isme add hote hain:**
- Gap-up open ke baad pehla candle: agar **green candle + negative delta (RDB)** hai aur us candle ka low nahi toota, to wahan se buy liya ja sakta hai; agar low toot jaye to wait karo — price support retest kare tab RDB bane to entry.
- Resistance ke neeche price trade kare, offering de aur neeche aaye to **RDS** setup milte hain; price girte hue **multiple RDS** bante hain (re-entry allowed).
- **Flip area** (toota resistance) ke paas price aaye aur wahan buying ho to wo support ban jata hai.
- **Momentum sell candle support par = mat becho** (support par selling nahi).

### 2.4 R-Delta — RDB / RDS (Class 8; docs 27, 28, 29)

**R-Delta = Reversal Delta.** Ye wahi color-vs-delta mismatch hai jo reversal ke baad naye trend/continuation ki entry deta hai. Transcript me **RDP** naam bhi aata hai (same positive-side pattern bolne ka tareeka) — dashboard me **RDB / RDS** standard naam hain.

**R-Delta Buy (RDB) — support se reversal ke baad BUY:**
- **Setup candle:**
  - **RDB-1:** **green candle + negative delta** (sellers absorbed at lows).
  - **RDB-2:** **red candle + positive delta** (buyers absorbed at lows).
- **Conditions:**
  1. **Support se reversal** ka context ho (support zone par candle bani ho).
  2. Setup candle **inside bar na ho** (outside bar chalega — doc 29 example me outside bar valid RDS tha).
  3. Aas-paas **koi immediate resistance na ho** (upar move ke liye room ho).
  4. Setup candle ka **low pehle break na ho** — low pehle toota to **invalid**.
- **Entry:** setup candle ke **high ke upar** + buffer (dashboard: 0.08×ATR).
- **SL:** setup candle ke **low ke neeche** + buffer.
- **Target:** default **1:1 (1R)**; uske baad **trail** — naye RDB highs ke hisaab se trail karo.
- **Re-entry:** exit ke baad agar naya setup bane to **fresh re-entry allowed** (jab tak structure na toote).
- **Invalidation:** low break (entry se pehle), ya structure/zone ka close-basis break.
- **Timeframe:** intraday (course), 3m/5m/15m sab par dikhaya gaya; **works on all instruments** (indices, stocks, crypto etc.).
- **Rules:** **average losers kabhi nahi**; **pyramiding sirf winning trade me** (positive trade me add karna).

**R-Delta Sell (RDS) — resistance se reversal ke baad SELL (mirror):**
- **Setup:** **RDS-1 = red candle + positive delta**, **RDS-2 = green candle + negative delta**, resistance se reversal ke baad.
- **Conditions:** setup candle inside bar na ho, aas-paas koi immediate support na ho, setup ka **high pehle break na ho** (high pehle toota = invalid).
- **Entry:** setup candle ke **low ke neeche** − buffer (0.08×ATR). **SL:** setup candle ke **high ke upar** + buffer.
- **Target:** 1R + trail; fresh re-entries allowed; avg losers nahi, pyramid winners.

**Continuation usage (Class 8 + Class 11):**
- **Directional day / gap day** par RDB/RDS **trend direction me continuation** ke liye use hote hain — pullback par candle ka color delta ke against ho (green+negative ya red+positive) = absorption, phir continuation.
- Agar **support break** ho gaya ho to uske neeche **sell mat karo** — pehle retest/confirmation ka wait karo, ya broken support ko resistance maan kar **RDS** dekho.

### 2.5 Market Profile & Mean Reversal (Class 8; docs 27, 28, 30)

- **Market Profile sirf 30m timeframe par aur India markets (NSE / BSE, MCX-type) ke liye** — **crypto par nahi**. Dashboard me filter: `tf === '30m'` aur source India/angel.
- **TPO (Time Price Opportunity):** 30-minute brackets se banta hai; har bracket ek letter (A, B, C...) — price ne kitna time kis level par bitaya.
- **POC (Point of Control):** sabse zyada TPO/time wala price — "office chair" (sabse comfortable/zyada baar baitha). Magnet ki tarah kaam karta hai.
- **Value Area (VA):** wo price range jahan **70% time/TPO** bita. Upar wala boundary **VAH**, neeche wala **VAL**.
- **Balance day vs Imbalance day:**
  - Aaj ka **open previous day ke Value Area ke andar** = **balance day** → **Mean Reversal (MR) day** — price previous day ke low/high tak jaata hai aur wapas day open ki taraf aata hai.
  - Aaj ka **open previous day ke VA ke bahar** = **imbalance day** → MR avoid; R-Delta (RDB/RDS) continuation setups dekho.
- **MR Buy:** balance day me price **previous day low (PDL)** par aaye, wahan **ignition buy** bane → entry setup high ke upar (0.08×ATR buffer), SL setup low ke neeche (+ buffer), **target = aaj ka day open (opening location)**.
- **MR Sell:** mirror — **previous day high (PDH)** par **ignition sell** → entry low ke neeche, SL setup high ke upar, **target = day open**.
- **Intraday only — din khatam hote hi position close** (no overnight).
- **Day open se farther side bada move deti hai** (jo side day open se door hai, wahan tak ka move zyada hota hai).
- Value Area/POC approximate hi hote hain (real TPO letters/time-at-price chahiye); dashboard me 30m candles se TPO-style bins approx hai.

### 2.6 Class 11 — Beyond Footprints (doc 31, 32)

Class 11 ka theme: **footprint ke numbers bahut hain, lekin asli logic = context + time + location + consumption.**

**A. Consumption Breakout (asli vs fake breakout):**
- **Story (Hyderabad/Delhi king):** ek level par opposing orders ki "army" khadi hoti hai. Price jab level par **time bitata hai** to wo opposing orders **consume** hote hain. Bina consumption ke direct touch-and-break = **fake breakout** (retail FOMO, institutions ke against).
- **Real breakout ke pehle:** resistance/support par **NRC** ya **chhota 1–2 candle pullback** ho (consumption dikhe). Direct touch and break = fake hone ka chance zyada.
- **Breakout candle momentum candle honi chahiye** aur usme **imbalances** hone chahiye:
  - Buy breakout: footprint ke **right side (ask)** par buying imbalances **bottom → top**.
  - Sell breakdown: **left side (bid)** par selling imbalances **top → bottom**.
- **NRC zones = liquidity zones** — breakout ke baad ye S/R ki tarah kaam karte hain (pullback par support/resistance).

**B. Wide Candle Trading — 50% / 75% pullback entry:**
- Agar momentum/setup candle **badi (wide)** hai to breakout ke baad **chase mat karo** (FOMO entry = bada SL).
- Setup candle ki range ko **50% / 75%** par divide karo:
  - Pehle **activation** chahiye (candle high/low ka break — tab pata chalta hai ki move real hai).
  - Phir price ke **50% ya 75% retracement** par **limit entry** lagao.
- **SL:** setup candle ke doosre extreme ke bahar (chhota SL).
- **No flip area → 50% aggressive entry** (jab consumption/flip support na ho to 50% par hi compromise).
- **Patience = risk discount:** chase karne par SL bada; pullback par wait karne se risk bahut kam.
  - Class example: 50 point chase ke mukable 75% pullback par risk ~**14 points**; 25 points risk par 175 points ka move = **1:7**.
- Wide **high-wave** candle par bhi 50%/75% pullback method lagti hai (agar wick bahut lambi ho).

**C. High Wave Candle (HWB / HWS):**
- **Shape:** chhoti body + dono taraf lambi lagbhag barabar wicks. Matlab **volatility expansion** aur **dono side ka exhaustion** — top par sellers nahi bache / bottom par buyers nahi bache. "Law of gravity" price ko wapas range me kheenchta hai.
- **Valid tabhi jab pehle price iske against move kar chuka ho** (downtrend ke bottom par high wave = HWB; uptrend ke top par high wave = HWS). Har jagah apply nahi hota.
- **Mark karo:** candle ka high aur low.
- **Entry:** high break (HWB) / low break (HWS) par — **close ka wait nahi karna**; **SL:** doosre side (candle low/high); **no need to wait for close, no order flow needed**.
- **Wide high-wave:** agar candle bahut lambi ho to 50%/75% pullback method use karo.

**D. RDB/RDS continuation (Class 11 me repeat):**
- Directional day / gap par RDB/RDS continuation ke liye — color-vs-delta mismatch (absorption) ke baad trend direction me entry.
- Strong consumption breakout me overnight hold ka zikr transcript me aata hai, lekin **class ka focus intraday hai** aur **dashboard sab order-flow strategies ko intraday/max-hold ke saath model karta hai** (Section 4).

**E. Tail ignore:** transcript ke last ~33k+ chars ek inner-circle course ki sales pitch hain — unme koi trading rule nahi hai, include mat karo.

### 2.7 Doubt sessions & classroom golden rules (docs 5, 25, 29)

1. **NRC/WRC ka koi fixed timeframe nahi** — jo TF tum trade karte ho wahi dekho (5m/10m/15m sab chalega).
2. **WRC top/bottom par trade hota hai, NRC sirf breakout par.**
3. **WRC me mother candle nahi hoti** — "working of price" hoti hai; WRC me breakout fail hone ka wait karo (weak/fake breakout, trap).
4. **NRC breakout ke baad pullback minimal** — wait karte raho to miss; **WRC me pullback/retest ke baad hi** trade (confirmation ke saath).
5. **1:1 basic target** har trade me, baaki **trail** karo; sirf 2 cheezein matter karti hain — **proper entry + low-risk location**.
6. **After buying price not moving up = weak buyers** (limit sellers absorb kar rahe hain); **after selling price not going up = weak sellers**. Weak side ke saath trade mat karo.
7. **Support par buy, resistance par sell** — support break ke baad neeche sell karne ke liye late mat karo; retest/RDS ka wait karo.
8. **Momentum sell at support = skip** (support par momentum candle dikhe to bhi sell nahi).
9. **Gap-up day RDB:** green+negative delta = RDB, lekin candle ka low pehle toota to invalid — phir support retest par naya RDB dekho.
10. **Long wick = skip** (defence strong hai).
11. **Illiquid candle (ek side absent) = skip.**
12. **Repeated re-entries allowed** jab tak structure na toote (RDS/RDB series).
13. **Average losers kabhi nahi; pyramid sirf winners me.**
14. **Confirmation mandatory** — "bus chhoot gayi to agla bus aayega".
15. **Trend predict nahi karte** — sirf reference levels par order flow ke saath trade karte hain.
16. **90–100% retrace = range** — trend trade mat karo.
17. **Breakout chase mat karo** — wide candle par 50%/75% pullback ka wait karo (patience = risk discount).

### 2.8 Glossary (Hinglish + English)

| Term | Matlab |
|---|---|
| **Order Flow** | Market me actual buy/sell orders ka flow — kaun aggressive hai (market orders) aur kaun absorb kar raha hai (limit orders) |
| **Footprint chart** | Har candle ke andar price levels par bid/ask volume dikhane wala chart; delta aur imbalances isi se nikalte hain |
| **Delta** | Aggressive buyers (ask volume) − aggressive sellers (bid volume); positive = net buying, negative = net selling |
| **CVD** | Cumulative Volume Delta — delta ka running sum; trend batata hai buying/selling pressure ka |
| **Imbalance** | Ek price level par bid vs ask volume ka bada farak; **>300% = golden highlight** |
| **Absorption** | Aggressive orders aaye lekin price move nahi hua (limit orders ne unhe kha liya) — reversal ka signal |
| **Exhaustion** | Ek side ke orders khatam ho gaye (high wave candle me dono side) |
| **Initiative activity** | Breakout ke saath aggressive driving (naye high/low) |
| **Responsive activity** | S/R par fade karna (move ke against) |
| **Liquidity / Illiquid candle** | Orders available hona / ek side ka absent hona (fast move, skip) |
| **Momentum candle** | Close extreme ke paas, body ≥ 50%, chhoti opposing wick, imbalances + volume surge |
| **NRC** | Narrow Range Consolidation — mother candle ke andar chhoti candles (70–80% inside), energy storage, breakout trade only |
| **WRC** | Wide Range Consolidation — broad range me price ka working, 85–86% breakouts fail, top/bottom par trade |
| **Mother candle** | NRC ka wo badi candle jiske andar baaki candles simat jati hain |
| **Reference** | S/R level: swing high/low, PDH/PDL, previous close, flip area, NRC zone, day open |
| **Flip area** | Toota resistance → support, toota support → resistance (change in polarity) |
| **Ignition (IGB/IGS)** | Support/resistance par absorption candle ke baad reversal trigger (Class 7) |
| **R-Delta (RDB/RDS)** | Reversal Delta — reversal/continuation ke baad absorption candle ka breakout (Class 8) |
| **Market Profile** | Time-at-price distribution (TPO) — sirf 30m + India |
| **TPO** | Time Price Opportunity — 30m bracket me price ne kitna time kis level par bitaya |
| **POC** | Point of Control — sabse zyada time wala price ("office chair", magnet) |
| **Value Area (VAH/VAL)** | 70% time wala price range — VAH upar, VAL neeche |
| **Balance / Imbalance day** | Open prev VA ke andar = balance (MR day) / bahar = imbalance (trend/R-Delta day) |
| **MR (Mean Reversal)** | Balance day me PDH/PDL par ignition ke saath fade, target = day open, intraday only |
| **Consumption breakout** | Level par time bita kar (NRC/pullback) opposing orders consume hone ke baad momentum breakout |
| **Wide candle pullback** | Wide momentum candle ke baad 50%/75% retracement par limit entry, SL candle extreme |
| **High Wave candle** | Chhoti body + dono taraf lambi equal wicks = exhaustion; valid sirf prior opposing move ke baad |
| **1R / 1:1** | Target = entry se SL ki distance (risk) ke barabar; basic booking, baaki trail |
| **Chase / FOMO** | Breakout candle ke peeche bhaag kar entry — bada SL, bura R:R |
| **approx** | Dashboard ka candle-based proxy (real footprint/delta feed nahi) |

---

## 3. APPROXIMATION LAYER — OHLCV SE ORDER FLOW PROXIES

> **Sabse important honesty section.** Dashboard ke paas sirf OHLCV candles (+ volume jab available ho) hain. Neeche exact formulas hain jo code me implemented hain. Naya builder inhi formulas ko use kare (ya behtar real feed laaye to adapter bana ke labels update kare).

### 3.1 Core indicators

- `ATR` = Wilder's RMA(14) of True Range (`rma(trueRange(h, l, c), 14)`); `EMA` = standard exponential moving average (20, 50).
- `range` = `high − low`, `body` = `|close − open|`, `upper wick` = `high − max(open, close)`, `lower wick` = `min(open, close) − low`.
- Data guard: agar candles kam/short/malformed hain to strategy outputs zero (crash nahi).

### 3.2 Per-candle order flow metrics (`ofMetrics(D)` in `orderflow.js`)

| Metric | Exact formula (code) | Limit / note |
|---|---|---|
| **CLV** (close location value) | `rng > 0 ? (2*close − high − low) / rng : 0` → −1 se +1 | Candle me close ki position |
| **Delta proxy** | `delta[i] = volume[i] × CLV[i]`; volume na ho to `CLV[i]` | Note: "CLV × volume (approx)"; real bid/ask delta nahi |
| **CVD proxy** | `cvd[i] = cvd[i−1] + delta[i]` (loaded window ke start se relative) | Absolute nahi, relative |
| **Absorption — selling absorbed (`absNeg`)** | `close > open && lowerWick ≥ 0.25×range && body ≥ 0.12×range` | "green + lower wick" = RDB1 / IGB1 / RDS2 / IGS2 shape |
| **Absorption — buying absorbed (`absPos`)** | `close < open && upperWick ≥ 0.25×range && body ≥ 0.12×range` | "red + upper wick" = RDB2 / IGB2 / RDS1 / IGS1 shape |
| **Buying momentum (`momBuy`)** | `range ≥ ATR` AND green AND `(close − low)/range ≥ 0.75` (top 25% close) AND `body ≥ 0.5×range` AND `upperWick ≤ 0.15×range` AND volume condition: `volume ≥ 1.5 × 20-bar avg volume` (volume na ho to `range ≥ 1.25×ATR`) | Class 4 approx |
| **Selling momentum (`momSell`)** | mirror: red, `(high − close)/range ≥ 0.75` (bottom 25%), body ≥ 0.5×range, `lowerWick ≤ 0.15×range`, wahi volume/range condition | Class 4 approx |
| **Last candle tag** | Priority: `absNeg` → "Selling absorbed" (green + lower wick, IGB-1/RDB-1 shape); `absPos` → "Buying absorbed" (red + upper wick, IGB-2/RDB-2 shape); `momBuy` → "Buying momentum"; `momSell` → "Selling momentum"; warna "Normal candle" | Read card me CLV ke saath |

### 3.3 Market Profile / Value Area approx (`marketProfileVA(D, idxs)` in `core.js`)

- **Kab:** sirf jab `mrAllowed(D)` = `D.tf === '30m' && (D.src === 'in' || D.src === 'angel')` aur candles ke timestamps (`t`) available ho. Warna 20-bar S/R.
- **Previous day** = IST date (`istDayKey(t[i])`) se group kiya gaya pichhla din (agar aaj ka din bhi loaded hai to groups[last−1] = prev, groups[last] = today; warna last group = prev). Prev day me kam se kam 4 candles hone chahiye.
- **Bins:** 24 price bins full day range `[lo, hi]` par equal width (`step = (hi − lo) / 24`).
- **Weight:** har candle apne low bin `a0` se high bin `b0` tak ke sab bins me barabar weight `1 / (b0 − a0 + 1)` daalti hai (candle ne jitne price levels touch kiye, utna time/weight divide).
- **POC:** max weight wale bin ka middle = `lo + (poc + 0.5) × step`.
- **Value Area:** POC se shuru karke 70% total weight tak expand karo — har step par upar wala (`up+1`) ya neeche wala (`dn−1`) adjacent bin jiski weight zyada ho, use add karo (tie par upar). `VAH = lo + (up + 1) × step`, `VAL = lo + dn × step`.
- **Levels:** VAH, POC, VAL, **PDH** (prev day high), **PDL** (prev day low), **Day Open** (aaj ke pehle candle ka open).
- **Balance day flag:** `balanced = dayOpen ≥ VAL && dayOpen ≤ VAH` → "Balance day — open prev VA ke andar → MR Buy prev-day low / MR Sell prev-day high plan (IGB/IGS confirm)"; bahar → "Imbalance day — MR avoid; R-Delta (RDB/RDS) setups dekho"; day open na ho to "Previous day Value Area (TPO approx)".

### 3.4 Level & zone approximations

- **Default (non-30m-India ya VA na bane):** **20-bar Support/Resistance** — last 22 candles me se todh ke aakhri candle chhod kar: `support = min(low[n−21 … n−2])`, `resistance = max(high[n−21 … n−2])`. Chart par "R (20-bar)" / "S (20-bar)".
- **IGB/IGS ka support/resistance zone:** recent swing low/high + ATR-based zone approx (code me ~22–25 candle swing low/high zone, pichhle ~6 candles me touch aur close-basis break nahi); "sirf major S/R" ka approx.
- **RDB/RDS ka reversal context (`rdContext`):** last ~25 candles ka swing low/high zone, pichhle ~6 candles me zone touch hua ho aur close basis par zone break na hua ho; setup candle ke aas-paas immediate opposing level na ho.
- **Har jagah buffer = 0.08×ATR** (entry/SL/zone offsets), high-wave me **0.06×ATR**, WRC me **0.4×ATR**, wide pullback me **0.08×ATR** (Section 4 me exact).

### 3.5 Order Flow bias (`ofBias`) — Read card ka "OF Bias (approx)"

5 inputs ka vote:
1. Last candle delta proxy sign (+ bull / − bear)
2. 20-bar CVD change sign (`cvd[last] − cvd[last−20]`)
3. Last candle absorption flag (`absNeg` → bull, `absPos` → bear)
4. Last candle momentum flag (`momBuy` → bull, `momSell` → bear)
5. Strategy votes: 15 rows me BUY vs SELL count majority

Label: **bull ≥ bear + 2 → "Bullish (buying pressure)"**; **bear ≥ bull + 2 → "Bearish (selling pressure)"**; warna **"Mixed / Sideways"**. Sub-line: `X bull vs Y bear signals · votes nB/nS`.

### 3.6 Agar real order-flow feed mil jaye (future upgrade)

- Feed se per-candle `{delta, cvd, buyImb, sellImb, footprintLevels}` aur 30m TPO/volume profile (`{poc, vah, val}`) lo.
- Ek adapter `getOrderFlow(D)` banao jo ye fields de; proxies (CLV×volume, wick absorption, bin VA) fallback rahein.
- Jab real feed active ho tab hi "approx" label hatao aur UI me data source dikhao. Tab tak **har jagah approx**.

---

## 4. STRATEGY SPECIFICATIONS — 38–52 (Order Flow) + 37 (NRC reference)

> Sabhi order-flow strategies **candle-based approx** hain (Section 3) — row names me `· approx` marker, SDESC me `⚠ APPROX` line, Order Flow tab me legend "Δ proxy (approx, niche)" aur "OF Bias (approx)". Backtest engine har strategy ko 0/+1/−1 signal vector deta hai; entry/SL/target pura number me Section me diya hai. `i ≥ 62` se loop start (indicators warm-up ke liye), `ensureData` guard, engine khud SL/TP/max-hold par position band karta hai.

### 4.1 Naming, registry aur category badges

- **Strategy Lab rows:** `AI Composite (EMA+MACD+RSI)`, `1 · …` se `52 · …` = **53 entries**.
- **Order Flow tab rows (`OF_STRATS`, 15 rows, isi order me):**

| # | Row name (exact string) | Category badge (`ofCat`) | Target (approx) | Filter |
|---|---|---|---|---|
| 1 | `39 · R-Delta Buy (RDB · approx)` | R-Delta | 1R (1:1) | — |
| 2 | `40 · R-Delta Sell (RDS · approx)` | R-Delta | 1R | — |
| 3 | `43 · Ignition Buy (IGB · approx)` | Ignition | 1R | — |
| 4 | `44 · Ignition Sell (IGS · approx)` | Ignition | 1R | — |
| 5 | `41 · Mean Reversal Buy (MR Buy · approx)` | Market Profile | Day Open | **30m + India only** |
| 6 | `42 · Mean Reversal Sell (MR Sell · approx)` | Market Profile | Day Open | **30m + India only** |
| 7 | `45 · OF Momentum Buy (approx)` | Momentum | 2R | — |
| 8 | `46 · OF Momentum Sell (approx)` | Momentum | 2R | — |
| 9 | `47 · High Wave Buy (HWB · approx)` | High Wave | 1R | — |
| 10 | `48 · High Wave Sell (HWS · approx)` | High Wave | 1R | — |
| 11 | `49 · Consumption Breakout (CBB · approx)` | Breakout | 2R | — |
| 12 | `50 · Consumption Breakdown (CBS · approx)` | Breakout | 2R | — |
| 13 | `51 · Wide Pullback Buy (WPB · approx)` | Pullback Entry | 1R | — |
| 14 | `52 · Wide Pullback Sell (WPS · approx)` | Pullback Entry | 1R | — |
| 15 | `38 · WRC Failure` | Failed Breakout | Range mid (50%) | — |

- **Pending (setup ke baad trigger ka wait) aur max hold ke engine numbers** har spec me "Engine" line me hain — inhe exact rakho.
- **Course rule vs dashboard modelling:** course me har reversal/momentum trade ka **basic target 1:1 + baaki trail** hai. Dashboard ke backtests me RDB/RDS/IGB/IGS/HWB/HWS/WPB/WPS par 1R aur OF Momentum / CBB / CBS par 2R engine target hai (kyunki approx me trailing simulate nahi hota). Ye modelling choice hai — SDESC me clear rehta hai. Live trade me discipline: 1R par partial book + trail.

### 4.2 R-Delta Buy (RDB) — `39 · R-Delta Buy (RDB · approx)`

- **Source:** Class 8 (docs 27, 28) + doubt sessions 25, 29. **Category:** R-Delta.
- **Setup candle (koi ek):**
  - **RDB-1 (approx `absNeg`):** green candle (`close > open`) + lower wick ≥ 0.25×range + body ≥ 0.12×range → negative delta absorbed at lows.
  - **RDB-2 (approx `absPos`):** red candle (`close < open`) + upper wick ≥ 0.25×range + body ≥ 0.12×range → positive delta absorbed (buying absorbed).
- **Context filters (engine):**
  - Setup candle **inside bar na ho** (`!(high[i] ≤ high[i−1] && low[i] ≥ low[i−1])`).
  - **Reversal context (`rdContext`):** support zone = min low of candles `[i−25 … i−4]`; pichhle 6 candles (`i−5 … i`) me koi candle zone ke +0.5×ATR ke andar touch kare; koi close zone ke 0.25×ATR se neeche na ho (close-basis break nahi).
  - **No immediate resistance (`rdNoImmediateOpp`):** aas-paas koi immediate opposing level na ho.
  - Low pehle break ho jaye to invalid.
- **Engine:** pending banne ke baad — `buf = 0.08×ATR`; `trigger = setupHigh + buf`; `invalid = setupLow − buf`. Agar invalid pehle hit ho → setup cancel. Agar trigger hit ho → entry = trigger, SL = setupLow − buf, target = entry + (entry − SL) = **1R**, position active; **max hold 20 candles** (ya SL/TP). Pending **8 candles** tak valid (`age > 8` cancel).
- **Management / course rules:** exit ke baad naya valid RDB bane to **fresh re-entry allowed**; trail with new RDB highs; **average losers never, pyramid only winners**; intraday; works on all instruments.
- **Invalidation:** setup low break (trigger se pehle), close-basis zone break, inside bar, immediate resistance.

### 4.3 R-Delta Sell (RDS) — `40 · R-Delta Sell (RDS · approx)`

- **Mirror of RDB:** **RDS-1 (approx `absPos`) = red candle + positive delta** (buying absorbed at highs); **RDS-2 (approx `absNeg`) = green candle + negative delta** (selling absorbed near lows of the candle but price didn't fall — resistance se reversal).
- **Context:** resistance zone = max high of `[i−25 … i−4]`, pichhle 6 candles (`i−5 … i`) me touch (zone −0.5×ATR), koi close zone +0.25×ATR ke upar nahi; inside bar nahi; koi immediate support na ho.
- **Engine:** `buf = 0.08×ATR`; `trigger = setupLow − buf`; `invalid = setupHigh + buf`; invalid pehle → cancel; trigger hit → entry = trigger, SL = setupHigh + buf, target = entry − (SL − entry) = **1R**; max hold 20; pending 8 candles.
- **Notes:** high pehle toot jaye to invalid; re-entries allowed; trail with lower RDS lows; support break ke baad late sell mat karo — retest/RDS ka wait.

### 4.4 Mean Reversal Buy (MR Buy) — `41 · Mean Reversal Buy (MR Buy · approx)`

- **Source:** Class 8 (docs 27, 28). **Category:** Market Profile. **Filter:** sirf `tf === '30m'` aur `src ∈ {in, angel}` (India) — warna output **sab 0 (neutral)**, `mrAllowed(D)`.
- **Rule:** previous day ke 30m candles se TPO-style market profile approx (24 bins, 70% value area, POC — Section 3.3). Aaj ka **open previous day VA ke andar** = **balance day**. Phir price **previous day low (PDL)** par aaye aur wahan **ignition buy proxy** (green+negative ya red+positive absorption candle) bane → entry, **target = aaj ka day open**.
- **Engine (per day group, IST date se):**
  - Prev day me ≥ 5 candles, current day me ≥ 2 candles; `balanced = dayOpen ∈ [VAL, VAH]`.
  - **Setup candle:** `atLevel`: `low[i] ≤ prevLo + 0.6×ATR && close[i] ≥ prevLo − 0.4×ATR`; **fresh low**: `low[i] ≤ min(low[i−3 … i])` (current day ke andar); absorption proxy (`absNeg` ya `absPos`); last bar par setup nahi.
  - **Pending:** trigger = `setupHigh + 0.08×ATR`; invalid = `setupLow − 0.08×ATR`; pending age > 8 cancel; invalid pehle → cancel.
  - **Trigger hit:** entry = trigger; valid sirf tab jab target tak room ho (`dayOpen > entry + 0.1×ATR` buy ke liye); SL = `setupLow − 0.08×ATR`; target = **dayOpen**.
  - **Exit:** SL hit / target hit / **din ki last candle par forced close** (intraday only; agar aakhri loaded candle abhi ban rahi ho — 45 min ke andar — to force close nahi).
- **Notes:** day open se farther side bada move deti hai; imbalance day (open VA ke bahar) me MR avoid — wahan RDB/RDS continuation dekho; open prev VA ke bahar ho to strategy neutral rehti hai.

### 4.5 Mean Reversal Sell (MR Sell) — `42 · Mean Reversal Sell (MR Sell · approx)`

- **Mirror:** balance day + price **previous day high (PDH)** par **ignition sell proxy** → entry low ke neeche, SL setup high ke upar, target **day open**, din ke end par close.
- **Engine:** `atLevel`: `high[i] ≥ prevHi − 0.6×ATR && close[i] ≤ prevHi + 0.4×ATR`; fresh high = `max(high[i−3 … i])`; trigger = `setupLow − 0.08×ATR`; invalid = `setupHigh + 0.08×ATR`; room check `dayOpen < entry − 0.1×ATR`; SL = `setupHigh + 0.08×ATR`; target = dayOpen; EOD force close; pending 8.

### 4.6 Ignition Buy (IGB) — `43 · Ignition Buy (IGB · approx)`

- **Source:** Class 7 (doc 26) + doc 30. **Category:** Ignition.
- **Setup:** **IGB-1 = green + negative delta** (`absNeg` proxy), **IGB-2 = red + positive delta** (`absPos` proxy).
- **Context (engine):** support zone = min low of `[i−28 … i−4]` (≥ 10 candles); **fresh swing low** = `low[i]` last 8 candles (`i−7 … i`, current included) ka lowest ho; **at zone** = `low[i] ≤ zone + 0.7×ATR && close[i] ≥ zone − 0.8×ATR` (sirf major support ke paas).
- **Engine:** `buf = 0.08×ATR`; `trigger = setupHigh + buf`; `invalid = setupLow − buf`; invalid pehle → cancel; trigger hit → entry = trigger, SL = setupLow − buf, target = entry + 1R; **pending 8 candles**, **max hold 20**.
- **Notes:** agar low pehle toot jaye to setup invalid — "high pehle break ho" zaroori; bina trigger entry nahi; 1:1 par partial + trail.

### 4.7 Ignition Sell (IGS) — `44 · Ignition Sell (IGS · approx)`

- **Mirror:** **IGS-1 = red + positive delta** (`absPos`), **IGS-2 = green + negative delta** (`absNeg`).
- **Context:** resistance zone = max high of `[i−28 … i−4]`; **fresh swing high** = `high[i]` last 8 candles (`i−7 … i`) ka highest; `high[i] ≥ zone − 0.7×ATR && close[i] ≤ zone + 0.8×ATR`.
- **Engine:** `buf = 0.08×ATR`; `trigger = setupLow − buf`; `invalid = setupHigh + buf`; invalid pehle → cancel; trigger hit → entry = trigger, SL = setupHigh + buf, target = entry − 1R; pending 8, hold 20.

### 4.8 OF Momentum Buy — `45 · OF Momentum Buy (approx)`

- **Source:** Class 4 (doc 6) + doc 30. **Category:** Momentum.
- **Momentum candle (approx):** `range ≥ ATR(14)`; **green**; close top 25% me (`(close − low)/range ≥ 0.75`); **body ≥ 0.5×range**; **upper wick ≤ 0.15×range**; **volume condition:** `volume ≥ 1.5 × 20-bar avg volume` (volume data na ho to `range ≥ 1.25×ATR`).
- **Location filter (engine):** 24-bar support = min low of `[i−25 … i−2]`, resistance = max high of `[i−25 … i−2]`; buy valid jab `low[i] ≤ support + 1.2×ATR` (support ke paas) **aur** `resistance − high[i] ≥ 0.4×ATR` (resistance se door/neeche room ho).
- **Engine:** pending; `buf = 0.08×ATR`; `trigger = candleHigh + buf`; `invalid = candleLow − buf`; invalid pehle → cancel; trigger hit → entry = trigger, SL = candleLow − buf, **target = entry + 2R**; **pending 6 candles**, **max hold 20**.
- **Notes:** resistance par momentum buy nahi (Class 4 location rule); low pehle toota = invalid.

### 4.9 OF Momentum Sell — `46 · OF Momentum Sell (approx)`

- **Mirror:** red candle; close bottom 25% me (`(high − close)/range ≥ 0.75`); body ≥ 0.5×range; lower wick ≤ 0.15×range; same volume/range condition.
- **Location:** `high[i] ≥ resistance − 1.2×ATR` (resistance ke paas) aur `low[i] − support ≥ 0.4×ATR` (support se door); support par momentum sell nahi.
- **Engine:** trigger = candleLow − 0.08×ATR; invalid = candleHigh + 0.08×ATR; entry trigger, SL candleHigh + buf, target 2R; pending 6, hold 20.

### 4.10 High Wave Buy (HWB) — `47 · High Wave Buy (HWB · approx)`

- **Source:** Class 11 (docs 31, 32). **Category:** High Wave.
- **Shape conditions (engine):** `range ≥ 1.2×ATR`; `body ≤ 0.35×range` (chhoti body); **dono wicks ≥ 0.25×range**; `|upperWick − lowerWick| ≤ 0.30×range` (lagbhag barabar).
- **Context (valid sirf prior opposing move ke baad):** `close[i−1] ≤ close[i−6] − 0.8×ATR` **aur** `close[i−1] < EMA20[i−1]` (pehle girawat ho chuki ho — downtrend ke bottom par high wave).
- **Engine:** pending; `buf = 0.06×ATR`; `trigger = setupHigh + buf`; `invalid = setupLow − buf`; invalid pehle → cancel; trigger hit → entry = trigger (close ka wait nahi), SL = setupLow − buf, target = entry + 1R; **pending 10 candles**, **max hold 20**.
- **Notes:** course: "high wave candle ko break par trade karo, close ka wait nahi; SL doosre side; order flow ki zaroorat nahi." Agar high-wave candle bahut wide ho to 50%/75% pullback variant behtar (Section 4.16).

### 4.11 High Wave Sell (HWS) — `48 · High Wave Sell (HWS · approx)`

- **Mirror:** same shape; context `close[i−1] ≥ close[i−6] + 0.8×ATR` **aur** `close[i−1] > EMA20[i−1]` (pehle chadhai — uptrend ke top par).
- **Engine:** `buf = 0.06×ATR`; trigger = setupLow − buf; invalid = setupHigh + buf; invalid pehle → cancel; entry trigger, SL setupHigh + buf, target = entry − 1R; pending 10, hold 20.

### 4.12 Consumption Breakout (CBB) — `49 · Consumption Breakout (CBB · approx)`

- **Source:** Class 11 consumption breakout (docs 31, 32). **Category:** Breakout.
- **Level:** `K = 5` (consolidation candles), `LB = 10` (lookback) — breakout candle se pehle `s = i − K`; **level = max high of `[s−LB … s−1]`** (last 10 candles ka swing high jo consolidation se pehle bana).
- **Consolidation filter (candles `j = s … i−1`, 5 candles):**
  - `avg(range) ≤ 0.8×ATR` aur koi bhi candle `range > 1.8×ATR` nahi.
  - **Kam se kam 2 touches**: `high[j] ≥ level − 0.5×ATR`.
  - Koi candle ka **body close** `level + 0.1×ATR` se upar nahi (`min(open, close) > level + 0.1×ATR` → invalid).
  - **Poke** `high[j] > level + 0.5×ATR` → invalid (upar zyada penetrate nahi).
  - **Dip** `low[j] < level − 1.6×ATR` → invalid.
- **Breakout candle (i):** `range ≥ 1.0×ATR`; **green**; `body ≥ 0.5×range`; close top 32% me (`(close − low)/range ≥ 0.68`); **upper wick ≤ 0.25×range**; **close ≥ level + 0.08×ATR**.
- **Engine:** entry = breakout candle **close**; consolidation + breakout ka lowest point = `min(low[s … i])`; SL = `min(consLo, low[i]) − 0.08×ATR`; **target = entry + 2R**; **max hold 20**; exit ke baad **2 candle cooldown**.
- **Notes:** direct touch-and-break (bina consolidation/consumption ke) fake hota hai; NRC zone = liquidity zone jo breakout ke baad support banta hai.

### 4.13 Consumption Breakdown (CBS) — `50 · Consumption Breakdown (CBS · approx)`

- **Mirror:** level = min low of `[s−LB … s−1]`; consolidation: `low[j] ≤ level + 0.5×ATR` touches ≥ 2; `max(open, close) < level − 0.1×ATR` → invalid; poke `low[j] < level − 0.5×ATR` → invalid; dip `high[j] > level + 1.6×ATR` → invalid; avg range ≤ 0.8×ATR, max ≤ 1.8×ATR.
- **Breakdown candle:** `range ≥ 1.0×ATR`; **red**; body ≥ 0.5×range; close bottom 32% (`(high − close)/range ≥ 0.68`); **lower wick ≤ 0.25×range**; **close ≤ level − 0.08×ATR**.
- **Engine:** entry = close; SL = `max(high[s … i]) + 0.08×ATR`; target = entry − 2R; hold 20; cooldown 2.

### 4.14 Wide Pullback Buy (WPB) — `51 · Wide Pullback Buy (WPB · approx)`

- **Source:** Class 11 wide candle 50%/75% entry (docs 31, 32). **Category:** Pullback Entry.
- **Setup candle:** `range ≥ 1.4×ATR`; **green**; `body ≥ 0.5×range`; close top 28% (`(close − low)/range ≥ 0.72`); **upper wick ≤ 0.2×range**; **fresh 20-bar high break** (`high[i] > max(high[i−20 … i−1])`).
- **Limit entry level:** `entry = high − 0.75×range` (= low + 0.25×range, 75% retracement).
- **Engine (pending):** `buf = 0.08×ATR`; setup **cancel** agar `low ≤ setupLow − buf` (buy me) — extreme toot gaya; **activation** chahiye: `high ≥ setupHigh + buf`; activation ke baad jab `low ≤ entry` → fill = `min(entry, open[i])` (gap se open neeche ho to open par better fill); SL = `setupLow − buf`; **target = entry + 1R**; **pending 12 candles**, **max hold 20**.
- **Notes:** chase mat karo — 75% pullback par SL chhota; 50% entry safer variant (thoda bada SL, zyada fill chance); no flip area → 50% aggressive.

### 4.15 Wide Pullback Sell (WPS) — `52 · Wide Pullback Sell (WPS · approx)`

- **Mirror:** setup red; range ≥ 1.4×ATR; body ≥ 0.5×range; close bottom 28% (`(high − close)/range ≥ 0.72`); lower wick ≤ 0.2×range; fresh 20-bar low break (`low[i] < min(low[i−20 … i−1])`).
- **Limit entry:** `entry = low + 0.75×range` (= high − 0.25×range).
- **Engine:** cancel agar `high ≥ setupHigh + buf`; activation `low ≤ setupLow − buf`; fill jab `high ≥ entry` → fill = `max(entry, open[i])` (gap up par open); SL = `setupHigh + buf`; target = entry − 1R; pending 12, hold 20.

### 4.16 Class 11 pullback entry card (wide setup candles) — `tradeplan.js`

- **Kab:** Strategy Lab / Order Flow me kisi strategy ka trade plan khulte waqt (`tpPullbackHint(name, ctx)`), agar strategy name match kare `/Ignition|OF Momentum|R-Delta|High Wave/` (yaani 39, 40, 43–48). (WPB/WPS already limit-entry hain isliye card unke liye nahi aata.)
- **Logic:** selected strategy ke signal vector me **last transition bar `t`** dhoondo (jahan signal 0 se +1/−1 ya flip hua ho). Agar us setup candle ki range `≥ 1.3×ATR[t]` ho to card banao.
- **Numbers:** `dir = signal[t] > 0 ? +1 : −1`; `buf = 0.08×ATR`; `trigBuf = 0.06×ATR`;
  - **Long:** `SL = low[t] − buf`; `e50 = high[t] − 0.5×range`; `e75 = high[t] − 0.75×range`; `chase = high[t] + trigBuf`.
  - **Short:** `SL = high[t] + buf`; `e50 = low[t] + 0.5×range`; `e75 = low[t] + 0.75×range`; `chase = low[t] − trigBuf`.
  - `r50 = |e50 − SL|`, `r75 = |e75 − SL|`, `rChase = |chase − SL|`; `cut = (1 − r75 / rChase) × 100` (% chase-risk reduction).
- **UI (`pbCard`):** plan card aur logic card ke **beech** me render hota hai; heading **"Class 11 · Wide candle pullback entry (50% / 75%)"**; dikhata hai: setup candle ka time, range (`×ATR`), **50% entry**, **75% (aggressive) entry**, **SL**, risk points aur %, aur chase karne ke mukable **risk kitna % kam** hua. Live verified example (BTCUSD 30m): setup range 423.5 = 1.3×ATR, 50% entry 48,128.25, 75% entry 48,022.38, SL 47,890.52, chase risk 469 pts → **72% kam**.

### 4.17 WRC Failure — `38 · WRC Failure` (Order Flow tab ka 15th row)

- **Rule (SDESC):** WRC (wide range consolidation) — 20-candle wide range jisme price dono taraf travel kar chuka hota hai (energy spent). **85–86% WRC breakouts fail** hote hain — isliye **failed breakout ko fade** karo:
  - **SELL:** upper range se upar poke karke **close wapas range ke andar** + **bearish candle**.
  - **BUY:** lower range se neeche poke karke **close wapas range ke andar** + **bullish candle**.
- **Confirmation mandatory** (fake/weak breakout, trap); **SL:** breakout extreme ke bahar **0.4×ATR**; **target:** range ka mid (50%); **max hold 18 candles**.
- **Notes:** pullback tabhi trade karo jab breakout successful ho; range ke andar breakout trade nahi.

### 4.18 NRC Breakout — `37 · NRC Breakout` (Strategy Lab me hai, Order Flow tab me nahi)

- **Rule:** NRC = mother candle jiske andar agle 3–6 candles ka 70–80%+ body/range simat jaye (energy storage) — **iske andar trade nahi**. Confirmation ke baad mother candle ke high/low breakout par entry: **high break + bullish close + volume surge = BUY**, **low break + bearish close + volume surge = SELL**. **Sirf trading timeframe** (MTF nahi). **1.5×ATR trail**, NRC level invalidation; tight range ke breakout me pullback minimal hota hai.

### 4.19 Strategy Lab ke baaki rows (1–36 + AI Composite) — reference

Lab me 53 rows hain; order-flow ke alawa 36 classic + AI Composite existing hain. Inhe **break mat karo**, sirf naye rows add karo:

| # | Strategy | # | Strategy | # | Strategy |
|---|---|---|---|---|---|
| 1 | EMA 20/50 Cross | 13 | RSI Reversion 30/70 | 25 | Chaikin Money Flow 20 |
| 2 | EMA 9/21 Fast Cross | 14 | RSI 50 Momentum | 26 | EMA 60/260 Trend |
| 3 | SMA 50/200 Golden Cross | 15 | Bollinger Reversion | 27 | RSI 2 Connors (EMA 200) |
| 4 | MACD Cross | 16 | Bollinger Breakout | 28 | Bollinger Mean Reversion |
| 5 | Triple EMA 8/21/55 | 17 | Stochastic 14,3 | 29 | Donchian Breakout + ATR Trail |
| 6 | Supertrend (10,3) | 18 | CCI 20 | 30 | Supertrend + ADX Filter |
| 7 | Donchian 20 Breakout (Turtle) | 19 | Williams %R 14 | 31 | EMA 20/50 + EMA 200 Filter |
| 8 | Keltner Channel Breakout | 20 | Z-Score Reversion | 32 | Bollinger Squeeze Breakout |
| 9 | Aroon 25 | 21 | Ichimoku 9/26/52 | 33 | VWAP Trend (20) |
| 10 | Heikin-Ashi Trend | 22 | ADX 14 + DI | 34 | Dual Momentum (ROC 20/60) |
| 11 | ROC Momentum 12 | 23 | VWAP Reversion 20 | 35 | MACD Histogram Momentum |
| 12 | Linear Regression Slope 20 | 24 | Parabolic SAR | 36 | Turtle 55/20 Breakout |

+ `37 · NRC Breakout`, `38 · WRC Failure`, `39–52` (upar), aur `AI Composite (EMA+MACD+RSI)` = **53 rows**. Har row ka Hinglish logic text `SDESC` me hota hai (row click → chat/plan me explanation).

### 4.20 Backtest metrics aur display

- Har strategy `run(name, D)` se signal vector (0/+1/−1) aur `bt(...)` se stats: **Return %** (fees included, buy & hold se compare), **Win %**, **Trades (n)**, **Max DD %**; current vote `now` (last signal: +1 BUY, −1 SELL, 0 NEUTRAL).
- **Sample warning:** `n < 5` ho to "⚠ Sirf N trade(s) ka sample — backtest ko strong proof na samjhein."
- **MR warning:** non-30m-India par selected MR row ke liye "⚠ MR Buy/Sell sirf 30m + India (NSE/BSE) symbol par chalti hain — abhi neutral rahegi."
- **Approx label:** Order Flow tab me legend/har jagah `approx`; Strategy Lab row names me `· approx`; SDESC me "⚠ APPROX: …".
- **Trade plan historical stats simulation (`tradeplan.js`):** entry = signal candle close; SL/T1/T2 usi waqt ke ATR(14) se (**1.5×ATR risk; T1 = 1.5R, T2 = 3R**); touch basis (fees/slippage nahi); conservative — ek hi candle me SL aur target dono touch ho to **SL pehle**; max **60 candles** timeout; stats: setup count, target/SL hit rate, bars ka range. Past performance guarantee nahi.

---

## 5. DASHBOARD BUILD SPEC — Trading Command Deck v2

### 5.1 Product, design language aur UX

- **Naam:** Trading Command Deck v2 (local personal dashboard). **Language:** Hinglish (Roman Hindi + English) — buttons, hints, warnings, comments sab.
- **Design:** dark neon finance theme — CSS variables: `--bg:#050b17; --panel:#0f2038; --panel2:#0b1a30; --line:#1d3557; --txt:#e6edf7; --mut:#8aa0bf; --cy:#4fd1e8; --violet:#a78bfa; --buy:#3ddc97; --sell:#ff5c7a; --gold:#ffc857;` mono font `'JetBrains Mono', ui-monospace, Consolas` for numbers. Card-based layout, top header + ticker, view tabs, responsive (mobile portrait/landscape), toasts for feedback, modals for news summary/guide. **Mobile layering:** `#chart`/`.mgc` aur `.ofchart`/`.ofgc` par `isolation:isolate` (GoCharting SDK ke z-index 2000/9999 layers trade plan/quick ticket/chat/load overlay ko cover na karein); `.chartwrap` bhi isolated. Trade plan root selector `#tradePlan` hai (generic `.tp` class se chip class collision avoid); profit chips `.tp-chip.win`.
- **Header:** brand/title, market status, **view tabs** `Deck` / `🌊 Order Flow` (`data-view="deck"|"orderflow"`), buttons: **🧭 Features** (Feature Assistant), **🧠 AI Brain**, **🎬 Video → Text**, **💬 Chat**, symbol/TF selectors, refresh/analyze.
- **Keyboard:** `/` = AI chat kholo, `Esc` = chat ya chart ticket band karo.
- **Disclaimer (hamesha visible):** "Sirf analysis aur educational purpose ke liye. Ye financial advice nahi hai aur koi order place nahi karta."
- **Boot:** `boot.js` shell wiring (`#tabs` click etc.), saved state restore, initial loads.

### 5.2 Stack, repo files aur run

- **Backend:** Python 3.10+ (Windows), Flask, requests, pandas, yfinance; optional faster-whisper alag venv me; SQLite (`brain.db`).
- **Frontend:** vanilla JS (koi framework/bundler nahi), classic `<script>` globals (core.js pehle load hota hai, uske functions global), **GoCharting SDK chart** (main deck + Order Flow `gchart` mode, demo key + internet; data hamare `/api/candles` se), HTML5 canvas charts (Order Flow Simple/Full + main deck fallback), Three.js r128 CDN (globe). TradingView widget hata diya gaya (free widget NSE/BSE symbols nahi dikhata tha).
- **Files (zip snapshot me 31 entries: 26 source files + ye doc + `fonts/ibm-plex-mono/` ke 3 woff2 + `OFL.txt`):**

| File | Role |
|---|---|
| `server.py` | Flask app: static serve, `/api/*` routes, candle fetch (Delta/Yahoo/Angel), prices, funding, depth, news RSS + AI summary, brain API, chat, Telegram, transcribe orchestration, port/host config |
| `brain.py` | AI Brain SQLite logic: signals save/evaluate, knowledge chunking/add/search/toggle/delete, summary, chat context |
| `transcribe_worker.py` | Local video/audio → text worker (faster-whisper), runs in `.venv-transcribe`, progress `state.json` |
| `index.html` | Main deck markup: header, view tabs, panes, Order Flow view, modals, script tags (lang="hi") |
| `transcribe.html` | Standalone `/transcribe` page (drag-drop, model/language select, live transcript, copy/download) |
| `style.css` | Dark neon theme, all layout/components/responsive |
| `core.js` | Utils (`$`, `esc`, `store`, formatters, toast), symbols/static data (`DSYM`, `INDIA`, `FX`, `TF`), `state`/`saveState` (`td2_state`), candle API (`klFor`, `kl`), indicators (`ema`, `rma`, `rsi`, `calc`, `avg`, `sma`, `sdv`, `atr`), NRC/WRC detection, **strategies/backtests 1–52 + AI Composite**, `OF_STRATS` (15 order-flow rows), `SDESC` (Hinglish logic), `marketProfileVA`, `mrAllowed`, run/bt |
| `app.js` | Deck panels: prices (PR), watchlist, chart glue, AI signal, multi-timeframe, sessions, **Strategy Lab** rendering + row click → trade plan, note text |
| `chart.js` | **Main deck chart:** GoCharting SDK controller (`MGC`, `mgcShow`/`mgcCreate`/`mgcDatafeed`/`mgcPushBar`/`mgcTick`/`mgcFail`/`mgcRetry`/`mgcSuspend`/`mgcReset`) for all symbols (Crypto/Forex/India) + built-in canvas **fallback** (candles + EMA20/50 + optional EMA60/260 + volume + paper position SL/TP/entry lines + crosshair OHLC) when SDK fails/offline |
| `tradeplan.js` | Strategy → Chart trade plan: overlay zones (Entry, SL, T1, T2), side, right price tags, "NOW entry" line, logic card, historical stats (setup count, target/SL hit rate, bars range), **Class 11 pullback card** (`tpPullbackHint` + `pbCard`) |
| `orderflow.js` | **Order Flow tab module**: `OF` state, metrics/levels/bias, Read card, 15-row table + selected detail, analysis, canvas chart (**Simple/Full**), **GoCharting SDK chart mode** (`OF_GC`, `ofGcDatafeed`, `ofGcCreate`, `ofGcShow`, `ofGcPushTick`), legend, view switch (`showView`), wiring (`bindOrderFlow`) |
| `fonts/ibm-plex-mono/` | GoCharting SDK ke local **IBM Plex Mono** fonts (`IBMPlexMono-400/500/600.woff2`) + `OFL.txt` (SIL Open Font License); `server.py` `/ibm-plex-mono/<name>` route se serve hote hain (SDK root-relative `ibm-plex-mono/...` maangta hai) |
| `market.js` | Alerts (toast + beep + notification + optional Telegram; `td2_alerts`, `td2_tg`), funding/OI, live order book, news feed + AI summary modal |
| `scanner.js` | Market scanner: whole watchlist → RSI, EMA trend, 20-bar breakout/breakdown, volume spike, AI score; row click → chart |
| `portfolio.js` | Paper portfolio: $10,000 virtual, long/short, live P&L, SL/TP auto-close, equity curve, win rate, India INR ⇄ USD conversion; `td2_port` |
| `desk.js` | Risk calculator (size, notional, leverage, R:R; India INR→USD; auto-fill live/ATR; send to journal/portfolio; `td2_risk`) + Trade journal (open/closed, P&L, win rate, avg R, CSV; `td2_journal`) |
| `playbook.js` | PDF Playbook: CPR + Straddle planner, Option Payoff calculator, R-Multiple Expectancy, PDF Setups Scanner (Bollinger hammer/star 1h, CPR wide/tight 1d, 5m gap setups) |
| `globe.js` | 3D globe (Three.js r128; textures CDN + generated-Earth fallback), city markers, session rings, 24h timeline, city clocks, open/closed |
| `chat.js` | AI chat: `hist`, live context builder (chart, signal, MTF, lab, risk, portfolio, strategy plan, **Feature Assistant snapshot**), `/api/chat` |
| `guide.js` | Feature Assistant: **29 cards** — har card me "Kya karta hai", "Abhi kya kar raha hai" (live status), "Kaise use karein"; search, category filter, 📍 Kholo, 🤖 Poochho; panel khula ho to 2.5s refresh |
| `brain.js` | AI Brain UI: signals list + outcomes, win rate stats, knowledge docs (add/upload/toggle/delete), brain line in signal panel, refresh/evaluate |
| `boot.js` | Boot/wiring: shell tabs, initial state restore, first loads |
| `requirements.txt`, `requirements-transcribe.txt` | Python deps (`flask`, `requests`, `pandas`, `yfinance`; faster-whisper stack) |
| `run.bat` | Windows launcher: Python dhoondho (py/phython), deps install/check, `server.py` chalao, mobile URL print |
| `README.md` | Full Hinglish docs (run, mobile, features, order flow theory/strategies, approx disclosures) |

- **Not in zip/git (excluded):** `config.json` (keys), `brain.db*`, `.venv*`, `.whisper-models`, `transcribe_jobs/`, `__pycache__`, `*.bak`, backup JS, `build_zip.py`, `make_zip.py`, zip khud, nested `trading-deck-v2/` copy.
- **Run:** `config.json` copy/banao (AI optional), `run.bat` double-click ya `pip install -r requirements.txt && python server.py`; browser `http://127.0.0.1:5000`. Alag port: `set PORT=5055` ya config `"port"`. Mobile: same Wi-Fi, `http://<PC-IP>:5000` (config `"host": "0.0.0.0"`; sirf trusted Wi-Fi, koi login nahi).

### 5.3 Deck view ke features (sab preserve karne hain)

| Feature | Spec (what to build/keep) |
|---|---|
| **Watchlist + ticker** | Crypto (Delta: BTCUSD, ETHUSD, SOLUSD, XRPUSD, BNBUSD), India (NIFTY 50, BANK NIFTY, SENSEX, RELIANCE, TCS, HDFC BANK, INFY, ICICI BANK, SBIN, ITC), Forex/Gold (EUR/USD, GBP/USD, USD/JPY, AUD/USD, USD/INR, Gold); live prices, 1h sparkline, ~3s refresh; click = chart |
| **Chart** | Timeframes 5m/15m/30m/1h/4h/1d; **GoCharting SDK chart har symbol par** (Crypto, Forex/Gold, India NIFTY/BANK NIFTY/SENSEX/stocks) — data `/api/candles` se, SDK toolbar se indicators/drawings/chart types; SDK load/init fail ya 15s timeout par **built-in canvas fallback** (candles + EMA20/50 + optional EMA60/260 + volume + paper position entry/SL/TP lines + crosshair OHLC) + `↻ GoCharting` retry chip; studies chips sirf fallback me |
| **Studies** | Fallback canvas studies: EMA 20/50, EMA 60/260, Volume (`td2_studies`); GoCharting SDK chart me indicators/drawings SDK ke toolbar se |
| **Quick LONG / SHORT ticket** | Chart toolbar ▲ Long / ▼ Short → paper ticket: live entry, ATR-based ya selected strategy ka SL/TP, 1% risk se qty, R:R preview; confirm → paper position + chart ke neeche position chip (entry, SL, TP, live P&L) |
| **AI signal** | EMA 20/50 + MACD + RSI composite score (+2 BUY / −2 SELL / beech HOLD), ATR(14) ke saath Hinglish explanation; **🧠 Brain line** (setup ka past track record, confidence % = history + MTF alignment + score, matched strategy rules); Telegram share |
| **AI Brain** | Panel: Signal Memory (har BUY/SELL signal + auto-evaluated outcome win/loss/neutral + return, MFE, MAE → win rate, avg return, pending), Knowledge Base (paste/upload notes, transcripts; ON/OFF/delete), AI chat memory; ↻ Refresh/Evaluate; server background ~90s me pending evaluate |
| **Multi-timeframe (MTF)** | 15m / 1h / 4h / 1d ke alag scores + confluence summary; cell click = TF change |
| **Quick backtest** | Strategy chuno, last ~1000 candles, fees included, buy & hold se compare |
| **Strategy Lab** | **53 rows** (AI Composite + 1–52): abhi ka vote, return, win%, trades, max DD, ATR-based trade plan (SL / T1 / T2); heading "52 strategies + AI composite"; row click → chart trade plan; chhote sample warning |
| **Chart Trade Plan** | Row click par chart par (desktop overlay; mobile par body.tp-open se chart `min(78dvh, 660px)` tak bada, sticky header ke neeche scroll, info cards internal scroll): Entry/SL/T1/T2 zones + right price tags + NOW line + side (LONG/SHORT) + logic card ("ye target kyun" + pichhle setups ka record) + historical stats (setup count, target/SL hit rate, bars range); chat ke `▲ LONG paper` / `▼ SHORT paper` buttons ticket fill karte hain; QR/setup details chart par |
| **NRC/WRC** | Lab rows 37 (NRC Breakout) + 38 (WRC Failure) + detailed SDESC logic; NRC/WRC detection functions `core.js` me |
| **Order Flow tab** | Alag view (Section 5.4) — **15 rows** |
| **Market scanner** | Ek click me poora watchlist: RSI, EMA trend, 20-bar breakout/breakdown, volume spike, AI score; row click = chart |
| **Paper portfolio** | $10,000 virtual; long/short at live price; SL/TP auto-close; live P&L; equity curve; win rate; India symbols INR me quote + live USD/INR se USD accounting; localStorage `td2_port`; **koi real order nahi** |
| **Risk calculator** | Capital (USD), risk %, entry, SL, target → position size, notional, leverage, R:R; live price/ATR auto-fill; ek click me journal/portfolio; India entry/SL INR me, size/risk USD me; `td2_risk` |
| **Trade journal** | Open/closed trades, P&L, win rate, avg R; CSV export; localStorage `td2_journal` |
| **Alerts + Telegram** | Price upar/neeche cross → toast + beep + browser notification; optional Telegram message; `td2_alerts`, `td2_tg` |
| **Funding & OI** | Delta Exchange mark price, funding rate (annualised), open interest, 24h range |
| **Live order book** | Delta top 8 bids/asks, spread, bid/ask imbalance; 2.5s refresh |
| **Global markets** | 3D globe (drag/zoom/tap city → chart), 24h session timeline, city clocks, market open/closed |
| **News + AI summary** | RSS latest markets + crypto news, category tabs, 3-min refresh; kisi bhi news par click → modal: Hinglish AI summary + market impact (bias, affected sectors, kya dekhna hai) |
| **AI chat** | `/` ya 💬 (mobile floating button); context: chart, signal, MTF, lab, risk, paper portfolio, selected strategy plan, Feature Assistant live snapshot (`featureGuide`) → `/api/chat`; Hinglish jawab. Mobile: `visualViewport` se keyboard ke upar fit, `#ci` 16px (iOS zoom nahi), reply ke baad touch par keyboard force-focus nahi |
| **Feature Assistant** | Header 🧭 Features → **29 cards** (list neeche); search (`scanner`, `WRC`, `RDB`, `risk`...), category filter (Chart & Signals, Strategies, Market Data, Trading & Risk, Playbook, AI & Tools); 📍 Kholo = panel band + scroll + highlight; 🤖 Poochho = chat me live status ke saath sawaal; 2.5s live refresh; Esc/✕/backdrop close |
| **Video → Text** | `/transcribe`: drag-drop video/audio (mp4, mkv, mov, webm, mp3, wav, m4a...), model Small/Medium/Turbo, language Auto/Hindi/English, "Text me badlo" → live transcript with timestamps, Copy, .txt download (timestamps on/off); 100% local; upload delete after transcription; transcript `transcribe_jobs/` me + Brain knowledge me auto-save |
| **PDF Playbook tools** | (1) **CPR + Straddle Plan**: Prev H/L/C (manual ya daily se auto), Pivot=(H+L+C)/3, BC=(H+L)/2, TC=2×Pivot−BC, width=|TC−BC|; wide filter width ≥ 0.5×ATR14; wide-CPR short straddle rules (Bank Nifty 10:05 entry, +40 pts per-leg SL, 3:10 exit; Nifty +50% SL variant); optional premium se ATM/BE planner. (2) **Option Payoff**: 9 presets (Bull Call/Bear Put debit, Bear Call/Bull Put credit, Long/Short Straddle, Long/Short Strangle, Iron Condor), 4 editable legs, lot size × lots, net debit/credit, breakevens, payoff chart+table; default premiums sirf BS example (IV 15%, 7 din). (3) **R-Multiple Expectancy**: E = Win%×AvgWinR − Loss%×AvgLossR, total R, breakeven win rate, edge, ~return @1% risk; journal se auto-fill. (4) **PDF Setups Scanner**: Bollinger+Hammer/Star (1h; hammer = lower wick BB ke bahar + close BB middle ke neeche; shooting star mirror; Watch = latest candle, Confirmed = next candle ne pattern high/low ke paar close kiya; target = BB middle), CPR Wide/Tight (1d), Gap Open Setups (5m; latest session ka first 5m candle vs prev day high/low; Full Gap Up/Down, Failed Gap; target = trigger ± first-candle range) |
| **Sessions** | Global market session timeline (Asia/London/NY etc.) + open/closed status |

**Main deck GoCharting chart (TradingView replacement)**
- **Kyun:** TradingView ka free widget NSE/BSE symbols par "This symbol isn't available here" deta tha. Ab main deck chart har symbol ke liye official GoCharting SDK (`GoChartingSDK.createChart('#mgcChart', cfg)`) use karta hai; SDK helpers (`ofGcLoadSdk`, `OF_GC_TF`, `OF_GC_LICENSE`, `OF_GC_EXCLUDE`, `ofGcBarsResult`) `orderflow.js` se reuse hote hain (chart.js pehle load hota hai, calls boot ke baad).
- **Config (`mgcCreate`):** `{ symbol: info.full_name, interval: OF_GC_TF[state.tf] || '1h', datafeed: mgcDatafeed, licenseKey: OF_GC_LICENSE, theme: 'dark', debugLog: false, autoSave: false, exclude: { indicators: OF_GC_EXCLUDE }, appCallback, onReady, onError }`; `MGC_TIMEOUT_MS = 15000` watchdog, `MGC_REFRESH_MS = 45000` cache refresh, `mgcSig()` = `src|sym`, `MGC.key` = `sig|tf`.
- **Data:** `mgcCtx()` (`chartSym`/`state` se `{src, sym, tf}`) → `klFor(src, sym, tf, 1000)`; `mgcSymbolInfo()` `exchange:segment:cleanSym` (`NSE`/`BSE` + `EQUITY` India, `DELTA` + `FUTURE` crypto, `FX` + `FOREX` fx), session `0915-1530` + `Asia/Kolkata` India warna `24x7` + `Etc/UTC`, `intraday_multipliers ['5','15','30','60','240']`, `supported_resolutions ['5','15','30','60','240','1D']`, `valid_intervals ['5m','15m','30m','1h','4h','1D']`; `mgcDatafeed.getBars` `mgcBarsResult`/`ofGcBarsResult` se ms→sec UDF bars deta hai. Live tick par `mgcTick()` → har subscriber ko updated last bar (`mgcPushBar`) + 45s me `mgcRefresh()`.
- **Show/fallback (`mgcShow`):** key badla → purana chart `mgcDestroyChart()` (`chart.destroy()` + SDK React root unmount + `innerHTML=''`), naya `mgcCreate()`; ready hone tak `#mgcLoad` overlay "GoCharting chart load ho raha hai…"; SDK load/init/onError/timeout fail → `mgcFail()` → `MGC.fallback=true` + `MGC.fallbackSig=sig` + toast + built-in canvas fallback (`#tdChart`, `#studies` chips visible, label `· built-in fallback`, `#gcRetry` chip visible). `#gcRetry` click = `mgcRetry()` (fallback clear karke GoCharting dobara try). Unknown globe symbol (dashboard feed me nahi, jaise `SP:SPX`) → `#mgcLoad` overlay "feed me nahi hai" + `↩ Current symbol` button (`data-mgc="back"`), koi chart create nahi hota.
- **View switch:** `showView()` Order Flow me jaate hi `mgcSuspend()` (destroy, `MGC.key=''`), deck par wapas aate hi `mgcReset()` + `renderChart()` (zero-size hidden render se bachne ke liye). `renderChart()` key `'gc|' + chartSym + '|' + state.cur + '|' + state.curSrc + '|' + state.tf + '|' + studies.join(',')`; `#tvLink` ab "GoCharting ↗" (`https://gocharting.com/`).
- **Fallback studies:** `STUDY_DEFS` sirf wahi jo canvas draw karta hai — `ema` (EMA20/50), `ema60260` (EMA60/260), `vol` (Volume); purani saved unknown ids filter ho jati hain, empty → `['ema']`.

**Feature Assistant ke 29 cards (ids):** `watchlist`, `chart`, `studies`, `quick-ticket`, `ai-signal`, `brain`, `mtf`, `quick-backtest`, `lab` (Strategy Lab 52 + AI Composite), `tradeplan` (Chart Trade Plan), `nrcwrc`, `rdelta` (Order Flow approx strategies), `orderflow` (Order Flow Tab), `scanner`, `portfolio`, `risk`, `journal`, `alerts`, `funding`, `orderbook`, `globe`, `news`, `ai-chat`, `guide` (ye panel khud), `video`, `cpr`, `payoff`, `expectancy`, `pb-scanner`. Har card ka live status seedha dashboard state se aata hai (current signal/score, MTF alignment, scanner ka last scan, lab ka last run, portfolio equity, risk calc, news count, brain signals/docs, AI provider, Whisper ready, etc.).

### 5.4 Order Flow tab — detailed spec (heart of this project)

**Entry & layout**
- Header view tabs se `Order Flow` select → deck view hide, `#viewOrderFlow` (ya equivalent) show; `OF.view`; last view `td2_view` me saved.
- Top bar: symbol select (`#ofSym`, Deck ke symbol list se sync), timeframe chips (`#ofTf`: 5m/15m/30m/1h/4h/1d, deck `state.tf` se sync), **Analyze / ↻** button, meta `#ofMeta` ("N candles · updated HH:MM"), stamp `#ofStamp` ("Updated HH:MM"), message `#ofMsg`.
- Chart card: title `#ofChartLbl` ("SYMBOL · TF · Source"), **mode chips** `#ofMode`: `Simple` (default) | `Full` | `GoCharting` (persist `td2_ofmode` = `simple` / `full` / `gchart`); **overlay chips** `#ofOpts` (sirf Full me visible; persist `td2_ofopts`): `EMA`, `Levels`, `Δ proxy`, `CVD`, `Signals`, `Absorption`; **window chips** `#ofWins`: `80` / `140` (default) / `220` (persist `td2_ofwin`; GoCharting me hidden kyunki SDK khud zoom/pan karta hai); legend `#ofLegend` (mode ke hisaab se `ofRenderLegend`). Chart container `#ofChart` me canvas `#ofCanvas` + GoCharting mount `#ofGcChart` + loading/error overlay `#ofGcLoad`.
- Defaults (`OF_OPTS_DEF`): `{ ema:true, levels:true, delta:true, cvd:true, signals:true, absorb:true }` (Full). **Simple (`OF_SIMPLE_OPTS`)**: `{ ema:false, levels:true, delta:true, cvd:false, signals:true, absorb:false }`.
- **Simple legend:** levels (30m India par "Value Area (VAH/POC/VAL) + PDH/PDL", warna "20-bar Support / Resistance"); "▲ BUY ▼ SELL ● exit — <selected strategy>"; "▮/▮ Δ proxy (approx, niche)"; "Simple view — Full view me EMA, CVD, volume, absorption bhi".
- **Full legend:** EMA20 / EMA50; ◆ Absorption (wick proxy); ▲ BUY entry ▼ SELL entry ● exit (selected strategy); VA High/Low, POC, PDH/PDL; Δ proxy bars / CVD proxy line (approx).
- **GoCharting legend:** "📈 GoCharting SDK chart — candles dashboard data se"; "Toolbar: indicators · drawings · chart type"; "Strategy markers + Δ proxy ke liye Simple / Full"; "Demo SDK key · internet chahiye · <status: load ho raha hai… / ready / ⚠ error>".

**Read card (`#ofProfile` — "Order Flow Read")** — 5 stat tiles:
1. **OF Bias (approx)** — label + `bull vs bear signals · votes (buy rows)B/(sell rows)S` (calculation Section 3.5).
2. **Delta proxy (last candle)** — value (compact K/M/B format if volume, warna decimal), note "CLV × volume (approx)" ya "CLV proxy (volume data nahi)".
3. **CVD proxy (20-bar change)** — `cvd[last] − cvd[last−20]`, note "cumulative delta approx".
4. **Last candle** — tag ("Selling absorbed" / "Buying absorbed" / "Buying momentum" / "Selling momentum" / "Normal candle") + note + `CLV x.xx`.
5. **Structure / Value Area** (wide) — 30m India: "Balance day — open prev VA ke andar → MR Buy prev-day low / MR Sell prev-day high plan (IGB/IGS confirm) · VAH … · POC … · VAL … · PDH … / PDL …" ya "Imbalance day — open prev VA ke bahar → MR avoid; R-Delta (RDB/RDS) setups dekho · …" ya "Previous day Value Area (TPO approx) · …"; warna "20-bar Support / Resistance · Support … (x.x×ATR neeche) · Resistance … (x.x×ATR upar) · Value Area sirf 30m India par".

**Strategy table (`#ofStratOut`)** — 15 rows (`OF_STRATS` order), columns: **Strategy | Setup (badge) | Abhi | Return | Win% | Trades | Max DD**; count `#ofStratCount` ("15 strategies · SYM · TF"). Row click → select (`OF.sel`), chart par uske markers + `#ofSelInfo` detail (Section 5.4 "Selected detail").

**Selected detail (`#ofSelInfo` + `#ofSelVote`)**
- Header: strategy name + vote (`▲ BUY` / `▼ SELL` / `– NEUTRAL`); stats row (Return %, Win %, Trades, Max DD %).
- "Last signal: BUY entry / SELL entry / EXIT · <time> · close <price>" (last signal transition candle, `tdcFmtTime`).
- Warnings: MR warning (non-30m-India), sample warning (`n < 5`).
- Logic: `SDESC[sel]` (Hinglish, approx disclaimer ke saath).
- Footer: "Chart par: ▲ BUY entry · ▼ SELL entry · ● exit; halka shaded area = position active (approx signals)."

**Chart (`ofDraw`, canvas)**
- Candles last `OF.win` candles (80/140/220) with right price scale + time axis; crosshair/feel free hover.
- **Simple mode:** candles + levels (VAH/POC/VAL/PDH/PDL/Day Open — ya 20-bar S/R) + selected strategy ke **BUY ▲ / SELL ▼ entry markers aur ● exit markers** + **active-position shading** (jab strategy ka signal vector position hold kar raha ho) + **neeche Δ proxy histogram** (positive/negative colors). Hover tooltip: **O / H / L / C + Δ + Signal** (selected strategy ka current signal at that candle).
- **Full mode:** upar ke saare overlays (EMA20/50 lines, levels, delta bars, CVD line, signals + shading, absorption markers ◆, volume bars) + hover.
- Legend mode ke hisaab se auto-update; chart resize par redraw; empty/loading/error state `#ofMsg`.

**GoCharting SDK chart (`gchart` mode — teesra chart mode)**
- **Kyun SDK (iframe nahi):** `https://gocharting.com/terminal?ticker=...` `X-Frame-Options: DENY` deta hai, isliye iframe me embed nahi ho sakta. Official **GoCharting SDK** (UMD bundle) use hota hai: `https://gocharting.com/sdk/library/demo-550e8400-e29b-41d4-a716-446655440000/index.umd.js` (~4 MB, pehli baar internet se) → `window.GoChartingSDK.createChart('#ofGcChart', cfg)`.
- **Config:** `{ symbol: info.full_name, interval: OF_GC_TF[OF.tf], datafeed: ofGcDatafeed, licenseKey: OF_GC_LICENSE ('demo-550e8400-e29b-41d4-a716-446655440000'), theme: 'dark', debugLog: false, autoSave: false, exclude: { indicators: OF_GC_EXCLUDE (22 unavailable indicators) }, appCallback, onReady(chart), onError(err) }`; `window.passiveeventlisteners = false` script inject se pehle. **`autoSave: false` zaroori hai** — warna SDK sessionStorage layout restore karke naye `interval`/`symbol` ko purane chart se override kar deta hai (jaise 1h maangne par 30m). Demo key sirf evaluation ke liye — production me apna license + `OF_GC_LICENSE`/`OF_GC_SDK` badlo.
- **Lazy load:** SDK script sirf jab pehli baar GoCharting chip dabao; `ofGcLoadSdk()` promise cache karta hai (fail par reset taaki retry ho sake). `onReady(chart)` par overlay hatao + status `ready`; `onError` / createChart throw / **20s watchdog timeout** par `ofGcFail(msg)` → overlay `⚠ <err> — Simple ya Full view use karo (ya GoCharting / 🔄 Analyze dobara dabao).` + legend me `⚠ error`; Simple/Full hamesha kaam karte hain.
- **Candles = dashboard data:** `ofGcDatafeed` — `resolveSymbol(name, onResolve, onError)` → `ofGcSymbolInfo()`; `searchSymbols(input, exchange, type, cb)` → `{searchInProgress:false, items:[{symbol,key,full_name,description,exchange,segment,type,ticker}]}` (sirf current symbol hit); `async getBars(symbolInfo, resolution, periodParams)` → UDF `{s:'ok', t, o, h, l, c, v}` (timestamps **seconds** me) ya `{s:'no_data', nextTime:null}` / `{s:'error', errmsg}`; `subscribeBars(symbolInfo, resolution, cb, uid)` → `OF_GC.subs[uid] = cb`; `unsubscribeBars(uid)` → delete.
- **Symbol info:** `exchange` = `DELTA` (delta) / `FX` (fx) / `NSE` (in/angel); **`segment`** = `FUTURE` (delta) / `FOREX` (fx) / `EQUITY` (India); `full_name = exchange:segment:SYMBOL` (spaces → `_`); session `0915-1530` + `Asia/Kolkata` India par warna `24x7` + `Etc/UTC`; `intraday_multipliers: ['5','15','30','60','240']`; `supported_resolutions: ['5','15','30','60','240','1D']`; `exchange_info.valid_intervals: ['5m','15m','30m','1h','4h','1D']`; `tick_size 0.01`, `max_tick_precision 4`, `quote_currency` INR/USD. `segment` missing ho to SDK warning deta hai — isliye zaroori hai.
- **Resolution map (`ofGcTfFromResolution`):** object `{scale, units}` ya string — `5m/15m/30m/1h/4h/1D`; TF string map `OF_GC_TF = {'5m':'5m','15m':'15m','30m':'30m','1h':'1h','4h':'4h','1d':'1D'}`. Unknown resolution → `no_data`.
- **Data source:** `getBars` me agar `tf === OF.tf` aur `OF.k` mojood hai to wahi `OF.k`; warna `klFor(src, sym, tf, 1000)`; `ofGcBarsResult(k, firstDataRequest, from, to)` ms→sec, duplicate timestamps hata kar, `from/to` filter (firstDataRequest par saare candles), non-finite OHLC skip. `getBars` error par `{s:'error', errmsg}`.
- **Recreate key:** `sym|tf|src|OF.k.length|first[0]|last[0]` (`OF_GC.key`); data/symbol/TF badla → `ofGcDestroy()` + naya chart; same key + ready → kuch mat karo. `ofGcDestroy` subs clear, timer clear, `chart.destroy()`, SDK React root `unmountComponentAtNode(#ofGcChart)`, `innerHTML=''`.
- **Live tick:** `ofTick()` me gchart mode par `ofGcPushTick()` → har subscriber ko bar `{time: sec, open, high, low, close, volume}` (OF.k ka last candle jo live price se update hua).
- **UI sync:** `ofDraw()` gchart branch me `#ofCanvas` + `#ofOhlc` hide, `#ofGcChart` show, `ofGcShow()`; Simple/Full me `#ofGcChart` + `#ofGcLoad` hide, canvas show. `ofSyncChips()`: `#ofOpts` sirf Full me, `#ofWins` gchart me hidden. Mode `td2_ofmode` me persist (`simple`/`full`/`gchart`); error state me GoCharting chip ya Analyze dobara dabane par retry.
- **Fonts (no 404):** SDK global CSS `IBM Plex Mono` 400/500/600 ke liye root-relative `ibm-plex-mono/IBMPlexMono-{400,500,600}.woff2` maangta hai (Chromium woff2 use karta hai; ttf fallback optional). Isliye `fonts/ibm-plex-mono/IBMPlexMono-{400,500,600}.woff2` (jsDelivr `@fontsource/ibm-plex-mono@5` se) + `OFL.txt` repo me hain aur `server.py` ka `GET /ibm-plex-mono/<path:name>` route `fonts/ibm-plex-mono/` se `send_from_directory` karta hai. Bina iske console me 6 font 404 aate hain.

**Analysis flow (`ofAnalyze`)**
- Symbol/TF/state change par queue-safe fetch: `klFor` se candles → `OF.k`, `OF.D`; `ofMetrics(D)`; `ofLevels(D)`; har `OF_STRATS` ke liye `run(name, D)` → signal vector + `bt` stats → row `{name, now, ret, win, n, dd}`; `OF.sgn[name] = signals`; bias; selected strategy default (pehla row ya pichhla selected agar valid ho); render profile/table/detail/chart/legend; `OF.at = Date.now()`.

**MR filter:** Order Flow tab par MR rows non-30m-India symbol par bhi table me dikhte hain, par `now = 0`, stats flat, aur detail me warning.

**Honesty:** Order Flow tab me kahin bhi real footprint/delta ka claim nahi — legend/read card/SDESC/README sab me `approx`.

### 5.5 Backend / API spec (`server.py`)

- **Static:** `GET /` → `index.html`; `GET /<any(ASSETS)>` → allowed asset files (ASSETS tuple: `style.css`, `core.js`, `app.js`, `desk.js`, `market.js`, `scanner.js`, `portfolio.js`, `playbook.js`, `globe.js`, `chat.js`, `guide.js`, `tradeplan.js`, `orderflow.js`, `brain.js`, `chart.js`, `boot.js` + `transcribe.html` alag page). Naya JS file banao to `ASSETS` me add karo (server restart zaroori). **Fonts:** `GET /ibm-plex-mono/<path:name>` → `send_from_directory(BASE/fonts/ibm-plex-mono, name, max_age=604800)` (GoCharting SDK ke local IBM Plex Mono fonts; `fonts/` zip me include hota hai).
- **Data sources:**
  - **Delta Exchange** (`https://api.india.delta.exchange`): crypto candles (5m/15m/30m/1h/4h/1d), prices, funding/OI, order book/depth.
  - **Yahoo Finance:** India NSE/BSE symbols (`^NSEI`, `^NSEBANK`, `^BSESN`, `RELIANCE.NS`, `TCS.NS`, `HDFCBANK.NS`, `INFY.NS`, `ICICIBANK.NS`, `SBIN.NS`, `ITC.NS`; quotes ~15 min delayed), FX/Gold (`EURUSD=X`, `GBPUSD=X`, `USDJPY=X`, `AUDUSD=X`, `USDINR=X`, `GC=F`).
  - **Angel One SmartAPI (optional):** config me `angel_api_key`, `angel_client_id`, `angel_password`, `angel_totp`; live NSE/BSE data; `src=angel`; MR filter me `in` ya `angel` dono allowed; order placement code ready but dashboard koi order nahi karta.
  - **Candle cache:** TTL delta 20s, fx 60s, india 30s, angel 30s; `limit` 20–1500.
- **Endpoints (existing):**

| Method & path | Purpose |
|---|---|
| `GET /` | Dashboard HTML |
| `GET /<asset>` | Static assets (ASSETS whitelist) |
| `GET /ibm-plex-mono/<name>` | GoCharting SDK ke local IBM Plex Mono fonts (`fonts/ibm-plex-mono/`) |
| `GET /transcribe` | Video → Text page |
| `GET /api/transcribe/info` | Whisper/model/venv status |
| `POST /api/transcribe` | Upload video/audio, job start |
| `GET /api/transcribe/status/<job_id>` | Live transcript + progress |
| `POST /api/transcribe/cancel/<job_id>` | Job cancel |
| `GET /api/transcribe/download/<job_id>` | Transcript `.txt` download |
| `GET /api/candles?src=&sym=&tf=&limit=` | OHLCV candles (Delta/Yahoo/Angel), `{t,o,h,l,c,v,tf,src}` |
| `GET /api/prices` | Watchlist live prices |
| `GET /api/funding` | Delta funding/OI |
| `GET /api/angel-check` | Angel config/connection check |
| `GET /api/depth` | Delta order book depth |
| `GET /api/news` | RSS news feed |
| `POST /api/news/summary` | AI Hinglish news summary + impact |
| `POST /api/brain/signal` | Save AI signal to Brain |
| `GET /api/brain/summary` | Brain stats/signals/knowledge summary |
| `POST /api/brain/refresh` | Evaluate pending signals |
| `POST /api/brain/knowledge` | Add knowledge doc (text / transcript) |
| `DELETE /api/brain/knowledge/<id>` | Delete doc |
| `POST /api/brain/knowledge/<id>/toggle` | ON/OFF doc |
| `GET /api/brain/search?q=` | Search knowledge chunks |
| `GET /api/status` | Dashboard/feature status (provider, whisper, etc.) |
| `POST /api/chat` | AI chat with live context (Hinglish) |
| `POST /api/telegram` | Telegram message send |

- **Config (`config.json`, repo me nahi):** `provider` (gemini/anthropic/openai/ollama/deepseek), `gemini_api_key`, `gemini_model`, `anthropic_api_key`, `model`, `openai_api_key`, `openai_base_url`, `openai_model`, `ollama_base_url`, `ollama_model`, `deepseek_api_key`, `deepseek_model`, `telegram_bot_token`, `telegram_chat_id`, `port`, `host`, `angel_api_key`, `angel_client_id`, `angel_password`, `angel_totp`. AI optional — baaki sab bina key ke chalta hai. `config.json` ka example/template repo me ho (blank keys) taaki naya user copy kare, par asli keys kabhi commit na ho. **Gemini model fallback:** auto selection stable flash/flash-lite models leta hai (`omni`, `preview`, `exp`, `image`, `tts`, `live`, `thinking` skip); configured `gemini_model` pehle try hota hai, phir last working model, phir baaki available flash models; 404/quota/5xx par agla model try hota hai aur quota wale model ko kuch der skip kiya jata hai (`_gemini_models`, `_chat_gemini` in `server.py`).
- **News:** RSS fetch + category tabs; har news click par AI summary modal (bias, affected sectors, kya dekhna hai).
- **Chat:** `/api/chat` ko frontend se context snapshot milta hai (chart, signal, MTF, lab, risk, portfolio, selected plan, featureGuide); Brain knowledge search se relevant snippets + signal stats + recent symbol signals bhi inject hote hain.
- **Transcribe:** `server.py` job start karta hai `.venv-transcribe` ke python se `transcribe_worker.py` (faster-whisper), progress poll; upload delete; transcript save + Brain me add.

### 5.6 AI Brain spec (`brain.py`, `brain.db`)

- **SQLite `brain.db`** (local only, git/zip me nahi): signals (symbol, tf, score, price, indicators, MTF, reasons, ts, outcome, return, MFE, MAE, evaluated_at) + knowledge docs (title, text, source, active, chunks) + chat memory.
- **Signal memory:** har AI BUY/SELL signal save; candles se auto-evaluate (win/loss/neutral + return, MFE, MAE); stats: win rate, avg return, pending count.
- **AI signal me memory:** signal panel me 🧠 Brain line — setup ka past track record + **confidence %** (history + MTF alignment + score) + aapke strategy notes se matched rules.
- **Knowledge base:** paste notes / upload `.txt/.md/.csv/.json` / video transcripts; chunked; ON/OFF/delete; AI chat me active docs ke relevant snippets.
- **Current docs (26 total):** 14 order-flow docs (ids 2, 3, 5, 6, 7, 24–32) + doc 4 (Class 2 settings) + 11 PDF notes (13–23). Naya order-flow material aaye to `POST /api/brain/knowledge` ya Brain UI se add karo.
- **Background:** server ~90s me pending signals evaluate karta hai; UI me ↻ Refresh/Evaluate.
- **Boundary:** Brain knowledge docs AI chat ke liye strategy rules ki tarah use hote hain — financial advice nahi.

### 5.7 Frontend state & localStorage keys

| Key | Kya store hota hai |
|---|---|
| `td2_state` | Selected symbol/source, TF, studies? (deck `state`) |
| `td2_view` | Last view: `deck` / `orderflow` |
| `td2_ofmode` | Order Flow chart mode: `simple` (default) / `full` / `gchart` (GoCharting SDK) |
| `td2_ofopts` | Full-mode overlay toggles `{ema, levels, delta, cvd, signals, absorb}` |
| `td2_ofwin` | Order Flow chart window: 80 / 140 / 220 |
| `td2_studies` | Chart studies on/off |
| `td2_port` | Paper portfolio (cash, positions, history, equity) |
| `td2_journal` | Trade journal entries |
| `td2_risk` | Risk calculator inputs |
| `td2_alerts` | Price alerts |
| `td2_tg` | Telegram share settings (chat id etc.) |
| `td2_pb_lot`, `td2_pb_lots`, `td2_pb_op_sym` | Option payoff calculator inputs |

- `store.get/set` JSON-safe wrapper (private mode me fail ho to default); state keys ka prefix `td2_` rakho.
- Sab data local; koi login/account nahi.

### 5.8 Security, privacy aur constraints

- `config.json` kabhi git/zip me nahi; `.gitignore` me `config.json`, `brain.db*`, `.venv*`, `.whisper-models`, `transcribe_jobs/`, zip? (zip tracked hai — release asset), backups.
- `brain.db` local-only (signals + transcripts private).
- Server default `host: 0.0.0.0` sirf trusted Wi-Fi ke liye; login nahi hai; wapas PC-only ke liye `127.0.0.1`.
- Koi real order placement nahi; paper portfolio sirf localStorage; Angel keys optional (data), order placement code use nahi hota.
- Zip me sirf whitelisted source files (Section 8.3) — make_zip verify kare ki koi secret/DB/venv/zip andar na ho.

---

## 6. ACCEPTANCE CHECKLIST — KYA-KYA VERIFY KARNA HAI

> Naya builder merge/commit karne se pehle ye checklist poori kare. "Done" tabhi jab live browser me verify ho jaye.

### 6.1 Static / code checks

- [ ] `node --check core.js app.js guide.js tradeplan.js orderflow.js` (aur baaki JS) — zero syntax errors.
- [ ] `py -m py_compile server.py brain.py` — zero errors.
- [ ] Strategy Lab registry me **53 entries** hain: `AI Composite (EMA+MACD+RSI)` + `1 · …` se `52 · …`; koi duplicate/missing nahi.
- [ ] `OF_STRATS` me **15 rows** exact order me (39, 40, 43, 44, 41, 42, 45, 46, 47, 48, 49, 50, 51, 52, 38).
- [ ] `SDESC` me har row (53 + AI) ka Hinglish logic hai; 39–52 me `⚠ APPROX` line hai; 41/42 me "sirf 30m + India" line hai.
- [ ] `mrAllowed(D)` sirf `tf === '30m' && src ∈ {in, angel}` par true.
- [ ] `OF_SIMPLE_OPTS = { ema:false, levels:true, delta:true, cvd:false, signals:true, absorb:false }`; `OF_OPTS_DEF` me saare true; `OF.mode` default `simple`, allowed `simple`/`full`/`gchart`, `win` default 140 (allowed 80/140/220).
- [ ] **GoCharting mode static:** `OF_GC_SDK` + `OF_GC_LICENSE` (demo key), `OF_GC_TF` map, `ofGcSymbolInfo()` me `segment` + `full_name = exchange:segment:SYMBOL`, `ofGcDatafeed` me `resolveSymbol`/`searchSymbols`/`getBars`/`subscribeBars`/`unsubscribeBars`, `ofGcCreate` me 20s watchdog + `onError` fallback + `autoSave: false`, `ofGcPushTick`, `#ofMode [data-ofmode="gchart"]`, `#ofGcChart`, `#ofGcLoad`; **main deck:** `chart.js` me `MGC` controller (`mgcShow`/`mgcCreate`/`mgcDatafeed`/`mgcPushBar`/`mgcTick`/`mgcFail`/`mgcRetry`/`mgcSuspend`/`mgcReset`, 15s watchdog, `autoSave: false`), `index.html` me `#mgcChart`/`#mgcLoad`/`#gcRetry` aur `s3.tradingview.com/tv.js` **nahi**, `STUDY_DEFS` sirf `ema`/`ema60260`/`vol`; `fonts/ibm-plex-mono/IBMPlexMono-{400,500,600}.woff2` + `OFL.txt` mojood; `server.py` me `/ibm-plex-mono/<path:name>` route aur wo URLs 200 (font/woff2) dete hain.
- [ ] Guide me **29 cards** (ids Section 5.3); "Order Flow Tab" aur "Order Flow approx strategies" dono cards mojood.
- [ ] `tradeplan.js` me `tpPullbackHint` regex `/Ignition|OF Momentum|R-Delta|High Wave/`; card heading "Class 11 · Wide candle pullback entry (50% / 75%)".
- [ ] Koi secret/DB/venv/zip git ya zip me nahi; `make_zip.py` run → **Zip test: PASSED** aur entries expected (31: 26 source + ye doc + 3 woff2 + OFL.txt).
- [ ] Server restart ke baad `/api/status` 200 deta hai; naya JS `server.py` ke `ASSETS` me add hua ho to server restart hua ho.

### 6.2 Live browser verification (Chrome/Edge, `http://127.0.0.1:5000`)

- [ ] **Console:** page load + Order Flow tab (Simple, Full, GoCharting) + Strategy Lab + row click par `console.error` **zero**; GoCharting mode me font 404 ya `resolveSymbol ... segment` warning bhi na aaye.
- [ ] **Deck view:** watchlist/ticker prices dikhte hain; **GoCharting chart load hota hai** (`MGC.ready === true`, label `· GoCharting`, toolbar/header ka TF `state.tf` se match kare — 5m/15m/30m/1h/4h/1d sab par, `MGC.cache.tf === state.tf`, `MGC.cache.rows` 1000); crypto/forex/India sab symbols par render; live tick par last candle update; fallback simulation (SDK load fail / `createChart` throw) → built-in canvas + `↻ GoCharting` chip + toast, retry se GoCharting wapas; unknown globe symbol (`SP:SPX`) par overlay + `↩ Current symbol`; known globe symbol (`BSE:SENSEX`) GoCharting me khule; Order Flow ↔ deck round-trip aur reload ke baad chart dobara render; AI signal + 🧠 Brain line dikhti hai; MTF cells; market scanner chal jata hai.
- [ ] **Strategy Lab:** heading "52 strategies + AI composite"; 53 rows; koi bhi row click → chart par trade plan (Entry/SL/T1/T2 zones, side, logic card, stats) dikhta hai.
- [ ] **Class 11 pullback card:** kisi wide-setup row par (jaise HWB/IGB/OF Momentum, jahan last setup candle range ≥ 1.3×ATR ho) trade plan me plan card aur logic card ke beech **pbCard** — 50% entry, 75% (aggressive) entry, SL, risk points/%, chase-risk reduction % — heading me "Class 11". Card tabhi na aaye jab setup wide na ho (correct behaviour).
- [ ] **Order Flow tab (Simple default):** view switch kaam karta hai (`td2_view` persist); legend me "Simple view", levels label, "▲ BUY ▼ SELL ● exit — <strategy>", "Δ proxy (approx, niche)"; overlay chips (`#ofOpts`) hidden; chart par candles + levels (30m India: VAH/POC/VAL/PDH/PDL/Day Open; warna 20-bar S/R) + selected strategy ke markers/shading + neeche Δ histogram; hover par O/H/L/C + Δ + Signal.
- [ ] **Order Flow tab (Full):** `Full` chip → EMA20/50, levels, Δ bars, CVD line, signals, absorption ◆, volume overlays; overlay chips visible aur toggle karne par chart turant update; window chips 80/140/220 kaam; mode/opts/win reload ke baad persist.
- [ ] **Order Flow tab (GoCharting):** `GoCharting` chip → `#ofCanvas` + `#ofOpts` + `#ofWins` hidden, `#ofGcChart` visible; SDK load hoke dark chart render ho (`OF_GC.ready === true`, overlay hidden, `OF_GC.subs` me 1 subscriber, legend last line `ready`); live tick par last candle update ho; Simple ↔ Full ↔ GoCharting round-trip aur reload ke baad `td2_ofmode = gchart` persist + chart dobara render; TF/symbol change (jaise 30m → 1h, BTCUSD → NIFTY 50) par key badle aur chart recreate ho; India symbol par timezone `Asia/Kolkata` + session `0915-1530` dikhe; SDK fail/offline par error overlay + legend `⚠` aaye aur Simple/Full chalte rahein, phir GoCharting/Analyze dabane par retry ho jaye; screenshots Simple/Full/GoCharting (BTCUSD + NIFTY).
- [ ] **15 rows table:** exact order, columns (Strategy, Setup badge, Abhi, Return, Win%, Trades, Max DD); row click → selection highlight + detail card (vote, stats, last signal, warnings, logic, chart marker help) + chart par us strategy ke markers.
- [ ] **Read card:** 5 tiles — OF Bias (approx), Delta proxy (last candle) with "CLV × volume (approx)" ya "CLV proxy", CVD proxy (20-bar change), Last candle tag + CLV, Structure / Value Area (Balance day / Imbalance day / Previous day VA / 20-bar S/R).
- [ ] **MR filter test:** BTCUSD (ya koi crypto/FX) + 30m ya 1h par MR Buy/Sell rows neutral + warning "sirf 30m + India..."; NIFTY 50 / BANK NIFTY + 30m par VA levels + Balance/Imbalance text + MR rows active ho sakti hain.
- [ ] **Approx honesty:** Order Flow tab me kahin "real footprint/delta confirmed" jaisa claim nahi; row names me `approx`; legend me "approx".
- [ ] **Feature Assistant:** 29 cards; search (`WRC`, `RDB`, `risk`), category filter, 📍 Kholo scroll+highlight, 🤖 Poochho chat me sawaal bhejta hai; panel khula ho to status refresh hota hai; Esc/✕/backdrop close.
- [ ] **AI Brain:** panel khulta hai; knowledge docs list me 26 docs (14 order-flow + Class 2 + 11 PDFs; naye docs add ho sakte hain); signal memory stats dikhte hain.
- [ ] **News:** news list + kisi news par click → Hinglish summary modal (AI key ho to; bina key graceful error).
- [ ] **Chat:** `/` se khulta hai; live context ke saath jawab (AI key ho to); `Esc` band.
- [ ] **Video → Text:** `/transcribe` page load; status/info API; (optional) chhota audio test.
- [ ] **Paper portfolio / Risk / Journal / Alerts / Funding / Order book / Globe / PDF Playbook tools:** smoke test — sab render hote hain, zero console error.
- [ ] **Disclaimer** footer/README me visible.
- [ ] **Screenshots:** Main deck GoCharting (crypto/FX/India + fallback), Order Flow Simple, Order Flow Full, Order Flow GoCharting (BTCUSD + NIFTY), Strategy Lab rows, pbCard — verification ke liye save karo (release note me reference).

### 6.3 Regression guard (ye kabhi na toote)

- 53 Strategy Lab rows, 15 Order Flow rows, 29 Guide cards, Simple/Full/GoCharting Order Flow chart modes + legend, Class 11 pullback card, MR India-30m filter, `approx` labels, README sections, `.gitignore` exclusions, zip contents, existing PDF Playbook tools, AI Brain docs.

### 6.4 Release checks (agar commit/push karna ho)

- [ ] `py make_zip.py` → PASSED, entries list check (31: 26 source + ye doc + 3 woff2 + OFL.txt).
- [ ] Zip me `config.json`, `brain.db*`, `.venv*`, `.whisper-models`, `transcribe_jobs/`, backups, secrets **nahi**.
- [ ] `git status --short` me sirf intended files; commit message clear (`feat:` / `docs:`); `$env:GIT_TERMINAL_PROMPT='0'`; `git push origin main`; tree clean; remote ke saath in sync.
- [ ] Server zinda ho (static edits = reload; `server.py` `ASSETS` change = restart).

---

## 7. RULES, COMMON GALTIYAN AUR OPTIONAL EXTENSIONS

### 7.1 Common galtiyan (inhe mat karna)

1. **Approx ko real bolna:** "Delta positive hai isliye buying" likhna theek hai lekin "real footprint me buying dikh rahi hai" **galat** hai. Har output approx label ke saath.
2. **MR ko sab par chalana:** crypto/forex ya 15m/1h par MR Buy/Sell signal dena galat hai — filter hard hai (30m + India only).
3. **Resistance par buy / support par sell** bina consumption proof ke; WRC range ke andar breakout trade; NRC ke andar trade — course ke khilaf.
4. **Wide candle chase karna** — 50%/75% pullback ka wait hi risk discount hai.
5. **Averaging losers** — course me strictly mana hai; pyramid sirf winners me.
6. **NRC/WRC par MTF** use karna — selected trading TF hi use hota hai.
7. **Raw garbled transcript ko prompt/UI me daalna** — transcripts sirf reference hain; rules clean notes + inferred approx me hain.
8. **Class 11 ka sales-pitch tail** (~33k+ chars) knowledge samajh kar include karna — usme koi rule nahi hai.
9. **Existing features/counts todna** (row hataana, card hataana, legend change karna bina spec ke).
10. **Secrets/DB/venv commit karna** ya zip me daalna; `config.json` ki asli keys kahin likhna.
11. **Backtest ko guarantee samajhna:** chhote sample (<5 trades) par win% misleading hai; fees/slippage real market me zyada hote hain; real money se pehle paper/forward test.
12. **1R/2R target ko final samajhna:** course me 1:1 basic booking + trail hai; dashboard engine me trailing simulate nahi hota (approx modelling).

### 7.2 Optional extensions (roadmap — abhi scope me nahi, lekin banate waqt rasta khula rakho)

- **Real order-flow feed adapter:** `getOrderFlow(D)` → per-candle `{delta, cvd, buyImb, sellImb, footprintLevels}` + real 30m TPO/volume profile (`{poc, vah, val}`); proxies fallback; real feed active hone par hi `approx` label hatao; UI me data source dikhao (Section 3.6).
- **Trailing / partial booking simulator:** 1R par partial + trail (naye RDB highs/RDS lows) ko backtest me model karna — abhi 1R/2R fixed target engine hai.
- **Order Flow scanner:** 15 strategies ka multi-symbol/multi-TF vote table; alerts jab koi selected setup trigger ho.
- **Order Flow alerts/Telegram:** BUY/SELL/EXIT markers par browser + Telegram notification.
- **RDP alias:** transcript me "RDP" naam aata hai — UI/notes me alias samjha sakte hain, par row names standard (RDB/RDS) hi rahen.
- **Notification/auto-refresh:** Order Flow tab ka auto-refresh interval configurable.
- **Automated tests:** Node `vm` me `core.js` load karke signal vectors/backtest stats snapshot tests; Python me Flask test client se API contract tests.
- **GoCharting production license:** abhi demo key hardcoded hai (`OF_GC_LICENSE`/`OF_GC_SDK`); production/public build me apna GoCharting SDK license key config (`config.json` → server-injected ya `/api/status`) se lo, aur real-time GoCharting feed adapter (jo abhi hamare OHLCV candles se banta hai) par kaam karo.

---

## 8. HANDOFF, RUN AUR RELEASE INSTRUCTIONS

### 8.1 Zip se chalana (naya user / developer)

1. `trading-deck-v2.zip` unzip karo (31 entries — 26 source + master prompt doc + `fonts/ibm-plex-mono/` ke 3 woff2 + `OFL.txt`; koi venv/DB/secret nahi).
2. Folder me **`config.json` banao** (repo me nahi hota). Minimal example:
   ```json
   {
     "provider": "gemini",
     "gemini_api_key": "",
     "gemini_model": "gemini-3.5-flash-lite",
     "port": 5000,
     "host": "127.0.0.1"
   }
   ```
   AI chat / news summary / Brain ke AI features ke liye koi ek provider key (Gemini/Anthropic/OpenAI/DeepSeek/Ollama local) chahiye — **baaki sab (watchlist, charts, Strategy Lab, Order Flow tab, backtests, paper portfolio, risk, journal, alerts, Brain without AI) bina key ke chalta hai.** Mobile ke liye `"host": "0.0.0.0"` (sirf trusted Wi-Fi).
3. Windows par `run.bat` double-click (Python 3.10+; dependencies `flask`, `requests`, `pandas`, `yfinance` install/check karta hai; black window me mobile URL bhi dikhta hai).
4. Browser: `http://127.0.0.1:5000`.
5. Video → Text ke liye alag setup (optional, README me): `uv venv .venv-transcribe --python 3.12` + `uv pip install --python .venv-transcribe\Scripts\python.exe -r requirements-transcribe.txt`; pehla model `.whisper-models/` me download hota hai.
6. AI Brain `brain.db` pehli baar automatically banta hai; apne notes/transcripts Brain UI se add karo (repo/zip me DB nahi aata).

### 8.2 Developer setup

- Python 3.10+, Node.js (optional syntax/test checks), modern browser.
- Manual run: `pip install -r requirements.txt` → `python server.py`; port `set PORT=5055` ya config `"port"`.
- Static edit ke baad browser reload; `server.py` ke `ASSETS` ya naya asset add karne par **server restart**.
- Server process band karna ho to terminal band karo/ Ctrl+C (port 5000 free karo).

### 8.3 Zip builder (`make_zip.py`) rules

- `always_include`: `index.html, style.css, app.js, boot.js, core.js, chart.js, chat.js, desk.js, globe.js, market.js, playbook.js, portfolio.js, scanner.js, tradeplan.js, orderflow.js, guide.js, brain.js, server.py, brain.py, run.bat, README.md, requirements.txt, requirements-transcribe.txt`.
- Root me jo bhi naya non-excluded file ho (jaise ye `ORDER_FLOW_MASTER_PROMPT.md` ya `fonts/ibm-plex-mono/` ke fonts) walk me automatically zip me chala jata hai — zip rebuild ke baad entries list aur `Zip test: PASSED` check karo (abhi 31 entries).
- **Excluded:** `.venv*`, `.whisper-models`, `transcribe_jobs*`, `brain.db*`, `config.json`, `core.js.bak`, `core_original_backup.js`, `trading-deck-v2.zip`, `__pycache__`, `build_zip.py`, `make_zip.py`, nested `trading-deck-v2/` copy.
- Release zip `trading-deck-v2.zip` repo me tracked hai — code/doc change ke baad **zip rebuild karke hi commit karo**.

### 8.4 Git workflow

```powershell
cd C:\Users\Aman\Downloads\trading-deck-v2
$env:GIT_TERMINAL_PROMPT='0'
py make_zip.py
node --check core.js; node --check orderflow.js; node --check tradeplan.js; node --check guide.js; node --check app.js
py -m py_compile server.py brain.py
git status --short
git add <files>
git commit -m "docs: add Order Flow master prompt ..."
git push origin main
git status --short   # clean hona chahiye
```

- Commit message style: `feat: ...`, `fix: ...`, `docs: ...` (jaise `d54f6f2` — "feat: add 11th video setups ... + Class 11 pullback entry card in trade plan").
- Kabhi `config.json`, `brain.db*`, venv, `.whisper-models`, `transcribe_jobs/` commit mat karo.
- Commit se pehle zip rebuild + live browser verify (Section 6).

### 8.5 Brain note (optional, local only)

- Naya material aaye to Brain knowledge me Hinglish note add karo (`POST /api/brain/knowledge` ya `brain.py` helper / Brain UI). `brain.db` local rehta hai, commit nahi hota.
- Current docs: 26 total (ids Section 1 aur Appendix A).

---

## APPENDIX A — Brain doc ID map (snapshot)

| ID | Doc | Order-flow use |
|---|---|---|
| 2 | Class 1 Market Dynamics | NRC/WRC, dynamics |
| 3 | NRC WRC Rules from Class 1 | Clean rules |
| 4 | Class 2 Procharting Settings | Chart settings (non-OF) |
| 5 | Class 3 Live Doubt Session 1 | NRC/WRC TF + doubts |
| 6 | Class 4 Understanding Orderflow | Footprint basics, momentum |
| 7 | NRC WRC Rules from Class 4 | Clean rules |
| 13–23 | 11 PDFs (investing, psychology, TA, options, Bollinger, CPR, straddle, gaps) | Non-OF; PDF Playbook tools ke liye |
| 24 | Class 5 Momentum Aggressive | Momentum, orders, POC |
| 25 | Class 6 Live Doubt Session 2 | Weak buyers, 1:1 + trail, WRC |
| 26 | Class 7 References & Reversal Setups | IGB/IGS rules |
| 27 | Class 8 Continuation Setups | R-Delta, Market Profile, MR |
| 28 | Class 8 Notes (R-Delta + MR + Market Profile) | Clean rules |
| 29 | Class 10 Live Doubt Session | Live RDB/RDS/RDP examples, flip area |
| 30 | Order Flow Tab + Strategies 43–46 (approx) | OF tab + 43–46 spec |
| 31 | Class 11 Beyond Footprints | Consumption, wide candle, high wave |
| 32 | 11th video note (strategies 47–52 approx) | Clean spec |

---

## APPENDIX B — Order Flow cheat sheet (one page)

**Golden rules**
- Support par buy, resistance par sell — bina consumption proof ke breakout buy nahi.
- Confirmation mandatory; long wick = skip; illiquid candle = skip.
- 1:1 basic target, baaki trail; avg losers kabhi nahi, pyramid sirf winners.
- Wide setup candle = chase nahi, 50%/75% pullback par limit entry.
- NRC ke andar trade nahi; WRC top/bottom par (85–86% breakouts fail).
- MR sirf 30m + India; open prev VA ke andar = balance/MR; bahar = imbalance/R-Delta.
- Sab kuch approx (OHLCV se) — backtest + paper pehle, real money baad me.

**Setup quick table (dashboard approx numbers)**

| Setup | Trigger | Entry | SL | Target | Pending / Hold |
|---|---|---|---|---|---|
| RDB (39) | RDB-1/2 absorption at support, not inside bar, no immediate resistance | High + 0.08 ATR | Low − 0.08 ATR | 1R | 8 / 20 |
| RDS (40) | Mirror at resistance | Low − 0.08 ATR | High + 0.08 ATR | 1R | 8 / 20 |
| MR Buy (41) | Balance day + PDL + IGB proxy | High + 0.08 ATR | Low − 0.08 ATR | Day open | 8 / EOD close |
| MR Sell (42) | Balance day + PDH + IGS proxy | Low − 0.08 ATR | High + 0.08 ATR | Day open | 8 / EOD close |
| IGB (43) | IGB-1/2 at major support, fresh swing low | High + 0.08 ATR | Low − 0.08 ATR | 1R | 8 / 20 |
| IGS (44) | IGS-1/2 at major resistance, fresh swing high | Low − 0.08 ATR | High + 0.08 ATR | 1R | 8 / 20 |
| OF Momentum Buy (45) | Momentum candle near support, away from resistance | High + 0.08 ATR | Low − 0.08 ATR | 2R | 6 / 20 |
| OF Momentum Sell (46) | Mirror near resistance | Low − 0.08 ATR | High + 0.08 ATR | 2R | 6 / 20 |
| HWB (47) | High wave after fall (close < EMA20, ≥0.8×ATR fall) | High + 0.06 ATR | Low − 0.06 ATR | 1R | 10 / 20 |
| HWS (48) | High wave after rise | Low − 0.06 ATR | High + 0.06 ATR | 1R | 10 / 20 |
| CBB (49) | 5-bar consolidation at 10-bar swing high, momentum breakout close | Breakout close | Min(consol + breakout) − 0.08 ATR | 2R | cooldown 2 / 20 |
| CBS (50) | Mirror at swing low | Breakout close | Max(consol + breakout) + 0.08 ATR | 2R | cooldown 2 / 20 |
| WPB (51) | Wide fresh 20-bar high momentum candle | 75% retrace (limit, after activation) | Setup low − 0.08 ATR | 1R | 12 / 20 |
| WPS (52) | Mirror | 75% retrace (limit, after activation) | Setup high + 0.08 ATR | 1R | 12 / 20 |
| WRC Failure (38) | Failed poke back inside range + reversal candle | Reversal candle / range re-entry | Breakout extreme ± 0.4 ATR | Range mid | — / 18 |

**Class 11 pullback card:** wide setup (≥1.3×ATR) + strategy ∈ {Ignition, OF Momentum, R-Delta, High Wave} → 50% aur 75% entry, SL candle extreme ± 0.08 ATR, chase-risk reduction %.

---

## APPENDIX C — Ek nazar me dashboard

- **Views:** `Deck` | `🌊 Order Flow` (+ `/transcribe` page).
- **Counts:** 53 Strategy Lab rows (52 + AI Composite) · 15 Order Flow rows · 29 Feature Assistant cards · 15 Order Flow chart overlays/options (EMA, Levels, Δ, CVD, Signals, Absorption) · windows 80/140/220 · main deck chart GoCharting SDK (har symbol; fallback built-in canvas) · Order Flow chart modes Simple / Full / GoCharting SDK (demo key + internet, local IBM Plex Mono fonts) · zip entries 31.
- **Order Flow rows order:** 39, 40, 43, 44, 41, 42, 45, 46, 47, 48, 49, 50, 51, 52, 38.
- **Core approx formulas:** Δ = CLV × volume; CVD = cumulative Δ; absorption = wick ≥ 25% + body ≥ 12%; momentum = close top/bottom 25% + body ≥ 50% + wick ≤ 15% + vol ≥ 1.5×avg (ya range ≥ 1.25×ATR); VA = 24 bins, 70% weight, POC = max bin; S/R = 20-bar (n−21…n−2).
- **Filters:** MR = 30m + India only; NRC/WRC = trading TF only; sab kuch approx + backtest disclaimer.

---

**End of master prompt.** Koi bhi AI/developer is file ko padh kar Order Flow module aur poora dashboard bana/extend kar sakta hai — aur sabse zaroori baat: **approx ko approx hi rakhna, course ke rules ko rules hi rakhna, aur real money se pehle backtest/paper.**
