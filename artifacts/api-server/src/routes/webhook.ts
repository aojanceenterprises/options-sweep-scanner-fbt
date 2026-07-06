import { Router, type IRouter, type Request } from "express";
import { randomUUID, createHmac, timingSafeEqual } from "crypto";
import { eq } from "drizzle-orm";
import { db, usersTable, webhookEventsTable, TIER_RANK } from "@workspace/db";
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

const EXACT_PRODUCT_TIERS: Record<string, UserTier> = {
  "big dipper signals lifetime": "lifetime",
  "big dipper signals vip":      "pro",
  "big dipper signals 2-year":   "standard",
};

function productToTier(productName: string): UserTier | null {
  const lower = productName.toLowerCase().trim();
  if (EXACT_PRODUCT_TIERS[lower]) return EXACT_PRODUCT_TIERS[lower]!;
  if (!lower.includes("big dipper")) return null;
  if (lower.includes("lifetime"))                             return "lifetime";
  if (lower.includes("vip") || lower.includes("pro"))        return "pro";
  if (lower.includes("2-year") || lower.includes("standard") || lower.includes("signal")) return "standard";
  return null;
}

// ─── Verify request authenticity ──────────────────────────────────────────────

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
  const cfSig = req.headers["x-webhook-clickfunnels-signature"] as string | undefined;
  const cfTimestamp = req.headers["x-webhook-clickfunnels-timestamp"] as string | undefined;
  if (cfSig) {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!rawBody) return false;
    const secrets = [
      process.env.CF_WEBHOOK_SECRET,
      process.env.CF_WEBHOOK_SECRET_2,
    ].filter(Boolean) as string[];
    for (const cfSecret of secrets) {
      const computed = createHmac("sha256", cfSecret)
        .update(cfTimestamp ?? "")
        .update(".")
        .update(rawBody)
        .digest("hex");
      if (timingSafeCompare(cfSig, computed)) return true;
    }
    return false;
  }

  const appSecret = process.env.WEBHOOK_SECRET;
  if (!appSecret) return true;
  const fromHeader = req.headers["x-webhook-secret"] as string | undefined;
  const fromQuery  = req.query["secret"] as string | undefined;
  return (fromHeader !== undefined && timingSafeCompare(fromHeader, appSecret))
      || (fromQuery  !== undefined && timingSafeCompare(fromQuery, appSecret));
}

// ─── Normalize payload ────────────────────────────────────────────────────────

function detectSource(req: Request): string {
  if (req.headers["x-webhook-clickfunnels-signature"]) return "clickfunnels";
  if (req.headers["x-webhook-secret"]) return "make";
  return "direct";
}

interface NormalizedEvent {
  event: "purchase" | "refund" | "optin" | "unknown";
  email: string | null;
  productName: string | null;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  referralSource: string | null;
}

// Extract referral source from a CF webhook payload.
// Priority: custom_attributes.utm_source → visits.last_visit_with_utm.utm_source → affiliate.name
function extractUtmSource(body: Record<string, unknown>): string | null {
  const data = (body.data ?? body.resource_data ?? {}) as Record<string, unknown>;
  const innerData = (data.data ?? {}) as Record<string, unknown>;
  const contact = (data.contact ?? innerData.contact ?? {}) as Record<string, unknown>;
  const customAttrs = (contact.custom_attributes ?? contact.customAttributes ?? {}) as Record<string, unknown>;
  const visits = (data.visits ?? contact.visits ?? {}) as Record<string, unknown>;
  const lastUtmVisit = (visits.last_visit_with_utm ?? {}) as Record<string, unknown>;
  const affiliate = (data.affiliate ?? {}) as Record<string, unknown>;

  const candidates = [
    // Best: UTM params set explicitly on the link the customer clicked
    customAttrs.utm_source,
    customAttrs.utmSource,
    contact.utm_source,
    lastUtmVisit.utm_source,
    data.utm_source,
    innerData.utm_source,
    body.utm_source,
    // Fallback: CF affiliate name (e.g. "FBT SMS Subscriber", "FBT | Ryan Brooks")
    affiliate.name,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim().slice(0, 200);
  }
  return null;
}

function normalizePayload(body: Record<string, unknown>): NormalizedEvent {
  if (typeof body.event_type === "string") {
    const eventType = body.event_type.toLowerCase();
    const data = (body.data ?? body.resource_data ?? {}) as Record<string, unknown>;

    let email: string | null = null;
    let firstName: string | null = null;
    let lastName: string | null = null;
    let phone: string | null = null;

    // form_submission.created nests submission data one level deeper: body.data.data
    const innerData = (data.data ?? {}) as Record<string, unknown>;

    // contact lives at data.contact (contact.created) OR data.data.contact (form_submission.created)
    const contact = (data.contact ?? innerData.contact) as Record<string, unknown> | undefined;

    const rawEmail = contact?.email_address ?? contact?.email;
    if (rawEmail) {
      email = String(rawEmail).toLowerCase().trim();
    } else {
      const profiles = data.contact_profiles as Array<Record<string, unknown>> | undefined;
      const pe = profiles?.[0]?.email_address ?? profiles?.[0]?.email;
      if (pe) email = String(pe).toLowerCase().trim();
    }

    if (contact) {
      if (contact.first_name) firstName = String(contact.first_name).trim() || null;
      if (contact.last_name)  lastName  = String(contact.last_name).trim()  || null;
      // phone can be inside contact OR at the data.data level (form_submission)
      const rawPhone = contact.phone_number ?? contact.phone ?? contact.phone1
                    ?? innerData.phone_number ?? innerData.phone;
      if (rawPhone) phone = String(rawPhone).trim() || null;
    }

    let productName: string | null = null;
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

    const event =
      eventType.includes("refund")                              ? "refund"
      : eventType.includes("completed") || eventType.includes("purchase") || eventType.includes("activated") ? "purchase"
      : eventType.includes("order.created")                     ? "purchase"
      : eventType.includes("subscribed") || eventType.includes("optin") || eventType.includes("contact") ? "optin"
      : eventType.includes("form_submission") || eventType.includes("form.submission") ? "optin"
      : "unknown";

    return { event, email, productName, firstName, lastName, phone, referralSource: extractUtmSource(body) };
  }

  const email       = typeof body.email     === "string" ? body.email.toLowerCase().trim() : null;
  const productName = typeof body.product   === "string" ? body.product : null;
  const firstName   = typeof body.firstName === "string" ? body.firstName.trim() || null : null;
  const lastName    = typeof body.lastName  === "string" ? body.lastName.trim()  || null : null;
  const phone       = typeof body.phone     === "string" ? body.phone.trim()     || null : null;
  const rawEvent    = typeof body.event     === "string" ? body.event.toLowerCase() : "";
  const event =
    rawEvent.includes("refund")                                   ? "refund"
    : rawEvent.includes("purchase") || rawEvent.includes("order") ? "purchase"
    : rawEvent.includes("optin") || rawEvent.includes("free")     ? "optin"
    : "unknown";

  return { event, email, productName, firstName, lastName, phone, referralSource: extractUtmSource(body) };
}

// ─── POST /api/webhooks/clickfunnels ──────────────────────────────────────────

router.post("/webhooks/clickfunnels", async (req, res) => {
  if (!verifySecret(req)) {
    req.log.warn("Webhook rejected: invalid secret");
    res.status(401).json({ error: "Invalid secret" });
    return;
  }

  const normalized = normalizePayload(req.body as Record<string, unknown>);
  const source = detectSource(req);
  req.log.info({ ...normalized, source }, "Webhook received");

  if (!normalized.email) {
    res.status(400).json({ error: "No email in payload" });
    return;
  }

  const email = normalized.email;

  // ── PURCHASE or OPTIN ─────────────────────────────────────────────────────
  if (normalized.event === "purchase" || normalized.event === "optin") {
    // Optin with no product = free trial sign-up via the CF lead form.
    // Purchase must map to a recognized BDT product; unrecognized products are ignored.
    let resolvedTier: UserTier | null = normalized.productName
      ? productToTier(normalized.productName)
      : null;

    if (!resolvedTier && normalized.event === "optin") {
      // Bare optin (no product name) → grant free 30-day trial
      resolvedTier = "free";
    }

    if (!resolvedTier) {
      req.log.warn({ email, productName: normalized.productName, event: normalized.event }, "Webhook ignored — product not recognized as a BDT product");
      await db.insert(webhookEventsTable).values({
        id: randomUUID(),
        email,
        event: "unknown",
        productName: normalized.productName ?? undefined,
        source,
        rawPayload: JSON.stringify(req.body),
      });
      res.json({ ok: true, note: "Product not recognized — no access granted" });
      return;
    }

    const grantedTier: UserTier = resolvedTier;
    const expiry = tierExpiry(grantedTier);

    const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, email));

    // Build profile update (always freshen name/phone if provided; set referralSource once)
    const profilePatch: Record<string, unknown> = { updatedAt: new Date() };
    if (normalized.firstName)     profilePatch.firstName     = normalized.firstName;
    if (normalized.lastName)      profilePatch.lastName      = normalized.lastName;
    if (normalized.phone)         profilePatch.phone         = normalized.phone;
    if (normalized.referralSource) profilePatch.referralSource = normalized.referralSource;

    if (existing) {
      const existingTier = existing.tier as UserTier;

      // One free trial per email, ever. A bare opt-in (grantedTier "free") must
      // never re-grant trial access to an email that already burned it — even
      // after a refund reset their tier back to "none". Paid purchases are
      // unaffected; this only blocks the free-tier re-grant path.
      if (grantedTier === "free" && existing.freeTrialUsedAt) {
        req.log.info({ email }, "Bare opt-in ignored — free trial already used by this email");
        await db.insert(webhookEventsTable).values({
          id: randomUUID(),
          email,
          event: "unknown",
          productName: normalized.productName ?? undefined,
          source,
          rawPayload: JSON.stringify(req.body),
        });
        res.json({ ok: true, note: "Free trial already used by this email — no access granted" });
        return;
      }

      const newTier = (TIER_RANK[grantedTier] ?? 0) > (TIER_RANK[existingTier] ?? 0)
        ? grantedTier
        : existingTier;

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
        .set({
          ...profilePatch,
          tier: newTier,
          tierExpiresAt: newExpiry,
          freeTrialUsedAt: existing.freeTrialUsedAt ?? (newTier === "free" ? new Date() : null),
        })
        .where(eq(usersTable.email, email));

      req.log.info({ email, tier: newTier, expiresAt: newExpiry }, "User tier updated");
    } else {
      await db.insert(usersTable).values({
        id: randomUUID(),
        email,
        firstName:      normalized.firstName      ?? undefined,
        lastName:       normalized.lastName       ?? undefined,
        phone:          normalized.phone          ?? undefined,
        referralSource: normalized.referralSource ?? undefined,
        tier: grantedTier,
        tierExpiresAt: expiry,
        freeTrialUsedAt: grantedTier === "free" ? new Date() : null,
      });
      req.log.info({ email, tier: grantedTier, expiresAt: expiry }, "New user created");
    }

    // Log webhook event
    await db.insert(webhookEventsTable).values({
      id: randomUUID(),
      email,
      event:          normalized.event,
      productName:    normalized.productName    ?? undefined,
      tier:           grantedTier,
      source,
      referralSource: normalized.referralSource ?? undefined,
      rawPayload:     JSON.stringify(req.body),
    });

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

    await db.insert(webhookEventsTable).values({
      id: randomUUID(),
      email,
      event: "refund",
      productName: normalized.productName ?? undefined,
      tier: newTier,
      source,
      rawPayload: JSON.stringify(req.body),
    });

    req.log.info({ email, revokedTier, newTier }, "User tier revoked (refund)");
    res.json({ ok: true, email, tier: newTier });
    return;
  }

  // Log unknown events too — useful for debugging new CF event types
  await db.insert(webhookEventsTable).values({
    id: randomUUID(),
    email,
    event: normalized.event,
    productName: normalized.productName ?? undefined,
    source,
    rawPayload: JSON.stringify(req.body),
  });

  req.log.warn({ event: normalized.event }, "Unknown webhook event — logged");
  res.json({ ok: true, note: "Event logged" });
});

export default router;
