/**
 * Eastern Time trading-date utilities.
 *
 * The server runs UTC. Options market activity is always in US Eastern Time
 * (EDT = UTC-4 in summer, EST = UTC-5 in winter Nov–Mar). Using the raw UTC
 * date for Polygon API calls produces the wrong trading date between 8 PM and
 * midnight ET in summer, and between 7 PM and midnight ET in winter — the
 * exact window where a NOT_AUTHORIZED ghost can re-emerge (confirmed Aug 2026).
 *
 * We use Intl.DateTimeFormat with the America/New_York timezone, which handles
 * DST transitions correctly with no library dependency.
 */

const NY_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
// en-CA locale formats as YYYY-MM-DD natively — no regex needed.

/**
 * Returns the current US Eastern date as YYYY-MM-DD.
 * Use this everywhere a "today" trading date is needed for Polygon calls —
 * never use `new Date().toISOString().slice(0, 10)` (UTC date) for that purpose.
 */
export function getEtDate(): string {
  return NY_FMT.format(new Date());
}

/**
 * Returns the ET date N calendar days before the current ET date.
 * Useful for building lookback windows aligned to US trading days.
 * Subtracts N × 24h from now before formatting — the NY timezone conversion
 * handles any DST boundary crossed within that window.
 */
export function getEtDateMinus(days: number): string {
  return NY_FMT.format(new Date(Date.now() - days * 86_400_000));
}
