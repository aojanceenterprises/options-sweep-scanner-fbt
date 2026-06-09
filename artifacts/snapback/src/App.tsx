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
import Backtester from "@/pages/backtester";
import StatsPage from "@/pages/stats";
import AdminPanel from "@/pages/admin";
import Login from "@/pages/login";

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

// ─── Protected layout: redirect to /login if not authenticated ───────────────
function ProtectedLayout() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Redirect to="/login" />;

  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/tickers" component={Watchlist} />
        <Route path="/tickers/:symbol" component={TickerDetail} />
        <Route path="/signals" component={Signals} />
        <Route path="/stats" component={StatsPage} />
        <Route path="/lab" component={Backtester} />
        <Route path="/admin" component={AdminPanel} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={LoginRoute} />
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
