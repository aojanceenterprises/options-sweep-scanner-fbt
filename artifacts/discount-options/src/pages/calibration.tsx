/**
 * Calibration Review — Institutional Flow Score v2
 *
 * Engineer-only page. Shows the top-15 signals ranked by the NEW v2 constants
 * (FLOOR=0.0005, CAP=0.023) side-by-side with what the PRIOR provisional
 * constants (FLOOR=0.001, CAP=0.10) would have scored each signal.
 *
 * Exposes full score decomposition: r, skew, concentration, otmMult, basis.
 * Sign off here → constants are finalised → task #14 complete.
 */

import React, { useState } from 'react';
import { Link } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw, AlertCircle, CheckCircle, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';

// ─── Types ────────────────────────────────────────────────────────────────────

interface CalibrationRow {
  rankNew: number;
  rankOld: number | null;
  symbol: string;
  expiry: string;
  dte: number;
  direction: 'call' | 'put';
  basis: 'FULL' | 'PARTIAL';
  r: number;
  skew: number;
  concentration: number;
  otmMult: number;
  relSizeNew: number;
  relSizeOld: number;
  scoreNew: number;
  labelNew: string;
  scoreOld: number;
  labelOld: string;
  instDomPremium: number;
  chainOpenValue: number;
  sweepCount: number;
}

interface CalibrationReport {
  constants: {
    new: { floor: number; cap: number };
    old: { floor: number; cap: number };
    note: string;
  };
  totalSignals: number;
  fullBasisCount: number;
  partialBasisCount: number;
  top15: CalibrationRow[];
  scannedAt: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt$(v: number) {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000)     return `$${(v / 1_000).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
}

function fmtPct(v: number) { return `${(v * 100).toFixed(3)}%`; }
function fmtF(v: number, d = 3) { return v.toFixed(d); }

function scoreColor(score: number) {
  if (score >= 80) return 'text-purple-400';
  if (score >= 60) return 'text-green-400';
  if (score >= 40) return 'text-yellow-400';
  return 'text-slate-400';
}

function rankDelta(rankNew: number, rankOld: number | null) {
  if (rankOld === null) return null;
  const delta = rankOld - rankNew; // positive = moved up
  if (delta === 0) return <span className="text-slate-500">—</span>;
  if (delta > 0)   return <span className="text-green-400">▲{delta}</span>;
  return                  <span className="text-red-400">▼{Math.abs(delta)}</span>;
}

// ─── Fetch ───────────────────────────────────────────────────────────────────

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

async function fetchCalibration(): Promise<CalibrationReport> {
  const res = await fetch(`${BASE}/api/discount-options/calibration`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function Calibration() {
  const [refetchKey, setRefetchKey] = useState(0);

  const { data, isLoading, isError, error, isFetching } = useQuery<CalibrationReport, Error>({
    queryKey: ['calibration', refetchKey],
    queryFn: fetchCalibration,
    staleTime: 10 * 60 * 1000,
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 font-mono">
      {/* ── Header ── */}
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-4 mb-6">
          <Link href="/signals" className="text-slate-400 hover:text-white flex items-center gap-1 text-sm">
            <ArrowLeft size={14} /> Signals
          </Link>
          <div className="flex-1">
            <h1 className="text-lg font-bold text-white">
              v2 Score Calibration Review
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Top-15 signals · NEW vs OLD constants · sign off to finalise task #14
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setRefetchKey((k) => k + 1)}
            disabled={isFetching}
            className="border-slate-700 text-slate-300 hover:text-white"
          >
            <RefreshCw size={12} className={isFetching ? 'animate-spin' : ''} />
            <span className="ml-1.5">Refresh</span>
          </Button>
        </div>

        {/* ── Constants banner ── */}
        {data && (
          <div className="grid grid-cols-2 gap-3 mb-5">
            <div className="bg-emerald-950/40 border border-emerald-800/50 rounded-lg p-3">
              <div className="text-xs text-emerald-400 font-semibold mb-1">NEW CONSTANTS (active)</div>
              <div className="text-sm text-white">
                FLOOR = <span className="text-emerald-300">{fmtPct(data.constants.new.floor)}</span>
                &nbsp;&nbsp;CAP = <span className="text-emerald-300">{fmtPct(data.constants.new.cap)}</span>
              </div>
              <div className="text-xs text-slate-400 mt-1">{data.constants.note}</div>
            </div>
            <div className="bg-amber-950/30 border border-amber-800/40 rounded-lg p-3">
              <div className="text-xs text-amber-400 font-semibold mb-1">OLD CONSTANTS (prior provisional)</div>
              <div className="text-sm text-white">
                FLOOR = <span className="text-amber-300">{fmtPct(data.constants.old.floor)}</span>
                &nbsp;&nbsp;CAP = <span className="text-amber-300">{fmtPct(data.constants.old.cap)}</span>
              </div>
              <div className="text-xs text-slate-400 mt-1">Old FLOOR sat at p50 → 94/95 signals scored Low</div>
            </div>
          </div>
        )}

        {/* ── Stats row ── */}
        {data && (
          <div className="flex gap-4 text-xs text-slate-400 mb-5">
            <span>Total signals: <b className="text-white">{data.totalSignals}</b></span>
            <span>FULL basis: <b className="text-emerald-400">{data.fullBasisCount}</b></span>
            <span>PARTIAL basis: <b className="text-amber-400">{data.partialBasisCount}</b></span>
            <span>Scanned: <b className="text-white">{new Date(data.scannedAt).toLocaleTimeString()}</b></span>
          </div>
        )}

        {/* ── Notes ── */}
        <div className="bg-blue-950/30 border border-blue-800/30 rounded-lg p-3 mb-5 text-xs text-blue-200 flex gap-2">
          <Info size={14} className="text-blue-400 mt-0.5 flex-shrink-0" />
          <div>
            <b>PARTIAL basis:</b> chainOpenValue is truncated (scan hit page cap) → r is a modest overestimate.
            Score still uses real truncated chainOpenValue — no constant substitution.
            relSize for PARTIAL signals will trend higher than FULL; this is expected and disclosed.
            <br />
            <b>Rank Δ:</b> positive (▲) = signal moved UP in ranking with new constants vs old.
            The relSize=0.25 substitution is gone — PARTIAL signals now rank on real r.
          </div>
        </div>

        {/* ── Loading / Error ── */}
        {isLoading && (
          <div className="text-center py-16 text-slate-400">
            <RefreshCw size={20} className="animate-spin mx-auto mb-2" />
            <div>Running enrichment pipeline… this takes ~2–3 min cold-start.</div>
          </div>
        )}
        {isError && (
          <div className="text-center py-10 text-red-400 flex flex-col items-center gap-2">
            <AlertCircle size={20} />
            <div>{error?.message ?? 'Unknown error'}</div>
          </div>
        )}

        {/* ── Main table ── */}
        {data && (
          <div className="overflow-x-auto rounded-lg border border-slate-800">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/60 text-slate-400">
                  <th className="text-left px-3 py-2.5">Rank</th>
                  <th className="text-left px-3 py-2.5">Signal</th>
                  <th className="text-left px-3 py-2.5">Basis</th>
                  <th className="text-right px-3 py-2.5">r (instDom/chain)</th>
                  <th className="text-right px-3 py-2.5">skew</th>
                  <th className="text-right px-3 py-2.5">conc</th>
                  <th className="text-right px-3 py-2.5">otmMult</th>
                  <th className="text-right px-3 py-2.5">relSize<br/><span className="text-slate-500">new</span></th>
                  <th className="text-right px-3 py-2.5">relSize<br/><span className="text-slate-500">old</span></th>
                  <th className="text-right px-3 py-2.5 text-emerald-400">Score<br/>NEW</th>
                  <th className="text-right px-3 py-2.5 text-amber-400">Score<br/>OLD</th>
                  <th className="text-right px-3 py-2.5">Rank Δ</th>
                  <th className="text-right px-3 py-2.5">instDom</th>
                  <th className="text-right px-3 py-2.5">chainOV</th>
                </tr>
              </thead>
              <tbody>
                {data.top15.map((row, i) => {
                  const isEven = i % 2 === 0;
                  const basisBadge = row.basis === 'FULL'
                    ? <span className="px-1.5 py-0.5 rounded text-emerald-400 bg-emerald-950/50 border border-emerald-800/40">FULL</span>
                    : <span className="px-1.5 py-0.5 rounded text-amber-400 bg-amber-950/40 border border-amber-800/30">PART</span>;

                  return (
                    <tr
                      key={`${row.symbol}-${row.expiry}-${row.direction}`}
                      className={`border-b border-slate-800/60 hover:bg-slate-800/30 transition-colors ${isEven ? 'bg-slate-900/20' : ''}`}
                    >
                      {/* Rank */}
                      <td className="px-3 py-2.5 text-slate-400">
                        <span className="text-white font-bold">#{row.rankNew}</span>
                        <span className="text-slate-600 ml-1">(was #{row.rankOld ?? '–'})</span>
                      </td>

                      {/* Signal */}
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-white">{row.symbol}</div>
                        <div className="text-slate-400">
                          {row.direction === 'call'
                            ? <span className="text-emerald-400">CALL</span>
                            : <span className="text-red-400">PUT</span>}
                          {' '}{row.expiry} · {row.dte}d
                        </div>
                      </td>

                      {/* Basis */}
                      <td className="px-3 py-2.5">{basisBadge}</td>

                      {/* r */}
                      <td className="px-3 py-2.5 text-right font-mono">
                        <div className={row.basis === 'PARTIAL' ? 'text-amber-300' : 'text-white'}>
                          {fmtPct(row.r)}
                        </div>
                        <div className="text-slate-500">{row.r.toFixed(6)}</div>
                      </td>

                      {/* skew */}
                      <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                        {fmtF(row.skew)}
                      </td>

                      {/* concentration */}
                      <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                        {fmtF(row.concentration)}
                      </td>

                      {/* otmMult */}
                      <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                        {fmtF(row.otmMult)}
                      </td>

                      {/* relSizeNew */}
                      <td className="px-3 py-2.5 text-right font-mono text-emerald-300">
                        {fmtF(row.relSizeNew)}
                      </td>

                      {/* relSizeOld */}
                      <td className="px-3 py-2.5 text-right font-mono text-amber-300">
                        {fmtF(row.relSizeOld)}
                      </td>

                      {/* Score NEW */}
                      <td className="px-3 py-2.5 text-right">
                        <span className={`font-bold text-base ${scoreColor(row.scoreNew)}`}>
                          {row.scoreNew}
                        </span>
                        <div className={`text-xs ${scoreColor(row.scoreNew)}`}>{row.labelNew}</div>
                      </td>

                      {/* Score OLD */}
                      <td className="px-3 py-2.5 text-right">
                        <span className={`font-bold text-base ${scoreColor(row.scoreOld)}`}>
                          {row.scoreOld}
                        </span>
                        <div className={`text-xs ${scoreColor(row.scoreOld)}`}>{row.labelOld}</div>
                      </td>

                      {/* Rank Δ */}
                      <td className="px-3 py-2.5 text-right font-bold">
                        {rankDelta(row.rankNew, row.rankOld)}
                      </td>

                      {/* instDom */}
                      <td className="px-3 py-2.5 text-right text-slate-300">
                        {fmt$(row.instDomPremium)}
                      </td>

                      {/* chainOV */}
                      <td className="px-3 py-2.5 text-right text-slate-300">
                        {fmt$(row.chainOpenValue)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Sign-off footer ── */}
        {data && (
          <div className="mt-6 p-4 border border-slate-700 rounded-lg bg-slate-900/40 text-sm">
            <div className="flex items-start gap-2">
              <CheckCircle size={16} className="text-emerald-400 mt-0.5 flex-shrink-0" />
              <div>
                <div className="font-semibold text-white mb-1">Sign-off checklist (task #14)</div>
                <ul className="text-slate-400 space-y-1 text-xs">
                  <li>□ FULL-basis signals have r values spread meaningfully across [FLOOR, CAP]</li>
                  <li>□ No obvious outliers that suggest a data error (SQ price=0, etc.)</li>
                  <li>□ PARTIAL signals' inflated r is acceptable given the disclosure</li>
                  <li>□ Top-3 signals by NEW score represent real institutional flow (not noise)</li>
                  <li>□ Rank deltas make sense — signals that were "Low" before and are now "Moderate/Strong" should be reviewed</li>
                  <li>□ r distribution log is seeded in <code>flow_r_distribution</code> table for pooled p20/p95 re-derivation after 5 sessions</li>
                </ul>
                <div className="mt-3 text-slate-500 text-xs">
                  After sign-off → proceed to task #15 (top-5 cap). After 5 trading sessions → re-run
                  <code className="mx-1 bg-slate-800 px-1 rounded">SELECT percentile_cont(0.20) WITHIN GROUP (ORDER BY r), percentile_cont(0.95) WITHIN GROUP (ORDER BY r) FROM flow_r_distribution</code>
                  and update PROVISIONAL constants.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
