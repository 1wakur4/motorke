// Seller suspension — the thing that makes an admin "ban" mean something.
//
// `users.active` existed before this and the admin toggle flipped it, but no
// listing query ever read it, so a suspended seller's cars stayed on the
// site. Rather than splice a dealer filter into the eleven places that build
// a car query (where it would be easy to forget one), suspension flips
// availability, which is already the universal gate: search, hubs, homepage,
// sitemap, detail page, OG images and the WhatsApp bot all honour it today.
//
// The cars we hide are marked so unsuspending restores exactly what was
// live before — not the ones the seller had already sold.

import { db } from "@/lib/db";
import { revalidateTag } from "next/cache";

const HIDDEN_MARK = "suspended";

function touchCaches() {
  // "cars" is the broad one; homepage and hubs derive from the same rows.
  for (const tag of ["cars", "homepage", "seo-hubs"]) {
    try {
      revalidateTag(tag);
    } catch {
      /* outside a request scope: the next timed revalidation will catch up */
    }
  }
}

/**
 * Suspend a seller: account off, mirror dealer flagged inactive, sessions
 * killed, live stock hidden with a marker so it can be restored.
 */
export async function suspendSeller({ userId, reason = "", adminId = null, code = "ACCOUNT_SUSPENDED" }) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, dealerId: true } });
  if (!user) return { error: "No such user" };

  const mark = `${HIDDEN_MARK}:${userId}`;

  const [, , , hidden] = await db.$transaction([
    db.user.update({
      where: { id: userId },
      data: { active: false },
    }),
    user.dealerId
      ? db.dealer.update({ where: { id: user.dealerId }, data: { active: false } })
      : Promise.resolve(null),
    db.session.deleteMany({ where: { userId } }),
    db.car.updateMany({
      where: { dealerId: user.dealerId, available: true },
      // The marker leads the string so unsuspend can find exactly these rows;
      // the sentence after it is what the seller sees in their dashboard.
      data: {
        available: false,
        soldAt: null,
        listingStatus: "REJECTED",
        moderationNote: `${mark} — account suspended, so this listing is off the site.`,
        removedReason: code,
        removedAt: new Date(),
        removedBy: adminId,
      },
    }),
  ]);

  // One in-app notice on the account itself: the seller needs to learn this
  // from us, not from a buyer who could not reach them.
  await db.notification
    .create({
      data: {
        userId,
        type: "ACCOUNT_SUSPENDED",
        title: "Account suspended",
        message: "Your BIDGARI account is suspended and your live listings are off the site.",
        link: "/account",
      },
    })
    .catch(() => null);

  touchCaches();
  return { ok: true, hiddenListings: hidden?.count ?? 0, reason };
}

/**
 * Lift a suspension. Only the listings this mechanism hid come back; a car
 * the seller had marked sold stays sold.
 */
export async function unsuspendSeller({ userId }) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, dealerId: true } });
  if (!user) return { error: "No such user" };

  const mark = `${HIDDEN_MARK}:${userId}`;

  const [, , restored] = await db.$transaction([
    db.user.update({ where: { id: userId }, data: { active: true } }),
    user.dealerId
      ? db.dealer.update({ where: { id: user.dealerId }, data: { active: true } })
      : Promise.resolve(null),
    db.car.updateMany({
      where: { dealerId: user.dealerId, available: false, moderationNote: { startsWith: mark } },
      data: {
        available: true,
        moderationNote: null,
        listingStatus: "PENDING_REVIEW",
        removedReason: null,
        removedAt: null,
        removedBy: null,
      },
    }),
  ]);

  touchCaches();
  return { ok: true, restoredListings: restored?.count ?? 0 };
}

/** How much live stock a seller has out — used by the queue and the profile. */
export async function liveListingCount(dealerId) {
  if (!dealerId) return 0;
  return db.car.count({ where: { dealerId, available: true } });
}
