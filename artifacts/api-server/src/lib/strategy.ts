import { RawCandle } from "./polygon";
import { TickerConfig } from "./tickers";

export interface CandleWithIndicators extends RawCandle {
  rsi: number;
  isSignalBar: boolean;
  entryPrice: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  signalBarTime: Date | null; // timestamp of the candle that actually triggered the signal
}

export interface SignalDetection {
  isSignal: boolean;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  rsiAtEntry: number;
  isSetupWarning: boolean;
  currentRsi: number;
  entryTime: Date; // the candle that actually triggered the entry (not the scan time)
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
    const candle = candles[i];
    const rsi = rsiValues[i];

    if (!inTrade) {
      const prevHigh = i > 0 ? candles[i - 1].high : 0;
      const isOversold = rsi <= config.oversoldLevel;
      const isBreakout = candle.close > prevHigh;
      const isSignalBar = isOversold && isBreakout;

      if (isSignalBar) {
        entryPrice = candle.close;
        stopLoss = entryPrice * (1 - config.stopLossPct / 100);
        takeProfit = entryPrice * (1 + config.takeProfitPct / 100);
        signalBarTime = candle.time;
        inTrade = true;
        result.push({
          ...candle,
          rsi,
          isSignalBar: true,
          entryPrice,
          stopLoss,
          takeProfit,
          signalBarTime,
        });
      } else {
        result.push({ ...candle, rsi, isSignalBar: false, entryPrice: null, stopLoss: null, takeProfit: null, signalBarTime: null });
      }
    } else {
      if (candle.high >= takeProfit! || candle.low <= stopLoss!) {
        inTrade = false;
        entryPrice = null;
        stopLoss = null;
        takeProfit = null;
        signalBarTime = null;
      }
      result.push({ ...candle, rsi, isSignalBar: false, entryPrice, stopLoss, takeProfit, signalBarTime });
    }
  }

  return result;
}

export function detectCurrentSignal(
  candles: RawCandle[],
  config: TickerConfig
): SignalDetection {
  const computed = computeIndicators(candles, config);
  if (computed.length === 0) {
    return {
      isSignal: false,
      entryPrice: 0,
      stopLoss: 0,
      takeProfit: 0,
      rsiAtEntry: 50,
      isSetupWarning: false,
      currentRsi: 50,
      entryTime: new Date(0),
    };
  }

  const last = computed[computed.length - 1];
  const currentRsi = last.rsi;
  const isSignal = last.entryPrice !== null;
  const warningThreshold = config.oversoldLevel + 8;
  const isSetupWarning = !isSignal && currentRsi <= warningThreshold;

  if (isSignal) {
    return {
      isSignal: true,
      entryPrice: last.entryPrice!,
      stopLoss: last.stopLoss!,
      takeProfit: last.takeProfit!,
      rsiAtEntry: currentRsi,
      isSetupWarning: false,
      currentRsi,
      // Use the actual signal bar time, not the current/last candle time.
      // last.signalBarTime is always set when entryPrice is non-null.
      entryTime: last.signalBarTime!,
    };
  }

  return {
    isSignal: false,
    entryPrice: 0,
    stopLoss: 0,
    takeProfit: 0,
    rsiAtEntry: 0,
    isSetupWarning,
    currentRsi,
    entryTime: last.time,
  };
}

export function runBacktest(candles: RawCandle[], config: TickerConfig): BacktestSignal[] {
  if (candles.length < config.rsiPeriod + 2) return [];

  const closes = candles.map((c) => c.close);
  const rsiValues = calculateRSI(closes, config.rsiPeriod);
  const signals: BacktestSignal[] = [];

  let inTrade = false;
  let tradeEntry: BacktestSignal | null = null;
  let tradeSL = 0;
  let tradeTP = 0;

  for (let i = 1; i < candles.length; i++) {
    const candle = candles[i];
    const rsi = rsiValues[i];

    if (inTrade && tradeEntry) {
      if (candle.high >= tradeTP || candle.low <= tradeSL) {
        const hitTP = candle.high >= tradeTP;
        tradeEntry.exitIndex = i;
        tradeEntry.exitTime = candle.time;
        tradeEntry.exitPrice = hitTP ? tradeTP : tradeSL;
        tradeEntry.status = hitTP ? "won" : "lost";
        tradeEntry.pnlPercent =
          ((tradeEntry.exitPrice - tradeEntry.entryPrice) / tradeEntry.entryPrice) * 100;
        inTrade = false;
        tradeEntry = null;
      }
      continue;
    }

    const prevHigh = candles[i - 1].high;
    const isOversold = rsi <= config.oversoldLevel;
    const isBreakout = candle.close > prevHigh;

    if (isOversold && isBreakout) {
      const ep = candle.close;
      const sl = ep * (1 - config.stopLossPct / 100);
      const tp = ep * (1 + config.takeProfitPct / 100);

      const signal: BacktestSignal = {
        entryIndex: i,
        entryPrice: ep,
        stopLoss: sl,
        takeProfit: tp,
        rsiAtEntry: rsi,
        exitIndex: null,
        exitPrice: null,
        status: "pending",
        pnlPercent: null,
        entryTime: candle.time,
        exitTime: null,
      };

      signals.push(signal);
      tradeEntry = signal;
      tradeSL = sl;
      tradeTP = tp;
      inTrade = true;
    }
  }

  return signals;
}
