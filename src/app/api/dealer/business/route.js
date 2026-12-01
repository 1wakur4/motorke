// src/app/api/dealer/business/route.js
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { revalidateTag } from "next/cache";
import { parseHoursPayload } from "@/lib/business-hours";
import { businessReadiness } from "@/lib/business-verification";
import { resolveDealerCoordinates } from "@/lib/geocode";

/**
 * A dealer's own premises details: exactly where a buyer drives to, and when
 * someone is there. Until now the Dealer row could only be edited from the
 * admin side, which is why so many profiles have an empty pin.
 *
 * Location accepts, in order of trust: pasted Google Maps coordinates, lat/lng
 * from the browser geocoder, or a free-text address resolved through the
 * Kenyan geocoder. Hours are validated as a full week.
 */
export async function POST(request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, dealerId: true, verificationStatus: true },
  });
  if (!user?.dealerId) {
    return NextResponse.json(
      { error: "No dealer account is attached to this login." },
      { status: 400 }
    );
  }
  // A normal person posting their own car has no premises to publish.
  const mirror = await db.dealer.findUnique({
    where: { id: user.dealerId },
    select: { type: true, name: true },
  });
  if (mirror?.type === "PRIVATE" && user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Private sellers list a meeting place on the car itself, not a business address." },
      { status: 400 }
    );
  }
  if (user.role !== "DEALER" && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorised" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Malformed request" }, { status: 400 });
  }

  // Two sections, one endpoint, one auth path. "identity" is who the business
  // is (name, what it sells as, contacts, links); "location" is the verifiable
  // part — the pin and the hours. They save independently so a dealer standing
  // in the yard can finish one half on a phone without losing the other.
  if (body.section === "identity") {
    return saveIdentity(user, body);
  }

  const county = String(body.county || "Nairobi").trim().slice(0, 60);
  const location = String(body.location || "").trim().slice(0, 120);
  const address = String(body.address || "").trim().slice(0, 240);
  if (!address && !location) {
    return NextResponse.json(
      { error: "Give us an address or an area a buyer can search for." },
      { status: 400 }
    );
  }

  // Coordinates: manual pin wins, then a pasted Maps link, then the geocoder —
  // the same priority chain the admin dealer editor already uses.
  const coords = await resolveDealerCoordinates({
    lat: body.lat,
    lng: body.lng,
    address,
    location,
    county,
    mapsUrl: body.mapsUrl,
  });
  if (coords?.lat == null || coords?.lng == null) {
    return NextResponse.json(
      {
        error:
          "We could not place that address on a map. Paste the Google Maps link to your yard and we will use the pin from it.",
      },
      { status: 422 }
    );
  }

  const parsed = parseHoursPayload(body.hours);
  if (parsed.error) return NextResponse.json({ error: parsed.error }, { status: 400 });

  await db.dealer.update({
    where: { id: user.dealerId },
    data: {
      county,
      location,
      address,
      lat: coords.lat,
      lng: coords.lng,
      openHours: parsed.week,
      hoursUpdatedAt: new Date(),
    },
  });

  const readiness = businessReadiness({
    lat: coords.lat,
    lng: coords.lng,
    address,
    location,
    openHours: parsed.week,
  });
  revalidateTag("cars");
  revalidateTag("seo-hubs");

  return NextResponse.json({
    success: true,
    complete: readiness.complete,
    missing: readiness.missing,
    message: readiness.complete
      ? "Saved. Your address, pin and opening hours are on your profile."
      : "Saved — but the verification is not complete yet.",
  });
}

/** Fields a buyer uses to decide whether a yard is real. */
function str(body, key, max) {
  const v = body?.[key];
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

async function saveIdentity(user, body) {
  const name = str(body, "name", 120);
  if (!name) return NextResponse.json({ error: "Business name is required." }, { status: 400 });

  const type = ["DEALERSHIP", "BROKER"].includes(body.type) ? body.type : null;
  if (body.type && !type) {
    return NextResponse.json({ error: "Business type must be a dealership or a broker." }, { status: 400 });
  }

  const phone = str(body, "phone", 32);
  if (phone && !/^[0-9+\-\s()]{7,20}$/.test(phone)) {
    return NextResponse.json({ error: "Business phone does not look like a phone number." }, { status: 400 });
  }

  const email = str(body, "email", 160);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "Business email does not look right." }, { status: 400 });
  }

  // Social and site links are stored verbatim after a scheme check, because a
  // bare "instagram.com/kariobangimotors" renders as dead text on the profile.
  const link = (v, max) => {
    const raw = String(v || "").trim();
    if (!raw) return null;
    const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const u = new URL(withScheme);
      if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) return "INVALID";
      return u.toString().slice(0, max);
    } catch {
      return "INVALID";
    }
  };

  const fields = {
    website: str(body, "website", 200),
    instagramUrl: str(body, "instagramUrl", 200),
    facebookUrl: str(body, "facebookUrl", 200),
    tiktokUrl: str(body, "tiktokUrl", 200),
  };
  for (const [key, value] of Object.entries(fields)) {
    const normalized = link(value, 200);
    if (normalized === "INVALID") {
      return NextResponse.json({ error: `That ${key.replace("Url", "").replace("instagram", "Instagram")} link is not a valid web address.` }, { status: 400 });
    }
    fields[key] = normalized;
  }

  const data = {
    name,
    phone: phone || undefined,
    whatsapp: str(body, "whatsapp", 32) || undefined,
    email: email || undefined,
    description: str(body, "description", 1200) || null,
    responseTime: str(body, "responseTime", 60) || null,
    type: type || undefined,
    ...fields,
  };
  Object.keys(data).forEach((k) => data[k] === undefined && delete data[k]);

  await db.dealer.update({ where: { id: user.dealerId }, data });

  revalidateTag("cars");
  revalidateTag("seo-hubs");
  return NextResponse.json({ success: true, message: "Business details saved." });
}
