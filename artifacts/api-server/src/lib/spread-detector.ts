/**
 * Spread Detector — multi-leg structure detection and premium netting.
 *
 * Two layered methods:
 *
 *   Method A (exchange-confirmed, primary):
 *     Any print whose OPRA condition code is MULTI_LEG is a spread leg by the
 *     exchange's own declaration. MULTI_LEG prints on different strikes of the
 *     same (symbol, expiry, contractType) within 100ms of each other → matched
 *     structure.
 *
 *   Method B (timing inference, fallback + cross-check):
 *     Non-MULTI_LEG prints on different strikes of the same (symbol, expiry,
 *     contractType) whose sip_timestamps are within 100ms of each other AND
 *     whose sizes are within 10% of each other → presumed spread legs.
 *     Only institutional prints (≥100 lots) considered for Method B.
 *
 * Premium netting:
 *   Long leg: closer to ATM (calls = lower strike; puts = higher strike) by the
 *   debit-spread convention. Receives netPremium = |longGross - shortGross|.
 *   Short leg: receives 0 effective premium from the matched portion.
 *
 *   When direction is ambiguous (same strike, or net < 5% of gross):
 *   netPremium = grossPremium × 0.25 as a conservative haircut; flagged ambiguous.
 *
 * Integration:
 *   runSpreadNetting() stamps effectiveBlockVolumeDollars, effectiveBlockPrintDollars,
 *   isSpreadShortLeg, and spreadInfo onto FlowEntry objects so computeSignalsV2 can
 *   substitute net for gross without restructuring signal formation.
 */

import type { PrintRecord } from './trades-client';
import type { FlowEntry }   from './options-flow-scanner';
import { isCancelCorrection, isMultiLeg, isSweepConfirmed } from './opra-conditions';
import { logger } from './logger';

// ── Thresholds ────────────────────────────────────────────────────────────────

const SPREAD_WINDOW_NS  = 100_000_000;  // 100ms in nanoseconds
const SIZE_TOLERANCE    = 0.10;         // 10% size difference
const AMBIGUOUS_NET_PCT = 0.05;         // flag ambiguous when net < 5% of gross
const HAIRCUT           = 0.25;         // conservative haircut for ambiguous structures
const MIN_INST_SIZE     = 100;          // lots — Method B only matches ≥100-lot prints

// ── Public types ──────────────────────────────────────────────────────────────

export type SpreadMethod        = 'A' | 'B';
export type SpreadStructureType = 'vertical' | 'unknown-multi-leg';

export interface SpreadLegInfo {
  contractTicker: string;
  strike: number;
  contractType: 'call' | 'put';
  /** Sum of matched-print dollars for this leg (gross, before netting). */
  matchedGrossDollars: number;
  /** True = closer to ATM = long (bought) side of a debit spread. */
  isLong: boolean;
}

export interface SpreadStructure {
  legs: [SpreadLegInfo, SpreadLegInfo];
  grossPremium: number;
  netPremium:   number;
  structureType: SpreadStructureType;
  method:        SpreadMethod;
  ambiguous:     boolean;
}

/** Lightweight spread info stamped onto each FlowEntry leg. */
export interface ContractSpreadInfo {
  method:        SpreadMethod;
  structureType: SpreadStructureType;
  grossPremium:  number;
  netPremium:    number;
  isLong:        boolean;
  partnerStrike: number;
  partnerContractTicker: string;
  ambiguous:     boolean;
}

// ── Internal types ────────────────────────────────────────────────────────────

interface ContractInput {
  contractTicker: string;
  strike:         number;
  contractType:   'call' | 'put';
  underlyingPrice: number;
  prints:         PrintRecord[];
}

// ── Core detection ────────────────────────────────────────────────────────────

/**
 * Detect spread structures across contracts in one (symbol, expiry, contractType) bucket.
 * Each pair of contracts is checked via Method A first, then Method B.
 */
interface DetectSpreadsResult {
  structures:    SpreadStructure[];
  /** All PrintRecord objects committed to a Method A (exchange-confirmed) structure.
   *  Used by runSpreadNetting to identify unpaired MULTI_LEG prints for haircut. */
  pairedMLPrints: Set<PrintRecord>;
}

function detectSpreads(contracts: ContractInput[]): DetectSpreadsResult {
  if (contracts.length < 2) return { structures: [], pairedMLPrints: new Set() };

  const structures: SpreadStructure[] = [];
  // Track prints already committed to a Method-A structure so Method B doesn't double-count.
  const methodAUsedPrints = new Set<PrintRecord>();

  // ── Method A ────────────────────────────────────────────────────────────
  // Collect all MULTI_LEG prints (non-canceled) with their source contract.
  const allML: Array<{ input: ContractInput; print: PrintRecord }> = [];
  for (const c of contracts) {
    for (const p of c.prints) {
      if (!isCancelCorrection(p.conditions) && isMultiLeg(p.conditions)) {
        allML.push({ input: c, print: p });
      }
    }
  }
  allML.sort((a, b) => a.print.sip_timestamp - b.print.sip_timestamp);

  const usedML = new Set<PrintRecord>();
  for (let i = 0; i < allML.length; i++) {
    const { input: cA, print: pA } = allML[i];
    if (usedML.has(pA)) continue;

    for (let j = i + 1; j < allML.length; j++) {
      const { input: cB, print: pB } = allML[j];
      if (usedML.has(pB)) continue;
      if (cA.contractTicker === cB.contractTicker) continue; // same contract

      const gapNs = pB.sip_timestamp - pA.sip_timestamp;
      if (gapNs > SPREAD_WINDOW_NS) break; // sorted — no further candidates

      const sizeA = pA.size, sizeB = pB.size;
      const sizeRatio = Math.abs(sizeA - sizeB) / Math.max(sizeA, sizeB);
      if (sizeRatio > SIZE_TOLERANCE) continue;

      const grossA = pA.size * pA.price * 100;
      const grossB = pB.size * pB.price * 100;
      const structure = buildStructure(cA, grossA, cB, grossB, 'A');

      logger.info(
        { symExpiry: `${cA.contractTicker.slice(0, -15)}`, strikeA: cA.strike, strikeB: cB.strike, gapMs: Math.round(gapNs / 1_000_000), sizeA, sizeB, grossPremium: Math.round(structure.grossPremium), netPremium: Math.round(structure.netPremium), method: 'A', ambiguous: structure.ambiguous },
        'spread-detector: Method A structure detected'
      );

      usedML.add(pA);
      usedML.add(pB);
      methodAUsedPrints.add(pA);
      methodAUsedPrints.add(pB);
      structures.push(structure);
      break; // pA is consumed
    }
  }
  // Method A complete — methodAUsedPrints now holds every paired MULTI_LEG print.

  // ── Method B ────────────────────────────────────────────────────────────
  // For each pair of contracts: find timing-matched ≥100-lot outright prints.
  for (let i = 0; i < contracts.length; i++) {
    for (let j = i + 1; j < contracts.length; j++) {
      const cA = contracts[i];
      const cB = contracts[j];

      // Non-canceled, non-MULTI_LEG, institutional (≥100 lots)
      const printsA = cA.prints.filter(
        p => !isCancelCorrection(p.conditions) && !isMultiLeg(p.conditions)
            && !methodAUsedPrints.has(p) && p.size >= MIN_INST_SIZE
      );
      const printsB = cB.prints.filter(
        p => !isCancelCorrection(p.conditions) && !isMultiLeg(p.conditions)
            && !methodAUsedPrints.has(p) && p.size >= MIN_INST_SIZE
      );
      if (printsA.length === 0 || printsB.length === 0) continue;

      const sortedA = [...printsA].sort((a, b) => a.sip_timestamp - b.sip_timestamp);
      const sortedB = [...printsB].sort((a, b) => a.sip_timestamp - b.sip_timestamp);

      let matchedGrossA = 0;
      let matchedGrossB = 0;
      const matchedB = new Set<PrintRecord>();

      let jStart = 0;
      for (const pA of sortedA) {
        // Advance lower bound
        while (jStart < sortedB.length && sortedB[jStart].sip_timestamp < pA.sip_timestamp - SPREAD_WINDOW_NS) {
          jStart++;
        }
        for (let k = jStart; k < sortedB.length; k++) {
          const pB = sortedB[k];
          if (pB.sip_timestamp > pA.sip_timestamp + SPREAD_WINDOW_NS) break;
          if (matchedB.has(pB)) continue;

          const sizeRatio = Math.abs(pA.size - pB.size) / Math.max(pA.size, pB.size);
          if (sizeRatio > SIZE_TOLERANCE) continue;

          const gapNs = Math.abs(pA.sip_timestamp - pB.sip_timestamp);
          logger.debug(
            { strikeA: cA.strike, strikeB: cB.strike, gapMs: Math.round(gapNs / 1_000_000), sizeA: pA.size, sizeB: pB.size, sizeRatio: Math.round(sizeRatio * 100) },
            'spread-detector: Method B candidate pair'
          );

          matchedB.add(pB);
          matchedGrossA += pA.size * pA.price * 100;
          matchedGrossB += pB.size * pB.price * 100;
          break; // each pA matches at most one pB
        }
      }

      if (matchedB.size === 0) continue;

      const structure = buildStructure(cA, matchedGrossA, cB, matchedGrossB, 'B');
      logger.info(
        { strikeA: cA.strike, strikeB: cB.strike, grossPremium: Math.round(structure.grossPremium), netPremium: Math.round(structure.netPremium), method: 'B', ambiguous: structure.ambiguous, pairCount: matchedB.size },
        'spread-detector: Method B structure detected'
      );
      structures.push(structure);
    }
  }

  return { structures, pairedMLPrints: methodAUsedPrints };
}

/**
 * Build a SpreadStructure for a detected (ctA, ctB) pair.
 * Applies the debit-spread ATM-proximity convention to determine long vs short.
 */
function buildStructure(
  cA: ContractInput, grossA: number,
  cB: ContractInput, grossB: number,
  method: SpreadMethod,
): SpreadStructure {
  const grossPremium = grossA + grossB;
  let longInput: ContractInput, shortInput: ContractInput;
  let longGross: number, shortGross: number;
  let ambiguous = false;

  // Debit-spread ATM-proximity convention:
  //   calls: lower strike = closer to ATM = long (bought)
  //   puts:  higher strike = closer to ATM = long (bought)
  const ct = cA.contractType;
  if (cA.strike === cB.strike) {
    // Same strike — shouldn't happen in a spread; flag ambiguous
    ambiguous = true;
    longInput = cA; longGross = grossA;
    shortInput = cB; shortGross = grossB;
  } else if (ct === 'call') {
    if (cA.strike < cB.strike) { longInput = cA; longGross = grossA; shortInput = cB; shortGross = grossB; }
    else                        { longInput = cB; longGross = grossB; shortInput = cA; shortGross = grossA; }
  } else {
    if (cA.strike > cB.strike) { longInput = cA; longGross = grossA; shortInput = cB; shortGross = grossB; }
    else                        { longInput = cB; longGross = grossB; shortInput = cA; shortGross = grossA; }
  }

  let netPremium = Math.abs(longGross - shortGross);
  // If net is less than 5% of gross, the premium is nearly equal — direction unclear.
  if (!ambiguous && netPremium < grossPremium * AMBIGUOUS_NET_PCT) {
    ambiguous = true;
  }
  if (ambiguous) {
    netPremium = grossPremium * HAIRCUT;
  }

  return {
    legs: [
      { contractTicker: longInput.contractTicker, strike: longInput.strike, contractType: ct, matchedGrossDollars: longGross, isLong: true },
      { contractTicker: shortInput.contractTicker, strike: shortInput.strike, contractType: ct, matchedGrossDollars: shortGross, isLong: false },
    ],
    grossPremium,
    netPremium,
    structureType: ambiguous ? 'unknown-multi-leg' : 'vertical',
    method,
    ambiguous,
  };
}

// ── Public integration function ───────────────────────────────────────────────

/**
 * Run spread detection across all enrichment candidates and stamp the results
 * onto each FlowEntry. Three sequential passes per (symbol, expiry, contractType) group:
 *
 *   Pass 1 — sweepConfirmed: stamp ISO flag on all entries with prints.
 *
 *   Pass 2 — spread netting: detect structures (Method A + B), stamp
 *     effectiveBlockVolumeDollars and effectiveBlockPrintDollars on paired legs.
 *     Long:  (blockVol − matchedGross) + netPremium
 *     Short: (blockVol − matchedGross)
 *
 *   Pass 3 — unpaired MULTI_LEG haircut: any MULTI_LEG-coded print that failed
 *     to find a partner in Method A is definitionally NOT an outright bet
 *     (the exchange declared it a structure leg). Apply 25% haircut on its
 *     notional contribution — never count it at full gross.
 *
 *     haircutSavings = unpairedMLGross × 0.75
 *     effectiveBlockVolumeDollars -= haircutSavings   (clamped ≥ 0)
 *     effectiveBlockPrintDollars  updated proportionally
 *
 * getRawPrints: callback to retrieve today's PrintRecord[] for a contract ticker.
 */
export function runSpreadNetting(
  entries: FlowEntry[],
  getRawPrints: (contractTicker: string) => PrintRecord[],
): void {

  // ── Pass 1: sweepConfirmed ───────────────────────────────────────────────
  for (const e of entries) {
    const prints = getRawPrints(e.contractTicker);
    if (prints.length > 0) {
      e.sweepConfirmed = prints.some(
        p => !isCancelCorrection(p.conditions) && isSweepConfirmed(p.conditions)
      );
    }
  }

  // ── Build (symbol, expiry, contractType) groups ──────────────────────────
  const groups = new Map<string, FlowEntry[]>();
  for (const e of entries) {
    const key = `${e.symbol}|${e.expiry}|${e.contractType}`;
    const arr = groups.get(key) ?? [];
    arr.push(e);
    groups.set(key, arr);
  }

  for (const [, groupEntries] of groups) {
    if (groupEntries.length < 2) continue;

    const inputs: ContractInput[] = groupEntries.map(e => ({
      contractTicker:  e.contractTicker,
      strike:          e.strike,
      contractType:    e.contractType,
      underlyingPrice: e.underlyingPrice,
      prints:          getRawPrints(e.contractTicker),
    }));

    if (inputs.every(c => c.prints.length === 0)) continue;

    const { structures, pairedMLPrints } = detectSpreads(inputs);

    // Build lookup once for this group
    const entryByTicker = new Map(groupEntries.map(e => [e.contractTicker, e]));

    // ── Pass 2: stamp paired spread structures ───────────────────────────
    for (const struct of structures) {
      const [longLeg, shortLeg] = struct.legs;
      const longEntry  = entryByTicker.get(longLeg.contractTicker);
      const shortEntry = entryByTicker.get(shortLeg.contractTicker);

      if (longEntry) {
        const grossBlockV = longEntry.blockVolumeDollars ?? 0;
        const matched     = longLeg.matchedGrossDollars;
        const unmatched   = Math.max(0, grossBlockV - matched);
        const maxUnmatchedPrint = unmatched > 0 ? (longEntry.blockPrintDollars ?? 0) : 0;

        longEntry.effectiveBlockVolumeDollars = unmatched + struct.netPremium;
        longEntry.effectiveBlockPrintDollars  = Math.max(maxUnmatchedPrint, struct.netPremium);
        longEntry.isSpreadShortLeg = false;
        longEntry.spreadInfo = {
          method:                struct.method,
          structureType:         struct.structureType,
          grossPremium:          struct.grossPremium,
          netPremium:            struct.netPremium,
          isLong:                true,
          partnerStrike:         shortLeg.strike,
          partnerContractTicker: shortLeg.contractTicker,
          ambiguous:             struct.ambiguous,
        };
        logger.info(
          { ct: longEntry.contractTicker, isLong: true, grossBlock: Math.round(grossBlockV), matched: Math.round(matched), netPremium: Math.round(struct.netPremium), effectiveBlock: Math.round(longEntry.effectiveBlockVolumeDollars) },
          'spread-detector: stamped long leg'
        );
      }

      if (shortEntry) {
        const grossBlockV = shortEntry.blockVolumeDollars ?? 0;
        const matched     = shortLeg.matchedGrossDollars;
        const unmatched   = Math.max(0, grossBlockV - matched);

        shortEntry.effectiveBlockVolumeDollars = unmatched;
        shortEntry.effectiveBlockPrintDollars  = unmatched > 0 ? Math.min(shortEntry.blockPrintDollars ?? 0, unmatched) : 0;
        shortEntry.isSpreadShortLeg = true;
        shortEntry.spreadInfo = {
          method:                struct.method,
          structureType:         struct.structureType,
          grossPremium:          struct.grossPremium,
          netPremium:            struct.netPremium,
          isLong:                false,
          partnerStrike:         longLeg.strike,
          partnerContractTicker: longLeg.contractTicker,
          ambiguous:             struct.ambiguous,
        };
        logger.info(
          { ct: shortEntry.contractTicker, isLong: false, grossBlock: Math.round(grossBlockV), matched: Math.round(matched), unmatched: Math.round(unmatched), effectiveBlock: Math.round(shortEntry.effectiveBlockVolumeDollars) },
          'spread-detector: stamped short leg'
        );
      }
    }

    // ── Pass 3: unpaired MULTI_LEG haircut ───────────────────────────────
    // Any MULTI_LEG-coded print that failed Method A pairing is an exchange-declared
    // structure leg without a visible partner (e.g. straddle, calendar, ratio where
    // the sibling was in a different contractType or expiry and fell outside our
    // same-bucket grouping). Counting it at full gross as "outright conviction" is
    // backwards. Apply a conservative 25% haircut — 75% of its notional is removed.
    for (const input of inputs) {
      const entry = entryByTicker.get(input.contractTicker);
      if (!entry) continue;

      // Sum gross dollars of non-cancel MULTI_LEG ≥100-lot prints that were NOT paired.
      const unpairedMLGross = input.prints
        .filter(p =>
          !isCancelCorrection(p.conditions) &&
          isMultiLeg(p.conditions) &&
          p.size >= MIN_INST_SIZE &&
          !pairedMLPrints.has(p)
        )
        .reduce((sum, p) => sum + p.size * p.price * 100, 0);

      if (unpairedMLGross <= 0) continue;

      const haircutSavings = unpairedMLGross * 0.75; // 75% removed, 25% kept
      const baseVol   = entry.effectiveBlockVolumeDollars ?? entry.blockVolumeDollars ?? 0;
      const blockVol  = entry.blockVolumeDollars ?? 0;

      entry.effectiveBlockVolumeDollars = Math.max(0, baseVol - haircutSavings);

      // Adjust effectiveBlockPrintDollars proportionally.
      // mlFrac = fraction of total block volume that is unpaired MULTI_LEG.
      // The max-print estimate is reduced by the same haircut fraction.
      const mlFrac = blockVol > 0 ? Math.min(1, unpairedMLGross / blockVol) : 0;
      const basePrint = entry.effectiveBlockPrintDollars ?? entry.blockPrintDollars ?? 0;
      entry.effectiveBlockPrintDollars = Math.max(
        entry.spreadInfo?.netPremium ?? 0,
        Math.round(basePrint * (1 - mlFrac * 0.75))
      );

      logger.info(
        { ct: entry.contractTicker, unpairedMLGross: Math.round(unpairedMLGross), haircutSavings: Math.round(haircutSavings), baseVol: Math.round(baseVol), effectiveVol: Math.round(entry.effectiveBlockVolumeDollars) },
        'spread-detector: unpaired MULTI_LEG haircut applied'
      );
    }
  }
}
