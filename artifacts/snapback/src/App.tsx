import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { Layout } from "@/components/layout";
import { StarfieldBg } from "@/components/starfield-bg";
import { ProTierProvider } from "@/lib/pro-tier";
import { AuthProvider, useAuth } from "@/lib/auth";

import Dashboard from "@/pages/dashboard";
import Watchlist from "@/pages/watchlist";
import TickerDetail from "@/pages/ticker-detail";
import Signals from "@/pages/signals";
import Alerts from "@/pages/alerts";
import Backtester from "@/pages/backtester";
import StatsPage from "@/pages/stats";
import HelpResources from "@/pages/help-resources";
import Playbook from "@/pages/playbook";
import Manual from "@/pages/manual";
import AdminPanel from "@/pages/admin";
import VipFeatures from "@/pages/vip-features";
import Login from "@/pages/login";
import BdtInterest from "@/pages/bdtinterest";
import QuestionsAndAnswers from "@/pages/questions-and-answers";
import SectorEmbed from "@/pages/sector-embed";
import SilverPage from "@/pages/silver";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

// ─── Login route: redirect to / if already logged in ─────────────────────────
function LoginRoute() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (user) return <Redirect to="/" />;
  return <Login />;
}

const UPGRADE_URL =
  "http://www.findbettertrades.com/bdtupgrade?utm_campaign=bigdipper&utm_source=big-dipper-upgrade-page-trial-expired&utm_medium=sup";

// ─── Trial-expired gate ───────────────────────────────────────────────────────
function TrialExpiredScreen() {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0a0f1e] px-6 text-center">
      {/* Glowing backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-500/10 blur-[120px]" />
      </div>

      {/* Icon */}
      <div className="relative mb-6 flex h-20 w-20 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10">
        <svg className="h-9 w-9 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2m6-2a10 10 0 11-20 0 10 10 0 0120 0z" />
        </svg>
      </div>

      {/* Heading */}
      <h1 className="relative mb-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
        30-DAY TRIAL EXPIRED
      </h1>
      <p className="relative mb-8 max-w-sm text-base text-slate-400">
        Your free trial has ended. Upgrade now to keep access to Big Dipper signals, live dip alerts, and Outlook.
      </p>

      {/* CTA */}
      <a
        href={UPGRADE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="relative inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-8 py-4 text-lg font-bold text-[#0a0f1e] shadow-lg shadow-cyan-500/30 transition hover:bg-cyan-400 hover:shadow-cyan-400/40"
      >
        UPGRADE HERE TO CONTINUE
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
        </svg>
      </a>

      <p className="relative mt-6 text-xs text-slate-600">
        Already upgraded? <button onClick={() => window.location.reload()} className="text-cyan-500 underline underline-offset-2 hover:text-cyan-400">Refresh to continue</button>
      </p>
    </div>
  );
}

// ─── Protected layout: redirect to /login if not authenticated ───────────────
function ProtectedLayout() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Redirect to="/login" />;

  // Trial expired — full-screen takeover regardless of route
  if (user.tierExpired) return <TrialExpiredScreen />;

  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/tickers" component={Watchlist} />
        <Route path="/tickers/:symbol" component={TickerDetail} />
        <Route path="/signals" component={Signals} />
        <Route path="/alerts" component={Alerts} />
        <Route path="/stats" component={StatsPage} />
        <Route path="/help" component={HelpResources} />
        <Route path="/playbook" component={Playbook} />
        <Route path="/manual" component={Manual} />
        <Route path="/lab" component={Backtester} />
        <Route path="/admin" component={AdminPanel} />
        <Route path="/vip" component={VipFeatures} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={LoginRoute} />
      {/* public pages — no auth gate */}
      <Route path="/bdtinterest" component={BdtInterest} />
      <Route path="/questionsandanswers" component={QuestionsAndAnswers} />
      <Route path="/embed/sectors" component={SectorEmbed} />
      <Route path="/silver" component={SilverPage} />
      {/* catch-all → protected layout handles all other routes */}
      <Route component={ProtectedLayout} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <ProTierProvider>
            <StarfieldBg />
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <Router />
            </WouterRouter>
            <Toaster />
          </ProTierProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
