import { db } from "@/lib/db";
import { getSessionFromRequest, createSession } from "@/lib/auth";
import { NextResponse } from "next/server";
import { siteRedirectUrl } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const session = await getSessionFromRequest();
  
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const formData = await request.formData();
  const targetDealerId = formData.get("dealerId");

  if (!targetDealerId) {
    return NextResponse.json({ error: "Missing dealerId" }, { status: 400 });
  }

  // Find the primary user for this dealer
  const targetUser = await db.user.findFirst({
    where: { dealerId: targetDealerId },
  });

  if (!targetUser) {
    return NextResponse.redirect(siteRedirectUrl(`/admin/dealers?error=NoUserFound`, request), 303);
  }

  // Audit log
  console.log(
    `[AUDIT] Admin ${session.user.email} (${session.user.id}) impersonated dealer ${targetDealerId} as user ${targetUser.email} (${targetUser.id})`
  );

  try {
    await db.marketingEvent.create({
      data: {
        name: "admin_impersonation",
        userId: session.user.id,
        payload: { targetUserId: targetUser.id, targetDealerId: targetDealerId },
      },
    });
  } catch (_) {}

  // Create a new session for the target user to impersonate them
  await createSession(targetUser.id, request);

  return NextResponse.redirect(siteRedirectUrl("/dashboard", request), 303);
}
