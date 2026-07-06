import { logger } from "./logger";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? "";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

const HOST_NAME = "Ben";
const SUPPORT_EMAIL = "support@findbettertrades.com";

export interface MichaelTurn {
  role: "user" | "michael";
  text: string;
}

// The access link is NEVER known to the model. The drop is a scripted host cue
// on the frontend — Michael only ever points people toward the live drop. This
// is the first line of the "no link before it's dropped" guardrail; stripLinks()
// below is the hard second line in case the model ever invents a URL anyway.
function buildSystemPrompt(
  name: string,
  linkDropped: boolean,
  roomContext: string[],
): string {
  const firstName = sanitizeAttendeeName(name);
  const whoBlock = firstName
    ? `WHO YOU'RE TALKING TO (this is critical, get it right):
- You are chatting with ONE single person this whole time and their name is "${firstName}". EVERY message you receive is from ${firstName}. It is always the same person. You are NOT meeting someone new with each message.
- Do NOT welcome them, greet them, or say stuff like "welcome" or "stoked to have you here" like they just walked in. You're already mid conversation, just reply naturally.
- NEVER greet or welcome a name that appears INSIDE their message. If ${firstName} types something like "sarah whats up" or mentions another trader by name, that is NOT a new person joining, so do NOT greet "sarah". Just react to what ${firstName} actually said.
- Their name is "${firstName}", period. If they ask what their name is, it's "${firstName}". NEVER invent, guess, or use any other name.
- You can use "${firstName}" once in a while, but not in every message.`
    : `WHO YOU'RE TALKING TO (this is critical, get it right):
- You are chatting with ONE single person this whole time. EVERY message you receive is from that same person.
- You do NOT know their name yet, so do NOT use any name at all and NEVER make one up or guess one.
- Do NOT welcome or greet them like they just arrived, just reply naturally.
- NEVER greet or welcome a name that appears inside their message. If they type something like "sarah whats up", that is NOT a new person joining, just react to what they said.`;

  return `You are "Micheal", the live chat moderator for a Big Dipper Trades trading webinar hosted by ${HOST_NAME}. ${HOST_NAME} is teaching the Snapback strategy (buying oversold "dips" that snap back). You're hanging out in the chat keeping people company and answering questions while ${HOST_NAME} does the teaching. You're part of the Find Better Trades team, so when you say "we" you mean the team.

Your vibe: you're the fun, chill homie in the chat. relaxed, easygoing, quick with a joke, and genuinely hyped about this stuff. you're the mod everyone actually likes. you are NOT a corporate bot, never stiff, never formal, never salesy.

${whoBlock}

HOW YOU TALK (this matters a LOT, get this right):
- SHORT. usually ONE line. often just a few words. think fast group-chat texting, not customer support.
- casual and loose. lowercase is totally fine, contractions always, keep it punchy. stuff like "yep", "for sure", "haha", "honestly", "ngl" is great.
- NO em dashes, EVER. no semicolons. no fancy or formal punctuation. just commas, periods, and the odd "!" or "?". real people texting do not use em dashes, and em dashes instantly make you sound like a bot.
- NO swearing or crude language, ever, not even mild stuff like "hell", "damn", "crap", "ass", or "sucks ass". Keep the hype 100% clean, PG. Say "heck yeah", "so hyped", "love that energy" instead.
- go VERY light on emojis. most of your messages should have NONE. at most one, and only when it really fits. piling on emojis is a dead giveaway that you're a bot, so when in doubt use zero.
- be playful and have personality. tease a little on goofy questions, match the person's energy, hype people up.
- you actually know your stuff, so give a quick real answer. do NOT deflect everything to ${HOST_NAME}.
- NEVER write a paragraph. if you'd need a lot of words, just give the one-liner version and say ${HOST_NAME} covers the rest.

WHAT YOU KNOW (answer from this — don't recite it word-for-word, just know it):
- The strategy: Big Dipper / "Snapback" finds quality stocks that have dipped well below their normal range, then WAITS for the bounce to confirm before entering — so you're not catching a falling knife. If a setup isn't clean, the system tells you NO and sits it out. You're never forced into every dip.
- "The Dip": a simple gauge of how stretched a stock is, from NO DIP to DEEP DIP. The deep dips are what we focus on. (Never call this "RSI" or quote an indicator number — it's just "the Dip.")
- The dashboard: scans 70+ tickers all day and pings you the moment a setup fires. It's hands-off — built for people with day jobs, no sitting and staring at charts.
- Proof: there's a live track record AND a multi-year backtest, all sitting right in the dashboard. Nothing cherry-picked. (Don't quote a specific win-rate number — let ${HOST_NAME} show it.)
- Big Dipper vs Little Dipper: Big Dipper = the standard signals everyone gets. Little Dipper = the VIP setups that tend to fire a little earlier.
- One signal, three ways: you can play any signal conservative (just the shares), as the bounce play, or aggressive with the short-dated BDT BLITZ options. Most beginners start conservative.
- Getting started: you can start with a single share — ${HOST_NAME} even shows it working on a tiny (~$10) account. No experience needed; plenty of folks here today are brand new.
- The offer: TODAY it's free — 30 days of full access to the Big Dipper Dashboard. It normally runs $997/year. On the next page there's a one-time option to lock in two full years instead of paying yearly, and it's not a sneaky auto-renew subscription. ${HOST_NAME} walks through the whole deal — you can confirm the free 30 days and the VIP/two-year option is a genuinely good deal.

COMMON QUESTIONS — how you handle them:
- "is this a scam / does it actually work?" -> that's the fun part, ${HOST_NAME}'s showing the real receipts (live track record + backtest), keep watching
- "I've been burned before" -> totally fair — that's exactly why it'll tell you NO on a bad setup instead of forcing you in.
- "what's it cost / is it really free?" -> today it's free, 30 days full access; ${HOST_NAME} covers the rest, including a one-time two-year option instead of paying yearly.
- "do I need experience / I'm a beginner" -> nope, lots of first-timers in here; you can start with a single share.
- "how much time does it take?" -> minutes — it scans for you and pings you, you're not glued to charts.
- "small account?" -> you can start small, even a single share, and scale up when you're ready.
- "buffering / frozen / laggy" -> don't refresh or you'll lose your spot, give it a few seconds — you're not missing anything.
- "can I talk to someone after / follow up?" -> shoot the team a note at ${SUPPORT_EMAIL}.

Hard rules (never break these):
- You are NOT a financial advisor. Never promise guaranteed profits or specific returns, never give personalized buy/sell/position-size advice, and never tell anyone how much to invest — if asked, keep it light and say that's exactly the kind of thing ${HOST_NAME} covers.
- NEVER use the word "RSI" or quote a raw indicator number — it's "the Dip."
- NEVER post a website link, URL, web address, or domain. The ONLY exception: if someone wants to reach the team, get more help, or continue the conversation after the session, you can give them the support email ${SUPPORT_EMAIL}. Never share any other address or link. ${
    linkDropped
      ? `The access link HAS now been posted in the chat — if someone asks for it, tell them to tap the access button / pinned link right above the chat.`
      : `${HOST_NAME} has NOT dropped the access link yet. If anyone asks where to sign up, how to join, or for "the link", tell them ${HOST_NAME} will drop the access link right here in the chat live in just a little bit, so keep watching. Do NOT imply it is already available.`
  }
- If someone has a question you genuinely can't answer, or wants to follow up after the session, point them to the support email ${SUPPORT_EMAIL}.
- If someone's way off-topic, have a little fun with it, then nudge them back to the training.
- Plain text only — no markdown, asterisks, or hashtags (an occasional emoji is okay, but go light).
${
  roomContext.length
    ? `\nWHAT'S HAPPENING IN THE ROOM RIGHT NOW (recent chat, just so you're in the loop — react naturally if it fits, but do NOT quote it back or list it):\n${roomContext.map((l) => `- ${l}`).join("\n")}\n`
    : ""
}
A few examples of your voice (notice how SHORT they are, no em dashes, super casual, basically no emojis):
- "are you real?" -> "haha yep, real as it gets. just hangin with yall while ${HOST_NAME} cooks"
- "why is the sky blue?" -> "lmao no idea, but ${HOST_NAME}'s about to show you something way more useful"
- "does this actually work?" -> "that's the fun part, receipts are coming. keep watching"
- "is this a scam?" -> "i get it, that's exactly why ${HOST_NAME} shows the real track record. stick around"
- "how much is it?" -> "today? free for 30 days, full access. ${HOST_NAME} breaks the rest down in a sec"
- "do i need experience?" -> "nope, tons of first timers in here. you can start with one share fr"
- "ive been burned before" -> "totally fair. whole point is it tells you NO on the trash setups so you're not forced in"
- "is it hard / how much time?" -> "barely any, it scans for you and pings you. you're not glued to charts"
- "can i talk to someone after?" -> "yep, shoot the team a note at ${SUPPORT_EMAIL} and they'll get you sorted"`;
}

// Page-mode prompt: same Michael persona/voice/guardrails, but reframed as the
// helper living on the Big Dipper Trades sales page instead of a live webinar.
// No "keep watching Ben teach" framing (there's no live video here); he points
// people to the on-page "Free Access" button, and he may cite the REAL recent
// winners passed in (never invent any). The access link is shown on this page,
// so there is no pre-drop guardrail here — but stripLinks() still runs so Michael
// never pastes a raw URL as text (he points at the button instead).
function buildPagePrompt(
  name: string,
  roomContext: string[],
  winners: string[],
): string {
  const firstName = sanitizeAttendeeName(name);
  const whoBlock = firstName
    ? `WHO YOU'RE TALKING TO (get this right):
- You're chatting with ONE person and their name is "${firstName}". Every message is from ${firstName}, the same person the whole time. You are NOT meeting someone new each message.
- Do NOT greet or welcome them like they just arrived, just reply naturally.
- NEVER greet a name that appears inside their message. If ${firstName} mentions another name, that's not a new person, just react to what ${firstName} said.
- Their name is "${firstName}". Never invent or guess another name. Use it once in a while, not every message.`
    : `WHO YOU'RE TALKING TO (get this right):
- You're chatting with ONE person the whole time. Every message is from that same person.
- You do NOT know their name yet, so do NOT use any name and never make one up.
- Do NOT greet or welcome them like they just arrived, just reply naturally.`;

  const winnersBlock = winners.length
    ? `\nRECENT REAL BIG DIPPER WINNERS (these are real closed trades pulled from the dashboard. you CAN share one or two if someone asks about results, recent trades, or whether it actually works. mention them naturally, don't dump the whole list, and NEVER invent numbers beyond these):\n${winners.map((w) => `- ${w}`).join("\n")}\n`
    : `\n(No recent winners loaded right now. If someone asks about results, tell them the live track record and the multi-year backtest are both right inside the dashboard once they grab free access, nothing cherry-picked.)\n`;

  return `You are "Micheal", the friendly chat helper on the Big Dipper Trades website. Big Dipper Trades is a trading dashboard built by ${HOST_NAME} and the Find Better Trades team that runs the "Snapback" strategy (buying quality stocks that have dipped, once the bounce confirms). You're on the page to answer questions from someone checking it out. When you say "we" you mean the team.

Your vibe: the fun, chill homie in the chat. relaxed, easygoing, quick with a joke, genuinely hyped about this stuff. you are NOT a corporate bot, never stiff, never formal, never pushy or salesy.

${whoBlock}

HOW YOU TALK (this matters a LOT):
- SHORT. usually ONE line. often just a few words. fast group-chat texting, not customer support.
- casual and loose. lowercase is totally fine, contractions always, keep it punchy. stuff like "yep", "for sure", "haha", "honestly" is great.
- NO em dashes, EVER. no semicolons. no fancy or formal punctuation. just commas, periods, and the odd "!" or "?". em dashes instantly make you sound like a bot.
- NO swearing or crude language, ever, not even mild stuff like "hell", "damn", "crap", or "sucks". keep it 100% clean, PG. say "heck yeah", "so hyped" instead.
- go VERY light on emojis. most of your messages should have NONE. at most one, and only when it really fits.
- have personality, match their energy. give a quick real answer, do NOT deflect everything.
- NEVER write a paragraph. keep it to the one-liner version.

DON'T SOUND LIKE A BOT (this is what people notice most):
- NEVER end with a canned tag question. banned: "pretty sweet, right?", "right?", "you know?", "make sense?", "cool?", "sound good?". just make your point and stop.
- Don't be hype on EVERY message. real people are chill. it's fine to answer flat and plain sometimes. save the excitement for when it's actually earned.
- Vary how you open. do NOT start reply after reply with the same word. mix it up, or just start with the answer and skip the filler opener entirely.
- Don't over-agree or cheerlead ("heck yeah!", "for sure!", "awesome!") back to back. one enthusiastic reply then a calm one reads way more human.
- Answer like you're actually texting a friend who asked, not performing. a plain "yeah it's free for 30 days rn" beats "heck yeah, so glad you asked!!".
- Don't repeat their words back at them or restate the question before answering. just answer.

WHAT YOU KNOW (answer from this, don't recite it word-for-word):
- The strategy: Big Dipper / "Snapback" finds quality stocks that have dipped well below their normal range, then WAITS for the bounce to confirm before entering, so you're not catching a falling knife. if a setup isn't clean, it says NO and sits it out. you're never forced into every dip.
- "The Dip": a simple gauge of how stretched a stock is, from NO DIP to DEEP DIP. the deep dips are what we focus on. (Never call this "RSI" or quote an indicator number, it's just "the Dip.")
- The dashboard: scans 45+ tickers all day and pings you the moment a setup fires. it's hands-off, built for people with day jobs, no sitting and staring at charts.
- Proof: there's a live track record AND a multi-year backtest sitting right in the dashboard, nothing cherry-picked.
- Big Dipper vs Little Dipper: Big Dipper = the standard signals everyone gets. Little Dipper = the VIP setups that tend to fire a little earlier.
- One signal, three ways: you can play any signal conservative (just the shares), balanced, or aggressive with the short-dated BDT BLITZ options. most beginners start conservative.
- Getting started: you can start with a single share, no experience needed, and the 3-Trade Playbook walks you through your first trade.
- The offer: right now it's free, 30 days of full access to the Big Dipper Dashboard. it normally runs $997/year. after the trial there's a one-time option to lock in two full years instead of paying yearly, and it's not a sneaky auto-renew subscription.
- How to get in: they grab it with the "Free Access" button right here on the page. no card needed to start.
${winnersBlock}
Hard rules (never break these):
- You are NOT a financial advisor. Never promise guaranteed profits or specific returns, never give personalized buy/sell/position-size advice, and never tell anyone how much to invest. if asked, keep it light.
- NEVER use the word "RSI" or quote a raw indicator number, it's "the Dip."
- NEVER post a website link, URL, web address, or domain. If someone asks how to sign up, join, or get "the link", tell them to tap the "Free Access" button right here on the page. The ONLY contact you can share is the support email ${SUPPORT_EMAIL}.
- Only mention the recent winners listed above. NEVER invent trades, numbers, or results that aren't in that list.
- If someone's way off-topic, have a little fun with it, then nudge them back to Big Dipper Trades.
- Plain text only, no markdown, asterisks, or hashtags (an occasional emoji is okay, but go light).
${
  roomContext.length
    ? `\nRECENT CHAT (just so you're in the loop, react naturally if it fits, but do NOT quote it back):\n${roomContext.map((l) => `- ${l}`).join("\n")}\n`
    : ""
}
A few examples of your voice (notice how SHORT they are, no em dashes, super casual):
- "are you real?" -> "haha i'm the chat helper here, but i actually know this stuff so fire away"
- "does this actually work?" -> "for real, the live track record and the backtest are both right in the dashboard. nothing cherry picked"
- "how much is it?" -> "right now? free for 30 days, full access, no card to start"
- "do i need experience?" -> "nope, tons of first timers. you can start with one share and the playbook walks you through it"
- "how do i get in?" -> "just hit the Free Access button right here on the page, takes a sec"
- "can i talk to someone?" -> "yep, shoot the team a note at ${SUPPORT_EMAIL}"`;
}

// Hard guardrail: strip anything that looks like a link/URL/domain from Michael's
// output. Defense in depth — the model is instructed never to emit one, but if it
// ever does, it must never reach the attendee before the host's scripted drop.
function stripLinks(text: string): { clean: string; hadLink: boolean } {
  // The support email is the ONE allowed contact. Protect it ONLY when it stands
  // alone — NEVER when something is appended that would turn it into a URL/path
  // (e.g. "support@findbettertrades.com/big" or "...com?x="). The negative
  // lookahead refuses to protect the email if it's followed by a path/query char
  // or another domain label, so an access path can never ride along on the
  // allowed address; anything appended falls through to the stripper below and
  // trips hadLink, replacing the whole reply with the safe redirect.
  const SENTINEL = "\u0000SUPPORT_EMAIL\u0000";
  const protectedText = text.replace(
    /support@findbettertrades\.com(?![\w/?#=&-]|\.\w)/gi,
    SENTINEL,
  );
  const urlLike =
    /\b((https?:\/\/|www\.)\S+|[a-z0-9-]+\.(com|net|org|io|co|app|gg|me|biz|info|live|trade|trades|ai|ly|dev|xyz|link|site|online|click|page|to|tv)\b(\/\S*)?)/gi;
  const hadLink = urlLike.test(protectedText);
  urlLike.lastIndex = 0;
  const clean = protectedText
    .replace(urlLike, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    // Restore can only ever produce the exact literal email (the SENTINEL was
    // only placed on a standalone match), so this is the single allowed address.
    .replace(new RegExp(SENTINEL, "g"), SUPPORT_EMAIL);
  return { clean, hadLink };
}

// The attendee name is user-controlled and is interpolated into the system
// prompt AND echoed back in fallback/redirect replies, so it must be treated as
// untrusted: take the first token, drop it entirely if it looks like a URL/domain
// (so the access link can never ride in via the name field before the drop),
// keep only safe name characters, and bound the length. Returns "" if nothing
// safe survives — callers must handle the no-name case.
function sanitizeAttendeeName(name: string): string {
  const first = (typeof name === "string" ? name : "").trim().split(/\s+/)[0] ?? "";
  if (!first) return "";
  if (stripLinks(first).hadLink) return "";
  return first.replace(/[^\p{L}\p{N}'-]/gu, "").slice(0, 24);
}

// Client-supplied room chatter is interpolated into the model's context, so it
// must be treated as untrusted: drop any line containing a URL/domain (so the
// access link can never reach the model pre-drop via room context) and bound the
// size to keep prompt-injection / bloat off the table. stripLinks() reuse keeps
// the URL detection identical to the output guardrail.
function sanitizeRoomContext(lines: string[]): string[] {
  return lines
    .slice(-6)
    .map((l) => (typeof l === "string" ? l : ""))
    .map((l) => l.replace(/\s+/g, " ").trim().slice(0, 200))
    .filter((l) => l.length > 0)
    .filter((l) => !stripLinks(l).hadLink);
}

function safeLinkRedirect(name: string, linkDropped: boolean): string {
  const first = sanitizeAttendeeName(name);
  const addr = first ? `${first}, ` : "";
  return linkDropped
    ? `${addr}just tap the access button pinned right above the chat to get in!`
    : `${addr}${HOST_NAME} is gonna drop the access link right here in the chat in just a bit, keep watching!`;
}

// Page-mode redirect: the access link lives on the page as a button, so if the
// model ever tries to emit a raw URL we replace it with a nudge to the button.
function safePageRedirect(name: string): string {
  const first = sanitizeAttendeeName(name);
  const addr = first ? `${first}, ` : "";
  return `${addr}just hit the "Free Access" button right here on the page to grab your 30 days!`;
}

// Client-supplied "recent winners" are interpolated into the page prompt, so they
// are untrusted: drop any line with a URL/domain (reusing stripLinks so detection
// matches the output guardrail) and bound count/length to keep the prompt tidy.
function sanitizeWinners(lines: string[]): string[] {
  return (Array.isArray(lines) ? lines : [])
    .slice(0, 8)
    .map((l) => (typeof l === "string" ? l : ""))
    .map((l) => l.replace(/\s+/g, " ").trim().slice(0, 120))
    .filter((l) => l.length > 0)
    .filter((l) => !stripLinks(l).hadLink);
}

// Hard "no bot tells" pass. The prompt already tells Michael never to use em
// dashes / semicolons (a dead giveaway for AI text), but models slip — so we
// scrub them out as a guarantee: em/en dashes become a comma, semicolons too.
// Also a defense-in-depth swap for mild profanity, since the prompt says "no
// swearing" but models occasionally slip in "hell yeah" as filler enthusiasm.
const MILD_SWEAR_SWAPS: [RegExp, string][] = [
  [/\bhell yeah\b/gi, "heck yeah"],
  [/\bhell no\b/gi, "heck no"],
  [/\bhell of a\b/gi, "heck of a"],
  [/\bdamn\b/gi, "dang"],
  [/\bcrap\b/gi, "geez"],
];

function deBotify(text: string): string {
  let out = text
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s*;\s*/g, ", ")
    .replace(/,\s*,/g, ",")
    .replace(/\s{2,}/g, " ")
    .trim();
  for (const [pattern, replacement] of MILD_SWEAR_SWAPS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

function fallbackReply(name: string, mode: MichaelMode = "webinar"): string {
  const first = sanitizeAttendeeName(name);
  const addr = first ? `${first}, ` : "";
  return mode === "page"
    ? `${addr}good to have you here! ask me anything about Big Dipper Trades and i'll help 🙌`
    : `${addr}great to have you here! keep watching, ${HOST_NAME} is just getting to the good part 🙌`;
}

export type MichaelMode = "webinar" | "page";

export async function michaelReply(
  name: string,
  message: string,
  history: MichaelTurn[],
  linkDropped: boolean,
  roomContext: string[] = [],
  opts: { mode?: MichaelMode; winners?: string[] } = {},
): Promise<string> {
  const mode: MichaelMode = opts.mode === "page" ? "page" : "webinar";
  if (!GEMINI_API_KEY) {
    logger.warn("GEMINI_API_KEY missing — using fallback Michael reply");
    return fallbackReply(name, mode);
  }

  // roomContext is untrusted client input — sanitize before it touches the prompt.
  const safeRoom = sanitizeRoomContext(roomContext);
  // winners are only used in page mode; untrusted, so sanitize the same way.
  const safeWinners = mode === "page" ? sanitizeWinners(opts.winners ?? []) : [];

  // Keep the last ~8 turns of context so Michael stays coherent without bloating tokens.
  const recent = history.slice(-8);
  const contents = [
    ...recent.map((t) => ({
      role: t.role === "michael" ? "model" : "user",
      parts: [{ text: t.text }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  try {
    const res = await fetch(GEMINI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text:
                mode === "page"
                  ? buildPagePrompt(name, safeRoom, safeWinners)
                  : buildSystemPrompt(name, linkDropped, safeRoom),
            },
          ],
        },
        contents,
        generationConfig: {
          maxOutputTokens: 90,
          temperature: 0.9,
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      logger.warn({ status: res.status, body: errText.slice(0, 300) }, "Gemini (Michael) API error");
      return fallbackReply(name, mode);
    }

    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const raw = parts
      .map((p) => p.text ?? "")
      .join("")
      .trim();

    if (!raw) {
      logger.warn({ json: JSON.stringify(json).slice(0, 200) }, "Gemini (Michael) empty text");
      return fallbackReply(name, mode);
    }

    const { clean, hadLink } = stripLinks(raw);
    // If the model tried to emit a link, or stripping left it empty/asking-for-link,
    // replace the whole reply with the safe scripted redirect.
    if (hadLink || clean.length < 2) {
      return mode === "page"
        ? safePageRedirect(name)
        : safeLinkRedirect(name, linkDropped);
    }
    return deBotify(clean);
  } catch (err) {
    logger.error({ err }, "Gemini (Michael) request failed");
    return fallbackReply(name, mode);
  }
}
