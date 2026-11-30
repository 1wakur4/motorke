import { db } from "@/lib/db";
import { unstable_cache } from "next/cache";
import { publicDetailVisibilityClause } from "@/lib/car-sold-status";

/**
 * Five newest public listings for the homepage "Latest" rail.
 *
 * Cached for 10 minutes so the rail stays fresh without hammering the DB on
 * every request. Ships up to 5 images per car so the mosaic card has its
 * thumb grid without a second round-trip.
 */
const RAIL_SELECT = {
  id: true,
  publicSlug: true,
  make: true,
  model: true,
  variant: true,
  year: true,
  price: true,
  mileage: true,
  fuelType: true,
  transmission: true,
  bodyType: true,
  engineCC: true,
  horsepower: true,
  drivetrain: true,
  color: true,
  location: true,
  condition: true,
  dutyPaid: true,
  negotiable: true,
  available: true,
  createdAt: true,
  soldAt: true,
  spotlightUntil: true,
  hotBadgeUntil: true,
  images: {
    orderBy: [{ isPrimary: "desc" }, { order: "asc" }],
    take: 5,
    select: { url: true },
  },
  dealer: { select: { id: true, name: true, location: true } },
};

async function fetchFeaturedRailCars() {
  try {
    const where = {
      ...publicDetailVisibilityClause(new Date()),
      ...(process.env.NEXT_PUBLIC_PUBLIC_ONLY_VERIFIED_DEALERS === "true" && {
        dealer: { verified: true },
      }),
    };

    return await db.car.findMany({
      where,
      select: RAIL_SELECT,
      orderBy: { createdAt: "desc" },
      take: 5,
    });
  } catch (error) {
    console.error("[featured-rail] load failed:", error?.message || error);
    return [];
  }
}

export const getFeaturedRailCars = unstable_cache(fetchFeaturedRailCars, ["featured-rail-cars"], {
  revalidate: 600,
  tags: ["homepage"],
});
