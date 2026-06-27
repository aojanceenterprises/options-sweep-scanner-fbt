/**
 * Offer recap shown on the in-room link-drop card (mirrors the webinar's closing
 * slides — kept in sync with `artifacts/bdt-webinar/src/data/offer.ts`).
 *
 * Display-only constants. The recap card is ALWAYS gated behind `linkDropped`
 * (see the webinar-funnel guardrail in replit.md), so surfacing the URL here is
 * safe — it can only render after the host's scripted dropLink cue fires.
 */
export const OFFER = {
  /** Display URL (the live href is the ACCESS_URL constant in webinar-room). */
  url: "www.findbettertrades.com/big",
  /** Length of the free full-access trial. */
  trialDays: "30",
  /** Today's price. */
  freeLabel: "FREE",
  /** Normal going rate once the free group closes. */
  annualRate: "$997",
  /** Next-page upgrade: one-time payment for two full years. */
  twoYearPrice: "$497",
  twoYearLabel: "2 full years",
  /** Total value of the full stack + bonuses. */
  stackValue: "$3,981",
  /** Risk-reversal badges shown at the decision point (mirrors the not-auto-renew offer). */
  riskReversal: ["No card charged today", "Cancel anytime in 30 days", "Not a subscription"],
  /** Minutes the on-offer urgency countdown runs from the moment the link drops. */
  countdownMinutes: 15,
  /** Simulated "free spots left" counter (drifts down toward the floor, never hits 0). */
  spotsStart: 41,
  spotsFloor: 6,
} as const;
