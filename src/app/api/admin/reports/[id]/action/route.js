// src/app/api/admin/reports/[id]/action/route.js
export const dynamic = "force-dynamic";

import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { suspendSeller } from "@/lib/seller-suspension";
import { removeListing, REMOVAL_COPY } from "@/lib/listing-removal";
import { defaultCodeForReason } from "@/lib/removal-codes";

function revalidateCar(car) {
  revalidateTag("cars");
  revalidateTag("homepage");
  for (const ref of [car.id, car.publicSlug].filter(Boolean)) {
    try {
      revalidateTag(`car-detail:${ref}`);
    } catch {}
  }
}

/**
 * Body: { action: "DISMISS" | "TAKE_DOWN" | "SUSPEND_SELLER", note? }
 *
 * One report is an opinion; three on the same car is a pattern. The actions
 * here are the ones an admin should never have to think about the shape of:
 * take the listing down, or take the seller down with it.
 */
export async function POST(request, { params }) {
  const admin = await requireAdmin();
  const { id } = await params;
  const { action, note, code } = await request.json().catch(() => ({}));

  const report = await db.report.findUnique({
    where: { id },
    include: {
      car: {
        select: {
          id: true,
          publicSlug: true,
          available: true,
          dealerId: true,
          make: true,
          model: true,
          year: true,
          dealer: { select: { id: true, name: true, type: true, slug: true } },
        },
      },
    },
  });
  if (!report) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const adminId = admin?.id || null;
  const stamp = { status: "ACTING", handledById: adminId, handledAt: new Date(), adminNote: String(note || "").slice(0, 500) || null };

  if (action === "DISMISS") {
    await db.report.update({ where: { id }, data: { ...stamp, status: "DISMISSED" } });
    return NextResponse.json({ success: true, action });
  }

  if (action === "TAKE_DOWN") {
    // The reason is usually the report reason itself; an admin can override it
    // when the real problem turned out to be something else.
    const removalCode = REMOVAL_COPY[code] ? code : defaultCodeForReason(report.reason);
    const openOnCar = await db.report.findMany({
      where: { carId: report.carId, status: "NEW" },
      select: { id: true },
    });
    const result = await removeListing({
      carId: report.carId,
      code: removalCode,
      note,
      adminId,
      reportIds: openOnCar.map((r) => r.id),
    });
    if (result.error) return NextResponse.json({ error: result.error }, { status: 400 });

    // Every open report on this car is now answered by the same act.
    await db.report.updateMany({ where: { carId: report.carId, status: "NEW" }, data: stamp });
    revalidateCar(report.car);
    return NextResponse.json({
      success: true,
      action,
      removalCode,
      sellersNotified: result.ownersNotified,
      reportersNotified: result.reportersNotified,
    });
  }

  if (action === "SUSPEND_SELLER") {
    const seller = await db.user.findFirst({
      where: { dealerId: report.car.dealerId },
      select: { id: true, role: true },
    });
    if (!seller) return NextResponse.json({ error: "No account is linked to this seller." }, { status: 400 });

    // Suspension does the hiding: it marks the live stock it took down so
    // lifting the ban puts back exactly that set. Hiding this car first would
    // mean suspendSeller skips it and unsuspend never restores it.
    const result = await suspendSeller({
      userId: seller.id,
      adminId,
      reason: "buyer reports",
      code: REMOVAL_COPY[code] ? code : defaultCodeForReason(report.reason),
    });
    if (result.error) return NextResponse.json({ error: result.error }, { status: 400 });

    // One notice covers this listing; the rest of the seller's stock is simply
    // gone with the account, and the suspension email says that.
    const removalCode = REMOVAL_COPY[code] ? code : defaultCodeForReason(report.reason);
    const openOnCar = await db.report.findMany({
      where: { carId: report.carId, status: "NEW" },
      select: { id: true },
    });
    await removeListing({
      carId: report.carId,
      code: removalCode,
      note: note || "Removed with the seller account.",
      adminId,
      reportIds: openOnCar.map((r) => r.id),
      notifyReporters: false,
      silent: true,
    }).catch(() => null);

    await db.report.updateMany({ where: { carId: report.carId, status: "NEW" }, data: stamp });
    revalidateCar(report.car);
    return NextResponse.json({
      success: true,
      action,
      hiddenListings: result.hiddenListings,
      reportersNotified: 0,
    });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
