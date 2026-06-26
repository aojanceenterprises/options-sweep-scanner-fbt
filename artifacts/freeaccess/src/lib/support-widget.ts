// ClickFunnels MessageHub (Chatwoot) support widget.
//
// Loaded HIDDEN by default — no bubble shows while the training is running so the
// room stays distraction-free. It is revealed near the end of the webinar (see the
// "revealSupport" cue) so attendees who want 1:1 help or to continue by email can
// tap the bubble in the bottom-right corner. Conversations land in the team's
// MessageHub inbox.
//
// GUARDRAIL NOTE: this widget never carries the access link; it is purely a way to
// reach the team, fully independent of the dropLink flow.

const WEBSITE_TOKEN = "75tpugBmyLm7E5RLVRWtTJQW";
const BASE_URL = "https://messagehub.myclickfunnels.com";

declare global {
  interface Window {
    chatwootSettings?: Record<string, unknown>;
    chatwootSDK?: {
      run: (opts: { websiteToken: string; baseUrl: string }) => void;
    };
    $chatwoot?: {
      toggle: (state?: "open" | "close") => void;
      toggleBubbleVisibility: (state: "show" | "hide") => void;
    };
  }
}

let loadStarted = false;

/** Inject the support widget SDK, hidden, exactly once. Safe to call repeatedly. */
export function loadSupportWidget(): void {
  if (loadStarted || typeof window === "undefined") return;
  loadStarted = true;

  // Hidden until we explicitly reveal it later in the session.
  window.chatwootSettings = {
    hideMessageBubble: true,
    position: "right",
    locale: "en",
    type: "standard",
  };

  const script = document.createElement("script");
  const first = document.getElementsByTagName("script")[0];
  script.src = `${BASE_URL}/packs/js/sdk.js`;
  script.defer = true;
  script.async = true;
  script.onload = () => {
    window.chatwootSDK?.run({ websiteToken: WEBSITE_TOKEN, baseUrl: BASE_URL });
  };
  first?.parentNode?.insertBefore(script, first);
}

/** Reveal the floating bubble (bottom-right). No-op until the SDK is ready. */
export function revealSupportWidget(): void {
  window.$chatwoot?.toggleBubbleVisibility("show");
}

/** Pop the panel open once as a gentle nudge. No-op until the SDK is ready. */
export function openSupportWidget(): void {
  window.$chatwoot?.toggle("open");
}
