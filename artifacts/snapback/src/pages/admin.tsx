import { useState } from "react";
import { useAuth } from "@/lib/auth";
import type { UserTier } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Shield, Zap, Check, RotateCcw, RefreshCw, Search,
  ChevronDown, ChevronUp, Phone, Mail, Calendar, Clock,
  Package, AlertTriangle, Ban, UserCheck, Trash2, UserX,
  Star, Copy, ClipboardCheck, TrendingUp,
  CheckCircle2, FlaskConical, XCircle, ThumbsUp,
  ChevronLeft, ChevronRight, BarChart2, Radio, Users, UserPlus,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AreaChart, Area, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";

const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL as string;

// ─── Types ────────────────────────────────────────────────────────────────────

type UserRow = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  tier: string;
  tierExpiresAt: string | null;
  referralSource: string | null;
  lastLoginAt: string | null;
  bannedAt: string | null;
  freeTrialUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type WebhookEventRow = {
  id: string;
  email: string;
  event: string;
  productName: string | null;
  tier: string | null;
  source: string | null;
  createdAt: string;
};

type SimResult = { ok: boolean; email: string; tier: string; expiresAt: string | null; action: string };

type FeedbackRow = {
  id: string;
  email: string;
  firstName: string | null;
  rating: number;
  message: string;
  createdAt: string;
};

type TickerRequestRow = {
  id: string;
  email: string;
  firstName: string | null;
  symbol: string;
  notes: string | null;
  approvedAt: string | null;
  createdAt: string;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtDate(d: string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function fmtDateTime(d: string | null | undefined): string {
  if (!d) return "Never";
  return new Date(d).toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit",
  });
}

function authHeader(): HeadersInit {
  const token = localStorage.getItem("bdt_session_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function tierColor(tier: string) {
  switch (tier) {
    case "lifetime": return "text-amber-400 bg-amber-400/10 border-amber-400/30";
    case "pro":      return "text-purple-400 bg-purple-400/10 border-purple-400/30";
    case "standard": return "text-blue-400 bg-blue-400/10 border-blue-400/30";
    case "free":     return "text-green-400 bg-green-400/10 border-green-400/30";
    default:         return "text-muted-foreground bg-muted/10 border-border";
  }
}

function tierLabel(tier: string) {
  switch (tier) {
    case "lifetime": return "LIFETIME";
    case "pro":      return "VIP";
    case "standard": return "2-YEAR";
    case "free":     return "FREE";
    default:         return tier.toUpperCase();
  }
}

function eventColor(event: string) {
  if (event.includes("refund") || event.includes("ban"))    return "text-destructive";
  if (event.includes("purchase") || event.includes("unban")) return "text-green-400";
  if (event.includes("optin"))                               return "text-blue-400";
  if (event.includes("admin"))                               return "text-amber-400";
  return "text-muted-foreground";
}

const TIERS: { tier: UserTier; label: string; desc: string }[] = [
  { tier: "free",     label: "FREE TRIAL",   desc: "30 days · 10 tickers" },
  { tier: "standard", label: "2-YEAR",       desc: "2 yrs · all tickers" },
  { tier: "pro",      label: "VIP",          desc: "2 yrs · all + AI + Lab" },
  { tier: "lifetime", label: "LIFETIME VIP", desc: "forever · everything" },
];

const TIER_FILTERS = [
  { key: "",         label: "ALL" },
  { key: "free",     label: "FREE" },
  { key: "standard", label: "2-YEAR" },
  { key: "pro",      label: "VIP" },
  { key: "lifetime", label: "LIFETIME" },
  { key: "banned",   label: "BANNED" },
];

// ─── User row card ─────────────────────────────────────────────────────────────

function UserRowCard({ user, qc }: { user: UserRow; qc: ReturnType<typeof useQueryClient> }) {
  const [expanded, setExpanded] = useState(false);
  const [changingTier, setChangingTier] = useState(false);
  const [pendingTier, setPendingTier] = useState<UserTier>(user.tier as UserTier);

  const isBanned = !!user.bannedAt;
  const expired  = user.tierExpiresAt ? new Date(user.tierExpiresAt) < new Date() : false;
  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ") || null;

  const { data: events, isLoading: eventsLoading } = useQuery<WebhookEventRow[]>({
    queryKey: ["admin-events", user.email],
    enabled: expanded,
    queryFn: async () => {
      const r = await fetch(`/api/admin/users/${encodeURIComponent(user.email)}/events`, { headers: authHeader() });
      if (!r.ok) throw new Error("Failed");
      return r.json() as Promise<WebhookEventRow[]>;
    },
  });

  const patchTier = useMutation({
    mutationFn: async (tier: UserTier) => {
      const r = await fetch(`/api/admin/users/${encodeURIComponent(user.email)}/tier`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({ tier }),
      });
      if (!r.ok) throw new Error("Failed");
    },
    onSuccess: () => { setChangingTier(false); qc.invalidateQueries({ queryKey: ["admin-users"] }); qc.invalidateQueries({ queryKey: ["admin-events", user.email] }); },
  });

  const patchBan = useMutation({
    mutationFn: async (banned: boolean) => {
      const r = await fetch(`/api/admin/users/${encodeURIComponent(user.email)}/ban`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({ banned }),
      });
      if (!r.ok) throw new Error("Failed");
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-users"] }); qc.invalidateQueries({ queryKey: ["admin-events", user.email] }); },
  });

  const deleteUser = useMutation({
    mutationFn: async () => {
      const r = await fetch(`/api/admin/users/${encodeURIComponent(user.email)}`, {
        method: "DELETE",
        headers: authHeader(),
      });
      if (!r.ok) throw new Error("Failed");
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-users"] }); },
  });

  const resetTrial = useMutation({
    mutationFn: async () => {
      const r = await fetch(`/api/admin/users/${encodeURIComponent(user.email)}/reset-trial`, {
        method: "PATCH",
        headers: authHeader(),
      });
      if (!r.ok) throw new Error("Failed");
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-users"] }); qc.invalidateQueries({ queryKey: ["admin-events", user.email] }); },
  });

  return (
    <div className={cn("border-b border-border last:border-0", isBanned && "opacity-60")}>

      {/* ── Collapsed row ── */}
      <div
        className="px-4 py-4 flex items-center gap-3 cursor-pointer hover:bg-muted/5 transition-colors"
        onClick={() => setExpanded(v => !v)}
      >
        {/* Avatar */}
        <div className={cn(
          "w-10 h-10 rounded-full flex items-center justify-center shrink-0 border text-sm font-bold font-mono",
          isBanned
            ? "bg-destructive/10 border-destructive/30 text-destructive"
            : "bg-primary/10 border-primary/20 text-primary"
        )}>
          {isBanned ? <Ban className="w-4 h-4" /> : (user.firstName?.[0] ?? user.email[0]!).toUpperCase()}
        </div>

        {/* Name + email + phone */}
        <div className="flex-1 min-w-0">
          {displayName && <div className="font-mono text-base font-semibold truncate">{displayName}</div>}
          <div className={cn("font-mono truncate", displayName ? "text-sm text-muted-foreground" : "text-base")}>
            {user.email}
          </div>
          <div className="flex items-center gap-3 mt-0.5">
            {user.phone && (
              <span className="font-mono text-xs text-muted-foreground/70 flex items-center gap-1">
                <Phone className="w-3 h-3" />{user.phone}
              </span>
            )}
            <span className="font-mono text-xs text-muted-foreground/50 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {user.lastLoginAt ? fmtDate(user.lastLoginAt) : "Never logged in"}
            </span>
          </div>
        </div>

        {/* Tier badge + expiry */}
        <div className="flex flex-col items-end gap-0.5 shrink-0">
          {isBanned ? (
            <span className="px-2.5 py-1 rounded border text-xs font-bold font-mono text-destructive bg-destructive/10 border-destructive/30">
              BANNED
            </span>
          ) : (
            <span className={cn("px-2.5 py-1 rounded border text-xs font-bold font-mono", tierColor(user.tier))}>
              {tierLabel(user.tier)}
            </span>
          )}
          {user.tierExpiresAt && (
            <span className={cn("text-[9px] font-mono", expired ? "text-destructive" : "text-muted-foreground")}>
              {expired ? "EXPIRED" : `exp ${fmtDate(user.tierExpiresAt)}`}
            </span>
          )}
        </div>

        <div className="text-muted-foreground shrink-0">
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </div>
      </div>

      {/* ── Expanded panel ── */}
      {expanded && (
        <div className="px-4 pb-4 space-y-4 bg-muted/5 border-t border-border/40" onClick={e => e.stopPropagation()}>

          {/* Meta */}
          <div className="pt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 font-mono text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><Calendar className="w-3 h-3" />Joined: <span className="text-foreground">{fmtDateTime(user.createdAt)}</span></span>
            <span className="flex items-center gap-1.5"><Clock className="w-3 h-3" />Last login: <span className="text-foreground">{fmtDateTime(user.lastLoginAt)}</span></span>
            {user.phone          && <span className="flex items-center gap-1.5 col-span-2"><Phone className="w-3 h-3" />Phone: <span className="text-foreground">{user.phone}</span></span>}
            {user.referralSource && <span className="flex items-center gap-1.5 col-span-2"><TrendingUp className="w-3 h-3" />Source: <span className="text-foreground">{user.referralSource}</span></span>}
            {user.bannedAt       && <span className="flex items-center gap-1.5 col-span-2 text-destructive"><Ban className="w-3 h-3" />Banned: {fmtDateTime(user.bannedAt)}</span>}
            {user.freeTrialUsedAt && <span className="flex items-center gap-1.5 col-span-2"><Clock className="w-3 h-3" />Free trial used: <span className="text-foreground">{fmtDateTime(user.freeTrialUsedAt)}</span></span>}
          </div>

          {/* Actions row */}
          <div className="flex flex-wrap gap-2">
            {/* Ban / Unban */}
            {isBanned ? (
              <button
                onClick={() => patchBan.mutate(false)}
                disabled={patchBan.isPending}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-green-500/30 bg-green-500/10 text-green-400 font-mono text-xs hover:bg-green-500/20 transition-colors disabled:opacity-50"
              >
                <UserCheck className="w-3 h-3" /> UNBAN
              </button>
            ) : (
              <button
                onClick={() => patchBan.mutate(true)}
                disabled={patchBan.isPending}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-destructive/30 bg-destructive/10 text-destructive font-mono text-xs hover:bg-destructive/20 transition-colors disabled:opacity-50"
              >
                <Ban className="w-3 h-3" /> BAN
              </button>
            )}

            {/* Reset free trial eligibility */}
            {user.freeTrialUsedAt ? (
              <button
                onClick={() => { if (confirm(`Allow ${user.email} to receive one more free trial?`)) resetTrial.mutate(); }}
                disabled={resetTrial.isPending}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 font-mono text-xs hover:bg-cyan-500/20 transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-3 h-3" /> RESET TRIAL
              </button>
            ) : (
              <span className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-border/40 text-muted-foreground/40 font-mono text-xs">
                <RotateCcw className="w-3 h-3" /> TRIAL NOT USED
              </span>
            )}

            {/* Change tier toggle */}
            <button
              onClick={() => setChangingTier(v => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-400 font-mono text-xs hover:bg-amber-500/20 transition-colors"
            >
              <Zap className="w-3 h-3" /> {changingTier ? "CANCEL" : "CHANGE TIER"}
            </button>

            {/* Delete */}
            <button
              onClick={() => { if (confirm(`Delete ${user.email}?`)) deleteUser.mutate(); }}
              disabled={deleteUser.isPending}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-border text-muted-foreground font-mono text-xs hover:border-destructive/40 hover:text-destructive transition-colors disabled:opacity-50 ml-auto"
            >
              <Trash2 className="w-3 h-3" /> DELETE
            </button>
          </div>

          {/* Tier picker (shown when changing) */}
          {changingTier && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {TIERS.map(t => (
                  <button
                    key={t.tier}
                    onClick={() => setPendingTier(t.tier)}
                    className={cn(
                      "text-left px-2.5 py-2 rounded border font-mono transition-all",
                      pendingTier === t.tier
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:border-muted-foreground/40"
                    )}
                  >
                    <div className="font-bold text-[11px]">{t.label}</div>
                    <div className="text-[10px] opacity-60">{t.desc}</div>
                  </button>
                ))}
              </div>
              <Button
                size="sm"
                disabled={patchTier.isPending || pendingTier === user.tier}
                onClick={() => patchTier.mutate(pendingTier)}
                className="w-full font-mono text-xs h-8 bg-primary text-primary-foreground"
              >
                {patchTier.isPending
                  ? <RefreshCw className="w-3 h-3 animate-spin" />
                  : <><Check className="w-3 h-3 mr-1.5" />SET {tierLabel(pendingTier)}</>}
              </Button>
            </div>
          )}

          {/* Webhook history */}
          <div>
            <div className="font-mono text-[10px] text-muted-foreground mb-1.5 flex items-center gap-1">
              <Package className="w-3 h-3" /> WEBHOOK HISTORY
            </div>
            {eventsLoading ? (
              <div className="font-mono text-[10px] text-muted-foreground">Loading…</div>
            ) : !events?.length ? (
              <div className="font-mono text-[10px] text-muted-foreground">No events recorded</div>
            ) : (
              <div className="space-y-1">
                {events.map(ev => (
                  <div key={ev.id} className="font-mono text-[10px] flex items-start gap-2 bg-card/60 rounded px-2.5 py-1.5 border border-border/50">
                    <span className={cn("font-bold uppercase shrink-0 w-28", eventColor(ev.event))}>{ev.event}</span>
                    <div className="flex-1 min-w-0">
                      {ev.productName && <div className="text-foreground truncate">{ev.productName}</div>}
                      {ev.tier && <div className="text-muted-foreground">→ <span className={cn("font-bold uppercase", tierColor(ev.tier))}>{tierLabel(ev.tier)}</span></div>}
                    </div>
                    <div className="text-right text-muted-foreground/60 shrink-0 space-y-0.5">
                      <div>{ev.source ?? "—"}</div>
                      <div>{fmtDate(ev.createdAt)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      )}
    </div>
  );
}

// ─── Feedback Section ─────────────────────────────────────────────────────────

function FeedbackSection() {
  const queryClient = useQueryClient();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data: feedback = [] } = useQuery<FeedbackRow[]>({
    queryKey: ["admin-feedback"],
    queryFn: async () => {
      const res = await fetch("/api/admin/feedback", { headers: authHeader() });
      return res.json();
    },
    refetchInterval: 30_000,
  });

  const deleteFeedback = useMutation({
    mutationFn: async (id: string) => {
      await fetch(`/api/admin/feedback/${id}`, { method: "DELETE", headers: authHeader() });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-feedback"] }),
  });

  function copyHtml(row: FeedbackRow) {
    const stars = "★".repeat(row.rating) + "☆".repeat(5 - row.rating);
    const name  = row.firstName || row.email.split("@")[0];
    const msg   = row.message.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const html = [
      `<div style="font-family:sans-serif;max-width:420px;padding:24px;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb;box-shadow:0 1px 3px rgba(0,0,0,0.1)">`,
      `  <div style="color:#f59e0b;font-size:22px;letter-spacing:2px;margin-bottom:12px">${stars}</div>`,
      `  <p style="color:#111827;font-size:15px;line-height:1.7;margin:0 0 16px;font-style:italic">&ldquo;${msg}&rdquo;</p>`,
      `  <div style="color:#6b7280;font-size:13px">&mdash; ${name}, Big Dipper Trades Member</div>`,
      `</div>`,
    ].join("\n");
    navigator.clipboard.writeText(html);
    setCopiedId(row.id);
    setTimeout(() => setCopiedId(null), 2500);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-mono text-sm flex items-center gap-2">
          <Star className="w-4 h-4 text-amber-400 fill-amber-400/20" />
          FEEDBACK
          <span className="text-muted-foreground font-normal">({feedback.length})</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {feedback.length === 0 && (
          <p className="font-mono text-xs text-muted-foreground text-center py-8">No feedback yet</p>
        )}
        {feedback.map(f => (
          <div key={f.id} className="border border-border/40 rounded-lg p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex">
                  {[1,2,3,4,5].map(s => (
                    <Star key={s} className={cn("w-3.5 h-3.5", s <= f.rating ? "text-amber-400 fill-amber-400" : "text-muted-foreground/15 fill-none")} />
                  ))}
                </div>
                <span className="font-mono text-xs text-muted-foreground">{f.email}</span>
                {f.firstName && <span className="font-mono text-xs text-primary/70">({f.firstName})</span>}
                <span className="font-mono text-[10px] text-muted-foreground/40">{fmtDate(f.createdAt)}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {f.rating >= 4 && (
                  <button
                    onClick={() => copyHtml(f)}
                    className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 transition-colors"
                    title="Copy embeddable testimonial HTML"
                  >
                    {copiedId === f.id ? <ClipboardCheck className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedId === f.id ? "COPIED!" : "COPY HTML"}
                  </button>
                )}
                <button
                  onClick={() => deleteFeedback.mutate(f.id)}
                  className="p-1 text-muted-foreground/30 hover:text-destructive transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
            <p className="font-mono text-xs text-muted-foreground/70 leading-relaxed italic">"{f.message}"</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// ─── Ticker Request Section ───────────────────────────────────────────────────

type CheckResult = { winRate: number; totalTrades: number } | "loading" | "error";

type DynTicker = { id: string; symbol: string; name: string; rsiPeriod: number; oversoldLevel: number; bigDipperLevel: number; takeProfitPct: number; stopLossPct: number };

type AddForm = { symbol: string; name: string; rsiPeriod: string; oversoldLevel: string; bigDipperLevel: string; takeProfitPct: string; stopLossPct: string };

function TickerRequestSection() {
  const queryClient = useQueryClient();
  const [checks, setChecks] = useState<Record<string, CheckResult>>({});
  const [addForms, setAddForms] = useState<Record<string, AddForm | null>>({});
  const [adding, setAdding] = useState<Record<string, boolean>>({});

  const { data: dynTickers = [] } = useQuery<DynTicker[]>({
    queryKey: ["admin-dyn-tickers"],
    queryFn: async () => {
      const res = await fetch("/api/admin/tickers", { headers: authHeader() });
      return res.json();
    },
  });
  const dynSet = new Set(dynTickers.map(t => t.symbol));

  const { data: requests = [] } = useQuery<TickerRequestRow[]>({
    queryKey: ["admin-ticker-requests"],
    queryFn: async () => {
      const res = await fetch("/api/admin/ticker-requests", { headers: authHeader() });
      return res.json();
    },
    refetchInterval: 30_000,
  });

  const deleteRequest = useMutation({
    mutationFn: async (id: string) => {
      await fetch(`/api/admin/ticker-requests/${id}`, { method: "DELETE", headers: authHeader() });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-ticker-requests"] }),
  });

  const approveRequest = useMutation({
    mutationFn: async (id: string) => {
      await fetch(`/api/admin/ticker-requests/${id}/approve`, { method: "PATCH", headers: authHeader() });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-ticker-requests"] }),
  });

  async function addTicker(symbol: string, form: AddForm) {
    setAdding(a => ({ ...a, [symbol]: true }));
    try {
      const res = await fetch("/api/admin/tickers", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({
          symbol: form.symbol,
          name: form.name,
          rsiPeriod: Number(form.rsiPeriod),
          oversoldLevel: Number(form.oversoldLevel),
          bigDipperLevel: Number(form.bigDipperLevel),
          takeProfitPct: Number(form.takeProfitPct),
          stopLossPct: Number(form.stopLossPct),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error ?? "Failed to add ticker");
      } else {
        queryClient.invalidateQueries({ queryKey: ["admin-dyn-tickers"] });
        setAddForms(f => ({ ...f, [symbol]: null }));
      }
    } finally {
      setAdding(a => ({ ...a, [symbol]: false }));
    }
  }

  function openAddForm(r: TickerRequestRow, check: CheckResult) {
    const hasResult = check && check !== "loading" && check !== "error";
    const cr = hasResult ? (check as { winRate: number; totalTrades: number }) : null;
    setAddForms(f => ({
      ...f,
      [r.symbol]: {
        symbol: r.symbol,
        name: r.notes?.slice(0, 60) || r.symbol,
        rsiPeriod: "14",
        oversoldLevel: cr ? (cr.winRate >= 70 ? "40" : "45") : "40",
        bigDipperLevel: "36",
        takeProfitPct: "3.0",
        stopLossPct: "8.0",
      },
    }));
  }

  async function runCheck(symbol: string) {
    setChecks(c => ({ ...c, [symbol]: "loading" }));
    try {
      const res = await fetch("/api/snapback/backtest/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({
          symbol,
          months: 24,
          rsiPeriod: 14,
          oversoldLevel: 45,
          takeProfitPct: 3.0,
          stopLossPct: 12.0,
        }),
      });
      if (!res.ok) throw new Error("failed");
      const data = await res.json();
      setChecks(c => ({
        ...c,
        [symbol]: {
          winRate: data.stats?.winRate ?? 0,
          totalTrades: data.stats?.totalTrades ?? 0,
        },
      }));
    } catch {
      setChecks(c => ({ ...c, [symbol]: "error" }));
    }
  }

  const pending   = requests.filter(r => !r.approvedAt);
  const approved  = requests.filter(r => r.approvedAt);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-mono text-sm flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-primary" />
          VIP TICKER REQUESTS
          <span className="text-muted-foreground font-normal">
            ({pending.length} pending{approved.length > 0 ? ` · ${approved.length} approved` : ""})
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {requests.length === 0 && (
          <p className="font-mono text-xs text-muted-foreground text-center py-8">No ticker requests yet</p>
        )}

        {/* Pending */}
        {pending.map(r => {
          const check = checks[r.symbol];
          const hasResult = check && check !== "loading" && check !== "error";
          const wrNum = hasResult ? (check as { winRate: number; totalTrades: number }).winRate : 0;
          const wrColor = wrNum >= 80 ? "text-green-400" : wrNum >= 70 ? "text-yellow-400" : "text-red-400";
          const wrBg    = wrNum >= 80 ? "bg-green-500/10 border-green-500/30" : wrNum >= 70 ? "bg-yellow-500/10 border-yellow-500/30" : "bg-red-500/10 border-red-500/30";
          return (
            <div key={r.id} className="border border-border/40 rounded-lg p-3 space-y-2">
              <div className="flex items-center gap-3">
                <div className="font-mono font-black text-xl text-primary w-20 shrink-0 tracking-tight">{r.symbol}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-mono text-xs text-muted-foreground truncate">
                    {r.email}{r.firstName ? ` (${r.firstName})` : ""}
                  </div>
                  {r.notes && (
                    <div className="font-mono text-[10px] text-muted-foreground/50 italic">"{r.notes}"</div>
                  )}
                </div>
                <div className="font-mono text-[10px] text-muted-foreground/40 shrink-0">{fmtDate(r.createdAt)}</div>
                <button
                  onClick={() => deleteRequest.mutate(r.id)}
                  className="p-1 text-muted-foreground/30 hover:text-destructive transition-colors shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>

              {/* BDT Check row */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => runCheck(r.symbol)}
                  disabled={check === "loading"}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded font-mono text-[10px] font-bold border border-border/40 text-muted-foreground hover:border-primary/40 hover:text-primary disabled:opacity-50 transition-colors"
                >
                  <FlaskConical className="w-3 h-3" />
                  {check === "loading" ? "CHECKING..." : "BDT CHECK"}
                </button>

                {hasResult && (
                  <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded border font-mono text-[10px] font-bold", wrBg, wrColor)}>
                    <span className="font-black text-sm">{wrNum.toFixed(1)}% WR</span>
                    <span className="opacity-60">·</span>
                    <span>{(check as { winRate: number; totalTrades: number }).totalTrades} trades</span>
                    {wrNum >= 70
                      ? <CheckCircle2 className="w-3 h-3 ml-0.5" />
                      : <XCircle className="w-3 h-3 ml-0.5" />}
                  </div>
                )}

                {check === "error" && (
                  <span className="font-mono text-[10px] text-destructive flex items-center gap-1">
                    <XCircle className="w-3 h-3" /> No data available
                  </span>
                )}

                {hasResult && wrNum >= 70 && (
                  <button
                    onClick={() => approveRequest.mutate(r.id)}
                    disabled={approveRequest.isPending}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded font-mono text-[10px] font-bold border border-green-500/40 bg-green-500/10 text-green-400 hover:bg-green-500/20 disabled:opacity-50 transition-colors ml-auto"
                  >
                    <ThumbsUp className="w-3 h-3" />
                    APPROVE
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {/* Approved */}
        {approved.length > 0 && (
          <>
            <div className="pt-2 pb-1 font-mono text-[10px] text-muted-foreground/50 tracking-widest border-t border-border/20">
              APPROVED
            </div>
            {approved.map(r => {
              const inWatchlist = dynSet.has(r.symbol);
              const form = addForms[r.symbol];
              return (
                <div key={r.id} className="border border-green-500/20 bg-green-950/10 rounded-lg p-3 space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="font-mono font-black text-xl text-green-400 w-20 shrink-0 tracking-tight">{r.symbol}</div>
                    <div className="flex-1 min-w-0">
                      <div className="font-mono text-xs text-muted-foreground truncate">
                        {r.email}{r.firstName ? ` (${r.firstName})` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 font-mono text-[10px] text-green-400 shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      {fmtDate(r.approvedAt ?? "")}
                    </div>
                    {inWatchlist ? (
                      <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-primary/10 text-primary border border-primary/20 shrink-0">
                        IN WATCHLIST
                      </span>
                    ) : (
                      <button
                        onClick={() => openAddForm(r, checks[r.symbol])}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded font-mono text-[10px] font-bold border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 transition-colors shrink-0"
                      >
                        <TrendingUp className="w-3 h-3" />
                        ADD TO WATCHLIST
                      </button>
                    )}
                    <button
                      onClick={() => deleteRequest.mutate(r.id)}
                      className="p-1 text-muted-foreground/30 hover:text-destructive transition-colors shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Inline add form */}
                  {form && !inWatchlist && (
                    <div className="mt-1 p-3 bg-background/60 rounded-lg border border-border/40 space-y-2">
                      <div className="font-mono text-[10px] text-primary/60 tracking-widest mb-2">CONFIGURE TICKER</div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="font-mono text-[9px] text-muted-foreground/50 tracking-widest">NAME</label>
                          <input value={form.name} onChange={e => setAddForms(f => ({ ...f, [r.symbol]: { ...form, name: e.target.value } }))}
                            className="w-full bg-background border border-border/40 rounded px-2 py-1 font-mono text-xs focus:outline-none focus:border-primary/50 mt-0.5" />
                        </div>
                        <div>
                          <label className="font-mono text-[9px] text-muted-foreground/50 tracking-widest">RSI PERIOD</label>
                          <input type="number" value={form.rsiPeriod} onChange={e => setAddForms(f => ({ ...f, [r.symbol]: { ...form, rsiPeriod: e.target.value } }))}
                            className="w-full bg-background border border-border/40 rounded px-2 py-1 font-mono text-xs focus:outline-none focus:border-primary/50 mt-0.5" />
                        </div>
                        <div>
                          <label className="font-mono text-[9px] text-muted-foreground/50 tracking-widest">OVERSOLD (LITTLE DIPPER)</label>
                          <input type="number" value={form.oversoldLevel} onChange={e => setAddForms(f => ({ ...f, [r.symbol]: { ...form, oversoldLevel: e.target.value } }))}
                            className="w-full bg-background border border-border/40 rounded px-2 py-1 font-mono text-xs focus:outline-none focus:border-primary/50 mt-0.5" />
                        </div>
                        <div>
                          <label className="font-mono text-[9px] text-muted-foreground/50 tracking-widest">DEEP DIP (BIG DIPPER)</label>
                          <input type="number" value={form.bigDipperLevel} onChange={e => setAddForms(f => ({ ...f, [r.symbol]: { ...form, bigDipperLevel: e.target.value } }))}
                            className="w-full bg-background border border-border/40 rounded px-2 py-1 font-mono text-xs focus:outline-none focus:border-primary/50 mt-0.5" />
                        </div>
                        <div>
                          <label className="font-mono text-[9px] text-muted-foreground/50 tracking-widest">TAKE PROFIT %</label>
                          <input type="number" step="0.1" value={form.takeProfitPct} onChange={e => setAddForms(f => ({ ...f, [r.symbol]: { ...form, takeProfitPct: e.target.value } }))}
                            className="w-full bg-background border border-border/40 rounded px-2 py-1 font-mono text-xs focus:outline-none focus:border-primary/50 mt-0.5" />
                        </div>
                        <div>
                          <label className="font-mono text-[9px] text-muted-foreground/50 tracking-widest">STOP LOSS %</label>
                          <input type="number" step="0.1" value={form.stopLossPct} onChange={e => setAddForms(f => ({ ...f, [r.symbol]: { ...form, stopLossPct: e.target.value } }))}
                            className="w-full bg-background border border-border/40 rounded px-2 py-1 font-mono text-xs focus:outline-none focus:border-primary/50 mt-0.5" />
                        </div>
                      </div>
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => addTicker(r.symbol, form)}
                          disabled={adding[r.symbol] || !form.name}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded font-mono text-[10px] font-bold bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {adding[r.symbol] ? "ADDING..." : "CONFIRM ADD"}
                        </button>
                        <button
                          onClick={() => setAddForms(f => ({ ...f, [r.symbol]: null }))}
                          className="px-3 py-1.5 rounded font-mono text-[10px] text-muted-foreground hover:text-foreground border border-border/40 transition-colors"
                        >
                          CANCEL
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Webinar Funnel Analytics ─────────────────────────────────────────────────

type WebinarStats = {
  series: { date: string; visitors: number; free: number; standard: number; pro: number; lifetime: number; paid: number }[];
  summary: {
    visitors:        number;
    freeSignups:     number;
    standardSignups: number;
    proSignups:      number;
    lifetimeSignups: number;
    paidSignups:     number;
    freeConvPct:     number;
    standardConvPct: number;
    proConvPct:      number;
    lifetimeConvPct: number;
    paidConvPct:     number;
  };
  attribution: { source: string; sessions: number; free: number; standard: number; pro: number; lifetime: number; paid: number }[];
};

// utm_source → friendly display name
const SOURCE_LABELS: Record<string, string> = {
  "fbt-tg":                  "Telegram",
  "sms":                     "SMS List",
  "fbt-de":                  "FBT Email",
  "fbt-dedicated-email":     "FBT Email",
  "ryan-dedicated-email":    "Ryan Brooks",
  "ben-dedicated-email":     "Ben (Dedicated Email)",
  "automated-email-tool-tsg":"TSG Automated",
  "google":                  "Google / YouTube Ads",
  "newsletter":              "Newsletter",
  "fbt-funnel":              "FBT Funnel",
  "tsg-dedicated-email":     "Trading Strategy Guides",
  "tsg-blgad":               "TradingStrategyGuides Blog Ad",
  "fbt-blg":                 "FBT Blog",
  "(direct)":                "Direct",

  // In-app "upgrade" CTAs — these are internal links, grouped by exactly which
  // screen/prompt inside the app the user clicked to start checkout.
  "big-dipper-upgrade-page-sidebar":              "In-App: Sidebar Upgrade Link",
  "big-dipper-upgrade-page-current-in-30-day-trial": "In-App: Dashboard Banner (Active Trial)",
  "big-dipper-upgrade-page-trial-expired":        "In-App: Trial Expired Gate",
  "big-dipper-upgrade-page-login-signup":         "In-App: Login Page \"Sign Up\"",
  "big-dipper-upgrade-page-pro-gate-free":        "In-App: Pro Feature Gate (Free User)",
  "big-dipper-upgrade-page-pro-gate-vip":         "In-App: Pro Feature Gate (Standard→VIP)",
  "big-dipper-options-lock":                      "In-App: Option Lock Teaser",
  "big-dipper-options-lock-used-free":            "In-App: Option Lock Used Up (Free)",
  "big-dipper-options-lock-used-standard":        "In-App: Option Lock Used Up (Standard→VIP)",
  "big-dipper-vip-features-page":                 "In-App: VIP Features Page",
  "help-page":                                    "In-App: Help Page",
  "help-page-vip":                                "In-App: Help Page (VIP Upsell)",
};

function sourceLabel(src: string): string {
  return SOURCE_LABELS[src] ?? src;
}

const WEBINAR_RANGE_OPTIONS = [
  { key: "7d",     label: "7D"     },
  { key: "14d",    label: "14D"    },
  { key: "30d",    label: "30D"    },
  { key: "90d",    label: "90D"    },
  { key: "custom", label: "CUSTOM" },
] as const;

type WebinarRange = typeof WEBINAR_RANGE_OPTIONS[number]["key"];

const WEBINAR_LINES = [
  { key: "visitors", label: "Attendees",    color: "#22d3ee" },
  { key: "free",     label: "Free Access",  color: "#4ade80" },
  { key: "paid",     label: "Paid",         color: "#fbbf24" },
] as const;

function WebinarFunnelSection() {
  const [range, setRange]   = useState<WebinarRange>("30d");
  const [fromDate, setFrom] = useState("");
  const [toDate,   setTo]   = useState("");

  const params = new URLSearchParams();
  if (range === "custom" && fromDate && toDate) {
    params.set("from", fromDate);
    params.set("to",   toDate);
  } else if (range !== "custom") {
    params.set("range", range);
  }

  const enabled = range !== "custom" || (!!fromDate && !!toDate);

  const { data, isLoading } = useQuery<WebinarStats>({
    queryKey: ["admin-webinar-stats", range, fromDate, toDate],
    enabled,
    queryFn: async () => {
      const r = await fetch(`/api/admin/stats/webinar?${params}`, { headers: authHeader() });
      if (!r.ok) throw new Error("Failed");
      return r.json() as Promise<WebinarStats>;
    },
    staleTime: 60_000,
  });

  const s = data?.summary;

  function fmtTick(dateStr: string) {
    const d = new Date(dateStr + "T12:00:00");
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  const days = range === "7d" ? 7 : range === "14d" ? 14 : range === "90d" ? 90 : 30;
  const tickInterval = days >= 90 ? 14 : days >= 30 ? 4 : days >= 14 ? 2 : 1;

  return (
    <Card>
      <CardHeader className="py-3 px-4 border-b border-border">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-sm font-mono text-muted-foreground flex items-center gap-2">
            <Radio className="w-4 h-4 text-cyan-400" /> WEBINAR FUNNEL
          </CardTitle>
          <div className="flex gap-1 flex-wrap">
            {WEBINAR_RANGE_OPTIONS.map(opt => (
              <button
                key={opt.key}
                onClick={() => setRange(opt.key)}
                className={cn(
                  "font-mono text-[10px] px-2.5 py-1 rounded border transition-all",
                  range === opt.key
                    ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-400"
                    : "border-border text-muted-foreground hover:border-muted-foreground/40"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom date pickers */}
        {range === "custom" && (
          <div className="flex items-center gap-2 pt-2 flex-wrap">
            <input
              type="date"
              value={fromDate}
              onChange={e => setFrom(e.target.value)}
              className="bg-card border border-border rounded px-2 py-1 font-mono text-xs text-foreground focus:outline-none focus:border-primary/50"
            />
            <span className="font-mono text-[10px] text-muted-foreground">to</span>
            <input
              type="date"
              value={toDate}
              onChange={e => setTo(e.target.value)}
              className="bg-card border border-border rounded px-2 py-1 font-mono text-xs text-foreground focus:outline-none focus:border-primary/50"
            />
          </div>
        )}
      </CardHeader>

      <CardContent className="pt-4 pb-3 px-3 space-y-4">

        {/* Summary stat cards — row 1 */}
        {(() => {
          const freeToPaid = s && s.freeSignups > 0
            ? +((s.paidSignups / s.freeSignups) * 100).toFixed(1) : null;
          const paidSources = data?.attribution?.filter(r => r.paid > 0).length ?? 0;
          const topSource = data?.attribution
            ?.filter(r => r.sessions > 0 && r.paid > 0)
            .map(r => ({ label: sourceLabel(r.source), pct: +((r.paid / r.sessions) * 100).toFixed(1) }))
            .sort((a, b) => b.pct - a.pct)[0] ?? null;

          const row1 = [
            { icon: <Users className="w-3 h-3" />,      label: "ATTENDEES",   value: s?.visitors ?? "—",           sub: "unique sessions",              color: "text-cyan-400"   },
            { icon: <UserPlus className="w-3 h-3" />,   label: "FREE ACCESS", value: s ? `${s.freeSignups}` : "—", sub: s ? `${s.freeConvPct}% of attendees` : "", color: "text-green-400"  },
            { icon: <TrendingUp className="w-3 h-3" />, label: "TOTAL PAID",  value: s ? `${s.paidSignups}` : "—", sub: s ? `${s.paidConvPct}% of attendees` : "", color: "text-amber-400"  },
          ];
          const row2 = [
            { icon: <TrendingUp className="w-3 h-3" />, label: "FREE → PAID",    value: freeToPaid != null ? `${freeToPaid}%` : "—", sub: "of free users upgraded",      color: freeToPaid && freeToPaid >= 10 ? "text-amber-400" : "text-amber-400/70" },
            { icon: <Users className="w-3 h-3" />,      label: "PAID SOURCES",   value: paidSources || "—",                          sub: "channels driving sales",      color: "text-violet-400" },
            { icon: <TrendingUp className="w-3 h-3" />, label: "TOP SOURCE",     value: topSource ? `${topSource.pct}%` : "—",        sub: topSource ? `${topSource.label} conv` : "not enough data", color: "text-cyan-400" },
          ];
          return (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                {row1.map(card => (
                  <div key={card.label} className="bg-card border border-border rounded-lg px-3 py-3">
                    <div className={cn("flex items-center gap-1 font-mono text-[9px] mb-1", card.color)}>
                      {card.icon}{card.label}
                    </div>
                    <div className={cn("font-mono text-xl font-bold", card.color)}>{card.value}</div>
                    {card.sub && <div className="font-mono text-[9px] text-muted-foreground mt-0.5">{card.sub}</div>}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {row2.map(card => (
                  <div key={card.label} className="bg-card border border-border rounded-lg px-3 py-3">
                    <div className={cn("flex items-center gap-1 font-mono text-[9px] mb-1", card.color)}>
                      {card.icon}{card.label}
                    </div>
                    <div className={cn("font-mono text-xl font-bold", card.color)}>{card.value}</div>
                    {card.sub && <div className="font-mono text-[9px] text-muted-foreground mt-0.5">{card.sub}</div>}
                  </div>
                ))}
              </div>

              {/* Mini funnel strip */}
              {s && s.visitors > 0 && (
                <div className="flex items-center gap-0 border border-border/30 rounded-lg overflow-hidden">
                  {[
                    { label: "ATTENDED",    n: s.visitors,    pct: "100%",                                               color: "#22d3ee", bg: "rgba(34,211,238,0.06)"  },
                    { label: "FREE",        n: s.freeSignups, pct: `${s.freeConvPct}%`,                                  color: "#4ade80", bg: "rgba(74,222,128,0.06)"  },
                    { label: "PAID",        n: s.paidSignups, pct: `${s.paidConvPct}% attended · ${freeToPaid ?? "—"}% of free`, color: "#fbbf24", bg: "rgba(251,191,36,0.06)"  },
                  ].map((step, i) => (
                    <div key={step.label} className="flex-1 flex items-center min-w-0">
                      {i > 0 && <div className="font-mono text-muted-foreground/30 text-sm shrink-0 px-1">›</div>}
                      <div className="flex-1 px-3 py-2.5" style={{ background: step.bg }}>
                        <div className="font-mono text-[9px] tracking-widest mb-1" style={{ color: step.color }}>{step.label}</div>
                        <div className="font-mono text-base font-bold" style={{ color: step.color }}>{step.n.toLocaleString()}</div>
                        <div className="font-mono text-[9px] text-muted-foreground/60 mt-0.5">{step.pct}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* Line chart */}
        {isLoading ? (
          <div className="h-44 flex items-center justify-center font-mono text-xs text-muted-foreground">
            LOADING…
          </div>
        ) : !enabled ? (
          <div className="h-44 flex items-center justify-center font-mono text-xs text-muted-foreground">
            SELECT A DATE RANGE
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={data?.series} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis
                dataKey="date"
                tickFormatter={fmtTick}
                interval={tickInterval}
                tick={{ fontSize: 9, fontFamily: "monospace", fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
              />
              {/* Attendees dwarf free/paid signups — split onto its own axis so
                  the smaller-but-more-important conversion lines stay readable. */}
              <YAxis
                yAxisId="left"
                allowDecimals={false}
                tick={{ fontSize: 9, fontFamily: "monospace", fill: "#22d3ee" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                allowDecimals={false}
                tick={{ fontSize: 9, fontFamily: "monospace", fill: "#fbbf24" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 6,
                  fontFamily: "monospace",
                  fontSize: 11,
                }}
                labelFormatter={fmtTick}
              />
              {WEBINAR_LINES.map(l => (
                <Line
                  key={l.key}
                  yAxisId={l.key === "visitors" ? "left" : "right"}
                  type="monotone"
                  dataKey={l.key}
                  name={l.label}
                  stroke={l.color}
                  strokeWidth={1.5}
                  dot={false}
                  activeDot={{ r: 3, strokeWidth: 0 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}

        {/* Legend */}
        <div className="flex items-center gap-4 px-1">
          {WEBINAR_LINES.map(l => (
            <div key={l.key} className="flex items-center gap-1.5 font-mono text-[10px]">
              <div className="w-2 h-2 rounded-full shrink-0" style={{ background: l.color }} />
              <span className="text-muted-foreground">{l.label}</span>
            </div>
          ))}
        </div>

        {/* Attribution — split into real webinar traffic vs in-app upgrade clicks.
            These are fundamentally different kinds of "source": one is where a new
            visitor came from, the other is which button an existing user clicked.
            Mixing them in one table made every in-app row show "—" for webinar
            sessions, which looked broken. */}
        {data?.attribution && data.attribution.length > 0 && (() => {
          const trafficRows = data.attribution.filter(r => r.sessions > 0);
          const inAppRows   = data.attribution.filter(r => r.sessions === 0);

          const totalSessions = trafficRows.reduce((s, r) => s + r.sessions, 0);
          const totalPaid     = trafficRows.reduce((s, r) => s + r.paid, 0);
          const maxSessions   = Math.max(...trafficRows.map(r => r.sessions), 1);

          const inAppTotalPaid = inAppRows.reduce((s, r) => s + r.paid, 0);

          return (
          <div className="space-y-3">
            {/* ── Webinar traffic sources ── */}
            {trafficRows.length > 0 && (
              <div className="border border-border/40 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-muted/10 border-b border-border/40 font-mono text-[10px] text-muted-foreground tracking-widest">
                  WEBINAR TRAFFIC SOURCES — where new visitors came from
                </div>
                {/* Column headers */}
                <div className="grid font-mono text-[9px] text-muted-foreground/50 px-3 py-1.5 border-b border-border/20"
                     style={{ gridTemplateColumns: "1fr 64px 44px 44px 44px 44px 64px 52px" }}>
                  <span>SOURCE</span>
                  <span className="text-right text-cyan-400/60">WEBINAR</span>
                  <span className="text-right text-green-400/60">FREE</span>
                  <span className="text-right text-amber-400/60">2-YR</span>
                  <span className="text-right text-violet-400/60">VIP</span>
                  <span className="text-right text-rose-400/60">LIFE</span>
                  <span className="text-right text-amber-400/80">PAID</span>
                  <span className="text-right text-orange-400/70">CONV%</span>
                </div>
                <div className="divide-y divide-border/20">
                  {trafficRows.map((row, i) => {
                    const convPct      = row.sessions > 0 ? +((row.paid / row.sessions) * 100).toFixed(1) : null;
                    const trafficPct   = totalSessions > 0 ? +((row.sessions / totalSessions) * 100).toFixed(1) : null;
                    const paidSharePct = totalPaid > 0 && row.paid > 0 ? +((row.paid / totalPaid) * 100).toFixed(1) : null;
                    const barWidth     = totalSessions > 0 ? (row.sessions / maxSessions) * 100 : 0;
                    const isTopConv    = convPct != null && convPct >= 10;
                    const isTopVol     = row.sessions === maxSessions && row.sessions > 0;
                    return (
                    <div key={i} className="relative">
                      {/* Traffic volume bar — behind the row */}
                      {barWidth > 0 && (
                        <div
                          className="absolute inset-y-0 left-0 bg-cyan-400/5 pointer-events-none"
                          style={{ width: `${barWidth}%` }}
                        />
                      )}
                      <div className="relative grid items-center px-3 py-2.5 hover:bg-muted/5 transition-colors"
                           style={{ gridTemplateColumns: "1fr 64px 44px 44px 44px 44px 64px 52px" }}>
                        <div className="min-w-0 pr-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-foreground truncate">
                              {sourceLabel(row.source)}
                            </span>
                            {isTopVol  && <span className="font-mono text-[8px] px-1 py-0.5 rounded bg-cyan-400/15 text-cyan-400 shrink-0">TOP VOL</span>}
                            {isTopConv && <span className="font-mono text-[8px] px-1 py-0.5 rounded bg-orange-400/15 text-orange-400 shrink-0">HOT</span>}
                          </div>
                          {sourceLabel(row.source) !== row.source && (
                            <div className="font-mono text-[9px] text-muted-foreground/40 truncate">{row.source}</div>
                          )}
                        </div>
                        {/* WEBINAR + % of traffic */}
                        <div className="text-right">
                          <div className="font-mono text-xs text-cyan-400">{row.sessions || "—"}</div>
                          {trafficPct != null && row.sessions > 0 && (
                            <div className="font-mono text-[9px] text-cyan-400/50">{trafficPct}% of all</div>
                          )}
                        </div>
                        <span className="font-mono text-xs text-right text-green-400">{row.free || "—"}</span>
                        <span className={cn("font-mono text-xs text-right", row.standard > 0 ? "text-amber-400 font-bold" : "text-muted-foreground/30")}>{row.standard || "—"}</span>
                        <span className={cn("font-mono text-xs text-right", row.pro > 0      ? "text-violet-400 font-bold" : "text-muted-foreground/30")}>{row.pro      || "—"}</span>
                        <span className={cn("font-mono text-xs text-right", row.lifetime > 0 ? "text-rose-400 font-bold"   : "text-muted-foreground/30")}>{row.lifetime || "—"}</span>
                        {/* PAID + % of total paid */}
                        <div className="text-right">
                          <div className={cn("font-mono text-xs font-bold", row.paid > 0 ? "text-amber-400" : "text-muted-foreground/30")}>{row.paid || "—"}</div>
                          {paidSharePct != null && (
                            <div className="font-mono text-[9px] text-amber-400/50">{paidSharePct}% of paid</div>
                          )}
                        </div>
                        <span className={cn("font-mono text-xs text-right font-bold",
                          convPct == null ? "text-muted-foreground/30" :
                          convPct >= 10   ? "text-orange-300 font-black" :
                          convPct >= 3    ? "text-orange-400" :
                          convPct >= 1    ? "text-orange-400/70" : "text-muted-foreground/50"
                        )}>
                          {convPct != null ? `${convPct}%` : "—"}
                        </span>
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── In-app upgrade clicks ── */}
            {inAppRows.length > 0 && (
              <div className="border border-border/40 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-muted/10 border-b border-border/40 font-mono text-[10px] text-muted-foreground tracking-widest">
                  IN-APP UPGRADE CLICKS — existing users, not new webinar traffic
                </div>
                <div className="grid font-mono text-[9px] text-muted-foreground/50 px-3 py-1.5 border-b border-border/20"
                     style={{ gridTemplateColumns: "1fr 44px 44px 44px 44px 64px" }}>
                  <span>SOURCE</span>
                  <span className="text-right text-green-400/60">FREE</span>
                  <span className="text-right text-amber-400/60">2-YR</span>
                  <span className="text-right text-violet-400/60">VIP</span>
                  <span className="text-right text-rose-400/60">LIFE</span>
                  <span className="text-right text-amber-400/80">PAID</span>
                </div>
                <div className="divide-y divide-border/20">
                  {inAppRows.map((row, i) => {
                    const paidSharePct = inAppTotalPaid > 0 && row.paid > 0 ? +((row.paid / inAppTotalPaid) * 100).toFixed(1) : null;
                    return (
                      <div key={i} className="grid items-center px-3 py-2.5 hover:bg-muted/5 transition-colors"
                           style={{ gridTemplateColumns: "1fr 44px 44px 44px 44px 64px" }}>
                        <div className="min-w-0 pr-2">
                          <span className="font-mono text-xs font-semibold text-foreground truncate block">
                            {sourceLabel(row.source)}
                          </span>
                          {sourceLabel(row.source) !== row.source && (
                            <div className="font-mono text-[9px] text-muted-foreground/40 truncate">{row.source}</div>
                          )}
                        </div>
                        <span className="font-mono text-xs text-right text-green-400">{row.free || "—"}</span>
                        <span className={cn("font-mono text-xs text-right", row.standard > 0 ? "text-amber-400 font-bold" : "text-muted-foreground/30")}>{row.standard || "—"}</span>
                        <span className={cn("font-mono text-xs text-right", row.pro > 0      ? "text-violet-400 font-bold" : "text-muted-foreground/30")}>{row.pro      || "—"}</span>
                        <span className={cn("font-mono text-xs text-right", row.lifetime > 0 ? "text-rose-400 font-bold"   : "text-muted-foreground/30")}>{row.lifetime || "—"}</span>
                        <div className="text-right">
                          <div className={cn("font-mono text-xs font-bold", row.paid > 0 ? "text-amber-400" : "text-muted-foreground/30")}>{row.paid || "—"}</div>
                          {paidSharePct != null && (
                            <div className="font-mono text-[9px] text-amber-400/50">{paidSharePct}% of paid</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          );
        })()}

        {data?.attribution && data.attribution.length === 0 && enabled && !isLoading && (
          <div className="font-mono text-[10px] text-muted-foreground/50 text-center py-2">
            No data yet — sessions will appear here once visitors hit the webinar page
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Marketing Insights ───────────────────────────────────────────────────────

type MarketingStats = {
  refunds: {
    totalPurchases: number;
    totalRefunds: number;
    refundRatePct: number;
    bySource: { source: string; purchases: number; refunds: number; refundRatePct: number }[];
  };
  trialPipeline: {
    expiringSoon: { email: string; tier: string; tierExpiresAt: string | null }[];
    expiredUnconverted: { email: string; tierExpiresAt: string | null }[];
  };
  activeUsers: { dau: number; wau: number; mau: number };
  feedback: {
    count: number;
    avgRating: number;
    distribution: Record<"5" | "4" | "3" | "2" | "1", number>;
  };
  topRequestedTickers: { symbol: string; count: number; approved: number }[];
  signalPerformance: {
    completed30d: number;
    wins30d: number;
    winRatePct30d: number | null;
    bestTicker: { symbol: string; completed: number; wins: number; winRatePct: number } | null;
  };
};

function MarketingInsightsSection() {
  const { data, isLoading } = useQuery<MarketingStats>({
    queryKey: ["admin-marketing-stats"],
    queryFn: async () => {
      const r = await fetch(`/api/admin/stats/marketing`, { headers: authHeader() });
      if (!r.ok) throw new Error("Failed");
      return r.json() as Promise<MarketingStats>;
    },
    staleTime: 60_000,
  });

  return (
    <Card>
      <CardHeader className="py-3 px-4 border-b border-border">
        <CardTitle className="text-sm font-mono text-muted-foreground flex items-center gap-2">
          <BarChart2 className="w-4 h-4 text-emerald-400" /> MARKETING INSIGHTS
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-4 pb-3 px-3 space-y-4">
        {isLoading || !data ? (
          <div className="h-24 flex items-center justify-center font-mono text-xs text-muted-foreground">
            LOADING…
          </div>
        ) : (
          <>
            {/* Top stat cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {[
                {
                  icon: <TrendingUp className="w-3 h-3" />, label: "30D WIN RATE",
                  value: data.signalPerformance.winRatePct30d != null ? `${data.signalPerformance.winRatePct30d}%` : "—",
                  sub: `${data.signalPerformance.wins30d}/${data.signalPerformance.completed30d} signals`,
                  color: "text-cyan-400",
                },
                {
                  icon: <Star className="w-3 h-3" />, label: "AVG RATING",
                  value: data.feedback.count > 0 ? data.feedback.avgRating.toFixed(1) : "—",
                  sub: `${data.feedback.count} reviews`,
                  color: "text-amber-400",
                },
                {
                  icon: <Users className="w-3 h-3" />, label: "ACTIVE USERS",
                  value: data.activeUsers.dau,
                  sub: `${data.activeUsers.wau} this wk · ${data.activeUsers.mau} this mo`,
                  color: "text-green-400",
                },
                {
                  icon: <AlertTriangle className="w-3 h-3" />, label: "REFUND RATE",
                  value: `${data.refunds.refundRatePct}%`,
                  sub: `${data.refunds.totalRefunds}/${data.refunds.totalPurchases} purchases`,
                  color: data.refunds.refundRatePct >= 5 ? "text-rose-400" : "text-violet-400",
                },
              ].map(card => (
                <div key={card.label} className="bg-card border border-border rounded-lg px-3 py-3">
                  <div className={cn("flex items-center gap-1 font-mono text-[9px] mb-1", card.color)}>
                    {card.icon}{card.label}
                  </div>
                  <div className={cn("font-mono text-xl font-bold", card.color)}>{card.value}</div>
                  <div className="font-mono text-[9px] text-muted-foreground mt-0.5">{card.sub}</div>
                </div>
              ))}
            </div>

            {data.signalPerformance.bestTicker && (
              <div className="font-mono text-[10px] text-muted-foreground/70 px-1">
                Best performer last 30d: <span className="text-cyan-400 font-bold">{data.signalPerformance.bestTicker.symbol}</span>{" "}
                ({data.signalPerformance.bestTicker.winRatePct}% WR, {data.signalPerformance.bestTicker.wins}/{data.signalPerformance.bestTicker.completed}) — good social-proof material.
              </div>
            )}

            {/* Retention pipeline */}
            <div className="grid md:grid-cols-2 gap-3">
              <div className="border border-border/40 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-muted/10 border-b border-border/40 font-mono text-[10px] text-muted-foreground tracking-widest flex items-center justify-between">
                  <span>EXPIRING SOON (7D)</span>
                  <span className="text-amber-400">{data.trialPipeline.expiringSoon.length}</span>
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-border/20">
                  {data.trialPipeline.expiringSoon.length === 0 ? (
                    <div className="px-3 py-2 font-mono text-[10px] text-muted-foreground/40">None right now</div>
                  ) : data.trialPipeline.expiringSoon.map(u => (
                    <div key={u.email} className="px-3 py-1.5 flex items-center justify-between font-mono text-[10px]">
                      <span className="truncate text-foreground/80">{u.email}</span>
                      <span className="text-muted-foreground/50 shrink-0 ml-2">{fmtDate(u.tierExpiresAt)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="border border-border/40 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-muted/10 border-b border-border/40 font-mono text-[10px] text-muted-foreground tracking-widest flex items-center justify-between">
                  <span>TRIAL ENDED, NEVER UPGRADED</span>
                  <span className="text-rose-400">{data.trialPipeline.expiredUnconverted.length}</span>
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-border/20">
                  {data.trialPipeline.expiredUnconverted.length === 0 ? (
                    <div className="px-3 py-2 font-mono text-[10px] text-muted-foreground/40">None right now</div>
                  ) : data.trialPipeline.expiredUnconverted.map(u => (
                    <div key={u.email} className="px-3 py-1.5 flex items-center justify-between font-mono text-[10px]">
                      <span className="truncate text-foreground/80">{u.email}</span>
                      <span className="text-muted-foreground/50 shrink-0 ml-2">{fmtDate(u.tierExpiresAt)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Requested tickers + refunds by source */}
            <div className="grid md:grid-cols-2 gap-3">
              <div className="border border-border/40 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-muted/10 border-b border-border/40 font-mono text-[10px] text-muted-foreground tracking-widest">
                  MOST-REQUESTED TICKERS
                </div>
                <div className="divide-y divide-border/20">
                  {data.topRequestedTickers.length === 0 ? (
                    <div className="px-3 py-2 font-mono text-[10px] text-muted-foreground/40">No requests yet</div>
                  ) : data.topRequestedTickers.map(t => (
                    <div key={t.symbol} className="px-3 py-1.5 flex items-center justify-between font-mono text-[10px]">
                      <span className="text-foreground/80 font-bold">{t.symbol}</span>
                      <span className="text-muted-foreground/50">{t.count} request{t.count === 1 ? "" : "s"}{t.approved > 0 ? ` · ${t.approved} approved` : ""}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="border border-border/40 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-muted/10 border-b border-border/40 font-mono text-[10px] text-muted-foreground tracking-widest">
                  REFUND RATE BY SOURCE
                </div>
                <div className="divide-y divide-border/20">
                  {data.refunds.bySource.length === 0 ? (
                    <div className="px-3 py-2 font-mono text-[10px] text-muted-foreground/40">No purchases yet</div>
                  ) : data.refunds.bySource.map(r => (
                    <div key={r.source} className="px-3 py-1.5 flex items-center justify-between font-mono text-[10px]">
                      <span className="truncate text-foreground/80">{sourceLabel(r.source)}</span>
                      <span className={cn("shrink-0 ml-2", r.refundRatePct >= 10 ? "text-rose-400 font-bold" : r.refundRatePct > 0 ? "text-amber-400/70" : "text-muted-foreground/40")}>
                        {r.refunds}/{r.purchases} ({r.refundRatePct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Signup Analytics Chart ───────────────────────────────────────────────────

type SignupStats = {
  series: { date: string; free: number; standard: number; pro: number; lifetime: number }[];
  breakdown: { free: number; standard: number; pro: number; lifetime: number; total: number };
};

const RANGE_OPTIONS = [
  { key: "7d",  label: "7D"  },
  { key: "14d", label: "14D" },
  { key: "30d", label: "30D" },
  { key: "60d", label: "60D" },
  { key: "1y",  label: "1Y"  },
] as const;

type Range = typeof RANGE_OPTIONS[number]["key"];

const TIER_LINES = [
  { key: "free",     label: "Free Trial", color: "#4ade80" },
  { key: "standard", label: "2-Year",     color: "#60a5fa" },
  { key: "pro",      label: "VIP",        color: "#a78bfa" },
  { key: "lifetime", label: "Lifetime",   color: "#fbbf24" },
] as const;

function SignupChartSection() {
  const [range, setRange] = useState<Range>("30d");

  const { data, isLoading } = useQuery<SignupStats>({
    queryKey: ["admin-signup-stats", range],
    queryFn: async () => {
      const r = await fetch(`/api/admin/stats/signups?range=${range}`, { headers: authHeader() });
      if (!r.ok) throw new Error("Failed");
      return r.json() as Promise<SignupStats>;
    },
    staleTime: 60_000,
  });

  const bd = data?.breakdown;
  const total = bd?.total ?? 0;

  // Format x-axis labels — fewer ticks for long ranges
  function fmtTick(dateStr: string) {
    const d = new Date(dateStr + "T12:00:00");
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  // Only show every N-th tick to avoid crowding
  const tickInterval = range === "1y" ? 29 : range === "60d" ? 9 : range === "30d" ? 4 : range === "14d" ? 1 : 0;

  return (
    <Card>
      <CardHeader className="py-3 px-4 border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-mono text-muted-foreground flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-primary" /> SIGNUP TRENDS
          </CardTitle>
          <div className="flex gap-1">
            {RANGE_OPTIONS.map(opt => (
              <button
                key={opt.key}
                onClick={() => setRange(opt.key)}
                className={cn(
                  "font-mono text-[10px] px-2.5 py-1 rounded border transition-all",
                  range === opt.key
                    ? "border-primary/50 bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-muted-foreground/40"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4 pb-2 px-2">
        {isLoading ? (
          <div className="h-44 flex items-center justify-center font-mono text-xs text-muted-foreground">
            LOADING…
          </div>
        ) : (
          <>
            {/* Area chart */}
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={data?.series} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                <defs>
                  {TIER_LINES.map(t => (
                    <linearGradient key={t.key} id={`grad-${t.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={t.color} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={t.color} stopOpacity={0.02} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis
                  dataKey="date"
                  tickFormatter={fmtTick}
                  interval={tickInterval}
                  tick={{ fontSize: 9, fontFamily: "monospace", fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                />
                {/* Free trial volume dwarfs the paid tiers — split onto its own
                    axis so standard/pro/lifetime aren't squashed flat near zero. */}
                <YAxis
                  yAxisId="left"
                  allowDecimals={false}
                  tick={{ fontSize: 9, fontFamily: "monospace", fill: "#4ade80" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fontSize: 9, fontFamily: "monospace", fill: "#a78bfa" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 6,
                    fontFamily: "monospace",
                    fontSize: 11,
                  }}
                  labelFormatter={fmtTick}
                  formatter={(val: number, name: string) => [val, name]}
                />
                {TIER_LINES.map(t => (
                  <Area
                    key={t.key}
                    yAxisId={t.key === "free" ? "left" : "right"}
                    type="monotone"
                    dataKey={t.key}
                    name={t.label}
                    stroke={t.color}
                    strokeWidth={1.5}
                    fill={`url(#grad-${t.key})`}
                    dot={false}
                    activeDot={{ r: 3, strokeWidth: 0 }}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>

            {/* Breakdown percentages */}
            {total > 0 && (
              <div className="mt-3 px-2 pb-1 space-y-2">
                {/* Stacked bar */}
                <div className="flex h-2 rounded-full overflow-hidden gap-px">
                  {TIER_LINES.map(t => {
                    const count = bd![t.key as keyof typeof bd] as number;
                    const pct   = total > 0 ? (count / total) * 100 : 0;
                    return pct > 0 ? (
                      <div key={t.key} style={{ width: `${pct}%`, background: t.color }} />
                    ) : null;
                  })}
                </div>
                {/* Legend */}
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {TIER_LINES.map(t => {
                    const count = bd![t.key as keyof typeof bd] as number;
                    const pct   = total > 0 ? ((count / total) * 100).toFixed(0) : "0";
                    return count > 0 ? (
                      <div key={t.key} className="flex items-center gap-1.5 font-mono text-[10px]">
                        <div className="w-2 h-2 rounded-full shrink-0" style={{ background: t.color }} />
                        <span className="text-muted-foreground">{t.label}</span>
                        <span className="font-bold" style={{ color: t.color }}>{count}</span>
                        <span className="text-muted-foreground/50">({pct}%)</span>
                      </div>
                    ) : null;
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Main admin page ──────────────────────────────────────────────────────────

const PAGE_SIZE = 50;

export default function AdminPanel() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const [search, setSearch]             = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage]                 = useState(1);
  const [grantEmail, setGrantEmail]     = useState("");
  const [selectedTier, setSelectedTier] = useState<UserTier>("standard");
  const [result, setResult]             = useState<SimResult | null>(null);
  const [resultErr, setResultErr]       = useState("");
  const [showGrant, setShowGrant]       = useState(false);

  if (!user || user.email !== ADMIN_EMAIL) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="font-mono text-destructive">ACCESS DENIED</p>
      </div>
    );
  }

  // ── Users ──────────────────────────────────────────────────────────────────
  const { data: users, isLoading, refetch } = useQuery<UserRow[]>({
    queryKey: ["admin-users", search, activeFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search)       params.set("q", search);
      if (activeFilter) params.set("tier", activeFilter);
      const r = await fetch(`/api/admin/users?${params}`, { headers: authHeader() });
      if (!r.ok) throw new Error("Failed");
      setPage(1); // reset to first page whenever results change
      return r.json() as Promise<UserRow[]>;
    },
  });

  const totalPages  = Math.max(1, Math.ceil((users?.length ?? 0) / PAGE_SIZE));
  const pagedUsers  = users?.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) ?? [];

  // ── Tier summary counts (from full unfiltered list) ────────────────────────
  const { data: allUsers } = useQuery<UserRow[]>({
    queryKey: ["admin-users", "", ""],
    queryFn: async () => {
      const r = await fetch("/api/admin/users", { headers: authHeader() });
      if (!r.ok) throw new Error("Failed");
      return r.json() as Promise<UserRow[]>;
    },
  });

  const counts = allUsers?.reduce<Record<string, number>>((acc, u) => {
    if (u.bannedAt) acc["banned"] = (acc["banned"] ?? 0) + 1;
    acc[u.tier] = (acc[u.tier] ?? 0) + 1;
    return acc;
  }, {}) ?? {};

  // ── Remove never-logged-in users ───────────────────────────────────────────
  const removeInactive = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/admin/users/inactive", {
        method: "DELETE",
        headers: authHeader(),
      });
      const data = await r.json() as { ok: boolean; deleted: number };
      if (!r.ok) throw new Error("Failed");
      return data;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-users"] }); },
  });

  // ── Grant / simulate ───────────────────────────────────────────────────────
  const simulate = useMutation({
    mutationFn: async ({ email, tier, event }: { email: string; tier: UserTier; event: "purchase" | "reset" }) => {
      const r = await fetch("/api/admin/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({ email, tier, event }),
      });
      const data = await r.json() as SimResult & { error?: string };
      if (!r.ok) throw new Error(data.error ?? "Failed");
      return data;
    },
    onSuccess: (data) => { setResult(data); setResultErr(""); setGrantEmail(""); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (err: Error) => { setResultErr(err.message); setResult(null); },
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* ── Header ── */}
      <div className="flex items-center gap-3 flex-wrap">
        <Shield className="w-6 h-6 text-amber-400" />
        <h1 className="text-3xl font-mono font-bold tracking-tighter">ADMIN</h1>
        <span className="font-mono text-[10px] text-muted-foreground px-2 py-1 border border-border rounded">EYES ONLY</span>
        <div className="ml-auto">
          {(() => {
            const neverLoggedIn = allUsers?.filter(u => !u.lastLoginAt && u.email !== ADMIN_EMAIL).length ?? 0;
            return (
              <button
                onClick={() => {
                  if (neverLoggedIn === 0) return;
                  if (confirm(`Remove ${neverLoggedIn} user${neverLoggedIn !== 1 ? "s" : ""} who have never logged in?\n\nThis only removes accounts that were auto-created by webhooks but never actually signed in. Real customers who have logged in are safe.`)) {
                    removeInactive.mutate();
                  }
                }}
                disabled={removeInactive.isPending || neverLoggedIn === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-orange-500/40 bg-orange-500/10 text-orange-400 font-mono text-xs hover:bg-orange-500/20 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {removeInactive.isPending
                  ? <RefreshCw className="w-3 h-3 animate-spin" />
                  : <UserX className="w-3 h-3" />}
                REMOVE INACTIVE ({neverLoggedIn})
              </button>
            );
          })()}
        </div>
      </div>

      {/* ── Signup chart ── */}
      <SignupChartSection />

      {/* ── Webinar funnel ── */}
      <WebinarFunnelSection />

      {/* ── Marketing insights ── */}
      <MarketingInsightsSection />

      {/* ── Stats strip ── */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: "TOTAL",    value: allUsers?.length ?? "—",    color: "text-foreground" },
          { label: "LIFETIME", value: counts.lifetime ?? 0,         color: "text-amber-400" },
          { label: "VIP",      value: counts.pro ?? 0,              color: "text-purple-400" },
          { label: "2-YEAR",   value: counts.standard ?? 0,         color: "text-blue-400" },
          { label: "FREE",     value: counts.free ?? 0,             color: "text-green-400" },
        ].map(s => (
          <div key={s.label} className="bg-card border border-border rounded-lg px-4 py-3">
            <div className="font-mono text-[10px] text-muted-foreground">{s.label}</div>
            <div className={cn("font-mono text-2xl font-bold", s.color)}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* ── User List ── */}
      <Card>
        <CardHeader className="py-3 px-4 border-b border-border">
          <div className="space-y-3">

            {/* Search + refresh */}
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm font-mono text-muted-foreground shrink-0">
                USERS {users ? `(${users.length})` : ""}
                {users && users.length > PAGE_SIZE && (
                  <span className="ml-1 text-muted-foreground/50 font-normal text-[10px]">
                    p{page}/{totalPages}
                  </span>
                )}
              </CardTitle>
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search email, name, phone…"
                  className="pl-8 h-8 font-mono text-xs bg-card"
                />
              </div>
              <button onClick={() => refetch()} className="text-muted-foreground hover:text-foreground transition-colors shrink-0">
                <RefreshCw className={cn("w-3.5 h-3.5", isLoading && "animate-spin")} />
              </button>
            </div>

            {/* Tier filter tabs */}
            <div className="flex flex-wrap gap-1.5">
              {TIER_FILTERS.map(f => (
                <button
                  key={f.key}
                  onClick={() => setActiveFilter(f.key)}
                  className={cn(
                    "font-mono text-[10px] px-2.5 py-1 rounded border transition-all",
                    activeFilter === f.key
                      ? f.key === "banned"
                        ? "border-destructive/50 bg-destructive/10 text-destructive"
                        : "border-primary/50 bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:border-muted-foreground/40"
                  )}
                >
                  {f.label}
                  {allUsers && f.key !== "" && (
                    <span className="ml-1 opacity-60">
                      {f.key === "banned" ? (counts.banned ?? 0) : (counts[f.key] ?? 0)}
                    </span>
                  )}
                </button>
              ))}
            </div>

          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center font-mono text-xs text-muted-foreground">LOADING…</div>
          ) : !users?.length ? (
            <div className="p-8 text-center font-mono text-xs text-muted-foreground">
              {search || activeFilter ? "NO RESULTS" : "NO USERS YET"}
            </div>
          ) : (
            <>
              <div>
                {pagedUsers.map(u => <UserRowCard key={u.id} user={u} qc={qc} />)}
              </div>

              {/* Pagination controls */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-border">
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, users.length)} of {users.length}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="p-1.5 rounded border border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground/40 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                      <button
                        key={p}
                        onClick={() => setPage(p)}
                        className={cn(
                          "w-7 h-7 rounded border font-mono text-[10px] transition-all",
                          p === page
                            ? "border-primary/50 bg-primary/10 text-primary"
                            : "border-border text-muted-foreground hover:border-muted-foreground/40"
                        )}
                      >
                        {p}
                      </button>
                    ))}
                    <button
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                      className="p-1.5 rounded border border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground/40 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* ── Grant / Simulate (collapsible) ── */}
      <Card className="border-amber-500/20">
        <CardHeader
          className="py-3 px-4 border-b border-border cursor-pointer select-none"
          onClick={() => setShowGrant(v => !v)}
        >
          <CardTitle className="text-sm font-mono text-muted-foreground flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" /> GRANT / REVOKE ACCESS
            </span>
            {showGrant ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </CardTitle>
        </CardHeader>
        {showGrant && (
          <CardContent className="p-5 space-y-4">
            <div className="space-y-1">
              <label className="font-mono text-xs text-muted-foreground flex items-center gap-1.5">
                <Mail className="w-3 h-3" /> EMAIL
              </label>
              <Input
                value={grantEmail}
                onChange={e => setGrantEmail(e.target.value)}
                placeholder="user@example.com"
                className="font-mono bg-card h-11"
              />
            </div>

            <div className="space-y-2">
              <label className="font-mono text-xs text-muted-foreground">SELECT TIER</label>
              <div className="grid grid-cols-2 gap-2">
                {TIERS.map(t => (
                  <button
                    key={t.tier}
                    onClick={() => setSelectedTier(t.tier)}
                    className={cn(
                      "text-left px-3 py-2.5 rounded border font-mono transition-all",
                      selectedTier === t.tier
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:border-muted-foreground/40"
                    )}
                  >
                    <div className="font-bold text-xs">{t.label}</div>
                    <div className="text-[10px] opacity-60 mt-0.5">{t.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                onClick={() => grantEmail.trim() && simulate.mutate({ email: grantEmail.trim(), tier: selectedTier, event: "purchase" })}
                disabled={!grantEmail.trim() || simulate.isPending}
                className="flex-1 font-mono bg-primary text-primary-foreground h-11"
              >
                {simulate.isPending
                  ? <RefreshCw className="w-4 h-4 animate-spin" />
                  : <><Check className="w-4 h-4 mr-2" />GRANT ACCESS</>}
              </Button>
              <Button
                variant="outline"
                onClick={() => grantEmail.trim() && simulate.mutate({ email: grantEmail.trim(), tier: "none" as UserTier, event: "reset" })}
                disabled={!grantEmail.trim() || simulate.isPending}
                className="font-mono h-11 border-destructive/40 text-destructive hover:bg-destructive/10"
              >
                <RotateCcw className="w-4 h-4 mr-2" /> RESET
              </Button>
            </div>

            {result && (
              <div className="font-mono text-xs bg-green-500/10 border border-green-500/30 rounded px-3 py-2 text-green-400">
                ✓ {result.action.toUpperCase()} — {result.email} → <span className="font-bold uppercase">{result.tier}</span>
                {result.expiresAt && <span className="opacity-60 ml-2">exp {fmtDate(result.expiresAt)}</span>}
              </div>
            )}
            {resultErr && (
              <div className="font-mono text-xs bg-destructive/10 border border-destructive/30 rounded px-3 py-2 text-destructive flex items-center gap-1.5">
                <AlertTriangle className="w-3 h-3" /> {resultErr}
              </div>
            )}
          </CardContent>
        )}
      </Card>

      <FeedbackSection />
      <TickerRequestSection />

    </div>
  );
}
