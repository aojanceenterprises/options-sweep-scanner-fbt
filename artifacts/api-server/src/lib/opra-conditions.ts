/**
 * OPRA Options Condition Code Reference
 *
 * Sourced from Polygon GET /v3/reference/conditions?asset_class=options
 * All 33 codes in the reference set are mapped here.
 * The 15 codes we have observed in live scans are marked with [OBSERVED].
 *
 * Categories:
 *   REGULAR           — standard single-leg outright fills (include fully)
 *   SWEEP             — exchange-confirmed intermarket sweep orders (ISO)
 *   MULTI_LEG         — exchange-confirmed spread / complex structure legs
 *   CANCEL_CORRECTION — cancels, late, out-of-sequence (exclude from dollar tallies)
 *   OTHER             — stock+option combos, extended hours, compression (flag; don't net)
 *
 * The 15 live codes and their categories:
 *   209 Automatic Execution                                    → REGULAR
 *   219 Intermarket Sweep Order                                → SWEEP      [ISO confirms sweep]
 *   227 Single Leg Auction Non ISO                             → REGULAR
 *   228 Single Leg Auction ISO                                 → SWEEP      [ISO auction]
 *   229 Single Leg Cross Non ISO                               → REGULAR
 *   231 Single Leg Floor Trade                                 → REGULAR
 *   232 Multi Leg auto-electronic trade                        → MULTI_LEG  [spread leg]
 *   233 Multi Leg Auction                                      → MULTI_LEG  [spread leg]
 *   234 Multi Leg Cross                                        → MULTI_LEG  [spread leg]
 *   235 Multi Leg floor trade                                  → MULTI_LEG  [spread leg]
 *   236 Multi Leg auto-electronic trade against single leg(s)  → MULTI_LEG  [spread leg]
 *   237 Stock Options Auction                                   → OTHER      [stock+option combo]
 *   239 Multi Leg floor trade against single leg(s)            → MULTI_LEG  [spread leg]
 *   240 Stock Options auto-electronic trade                    → OTHER      [stock+option combo]
 *   241 Stock Options Cross                                     → OTHER      [stock+option combo]
 */

export type ConditionCategory =
  | 'REGULAR'
  | 'SWEEP'
  | 'MULTI_LEG'
  | 'CANCEL_CORRECTION'
  | 'OTHER';

export interface OpraCondition {
  code: number;
  name: string;
  category: ConditionCategory;
}

// Full reference set — all 33 codes from the Polygon options conditions endpoint.
export const OPRA_CONDITIONS: Record<number, OpraCondition> = {
  // ── CANCEL / CORRECTION ──────────────────────────────────────────────────
  201: { code: 201, name: 'Canceled',                                                        category: 'CANCEL_CORRECTION' },
  202: { code: 202, name: 'Late and Out Of Sequence',                                        category: 'CANCEL_CORRECTION' },
  203: { code: 203, name: 'Last and Canceled',                                               category: 'CANCEL_CORRECTION' },
  204: { code: 204, name: 'Late',                                                            category: 'CANCEL_CORRECTION' },
  205: { code: 205, name: 'Opening Trade and Canceled',                                      category: 'CANCEL_CORRECTION' },
  206: { code: 206, name: 'Opening Trade, Late, and Out Of Sequence',                        category: 'CANCEL_CORRECTION' },
  207: { code: 207, name: 'Only Trade and Canceled',                                         category: 'CANCEL_CORRECTION' },
  208: { code: 208, name: 'Opening Trade and Late',                                          category: 'CANCEL_CORRECTION' },

  // ── REGULAR ──────────────────────────────────────────────────────────────
  209: { code: 209, name: 'Automatic Execution',                                             category: 'REGULAR'           }, // [OBSERVED]
  210: { code: 210, name: 'Reopening Trade',                                                 category: 'REGULAR'           },
  227: { code: 227, name: 'Single Leg Auction Non ISO',                                      category: 'REGULAR'           }, // [OBSERVED]
  229: { code: 229, name: 'Single Leg Cross Non ISO',                                        category: 'REGULAR'           }, // [OBSERVED]
  231: { code: 231, name: 'Single Leg Floor Trade',                                          category: 'REGULAR'           }, // [OBSERVED]

  // ── SWEEP (exchange-confirmed intermarket sweep / ISO) ────────────────────
  219: { code: 219, name: 'Intermarket Sweep Order',                                         category: 'SWEEP'             }, // [OBSERVED]
  228: { code: 228, name: 'Single Leg Auction ISO',                                          category: 'SWEEP'             }, // [OBSERVED]
  230: { code: 230, name: 'Single Leg Cross ISO',                                            category: 'SWEEP'             },

  // ── MULTI_LEG (exchange-confirmed spread / complex structure legs) ─────────
  232: { code: 232, name: 'Multi Leg auto-electronic trade',                                 category: 'MULTI_LEG'         }, // [OBSERVED]
  233: { code: 233, name: 'Multi Leg Auction',                                               category: 'MULTI_LEG'         }, // [OBSERVED]
  234: { code: 234, name: 'Multi Leg Cross',                                                 category: 'MULTI_LEG'         }, // [OBSERVED]
  235: { code: 235, name: 'Multi Leg floor trade',                                           category: 'MULTI_LEG'         }, // [OBSERVED]
  236: { code: 236, name: 'Multi Leg auto-electronic trade against single leg(s)',           category: 'MULTI_LEG'         }, // [OBSERVED]
  238: { code: 238, name: 'Multi Leg Auction against single leg(s)',                         category: 'MULTI_LEG'         },
  239: { code: 239, name: 'Multi Leg floor trade against single leg(s)',                     category: 'MULTI_LEG'         }, // [OBSERVED]
  246: { code: 246, name: 'Multi Leg Floor Trade of Proprietary Products',                   category: 'MULTI_LEG'         },

  // ── OTHER (stock+option combos, compression, extended hours) ─────────────
  // Stock+option combos pair an equity leg with an options leg — we cannot net
  // the options side without knowing the stock leg's economics. Flag for display;
  // do not apply spread netting.
  237: { code: 237, name: 'Stock Options Auction',                                           category: 'OTHER'             }, // [OBSERVED]
  240: { code: 240, name: 'Stock Options auto-electronic trade',                             category: 'OTHER'             }, // [OBSERVED]
  241: { code: 241, name: 'Stock Options Cross',                                             category: 'OTHER'             }, // [OBSERVED]
  242: { code: 242, name: 'Stock Options floor trade',                                       category: 'OTHER'             },
  243: { code: 243, name: 'Stock Options auto-electronic trade against single leg(s)',       category: 'OTHER'             },
  244: { code: 244, name: 'Stock Options Auction against single leg(s)',                     category: 'OTHER'             },
  245: { code: 245, name: 'Stock Options floor trade against single leg(s)',                 category: 'OTHER'             },
  // Compression trades close/offset existing positions — not new directional commitment.
  247: { code: 247, name: 'Multilateral Compression Trade of Proprietary Products',          category: 'OTHER'             },
  248: { code: 248, name: 'Extended Hours Trade',                                            category: 'OTHER'             },
};

// ─── Helper functions ─────────────────────────────────────────────────────────

export function getCondition(code: number): OpraCondition | undefined {
  return OPRA_CONDITIONS[code];
}

export function getConditionCategory(code: number): ConditionCategory {
  return OPRA_CONDITIONS[code]?.category ?? 'OTHER';
}

/** True when any condition on a print is CANCEL_CORRECTION. */
export function isCancelCorrection(conditions: number[]): boolean {
  return conditions.some(c => getConditionCategory(c) === 'CANCEL_CORRECTION');
}

/** True when any condition is an exchange-confirmed intermarket sweep (ISO). */
export function isSweepConfirmed(conditions: number[]): boolean {
  return conditions.some(c => getConditionCategory(c) === 'SWEEP');
}

/** True when any condition declares this print as part of a multi-leg structure. */
export function isMultiLeg(conditions: number[]): boolean {
  return conditions.some(c => getConditionCategory(c) === 'MULTI_LEG');
}

/** True when any condition is a stock+option combo (OTHER sub-type — not pure options spread). */
export function isStockOptionCombo(conditions: number[]): boolean {
  return conditions.some(c => {
    const cat = getConditionCategory(c);
    return cat === 'OTHER' && (c >= 237 && c <= 245);
  });
}

/**
 * Return the 15 observed codes with their full mapping.
 * Used for acceptance-test reporting.
 */
export const OBSERVED_CODES = [209, 219, 227, 228, 229, 231, 232, 233, 234, 235, 236, 237, 239, 240, 241] as const;
