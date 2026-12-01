export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { NextResponse } from "next/server";
import { revalidateInventoryForCar } from "@/lib/revalidate-inventory";
import { siteRedirectUrl } from "@/lib/request-origin";


// Send the admin back to the page they came from, but only ever the *path* —
// a full referer is an attacker-controlled absolute URL and this is an admin
// surface.
function refererPath(request) {
  const ref = request.headers.get("referer");
  if (!ref) return null;
  try {
    const u = new URL(ref);
    return `${u.pathname}${u.search}`;
  } catch {
    return null;
  }
}

export async function POST(request, { params }) {
  const { id } = await params;
  const session = await getSessionFromRequest();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const source = await db.car.findUnique({
    where: { id },
    include: { images: { orderBy: { order: "asc" } } },
  });
  if (!source) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const {
    id: _id, images: _images, publicSlug: _slug, available: _avail,
    views: _views, printCount: _pc, whatsappClicks: _wc,
    featured: _feat, featuredWeight: _fw, spotlightUntil: _su, hotBadgeUntil: _hu,
    soldAt: _sa, createdAt: _ca, updatedAt: _ua, dealerId, branchId,
    leads: _leads, carViews: _cv, reviews: _rev, savedBy: _sb, boostEvents: _be,
    ...rest
  } = source;

  const car = await db.car.create({
    data: {
      ...rest,
      dealerId,
      branchId,
      available: true,
      views: 0,
      printCount: 0,
      whatsappClicks: 0,
      featured: false,
      featuredWeight: 0,
      variant: source.variant ? `${source.variant} (Copy)` : null,
      images: {
        create: source.images.map((img) => ({
          url: img.url,
          alt: img.alt,
          isPrimary: img.isPrimary,
          order: img.order,
        })),
      },
    },
  });

  await revalidateInventoryForCar(car.id, { refreshHomepage: true });

  return NextResponse.redirect(siteRedirectUrl(refererPath(request) || "/admin/cars", request), 303);
}
