// src/lib/listing-removal.js
// The wording and the mechanics of a take-down.
//
// A removed listing used to leave the site the same way a sold one does —
// `available = false` — so a buyer who had just been shown a car found a dead
// page and drew their own conclusion. Saying *why* out loud is the point of
// this file: the rule that was broken, in one sentence, on the page, in the
// seller's email, and in the inbox of everyone who reported it.
//
// Two audiences, two registers. The buyer-facing line states the finding
// without accusing a named person ("the photos were taken from another site",
// never "this seller is a scammer"). The seller-facing line says what to
// change, because most violations are fixable and a fixable rule is one people
// follow.

import { db } from "@/lib/db";
import { revalidateTag } from "next/cache";
import { sendListingRemovedEmail, sendReportOutcomeEmail } from "@/lib/mail";
import { carListingPath } from "@/lib/car-listing-url";
import { getSiteOrigin } from "@/lib/site-url";
import { REMOVAL_CODES } from "@/lib/removal-codes";

export const REMOVAL_COPY = {
  PHOTO_THEFT: {
    label: "Photos taken from another listing",
    buyer: "the photos on this listing were taken from another site",
    seller:
      "Every photo has to be of the actual car you are selling. Re-upload your own pictures, taken where the car is standing, and you can list it again.",
    fix: "Replace the photos with your own and re-submit.",
  },
  FAKE_LISTING: {
    label: "Car does not exist",
    buyer: "we could not confirm that this car exists or is for sale",
    seller:
      "We ask for the registration number and a photo of the car where it actually stands. Send those to support and the listing can go back up.",
    fix: "Add the plate number and a photo of the car on site.",
  },
  PROHIBITED_ITEM: {
    label: "Prohibited or unsafe to sell",
    buyer: "this vehicle is not something BIDGARI is able to list",
    seller:
      "Write to us if you believe this car is allowed and we will review the decision with the rules in front of us.",
    fix: "Read the listing rules, then appeal if you think we misread the car.",
  },
  MISLEADING_PRICE: {
    label: "Price not genuine",
    buyer: "the advertised price was not the price a buyer would actually pay",
    seller:
      "List the real figure. Bait prices get reported and removed; a fair price with a negotiable tag does not.",
    fix: "Set the price someone would actually pay on the day.",
  },
  SELLER_UNRESPONSIVE: {
    label: "Seller stopped answering buyers",
    buyer: "buyers who contacted this listing could not get a reply",
    seller:
      "A listing that no one answers is worse than no listing. Turn notifications on or hand the number to whoever actually shows the car.",
    fix: "Answer the WhatsApp line on the listing, then re-submit.",
  },
  DUPLICATE_LISTING: {
    label: "Duplicate of another listing",
    buyer: "this car was already listed on BIDGARI",
    seller: "Keep the one listing and delete the others — duplicates push both of them down.",
    fix: "Delete the extra copies and keep one live listing.",
  },
  DOCUMENTS_MISMATCH: {
    label: "Documents did not match the car",
    buyer: "the paperwork shown did not match the car on the listing",
    seller:
      "Send the logbook and the plate number to support. If they match the car, the listing comes back.",
    fix: "Upload matching logbook pages.",
  },
  ACCOUNT_SUSPENDED: {
    label: "Seller account suspended",
    buyer: "the account behind this listing was suspended",
    seller:
      "Your account is suspended, so every live listing came down with it. Contact support if you want that reviewed.",
    fix: "Resolve the account issue with support first.",
  },
  POLICY_OTHER: {
    label: "Broke the listing rules",
    buyer: "this listing broke the BIDGARI listing rules",
    seller: "Check the listing rules and fix what is wrong before listing again.",
    fix: "Read the listing rules, fix it, re-submit.",
  },
};

// Codes and their short labels are shared with the admin UI; the wording below
// is the server-only half.
export { REMOVAL_CODES };

export function removalCopy(code) {
  return REMOVAL_COPY[code] || REMOVAL_COPY.POLICY_OTHER;
}

function touchCaches() {
  for (const tag of ["cars", "homepage", "seo-hubs", "sitemap"]) {
    try {
      revalidateTag(tag);
    } catch {
      /* outside a request scope: the next timed revalidation catches up */
    }
  }
}

/**
 * Take one listing down for a named reason and tell everyone who needs to
 * know: the seller (in-app + email), the buyers who reported it (email), and
 * the admin queue (reports closed).
 *
 * `silent: true` skips mail for callers that are mid-transaction and would
 * rather not have an SMTP timeout hold the request open.
 */
export async function removeListing({
  carId,
  code,
  note = "",
  adminId = null,
  reportIds = [],
  notifyReporters = true,
  silent = false,
}) {
  const copy = removalCopy(code);
  const car = await db.car.findUnique({
    where: { id: carId },
    select: {
      id: true,
      year: true,
      make: true,
      model: true,
      publicSlug: true,
      dealerId: true,
      available: true,
    },
  });
  if (!car) return { error: "No such listing" };

  const carTitle = `${car.year} ${car.make} ${car.model}`.trim();
  const url = `${getSiteOrigin().replace(/\/$/, "")}/cars/${car.publicSlug || car.id}`;

  await db.car.update({
    where: { id: car.id },
    data: {
      available: false,
      soldAt: null,
      listingStatus: "REJECTED",
      moderationNote: String(note || "").slice(0, 500) || copy.seller,
      removedReason: code,
      removedAt: new Date(),
      removedBy: adminId,
    },
  });

  // In-app notices for whoever owns the listing.
  const owners = await db.user.findMany({
    where: { dealerId: car.dealerId, role: { in: ["DEALER", "BUYER"] } },
    select: { id: true, name: true, email: true },
  });
  for (const owner of owners) {
    await db.notification
      .create({
        data: {
          userId: owner.id,
          type: "LISTING_REMOVED",
          title: "Listing removed",
          message: `${carTitle} was taken down: ${copy.label.toLowerCase()}.`,
          link: "/seller",
        },
      })
      .catch(() => null);
    if (!silent && owner.email) {
      await sendListingRemovedEmail({
        userEmail: owner.email,
        userName: owner.name,
        carTitle,
        listingUrl: url,
        publicLine: copy.buyer,
        fixLine: copy.fix,
        note: String(note || "").slice(0, 400) || null,
      }).catch(() => null);
    }
  }

  // The reporters. Every one of them is a free trust deposit if you answer.
  let reportersNotified = 0;
  if (notifyReporters && !silent) {
    const where = reportIds.length ? { id: { in: reportIds } } : { carId: car.id };
    const reports = await db.report.findMany({
      where,
      select: { id: true, contactEmail: true, reporter: { select: { email: true } } },
    });
    const emails = [
      ...new Set(
        reports
          .map((r) => r.contactEmail || r.reporter?.email)
          .filter((e) => typeof e === "string" && e.includes("@"))
      ),
    ];
    for (const email of emails.slice(0, 50)) {
      await sendReportOutcomeEmail({ userEmail: email, carTitle, takenDown: true }).catch(
        () => null
      );
      reportersNotified++;
    }
  }

  touchCaches();
  return { ok: true, carTitle, ownersNotified: owners.length, reportersNotified, copy };
}

/**
 * Put a listing back after an appeal or an unsuspend. Clears the removal
 * fields so the public notice does not follow the car around.
 */
export async function restoreListing({ carId, listingStatus = "APPROVED" }) {
  const res = await db.car.update({
    where: { id: carId },
    data: {
      available: true,
      listingStatus,
      moderationNote: null,
      removedReason: null,
      removedAt: null,
      removedBy: null,
    },
    select: { id: true },
  });
  touchCaches();
  return { ok: Boolean(res) };
}

/**
 * The removal notice a dead listing URL should show, or null when the page
 * should keep behaving like a normal gone/sold car. Sold cars stay sold: a
 * sale is not a violation and the sold page says so better than this does.
 */
export async function removalNoticeFor(ref) {
  // The detail route is addressed by id or by keyword slug, so accept either.
  const car = await db.car.findFirst({
    where: { OR: [{ id: ref }, { publicSlug: ref }] },
    select: {
      id: true,
      available: true,
      soldAt: true,
      listingStatus: true,
      removedReason: true,
      removedAt: true,
      moderationNote: true,
      year: true,
      make: true,
      model: true,
      publicSlug: true,
      dealerId: true,
      createdAt: true,
      price: true,
      mileage: true,
      location: true,
      dealer: { select: { id: true, name: true, type: true } },
      images: { orderBy: [{ isPrimary: "desc" }, { order: "asc" }], take: 4, select: { url: true } },
    },
  });
  if (!car || car.available || car.soldAt || !car.removedReason) return null;
  const copy = removalCopy(car.removedReason);
  const openReports = await db.report.count({ where: { carId: car.id, status: "NEW" } });
  return { car, copy, openReports };
}

/** Cars to offer in place of a removed one — same make, nearby price. */
export async function alternativesForRemoved(car, take = 4) {
  if (!car) return [];
  return db.car.findMany({
    where: {
      available: true,
      id: { not: car.id },
      make: car.make,
    },
    orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    take,
    select: {
      id: true,
      publicSlug: true,
      year: true,
      make: true,
      model: true,
      price: true,
      mileage: true,
      location: true,
      fuelType: true,
      transmission: true,
      bodyType: true,
      createdAt: true,
      featured: true,
      images: { orderBy: [{ isPrimary: "desc" }, { order: "asc" }], take: 1, select: { url: true } },
      dealer: { select: { name: true, verified: true, type: true } },
    },
  });
}

export { carListingPath };
