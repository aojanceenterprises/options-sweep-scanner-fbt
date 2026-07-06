import { useMemo } from "react";

/**
 * Builds the free-access claim link, forwarding any incoming utm_ and aff params
 * from the current URL for ClickFunnels attribution (falling back to the
 * bdtinterest sales-page defaults when none are present). Shared by the sales
 * page CTAs and the in-chat "Get Free Access" button so attribution stays
 * identical everywhere.
 */
export function useClaimUrl(): string {
  return useMemo(() => {
    const base = "https://www.findbettertrades.com/big";
    if (typeof window === "undefined") return base;
    const incoming = new URLSearchParams(window.location.search);
    const out = new URLSearchParams();
    // Only forward known attribution params (utm_*, aff) — never arbitrary input.
    for (const [k, v] of incoming) {
      if (k.toLowerCase().startsWith("utm_") || k.toLowerCase() === "aff") out.set(k, v);
    }
    if ([...out.keys()].length === 0) {
      out.set("utm_campaign", "bigdipper");
      out.set("utm_source", "bdtinterest");
      out.set("utm_medium", "salespage");
    }
    const qs = out.toString();
    return qs ? `${base}?${qs}` : base;
  }, []);
}
