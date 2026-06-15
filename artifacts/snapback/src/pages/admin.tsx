import { useState } from "react";
import { useAuth } from "@/lib/auth";
import type { UserTier } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Shield, Zap, Check, RotateCcw, Trash2, RefreshCw } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL as string;

type SimResult = { ok: boolean; email: string; tier: string; expiresAt: string | null; action: string };
type UserRow = { id: string; email: string; tier: string; tierExpiresAt: string | null; createdAt: string };

function tierColor(tier: string) {
  switch (tier) {
    case "lifetime": return "text-amber-400 bg-amber-400/10 border-amber-400/30";
    case "pro":      return "text-purple-400 bg-purple-400/10 border-purple-400/30";
    case "standard": return "text-blue-400 bg-blue-400/10 border-blue-400/30";
    case "free":     return "text-green-400 bg-green-400/10 border-green-400/30";
    default:         return "text-muted-foreground bg-muted/10 border-border";
  }
}

const TIERS: { tier: UserTier; label: string; desc: string }[] = [
  { tier: "free",     label: "FREE TRIAL",    desc: "30 days · 10 tickers" },
  { tier: "standard", label: "2-YEAR",        desc: "2 years · all tickers" },
  { tier: "pro",      label: "VIP",           desc: "2 years · all tickers + AI + options + Lab" },
  { tier: "lifetime", label: "LIFETIME VIP",  desc: "forever · everything" },
];

function authHeader(): HeadersInit {
  const token = localStorage.getItem("bdt_session_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function AdminPanel() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const [email, setEmail] = useState("");
  const [selectedTier, setSelectedTier] = useState<UserTier>("standard");
  const [result, setResult] = useState<SimResult | null>(null);
  const [resultErr, setResultErr] = useState("");

  // Block non-admins
  if (!user || user.email !== ADMIN_EMAIL) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="font-mono text-destructive">ACCESS DENIED</p>
      </div>
    );
  }

  // ── Users list ──────────────────────────────────────────────────────────────
  const { data: users, isLoading: loadingUsers, refetch: refetchUsers } = useQuery<UserRow[]>({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const r = await fetch("/api/admin/users", { headers: authHeader() });
      if (!r.ok) throw new Error("Failed");
      return r.json() as Promise<UserRow[]>;
    },
  });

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
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err: Error) => {
      setResultErr(err.message);
      setResult(null);
    },
  });

  const handleGrant = () => {
    if (!email.trim()) return;
    simulate.mutate({ email: email.trim(), tier: selectedTier, event: "purchase" });
  };

  const handleReset = () => {
    if (!email.trim()) return;
    simulate.mutate({ email: email.trim(), tier: "none" as UserTier, event: "reset" });
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex items-center gap-3">
        <Shield className="w-6 h-6 text-amber-400" />
        <h1 className="text-3xl font-mono font-bold tracking-tighter">ADMIN PANEL</h1>
        <span className="font-mono text-xs text-muted-foreground px-2 py-1 border border-border rounded">INTERNAL USE ONLY</span>
      </div>

      {/* ── Simulate Webhook ──────────────────────────────────────────────── */}
      <Card className="border-amber-500/20">
        <CardHeader className="py-3 px-4 border-b border-border">
          <CardTitle className="text-sm font-mono text-muted-foreground flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" /> SIMULATE WEBHOOK / GRANT ACCESS
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 space-y-5">

          {/* Email input */}
          <div className="space-y-1">
            <label className="font-mono text-xs text-muted-foreground">TEST EMAIL</label>
            <Input
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="test@example.com"
              className="font-mono bg-card h-11"
            />
          </div>

          {/* Tier picker */}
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

          {/* Actions */}
          <div className="flex gap-2">
            <Button
              onClick={handleGrant}
              disabled={!email.trim() || simulate.isPending}
              className="flex-1 font-mono bg-primary text-primary-foreground h-11"
            >
              {simulate.isPending
                ? <RefreshCw className="w-4 h-4 animate-spin" />
                : <><Check className="w-4 h-4 mr-2" /> GRANT ACCESS</>
              }
            </Button>
            <Button
              variant="outline"
              onClick={handleReset}
              disabled={!email.trim() || simulate.isPending}
              className="font-mono h-11 border-destructive/40 text-destructive hover:bg-destructive/10"
            >
              <RotateCcw className="w-4 h-4 mr-2" /> RESET
            </Button>
          </div>

          {/* Result */}
          {result && (
            <div className="font-mono text-xs bg-green-500/10 border border-green-500/30 rounded px-3 py-2 text-green-400">
              ✓ {result.action.toUpperCase()} — {result.email} → <span className="font-bold uppercase">{result.tier}</span>
              {result.expiresAt && <span className="opacity-60 ml-2">expires {new Date(result.expiresAt).toLocaleDateString()}</span>}
            </div>
          )}
          {resultErr && (
            <div className="font-mono text-xs bg-destructive/10 border border-destructive/30 rounded px-3 py-2 text-destructive">
              ✗ {resultErr}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── User List ─────────────────────────────────────────────────────── */}
      <Card>
        <CardHeader className="py-3 px-4 border-b border-border flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-mono text-muted-foreground">REGISTERED USERS ({users?.length ?? "—"})</CardTitle>
          <button onClick={() => refetchUsers()} className="text-muted-foreground hover:text-foreground transition-colors">
            <RefreshCw className={cn("w-3.5 h-3.5", loadingUsers && "animate-spin")} />
          </button>
        </CardHeader>
        <CardContent className="p-0">
          {loadingUsers ? (
            <div className="p-6 text-center font-mono text-xs text-muted-foreground">LOADING...</div>
          ) : users?.length === 0 ? (
            <div className="p-6 text-center font-mono text-xs text-muted-foreground">NO USERS YET</div>
          ) : (
            <div className="divide-y divide-border">
              {users?.map(u => {
                const expired = u.tierExpiresAt ? new Date(u.tierExpiresAt) < new Date() : false;
                return (
                  <div key={u.id} className="px-4 py-3 flex items-center gap-3 text-sm font-mono">
                    <div className="flex-1 min-w-0">
                      <div className="text-foreground truncate">{u.email}</div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">
                        joined {new Date(u.createdAt).toLocaleDateString()}
                        {u.tierExpiresAt && (
                          <span className={cn("ml-2", expired ? "text-destructive" : "text-muted-foreground")}>
                            · {expired ? "EXPIRED" : `expires ${new Date(u.tierExpiresAt).toLocaleDateString()}`}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn("px-2 py-0.5 rounded border text-[10px] font-bold uppercase", tierColor(u.tier))}>
                        {u.tier}
                      </span>
                      <button
                        onClick={() => {
                          setEmail(u.email);
                          setSelectedTier(u.tier as UserTier);
                        }}
                        className="text-muted-foreground hover:text-foreground transition-colors"
                        title="Load into form"
                      >
                        <Trash2 className="w-3.5 h-3.5 hover:text-destructive" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
