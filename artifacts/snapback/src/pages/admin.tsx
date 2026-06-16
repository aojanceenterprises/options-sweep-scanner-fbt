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
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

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
  lastLoginAt: string | null;
  bannedAt: string | null;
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
            {user.phone && <span className="flex items-center gap-1.5 col-span-2"><Phone className="w-3 h-3" />Phone: <span className="text-foreground">{user.phone}</span></span>}
            {user.bannedAt && <span className="flex items-center gap-1.5 col-span-2 text-destructive"><Ban className="w-3 h-3" />Banned: {fmtDateTime(user.bannedAt)}</span>}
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

// ─── Main admin page ──────────────────────────────────────────────────────────

export default function AdminPanel() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const [search, setSearch]           = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [grantEmail, setGrantEmail]   = useState("");
  const [selectedTier, setSelectedTier] = useState<UserTier>("standard");
  const [result, setResult]           = useState<SimResult | null>(null);
  const [resultErr, setResultErr]     = useState("");
  const [showGrant, setShowGrant]     = useState(false);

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
      return r.json() as Promise<UserRow[]>;
    },
  });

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
            <div>
              {users.map(u => <UserRowCard key={u.id} user={u} qc={qc} />)}
            </div>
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

    </div>
  );
}
