# Gold Dashboard — Build Brief

Paste this entire document into the Agent of the NEW remixed project (do NOT run this in the original BDT dashboard project).

---

## Mission

You are converting this remixed copy of the BDT (Big Dipper Trades) dashboard into a brand-new product: a **gold & silver trading signal dashboard** built on the "Trend Rider" strategy (Pine Script source included below). Same proven architecture, new strategy, new branding, new offer model.

The owner (Ben) will give you updates and refinements as you go. Start by getting the core swap done.

## What to KEEP (do not rebuild these)

The remix inherits months of hardened work. Preserve all of it:

- The full tech stack: React + Vite frontend, Express API server, PostgreSQL + Drizzle, OpenAPI-first codegen (Orval), pnpm workspace layout
- The dashboard page structure: Dashboard / Watchlist / Ticker Detail (charts) / Signals log / Alerts feed
- **Telegram alerts** including the serialized send queue with 429 retry (in `telegram.ts`) and the "only alert setups that fired TODAY (ET)" freshness gating in `scanner.ts`
- **Honest backtest rules**: intrabar TP/SL collisions resolve stop-first, never optimistically
- **Gap-aware exit fills**: exits book the real bar open when price gaps through a level
- **Phantom-stop protection**: never judge a same-day entry's stop from whole-day high/low
- The scan cron architecture (30-min ticks, market-hours guard) — but see "Market hours" below, metals trade nearly 24h
- The Micheal AI chat system (`webinar-bot.ts`) — persona gets retrained, plumbing stays
- The admin panel, auth/login system, and one-trial-per-email machinery (repurpose for the new offer)

## What to STRIP / REPLACE

- **All BDT branding**: "Big Dipper Trades" name, logo, the "Dip Meter", "Little Dipper/Big Dipper" tier names, all BDT copy. This is a NEW brand (name TBD by Ben — ask him if he hasn't said).
- **The entire Snapback/RSI strategy** in `strategy.ts` — replaced by Trend Rider (spec below)
- **The stock watchlist** in `tickers.ts` — replaced by gold & silver (see Instruments)
- **The free 30-day trial offer** — this product has NO free trial. One-time payment for access. Remove trial-expiry gating; access is granted on purchase (Ben will supply the price and checkout link — ask him).
- The BDT sales pages (`/bdtinterest`, freeaccess webinar funnel) — will be rebuilt later for the new product; don't port their copy
- Old signal rows / seeded data in the DB — start clean

## Instruments & data (IMPORTANT — resolve this first)

Target instruments: **gold and silver**. Ben trades XAUUSD (spot gold) on TradingView.

**Data source decision you must make with Ben up front:**

- The inherited Polygon integration covers **stocks/ETFs**. Spot metals (XAUUSD, XAGUSD) live on Polygon's **forex/currencies** feed (`C:XAUUSD`, `C:XAGUSD`) which may not be on the current Polygon plan — CHECK the key's entitlements first.
- **The strategy is volume-dependent** (volume surge confirmation is a core filter). Spot forex has no true centralized volume — only tick volume. **GLD and SLV ETFs have real exchange volume** and work with the existing Polygon stock plan as-is.
- Recommendation: confirm with Ben — either (a) trade the signals on GLD/SLV ETF bars (drop-in compatible, real volume, options available for an options play later), or (b) upgrade Polygon to include forex and accept tick-volume-based filtering on spot XAUUSD/XAGUSD. Present him the tradeoff plainly.

**Market hours:** metals/forex trade nearly 24 hours (Sun 6pm – Fri 5pm ET with a daily 5–6pm break). If spot is chosen, the scan cron must NOT use stock-market-hours gating (9:30–4 ET). If GLD/SLV is chosen, keep the existing market-hours guard.

## The strategy: "Trend Rider"

Full Pine Script v6 source is attached/pasted at the bottom of this brief. Port it faithfully server-side (TypeScript, in the same shape as the old `strategy.ts`). It has TWO signal engines. Both are **long AND short** (BDT was long-only — the dashboard UI, signal cards, and P&L math must handle shorts).

### Engine 1 — Inside Bar Zone Rejection (the core setups)

1. **Inside bar detection**: `high < high[1] AND low > low[1]`, bar range ≥ 0.5% of price (`minBarSize`), volume confirmation: current or previous bar volume > 1.2× the 20-bar average volume.
2. **Key-zone filter** — the inside bar only becomes a tracked zone if it forms near one of:
   - **S/R pivots**: pivot highs/lows (strength 3, keep last 20 of each), "near" = within 0.3% of the level
   - **Fair value gap**: gap between `low` and `high[2]` (or inverse) ≥ 0.2% of price, within last 3 bars
   - **Supply/demand zone**: local extreme + strong reversal bar on 1.5× volume, within last 3 bars
3. Tracked zones live for **10 bars** (`zoneExpiry`), max 20 active zones.
4. **Signal fires** when a later bar trades back into a zone and REJECTS it:
   - **BUY**: strong uptrend (price above rising 50 EMA + higher high/low structure + 20 EMA > 50 EMA), bar's low dips into the zone, closes bullish, and rejection wick (close − low) ≥ 0.5× the zone's range
   - **SELL**: mirror in a strong downtrend
5. **Trade management**: entry = signal close; stop = signal low − 2×ATR(14) (buy) / high + 2×ATR (sell); target = entry ± 3×ATR. One position at a time.
6. **Exits**: TP, SL, trend reversal (strong opposite trend), or consolidation exit (range < 1.5×ATR with fading volume for 5 bars, after ≥3 bars in the trade).

### Engine 2 — EMA Volume signals ("VOL BUY" / "VOL SELL")

1. Trend = 50 EMA "color": green when price above rising EMA, red when below falling EMA, gray/neutral otherwise. Low-volume bars (vol < 0.7× avg) are always gray and never signal.
2. **Signal on color turn** (or early hint: price crosses with rising/falling EMA + directional close), confirmed by a **volume surge**: volume > 1.8× the 20-bar average within the last 3 bars, in the direction of the signal.
3. **5-bar cooldown** between opposite signals; continuation and strong-opposing-volume override logic per the Pine source.
4. **Trade management**: stop = 1.5×ATR; target = 1.5R (or nearest S/R level if that mode is selected); optional 3×ATR trailing stop (Chandelier-style, default ON).

### Dashboard treatment

- Ben wants the signals "cleaned up / dialed in" — once ported, run the inherited backtest/optimization workflow on the chosen instruments to tune the parameters (volume multipliers, ATR multiples, cooldowns) before going live. Apply the same honesty rules (stop-first collisions).
- Zones (active inside-bar boxes, S/R levels) should be visible on the ticker detail chart the way entry/SL/TP overlays are today.
- The EMA trend state (BULLISH / BEARISH / NEUTRAL + cooldown) belongs on the ticker card like the old dip-meter status did — but invent branding for it, do NOT surface indicator jargon ("EMA", "ATR") in member-facing UI. Ben rebrands internals into product language (like BDT's "Dip Meter") — propose names, let him pick.

## Offer & access

- **No free trial.** One-time payment → access. (Price + checkout link: ask Ben.)
- Keep the login/account system; grant tier on purchase instead of trial-then-upgrade.
- A webinar funnel will come later: **Ben presents live; the Micheal AI persona sits in chat answering strategy questions** (not presenting). Don't build it yet — but keep the webinar-bot plumbing intact for when it starts.

## Deployment & domain

- Publish target: Autoscale (inherited setup) — but if spot metals with a near-24h scan schedule is chosen, evaluate whether Reserved VM is warranted for reliable off-hours cron ticks.
- **Custom domain: `gold.findbettertrades.com`** (or whatever Ben confirms). After first publish, add the custom domain in the Publishing tool → Ben adds the CNAME record at his DNS host (same registrar as findbettertrades.com). Walk him through it — he's done it once before for bdt.findbettertrades.com.
- New database, new Telegram channel/bot for this product's alerts (ask Ben whether to reuse the existing bot token or create a fresh bot).

## Working style with Ben

- Non-technical; explain in product terms, not code terms.
- Hard rules carried over from BDT: never show made-up/estimated prices; never fake testimonials, winners, or chat activity; alerts only for setups that fired the current trading day.
- He iterates by voice-note-style messages — confirm your understanding of each change before big builds.

## Open questions to ask Ben immediately

1. Product name / brand?
2. One-time price + where checkout happens (ClickFunnels link)?
3. Spot metals (XAUUSD/XAGUSD via Polygon forex upgrade) or GLD/SLV ETFs on the current plan?
4. Timeframe: the Pine indicator runs on whatever chart it's applied to — which timeframe does he trade it on (30-min like BDT, 1-hour, 4-hour)?
5. Reuse the existing Telegram bot or set up a new one for gold alerts?

---

## Appendix: original Pine Script v6 source

```pinescript
//@version=6
// Inside Bar Zone Rejection Indicator with Volume-Filtered EMA Signals
// Core: Inside bar patterns at key zones with rejection signals
// Optional: EMA color change signals with VOLUME FILTERING (OFF by default)
//
// NEW VOLUME-BASED FILTERS FOR EMA SIGNALS:
// 1. Volume Surge Detection: Requires significant volume increase for signal confirmation
// 2. Volume Direction: Signal continues until strong opposing volume surge detected
// 3. No weak volume signals: Ignores EMA changes during low volume periods
//
indicator("Trend Rider", overlay=true, max_bars_back=500, max_boxes_count=100, max_lines_count=100)

// Input Parameters
group1 = "Inside Bar Settings"
minBarSize = input.float(0.5, "Min Inside Bar Size (%)", minval=0.1, maxval=5, step=0.1, group=group1)
volMultiplier = input.float(1.2, "Volume Multiplier", minval=1, maxval=3, step=0.1, group=group1)
volLookback = input.int(20, "Volume Lookback Period", minval=5, maxval=50, group=group1)
maxZones = input.int(20, "Max Active Zones", minval=5, maxval=50, group=group1)

group2 = "Zone Detection Settings"
srLookback = input.int(50, "S/R Lookback Period", minval=10, maxval=200, group=group2)
srStrength = input.int(3, "S/R Pivot Strength", minval=1, maxval=10, group=group2)
zoneThreshold = input.float(0.3, "Zone Threshold (%)", minval=0.1, maxval=2, step=0.1, group=group2)
fvgMinSize = input.float(0.2, "Min FVG Size (%)", minval=0.1, maxval=2, step=0.1, group=group2)

group3 = "Signal Settings"
rejectionRatio = input.float(0.5, "Rejection Ratio", minval=0.1, maxval=0.9, step=0.1, group=group3)
zoneExpiry = input.int(10, "Zone Expiry (bars)", minval=5, maxval=50, group=group3)
showInsideBars = input.bool(true, "Show Inside Bars", group=group3)
showZones = input.bool(true, "Show Key Zones", group=group3)
showSignals = input.bool(true, "Show Buy/Sell Signals", group=group3)
showExits = input.bool(true, "Show Exit Signals", group=group3)
// changed default -> true (per screenshots)
showEMASignals = input.bool(true, "Show EMA Change Signals", group=group3)

group4 = "Trend & Volume Settings"
trendEMA = input.int(50, "Trend EMA Period", minval=10, maxval=200, group=group4)
atrPeriod = input.int(14, "ATR Period", minval=5, maxval=30, group=group4)
consolidationThreshold = input.float(1.5, "Consolidation Threshold (ATR multiplier)", minval=0.5, maxval=3, step=0.1, group=group4)
consolidationBars = input.int(5, "Min Bars for Consolidation", minval=3, maxval=20, group=group4)
emaSignalCooldown = input.int(5, "Min Bars Between EMA Signals", minval=3, maxval=20, group=group4, tooltip="Prevents rapid signal flipping")
volumeSurgeMultiplier = input.float(1.8, "Volume Surge Multiplier", minval=1.2, maxval=4, step=0.1, group=group4, tooltip="Volume must be X times average to confirm EMA signal")
volumeConfirmBars = input.int(3, "Volume Confirmation Lookback", minval=1, maxval=10, group=group4, tooltip="Check volume surge in last N bars")
minVolumeThreshold = input.float(0.7, "Min Volume Threshold", minval=0.3, maxval=1.5, step=0.1, group=group4, tooltip="Ignore signals when volume < threshold * average")

group5 = "Visual Settings"
bullColor = input.color(#26a69a, "Bullish Color", group=group5)
bearColor = input.color(#ef5350, "Bearish Color", group=group5)
exitColor = input.color(#9c27b0, "Exit Color", group=group5)
zoneColor = input.color(#2196f3, "Zone Color", group=group5)
ibColor = input.color(#ff9800, "Inside Bar Color", group=group5)

// === EMA TP/Exit Settings ===
groupEMAExit = "EMA TP/Exit Settings"
emaTPMode = input.string("ATR R-Multiple", "TP Mode", options=["ATR R-Multiple", "Nearest S/R"], group=groupEMAExit)
emaATR_SL = input.float(1.5, "ATR Stop (x)", minval=0.5, maxval=5, step=0.1, group=groupEMAExit)
emaRR      = input.float(1.5, "TP R-Multiple", minval=0.5, maxval=5, step=0.1, group=groupEMAExit, tooltip="TP = Stop distance * R")
emaUseTrail = input.bool(true, "Use ATR Trailing Exit", group=groupEMAExit)
emaTrailATR = input.float(3.0, "ATR Trail (x)", minval=1.0, maxval=10, step=0.5, group=groupEMAExit)


// Arrays to store multiple inside bar zones
var array<float> ibHighs = array.new_float()
var array<float> ibLows = array.new_float()
var array<int>   ibIndices = array.new_int()
var array<bool>  ibActive = array.new_bool()
var array<box>   ibBoxes = array.new_box()

// === Declare S/R arrays early ===
var array<float> resistanceLevels = array.new_float()
var array<float> supportLevels    = array.new_float()


// Inside Bar Detection
isInsideBar = high < high[1] and low > low[1]
barRange = high - low
barRangePercent = (barRange / close) * 100
isValidSize = barRangePercent >= minBarSize

// Volume Analysis
avgVolume = ta.sma(volume, volLookback)
hasGoodVolume = volume > (avgVolume * volMultiplier) or volume[1] > (avgVolume * volMultiplier)

// Enhanced Volume Analysis for EMA Signals
volumeMA = ta.sma(volume, volLookback)
volumeStdev = ta.stdev(volume, volLookback)
volumeUpperBand = volumeMA + volumeStdev
recentMaxVolume = ta.highest(volume, volumeConfirmBars)

// Volume surge detection
isVolumeSurge = volume > (volumeMA * volumeSurgeMultiplier)
recentVolumeSurge = recentMaxVolume > (volumeMA * volumeSurgeMultiplier)
hasVolumeConfirmation = isVolumeSurge or recentVolumeSurge

// Volume direction analysis
bullishVolume = volume > volumeMA and close > open
bearishVolume = volume > volumeMA and close < open

// Check for volume in last few bars to confirm direction
bullishVolumeRecent = false
bearishVolumeRecent = false
for i = 0 to volumeConfirmBars - 1
    if volume[i] > volumeMA and close[i] > open[i]
        bullishVolumeRecent := true
    if volume[i] > volumeMA and close[i] < open[i]
        bearishVolumeRecent := true

// Low volume filter
isLowVolume = volume < (volumeMA * minVolumeThreshold)

// === Trend & EMA signal logic (ordered, deduped) ===

// Trend Detection
ema      = ta.ema(close, trendEMA)
emaFast  = ta.ema(close, 20)
atr      = ta.atr(atrPeriod)

priceAboveEMA = close > ema
priceBelowEMA = close < ema
emaRising     = ema > ema[1]
emaFalling    = ema < ema[1]

// Price structure helpers
higherHigh = high > ta.highest(high[1], 10)[1]
higherLow  = low  > ta.lowest(low[1], 10)[1]
lowerHigh  = high < ta.highest(high[1], 10)[1]
lowerLow   = low  < ta.lowest(low[1], 10)[1]

// Trend states
isUptrend   = priceAboveEMA and emaRising
isDowntrend = priceBelowEMA and emaFalling

// Strong trend confirmation
strongUptrend   = isUptrend   and (higherHigh or higherLow)   and emaFast > ema
strongDowntrend = isDowntrend and (lowerHigh  or lowerLow)    and emaFast < ema

// Persistent state for EMA color/flip tracking
var bool   wasUptrend    = false
var bool   wasDowntrend  = false
var string lastEMASignal = "none"
var int    lastEMABuyBar = 0
var int    lastEMASellBar= 0

// Detect EMA "color" turns (series)
emaTurnedGreen   = isUptrend   and not wasUptrend
emaTurnedRed     = isDowntrend and not wasDowntrend
emaTurnedNeutral = not isUptrend and not isDowntrend and (wasUptrend or wasDowntrend)

// Early hints
earlyBullSignal = not wasUptrend   and priceAboveEMA and emaRising  and close > open
earlyBearSignal = not wasDowntrend and priceBelowEMA and emaFalling and close < open

// Cooldowns
bullCooldownMet = (bar_index - lastEMASellBar) >= emaSignalCooldown
bearCooldownMet = (bar_index - lastEMABuyBar)  >= emaSignalCooldown

// Volume confirmation (already computed earlier in your script)
volumeBullishConfirmed = hasVolumeConfirmation and not isLowVolume and (bullishVolume or bullishVolumeRecent)
volumeBearishConfirmed = hasVolumeConfirmation and not isLowVolume and (bearishVolume or bearishVolumeRecent)

// Strong opposing volume (already uses your volumeMA/surge)
strongOpposingBullVolume = bearishVolume and volume > (volumeMA * volumeSurgeMultiplier * 1.5)
strongOpposingBearVolume = bullishVolume and volume > (volumeMA * volumeSurgeMultiplier * 1.5)

// Signal continuation
continueBullishSignal = lastEMASignal == "bullish" and not strongOpposingBullVolume and not isLowVolume
continueBearishSignal = lastEMASignal == "bearish" and not strongOpposingBearVolume and not isLowVolume

// Overrides (declare BEFORE using in final signals)
overrideToBull = strongOpposingBearVolume and isUptrend   and volumeBullishConfirmed and lastEMASignal != "bullish"
overrideToBear = strongOpposingBullVolume and isDowntrend and volumeBearishConfirmed and lastEMASignal != "bearish"

// === FINAL SIGNAL DETERMINATION with low-volume suppression ===
bullSetup = (emaTurnedGreen or earlyBullSignal) and volumeBullishConfirmed and bullCooldownMet and (lastEMASignal != "bullish")
bearSetup = (emaTurnedRed   or earlyBearSignal) and volumeBearishConfirmed and bearCooldownMet and (lastEMASignal != "bearish")
contBull  = continueBullishSignal and emaTurnedGreen
contBear  = continueBearishSignal and emaTurnedRed

emaBuyTriangle  = showEMASignals and not isLowVolume and (bullSetup or overrideToBull or contBull)
emaSellTriangle = showEMASignals and not isLowVolume and (bearSetup or overrideToBear or contBear)

// Update signal state and tracking (must come AFTER triangles)
if emaBuyTriangle
    lastEMABuyBar  := bar_index
    lastEMASignal  := "bullish"
else if emaSellTriangle
    lastEMASellBar := bar_index
    lastEMASignal  := "bearish"
else if emaTurnedNeutral and showEMASignals
    lastEMASignal  := "none"

// === EMA Position State (separate from IB logic) ===
var bool  inEMAPosition = false
var string emaSide = "none"       // "long" | "short" | "none"
var float emaEntry = na
var float emaSL = na
var float emaTP = na
var float emaTrail = na
var bool  emaTPHit = false
var bool  emaTrailHit = false

// --- Helpers: nearest S/R from your existing arrays ---
nearestAbove(levels, price) =>
    float best = na
    sz = array.size(levels)
    if sz > 0
        for i = 0 to sz - 1
            lv = array.get(levels, i)
            if lv > price
                best := na(best) ? lv : math.min(best, lv)
    best

nearestBelow(levels, price) =>
    float best = na
    sz = array.size(levels)
    if sz > 0
        for i = 0 to sz - 1
            lv = array.get(levels, i)
            if lv < price
                best := na(best) ? lv : math.max(best, lv)
    best

// --- Enter on EMA signals (only when not in an EMA position & volume not low) ---
if not inEMAPosition and showEMASignals and not isLowVolume
    if emaBuyTriangle
        inEMAPosition := true
        emaSide := "long"
        emaEntry := close
        // Stop below by ATR
        emaSL := close - atr * emaATR_SL
        // TP
        if emaTPMode == "Nearest S/R"
            srTarget = nearestAbove(resistanceLevels, emaEntry)
            emaTP := na(srTarget) ? (emaEntry + (emaEntry - emaSL) * emaRR) : srTarget
        else
            emaTP := emaEntry + (emaEntry - emaSL) * emaRR
        // Initial trail
        emaTrail := emaUseTrail ? close - atr * emaTrailATR : na
    else if emaSellTriangle
        inEMAPosition := true
        emaSide := "short"
        emaEntry := close
        // Stop above by ATR
        emaSL := close + atr * emaATR_SL
        // TP
        if emaTPMode == "Nearest S/R"
            srTarget = nearestBelow(supportLevels, emaEntry)
            emaTP := na(srTarget) ? (emaEntry - (emaSL - emaEntry) * emaRR) : srTarget
        else
            emaTP := emaEntry - (emaSL - emaEntry) * emaRR
        // Initial trail
        emaTrail := emaUseTrail ? close + atr * emaTrailATR : na

// --- Manage EMA position ---
emaTPHit := false
emaTrailHit := false

if inEMAPosition
    // Update trailing stop (Chandelier-like)
    if emaUseTrail
        if emaSide == "long"
            trailCandidate = close - atr * emaTrailATR
            emaTrail := na(emaTrail) ? trailCandidate : math.max(emaTrail, trailCandidate)
        else if emaSide == "short"
            trailCandidate = close + atr * emaTrailATR
            emaTrail := na(emaTrail) ? trailCandidate : math.min(emaTrail, trailCandidate)

    // Check TP hit
    if emaSide == "long" and close >= emaTP
        emaTPHit := true
    if emaSide == "short" and close <= emaTP
        emaTPHit := true

    // Check trail hit
    if emaUseTrail
        if emaSide == "long" and close <= emaTrail
            emaTrailHit := true
        if emaSide == "short" and close >= emaTrail
            emaTrailHit := true

    // Exit conditions BEFORE EMA color flips
    if emaTPHit or emaTrailHit
        inEMAPosition := false
        emaSide := "none"
        emaEntry := na
        emaSL := na
        emaTP := na
        emaTrail := na


// Update previous trend state
wasUptrend   := isUptrend
wasDowntrend := isDowntrend

/// === EMA color with low-volume gray (define ONCE) ===
emaColor = isLowVolume
     ? color.new(color.gray, 70)
     : isUptrend
         ? color.new(bullColor, 30)
         : isDowntrend
             ? color.new(bearColor, 30)
             : color.new(color.gray, 50)

plot(ema, title="Trend EMA", color=emaColor, linewidth=3)


// Consolidation Detection
rangeHigh = ta.highest(high, consolidationBars)
rangeLow = ta.lowest(low, consolidationBars)
priceRange = rangeHigh - rangeLow

isConsolidating = priceRange < (atr * consolidationThreshold)

volDecrease = volume < avgVolume * 0.8
narrowBodies = math.abs(close - open) < (atr * 0.3)
lowVolatility = ta.stdev(close, consolidationBars) < ta.stdev(close, 50) * 0.7

strongConsolidation = isConsolidating and (volDecrease or narrowBodies or lowVolatility)

// Position Tracking
var int    lastSignalBar = 0
var string lastSignalType = "none"
var bool   inPosition = false
var float  entryPrice = na
var float  stopLoss = na
var float  takeProfit = na

// Exit signal detection
exitSignal = false
var string exitReason = ""

if inPosition
    barsInPosition = bar_index - lastSignalBar

    if strongConsolidation and barsInPosition >= 3
        exitSignal := true
        exitReason := "Consolidation"

    if lastSignalType == "buy" and strongDowntrend
        exitSignal := true
        exitReason := "Trend Reversal"
    else if lastSignalType == "sell" and strongUptrend
        exitSignal := true
        exitReason := "Trend Reversal"

    if lastSignalType == "buy" and close < stopLoss
        exitSignal := true
        exitReason := "Stop Loss"
    else if lastSignalType == "sell" and close > stopLoss
        exitSignal := true
        exitReason := "Stop Loss"

    if lastSignalType == "buy" and close > takeProfit
        exitSignal := true
        exitReason := "Take Profit"
    else if lastSignalType == "sell" and close < takeProfit
        exitSignal := true
        exitReason := "Take Profit"

    if exitSignal
        inPosition := false
        lastSignalType := "none"
        entryPrice := na
        stopLoss := na
        takeProfit := na


// Support and Resistance Detection (no var here!)
pivotHigh = ta.pivothigh(high, srStrength, srStrength)
pivotLow  = ta.pivotlow(low, srStrength, srStrength)

if not na(pivotHigh)
    array.push(resistanceLevels, pivotHigh)
    if array.size(resistanceLevels) > 20
        array.shift(resistanceLevels)

if not na(pivotLow)
    array.push(supportLevels, pivotLow)
    if array.size(supportLevels) > 20
        array.shift(supportLevels)


// Function to check if price is near a level
isNearLevel(price, level, threshold) =>
    math.abs(price - level) <= (level * threshold / 100)

// Check if inside bar is near S/R
nearResistance = false
nearSupport = false

if array.size(resistanceLevels) > 0
    resCount = math.min(array.size(resistanceLevels) - 1, 19)
    for i = 0 to resCount
        if isNearLevel(high, array.get(resistanceLevels, i), zoneThreshold)
            nearResistance := true

if array.size(supportLevels) > 0
    supCount = math.min(array.size(supportLevels) - 1, 19)
    for i = 0 to supCount
        if isNearLevel(low, array.get(supportLevels, i), zoneThreshold)
            nearSupport := true

// Fair Value Gap Detection
fvgUp = low > high[2] and (low - high[2]) / close * 100 >= fvgMinSize
fvgDown = high < low[2] and (low[2] - high) / close * 100 >= fvgMinSize
nearFVG = (fvgUp[1] or fvgDown[1] or fvgUp[2] or fvgDown[2] or fvgUp[3] or fvgDown[3])

// Supply and Demand Zone Detection
supplyZone = high[1] > high[2] and high[1] > high[3] and close < open and volume > avgVolume * 1.5
demandZone = low[1] < low[2] and low[1] < low[3] and close > open and volume > avgVolume * 1.5
nearSDZone = (supplyZone[1] or supplyZone[2] or supplyZone[3] or demandZone[1] or demandZone[2] or demandZone[3])

// Check if inside bar is in a key zone
inKeyZone = (nearResistance or nearSupport or nearFVG or nearSDZone)

// Valid Inside Bar
validInsideBar = isInsideBar and isValidSize and hasGoodVolume and inKeyZone

// Add new inside bar to arrays
if validInsideBar
    array.push(ibHighs, high)
    array.push(ibLows, low)
    array.push(ibIndices, bar_index)
    array.push(ibActive, true)

    newBox = box.new(bar_index, high, bar_index + zoneExpiry, low, border_color=ibColor, border_width=1, bgcolor=color.new(ibColor, 90))
    array.push(ibBoxes, newBox)

    if array.size(ibHighs) > maxZones
        array.shift(ibHighs)
        array.shift(ibLows)
        array.shift(ibIndices)
        array.shift(ibActive)
        oldBox = array.shift(ibBoxes)
        box.delete(oldBox)

// Clean up expired zones (ascending loop to avoid parser edge cases)
if array.size(ibIndices) > 0
    for i = 0 to array.size(ibIndices) - 1
        if bar_index - array.get(ibIndices, i) > zoneExpiry
            array.set(ibActive, i, false)
            box.set_border_color(array.get(ibBoxes, i), color.new(ibColor, 95))
            box.set_bgcolor(array.get(ibBoxes, i), color.new(ibColor, 98))

// Arrays to store signal locations for tracking
var array<int>   buySignalIndices = array.new_int()
var array<float> buySignalPrices  = array.new_float()
var array<int>   sellSignalIndices = array.new_int()
var array<float> sellSignalPrices  = array.new_float()
var array<int>   exitSignalIndices = array.new_int()
var array<float> exitSignalPrices  = array.new_float()

// Rejection Detection for each active zone
buySignal = false
sellSignal = false
var float buySignalPrice = na
var float sellSignalPrice = na
buySignalPrice := na
sellSignalPrice := na

signalFound = false

if array.size(ibHighs) > 0 and not inPosition
    for i = 0 to array.size(ibHighs) - 1
        if not signalFound and array.get(ibActive, i) and bar_index > array.get(ibIndices, i)
            zoneHigh = array.get(ibHighs, i)
            zoneLow  = array.get(ibLows, i)
            zoneRange = zoneHigh - zoneLow

            priceInZone = (low <= zoneHigh and high >= zoneLow)

            if priceInZone
                if strongUptrend and low <= zoneHigh and low >= zoneLow and close > open
                    rejection = close - low
                    if rejection >= zoneRange * rejectionRatio
                        buySignal := true
                        buySignalPrice := low
                        array.set(ibActive, i, false)
                        box.set_border_color(array.get(ibBoxes, i), bullColor)

                        array.push(buySignalIndices, bar_index)
                        array.push(buySignalPrices, low)
                        if array.size(buySignalIndices) > 100
                            array.shift(buySignalIndices)
                            array.shift(buySignalPrices)

                        inPosition := true
                        lastSignalBar := bar_index
                        lastSignalType := "buy"
                        entryPrice := close
                        stopLoss := low - (atr * 2)
                        takeProfit := close + (atr * 3)
                        signalFound := true

                else if strongDowntrend and high >= zoneLow and high <= zoneHigh and close < open
                    rejection = high - close
                    if rejection >= zoneRange * rejectionRatio
                        sellSignal := true
                        sellSignalPrice := high
                        array.set(ibActive, i, false)
                        box.set_border_color(array.get(ibBoxes, i), bearColor)

                        array.push(sellSignalIndices, bar_index)
                        array.push(sellSignalPrices, high)
                        if array.size(sellSignalIndices) > 100
                            array.shift(sellSignalIndices)
                            array.shift(sellSignalPrices)

                        inPosition := true
                        lastSignalBar := bar_index
                        lastSignalType := "sell"
                        entryPrice := close
                        stopLoss := high + (atr * 2)
                        takeProfit := close - (atr * 3)
                        signalFound := true

// Store exit signals
if exitSignal
    array.push(exitSignalIndices, bar_index)
    array.push(exitSignalPrices, close)
    if array.size(exitSignalIndices) > 100
        array.shift(exitSignalIndices)
        array.shift(exitSignalPrices)

// Plot S/R lines
if showZones and nearResistance
    line.new(bar_index - 5, high, bar_index, high, color=color.new(bearColor, 70), width=1, style=line.style_dotted)
if showZones and nearSupport
    line.new(bar_index - 5, low, bar_index, low, color=color.new(bullColor, 70), width=1, style=line.style_dotted)


// Plot position levels (IB) — visibility per screenshots
plot(inPosition ? stopLoss  : na, title="Stop Loss",   color=color.new(bearColor, 50), style=plot.style_linebr, linewidth=1, display=display.none)
plot(inPosition ? takeProfit: na, title="Take Profit", color=color.new(bullColor, 50), style=plot.style_linebr, linewidth=1, display=display.none)
plot(inPosition ? entryPrice: na, title="Entry Price", color=color.new(color.blue, 50), style=plot.style_linebr, linewidth=1, display=display.all)

// Highlight zones
// Consolidation zone background OFF
bgcolor(strongConsolidation ? color.new(color.gray, 90) : na, title="Consolidation Zone", display=display.none)

// Buy/Sell/Exit signal backgrounds OFF
bgcolor(showSignals and buySignal ? color.new(bullColor, 85) : na, title="Buy Signal Background", display=display.none)
bgcolor(showSignals and sellSignal ? color.new(bearColor, 85) : na, title="Sell Signal Background", display=display.none)
bgcolor(showExits and exitSignal ? color.new(exitColor, 85) : na, title="Exit Signal Background", display=display.none)


// Signal plots anchored to actual prices (IB) — hidden by default per screenshots
float buySignalPlot = na
float sellSignalPlot = na
float exitSignalPlot = na

if showSignals
    buyFound = false
    if array.size(buySignalIndices) > 0
        for i = 0 to array.size(buySignalIndices) - 1
            if not buyFound and bar_index == array.get(buySignalIndices, i)
                buySignalPlot := low
                buyFound := true

    sellFound = false
    if array.size(sellSignalIndices) > 0
        for i = 0 to array.size(sellSignalIndices) - 1
            if not sellFound and bar_index == array.get(sellSignalIndices, i)
                sellSignalPlot := high
                sellFound := true

if showExits
    exitFound = false
    if array.size(exitSignalIndices) > 0
        for i = 0 to array.size(exitSignalIndices) - 1
            if not exitFound and bar_index == array.get(exitSignalIndices, i)
                exitSignalPlot := close
                exitFound := true

// Plot core signals (IB) — set to hidden by default
plotshape(buySignalPlot,  title="Buy Signal",  location=location.absolute, style=shape.triangleup,   color=bullColor, size=size.small, offset=0, display=display.none)
plot(buySignalPlot,       title="Buy Dot",     style=plot.style_circles, linewidth=4, color=bullColor, offset=0, display=display.none)

plotshape(sellSignalPlot, title="Sell Signal", location=location.absolute, style=shape.triangledown, color=bearColor, size=size.small, offset=0, display=display.none)
plot(sellSignalPlot,      title="Sell Dot",    style=plot.style_circles, linewidth=4, color=bearColor, offset=0, display=display.none)

plotshape(exitSignalPlot, title="Exit Signal", location=location.absolute, style=shape.xcross,       color=exitColor, size=size.normal, offset=0, display=display.none)
plot(exitSignalPlot,      title="Exit Point",  style=plot.style_cross,   linewidth=3, color=exitColor, offset=0, display=display.none)

// === EMA position level plots (EMA block) — TP ON, others OFF per screenshots
emaEntryPlot = inEMAPosition ? emaEntry : na
emaSLPlot    = inEMAPosition ? emaSL    : na
emaTPPlot    = inEMAPosition ? emaTP    : na
emaTrailPlot = inEMAPosition and emaUseTrail ? emaTrail : na

plot(emaEntryPlot, title="EMA Entry (EMA block)", color=color.new(color.blue, 40),  style=plot.style_line, linewidth=1, display=display.none)
plot(emaSLPlot,    title="EMA Stop (EMA block)",  color=color.new(color.red,  40),  style=plot.style_line, linewidth=1, display=display.none)
plot(emaTPPlot,    title="EMA TP (EMA block)",    color=color.new(color.green,40),  style=plot.style_line, linewidth=1, display=display.all)
plot(emaTrailPlot, title="EMA Trail (EMA block)", color=color.new(color.orange,10), style=plot.style_line, linewidth=1, display=display.none)




// EMA Signals with Volume Filtering (GLOBAL SCOPE ONLY) — all visible
plotshape(emaBuyTriangle  ? low                   : na, title="EMA Buy Triangle",  location=location.absolute, style=shape.triangleup,   color=color.new(bullColor, 30), size=size.small, offset=0)
plot(      emaBuyTriangle  ? low                   : na, title="EMA Buy Point",     style=plot.style_circles,  linewidth=2, color=color.new(bullColor, 30), offset=0)

plotshape(emaSellTriangle ? high                  : na, title="EMA Sell Triangle", location=location.absolute, style=shape.triangledown, color=color.new(bearColor, 30), size=size.small, offset=0)
plot(      emaSellTriangle ? high                  : na, title="EMA Sell Point",    style=plot.style_circles,  linewidth=2, color=color.new(bearColor, 30), offset=0)

// === EMA Buy/Sell Arrows and Text Labels ===

// === EMA Buy/Sell Arrows with Plain Text Labels ===

// --- Arrows for clean visual signals ---
plotshape(emaBuyTriangle, title="EMA Buy Arrow", location=location.belowbar,
     style=shape.arrowup, color=color.new(bullColor, 0), size=size.normal)

plotshape(emaSellTriangle, title="EMA Sell Arrow", location=location.abovebar,
     style=shape.arrowdown, color=color.new(bearColor, 0), size=size.normal)

// --- Plain Text Labels ---
// Position: Just below the buy arrow and just above the sell arrow
plotshape(emaBuyTriangle ? low - (atr * 0.6) : na, title="EMA Buy Text",
     location=location.absolute, style=shape.labelup,
     color=color.new(color.white, 100),   // 100% transparent (no background)
     text="VOL BUY", textcolor=color.white, size=size.tiny)

plotshape(emaSellTriangle ? high + (atr * 0.6) : na, title="EMA Sell Text",
     location=location.absolute, style=shape.labeldown,
     color=color.new(color.white, 100),   // 100% transparent (no background)
     text="VOL SELL", textcolor=color.white, size=size.tiny)




// EMA Buy Triangle → Arrow Up (Below bar)
plotshape(emaBuyTriangle, title="EMA Buy Triangle", location=location.belowbar, style=shape.arrowup, color=color.new(bullColor, 30), size=size.small)

// EMA Sell Triangle → Arrow Down (Above bar)
plotshape(emaSellTriangle, title="EMA Sell Triangle", location=location.abovebar, style=shape.arrowdown, color=color.new(bearColor, 30), size=size.small)


bgcolor(emaBuyTriangle  ? color.new(bullColor, 95) : na, title="EMA Bullish")
bgcolor(emaSellTriangle ? color.new(bearColor, 95) : na, title="EMA Bearish")

// Color bars
color barCol = na
barCol := showSignals and not na(buySignalPlot)  ? bullColor :
          showSignals and not na(sellSignalPlot) ? bearColor :
          showExits   and not na(exitSignalPlot) ? exitColor :
          showInsideBars and validInsideBar      ? ibColor :
          na

// Bar color OFF
barcolor(na)

// Count active zones
activeCount = 0
if array.size(ibActive) > 0
    for i = 0 to array.size(ibActive) - 1
        if array.get(ibActive, i)
            activeCount += 1

// Info labels
var label infoLabel = na
var label emaStatusLabel = na

if barstate.islast
    if showInsideBars
        if not na(infoLabel)
            label.delete(infoLabel)
        infoText = "Active IB Zones: " + str.tostring(activeCount)
        infoLabel := label.new(bar_index + 2, high, infoText, style=label.style_label_left, color=color.new(#000000, 80), textcolor=color.white, size=size.small)

    if showEMASignals
        if not na(emaStatusLabel)
            label.delete(emaStatusLabel)
        cooldownRemaining = math.max(0, emaSignalCooldown - (bar_index - math.max(lastEMABuyBar, lastEMASellBar)))
        cooldownText = cooldownRemaining > 0 ? " | Cooldown: " + str.tostring(cooldownRemaining) : " | Ready"
        signalStateText = lastEMASignal == "bullish" ? "BULLISH" : lastEMASignal == "bearish" ? "BEARISH" : "NEUTRAL"
        emaStatusText = "EMA: " + signalStateText + cooldownText
        emaStatusColor = lastEMASignal == "bullish" ? color.new(bullColor, 80) : lastEMASignal == "bearish" ? color.new(bearColor, 80) : color.new(color.gray, 80)
        emaStatusLabel := label.new(bar_index + 2, low - (atr * 0.5), emaStatusText, style=label.style_label_left, color=emaStatusColor, textcolor=color.white, size=size.small)

// Alerts
alertcondition(buySignal,                 title="IB Buy Signal",        message="Inside Bar Bullish Rejection in Uptrend - Buy Signal")
alertcondition(sellSignal,                title="IB Sell Signal",        message="Inside Bar Bearish Rejection in Downtrend - Sell Signal")
alertcondition(exitSignal,                title="Exit Signal",           message="Consolidation Detected - Exit Position")
alertcondition(validInsideBar,            title="New Inside Bar",        message="Valid Inside Bar Formed in Key Zone")
alertcondition(strongConsolidation,       title="Consolidation Alert",   message="Market Entering Consolidation Phase")
alertcondition(emaBuyTriangle,            title="EMA Volume Buy Alert",  message="EMA Turned Green with Volume Surge - Strong BUY Signal")
alertcondition(emaSellTriangle,           title="EMA Volume Sell Alert", message="EMA Turned Red with Volume Surge - Strong SELL Signal")
alertcondition(emaTurnedNeutral,          title="EMA Neutral Alert",     message="EMA Turned Gray - Market is NEUTRAL - Consider Closing Positions")
alertcondition(isVolumeSurge,             title="Volume Surge Alert",    message="High Volume Detected - Potential Big Move Incoming")
alertcondition(strongOpposingBullVolume,  title="Bull Volume Override",  message="Strong Bullish Volume Detected - Potential Signal Override")
alertcondition(strongOpposingBearVolume,  title="Bear Volume Override",  message="Strong Bearish Volume Detected - Potential Signal Override")



```
