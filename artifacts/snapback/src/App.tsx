import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { Layout } from "@/components/layout";
import { StarfieldBg } from "@/components/starfield-bg";
import { ProTierProvider } from "@/lib/pro-tier";

import Dashboard from "@/pages/dashboard";
import Watchlist from "@/pages/watchlist";
import TickerDetail from "@/pages/ticker-detail";
import Signals from "@/pages/signals";
import Backtester from "@/pages/backtester";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/tickers" component={Watchlist} />
        <Route path="/tickers/:symbol" component={TickerDetail} />
        <Route path="/signals" component={Signals} />
        <Route path="/lab" component={Backtester} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ProTierProvider>
          <StarfieldBg />
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </ProTierProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
