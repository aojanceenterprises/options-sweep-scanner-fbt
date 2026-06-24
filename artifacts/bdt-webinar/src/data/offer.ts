/**
 * B.D.T (Big Dipper Trades) — central OFFER config.
 *
 * SINGLE SOURCE OF TRUTH for every price, dollar figure, URL, and phone number
 * shown across the closing slides. Change a value HERE and every slide updates.
 *
 * NOTE FOR BEN: the dollar figures below are PLACEHOLDERS modeled on the
 * existing deck ($497 for 2 years, $3,981 stack value). Swap in your real
 * numbers and the whole close stays consistent automatically. Anything you
 * still need to decide is also flagged on-slide with an amber chip.
 */
export const OFFER = {
  /** Claim URL shown on the link-drop and final CTA slides. */
  url: "www.findbettertrades.com/big",
  /** Optional phone line. Set to a string to show it; leave null to hide. */
  phone: null as string | null,

  /* ---- What it's worth (anchors) ---- */
  /** Total value of the full stack ("Let's add it all up"). */
  valueTotal: "$3,981",
  /** "A dashboard like this is easily $X a year." */
  annualWorth: "$5,000",
  /** What a year SHOULD cost — the price anchor before the free reveal. */
  annualAnchor: "$1,997",

  /* ---- What you actually pay ---- */
  /** Today's access. */
  freeLabel: "FREE",
  /** Normal going rate per year once the free group closes. */
  annualRate: "$997",
  /** Next-page upgrade: one-time payment for two full years. */
  twoYearPrice: "$497",
  twoYearLabel: "2 full years",
  /** Two years at the going rate (annualRate x 2) — the anchor for the 2-year math. Keep in sync with annualRate. */
  twoYearAnchor: "$1,994",
  /** Length of the free full-access trial before the dashboard locks. */
  trialDays: "30",

  /* ---- Value-stack line items (Slide118 "Let's add it all up") ---- */
  stack: {
    dashboard: "$999",
    alerts: "$497",
    summaryVip: "$497",
    bonuses: "$1,491",
    trackRecord: "$497",
  },

  /* ---- Competitor comparison anchors (Slide121). Ben: confirm. ---- */
  competitor: {
    scanner: "$100+/mo",
    alerts: "$200+/mo",
    tradingRoom: "$500+/mo",
  },
} as const;
