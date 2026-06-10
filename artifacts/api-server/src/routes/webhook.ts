import { Router, type IRouter, type Request } from "express";
import { randomUUID, createHmac, timingSafeEqual } from "crypto";
import { eq } from "drizzle-orm";
import { db, usersTable, TIER_RANK } from "@workspace/db";
import type { UserTier } from "@workspace/db";

const router: IRouter = Router();

// ─── Expiry helpers ───────────────────────────────────────────────────────────

function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

function addYears(d: Date, years: number): Date {
  const r = new Date(d);
  r.setFullYear(r.getFullYear() + years);
  return r;
}

function tierExpiry(tier: UserTier): Date | null {
  const now = new Date();
  switch (tier) {
    case "free":     return addDays(now, 30);
    case "standard": return addYears(now, 2);
    case "pro":      return addYears(now, 2);
    case "lifetime": return null;
    default:         return null;
  }
}

// ─── Product name → tier mapping ─────────────────────────────────────────────
// "Big Dipper Lifetime"  → lifetime
// "Big Dipper VIP"/"Pro" → pro
// "Big Dipper 2-Year"/"Standard"/"Signals" → standard
// "Big Dipper Free"/optin → free

function productToTier(productName: string): UserTier | null {
  const lower = productName.toLowerCase();
  if (lower.includes("lifetime"))                                          return "lifetime";
  if (lower.includes("vip") || lower.includes("pro"))                     return "pro";
  if (lower.includes("2-year") || lower.includes("standard") || lower.includes("signal") || lower.includes("dipper")) return "standard";
  if (lower.includes("free") || lower.includes("trial") || lower.includes("optin")) return "free";
  return null;
}

// ─── Verify request authenticity ──────────────────────────────────────────────
// Two supported paths:
//   1. CF native webhook (V2): CF-Signature-SHA256 header = "sha256=<hmac_hex>"
//      computed as HMAC-SHA256(CF_WEBHOOK_SECRET, rawBody)
//   2. Make.com / direct curl: x-webhook-secret header or ?secret= query param
//      must equal WEBHOOK_SECRET

function timingSafeCompare(a: string, b: string): boolean {
  try {
    const ab = Buffer.from(a);
    const bb = Buffer.from(b);
    if (ab.length !== bb.length) return false;
    return timingSafeEqual(ab, bb);
  } catch {
    return false;
  }
}

function verifySecret(req: Request): boolean {
  // Path 1 — ClickFunnels V2 HMAC signature
  // CF sends: x-webhook-clickfunnels-signature: <hex_hmac>
  // Computed as: HMAC-SHA256(CF_WEBHOOK_SECRET, rawBody)
  const cfSecret = process.env.CF_WEBHOOK_SECRET;
  const cfSig = req.headers["x-webhook-clickfunnels-signature"] as string | undefined;
  const cfTimestamp = req.headers["x-webhook-clickfunnels-timestamp"] as string | undefined;
  if (cfSecret && cfSig) {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!rawBody) {
      (req as Request & { log: { warn: (obj: object, msg: string) => void } }).log.warn({ rawBodyLen: 0 }, "CF verify: rawBody missing");
      return false;
    }
    // Try three common CF signing formulas and log which (if any) matches
    const body = rawBody;
    const ts = cfTimestamp ?? "";
    const v1 = createHmac("sha256", cfSecret).update(body).digest("hex");
    const v2 = createHmac("sha256", cfSecret).update(ts + ".").update(body).digest("hex");
    const v3 = createHmac("sha256", cfSecret).update(ts).update(body).digest("hex");
    (req as any).log.info({
      expected: cfSig,
      v1_body: v1,
      v2_ts_dot_body: v2,
      v3_ts_body: v3,
      rawBodyLen: body.length,
      timestamp: ts,
    }, "CF signature debug");
    return timingSafeCompare(cfSig, v1)
        || timingSafeCompare(cfSig, v2)
        || timingSafeCompare(cfSig, v3);
  }

  // Path 2 — simple secret header (Make.com / direct test curl)
  const appSecret = process.env.WEBHOOK_SECRET;
  if (!appSecret) return true; // neither configured → open (dev only)
  const fromHeader = req.headers["x-webhook-secret"] as string | undefined;
  const fromQuery  = req.query["secret"] as string | undefined;
  return (fromHeader !== undefined && timingSafeCompare(fromHeader, appSecret))
      || (fromQuery  !== undefined && timingSafeCompare(fromQuery, appSecret));
}

// ─── Normalize payload ────────────────────────────────────────────────────────
// Supports:
//   CF2 native:  { event_type: "order/purchase"|"order/refund"|"contact/subscribed", data: { contact: { email }, product: { name } } }
//   Make.com:    { event: "purchase"|"refund"|"optin", email, product }
//   Direct test: same as Make.com

interface NormalizedEvent {
  event: "purchase" | "refund" | "optin" | "unknown";
  email: string | null;
  productName: string | null;
}

function normalizePayload(body: Record<string, unknown>): NormalizedEvent {
  if (typeof body.event_type === "string") {
    const eventType = body.event_type.toLowerCase();
    const data = (body.data ?? body.resource_data ?? {}) as Record<string, unknown>;

    let email: string | null = null;
    const contact = data.contact as Record<string, unknown> | undefined;
    if (contact?.email) {
      email = String(contact.email).toLowerCase().trim();
    } else {
      const profiles = data.contact_profiles as Array<Record<string, unknown>> | undefined;
      if (profiles?.[0]?.email) email = String(profiles[0].email).toLowerCase().trim();
    }

    let productName: string | null = null;
    // Check paths in priority order:
    // 1. CF V2 real payload: line_items[0].original_product.name (confirmed from live webhook)
    // 2. CF V2 alt:          line_items[0].products_variant.name
    // 3. Older CF format:    data.product.name
    // 4. Older CF format:    data.products[0].name
    const lineItems = data.line_items as Array<Record<string, unknown>> | undefined;
    const firstItem = lineItems?.[0] as Record<string, unknown> | undefined;
    const origProduct = firstItem?.original_product as Record<string, unknown> | undefined;
    const variantProduct = firstItem?.products_variant as Record<string, unknown> | undefined;
    if (origProduct?.name) {
      productName = String(origProduct.name);
    } else if (variantProduct?.name) {
      productName = String(variantProduct.name);
    } else {
      const product = data.product as Record<string, unknown> | undefined;
      if (product?.name) {
        productName = String(product.name);
      } else {
        const products = data.products as Array<Record<string, unknown>> | undefined;
        if (products?.[0]?.name) productName = String(products[0].name);
      }
    }

    // CF V2 event names: one-time-order.completed, one_time_order.refunded,
    // order.created, order.completed, subscription.activated, contact.subscribed
    const event =
      eventType.includes("refund")                              ? "refund"
      : eventType.includes("completed") || eventType.includes("purchase") || eventType.includes("activated") ? "purchase"
      : eventType.includes("order.created")                     ? "purchase"
      : eventType.includes("subscribed") || eventType.includes("optin") || eventType.includes("contact") ? "optin"
      : "unknown";

    return { event, email, productName };
  }

  const email       = typeof body.email   === "string" ? body.email.toLowerCase().trim() : null;
  const productName = typeof body.product === "string" ? body.product : null;
  const rawEvent    = typeof body.event   === "string" ? body.event.toLowerCase() : "";
  const event =
    rawEvent.includes("refund")                                   ? "refund"
    : rawEvent.includes("purchase") || rawEvent.includes("order") ? "purchase"
    : rawEvent.includes("optin") || rawEvent.includes("free")     ? "optin"
    : "unknown";

  return { event, email, productName };
}

// ─── POST /api/webhooks/clickfunnels ──────────────────────────────────────────

router.post("/webhooks/clickfunnels", async (req, res) => {
  // Temporary: log all incoming headers so we can confirm what CF actually sends
  req.log.info({
    headers: Object.fromEntries(
      Object.entries(req.headers).filter(([k]) =>
        k.startsWith("cf-") || k.startsWith("x-") || k === "authorization"
      )
    ),
  }, "CF webhook incoming headers");

  if (!verifySecret(req)) {
    req.log.warn("Webhook rejected: invalid secret");
    res.status(401).json({ error: "Invalid secret" });
    return;
  }

  const normalized = normalizePayload(req.body as Record<string, unknown>);
  req.log.info(normalized, "Webhook received");

  if (!normalized.email) {
    res.status(400).json({ error: "No email in payload" });
    return;
  }

  const email = normalized.email;

  // ── PURCHASE or OPTIN ─────────────────────────────────────────────────────
  if (normalized.event === "purchase" || normalized.event === "optin") {
    const defaultTier: UserTier = normalized.event === "optin" ? "free" : "standard";
    const grantedTier: UserTier = (normalized.productName ? productToTier(normalized.productName) : null) ?? defaultTier;
    const expiry = tierExpiry(grantedTier);

    const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, email));

    if (existing) {
      // Only upgrade tier, never downgrade
      const existingTier = existing.tier as UserTier;
      const newTier = (TIER_RANK[grantedTier] ?? 0) > (TIER_RANK[existingTier] ?? 0)
        ? grantedTier
        : existingTier;

      // For lifetime, clear expiry; otherwise use whichever is later
      let newExpiry: Date | null = null;
      if (newTier !== "lifetime") {
        const existingExpiry = existing.tierExpiresAt;
        if (!existingExpiry || (expiry && expiry > existingExpiry)) {
          newExpiry = expiry;
        } else {
          newExpiry = existingExpiry;
        }
      }

      await db.update(usersTable)
        .set({ tier: newTier, tierExpiresAt: newExpiry, updatedAt: new Date() })
        .where(eq(usersTable.email, email));

      req.log.info({ email, tier: newTier, expiresAt: newExpiry }, "User tier updated");
    } else {
      await db.insert(usersTable).values({
        id: randomUUID(),
        email,
        tier: grantedTier,
        tierExpiresAt: expiry,
      });
      req.log.info({ email, tier: grantedTier, expiresAt: expiry }, "New user created");
    }

    res.json({ ok: true, email, tier: grantedTier, expiresAt: expiry?.toISOString() ?? null });
    return;
  }

  // ── REFUND ────────────────────────────────────────────────────────────────
  if (normalized.event === "refund") {
    const revokedTier = normalized.productName ? productToTier(normalized.productName) : null;

    const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, email));
    if (!existing) {
      res.json({ ok: true, note: "User not found — nothing to revoke" });
      return;
    }

    const existingTier = existing.tier as UserTier;

    // Downgrade one level based on what was refunded
    let newTier: UserTier = "none";
    if (revokedTier === "lifetime") {
      newTier = existingTier === "lifetime" ? "pro" : existingTier;
    } else if (revokedTier === "pro") {
      newTier = existingTier === "pro" ? "standard" : existingTier;
    } else if (revokedTier === "standard") {
      newTier = existingTier === "standard" ? "none" : existingTier;
    } else if (revokedTier === "free") {
      newTier = "none";
    } else {
      newTier = "none";
    }

    await db.update(usersTable)
      .set({
        tier: newTier,
        tierExpiresAt: newTier === "none" ? null : existing.tierExpiresAt,
        sessionToken: null,
        sessionExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(usersTable.email, email));

    req.log.info({ email, revokedTier, newTier }, "User tier revoked (refund)");
    res.json({ ok: true, email, tier: newTier });
    return;
  }

  req.log.warn({ event: normalized.event }, "Unknown webhook event — ignored");
  res.json({ ok: true, note: "Event ignored" });
});

export default router;
