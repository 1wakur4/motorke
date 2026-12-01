import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { notifyListingPublished } from "@/lib/seo-indexing";
import { removeListing, restoreListing, REMOVAL_COPY } from "@/lib/listing-removal";

export const dynamic = "force-dynamic";

/** Body: { decision: "APPROVE" | "REJECT", note? } */
export async function POST(request, { params }) {
  const admin = await requireAdmin();
  const { id } = await params;
  const { decision, note, code } = await request.json().catch(() => ({}));

  const car = await db.car.findUnique({
    where: { id },
    select: { id: true, listingStatus: true, publicSlug: true, dealer: { select: { type: true } } },
  });  if (!car) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (car.dealer?.type !== "PRIVATE") {
    return NextResponse.json({ error: "Only private self-listings go through this queue." }, { status: 400 });
  }

  if (decision === "APPROVE") {
    // Keep live after a review: clear the removal fields too, otherwise the
    // public page keeps announcing a take-down that has been lifted.
    await restoreListing({ carId: id, listingStatus: "APPROVED" });
    notifyListingPublished({ id: car.id, publicSlug: car.publicSlug });
  } else if (decision === "REJECT") {
    await removeListing({
      carId: id,
      code: REMOVAL_COPY[code] ? code : "POLICY_OTHER",
      note,
      adminId: admin?.id || null,
    });
  } else {
    return NextResponse.json({ error: "decision must be APPROVE or REJECT" }, { status: 400 });
  }

  revalidateTag("cars");
  revalidateTag("homepage");
  // Detail pages cache per listing — bust this one's negative cache now,
  // otherwise an early crawl of the preview URL sticks for an hour.
  for (const ref of [car.id, car.publicSlug].filter(Boolean)) {
    try { revalidateTag(`car-detail:${ref}`); } catch {}
  }
  return NextResponse.json({ success: true });
}
