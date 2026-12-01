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

// Listing count is not capped. A normal account can have as many cars live as
// it wants, and can post at any time. What limits a bad actor instead is the
// review queue, buyer reports, and suspension, all of which pull stock down
// immediately (see listing-removal.js, seller-suspension.js). A cap of 1-2 cars
// only ever punished a genuine seller with two cars to move.

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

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
 * @deprecated kept for the tests that still import it; there is no cap.
 * Returns Infinity so any `count >= cap` check is never true.
 */
export async function privateListingCapFor() {
  return Infinity;
}

/**
 * @param {{ id, name, email, handle, phone, whatsapp, locationLabel, bio, emailVerified, dealerId, role }} user
 * @returns {Promise<{ dealer } | { error }>}
 */
export async function ensurePrivateDealerFor(user) {
  if (user.role === "DEALER") return ensureDealerShopFor(user);
  if (user.role !== "BUYER") {
    return { error: "Only dealer and regular accounts can list cars." };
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

/**
 * The Dealer row a DEALER-role account lists against.
 *
 * A dealer signs up with a business (see /api/auth/signup), so the row should
 * already exist. The repair path below covers the accounts an admin created
 * before that was true: rather than dead-ending a dealer who has the role but
 * no shop, mint one from the user record and leave it unverified, which is the
 * honest state until they fill in place and hours on /business.
 *
 * @returns {Promise<{ dealer } | { error }>}
 */
export async function ensureDealerShopFor(user) {
  if (user.dealerId) {
    const linked = await db.dealer.findUnique({ where: { id: user.dealerId } });
    if (linked) {
      if (linked.active === false) {
        return { error: "This business account is suspended. Contact us if you think that is a mistake." };
      }
      return { dealer: linked };
    }
  }

  const base = slugify(user.name || user.email || "dealer");
  let dealer = null;
  for (let attempt = 0; attempt < 6 && !dealer; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${Date.now()}-${attempt}`;
    try {
      dealer = await db.dealer.create({
        data: {
          name: user.name || user.email,
          slug,
          phone: user.phone || "",
          whatsapp: user.whatsapp || null,
          email: user.email,
          county: countyFromLabel(user.locationLabel),
          location: user.locationLabel || countyFromLabel(user.locationLabel),
          description: user.bio || null,
          type: "DEALERSHIP",
          verified: false,
          verificationStatus: "PENDING",
        },
      });
    } catch (err) {
      if (err?.code !== "P2002") throw err;
    }
  }
  if (!dealer) return { error: "Could not set up the business profile. Please contact us." };

  await db.user.update({ where: { id: user.id }, data: { dealerId: dealer.id } });
  return { dealer };
}
