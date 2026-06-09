import { Router, type IRouter, type Request } from "express";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import type { UserTier } from "@workspace/db";

const router: IRouter = Router();

// ─── Product → tier mapping ───────────────────────────────────────────────────
// Match against lower-cased product name.
// "Big Dipper Pro VIP" → pro
// "Big Dipper Signals" / "Big Dipper Standard" → signals

function productToTier(productName: string): UserTier | null {
  const lower = productName.toLowerCase();
  if (lower.includes("vip") || lower.includes("pro")) return "pro";
  if (lower.includes("signal") || lower.includes("standard") || lower.includes("dipper")) return "signals";
  return null;
}

// ─── Verify shared secret ─────────────────────────────────────────────────────
// Accepts secret in:
//   X-Webhook-Secret header  (CF2 custom header / Make.com HTTP module)
//   ?secret= query param     (easy testing via curl)

function verifySecret(req: Request): boolean {
  const expected = process.env.WEBHOOK_SECRET;
  if (!expected) return true; // no secret configured → accept all (dev mode)

  const fromHeader = req.headers["x-webhook-secret"] as string | undefined;
  const fromQuery = req.query["secret"] as string | undefined;
  return fromHeader === expected || fromQuery === expected;
}

// ─── Normalize payload ────────────────────────────────────────────────────────
// Supports three payload shapes:
//
// 1. ClickFunnels 2.0 native:
//    { event_type: "order/purchase", data: { contact: { email }, product: { name } } }
//    { event_type: "order/refund",   data: { contact: { email } } }
//
// 2. Make.com normalized (simple HTTP module):
//    { event: "purchase"|"refund", email: "...", product: "..." }
//
// 3. Direct test payload:
//    { event: "purchase"|"refund", email: "...", product: "..." }

interface NormalizedEvent {
  event: "purchase" | "refund" | "unknown";
  email: string | null;
  productName: string | null;
}

function normalizePayload(body: Record<string, unknown>): NormalizedEvent {
  // CF2 native format
  if (typeof body.event_type === "string") {
    const eventType = body.event_type.toLowerCase();
    const data = (body.data ?? body.resource_data ?? {}) as Record<string, unknown>;

    // Contact email: data.contact.email or data.contact_profiles[0].email
    let email: string | null = null;
    const contact = data.contact as Record<string, unknown> | undefined;
    if (contact?.email) {
      email = String(contact.email).toLowerCase().trim();
    } else {
      const profiles = data.contact_profiles as Array<Record<string, unknown>> | undefined;
      if (profiles?.[0]?.email) email = String(profiles[0].email).toLowerCase().trim();
    }

    // Product name: data.product.name or data.products[0].name
    let productName: string | null = null;
    const product = data.product as Record<string, unknown> | undefined;
    if (product?.name) {
      productName = String(product.name);
    } else {
      const products = data.products as Array<Record<string, unknown>> | undefined;
      if (products?.[0]?.name) productName = String(products[0].name);
    }

    const event =
      eventType.includes("refund") ? "refund"
      : eventType.includes("purchase") || eventType.includes("order") ? "purchase"
      : "unknown";

    return { event, email, productName };
  }

  // Make.com / direct format
  const email = typeof body.email === "string" ? body.email.toLowerCase().trim() : null;
  const productName = typeof body.product === "string" ? body.product : null;
  const rawEvent = typeof body.event === "string" ? body.event.toLowerCase() : "";
  const event =
    rawEvent.includes("refund") ? "refund"
    : rawEvent.includes("purchase") || rawEvent.includes("order") ? "purchase"
    : "unknown";

  return { event, email, productName };
}

// ─── POST /api/webhooks/clickfunnels ──────────────────────────────────────────

router.post("/webhooks/clickfunnels", async (req, res) => {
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

  if (normalized.event === "purchase") {
    const tier = normalized.productName ? productToTier(normalized.productName) : "signals";
    const grantedTier: UserTier = tier ?? "signals";

    const [existing] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, email));

    if (existing) {
      // Only upgrade, never downgrade on a new purchase
      const tierRank: Record<string, number> = { none: 0, signals: 1, pro: 2 };
      const newTier =
        (tierRank[grantedTier] ?? 0) > (tierRank[existing.tier] ?? 0)
          ? grantedTier
          : existing.tier as UserTier;

      await db
        .update(usersTable)
        .set({ tier: newTier, updatedAt: new Date() })
        .where(eq(usersTable.email, email));

      req.log.info({ email, tier: newTier }, "User tier updated (purchase)");
    } else {
      await db.insert(usersTable).values({
        id: randomUUID(),
        email,
        tier: grantedTier,
      });
      req.log.info({ email, tier: grantedTier }, "New user created (purchase)");
    }

    res.json({ ok: true, email, tier: grantedTier });
    return;
  }

  if (normalized.event === "refund") {
    const revokedTier = normalized.productName ? productToTier(normalized.productName) : null;

    const [existing] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, email));

    if (!existing) {
      res.json({ ok: true, note: "User not found — nothing to revoke" });
      return;
    }

    let newTier: UserTier = "none";
    if (revokedTier === "pro" && existing.tier === "pro") {
      // Refunding VIP → drop to signals (they still have the base product)
      newTier = "signals";
    } else if (revokedTier === "signals" && existing.tier === "signals") {
      newTier = "none";
    } else if (!revokedTier) {
      newTier = "none";
    } else {
      newTier = existing.tier as UserTier;
    }

    await db
      .update(usersTable)
      .set({
        tier: newTier,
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
