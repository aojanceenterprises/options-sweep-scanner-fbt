export function StarfieldBg() {
  return (
    <div
      aria-hidden
      style={{
        position: "fixed",
        inset: 0,
        zIndex: -1,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {/* ── Nebula glow layers ── */}
      <div style={{
        position: "absolute",
        inset: 0,
        background: [
          "radial-gradient(ellipse 900px 600px at 78% 12%, rgba(18,55,140,0.13) 0%, transparent 70%)",
          "radial-gradient(ellipse 600px 400px at 20% 85%, rgba(60,18,110,0.09) 0%, transparent 70%)",
          "radial-gradient(ellipse 400px 250px at 55% 5%, rgba(0,180,210,0.05) 0%, transparent 70%)",
          "radial-gradient(ellipse 300px 200px at 90% 60%, rgba(20,80,160,0.06) 0%, transparent 70%)",
        ].join(", "),
      }} />

      {/* ── Star field — CSS only, zero JS ── */}
      <div style={{
        position: "absolute",
        inset: 0,
        backgroundImage: [
          /* Bright hero stars */
          "radial-gradient(2px 2px at 8% 6%, rgba(255,255,255,0.95) 0%, transparent 100%)",
          "radial-gradient(2.5px 2.5px at 62% 9%, rgba(255,255,255,0.90) 0%, transparent 100%)",
          "radial-gradient(2px 2px at 79% 4%, rgba(220,240,255,0.92) 0%, transparent 100%)",
          "radial-gradient(3px 3px at 85% 14%, rgba(255,255,255,0.88) 0%, transparent 100%)",
          "radial-gradient(2.5px 2.5px at 72% 19%, rgba(200,225,255,0.82) 0%, transparent 100%)",
          "radial-gradient(2px 2px at 59% 22%, rgba(255,255,255,0.80) 0%, transparent 100%)",
          "radial-gradient(2.5px 2.5px at 64% 15%, rgba(255,255,255,0.88) 0%, transparent 100%)",
          "radial-gradient(2px 2px at 54% 26%, rgba(220,240,255,0.75) 0%, transparent 100%)",
          "radial-gradient(2px 2px at 17% 14%, rgba(255,255,255,0.80) 0%, transparent 100%)",
          "radial-gradient(2.5px 2.5px at 30% 18%, rgba(255,255,255,0.75) 0%, transparent 100%)",
          /* Mid stars */
          "radial-gradient(1.5px 1.5px at 15% 32%, rgba(255,255,255,0.60) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 42% 42%, rgba(200,225,255,0.55) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 91% 33%, rgba(255,255,255,0.58) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 96% 52%, rgba(255,255,255,0.50) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 48% 68%, rgba(255,255,255,0.45) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 22% 55%, rgba(200,225,255,0.48) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 73% 72%, rgba(255,255,255,0.42) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 5% 78%, rgba(255,255,255,0.38) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 38% 88%, rgba(200,220,255,0.38) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 82% 88%, rgba(255,255,255,0.35) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 50% 12%, rgba(255,255,255,0.55) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 35% 35%, rgba(200,225,255,0.42) 0%, transparent 100%)",
          "radial-gradient(1.5px 1.5px at 76% 55%, rgba(255,255,255,0.40) 0%, transparent 100%)",
          /* Faint fill stars */
          "radial-gradient(1px 1px at 3% 47%, rgba(255,255,255,0.30) 0%, transparent 100%)",
          "radial-gradient(1px 1px at 67% 48%, rgba(255,255,255,0.28) 0%, transparent 100%)",
          "radial-gradient(1px 1px at 25% 72%, rgba(200,220,255,0.26) 0%, transparent 100%)",
          "radial-gradient(1px 1px at 88% 76%, rgba(255,255,255,0.25) 0%, transparent 100%)",
          "radial-gradient(1px 1px at 11% 90%, rgba(255,255,255,0.22) 0%, transparent 100%)",
          "radial-gradient(1px 1px at 55% 95%, rgba(255,255,255,0.20) 0%, transparent 100%)",
          "radial-gradient(1px 1px at 44% 80%, rgba(200,220,255,0.22) 0%, transparent 100%)",
          "radial-gradient(1px 1px at 93% 18%, rgba(255,255,255,0.28) 0%, transparent 100%)",
          "radial-gradient(1px 1px at 2% 28%, rgba(200,220,255,0.24) 0%, transparent 100%)",
          "radial-gradient(1px 1px at 57% 80%, rgba(255,255,255,0.20) 0%, transparent 100%)",
        ].join(", "),
      }} />

      {/* ── Subtle trading grid ── */}
      <div style={{
        position: "absolute",
        inset: 0,
        backgroundImage: [
          "linear-gradient(rgba(255,255,255,0.012) 1px, transparent 1px)",
          "linear-gradient(90deg, rgba(255,255,255,0.012) 1px, transparent 1px)",
        ].join(", "),
        backgroundSize: "80px 80px",
      }} />

      {/* ── Big Dipper constellation ── */}
      <svg
        viewBox="0 0 820 520"
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          width: "55vw",
          maxWidth: 820,
          height: "auto",
          opacity: 1,
        }}
      >
        <defs>
          <filter id="star-glow" x="-150%" y="-150%" width="400%" height="400%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="star-glow-lg" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Constellation lines */}
        <g stroke="rgba(140,210,240,0.22)" strokeWidth="1.2" fill="none" strokeLinecap="round">
          {/* Bowl: Dubhe → Merak → Phecda → Megrez → Dubhe */}
          <line x1="648" y1="72"  x2="622" y2="198" />
          <line x1="622" y1="198" x2="418" y2="208" />
          <line x1="418" y1="208" x2="432" y2="82"  />
          <line x1="432" y1="82"  x2="648" y2="72"  />
          {/* Handle: Megrez → Alioth → Mizar → Alkaid */}
          <line x1="432" y1="82"  x2="308" y2="112" />
          <line x1="308" y1="112" x2="188" y2="158" />
          <line x1="188" y1="158" x2="72"  y2="248" />
        </g>

        {/* Stars — named, double-layer for glow effect */}
        {/* Dubhe (α) — brightest */}
        <circle cx="648" cy="72"  r="6"   fill="rgba(200,230,255,0.18)" filter="url(#star-glow-lg)" />
        <circle cx="648" cy="72"  r="2.2" fill="rgba(255,255,255,0.95)" />

        {/* Merak (β) */}
        <circle cx="622" cy="198" r="5"   fill="rgba(180,220,255,0.15)" filter="url(#star-glow)" />
        <circle cx="622" cy="198" r="2.0" fill="rgba(255,255,255,0.90)" />

        {/* Phecda (γ) */}
        <circle cx="418" cy="208" r="5"   fill="rgba(180,220,255,0.14)" filter="url(#star-glow)" />
        <circle cx="418" cy="208" r="1.8" fill="rgba(255,255,255,0.88)" />

        {/* Megrez (δ) — faintest of the 7 */}
        <circle cx="432" cy="82"  r="3.5" fill="rgba(180,215,255,0.12)" filter="url(#star-glow)" />
        <circle cx="432" cy="82"  r="1.5" fill="rgba(255,255,255,0.78)" />

        {/* Alioth (ε) — brightest in handle */}
        <circle cx="308" cy="112" r="6.5" fill="rgba(200,235,255,0.20)" filter="url(#star-glow-lg)" />
        <circle cx="308" cy="112" r="2.2" fill="rgba(255,255,255,0.95)" />

        {/* Mizar (ζ) */}
        <circle cx="188" cy="158" r="5"   fill="rgba(180,220,255,0.15)" filter="url(#star-glow)" />
        <circle cx="188" cy="158" r="2.0" fill="rgba(255,255,255,0.90)" />

        {/* Alkaid (η) — tip of handle */}
        <circle cx="72"  cy="248" r="5.5" fill="rgba(195,228,255,0.18)" filter="url(#star-glow-lg)" />
        <circle cx="72"  cy="248" r="2.1" fill="rgba(255,255,255,0.92)" />

        {/* Extra background stars scattered around the constellation */}
        <circle cx="720" cy="160" r="1.4" fill="rgba(255,255,255,0.32)" />
        <circle cx="560" cy="310" r="1.1" fill="rgba(200,225,255,0.26)" />
        <circle cx="740" cy="300" r="1.2" fill="rgba(255,255,255,0.28)" />
        <circle cx="150" cy="80"  r="1.3" fill="rgba(220,238,255,0.30)" />
        <circle cx="500" cy="340" r="1.0" fill="rgba(255,255,255,0.24)" />
        <circle cx="680" cy="380" r="1.2" fill="rgba(200,225,255,0.24)" />
        <circle cx="330" cy="260" r="1.0" fill="rgba(255,255,255,0.22)" />
        <circle cx="100" cy="380" r="1.4" fill="rgba(220,238,255,0.26)" />
        <circle cx="760" cy="440" r="1.1" fill="rgba(255,255,255,0.22)" />
        <circle cx="220" cy="360" r="1.2" fill="rgba(200,222,255,0.24)" />
      </svg>
    </div>
  );
}
