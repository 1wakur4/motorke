// Private-seller plumbing.
//
// A regular account gets a mirror Dealer row (type PRIVATE, slug u-<handle>)
// so every existing inventory path — cards, hubs, search, sitemap, detail
// page — works unchanged. The user links to it via User.dealerId.
//
// Note on PUBLIC_ONLY_VERIFIED_DEALERS: that flag filters on
// dealer.verified / verificationStatus, which is written for *dealerships*.
// A PRIVATE mirror row now starts unverified, so turning that flag on would
// hide every self-posted car from search. If it is ever enabled, the filter
// has to become "verified OR type = PRIVATE" at the ~12 places it is applied.
//
// Posting is open now. Identity proof moved to *after* the first listing,
// because a gate before it meant nobody posted at all. What replaces the gate
// is live moderation: listings go out immediately, sit in the review queue,
// buyers can report them, and a suspected scammer gets suspended — which now
// actually pulls their stock down (see dealers.active).

import { db } from "@/lib/db";
import { SEO_COUNTIES } from "@/lib/seo-car-slug";

/** Active cars allowed, by how much we have learned to trust the account. */
export const PRIVATE_LISTING_LIMIT = 2; // phone confirmed + an approved listing
export const PRIVATE_LISTING_LIMIT_NEW = 1; // everything else

export function countyFromLabel(label) {
  const l = String(label || "").toLowerCase();
  return SEO_COUNTIES.find((c) => l.includes(c.toLowerCase())) || "Nairobi";
}

export function isPrivateDealer(dealer) {
  return dealer?.type === "PRIVATE";
}

/** handle from a mirror dealer slug ("u-johndoe" -> "johndoe"); null otherwise */
export function handleFromDealerSlug(slug) {
  return slug && slug.startsWith("u-") ? slug.slice(2) : null;
}

/**
 * Phone OTP confirmation is stored in the Setting table (key
 * `phone-verified:<userId>`), not on the user row — the same place the
 * account page writes it.
 */
export async function isPhoneVerified(userId) {
  if (!userId) return false;
  const row = await db.setting.findUnique({ where: { key: `phone-verified:${userId}` } });
  return Boolean(row?.value);
}

/**
 * One car until the account has a confirmed phone and a listing that survived
 * review, then two. Cheap to check, and it caps the blast radius of a burner
 * account at a single listing.
 */
export async function privateListingCapFor(user) {
  if (!user?.dealerId) return PRIVATE_LISTING_LIMIT_NEW;
  const [phoneOk, approved] = await Promise.all([
    isPhoneVerified(user.id),
    db.car.count({ where: { dealerId: user.dealerId, listingStatus: "APPROVED" } }),
  ]);
  return phoneOk && approved > 0 ? PRIVATE_LISTING_LIMIT : PRIVATE_LISTING_LIMIT_NEW;
}

/**
 * @param {{ id, name, email, handle, phone, whatsapp, locationLabel, bio, emailVerified, dealerId, role }} user
 * @returns {Promise<{ dealer } | { error }>}
 */
export async function ensurePrivateDealerFor(user) {
  if (user.role !== "BUYER") {
    return { error: "Only regular accounts list cars themselves — dealers use the dealer dashboard." };
  }
  if (!user.handle) return { error: "Pick a profile handle first (account page)." };
  // Email and phone are the whole gate now. A throwaway address is easy to
  // spot in the queue; a confirmed phone number is the one thing a scammer
  // cannot cheaply reuse.
  if (!user.emailVerified) return { error: "Confirm your email first — the link is in your inbox." };
  if (!(await isPhoneVerified(user.id))) {
    return {
      error:
        "Confirm your phone number on your account page. It takes a minute, and it is what lets a buyer trust a private seller.",
    };
  }

  if (user.dealerId) {
    const linked = await db.dealer.findUnique({ where: { id: user.dealerId } });
    if (linked?.type !== "PRIVATE") {
      return linked
        ? { error: "This account is linked to a dealership." }
        : { error: "Account is in a strange state — please contact us." };
    }
    if (linked.active === false) {
      return { error: "This account is suspended. Contact us if you think that is a mistake." };
    }
    return { dealer: linked };
  }

  const slug = `u-${user.handle}`;
  const county = countyFromLabel(user.locationLabel);

  let dealer = await db.dealer.findUnique({ where: { slug } });
  if (dealer?.active === false) {
    return { error: "This account is suspended. Contact us if you think that is a mistake." };
  }
  if (!dealer) {
    dealer = await db.dealer.create({
      data: {
        name: user.name,
        slug,
        phone: user.phone || "",
        whatsapp: user.whatsapp || null,
        email: user.email,
        location: user.locationLabel || county,
        county,
        description: user.bio || null,
        type: "PRIVATE",
        // Not pre-verified any more: "Verified" on a private seller has to
        // mean we checked something, or the badge is worth nothing to a buyer.
        verified: false,
        verificationStatus: "PENDING",
      },
    });
  }
  await db.user.update({ where: { id: user.id }, data: { dealerId: dealer.id } });
  return { dealer };
}
