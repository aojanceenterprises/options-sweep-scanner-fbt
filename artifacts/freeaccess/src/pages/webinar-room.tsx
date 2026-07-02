import React, { useState, useCallback, useRef, useEffect } from "react";
import { VimeoPlayer } from "../components/vimeo-player";
import { WebinarChat } from "../components/webinar-chat";
import { StarfieldBg } from "../components/starfield-bg";
import { ChatMessageData } from "../lib/chat-types";
import { useCueEngine } from "../hooks/use-cue-engine";
import { useWebinarChat, useListSignals } from "@workspace/api-client-react";
import { WebinarCue, buildPreRoll, buildUserReactions, buildMichealAttendeeReaction } from "../lib/cue-schedule";
import { ArrowRight } from "lucide-react";
import { OfferRecap } from "../components/offer-recap";
import { AccessModal } from "../components/access-modal";
import { WaitModal } from "../components/wait-modal";
import { sanitizeName } from "../lib/sanitize-name";
import { ClaimToasts } from "../components/claim-toasts";
import { OFFER } from "../lib/offer";
import { loadSupportWidget, revealSupportWidget } from "../lib/support-widget";
import bdtLogoWide from "@assets/big_dipper_trades_transparent_1781626261837.png";

// Hard Guardrail Constant
const ACCESS_URL = "https://www.findbettertrades.com/big";

// Appends this visit's UTM/affiliate params (if any) onto the access link so
// the destination page (ClickFunnels) can attribute the eventual opt-in back
// to the same email/campaign that drove the visit — closes the visit→signup
// loop without touching anything else about the guardrailed link itself.
function withAttribution(baseUrl: string, params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `${baseUrl}?${qs}` : baseUrl;
}

export function WebinarRoom() {
  // Same UTM/aff params this visit arrived with, forwarded onto the access
  // link so ClickFunnels can attribute the opt-in. Computed once from the
  // URL at mount — read-only, so it can never affect the link-drop guardrail.
  const accessUrl = React.useMemo(() => {
    const p = new URLSearchParams(window.location.search);
    const attribution = new URLSearchParams();
    for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "aff"]) {
      const v = p.get(key);
      if (v) attribution.set(key, v);
    }
    return withAttribution(ACCESS_URL, attribution);
  }, []);

  const [videoTime, setVideoTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [linkDropped, setLinkDropped] = useState(false);
  // Attendee's first name (entered to join the chat) — personalizes the offer.
  // A ref mirror keeps event/cue closures reading the latest name.
  const [attendeeName, setAttendeeName] = useState("");
  const attendeeNameRef = useRef("");
  // Urgency countdown deadline — set the moment the link drops.
  const [offerDeadline, setOfferDeadline] = useState<number | null>(null);
  // Seed a few "waiting room" greetings so the chat is alive on load instead of an
  // empty black box (looked broken on mobile). Cue messages append after these.
  const [messages, setMessages] = useState<ChatMessageData[]>(() =>
    buildPreRoll().map((m, i) => ({
      id: `preroll-${i}`,
      author: m.author,
      kind: m.kind,
      text: m.text,
      timestamp: Date.now(),
    }))
  );
  const [isMichaelTyping, setIsMichaelTyping] = useState(false);
  
  const chatMutation = useWebinarChat();

  // Fire a single visit ping per browser session so the admin funnel can track
  // unique attendees. sessionStorage deduplicates across refreshes; a new tab
  // always gets a fresh UUID (intentional — it is a new session).
  // UTM params are read from the URL on first visit and sent with the ping.
  useEffect(() => {
    const SID_KEY = "bdt_webinar_sid";
    let sid = sessionStorage.getItem(SID_KEY);
    if (!sid) {
      sid = crypto.randomUUID();
      sessionStorage.setItem(SID_KEY, sid);

      const p = new URLSearchParams(window.location.search);
      fetch("/api/webinar/visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId:   sid,
          utmSource:   p.get("utm_source")   ?? undefined,
          utmMedium:   p.get("utm_medium")   ?? undefined,
          utmCampaign: p.get("utm_campaign") ?? undefined,
          utmContent:  p.get("utm_content")  ?? undefined,
          utmTerm:     p.get("utm_term")     ?? undefined,
          affId:       p.get("aff")          ?? undefined,
        }),
      }).catch(() => {});
    }
  }, []);

  // Prefetch winners for the showWinner cue
  const { data: winners } = useListSignals({ status: "won", limit: 5 });
  const winnerIndexRef = useRef(0);
  const spamTimers = useRef<NodeJS.Timeout[]>([]);
  // Guardrail: the clickable link may ONLY be posted once the dropLink cue has
  // fired. This ref is the single gate every link-bearing message must pass, so
  // a mis-scheduled linkReminder can never leak the URL before the host drops it.
  const dropLinkFired = useRef(false);
  // Support-widget reveal is one-shot (see the revealSupport cue).
  const supportRevealed = useRef(false);
  // Access modal — the post-drop exit-intent reminder + the big end-of-talk CTA
  // popup (both render the live link, so both only fire AFTER the link drop).
  const [accessModal, setAccessModal] = useState<{ headline: string; sub: string; cta: string } | null>(null);
  // Pre-drop exit-intent: a link-free "WAIT, you'll miss free access" save.
  const [waitModal, setWaitModal] = useState(false);
  const exitIntentFired = useRef(false);
  const preDropExitFired = useRef(false);
  const accessPopupFired = useRef(false);

  // Load the support chat widget HIDDEN on mount; it's revealed near the end.
  useEffect(() => {
    loadSupportWidget();
  }, []);

  // Clear any pending link-spam timers on unmount
  useEffect(() => {
    return () => {
      spamTimers.current.forEach(clearTimeout);
    };
  }, []);

  // Exit-intent (desktop mouseout + safe mobile return-to-tab), in TWO phases:
  //  • BEFORE the link drops — a one-time, LINK-FREE "WAIT, you'll miss your free
  //    access if you leave" save that urges them to stay and keep watching.
  //  • AFTER the link drops — the AccessModal with their one-click free link.
  // Each phase fires once. The mobile path only reacts to returning focus and
  // NEVER touches navigation/history, so it can't break the back button.
  useEffect(() => {
    const fireExit = () => {
      if (linkDropped) {
        if (exitIntentFired.current) return;
        exitIntentFired.current = true;
        const nm = attendeeNameRef.current;
        // Don't clobber a modal that's already open (e.g. the end-of-talk popup).
        setAccessModal((prev) => prev ?? {
          headline: nm ? `${nm}, your free link is right here` : "Wait — your free link is right here",
          sub: "Don't lose your spot. Your free 30-day access is one click away — claim it before you go.",
          cta: "Claim my free access",
        });
      } else {
        // Pre-drop: NO link exists yet — just urge them to stay. WaitModal is
        // link-free, so this can never surface the URL early.
        if (preDropExitFired.current) return;
        preDropExitFired.current = true;
        setWaitModal(true);
      }
    };
    // Desktop: the cursor leaves the top of the viewport (intent to close the tab).
    const onMouseOut = (e: MouseEvent) => {
      if (!e.relatedTarget && e.clientY <= 0) fireExit();
    };
    // Mobile + desktop: they switched apps/tabs and came BACK — re-surface the nudge.
    const onVisible = () => {
      if (document.visibilityState === "visible") fireExit();
    };
    document.addEventListener("mouseout", onMouseOut);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("mouseout", onMouseOut);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [linkDropped]);

  const addMessage = useCallback((msg: Omit<ChatMessageData, "id" | "timestamp">) => {
    setMessages(prev => [
      ...prev,
      {
        ...msg,
        id: Math.random().toString(36).substring(2, 9),
        timestamp: Date.now()
      }
    ]);
  }, []);

  // Cue Engine — the entire room is scripted from CUE_SCHEDULE so every line
  // lands on a real moment in Ben's talk. No random ambient chatter.
  useCueEngine(videoTime, isPlaying, (cue: WebinarCue) => {
    switch (cue.type) {
      case "chat":
        if (cue.payload) {
          const kind = cue.payload.author === "Ben" ? "host" : 
                       cue.payload.author === "Micheal" ? "mod" : "attendee";
          addMessage({
            author: cue.payload.author,
            kind,
            text: cue.payload.text
          });

          // Michael occasionally chimes in on OTHER simulated attendees' lines
          // too, not just the real visitor — makes the room feel like he's
          // actually reading along instead of only running the drop script.
          if (kind === "attendee") {
            const reaction = buildMichealAttendeeReaction();
            if (reaction) {
              const tMod = setTimeout(() => {
                addMessage({ author: "Micheal", kind: "mod", text: reaction.text });
              }, reaction.delayMs);
              spamTimers.current.push(tMod);
            }
          }
        }
        break;

      case "qa": {
        // One or more attendees ask a question, then Michael notices, "types",
        // and answers — a real little Q&A thread instead of a canned line.
        const asks: { author: string; text: string }[] = cue.payload?.asks ?? [];
        const answer: string | undefined = cue.payload?.answer;

        let elapsed = 0;
        asks.forEach((ask) => {
          const t = setTimeout(() => {
            addMessage({ author: ask.author, kind: "attendee", text: ask.text });
          }, elapsed);
          spamTimers.current.push(t);
          elapsed += 1400 + Math.random() * 900;
        });

        if (answer) {
          // Variable notice delay — sometimes Micheal jumps in fast, sometimes
          // he lets the question breathe for a couple seconds first.
          const noticeDelay = 800 + Math.random() * 2400; // 0.8–3.2s
          const typingAt = elapsed + noticeDelay;
          const tStart = setTimeout(() => setIsMichaelTyping(true), typingAt);
          const answerAt = typingAt + 1400 + Math.random() * 2200; // 1.4–3.6s typing
          const tAns = setTimeout(() => {
            setIsMichaelTyping(false);
            addMessage({ author: "Micheal", kind: "mod", text: answer });
          }, answerAt);
          spamTimers.current.push(tStart, tAns);
        }
        break;
      }

      case "affirmation": {
        // A wave of short responses that match what Ben just asked the room to
        // type (payload.kind). Mixed casing, varied energy — floods the chat
        // like a real 800-person room responding.
        const POOLS: Record<string, string[]> = {
          fired: [
            "fired up!!", "LETS GOOO", "so ready for this", "been waitin for this one",
            "omg lets go", "here we gooo", "pumped up fr", "cant wait!!", "lets gooo",
            "SO in for this", "heeere we go", "yessir fired up", "SO pumped",
            "FIRED UP", "lets go lets go", "ready to go!!", "oh im fired up",
            "fired!!", "hyped fr", "ready to learn", "lets get it!!",
            "pumped!", "fired and ready", "HERE WE GO", "so stoked for this",
            "hyped up", "lets goooo", "all in baby", "ready and fired!!",
            "FIRED", "oh yes lets gooo", "so ready omg", "HERE FOR IT",
            "hyped and ready", "finally!!", "been waiting for this", "LETS GET IT",
            "so fired up rn", "ready and locked in", "lets do this!!",
            "pumped to be here", "fired and focused", "hyped af lol", "YESSSS",
            "fired up no question", "so in for this", "letsssss gooo",
            "all the way fired up", "oh im ready", "so ready for this one",
            "here we go!!!", "fired up and present", "dialed in and ready",
            "couldn't be more ready", "100% fired up", "so hyped rn",
            "born ready lol", "LFG", "fired up and locked in",
            "LETS FREAKING GO", "im hyped", "ready ready ready",
            "oh im HERE for this", "can't wait to see this", "ready to roll!!",
            "pumped and ready", "FIRED AND READY", "lets gooooo",
            "here for every second of this", "im ready to learn",
            "so amped up", "just got here, fired up!!", "HYPED",
            "SO stoked", "locked and loaded", "here we gooo!!",
            "fired up since yesterday lol", "yesss lets do it",
            "pumped!! lets go", "ready for this", "SO IN",
            "oh we going", "fired and focused fr", "lets get this!!",
            "dialed in", "all gas no brakes", "ready to go!!!",
            "LETS GOOOOO", "fired up!!! lets go", "here for it!!",
            "SO fired up omg", "pumped af", "ready to take notes",
            "been looking forward to this all week", "LET'S GO!!",
            "fired. up. lets. go.", "energy is THERE", "ready!!",
          ],
          ready: [
            "ready!!", "im ready", "ready lets do it", "READY", "born ready lol",
            "lets get it", "been ready", "yep im ready", "SO ready",
            "ready when you are", "lets gooo", "yep ready!!",
            "READY!!", "im so ready", "was born ready", "ready to rock",
            "beyond ready", "ready!!", "let's get it", "im in position lol",
            "notebook open, ready", "been looking forward to this", "ready!!",
            "ready and waiting", "locked and loaded", "lets do this!!",
            "100% ready", "ready for sure", "SO ready for this", "ready go!!",
          ],
          yes: [
            "YES", "YESSS", "omg yes", "100%", "yes!!", "absolutely",
            "oh yeah", "yesyesyes", "YES PLEASE", "ya for sure", "big yes",
            "YESSIR", "def yes", "oh heck yes", "1000%", "for real yes", "ya",
            "YES!!!", "yep!", "oh absolutely", "for sure yes", "yaaaas",
            "yes yes yes", "big YES", "absolutely yes", "oh for sure",
            "YES omg", "definitelyyyy", "couldn't be more yes", "hard yes",
            "YES 100%", "ya obviously", "yes!!", "yep yep yep", "for real",
            "oh ya", "totally yes", "YES lol", "yes all day", "ya 100",
            "obviously yes", "yes sir", "yep!!", "absolutely yes", "big yes!!",
            "yes!!!!!", "oh yeah for sure", "100 yes", "yes obviously lol",
            "yess", "ya!", "yes x100", "oh yeah", "YESSSS", "ya def",
          ],
          in: [
            "IM IN!!", "in!!", "count me in!", "GOT IT OPEN", "yes got it open!!",
            "in for sure", "CLAIMING NOW", "im in omg", "just got in!", "grabbing it rn",
            "IN", "done im in", "clicked it!", "im IN", "GOT IT!!",
            "in!!", "just claimed mine", "got it!!", "im so in", "IN!!",
            "GOT IT OPEN!!", "yes got it!!", "claiming now", "just signed up!!",
            "done!!", "all in", "got it open first try", "grabbed mine",
            "in and ready", "yep got it open", "claimed it!!", "in omg yes",
            "got mine!!", "IM IN", "yes in!!", "locked in!!",
          ],
          twoYear: [
            "two-year!!", "two year no question", "TWO YEAR", "in for the two-year",
            "2 years lets gooo", "two-year for me", "locked in 2yr!!", "did the two year",
            "two year easy choice", "TWO YEAR for sure", "going 2yr", "two year!!",
            "2yr locked", "two year all day", "two-year, no hesitation",
            "did the 2 year", "TWO YEAR obv", "two year was obvious lol",
            "2 year!!", "locked in two year", "two year gang",
          ],
        };
        const kind: string = cue.payload?.kind ?? "yes";
        const pool = POOLS[kind] ?? POOLS.yes;
        // Big name pool so a flood of 30 messages uses different people
        const FLOOD_NAMES = [
          "Diane", "Greg", "Marcus", "Sandra", "Hassan", "Kev", "Megan", "Priya",
          "Ty", "Renee", "Sarah", "Chris", "Robert", "Lauren", "Nick", "Amanda",
          "Jason", "Brittany", "Kevin", "Tiffany", "Michael", "Jessica", "Brian",
          "Ashley", "James", "Heather", "David", "Stephanie", "Ryan", "Nicole",
          "Justin", "Melissa", "Daniel", "Rachel", "Tyler", "Samantha", "Nathan",
          "Emily", "Brandon", "Amber", "Jonathan", "Danielle", "Timothy", "Chelsea",
          "Aaron", "Courtney", "Andrew", "Lindsey", "Joshua", "Erin", "Kayla",
          "Derek", "Linda", "Carlos", "Brenda", "Tom", "Janet", "Mike", "Yolanda",
        ];
        const names: string[] = cue.payload?.names ?? FLOOD_NAMES;
        const ordered = Array.isArray(cue.payload?.names); // keep explicitly-supplied names in order
        const high = cue.payload?.intensity === "high";
        // floodCount lets a specific cue request an exact size (e.g. the opening fired-up wave)
        const count = cue.payload?.floodCount != null
          ? cue.payload.floodCount as number
          : ordered
          ? names.length
          : high
          ? Math.floor(Math.random() * 10) + 25  // 25–34
          : Math.floor(Math.random() * 8)  + 18; // 18–25

        // Shuffle both pools so picks are non-repeating
        const shuffledNames = [...FLOOD_NAMES].sort(() => Math.random() - 0.5);
        const shuffledPool  = [...pool].sort(() => Math.random() - 0.5);
        // Large floods (≥50) spread over 25s; normal waves spread over 15s
        const window = count >= 50 ? 25000 : 15000;
        const burstCount = Math.min(15, Math.floor(count * 0.15));
        for (let i = 0; i < count; i++) {
          const author = shuffledNames[i % shuffledNames.length];
          const text   = shuffledPool[i % shuffledPool.length];
          // First burstCount messages pop fast (0.1–4s), rest fill the window
          const delay = i < burstCount
            ? 100 + Math.random() * 3900
            : 4000 + Math.random() * (window - 4000);
          const t = setTimeout(() => {
            addMessage({ author, kind: "attendee", text });
          }, Math.round(delay));
          spamTimers.current.push(t);
        }
        break;
      }

      case "hypeWave": {
        // A burst of real excitement once the FREE offer is live — reactions to
        // the price, the VIP/two-year deal, people grabbing their spot. Staggered
        // so it reads like the room erupting, not a chorus. Post-drop ONLY (it's a
        // reaction to the offer existing) — plain text, never a URL (guardrail).
        if (!dropLinkFired.current) break;
        const HYPE_LINES: string[] = [
          "wait this is actually FREE??",
          "no way this is free, i wouldve paid for this",
          "CANNOT believe this is free lol grabbing it now",
          "ok the 2-year option is insane value",
          "free for 30 days?? im in",
          "this is way more than i expected for free",
          "just grabbed it, the VIP upgrade was a no-brainer",
          "best free thing ive signed up for in a long time honestly",
          "took the two-year, wasn't even a question",
          "signed up the second the link dropped",
          "FREE?!? grabbing this right now",
          "done VIP all the way",
          "my husband thinks i lost it, i signed up instantly",
          "ok this is a no-brainer, why would you not",
          "locked in the 2-year, thank you Ben!",
          "just locked in the two-year, thanks Ben",
          "the VIP perks are way cooler than i expected",
          "grabbed the VIP, so worth it",
          "2-year locked in best decision lol",
          "thank you Ben, this is awesome",
          "appreciate you Ben, just signed up",
          "did the two-year, no regrets, thanks Ben!",
          "honestly the VIP stuff alone is worth it wow",
          "locked in thanks Ben, been waiting for this",
          "wait why is this FREE lol",
          "bro i literally just signed up before he finished talking",
          "WOW the VIP perks actually slapped harder than expected",
          "ok the free trial AND the 2yr option is kinda wild",
          "just grabbed it omg",
          "2yr locked thanks Ben!!",
          "this one was a no brainer, did it",
          "my wife is going to think im crazy but i did the 2yr",
          "did it, VIP gang",
        ];
        const hypeNames = ["Diane", "Greg", "Marcus", "Sandra", "Hassan", "Kev", "Megan", "Priya", "Ty", "Renee", "Linda", "Carlos", "Brenda", "Tom", "Janet", "Mike", "Ashley", "Derek"];
        const lines: string[] = cue.payload?.lines ?? HYPE_LINES;
        const high = cue.payload?.intensity === "high";
        const count: number = cue.payload?.count ?? (high ? 6 : 4 + Math.floor(Math.random() * 2));
        const usedLines = new Set<number>();
        const usedNames = new Set<number>();
        for (let i = 0; i < count; i++) {
          let li = Math.floor(Math.random() * lines.length);
          if (lines.length > count) while (usedLines.has(li)) li = Math.floor(Math.random() * lines.length);
          usedLines.add(li);
          let ni = Math.floor(Math.random() * hypeNames.length);
          if (hypeNames.length > count) while (usedNames.has(ni)) ni = Math.floor(Math.random() * hypeNames.length);
          usedNames.add(ni);
          const delay = Math.random() * (high ? 4200 : 3200) + 400;
          const t = setTimeout(() => {
            addMessage({ author: hypeNames[ni], kind: "attendee", text: lines[li] });
          }, delay);
          spamTimers.current.push(t);
        }
        break;
      }

      case "dropLink": {
        addMessage({
          author: "Ben",
          kind: "host",
          text: "Alright, I'm dropping the link in the chat right now"
        });

        dropLinkFired.current = true;
        // Start the on-offer urgency countdown the instant the link drops.
        setOfferDeadline(Date.now() + OFFER.countdownMinutes * 60_000);
        const dropT = setTimeout(() => {
          setLinkDropped(true);
          addMessage({
            author: "Micheal",
            kind: "mod",
            variant: "link",
            href: accessUrl,
            text: "Here it is www.findbettertrades.com/big. That's your free 30-day access to the Big Dipper Dashboard."
          });
        }, 1500);
        spamTimers.current.push(dropT);

        // The rush — recurring personas react in their own voices, staggered
        const rush: { name: string; text: string }[] = [
          { name: "Ty", text: "GOT IT!!" },
          { name: "Diane", text: "thank you Ben!! just claimed it" },
          { name: "Hassan", text: "signing up rn" },
          { name: "Marcus", text: "alright... im in lol" },
          { name: "Sandra", text: "got it open!! doing it now" },
          { name: "Kev", text: "claiming mine now" },
        ];
        rush.forEach((r, i) => {
          const t = setTimeout(() => {
            addMessage({ author: r.name, kind: "attendee", text: r.text });
          }, 2600 + i * 1300);
          spamTimers.current.push(t);
        });

        // Michael "spams" the link a couple more times right at the drop so nobody
        // misses it — one points at the pin, one re-posts the clickable link.
        const modSpam: { text: string; link?: boolean; at: number }[] = [
          { text: "Pinned it to the top of the chat too so you won't lose it", at: 5200 },
          {
            text: "Free for the next 30 days. Full dashboard, every signal www.findbettertrades.com/big",
            link: true,
            at: 9000,
          },
        ];
        modSpam.forEach((m) => {
          const t = setTimeout(() => {
            addMessage({
              author: "Micheal",
              kind: "mod",
              variant: m.link ? "link" : undefined,
              href: m.link ? accessUrl : undefined,
              text: m.text,
            });
          }, m.at);
          spamTimers.current.push(t);
        });
        break;
      }

      case "linkReminder":
        // Michael re-posts the clickable link. These cues are ALWAYS scheduled
        // after dropLink — but we hard-gate on dropLinkFired anyway so a future
        // mis-ordered cue can never leak the URL before the host drops it.
        if (!dropLinkFired.current) break;
        addMessage({
          author: "Micheal",
          kind: "mod",
          variant: "link",
          href: accessUrl,
          text: cue.payload?.text ?? "Link's still open www.findbettertrades.com/big"
        });
        break;

      case "revealSupport": {
        // The support widget loaded hidden on mount. After the link drop we reveal
        // the bubble (bottom-right) and Micheal points people to it for help so
        // nobody trying to sign up gets stuck. One-shot. We deliberately do NOT
        // auto-open the panel — it must never cover the offer / access link.
        if (supportRevealed.current) break;
        supportRevealed.current = true;
        revealSupportWidget();
        addMessage({
          author: "Micheal",
          kind: "mod",
          text:
            cue.payload?.text ??
            "If you hit any snag claiming your spot, tap the chat bubble in the bottom-right corner and I'll help you get signed up",
        });
        break;
      }

      case "accessPopup": {
        // The big closeable "claim now" popup near the end (when Ben finishes).
        // Guardrail: only ever after the real link drop. One-shot.
        if (accessPopupFired.current || !dropLinkFired.current) break;
        accessPopupFired.current = true;
        // Don't clobber a modal that's already open (e.g. the exit-intent one).
        setAccessModal((prev) => {
          if (prev) return prev;
          const nm = attendeeNameRef.current;
          return {
            headline: nm ? `${nm}, click now to get FREE access` : "Click now to get FREE access",
            sub: "Your free 30-day access to the full Big Dipper Dashboard is open. Grab it before this session ends.",
            cta: "Get my free access",
          };
        });
        break;
      }

      case "showWinner":
        if (winners && winners.length > 0) {
          const idx = winnerIndexRef.current;
          const winner = winners[idx % winners.length];
          winnerIndexRef.current++;
          
          // Clean stock entry-to-exit gain only (no options figure — it could round
          // a tiny value to a broken "+-0%"). Rotate the phrasing so several winners
          // in a row don't read like the exact same template.
          const sym = winner.symbol;
          const pct = winner.pnlPercent?.toFixed(1);
          const WINNER_LINES = [
            `Recent Big Dipper winner: ${sym} ran +${pct}% entry to exit`,
            `Another Big Dipper hit — ${sym} closed +${pct}% from our entry`,
            `${sym} just booked +${pct}% entry to exit`,
            `Big Dipper signal on ${sym}: +${pct}% locked in`,
            `Here's one — ${sym} popped +${pct}% from the dip entry`,
          ];
          const text = WINNER_LINES[idx % WINNER_LINES.length];

          addMessage({
            author: "Micheal",
            kind: "mod",
            variant: "winner",
            text
          });
        } else {
          // No fabricated numbers — keep it generic until real winners load
          addMessage({
            author: "Micheal",
            kind: "mod",
            text: "We've had a great run of winners lately — Ben will break down the latest setups in a moment."
          });
        }
        break;
    }
  });

  // Handle real user messages
  const handleSendMessage = async (text: string, name: string) => {
    // Guardrail: never render the access URL pre-drop even if the attendee types
    // it into their OWN message. Strip any URL/domain from the displayed text
    // until the link has officially dropped. (The raw text still goes to the
    // backend, which has its own stripLinks + the model is link-blind.)
    const displayText = linkDropped
      ? text
      : text.replace(/(https?:\/\/\S+|\b[\w-]+\.(?:com|net|org|io|co|app)\b\S*)/gi, "[link]");
    addMessage({
      author: name,
      kind: "user",
      text: displayText
    });

    // The room reacts to YOU — a couple of personas agree / empathize / pile onto
    // your question, so it feels like people are actually listening, not just the
    // script running. Lines come from curated, link-free pools (never the model),
    // so this can't leak the access URL.
    for (const r of buildUserReactions(text, name)) {
      const tReact = setTimeout(() => {
        addMessage({ author: r.author, kind: "attendee", text: r.text });
      }, r.delayMs);
      spamTimers.current.push(tReact);
    }

    // Human pacing: in a busy live room Michael doesn't reply the instant you hit
    // send. There's a beat before he "notices", THEN the "typing…" indicator
    // shows, then the reply lands after a believable typing time (longer replies
    // take longer). The notice timer runs independent of API latency so it always
    // feels human, and the reply waits for both the typing window AND the API.
    const startedAt = Date.now();
    const noticeDelay = 1000 + Math.random() * 3500; // ~1–4.5s before he notices
    const tNotice = setTimeout(() => setIsMichaelTyping(true), noticeDelay);
    spamTimers.current.push(tNotice);

    try {
      // Format history for context — Michael's own back-and-forth with attendees.
      const history = messages
        .filter(m => m.kind === "user" || m.kind === "mod")
        .slice(-5)
        .map((m): { role: "user" | "michael"; text: string } => ({
          role: m.kind === "user" ? "user" : "michael",
          text: m.text
        }));

      // Room awareness — the last few lines being said in the room (other
      // attendees + host moments) so Michael can react to the actual vibe
      // instead of answering in a vacuum. "Author: text", newest last.
      const roomContext = messages
        .slice(-6)
        .map(m => `${m.author}: ${m.text}`);

      const res = await chatMutation.mutateAsync({
        data: {
          name,
          message: text,
          linkDropped,
          history,
          roomContext
        }
      });

      const reply = res.reply;
      const typingDuration = Math.min(4200, Math.max(1300, reply.length * 32));
      const elapsed = Date.now() - startedAt;
      // land the reply after a real typing window, but never instantly even if the
      // API came back slow (small grace so it doesn't pop the moment it returns)
      const remaining = Math.max(600, noticeDelay + typingDuration - elapsed);
      const tReply = setTimeout(() => {
        setIsMichaelTyping(false);
        addMessage({
          author: "Micheal",
          kind: "mod",
          text: reply
        });
      }, remaining);
      spamTimers.current.push(tReply);

    } catch (err) {
      console.error("Failed to get chat reply", err);
      clearTimeout(tNotice);
      setIsMichaelTyping(false);
    }
  };

  return (
    <div className="min-h-screen relative font-sans selection:bg-primary/30">
      <StarfieldBg />

      {/* Post-drop social proof — "someone just claimed" toasts. Link-free + gated
          on linkDropped, so it can't surface the access URL before the drop. */}
      <ClaimToasts active={linkDropped} />
      
      {/* Top Banner */}
      <header className="sticky top-0 z-40 bg-black/60 backdrop-blur-xl border-b border-white/10 h-16 flex items-center justify-between px-4 md:px-8">
        <div className="flex items-center gap-3">
          <img src={bdtLogoWide} alt="Big Dipper Trades" className="h-9 md:h-10 w-auto" />
          <span className="text-primary font-mono text-xs md:text-sm tracking-widest bg-primary/10 px-2 py-1 rounded border border-primary/20 font-bold">LIVE</span>
        </div>
        
        {/* Pinned Access Button (Only after linkDropped) */}
        {linkDropped && (
          <a 
            href={accessUrl} 
            target="_blank" 
            rel="noopener noreferrer"
            className="animate-in fade-in slide-in-from-top-4 duration-500 whitespace-nowrap bg-amber-500 hover:bg-amber-400 text-black px-3 md:px-4 py-2 rounded-md font-bold text-sm md:text-base flex items-center gap-1.5 md:gap-2 shadow-[0_0_20px_rgba(245,158,11,0.4)] transition-all hover:scale-105"
          >
            Claim Access <ArrowRight className="w-4 h-4 shrink-0" />
          </a>
        )}
      </header>

      <main className="max-w-[1600px] mx-auto px-4 py-6 md:py-8 lg:py-12 flex flex-col md:flex-row gap-6 lg:gap-8">
        
        {/* Main Content Area (Video) */}
        <div className="flex-1 flex flex-col gap-6">
          {/* Live status bar */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
            <div className="inline-flex items-center gap-2 self-start bg-red-500/10 border border-red-500/30 rounded-full px-3 py-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
              </span>
              <span className="text-red-400 font-semibold text-xs uppercase tracking-wide">Live</span>
            </div>
            <p className="text-white/40 text-xs sm:text-sm">
              Please don't refresh or close this page — you'll lose your spot.
            </p>
          </div>

          <VimeoPlayer 
            videoId={1204552472}
            isPlaying={isPlaying}
            onPlayStart={() => setIsPlaying(true)}
            onTimeUpdate={setVideoTime}
          />
          
          {/* Branded offer recap card (Only after linkDropped) */}
          {linkDropped && <OfferRecap accessUrl={accessUrl} name={attendeeName} deadline={offerDeadline} />}
        </div>

        {/* Sidebar Chat */}
        <WebinarChat 
          messages={messages} 
          onSendMessage={handleSendMessage}
          isMichaelTyping={isMichaelTyping}
          onJoin={(n) => { const clean = sanitizeName(n); setAttendeeName(clean); attendeeNameRef.current = clean; }}
          linkDropped={linkDropped}
          accessUrl={accessUrl}
        />
        
      </main>

      {/* Pre-drop exit-intent — a LINK-FREE "wait, don't miss free access" save.
          Hard-gated on !linkDropped so it can never show alongside/after the URL. */}
      {waitModal && !linkDropped && (
        <WaitModal
          open
          onClose={() => setWaitModal(false)}
          name={attendeeName}
        />
      )}

      {/* Access modal — exit-intent reminder + the big end-of-talk CTA. Gated on
          linkDropped so the access URL can never surface before the drop. */}
      {accessModal && linkDropped && (
        <AccessModal
          open
          onClose={() => setAccessModal(null)}
          accessUrl={accessUrl}
          headline={accessModal.headline}
          sub={accessModal.sub}
          cta={accessModal.cta}
        />
      )}
    </div>
  );
}