import * as React from "react"
import { Link, useLocation } from "wouter"
import { BarChart3, List, Search, Zap } from "lucide-react"

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation()

  return (
    <div className="min-h-screen w-full bg-background flex flex-col">
      <header className="border-b border-border sticky top-0 z-50 bg-background/95 backdrop-blur">
        <div className="max-w-screen-2xl mx-auto w-full px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 bg-primary text-primary-foreground flex items-center justify-center font-bold font-mono text-lg group-hover:scale-105 transition-transform">
                DO
              </div>
              <span className="font-sans font-bold text-xl tracking-wide uppercase">Discount Options</span>
            </Link>
            <nav className="hidden md:flex items-center gap-1 font-mono text-sm ml-6">
              <Link href="/">
                <div className={`px-3 py-2 flex items-center gap-2 transition-colors hover:text-primary ${location === '/' ? 'text-primary' : 'text-muted-foreground'}`}>
                  <BarChart3 className="w-4 h-4" />
                  <span>DASHBOARD</span>
                </div>
              </Link>
              <Link href="/opportunities">
                <div className={`px-3 py-2 flex items-center gap-2 transition-colors hover:text-primary ${location.startsWith('/opportunities') ? 'text-primary' : 'text-muted-foreground'}`}>
                  <List className="w-4 h-4" />
                  <span>OPPORTUNITIES</span>
                </div>
              </Link>
              <Link href="/flush">
                <div className={`px-3 py-2 flex items-center gap-2 transition-colors hover:text-primary ${location.startsWith('/flush') ? 'text-primary' : 'text-muted-foreground'}`}>
                  <Zap className="w-4 h-4" />
                  <span>FLUSH</span>
                </div>
              </Link>
            </nav>
          </div>
          <div className="flex items-center font-mono text-xs text-muted-foreground">
            <span className="px-2 py-1 bg-secondary border border-border">SYSTEM: ONLINE</span>
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-screen-2xl mx-auto w-full px-4 py-8">
        {children}
      </main>
    </div>
  )
}
