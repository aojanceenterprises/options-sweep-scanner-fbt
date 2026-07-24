import app from "./app";
import { logger } from "./lib/logger";
import { runScan } from "./lib/scanner";
import { detectAndRecordAlerts } from "./lib/alerts";
import { runDiscountScan } from "./lib/discount-scanner";
import { scheduleInsightsRefresh } from "./lib/insights-generator";
import { runLearningCycle } from "./lib/pattern-miner";
import cron from "node-cron";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Auto-scan every 15 minutes during US market hours (9:30 AM – 4:00 PM ET, Mon–Fri).
  // Runs at :00, :15, :30, :45 of every hour; the market-hours guard skips off-hours ticks.
  cron.schedule("0,15,30,45 * * * 1-5", async () => {
    const now = new Date();
    // Convert to ET offset: UTC-5 (EST) or UTC-4 (EDT)
    const etOffset = isDaylightSavingTime(now) ? -4 : -5;
    const etHour = (now.getUTCHours() + etOffset + 24) % 24;
    const etMinute = now.getUTCMinutes();
    const etDecimal = etHour + etMinute / 60;

    // Market hours: 9:30 AM (9.5) to 4:00 PM (16.0) ET, PLUS one post-close catch-up
    // scan at 4:30 PM ET. The final 30m bar (3:30–4:00 PM ET) only completes at 4:00 PM,
    // and the 4:00 tick is too early for Polygon to have finalized it — so without the
    // 4:30 scan, any signal on the closing bar is never seen until the next morning,
    // where detectCurrentSignal carries it forward and the alert is suppressed as a
    // prior-day signal. That gap silently swallowed real same-day setups (e.g. MSTR).
    const inMarketHours = etDecimal >= 9.5 && etDecimal < 16.0;
    const postCloseCatchup = etHour === 16 && etMinute === 30;
    if (!inMarketHours && !postCloseCatchup) {
      logger.info({ etHour, etMinute }, "Auto-scan skipped — outside market hours");
      return;
    }

    try {
      await runScan(logger);
    } catch (err) {
      logger.error({ err }, "Auto-scan failed");
    }

    // Big-move alerts (watchlist + sector ETFs) — piggybacks on the same 15-min
    // cadence as the scan rather than its own cron, so it never adds extra
    // Polygon/Gemini load beyond what already runs here.
    try {
      await detectAndRecordAlerts(logger);
    } catch (err) {
      logger.error({ err }, "Alert detection failed");
    }

    // Discount options scan — runs every 15 min alongside the main scan.
    // With 15-min delayed Polygon data the first meaningful scan is the
    // 9:30 tick (bars through 9:15) — by 10:00 we have the full 9:30-open bar.
    try {
      await runDiscountScan();
      // Learning cycle: mine patterns + calibrate conviction weights from trade history.
      // Runs after every scan — gets smarter with every resolved setup.
      setTimeout(() => {
        runLearningCycle().catch((err) =>
          logger.warn({ err }, "Learning cycle failed")
        );
        scheduleInsightsRefresh();
      }, 3000);
    } catch (err) {
      logger.error({ err }, "Discount options auto-scan failed");
    }
  }, { timezone: "UTC" });

  logger.info("Auto-scan scheduler started — runs every 15 min during market hours (9:30–16:00 ET) plus a 16:30 ET post-close catch-up, Mon–Fri");
});

// Rough DST check: second Sunday in March → first Sunday in November
function isDaylightSavingTime(date: Date): boolean {
  const year = date.getUTCFullYear();
  const march = nthSundayOfMonth(year, 2, 2); // 2nd Sunday of March
  const november = nthSundayOfMonth(year, 10, 1); // 1st Sunday of November
  return date >= march && date < november;
}

function nthSundayOfMonth(year: number, month: number, n: number): Date {
  const first = new Date(Date.UTC(year, month, 1));
  const dayOfWeek = first.getUTCDay(); // 0 = Sunday
  const firstSunday = dayOfWeek === 0 ? 1 : 8 - dayOfWeek;
  return new Date(Date.UTC(year, month, firstSunday + (n - 1) * 7, 7, 0, 0)); // 2 AM ET = 7 AM UTC (EST)
}
