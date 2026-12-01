// src/app/api/cars/[id]/report/route.js
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { isPublicDetailVisible } from "@/lib/car-sold-status";
import { getClientIp, normalizeEmail } from "@/lib/request-security";
import { checkRateLimit } from "@/lib/rate-limit";

const REASONS = [
  "SCAM",
  "STOLEN_PHOTOS",
  "FAKE_LISTING",
  "SELLER_UNRESPONSIVE",
  "PROHIBITED_ITEM",
  "ALREADY_SOLD",
  "OTHER",
];

/**
 * Report a listing.
 *
 * Deliberately open to signed-out visitors: the person who spots a fake is
 * usually the one who will not create an account to tell you. `website` is a
 * honeypot — a filled one is dropped silently, the same way /api/contact does
 * it, so a bot never learns that it tripped something.
 */
export async function POST(request, { params }) {
  const { id } = await params;

  const ip = getClientIp(request);
  const rl = checkRateLimit({ name: "report-listing", key: ip, windowMs: 10 * 60_000, maxRequests: 3 });
  if (rl.limited) {
    return NextResponse.json(
      { error: "Too many reports from this connection. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Malformed request" }, { status: 400 });
  }

  if (String(body.website || "").trim()) {
    // Honeypot: answer as if it worked.
    return NextResponse.json({ success: true });
  }

  const reason = String(body.reason || "").toUpperCase().trim();
  if (!REASONS.includes(reason)) {
    return NextResponse.json({ error: "Pick a reason." }, { status: 400 });
  }

  const car = await db.car.findUnique({
    where: { id },
    select: { id: true, available: true, soldAt: true, dealerId: true, make: true, model: true, year: true, publicSlug: true },
  });
  if (!car || !isPublicDetailVisible(car)) {
    return NextResponse.json({ error: "That listing is not on the site." }, { status: 404 });
  }

  const session = await getSession();
  const details = String(body.details || "").trim().slice(0, 2000) || null;
  const contactEmail = normalizeEmail(body.contactEmail);

  // One report per person per listing per day. A second one from the same
  // place adds nothing to the queue and hides the signal from other buyers.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const dupe = await db.report.findFirst({
    where: {
      carId: car.id,
      createdAt: { gte: since },
      ...(session?.user?.id
        ? { reporterId: session.user.id }
        : { contactEmail: contactEmail || null, reporterId: null }),
    },
    select: { id: true },
  });
  if (dupe) {
    return NextResponse.json({ success: true, duplicate: true, message: "We already have your report on it." });
  }

  const report = await db.report.create({
    data: {
      carId: car.id,
      reason,
      details,
      contactEmail,
      reporterId: session?.user?.id || null,
    },
  });

  // analytics.js is "use client", so this route writes the event row itself.
  await db.marketingEvent
    .create({
      data: {
        name: "report_listing",
        path: `/cars/${car.publicSlug || car.id}`,
        source: reason,
        userId: session?.user?.id || null,
        payload: {
          carId: car.id,
          dealerId: car.dealerId,
          reason,
          authenticated: Boolean(session?.user),
          hasDetails: Boolean(details),
        },
      },
    })
    .catch(() => null);

  const total = await db.report.count({ where: { carId: car.id, status: "NEW" } });

  return NextResponse.json({
    success: true,
    id: report.id,
    message: "Reported. Our team looks at flagged listings before the next one is seen.",
    // A count, not a promise: three reports on one car is the queue's cue to
    // act, and the buyer does not need to know where the threshold sits.
    openReports: total,
  });
}
