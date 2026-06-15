import { useState } from "react";
import { useAuth } from "@/lib/auth";
import type { UserTier } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Shield, Zap, Check, RotateCcw, RefreshCw, Search,
  ChevronDown, ChevronUp, Phone, Mail, User, Calendar,
  Clock, Package, AlertTriangle,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL as string;

type SimResult = { ok: boolean; email: string; tier: string; expiresAt: string | null; action: string };

type UserRow = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  tier: string;
  tierExpiresAt: string | null;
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
  rawPayload: string | null;
  createdAt: string;
};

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
  if (event.includes("refund"))  return "text-destructive";
  if (event.includes("purchase") || event.includes("activated")) return "text-green-400";
  if (event.includes("optin"))   return "text-blue-400";
  if (event.includes("admin"))   return "text-amber-400";
  return "text-muted-foreground";
}

function fmt(d: string) {
  return new Date(d).toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit",
  });
}

function authHeader(): HeadersInit {
  const token = localStorage.getItem("bdt_session_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const TIERS: { tier: UserTier; label: string; desc: string }[] = [
  { tier: "free",     label: "FREE TRIAL",   desc: "30 days · 10 tickers" },
  { tier: "standard", label: "2-YEAR",       desc: "2 years · all tickers" },
  { tier: "pro",      label: "VIP",          desc: "2 years · all tickers + AI + Lab" },
  { tier: "lifetime", label: "LIFETIME VIP", desc: "forever · everything" },
];

// ── User row (expandable) ─────────────────────────────────────────────────────

function UserRowCard({ user, qc }: { user: UserRow; qc: ReturnType<typeof useQueryClient> }) {
  const [expanded, setExpanded] = useState(false);
  const [changingTier, setChangingTier] = useState(false);
  const [pendingTier, setPendingTier] = useState<UserTier>(user.tier as UserTier);

  const expired = user.tierExpiresAt ? new Date(user.tierExpiresAt) < new Date() : false;
  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ") || null;

  const { data: events, isLoading: eventsLoading } = useQuery<WebhookEventRow[]>({
    queryKey: ["admin-events", user.email],
    enabled: expanded,
    queryFn: async () => {
      const r = await fetch(`/api/admin/users/${encodeURIComponent(user.email)}/events`, {
        headers: authHeader(),
      });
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
      return r.json();
    },
    onSuccess: () => {
      setChangingTier(false);
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      qc.invalidateQueries({ queryKey: ["admin-events", user.email] });
    },
  });

  return (
    <div className="border-b border-border last:border-0">
      {/* ── Main row ── */}
      <div
        className="px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-muted/5 transition-colors"
        onClick={() => setExpanded(v => !v)}
      >
        {/* Avatar / initials */}
        <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
          <span className="font-mono text-[10px] text-primary font-bold">
            {(user.firstName?.[0] ?? user.email[0]!).toUpperCase()}
          </span>
        </div>

        {/* Name + email */}
        <div className="flex-1 min-w-0">
          {displayName && (
            <div className="font-mono text-sm text-foreground font-medium truncate">{displayName}</div>
          )}
          <div className={cn("font-mono truncate", displayName ? "text-xs text-muted-foreground" : "text-sm text-foreground")}>
            {user.email}
          </div>
          {user.phone && (
            <div className="font-mono text-[10px] text-muted-foreground/70 flex items-center gap-1 mt-0.5">
              <Phone className="w-2.5 h-2.5" />{user.phone}
            </div>
          )}
        </div>

        {/* Tier + expiry */}
        <div className="flex flex-col items-end gap-0.5 shrink-0">
          <span className={cn("px-2 py-0.5 rounded border text-[10px] font-bold font-mono", tierColor(user.tier))}>
            {tierLabel(user.tier)}
          </span>
          {user.tierExpiresAt && (
            <span className={cn("text-[9px] font-mono", expired ? "text-destructive" : "text-muted-foreground")}>
              {expired ? "EXPIRED" : `exp ${new Date(user.tierExpiresAt).toLocaleDateString()}`}
            </span>
          )}
        </div>

        <div className="text-muted-foreground shrink-0">
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </div>
      </div>

      {/* ── Expanded panel ── */}
      {expanded && (
        <div className="px-4 pb-4 space-y-4 bg-muted/5 border-t border-border/50">

          {/* Meta details */}
          <div className="pt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 font-mono text-xs">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Calendar className="w-3 h-3" />
              <span>Joined: <span className="text-foreground">{fmt(user.createdAt)}</span></span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Clock className="w-3 h-3" />
              <span>Updated: <span className="text-foreground">{fmt(user.updatedAt)}</span></span>
            </div>
            {user.phone && (
              <div className="flex items-center gap-1.5 text-muted-foreground col-span-2">
                <Phone className="w-3 h-3" />
                <span>Phone: <span className="text-foreground">{user.phone}</span></span>
              </div>
            )}
          </div>

          {/* Change tier */}
          <div>
            <button
              onClick={e => { e.stopPropagation(); setChangingTier(v => !v); }}
              className="font-mono text-[10px] text-amber-400/80 hover:text-amber-400 transition-colors flex items-center gap-1"
            >
              <Zap className="w-3 h-3" />
              {changingTier ? "CANCEL TIER CHANGE" : "CHANGE TIER"}
            </button>

            {changingTier && (
              <div className="mt-2 space-y-2" onClick={e => e.stopPropagation()}>
                <div className="grid grid-cols-2 gap-1.5">
                  {TIERS.map(t => (
                    <button
                      key={t.tier}
                      onClick={() => setPendingTier(t.tier)}
                      className={cn(
                        "text-left px-2.5 py-1.5 rounded border font-mono text-xs transition-all",
                        pendingTier === t.tier
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:border-muted-foreground/40"
                      )}
                    >
                      <div className="font-bold text-[10px]">{t.label}</div>
                      <div className="text-[9px] opacity-60">{t.desc}</div>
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
                    : <><Check className="w-3 h-3 mr-1.5" />SET {tierLabel(pendingTier)}</>
                  }
                </Button>
              </div>
            )}
          </div>

          {/* Webhook event history */}
          <div>
            <div className="font-mono text-[10px] text-muted-foreground mb-1.5 flex items-center gap-1">
              <Package className="w-3 h-3" /> WEBHOOK HISTORY
            </div>
            {eventsLoading ? (
              <div className="font-mono text-[10px] text-muted-foreground">Loading...</div>
            ) : !events?.length ? (
              <div className="font-mono text-[10px] text-muted-foreground">No events yet</div>
            ) : (
              <div className="space-y-1">
                {events.map(ev => (
                  <div key={ev.id} className="font-mono text-[10px] flex items-start gap-2 bg-card/50 rounded px-2 py-1.5 border border-border/50">
                    <span className={cn("font-bold uppercase shrink-0 w-24", eventColor(ev.event))}>
                      {ev.event}
                    </span>
                    <div className="flex-1 min-w-0 space-y-0.5">
                      {ev.productName && (
                        <div className="text-foreground truncate">{ev.productName}</div>
                      )}
                      {ev.tier && (
                        <div className="text-muted-foreground">→ <span className={cn("font-bold uppercase", tierColor(ev.tier ?? ""))}>{tierLabel(ev.tier)}</span></div>
                      )}
                    </div>
                    <div className="text-muted-foreground/60 text-right shrink-0">
                      <div>{ev.source ?? "—"}</div>
                      <div>{new Date(ev.createdAt).toLocaleDateString()}</div>
                      <div>{new Date(ev.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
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

// ── Main admin page ───────────────────────────────────────────────────────────

export default function AdminPanel() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [grantEmail, setGrantEmail] = useState("");
  const [selectedTier, setSelectedTier] = useState<UserTier>("standard");
  const [result, setResult] = useState<SimResult | null>(null);
  const [resultErr, setResultErr] = useState("");
  const [showGrant, setShowGrant] = useState(false);

  if (!user || user.email !== ADMIN_EMAIL) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="font-mono text-destructive">ACCESS DENIED</p>
      </div>
    );
  }

  // ── Users list ──────────────────────────────────────────────────────────────
  const { data: users, isLoading: loadingUsers, refetch: refetchUsers } = useQuery<UserRow[]>({
    queryKey: ["admin-users", debouncedSearch],
    queryFn: async () => {
      const url = debouncedSearch
        ? `/api/admin/users?q=${encodeURIComponent(debouncedSearch)}`
        : "/api/admin/users";
      const r = await fetch(url, { headers: authHeader() });
      if (!r.ok) throw new Error("Failed");
      return r.json() as Promise<UserRow[]>;
    },
  });

  const handleSearchChange = (val: string) => {
    setSearch(val);
    clearTimeout((handleSearchChange as unknown as { _t?: ReturnType<typeof setTimeout> })._t);
    (handleSearchChange as unknown as { _t?: ReturnType<typeof setTimeout> })._t = setTimeout(() => {
      setDebouncedSearch(val);
    }, 300);
  };

  // ── Tier counts ─────────────────────────────────────────────────────────────
  const tierCounts = users?.reduce<Record<string, number>>((acc, u) => {
    acc[u.tier] = (acc[u.tier] ?? 0) + 1;
    return acc;
  }, {}) ?? {};

  // ── Simulate mutation ───────────────────────────────────────────────────────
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
    onSuccess: (data) => {
      setResult(data);
      setResultErr("");
      setGrantEmail("");
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err: Error) => {
      setResultErr(err.message);
      setResult(null);
    },
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* ── Header ── */}
      <div className="flex items-center gap-3">
        <Shield className="w-6 h-6 text-amber-400" />
        <h1 className="text-3xl font-mono font-bold tracking-tighter">ADMIN</h1>
        <span className="font-mono text-xs text-muted-foreground px-2 py-1 border border-border rounded">EYES ONLY</span>
      </div>

      {/* ── Stats strip ── */}
      {users && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "TOTAL",    value: users.length,            color: "text-foreground" },
            { label: "LIFETIME", value: tierCounts.lifetime ?? 0, color: "text-amber-400" },
            { label: "VIP",      value: tierCounts.pro ?? 0,      color: "text-purple-400" },
            { label: "2-YEAR",   value: tierCounts.standard ?? 0, color: "text-blue-400" },
          ].map(s => (
            <div key={s.label} className="bg-card border border-border rounded-lg px-4 py-3">
              <div className="font-mono text-[10px] text-muted-foreground">{s.label}</div>
              <div className={cn("font-mono text-2xl font-bold", s.color)}>{s.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── User List ── */}
      <Card>
        <CardHeader className="py-3 px-4 border-b border-border">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-sm font-mono text-muted-foreground shrink-0">
              USERS {users ? `(${users.length})` : ""}
            </CardTitle>
            <div className="flex items-center gap-2 flex-1 max-w-xs">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={e => handleSearchChange(e.target.value)}
                  placeholder="Search email, name, phone…"
                  className="pl-8 h-8 font-mono text-xs bg-card"
                />
              </div>
              <button
                onClick={() => { setDebouncedSearch(""); setSearch(""); refetchUsers(); }}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loadingUsers && "animate-spin")} />
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loadingUsers ? (
            <div className="p-6 text-center font-mono text-xs text-muted-foreground">LOADING...</div>
          ) : !users?.length ? (
            <div className="p-6 text-center font-mono text-xs text-muted-foreground">
              {debouncedSearch ? "NO RESULTS" : "NO USERS YET"}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {users.map(u => (
                <UserRowCard key={u.id} user={u} qc={qc} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Grant / Simulate Webhook (collapsible) ── */}
      <Card className="border-amber-500/20">
        <CardHeader
          className="py-3 px-4 border-b border-border cursor-pointer"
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
          <CardContent className="p-5 space-y-5">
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
                      "text-left px-3 py-2.5 rounded border font-mono text-sm transition-all",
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
                  : <><Check className="w-4 h-4 mr-2" /> GRANT ACCESS</>
                }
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
                {result.expiresAt && <span className="opacity-60 ml-2">expires {new Date(result.expiresAt).toLocaleDateString()}</span>}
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
