---
name: One free trial per email
description: How BDT enforces a single free 30-day trial per email across refunds, and the admin override + expired-trial upgrade CTA.
---

# One free trial per email

`usersTable.freeTrialUsedAt` (timestamp, nullable) records when an email first
received a free-tier grant. It exists to stop trial-farming after a refund.

## The bug it fixes
Refunds reset a user's `tier` back to `"none"`. The webhook opt-in handler used to
compare only tier ranks, so a refunded user could re-submit the ClickFunnels opt-in
form with the same email and get a brand-new free 30-day trial. `freeTrialUsedAt`
closes that loop.

## Rules
- The block fires ONLY for a **bare opt-in** (no product name → `grantedTier === "free"`).
  If `existing.freeTrialUsedAt` is already set, the opt-in is logged as an "unknown"
  webhook event and NO access is granted.
- `freeTrialUsedAt` is set on the first-ever free-tier grant and **never overwritten**
  once set.
- **Paid repurchases are unaffected.** A real purchase resolves to a paid tier, skips
  the free-block branch entirely, and grants access immediately regardless of
  `freeTrialUsedAt`. So refunded users can always buy their way back in on their own;
  they only get the *free* trial back via a manual admin reset.

## Admin override
The admin panel shows a **RESET TRIAL** button per user (and a greyed "TRIAL NOT USED"
badge when `freeTrialUsedAt` is null). It clears `freeTrialUsedAt` via a guarded admin
endpoint and logs an admin webhook event, re-granting one more free trial on the next
opt-in. Nothing auto-resets — the one-trial rule holds unless an admin acts.

## Expired-trial login CTA
When a `tier === "free"` user whose `tierExpiresAt` has passed tries to log in, the
auth endpoint returns `expired: true` + `expiredTier`, and the login page renders a
highlighted "your 30-day trial ended, lock in 2 years at the special price" block with
an upgrade CTA (instead of a plain error). Expired PAID tiers get a generic "renew"
message, since the 2-year offer doesn't apply to them.
