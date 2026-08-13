/**
 * sweepAnalysis — pure function, unit-testable.
 *
 * Given a list of tick-level prints for a single options contract on a single
 * trading day, clusters them into bursts and identifies the dominant sweep.
 *
 * Burst definition:
 *   - A burst is a run of consecutive prints where the gap between any two
 *     adjacent prints is ≤ BURST_GAP_NS (2 seconds).
 *   - Bursts separated by less than BURST_MERGE_NS (5 seconds) are merged.
 *
 * Dominant burst: the burst with the largest total size.
 * sweepStart:     first print of the dominant burst.
 *
 * multiExchangeSimultaneous: true when 3+ distinct exchange IDs appear
 * within any 500ms window inside the burst — the intermarket sweep signature.
 */

import type { PrintRecord } from "./trades-client";
import { isCancelCorrection, isSweepConfirmed, isMultiLeg, isStockOptionCombo } from "./opra-conditions";

// Thresholds in nanoseconds
const BURST_GAP_NS           = 2_000_000_000; // 2s  — max intra-burst gap
const BURST_MERGE_NS         = 5_000_000_000; // 5s  — merge threshold
const SIMULTANEOUS_WINDOW_NS = 500_000_000;   // 500ms for multi-exchange check

export interface BurstSummary {
  startTimeMs: number;
  endTimeMs: number;
  durationSec: number;
  totalSize: number;
  printCount: number;
  maxPrintSize: number;
  distinctExchanges: number;
  vwap: number;
  multiExchangeSimultaneous: boolean;
}

export interface PrintStats {
  totalSize: number;
  printCount: number;
  avgPrintSize: number;
  maxPrintSize: number;
  maxPrintDollars: number;      // dollar value of the single largest print (lots × price × 100)
  blockVolumeDollars: number;   // sum of dollar value of ALL prints ≥ 100 lots (institutional total)
  pctVolumeFrom100Plus: number; // % of day volume from prints ≥ 100 lots
  pctVolumeFrom5Minus: number;  // % of day volume from prints ≤ 5 lots
}

export interface SweepAnalysisResult {
  sweepStartMs: number;      // first-print time of dominant burst (ms epoch)
  dominantBurst: BurstSummary;
  allBursts: BurstSummary[];
  printStats: PrintStats;
  conditionCodes: number[];  // all distinct OPRA codes seen
  /** True when ≥1 non-canceled print carries an exchange-confirmed ISO/SWEEP code. */
  sweepConfirmed: boolean;
  /** True when ≥1 non-canceled print carries a MULTI_LEG condition code. */
  multiLegSeen: boolean;
}

function nsToMs(ns: number): number {
  return Math.floor(ns / 1_000_000);
}

function buildBurstSummary(prints: PrintRecord[]): BurstSummary {
  let totalSize = 0;
  let vwapNumerator = 0;
  let maxPrintSize = 0;
  const exchanges = new Set<number>();

  for (const p of prints) {
    totalSize    += p.size;
    vwapNumerator += p.price * p.size;
    if (p.size > maxPrintSize) maxPrintSize = p.size;
    exchanges.add(p.exchange);
  }

  const vwap = totalSize > 0 ? vwapNumerator / totalSize : 0;

  // multiExchangeSimultaneous: slide a 500ms window over the burst
  let multiExchangeSimultaneous = false;
  outer: for (let i = 0; i < prints.length; i++) {
    const windowExchanges = new Set<number>();
    for (let j = i; j < prints.length; j++) {
      if (prints[j].sip_timestamp - prints[i].sip_timestamp > SIMULTANEOUS_WINDOW_NS) break;
      windowExchanges.add(prints[j].exchange);
      if (windowExchanges.size >= 3) {
        multiExchangeSimultaneous = true;
        break outer;
      }
    }
  }

  const startTimeMs = nsToMs(prints[0].sip_timestamp);
  const endTimeMs   = nsToMs(prints[prints.length - 1].sip_timestamp);

  return {
    startTimeMs,
    endTimeMs,
    durationSec: Math.round((endTimeMs - startTimeMs) / 1_000),
    totalSize,
    printCount: prints.length,
    maxPrintSize,
    distinctExchanges: exchanges.size,
    vwap: Math.round(vwap * 100) / 100,
    multiExchangeSimultaneous,
  };
}

/**
 * Analyze a full day's prints for one contract.
 * Returns null if prints is empty.
 */
export function sweepAnalysis(prints: PrintRecord[]): SweepAnalysisResult | null {
  if (prints.length === 0) return null;

  // Sort ascending by sip_timestamp
  const sorted = [...prints].sort((a, b) => a.sip_timestamp - b.sip_timestamp);

  // ── Step 1: initial burst grouping ──────────────────────────────────────
  const rawBursts: PrintRecord[][] = [];
  let current: PrintRecord[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i].sip_timestamp - sorted[i - 1].sip_timestamp;
    if (gap <= BURST_GAP_NS) {
      current.push(sorted[i]);
    } else {
      rawBursts.push(current);
      current = [sorted[i]];
    }
  }
  rawBursts.push(current);

  // ── Step 2: merge bursts separated by < 5s ──────────────────────────────
  const mergedBursts: PrintRecord[][] = [[...rawBursts[0]]];
  for (let i = 1; i < rawBursts.length; i++) {
    const prev    = mergedBursts[mergedBursts.length - 1];
    const gapToNext = rawBursts[i][0].sip_timestamp - prev[prev.length - 1].sip_timestamp;
    if (gapToNext < BURST_MERGE_NS) {
      mergedBursts[mergedBursts.length - 1].push(...rawBursts[i]);
    } else {
      mergedBursts.push([...rawBursts[i]]);
    }
  }

  // ── Step 3: summarize each burst ────────────────────────────────────────
  const allBursts = mergedBursts.map(buildBurstSummary);

  // Dominant burst = largest totalSize
  const dominantBurst = allBursts.reduce(
    (best, b) => (b.totalSize > best.totalSize ? b : best),
    allBursts[0],
  );

  // ── Step 4: whole-day print statistics ──────────────────────────────────
  let totalSize          = 0;
  let maxPrintSize       = 0;
  let maxPrintDollars    = 0; // dollar value of the HIGHEST-NOTIONAL single print (lots × price × 100)
  let blockVolumeDollars = 0; // sum of dollar value of ALL prints ≥ 100 lots (excluding cancel/corrections)
  let sizeFrom100Plus    = 0;
  let sizeFrom5Minus     = 0;
  const conditionSet = new Set<number>();
  let sweepConfirmed = false;
  let multiLegSeen   = false;

  for (const p of sorted) {
    const printDollars = p.size * p.price * 100;
    const conditions   = p.conditions ?? [];
    const isCancel     = isCancelCorrection(conditions);

    // Always count volume for size statistics (cancels/corrections are still on the tape)
    totalSize += p.size;
    if (p.size > maxPrintSize) maxPrintSize = p.size;
    if (p.size <= 5) sizeFrom5Minus += p.size;
    for (const c of conditions) conditionSet.add(c);

    // Category flags (skip canceled/late prints)
    if (!isCancel) {
      if (isSweepConfirmed(conditions)) sweepConfirmed = true;
      if (isMultiLeg(conditions))       multiLegSeen   = true;
    }

    // Dollar metrics — two categories are excluded:
    //
    //   1. CANCEL_CORRECTION (codes 201–208): trades that were later canceled or
    //      are late/out-of-sequence. Their notional was never a completed commitment.
    //
    //   2. Stock-option combos (codes 237–245): the option leg of covered calls,
    //      buy-writes, and collars. The option hedges/finances an equity position —
    //      it is NOT directional conviction. Including it inflates institutional premium.
    //
    // Remaining MULTI_LEG prints ARE counted here; their haircut (unpaired → 25%)
    // is applied later by runSpreadNetting after cross-contract pairing.
    const isCombo = isStockOptionCombo(conditions);
    if (!isCancel && !isCombo) {
      if (printDollars > maxPrintDollars) maxPrintDollars = Math.round(printDollars);
      if (p.size >= 100) {
        sizeFrom100Plus    += p.size;
        blockVolumeDollars += printDollars; // count every institutional print, not just the biggest
      }
    }
  }

  const printStats: PrintStats = {
    totalSize,
    printCount: sorted.length,
    avgPrintSize: Math.round((totalSize / sorted.length) * 10) / 10,
    maxPrintSize,
    maxPrintDollars,
    blockVolumeDollars: Math.round(blockVolumeDollars),
    pctVolumeFrom100Plus: totalSize > 0 ? Math.round((sizeFrom100Plus / totalSize) * 1_000) / 10 : 0,
    pctVolumeFrom5Minus:  totalSize > 0 ? Math.round((sizeFrom5Minus  / totalSize) * 1_000) / 10 : 0,
  };

  return {
    sweepStartMs: dominantBurst.startTimeMs,
    dominantBurst,
    allBursts,
    printStats,
    conditionCodes: [...conditionSet].sort((a, b) => a - b),
    sweepConfirmed,
    multiLegSeen,
  };
}

// ── Order-table burst reconstruction ─────────────────────────────────────────

export interface BurstDetail {
  summary: BurstSummary;
  /** Prints belonging to this burst, in ascending sip_timestamp order. */
  prints: PrintRecord[];
}

/**
 * Cluster a contract's prints into merged burst groups and return each burst
 * with its constituent prints.
 *
 * Uses the same 2 s gap / 5 s merge algorithm as sweepAnalysis so that the
 * burst boundaries in the Orders table match those in the signal drill-down.
 * Returns [] when prints is empty.
 */
export function getBursts(prints: PrintRecord[]): BurstDetail[] {
  if (prints.length === 0) return [];

  const sorted = [...prints].sort((a, b) => a.sip_timestamp - b.sip_timestamp);

  // ── Step 1: initial burst grouping (2 s gap) ─────────────────────────────
  const rawBursts: PrintRecord[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i].sip_timestamp - sorted[i - 1].sip_timestamp;
    if (gap <= BURST_GAP_NS) {
      rawBursts[rawBursts.length - 1].push(sorted[i]);
    } else {
      rawBursts.push([sorted[i]]);
    }
  }

  // ── Step 2: merge bursts separated by < 5 s ──────────────────────────────
  const mergedBursts: PrintRecord[][] = [[...rawBursts[0]]];
  for (let i = 1; i < rawBursts.length; i++) {
    const prev       = mergedBursts[mergedBursts.length - 1];
    const gapToNext  = rawBursts[i][0].sip_timestamp - prev[prev.length - 1].sip_timestamp;
    if (gapToNext < BURST_MERGE_NS) {
      prev.push(...rawBursts[i]);
    } else {
      mergedBursts.push([...rawBursts[i]]);
    }
  }

  return mergedBursts.map(bPrints => ({
    summary: buildBurstSummary(bPrints),
    prints:  bPrints,
  }));
}
