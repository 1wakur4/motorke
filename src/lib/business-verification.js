// src/lib/business-verification.js
// What "verified dealer" now means on BIDGARI: we know exactly where you are,
// and we know when someone is standing there.
//
// The badge used to be handed out on a name, a phone number and an admin's
// reading of a form. Neither of those two facts was ever required, so a
// "verified" dealer could have no pin and no hours — which is the state most
// of these profiles are actually in today. This is the checklist an approver
// sees, the gate a dealer must pass to apply, and the reason string they get
// when they cannot.

import { db } from "@/lib/db";
import { weekIsComplete, normalizeWeek } from "@/lib/business-hours";
import { inValidKenyaRange } from "@/lib/geocode";

/** A pin inside Kenya plus an address the buyer can read. */
export function locationIsExact(dealer) {
  if (!dealer) return false;
  const coords =
    Number.isFinite(dealer.lat) && Number.isFinite(dealer.lng) && inValidKenyaRange(dealer.lat, dealer.lng);
  const readable = Boolean(dealer.address?.trim()) || Boolean(dealer.location?.trim());
  return coords && readable;
}

export function businessReadiness(dealer) {
  const locationOk = locationIsExact(dealer);
  const hoursOk = weekIsComplete(dealer?.openHours);
  const missing = [];
  if (!locationOk) {
    missing.push(
      !Number.isFinite(dealer?.lat) || !Number.isFinite(dealer?.lng)
        ? "an exact location — drop a pin or paste the Google Maps link to your yard"
        : "a street or estate address to go with that pin"
    );
  }
  if (!hoursOk) missing.push("your opening hours for every day of the week");
  return { locationOk, hoursOk, missing, complete: locationOk && hoursOk };
}

/**
 * The dealer row a verification application should be judged on. Private
 * mirror dealers have no premises, so they are exempt by construction — the
 * gate is for businesses a buyer drives to.
 */
export async function readinessForUser(userId) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      dealerId: true,
      dealer: {
        select: { id: true, type: true, lat: true, lng: true, address: true, location: true, openHours: true, county: true },
      },
    },
  });
  if (!user) return { needed: false, complete: true, missing: [], dealer: null };

  if (!user.dealerId || user.dealer?.type === "PRIVATE") {
    return { needed: false, complete: true, missing: [], dealer: user.dealer || null };
  }
  const r = businessReadiness(user.dealer);
  return { ...r, needed: true, dealer: user.dealer };
}

/** Rows the approvals queue shows next to each applicant. */
export function readinessBadges(dealer) {
  const week = normalizeWeek(dealer?.openHours);
  const openDays = week.filter((d) => !d.closed).length;
  return {
    locationOk: locationIsExact(dealer),
    hoursOk: weekIsComplete(dealer?.openHours),
    openDays,
  };
}
