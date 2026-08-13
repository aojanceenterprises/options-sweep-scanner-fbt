/**
 * Condition code telemetry.
 *
 * Accumulates every distinct OPRA condition code seen across scan cycles.
 * Persisted to disk so it survives server restarts.
 * We do NOT interpret the codes yet — just collect them with counts so we can
 * map integer → meaning (ISO, intermarket sweep, etc.) in a future session.
 */

import fs   from "node:fs";
import path from "node:path";
import { logger } from "./logger";

export interface CodeRecord {
  code: number;
  count: number;
  firstSeen: string;       // ISO date YYYY-MM-DD
  exampleContract: string;
}

const DATA_DIR  = path.join(process.cwd(), "data");
const FILE_PATH = path.join(DATA_DIR, "condition-code-telemetry.json");

// In-memory store — loaded from disk on first access
const _store = new Map<number, CodeRecord>();
let _loaded = false;

function ensureLoaded() {
  if (_loaded) return;
  _loaded = true;
  try {
    if (fs.existsSync(FILE_PATH)) {
      const raw: CodeRecord[] = JSON.parse(fs.readFileSync(FILE_PATH, "utf8"));
      for (const r of raw) _store.set(r.code, r);
      logger.info({ codes: _store.size }, "condition-telemetry: loaded from disk");
    }
  } catch (err) {
    logger.warn({ err }, "condition-telemetry: failed to load from disk, starting fresh");
  }
}

function persist() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE_PATH, JSON.stringify([..._store.values()], null, 2), "utf8");
  } catch (err) {
    logger.warn({ err }, "condition-telemetry: failed to persist to disk");
  }
}

/**
 * Record condition codes seen for a given contract on today's scan.
 * Should be called for each contract after sweepAnalysis runs.
 */
export function recordConditionCodes(
  codes: number[],
  contractTicker: string,
  todayISO: string,
): void {
  ensureLoaded();
  let changed = false;
  for (const code of codes) {
    const existing = _store.get(code);
    if (existing) {
      existing.count++;
      changed = true;
    } else {
      _store.set(code, {
        code,
        count: 1,
        firstSeen: todayISO,
        exampleContract: contractTicker,
      });
      changed = true;
    }
  }
  if (changed) persist();
}

/**
 * Return all known condition codes sorted by count descending.
 */
export function getConditionTelemetry(): CodeRecord[] {
  ensureLoaded();
  return [..._store.values()].sort((a, b) => b.count - a.count);
}
