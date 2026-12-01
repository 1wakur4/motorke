// POST — toggle listing visibility (admin inventory form action)
export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { NextResponse } from "next/server";
import { revalidateInventoryForCar } from "@/lib/revalidate-inventory";
import { setCarAvailability } from "@/lib/set-car-availability";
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

  const car = await db.car.findUnique({ where: { id } });
  if (!car) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await setCarAvailability(id, !car.available);

  await revalidateInventoryForCar(id, { refreshHomepage: true });

  return NextResponse.redirect(siteRedirectUrl(refererPath(request) || "/admin/cars", request), 303);
}
