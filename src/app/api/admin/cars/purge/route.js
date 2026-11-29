// src/app/api/admin/cars/purge/route.js
// Surgical stale-inventory purge: hard-delete off-market listings for good.
// Admin only. Rails per car id: must be unavailable, must have ZERO leads
// (lead history is never destroyed), and must have been off-market for
// PURGE_MIN_DAYS_OFF+. Anything else is skipped, not deleted.
export const dynamic = "force-dynamic";

import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { NextResponse } from "next/server";
import { deleteImage } from "@/lib/storage";
import { revalidateInventoryForCar } from "@/lib/revalidate-inventory";

const DAY = 24 * 60 * 60 * 1000;
export const PURGE_MIN_DAYS_OFF = 90;

export async function POST(request) {
  const session = await getSessionFromRequest();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const ids = Array.isArray(body?.ids)
    ? Array.from(new Set(body.ids.filter((x) => typeof x === "string" && x)))
    : [];
  if (ids.length === 0 || ids.length > 2000) {
    return NextResponse.json({ error: "Invalid ids" }, { status: 400 });
  }

  const cutoff = new Date(Date.now() - PURGE_MIN_DAYS_OFF * DAY);
  const eligible = await db.car.findMany({
    where: {
      id: { in: ids },
      available: false,
      leads: { none: {} },
      OR: [
        { soldAt: { lt: cutoff } },
        { soldAt: null, updatedAt: { lt: cutoff } },
      ],
    },
    select: { id: true, images: { select: { url: true } } },
  });

  let purged = 0;
  for (const car of eligible) {
    for (const img of car.images) {
      await deleteImage(img.url).catch((error) => {
        console.error("Failed to delete car image during purge:", {
          carId: car.id,
          imageUrl: img.url,
          error,
        });
      });
    }
    // Belt-and-braces (mirrors the per-row delete route); the cascade on
    // db.car.delete covers CarView/SavedCar/CarPriceChange/CarReview.
    await db.lead.deleteMany({ where: { carId: car.id } });
    await db.carImage.deleteMany({ where: { carId: car.id } });
    await db.car.delete({ where: { id: car.id } });
    await revalidateInventoryForCar(car.id, { refreshHomepage: true });
    purged += 1;
  }

  return NextResponse.json({ purged, skipped: ids.length - purged });
}
