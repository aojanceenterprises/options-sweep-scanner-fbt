/**
 * Frontend mirror of the backend attendee-name sanitizer (api-server
 * webinar-bot.ts `sanitizeAttendeeName`).
 *
 * The attendee name is user-controlled and is echoed into several DISPLAY
 * surfaces (WaitModal, AccessModal, OfferRecap headline, the personalized CTA).
 * Per the funnel guardrail the access URL must NEVER appear before the host
 * drops it, so a visitor must not be able to set their "name" to the access URL
 * and have it render pre-drop. This drops any URL/domain/path-looking name
 * outright, then keeps only safe name characters and caps the length.
 *
 * Returns "" when nothing safe survives — callers must handle the no-name case.
 */
export function sanitizeName(raw: string): string {
  const first = (raw ?? "").trim().split(/\s+/)[0] ?? "";
  if (!first) return "";
  // Refuse anything that looks like a URL / domain / path so the access link can
  // never ride in via the name field.
  if (
    /https?:\/\/|www\.|\/|[a-z0-9-]+\.(com|net|org|io|co|app|live|me|biz|info|tv|gg|link|click|xyz)\b/i.test(
      first,
    )
  ) {
    return "";
  }
  // Keep only letters (incl. accented), digits, hyphen, apostrophe; cap length.
  return first.replace(/[^\p{L}\p{N}'-]/gu, "").slice(0, 24);
}
