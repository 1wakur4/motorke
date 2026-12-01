// src/app/api/admin/users/[id]/toggle/route.js
export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { NextResponse } from "next/server";
import { suspendSeller, unsuspendSeller } from "@/lib/seller-suspension";
import { siteRedirectUrl } from "@/lib/request-origin";

export async function POST(request, { params }) {
  const { id } = await params;
  const session = await getSessionFromRequest();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  // Prevent admin from suspending themselves
  if (id === session.user.id) {
    return NextResponse.redirect(siteRedirectUrl("/admin/users?error=self", request), 303);
  }

  const user = await db.user.findUnique({ where: { id }, select: { id: true, active: true } });
  if (!user) return NextResponse.redirect(siteRedirectUrl("/admin/users", request), 303);

  // Not just a flag any more: suspending pulls the seller's live stock off the
  // site and unsuspending puts back only what this action took down.
  const result = user.active
    ? await suspendSeller({ userId: id, adminId: session.user.id })
    : await unsuspendSeller({ userId: id });

  if (result.error) {
    return NextResponse.redirect(siteRedirectUrl('/admin/users?error=' + encodeURIComponent(result.error), request), 303);
  }

  return NextResponse.redirect(
    siteRedirectUrl(`/admin/users?${user.active ? "suspended" : "restored"}=1`, request)
  , 303);
}
