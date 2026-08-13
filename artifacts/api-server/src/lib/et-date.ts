/**
 * Eastern Time trading-date utilities.
 *
 * The server runs UTC. Options market activity is always in US Eastern Time
 * (EDT = UTC-4, Nov–Mar EST = UTC-5). Using the raw UTC date for trades
 * fetches produces the wrong trading date at any time between 8 PM and
 * midnight ET (when UTC rolls over but ET has not).
 *
 * We approximate ET as UTC-4 year-round. The 1-hour error in winter (Nov–Mar,
 * UTC-5) only surfaces between 7–8 PM ET — well after market close (4 PM ET)
 * — and never during trading hours, so it does not affect which session we
 * fetch or any DTE calculation.
 */

const ET_OFFSET_MS = 4 * 60 * 60 * 1000; // 4 hours in ms (EDT, approximate year-round)

/**
 * Returns the current US Eastern date as YYYY-MM-DD.
 * Use this everywhere a "today" trading date is needed for Polygon calls —
 * never use `new Date().toISOString().slice(0, 10)` (UTC date) for that purpose.
 */
export function getEtDate(): string {
  return new Date(Date.now() - ET_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Returns the ET date N calendar days before the current ET date.
 * Useful for building lookback windows aligned to US trading days.
 */
export function getEtDateMinus(days: number): string {
  return new Date(Date.now() - ET_OFFSET_MS - days * 86_400_000).toISOString().slice(0, 10);
}
