import type { ReactNode } from "react";

import { OFFER } from "@/data/offer";

import rDashboard from "@assets/bdt_renders/dashboard.png";
import rTrack from "@assets/bdt_renders/track.png";
import rAi from "@assets/bdt_renders/ai.png";
import rRadar from "@assets/bdt_renders/radar.png";
import rDip from "@assets/bdt_renders/dipmeter.png";
import rAlerts from "@assets/bdt_renders/alerts.png";
import rBlitz from "@assets/bdt_renders/blitz.png";

/* =========================================================================
   BIG DIPPER — constellation mark (7 stars + bowl/handle lines)
   ========================================================================= */

export function BigDipper({
  className,
  lineColor = "rgba(140,210,240,0.30)",
  starColor = "#dff3ff",
  accent = "#22d3ee",
  animated = false,
}: {
  className?: string;
  lineColor?: string;
  starColor?: string;
  accent?: string;
  animated?: boolean;
}) {
  const stars: [number, number, number, string][] = [
    [648, 72, 6.5, accent],
    [622, 198, 5.5, starColor],
    [418, 208, 5, starColor],
    [432, 82, 5, starColor],
    [308, 112, 5.5, starColor],
    [188, 158, 4.5, starColor],
    [72, 248, 6, accent],
  ];
  return (
    <svg viewBox="0 0 820 320" className={className} aria-hidden>
      <defs>
        <filter id="bd-glow" x="-150%" y="-150%" width="400%" height="400%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g
        stroke={lineColor}
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
        className={animated ? "bd-line" : undefined}
      >
        <line x1="648" y1="72" x2="622" y2="198" />
        <line x1="622" y1="198" x2="418" y2="208" />
        <line x1="418" y1="208" x2="432" y2="82" />
        <line x1="432" y1="82" x2="648" y2="72" />
        <line x1="432" y1="82" x2="308" y2="112" />
        <line x1="308" y1="112" x2="188" y2="158" />
        <line x1="188" y1="158" x2="72" y2="248" />
      </g>
      <g filter="url(#bd-glow)">
        {stars.map(([cx, cy, r, fill], i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={r}
            fill={fill}
            className={animated ? "bd-star" : undefined}
            style={animated ? { animationDelay: `${0.6 + i * 0.18}s` } : undefined}
          />
        ))}
      </g>
    </svg>
  );
}

/* =========================================================================
   STARFIELD — deep-space background (absolute, scales inside /allslides)
   ========================================================================= */

export function Starfield() {
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none">
      <div
        className="absolute inset-0"
        style={{
          background: [
            "radial-gradient(ellipse 70vw 50vh at 80% 10%, rgba(18,55,140,0.16) 0%, transparent 70%)",
            "radial-gradient(ellipse 50vw 40vh at 15% 88%, rgba(60,18,110,0.12) 0%, transparent 70%)",
            "radial-gradient(ellipse 40vw 30vh at 55% 0%, rgba(0,180,210,0.06) 0%, transparent 70%)",
            "radial-gradient(ellipse 30vw 25vh at 95% 65%, rgba(20,80,160,0.08) 0%, transparent 70%)",
          ].join(", "),
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: [
            "radial-gradient(2px 2px at 8% 6%, rgba(255,255,255,0.95) 0%, transparent 100%)",
            "radial-gradient(2.5px 2.5px at 62% 9%, rgba(255,255,255,0.90) 0%, transparent 100%)",
            "radial-gradient(2px 2px at 79% 4%, rgba(220,240,255,0.92) 0%, transparent 100%)",
            "radial-gradient(3px 3px at 85% 14%, rgba(255,255,255,0.88) 0%, transparent 100%)",
            "radial-gradient(2.5px 2.5px at 72% 19%, rgba(200,225,255,0.82) 0%, transparent 100%)",
            "radial-gradient(2px 2px at 17% 14%, rgba(255,255,255,0.80) 0%, transparent 100%)",
            "radial-gradient(2.5px 2.5px at 30% 18%, rgba(255,255,255,0.75) 0%, transparent 100%)",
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
            "radial-gradient(1px 1px at 3% 47%, rgba(255,255,255,0.30) 0%, transparent 100%)",
            "radial-gradient(1px 1px at 67% 48%, rgba(255,255,255,0.28) 0%, transparent 100%)",
            "radial-gradient(1px 1px at 25% 72%, rgba(200,220,255,0.26) 0%, transparent 100%)",
            "radial-gradient(1px 1px at 88% 76%, rgba(255,255,255,0.25) 0%, transparent 100%)",
            "radial-gradient(1px 1px at 11% 90%, rgba(255,255,255,0.22) 0%, transparent 100%)",
            "radial-gradient(1px 1px at 55% 95%, rgba(255,255,255,0.20) 0%, transparent 100%)",
            "radial-gradient(1px 1px at 93% 18%, rgba(255,255,255,0.28) 0%, transparent 100%)",
          ].join(", "),
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: [
            "linear-gradient(rgba(255,255,255,0.015) 1px, transparent 1px)",
            "linear-gradient(90deg, rgba(255,255,255,0.015) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize: "4vw 4vw",
        }}
      />
    </div>
  );
}

/* =========================================================================
   SLIDE SHELL
   ========================================================================= */

export function Slide({
  children,
  className = "",
  pad = true,
  showDipper = true,
  showCamera = false,
  showClaim = false,
}: {
  children: ReactNode;
  className?: string;
  pad?: boolean;
  showDipper?: boolean;
  showCamera?: boolean;
  showClaim?: boolean;
}) {
  return (
    <div className="relative w-screen h-screen overflow-hidden bg-bg text-text font-body">
      <Starfield />
      {showDipper && (
        <BigDipper className="absolute bottom-[5vh] left-[4vw] w-[30vw] opacity-[0.16]" />
      )}
      {showCamera && <CameraReserve />}
      {showClaim && <ClaimReminder />}
      <div
        className={`relative z-10 w-full h-full flex flex-col justify-center ${
          pad ? "px-[7vw] pt-[17vh] pb-[9vh]" : ""
        } ${className}`}
      >
        {children}
      </div>
    </div>
  );
}

/* =========================================================================
   CAMERA RESERVE — keeps the top-right corner clear for the presenter's cam
   ========================================================================= */

export function CameraReserve() {
  return (
    <div
      aria-hidden
      className="absolute top-[4vh] right-[3vw] z-20 w-[19vw] aspect-video rounded-2xl border border-dashed border-primary/30 flex items-center justify-center pointer-events-none"
      style={{ background: "rgba(34,211,238,0.03)" }}
    >
      <span className="font-mono text-[0.95vw] tracking-[0.3em] text-primary/35 uppercase">
        ● You · Live
      </span>
    </div>
  );
}

/* =========================================================================
   CLAIM REMINDER — persistent "go here / the link is in the chat" cue shown
   on every slide AFTER the link drop. Anchored TOP-LEFT so it stays clear of
   the presenter's camera (top-right). No phone number — Ben points to chat.
   ========================================================================= */

export function ClaimReminder() {
  return (
    <div
      className="absolute top-[3.5vh] left-[3vw] z-30 max-w-[62vw] rounded-2xl border border-primary/30 bg-bg/70 px-[1.8vw] py-[1.2vh] text-left backdrop-blur-sm"
      style={{ boxShadow: "0 0 40px rgba(34,211,238,0.15)" }}
    >
      <div className="flex items-baseline gap-[0.8vw]">
        <span className="shrink-0 font-mono text-[0.9vw] font-bold tracking-[0.3em] text-muted uppercase">
          Go to
        </span>
        <span className="font-display font-black text-[1.5vw] tracking-tight text-primary break-all">
          {OFFER.url}
        </span>
      </div>
      <div className="mt-[0.5vh] flex items-center gap-[0.7vw] text-[1.05vw] text-muted">
        <span className="relative flex h-[0.8vw] w-[0.8vw]">
          <span className="absolute inline-flex h-full w-full rounded-full bg-primary/60 animate-ping" />
          <span className="relative inline-flex h-[0.8vw] w-[0.8vw] rounded-full bg-primary" />
        </span>
        <span>
          or click the link in the chat now{" "}
          <span className="font-semibold text-primary">→</span>
        </span>
      </div>
    </div>
  );
}

/* =========================================================================
   DEVICE FRAME — wraps a real product screenshot in a device bezel
   ========================================================================= */

function ScreenGloss() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-[6]"
      style={{
        background:
          "linear-gradient(118deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.07) 11%, rgba(255,255,255,0) 32%, rgba(255,255,255,0) 84%, rgba(0,0,0,0.22) 100%)",
      }}
    />
  );
}

export function DeviceFrame({
  src,
  kind = "browser",
  alt = "",
  className = "",
}: {
  src: string;
  kind?: "browser" | "laptop" | "phone" | "tablet" | "desktop" | "plain";
  alt?: string;
  className?: string;
}) {
  const glow = {
    boxShadow:
      "0 0 55px rgba(34,211,238,0.22), inset 0 1px 0 rgba(255,255,255,0.24), inset 0 -2px 6px rgba(0,0,0,0.45)",
  };
  const metal = "bg-gradient-to-b from-[#3b4a6b] via-[#1b2336] to-[#090e16]";

  if (kind === "plain") {
    return (
      <div
        className={`relative mx-auto w-full rounded-[0.8vw] overflow-hidden border border-primary/30 bg-[#0b1320] ${className}`}
        style={glow}
      >
        <img src={src} alt={alt} className="block w-full h-auto" />
        <ScreenGloss />
      </div>
    );
  }

  if (kind === "phone") {
    return (
      <div className={`relative mx-auto w-full max-w-[18vw] ${className}`}>
        {/* side buttons */}
        <div className="absolute -left-[0.3vw] top-[20%] h-[6%] w-[0.3vw] rounded-l-[0.2vw] bg-[#2a3450]" />
        <div className="absolute -left-[0.3vw] top-[30%] h-[9%] w-[0.3vw] rounded-l-[0.2vw] bg-[#2a3450]" />
        <div className="absolute -right-[0.3vw] top-[26%] h-[11%] w-[0.3vw] rounded-r-[0.2vw] bg-[#2a3450]" />
        <div
          className={`rounded-[2.6vw] p-[0.45vw] ${metal} ring-1 ring-white/10`}
          style={glow}
        >
          <div className="relative rounded-[2.2vw] overflow-hidden bg-black ring-1 ring-black/60">
            {/* dynamic island */}
            <div className="absolute top-[1vw] left-1/2 -translate-x-1/2 h-[1.1vw] w-[5vw] rounded-full bg-black z-10 ring-1 ring-white/10" />
            <img src={src} alt={alt} className="block w-full h-auto" />
            <ScreenGloss />
          </div>
        </div>
      </div>
    );
  }

  if (kind === "tablet") {
    return (
      <div
        className={`relative mx-auto w-full max-w-[30vw] rounded-[1.5vw] p-[0.6vw] ${metal} ring-1 ring-white/10 ${className}`}
        style={glow}
      >
        {/* front camera */}
        <div className="absolute top-[0.95vw] left-1/2 -translate-x-1/2 h-[0.3vw] w-[0.3vw] rounded-full bg-white/30 z-10" />
        <div className="relative rounded-[1vw] overflow-hidden bg-black ring-1 ring-black/60">
          <img src={src} alt={alt} className="block w-full h-auto" />
          <ScreenGloss />
        </div>
      </div>
    );
  }

  if (kind === "laptop") {
    return (
      <div className={`mx-auto w-full ${className}`}>
        <div
          className={`relative rounded-[0.9vw] p-[0.4vw] pt-[0.7vw] ${metal} ring-1 ring-white/10`}
          style={glow}
        >
          {/* webcam */}
          <div className="absolute top-[0.25vw] left-1/2 -translate-x-1/2 h-[0.25vw] w-[0.25vw] rounded-full bg-white/25 z-10" />
          <div className="relative rounded-[0.45vw] overflow-hidden bg-black ring-1 ring-black/60">
            <img src={src} alt={alt} className="block w-full h-auto" />
            <ScreenGloss />
          </div>
        </div>
        {/* base / deck */}
        <div className="relative mx-auto h-[1.2vw] w-[118%] -ml-[9%] rounded-b-[1vw] bg-gradient-to-b from-[#39455f] to-[#0b1119] ring-1 ring-white/10">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 h-[0.45vw] w-[16%] rounded-b-[0.5vw] bg-[#070b12]" />
        </div>
      </div>
    );
  }

  if (kind === "desktop") {
    return (
      <div className={`mx-auto w-full ${className}`}>
        <div
          className={`relative rounded-[0.9vw] p-[0.5vw] pb-[1.8vw] ${metal} ring-1 ring-white/10`}
          style={glow}
        >
          <div className="relative rounded-[0.4vw] overflow-hidden bg-black ring-1 ring-black/60">
            <img src={src} alt={alt} className="block w-full h-auto" />
            <ScreenGloss />
          </div>
          {/* chin brand dot */}
          <div className="absolute bottom-[0.65vw] left-1/2 -translate-x-1/2 h-[0.45vw] w-[0.45vw] rounded-full bg-primary/70" />
        </div>
        {/* neck */}
        <div className="mx-auto h-[2.4vw] w-[8%] bg-gradient-to-b from-[#39455f] to-[#161d2b]" />
        {/* foot */}
        <div className="mx-auto h-[0.9vw] w-[28%] rounded-[0.7vw] bg-gradient-to-b from-[#39455f] to-[#0b1119] ring-1 ring-white/10" />
      </div>
    );
  }

  // browser
  return (
    <div
      className={`mx-auto w-full rounded-[0.8vw] overflow-hidden border border-primary/30 bg-[#0b1320] ${className}`}
      style={glow}
    >
      <div className="flex items-center gap-[0.6vw] px-[1vw] h-[2.2vw] bg-[#0e1626] border-b border-white/5">
        <span className="h-[0.7vw] w-[0.7vw] rounded-full bg-[#ff5f57]" />
        <span className="h-[0.7vw] w-[0.7vw] rounded-full bg-[#febc2e]" />
        <span className="h-[0.7vw] w-[0.7vw] rounded-full bg-[#28c840]" />
        <div className="ml-[1vw] h-[1.1vw] flex-1 max-w-[55%] rounded-full bg-white/5" />
      </div>
      <div className="relative">
        <img src={src} alt={alt} className="block w-full h-auto" />
        <ScreenGloss />
      </div>
    </div>
  );
}

/* =========================================================================
   SPLIT FEATURE — text on the left, framed product shot on the right
   ========================================================================= */

export function SplitFeature({
  title,
  sub,
  check = true,
  kicker,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  check?: boolean;
  kicker?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex-1 grid grid-cols-[1fr_1.15fr] gap-[3.5vw] items-center">
      <div className="flex items-start gap-[1.6vw]">
        {check && (
          <span className="font-display font-black text-[4.2vw] leading-[0.9] text-primary">✓</span>
        )}
        <div>
          {kicker && (
            <div className="font-mono text-[1.4vw] font-bold tracking-[0.3em] text-accent mb-[1.5vh]">
              {kicker}
            </div>
          )}
          <h1 className="font-display font-black text-[3.6vw] leading-[1.07] tracking-tight text-text [text-wrap:balance]">
            {title}
          </h1>
          {sub && (
            <div className="mt-[2.2vh] text-[1.9vw] text-muted [text-wrap:pretty]">{sub}</div>
          )}
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/* =========================================================================
   PRODUCT RENDER — premium pre-framed device mockup (transparent PNG) on a
   soft teal glow with a grounding shadow. Use for the BDT device renders that
   already include their own device frame (no DeviceFrame wrapper).
   ========================================================================= */

export function ProductRender({
  src,
  alt = "",
  className = "",
  glow = 0.22,
}: {
  src: string;
  alt?: string;
  className?: string;
  glow?: number;
}) {
  return (
    <div className={`relative mx-auto ${className}`}>
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{
          background: `radial-gradient(ellipse 62% 58% at 50% 46%, rgba(34,211,238,${glow}), transparent 70%)`,
        }}
      />
      <img
        src={src}
        alt={alt}
        className="block w-full h-auto"
        style={{ filter: "drop-shadow(0 20px 30px rgba(0,0,0,0.5))" }}
      />
    </div>
  );
}

/* =========================================================================
   DEVICE STACK HERO — "everything you get" composite of all real screenshots
   in realistic devices, fanned out (desktop center, laptops, tablets, phones).
   EFC "Income Machine" style. Optional FREE ACCESS badge.
   ========================================================================= */

export function DeviceStackHero({
  freeAccess = false,
  className = "",
}: {
  freeAccess?: boolean;
  className?: string;
}) {
  const ground = (d: number) => ({
    filter: `drop-shadow(0 ${d}px ${Math.round(d * 1.15)}px rgba(0,0,0,0.55))`,
  });
  return (
    <div className={`relative mx-auto w-full max-w-[90vw] aspect-[16/8] ${className}`}>
      {/* layered premium backdrop: key light + ambient + vignette */}
      <div
        className="absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse 36% 30% at 50% 32%, rgba(34,211,238,0.30), transparent 72%), radial-gradient(ellipse 74% 68% at 50% 50%, rgba(34,211,238,0.10), transparent 76%), radial-gradient(ellipse 130% 95% at 50% 52%, transparent 54%, rgba(2,6,16,0.6) 100%)",
        }}
      />
      {/* on-brand Big Dipper woven behind the devices */}
      <BigDipper className="absolute left-1/2 top-[2%] -translate-x-1/2 w-[60%] opacity-[0.16] -z-[5]" />

      {/* soft floor under the whole stack to ground it */}
      <div
        aria-hidden
        className="absolute left-1/2 -translate-x-1/2 bottom-[3%] w-[62%] h-[7%] -z-[4] rounded-[50%] blur-[1.3vw]"
        style={{ background: "rgba(0,0,0,0.5)" }}
      />

      {/* center desktop monitor — the Big Dipper Dashboard */}
      <img
        src={rDashboard}
        alt="Big Dipper Dashboard"
        className="absolute left-1/2 -translate-x-1/2 top-[-7%] w-[47%] z-20"
        style={ground(24)}
      />

      {/* flanking — laptop (track record) + landscape tablet (AI) */}
      <img
        src={rTrack}
        alt="Live track record"
        className="absolute left-0 top-[15%] w-[36%] z-30"
        style={ground(20)}
      />
      <img
        src={rAi}
        alt="Big Dipper Summary"
        className="absolute right-0 top-[15%] w-[36%] z-30"
        style={ground(20)}
      />

      {/* front tablets */}
      <img
        src={rRadar}
        alt="Sector Radar"
        className="absolute left-[13%] top-[28%] w-[27%] z-40"
        style={ground(18)}
      />
      <img
        src={rDip}
        alt="The Dip meter"
        className="absolute right-[13%] top-[28%] w-[27%] z-40"
        style={ground(18)}
      />

      {/* outer phones */}
      <img
        src={rAlerts}
        alt="Fast-Action Alerts"
        className="absolute left-[-3%] top-[37%] w-[24%] z-50"
        style={ground(16)}
      />
      <img
        src={rBlitz}
        alt="Blitz options play"
        className="absolute right-[-3%] top-[37%] w-[24%] z-50"
        style={ground(16)}
      />

      {/* FREE ACCESS badge (EFC style) */}
      {freeAccess && (
        <div className="absolute -top-[3%] left-[1%] z-[60] -rotate-[9deg]">
          <div
            className="rounded-[1vw] bg-gradient-to-br from-primary to-accent px-[2vw] py-[1.2vh] font-display font-black text-[2.4vw] leading-none text-bg ring-2 ring-white/30"
            style={{ boxShadow: "0 12px 40px rgba(0,0,0,0.5), 0 0 50px rgba(34,211,238,0.6)" }}
          >
            FREE 30 DAYS!
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   LIVE CHAT CUE — a clean "the chat is live" nod (no scripted messages).
   Ben reads the real audience chat out loud live, so we never fake messages.
   ========================================================================= */

export function LiveChatCue({ label = "LIVE CHAT" }: { label?: string }) {
  return (
    <div
      className="inline-flex items-center gap-[1vw] rounded-full border border-primary/30 bg-primary/[0.06] px-[2.2vw] py-[1.4vh]"
      style={{ boxShadow: "0 0 40px rgba(34,211,238,0.12)" }}
    >
      <span className="relative flex h-[1.1vw] w-[1.1vw]">
        <span className="absolute inline-flex h-full w-full rounded-full bg-primary/60 animate-ping" />
        <span className="relative inline-flex h-[1.1vw] w-[1.1vw] rounded-full bg-primary" />
      </span>
      <span className="font-mono text-[1.4vw] font-bold tracking-[0.3em] text-primary">{label}</span>
    </div>
  );
}

/* =========================================================================
   OFFER SUMMARY — Income-Machine-style "here's the deal" panel.
   Special offer / regular price / today-only, plus the claim URL. Pulls every
   figure from OFFER (single source of truth). Used on the first link drop and
   the very last slide so the deal is crystal clear at both moments.
   ========================================================================= */

export function OfferSummary({
  eyebrow = "HERE'S THE DEAL",
  headline,
  showHero = true,
  showUrl = true,
  urlNote = "Your free link is seconds away — keep watching.",
}: {
  eyebrow?: string;
  headline: ReactNode;
  showHero?: boolean;
  showUrl?: boolean;
  urlNote?: string;
}) {
  return (
    <div
      className={`w-full mx-auto grid ${
        showHero ? "grid-cols-[1.05fr_1fr] gap-[3vw]" : "grid-cols-1 max-w-[60vw]"
      } items-center`}
    >
      {showHero && (
        <div className="relative">
          <DeviceStackHero freeAccess />
        </div>
      )}

      <div className={showHero ? "" : "text-center"}>
        <div className="font-mono text-[1.2vw] font-bold tracking-[0.4em] uppercase text-accent">
          {eyebrow}
        </div>
        <h1
          className="mt-[1.5vh] font-display font-black text-[3.4vw] leading-[1.0] tracking-tight text-text [text-wrap:balance]"
          style={{ textShadow: "0 0 50px rgba(34,211,238,0.3)" }}
        >
          {headline}
        </h1>

        <div className="mt-[4vh] flex flex-col gap-[1.8vh]">
          {/* Special offer — FREE */}
          <div className="flex items-baseline justify-between gap-[2vw] border-b border-white/10 pb-[1.6vh]">
            <span className="font-mono text-[1.4vw] tracking-[0.12em] uppercase text-muted">
              Special Offer
            </span>
            <span className="font-display font-black text-[2.6vw] leading-none text-primary">
              {OFFER.freeLabel} <span className="text-[1.4vw] font-bold text-muted">{OFFER.trialDays}-day access</span>
            </span>
          </div>
          {/* Regular price — the anchor */}
          <div className="flex items-baseline justify-between gap-[2vw] border-b border-white/10 pb-[1.6vh]">
            <span className="font-mono text-[1.4vw] tracking-[0.12em] uppercase text-muted">
              Regular Price
            </span>
            <span className="font-display font-black text-[2.2vw] leading-none text-muted line-through decoration-[#f59e0b]/70">
              {OFFER.annualRate}/yr
            </span>
          </div>
          {/* Today only — the deal */}
          <div className="flex items-baseline justify-between gap-[2vw]">
            <span className="font-mono text-[1.4vw] tracking-[0.12em] uppercase text-muted">
              Lock In Today
            </span>
            <span className="font-display font-black text-[2.6vw] leading-none text-[#22c55e]">
              {OFFER.twoYearPrice}{" "}
              <span className="text-[1.4vw] font-bold text-muted">/ {OFFER.twoYearLabel}</span>
            </span>
          </div>
        </div>

        {showUrl ? (
          <div
            className={`mt-[4vh] inline-flex items-center gap-[1vw] rounded-2xl border border-primary/50 bg-primary/[0.08] px-[2.4vw] py-[1.8vh] ${
              showHero ? "" : "mx-auto"
            }`}
            style={{ boxShadow: "0 0 50px rgba(34,211,238,0.18)" }}
          >
            <span className="font-mono text-[1.3vw] tracking-[0.2em] uppercase text-muted">
              Go to
            </span>
            <span className="font-mono font-black text-[1.9vw] tracking-[0.06em] text-primary">
              {OFFER.url}
            </span>
          </div>
        ) : (
          <div
            className={`mt-[4vh] inline-flex items-center gap-[0.9vw] rounded-full border border-accent/40 bg-accent/[0.08] px-[2vw] py-[1.4vh] ${
              showHero ? "" : "mx-auto"
            }`}
          >
            <span className="h-[0.9vw] w-[0.9vw] rounded-full bg-accent animate-pulse" />
            <span className="font-mono text-[1.3vw] font-bold tracking-[0.2em] uppercase text-accent">
              {urlNote}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================================
   KICKER — mono section eyebrow
   ========================================================================= */

export function Kicker({
  children,
  color = "text-primary",
}: {
  children: ReactNode;
  color?: string;
}) {
  return (
    <div
      className={`font-mono text-[1.5vw] font-bold tracking-[0.35em] uppercase ${color} flex items-center gap-[1vw]`}
    >
      <span className="inline-block w-[3vw] h-[2px] bg-primary/70" />
      {children}
    </div>
  );
}

/* =========================================================================
   PLACEHOLDER CHIP — amber "Ben to fill" marker
   ========================================================================= */

export function Fill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md border border-accent/50 bg-accent/10 px-[1.2vw] py-[0.4vh] font-mono text-[0.85em] font-semibold text-accent">
      {children}
    </span>
  );
}

/* =========================================================================
   DIP GAUGE — fuel-gauge meter (NO DIP -> DEEP DIP)
   ========================================================================= */

const DIP_ZONES = [
  { label: "NO DIP", hex: "#8da2be" },
  { label: "EASING", hex: "#eab308" },
  { label: "DIPPING", hex: "#f59e0b" },
  { label: "DIP ZONE", hex: "#22c55e" },
  { label: "DEEP DIP", hex: "#22d3ee" },
];

export function DipGauge({
  level = 92,
  activeIndex = 4,
  showZones = true,
}: {
  level?: number;
  activeIndex?: number;
  showZones?: boolean;
}) {
  const zone = DIP_ZONES[activeIndex] ?? DIP_ZONES[4];
  return (
    <div className="w-full">
      <div className="flex items-end justify-between mb-[2vh]">
        <div className="font-mono text-[1.4vw] tracking-[0.3em] text-muted">THE DIP</div>
        <div
          className="font-mono font-black text-[3.4vw] tracking-tight leading-none"
          style={{ color: zone.hex }}
        >
          {zone.label}
        </div>
      </div>
      <div className="relative h-[3.4vh] w-full rounded-full overflow-hidden bg-card border border-white/10">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            background:
              "linear-gradient(90deg, #8da2be 0%, #eab308 35%, #f59e0b 55%, #22c55e 78%, #22d3ee 100%)",
          }}
        />
        <div
          className="relative h-full rounded-full"
          style={{
            width: `${Math.min(100, Math.max(5, level))}%`,
            background: `linear-gradient(90deg, ${zone.hex}66, ${zone.hex})`,
            boxShadow: `0 0 24px ${zone.hex}aa`,
          }}
        />
      </div>
      {showZones && (
        <div className="mt-[1.6vh] grid grid-cols-5 gap-[0.8vw]">
          <div className={`font-mono text-[1.05vw] tracking-widest text-center ${activeIndex === 0 ? "" : "opacity-40"}`} style={{ color: activeIndex === 0 ? DIP_ZONES[0].hex : "#8da2be" }}>NO DIP</div>
          <div className={`font-mono text-[1.05vw] tracking-widest text-center ${activeIndex === 1 ? "" : "opacity-40"}`} style={{ color: activeIndex === 1 ? DIP_ZONES[1].hex : "#8da2be" }}>EASING</div>
          <div className={`font-mono text-[1.05vw] tracking-widest text-center ${activeIndex === 2 ? "" : "opacity-40"}`} style={{ color: activeIndex === 2 ? DIP_ZONES[2].hex : "#8da2be" }}>DIPPING</div>
          <div className={`font-mono text-[1.05vw] tracking-widest text-center ${activeIndex === 3 ? "" : "opacity-40"}`} style={{ color: activeIndex === 3 ? DIP_ZONES[3].hex : "#8da2be" }}>DIP ZONE</div>
          <div className={`font-mono text-[1.05vw] tracking-widest text-center ${activeIndex === 4 ? "" : "opacity-40"}`} style={{ color: activeIndex === 4 ? DIP_ZONES[4].hex : "#8da2be" }}>DEEP DIP</div>
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   PROOF CHART — stylized SVG price action
   variants: crash | dip | knife | recovery | snapback
   ========================================================================= */

export function ProofChart({
  variant = "snapback",
  className = "",
}: {
  variant?: "crash" | "dip" | "knife" | "recovery" | "snapback";
  className?: string;
}) {
  const paths: Record<string, { d: string; stroke: string; fill: string; marker?: [number, number]; target?: [number, number] }> = {
    crash: {
      d: "M0,40 L60,52 L120,48 L180,70 L240,110 L300,150 L360,210 L420,250",
      stroke: "#ef4444",
      fill: "rgba(239,68,68,0.12)",
    },
    dip: {
      d: "M0,60 L70,80 L140,90 L210,140 L300,185 L380,205 L420,210",
      stroke: "#f59e0b",
      fill: "rgba(245,158,11,0.10)",
    },
    knife: {
      d: "M0,55 L70,90 L150,150 L220,205 L300,250 L380,285 L420,295",
      stroke: "#ef4444",
      fill: "rgba(239,68,68,0.12)",
    },
    recovery: {
      d: "M0,70 L70,130 L150,205 L210,235 L270,180 L340,110 L420,55",
      stroke: "#22d3ee",
      fill: "rgba(34,211,238,0.12)",
    },
    snapback: {
      d: "M0,70 L60,120 L130,190 L190,225 L250,165 L330,95 L420,55",
      stroke: "#22d3ee",
      fill: "rgba(34,211,238,0.12)",
      marker: [190, 225],
      target: [420, 55],
    },
  };
  const p = paths[variant];
  return (
    <svg viewBox="0 0 420 320" className={className} preserveAspectRatio="none">
      <path d={`${p.d} L420,320 L0,320 Z`} fill={p.fill} stroke="none" />
      <path d={p.d} fill="none" stroke={p.stroke} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      {p.marker && (
        <g>
          <circle cx={p.marker[0]} cy={p.marker[1]} r="9" fill="#22d3ee" />
          <circle cx={p.marker[0]} cy={p.marker[1]} r="16" fill="none" stroke="#22d3ee" strokeWidth="2" opacity="0.5" />
        </g>
      )}
      {p.target && <circle cx={p.target[0]} cy={p.target[1]} r="8" fill="#22c55e" />}
    </svg>
  );
}

/* =========================================================================
   STAT — hero number
   ========================================================================= */

export function StatBig({
  value,
  unit,
  label,
  color = "#22d3ee",
}: {
  value: string;
  unit?: string;
  label?: string;
  color?: string;
}) {
  return (
    <div className="flex flex-col">
      <div className="flex items-baseline gap-[1vw]">
        <span className="font-mono font-black leading-none tracking-tighter text-[15vw]" style={{ color }}>
          {value}
        </span>
        {unit && (
          <span className="font-mono font-black text-[5vw] leading-none" style={{ color }}>
            {unit}
          </span>
        )}
      </div>
      {label && (
        <div className="mt-[2vh] font-mono text-[1.7vw] tracking-[0.25em] uppercase text-muted">
          {label}
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   TIER BADGES
   ========================================================================= */

export function TierRow() {
  return (
    <div className="flex items-center gap-[1.4vw]">
      <TierBadge name="COILED" hex="#8da2be" />
      <span className="text-muted/50 text-[2vw]">→</span>
      <TierBadge name="SNAP" hex="#eab308" />
      <span className="text-muted/50 text-[2vw]">→</span>
      <TierBadge name="LOCK" hex="#f59e0b" />
      <span className="text-muted/50 text-[2vw]">→</span>
      <TierBadge name="PRIME" hex="#22c55e" />
      <span className="text-muted/50 text-[2vw]">→</span>
      <TierBadge name="APEX" hex="#22d3ee" />
    </div>
  );
}

export function TierBadge({ name, hex }: { name: string; hex: string }) {
  return (
    <span
      className="rounded-lg px-[1.6vw] py-[1vh] font-mono text-[1.5vw] font-bold tracking-widest"
      style={{ color: hex, border: `1px solid ${hex}66`, background: `${hex}1a` }}
    >
      {name}
    </span>
  );
}

/* =========================================================================
   SIGNAL CARD — Big / Little Dipper / Alert
   ========================================================================= */

export function SignalCard({
  kind = "big",
  ticker,
  children,
}: {
  kind?: "big" | "little" | "alert";
  ticker?: string;
  children?: ReactNode;
}) {
  const conf = {
    big: { hex: "#22d3ee", tag: "BIG DIPPER" },
    little: { hex: "#8b5cf6", tag: "LITTLE DIPPER · VIP" },
    alert: { hex: "#f59e0b", tag: "FAST-ACTION ALERT" },
  }[kind];
  return (
    <div
      className="rounded-2xl bg-card p-[3vh] w-full"
      style={{ border: `1px solid ${conf.hex}55`, boxShadow: `0 0 40px ${conf.hex}22` }}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[1.3vw] font-bold tracking-[0.25em]" style={{ color: conf.hex }}>
          {conf.tag}
        </span>
        <span className="w-[1.4vw] h-[1.4vw] rounded-full" style={{ background: conf.hex, boxShadow: `0 0 18px ${conf.hex}` }} />
      </div>
      {ticker && (
        <div className="mt-[1.5vh] font-mono font-black text-[5vw] leading-none text-text">{ticker}</div>
      )}
      {children}
    </div>
  );
}

/* =========================================================================
   CANDLE CHART — dashboard-style dip → snapback with entry/stop/target
   ========================================================================= */

function mulberry32(seed: number) {
  let a = seed >>> 0 || 1;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFrom(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function DipChart({
  seed = "BDT",
  className = "",
  win = true,
}: {
  seed?: string;
  className?: string;
  win?: boolean;
}) {
  const n = 50;
  const rnd = mulberry32(seedFrom(seed));

  // Per-ticker shape params — every chart reads uniquely, not stamped.
  const dipAt = 0.34 + rnd() * 0.24; // where the bottom lands
  const dipDepth = 15 + rnd() * 15; // how far it falls
  const preDrift = (rnd() - 0.5) * 7; // slope before the dip
  const targetGain = 3 + rnd() * 8; // how far past start it recovers
  const recovEase = 1.4 + rnd() * 0.9; // snap-back curvature
  const fallEase = 1.1 + rnd() * 0.6; // descent curvature
  const wiggle = 0.5 + rnd() * 1.0; // intrabar noise

  const base = 100;
  const dipIdx = Math.max(7, Math.round(dipAt * (n - 1)));
  const bottom = base - dipDepth;
  const target = win ? base + targetGain : bottom + dipDepth * 0.2;

  const prices: number[] = [];
  for (let i = 0; i < n; i++) {
    let v: number;
    if (i <= dipIdx) {
      const f = i / dipIdx;
      v = base + preDrift * (1 - f) - dipDepth * Math.pow(f, fallEase);
    } else {
      const f = (i - dipIdx) / (n - 1 - dipIdx);
      const ease = 1 - Math.pow(1 - f, recovEase);
      v = bottom + (target - bottom) * ease;
    }
    const edge = Math.min(i, n - 1 - i) / 5;
    v += (rnd() - 0.5) * wiggle * Math.min(1, edge);
    prices.push(v);
  }

  const pmin = Math.min(...prices);
  const pmax = Math.max(...prices);
  const entryIdx = prices.indexOf(pmin);
  const entry = pmin;
  const span = pmax - pmin || 1;
  // Proprietary "Dip" oscillator: fills toward DEEP DIP as price falls, empties on recovery.
  const dipOsc = prices.map((p) => (pmax - p) / span);

  const W = 600;
  const H = 268;
  const padX = 14;
  const pTop = 6;
  const pBot = 150; // price panel bottom
  const dTop = 196; // dip panel top
  const dBot = 256; // dip panel bottom

  const vMin = pmin;
  const vMax = Math.max(pmax, target);
  const xx = (i: number) => padX + (i * (W - 2 * padX)) / (n - 1);
  const py = (v: number) => pTop + (pBot - pTop) * (1 - (v - vMin) / (vMax - vMin));
  const dy = (v: number) => dBot - (dBot - dTop) * v;

  const linePts = prices.map((p, i) => `${xx(i)},${py(p)}`).join(" ");
  const areaPath =
    `M ${xx(0)},${py(prices[0])} ` +
    prices.map((p, i) => `L ${xx(i)},${py(p)}`).join(" ") +
    ` L ${xx(n - 1)},${pBot} L ${xx(0)},${pBot} Z`;
  const dipPts = dipOsc.map((d, i) => `${xx(i)},${dy(d)}`).join(" ");

  const hlines = [
    { v: target, color: "#22c55e", label: "TARGET" },
    { v: entry, color: "#22d3ee", label: "ENTRY" },
  ];

  const gid = `dipgrad-${seedFrom(seed)}`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} style={{ width: "100%", height: "auto", display: "block" }} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* entry guide tying price bottom to the dip peak */}
      <line x1={xx(entryIdx)} x2={xx(entryIdx)} y1={pTop} y2={dBot} stroke="#22d3ee" strokeWidth={1} strokeDasharray="3 5" opacity={0.32} />

      {/* PRICE PANEL */}
      <path d={areaPath} fill={`url(#${gid})`} />
      {hlines.map((ln, i) => {
        const ly = py(ln.v) - 4 < pTop + 11 ? py(ln.v) + 12 : py(ln.v) - 4;
        return (
          <g key={i}>
            <line x1={padX} x2={W - padX} y1={py(ln.v)} y2={py(ln.v)} stroke={ln.color} strokeWidth={1} strokeDasharray="5 4" opacity={0.55} />
            <text x={W - padX - 2} y={ly} textAnchor="end" fontSize={11} fontFamily="monospace" fontWeight={700} fill={ln.color} opacity={0.95}>
              {ln.label}
            </text>
          </g>
        );
      })}
      <polyline points={linePts} fill="none" stroke="#e8eef7" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={xx(entryIdx)} cy={py(entry)} r={5} fill="#22d3ee" stroke="#081019" strokeWidth={2} />
      <circle cx={xx(n - 1)} cy={py(target)} r={5} fill="#22c55e" stroke="#081019" strokeWidth={2} />

      {/* DIP PANEL — the proprietary indicator, the hero */}
      <text x={padX} y={dTop - 7} fontSize={10} fontFamily="monospace" fontWeight={700} fill="#7c8aa0" letterSpacing="2">THE DIP</text>
      <rect x={padX} y={dTop} width={W - 2 * padX} height={dBot - dTop} fill="#0b1320" opacity={0.55} rx={6} />
      <rect x={padX} y={dy(1)} width={W - 2 * padX} height={dy(0.82) - dy(1)} fill="#22d3ee" opacity={0.16} />
      <rect x={padX} y={dy(0.82)} width={W - 2 * padX} height={dy(0.6) - dy(0.82)} fill="#22c55e" opacity={0.12} />
      <text x={W - padX - 6} y={dy(0.91) + 3} textAnchor="end" fontSize={9} fontFamily="monospace" fontWeight={700} fill="#22d3ee" opacity={0.9} letterSpacing="1">DEEP DIP</text>
      <text x={W - padX - 6} y={dy(0.71) + 3} textAnchor="end" fontSize={9} fontFamily="monospace" fontWeight={700} fill="#22c55e" opacity={0.85} letterSpacing="1">DIP ZONE</text>
      <polyline points={dipPts} fill="none" stroke="#22d3ee" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={xx(entryIdx)} cy={dy(dipOsc[entryIdx])} r={4.5} fill="#22d3ee" stroke="#081019" strokeWidth={2} />
    </svg>
  );
}

export function TradeCard({
  ticker,
  sector,
  dates,
  sharePct,
  live = false,
  blitz = "[ your # ]",
  stdOption,
  variant = "aggressive",
}: {
  ticker: string;
  sector?: string;
  dates: string;
  sharePct: string;
  live?: boolean;
  blitz?: string;
  /** Optional standard (ATM) option return shown alongside Shares in the "standard" variant. */
  stdOption?: string;
  /** "aggressive" shows Shares + the Blitz option play; "standard" shows the stock trade only. */
  variant?: "aggressive" | "standard";
}) {
  return (
    <div
      className="rounded-2xl bg-card p-[3vh] w-full"
      style={{ border: "1px solid rgba(34,211,238,0.40)", boxShadow: "0 0 50px rgba(34,211,238,0.15)" }}
    >
      <div className="flex items-start justify-between">
        <div>
          <div className="font-mono font-black text-[4vw] leading-none text-text">{ticker}</div>
          {sector && <div className="mt-[1vh] font-mono text-[1.2vw] tracking-[0.2em] uppercase text-muted">{sector}</div>}
        </div>
        <span
          className="font-mono text-[1.1vw] font-bold tracking-[0.2em] px-[1.1vw] py-[0.6vh] rounded-md"
          style={
            live
              ? { color: "#22c55e", border: "1px solid #22c55e66", background: "#22c55e1a" }
              : { color: "#8da2be", border: "1px solid #8da2be55", background: "#8da2be14" }
          }
        >
          {live ? "LIVE" : "BACKTEST"}
        </span>
      </div>
      <DipChart seed={ticker} win className="mt-[2vh] w-full" />
      <div className="mt-[1.5vh] font-mono text-[1.4vw] text-muted">{dates}</div>
      {variant === "aggressive" ? (
        <div className="mt-[2vh] grid grid-cols-2 gap-[2vw]">
          <div className="rounded-xl bg-bg/60 border border-green/30 p-[2.2vh]">
            <div className="font-mono text-[1.2vw] tracking-[0.2em] uppercase text-muted">Shares</div>
            <div className="mt-[0.6vh] font-mono font-black text-[4.5vw] leading-none text-green">{sharePct}</div>
          </div>
          <div className="rounded-xl bg-bg/60 border border-accent/40 p-[2.2vh]">
            <div className="font-mono text-[1.2vw] tracking-[0.2em] uppercase text-accent">Blitz option</div>
            {blitz.trim().startsWith("[") ? (
              <div className="mt-[1.2vh]"><Fill>{blitz}</Fill></div>
            ) : (
              <div className="mt-[0.6vh] font-mono font-black text-[4.5vw] leading-none text-accent">{blitz}</div>
            )}
          </div>
        </div>
      ) : stdOption ? (
        <div className="mt-[2vh] grid grid-cols-2 gap-[2vw]">
          <div className="rounded-xl bg-bg/60 border border-green/30 p-[2.2vh]">
            <div className="font-mono text-[1.2vw] tracking-[0.2em] uppercase text-muted">Shares</div>
            <div className="mt-[0.6vh] font-mono font-black text-[4.5vw] leading-none text-green">{sharePct}</div>
          </div>
          <div className="rounded-xl bg-bg/60 border border-accent/40 p-[2.2vh]">
            <div className="font-mono text-[1.2vw] tracking-[0.2em] uppercase text-accent">Standard option</div>
            <div className="mt-[0.6vh] font-mono font-black text-[4.5vw] leading-none text-accent">{stdOption}</div>
          </div>
        </div>
      ) : (
        <div className="mt-[2vh] rounded-xl bg-bg/60 border border-green/30 p-[2.2vh]">
          <div className="font-mono text-[1.2vw] tracking-[0.2em] uppercase text-muted">Standard · Shares</div>
          <div className="mt-[0.6vh] font-mono font-black text-[4.5vw] leading-none text-green">{sharePct}</div>
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   PATH CARD — Conservative / Balanced / Aggressive
   ========================================================================= */

export function PathCard({
  name,
  desc,
  hex,
  highlight = false,
}: {
  name: string;
  desc: string;
  hex: string;
  highlight?: boolean;
}) {
  return (
    <div
      className="rounded-2xl bg-card p-[3.5vh] flex-1"
      style={{
        border: `1px solid ${hex}${highlight ? "" : "55"}`,
        boxShadow: highlight ? `0 0 50px ${hex}33` : "none",
      }}
    >
      <div className="font-mono text-[1.3vw] font-bold tracking-[0.25em]" style={{ color: hex }}>
        {name}
      </div>
      <div className="mt-[2vh] text-[2vw] font-semibold leading-tight text-text">{desc}</div>
    </div>
  );
}

/* =========================================================================
   VALUE / DELIVERABLE ROW
   ========================================================================= */

export function ValueRow({
  label,
  value,
  hex = "#22d3ee",
}: {
  label: string;
  value?: string;
  hex?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-[2vw] rounded-xl bg-card/70 border border-white/8 px-[2.4vw] py-[1.8vh]">
      <div className="flex items-center gap-[1.4vw]">
        <span className="text-[1.8vw] font-bold" style={{ color: hex }}>
          ✓
        </span>
        <span className="text-[1.9vw] font-medium text-text">{label}</span>
      </div>
      {value && <span className="font-mono text-[1.8vw] font-bold text-accent whitespace-nowrap">{value}</span>}
    </div>
  );
}

/* =========================================================================
   NEWS WALL — stacked "breaking" headline clippings (real April-2025 facts)
   ========================================================================= */

export function NewsWall({
  className = "",
  items,
}: {
  className?: string;
  items?: { headline: string; source: string; date: string }[];
}) {
  const data = items ?? [
    { headline: "Dow plunges over 1,500 points as sweeping new tariffs hit", source: "Financial press", date: "Apr 3, 2025" },
    { headline: "Wall Street suffers its worst week since the 2020 crash", source: "Financial press", date: "Apr 4, 2025" },
    { headline: "Trillions in market value erased in a two-day global rout", source: "Financial press", date: "Apr 4, 2025" },
  ];
  const tilt = [-1.3, 0.8, -0.6];
  return (
    <div className={`flex flex-col gap-[2vh] ${className}`}>
      {data.map((it, i) => (
        <div
          key={i}
          className="rounded-xl p-[2.4vh]"
          style={{
            background: "#160d0d",
            border: "1px solid #ef444455",
            boxShadow: "0 0 36px #ef444418",
            transform: `rotate(${tilt[i % tilt.length]}deg)`,
          }}
        >
          <div className="flex items-center gap-[0.9vw] mb-[1.1vh]">
            <span
              className="font-mono text-[0.95vw] font-bold tracking-[0.25em] px-[0.9vw] py-[0.4vh] rounded"
              style={{ background: "#ef44441f", color: "#ef4444" }}
            >
              ● BREAKING
            </span>
            <span className="font-mono text-[0.95vw] tracking-[0.2em] uppercase text-muted">
              {it.source} · {it.date}
            </span>
          </div>
          <div className="font-display font-black text-[1.85vw] leading-tight text-text">{it.headline}</div>
        </div>
      ))}
    </div>
  );
}

/* =========================================================================
   CHAT WALL — LEGACY / intentionally unused.
   Ben reads the REAL audience chat live during the webinar, so the deck must
   NOT render scripted chat bubbles. Slides use <LiveChatCue> instead. Kept for
   reference only — do not reintroduce fabricated chat messages.
   ========================================================================= */

export function ChatWall({
  messages,
  title = "● LIVE CHAT",
  className = "",
}: {
  messages: { name: string; text: string; host?: boolean }[];
  title?: string;
  className?: string;
}) {
  const palette = ["#22d3ee", "#8b5cf6", "#22c55e", "#f59e0b", "#38bdf8", "#e879f9"];
  return (
    <div
      className={`rounded-2xl bg-card/70 border border-white/10 overflow-hidden ${className}`}
      style={{ boxShadow: "0 0 40px rgba(34,211,238,0.10)" }}
    >
      <div className="flex items-center justify-between px-[2vw] py-[1.6vh] border-b border-white/10">
        <span className="font-mono text-[1.1vw] font-bold tracking-[0.25em] text-green">{title}</span>
        <span className="w-[0.9vw] h-[0.9vw] rounded-full bg-green" style={{ boxShadow: "0 0 14px #22c55e" }} />
      </div>
      <div className="p-[2vh] flex flex-col gap-[1.5vh]">
        {messages.map((m, i) => {
          const hex = m.host ? "#22d3ee" : palette[seedFrom(m.name) % palette.length];
          return (
            <div key={i} className="flex items-start gap-[1vw]">
              <span
                className="flex-none flex items-center justify-center rounded-full font-mono font-bold text-[1.1vw] w-[2.4vw] h-[2.4vw]"
                style={{ background: `${hex}22`, color: hex, border: `1px solid ${hex}55` }}
              >
                {m.name.charAt(0)}
              </span>
              <div className="min-w-0 leading-tight">
                <span className="font-mono text-[1.1vw] font-bold mr-[0.7vw]" style={{ color: hex }}>
                  {m.name}
                  {m.host ? " · HOST" : ""}
                </span>
                <span className="text-[1.5vw] text-text [overflow-wrap:anywhere]">{m.text}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
