export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
      <h1 className="text-6xl font-bold font-sans text-primary mb-4">404</h1>
      <h2 className="text-2xl font-mono text-foreground mb-6">SIGNAL_NOT_FOUND</h2>
      <p className="text-muted-foreground max-w-md font-mono text-sm mb-8">
        The opportunity you are looking for has expired, or the URL is invalid.
      </p>
      <a href="/" className="px-6 py-3 bg-secondary border border-border font-mono text-sm hover:bg-secondary/80 transition-colors">
        RETURN TO TERMINAL
      </a>
    </div>
  );
}
