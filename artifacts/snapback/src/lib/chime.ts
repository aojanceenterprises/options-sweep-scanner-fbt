// Lightweight Web Audio API chimes for live dashboard alerts — no audio assets
// needed. Each kind gets a short, distinct, pleasant tone sequence.

let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedCtx) sharedCtx = new AudioCtor();
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function tone(ctx: AudioContext, freq: number, startOffset: number, duration: number, peakGain = 0.16) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  osc.connect(gain);
  gain.connect(ctx.destination);

  const t0 = ctx.currentTime + startOffset;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.start(t0);
  osc.stop(t0 + duration + 0.03);
}

export type ChimeKind = "entry" | "win" | "loss" | "mover" | "upsell";

/** Plays a short, distinct chime for a live alert. Silently no-ops if muted or unsupported. */
export function playChime(kind: ChimeKind, muted: boolean): void {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;

  try {
    switch (kind) {
      case "entry":
        tone(ctx, 880, 0, 0.12);
        tone(ctx, 1318, 0.1, 0.2);
        break;
      case "win":
        tone(ctx, 659, 0, 0.1);
        tone(ctx, 880, 0.09, 0.1);
        tone(ctx, 1318, 0.18, 0.24, 0.18);
        break;
      case "loss":
        tone(ctx, 440, 0, 0.16, 0.13);
        tone(ctx, 330, 0.13, 0.24, 0.13);
        break;
      case "mover":
        tone(ctx, 1046, 0, 0.09);
        tone(ctx, 1568, 0.08, 0.16, 0.14);
        break;
      case "upsell":
        tone(ctx, 523, 0, 0.14, 0.1);
        break;
    }
  } catch {
    // Web Audio unsupported/blocked — fail silently, visual toast still shows
  }
}
