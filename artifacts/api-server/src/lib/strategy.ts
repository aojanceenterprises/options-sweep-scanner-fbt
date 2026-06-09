import { RawCandle } from "./polygon";
import { TickerConfig } from "./tickers";

export interface CandleWithIndicators extends RawCandle {
  rsi: number;
  isSignalBar: boolean;
  entryPrice: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  signalBarTime: Date | null;
}

export interface BdConfirmations {
  inZone: boolean;      // prior bar was in oversold zone (confirmed dip)
  breakout: boolean;    // Close > previous candle's high
  upturn: boolean;      // RSI rising (momentum shift confirmed)
  strongBar: boolean;   // Close in upper 50% of candle range (real buying pressure)
  count: number;        // 0–4 total confirmed
}

export interface SignalDetection {
  isSignal: boolean;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  rsiAtEntry: number;
  isSetupWarning: boolean;
  isAverageDown: boolean;   // true: already in trade, RSI dipping again within 3 days
  currentRsi: number;
  entryTime: Date;
  bdConfirmations: BdConfirmations;
}

export interface BacktestSignal {
  entryIndex: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  rsiAtEntry: number;
  exitIndex: number | null;
  exitPrice: number | null;
  status: "won" | "lost" | "pending";
  pnlPercent: number | null;
  entryTime: Date;
  exitTime: Date | null;
}

// ─── RSI (Wilder's smoothing) ─────────────────────────────────────────────────

function calculateRSI(closes: number[], period: number): number[] {
  if (closes.length < period + 1) return closes.map(() => 50);

  const rsiValues: number[] = new Array(period).fill(50);

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const change = closes[i] - closes[i - 1];
    if (change > 0) gains += change;
    else losses += Math.abs(change);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = period; i < closes.length; i++) {
    if (i === period) {
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsiValues.push(100 - 100 / (1 + rs));
      continue;
    }
    const change = closes[i] - closes[i - 1];
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? Math.abs(change) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    rsiValues.push(100 - 100 / (1 + rs));
  }

  return rsiValues;
}

// ─── BD Confirmation helpers ──────────────────────────────────────────────────

function isStrongBarClose(candle: RawCandle): boolean {
  const range = candle.high - candle.low;
  if (range < 0.001) return false;
  return (candle.close - candle.low) / range >= 0.50;
}

function buildBdConfirmations(
  candle: RawCandle,
  rsi: number,
  prevRsi: number,
  prevHigh: number,
  oversoldLevel: number,
): BdConfirmations {
  // "inZone" = PRIOR bar was in oversold territory (confirming a real dip happened)
  const inZone    = prevRsi <= oversoldLevel;
  const breakout  = candle.close > prevHigh;
  const upturn    = rsi > prevRsi;
  const strongBar = isStrongBarClose(candle);
  return { inZone, breakout, upturn, strongBar, count: +inZone + +breakout + +upturn + +strongBar };
}

// ─── Signal condition ─────────────────────────────────────────────────────────
// Requires the PRIOR bar's RSI to have been in the oversold zone — confirming
// a genuine dip occurred before the bounce. This prevents signals on sideways
// chop where RSI just grazes the threshold momentarily.
//
// Condition: prevRSI ≤ oversoldLevel  (dip confirmed on prior bar)
//          AND currentRSI > prevRSI   (RSI is now recovering)
//          AND close > prevHigh       (price breakout above prior bar's high)

function isSignalCondition(
  rsi: number,
  prevRsi: number,
  candle: RawCandle,
  prevHigh: number,
  oversoldLevel: number,
): boolean {
  const priorDip  = prevRsi <= oversoldLevel;   // genuine oversold confirmed prior bar
  const recovery  = rsi > prevRsi;              // RSI recovering
  const breakout  = candle.close > prevHigh;    // price breaking out
  return priorDip && recovery && breakout;
}

// ─── computeIndicators ────────────────────────────────────────────────────────

export function computeIndicators(
  candles: RawCandle[],
  config: TickerConfig
): CandleWithIndicators[] {
  if (candles.length === 0) return [];

  const closes = candles.map((c) => c.close);
  const rsiValues = calculateRSI(closes, config.rsiPeriod);

  const result: CandleWithIndicators[] = [];
  let inTrade = false;
  let entryPrice: number | null = null;
  let stopLoss: number | null = null;
  let takeProfit: number | null = null;
  let signalBarTime: Date | null = null;

  for (let i = 0; i < candles.length; i++) {
    const candle  = candles[i];
    const rsi     = rsiValues[i];
    const prevRsi   = i > 0 ? rsiValues[i - 1] : rsi + 1;
    const prevHigh  = i > 0 ? candles[i - 1].high : 0;

    if (!inTrade) {
      if (i > 0 && isSignalCondition(rsi, prevRsi, candle, prevHigh, config.oversoldLevel)) {
        entryPrice    = candle.close;
        stopLoss      = entryPrice * (1 - config.stopLossPct   / 100);
        takeProfit    = entryPrice * (1 + config.takeProfitPct / 100);
        signalBarTime = candle.time;
        inTrade       = true;
        result.push({ ...candle, rsi, isSignalBar: true, entryPrice, stopLoss, takeProfit, signalBarTime });
      } else {
        result.push({ ...candle, rsi, isSignalBar: false, entryPrice: null, stopLoss: null, takeProfit: null, signalBarTime: null });
      }
    } else {
      if (candle.high >= takeProfit! || candle.low <= stopLoss!) {
        inTrade       = false;
        entryPrice    = null;
        stopLoss      = null;
        takeProfit    = null;
        signalBarTime = null;
      }
      result.push({ ...candle, rsi, isSignalBar: false, entryPrice, stopLoss, takeProfit, signalBarTime });
    }
  }

  return result;
}

// ─── detectCurrentSignal ──────────────────────────────────────────────────────

const AVG_DOWN_WINDOW_HOURS = 72; // 3 trading days

export function detectCurrentSignal(
  candles: RawCandle[],
  config: TickerConfig
): SignalDetection {
  const computed = computeIndicators(candles, config);

  const emptyConfs: BdConfirmations = { inZone: false, breakout: false, upturn: false, strongBar: false, count: 0 };

  if (computed.length === 0) {
    return { isSignal: false, entryPrice: 0, stopLoss: 0, takeProfit: 0, rsiAtEntry: 50,
      isSetupWarning: false, isAverageDown: false, currentRsi: 50, entryTime: new Date(0), bdConfirmations: emptyConfs };
  }

  const last       = computed[computed.length - 1];
  const prev       = computed.length > 1 ? computed[computed.length - 2] : null;
  const currentRsi = last.rsi;
  const prevRsi    = prev?.rsi ?? currentRsi + 1;
  const prevHigh   = prev?.high ?? 0;

  const bdConfirmations = buildBdConfirmations(last, currentRsi, prevRsi, prevHigh, config.oversoldLevel);

  const isSignal = last.entryPrice !== null;

  // ── Setup warning: approaching oversold (within 8 RSI points), 2+ conditions met ──
  const warningThreshold = config.oversoldLevel + 8;
  const isSetupWarning = !isSignal && bdConfirmations.count >= 2 && currentRsi <= warningThreshold;

  // ── Average down: in active trade within 3 days, RSI dipping back into zone ──
  const isAverageDown = (() => {
    if (!isSignal) return false;
    const entryTime = last.signalBarTime;
    if (!entryTime) return false;
    const hoursInTrade = (Date.now() - entryTime.getTime()) / (1000 * 60 * 60);
    if (hoursInTrade > AVG_DOWN_WINDOW_HOURS) return false;
    // RSI must be back in or near the oversold zone on current bar
    return currentRsi <= config.oversoldLevel + 3;
  })();

  if (isSignal) {
    return {
      isSignal: true,
      entryPrice:    last.entryPrice!,
      stopLoss:      last.stopLoss!,
      takeProfit:    last.takeProfit!,
      rsiAtEntry:    currentRsi,
      isSetupWarning: false,
      isAverageDown,
      currentRsi,
      entryTime:     last.signalBarTime!,
      bdConfirmations,
    };
  }

  return {
    isSignal: false, entryPrice: 0, stopLoss: 0, takeProfit: 0,
    rsiAtEntry: 0, isSetupWarning, isAverageDown: false, currentRsi, entryTime: last.time,
    bdConfirmations,
  };
}

// ─── runBacktest ──────────────────────────────────────────────────────────────

export function runBacktest(candles: RawCandle[], config: TickerConfig): BacktestSignal[] {
  if (candles.length < config.rsiPeriod + 2) return [];

  const closes    = candles.map((c) => c.close);
  const rsiValues = calculateRSI(closes, config.rsiPeriod);
  const signals: BacktestSignal[] = [];

  let inTrade   = false;
  let tradeEntry: BacktestSignal | null = null;
  let tradeSL   = 0;
  let tradeTP   = 0;

  for (let i = 1; i < candles.length; i++) {
    const candle   = candles[i];
    const rsi      = rsiValues[i];
    const prevRsi  = rsiValues[i - 1];
    const prevHigh = candles[i - 1].high;

    if (inTrade && tradeEntry) {
      if (candle.high >= tradeTP || candle.low <= tradeSL) {
        const hitTP = candle.high >= tradeTP;
        tradeEntry.exitIndex  = i;
        tradeEntry.exitTime   = candle.time;
        tradeEntry.exitPrice  = hitTP ? tradeTP : tradeSL;
        tradeEntry.status     = hitTP ? "won" : "lost";
        tradeEntry.pnlPercent = ((tradeEntry.exitPrice - tradeEntry.entryPrice) / tradeEntry.entryPrice) * 100;
        inTrade    = false;
        tradeEntry = null;
      }
      continue;
    }

    if (isSignalCondition(rsi, prevRsi, candle, prevHigh, config.oversoldLevel)) {
      const ep = candle.close;
      const sl = ep * (1 - config.stopLossPct   / 100);
      const tp = ep * (1 + config.takeProfitPct / 100);

      const signal: BacktestSignal = {
        entryIndex: i, entryPrice: ep, stopLoss: sl, takeProfit: tp,
        rsiAtEntry: rsi, exitIndex: null, exitPrice: null,
        status: "pending", pnlPercent: null,
        entryTime: candle.time, exitTime: null,
      };

      signals.push(signal);
      tradeEntry = signal;
      tradeSL    = sl;
      tradeTP    = tp;
      inTrade    = true;
    }
  }

  return signals;
}
