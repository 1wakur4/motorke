// src/app/api/admin/users/[id]/revoke-admin/route.js
// Super-admin only: remove ADMIN privileges from another admin (demote to
// DEALER by default, or BUYER if requested). Kills their sessions so they
// are signed out immediately.
export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { SUPER_ADMIN_EMAIL } from "@/lib/super-admin";
import { NextResponse } from "next/server";
import { siteRedirectUrl } from "@/lib/request-origin";

export async function POST(request, { params }) {
  const { id } = await params;
  const session = await getSessionFromRequest();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.redirect(siteRedirectUrl("/login", request), 303);
  }
  if (session.user.email !== SUPER_ADMIN_EMAIL) {
    return NextResponse.redirect(siteRedirectUrl("/admin/users?error=superonly", request), 303);
  }
  if (id === session.user.id) {
    return NextResponse.redirect(siteRedirectUrl("/admin/users?error=self", request), 303);
  }

  const formData = await request.formData();
  const requestedRole = formData.get("role")?.toString().toUpperCase() || "DEALER";
  const targetRole = requestedRole === "BUYER" ? "BUYER" : "DEALER";

  const target = await db.user.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.redirect(siteRedirectUrl("/admin/users", request), 303);
  }
  if (target.role !== "ADMIN") {
    return NextResponse.redirect(siteRedirectUrl("/admin/users?error=notadmin", request), 303);
  }
  if (target.email === SUPER_ADMIN_EMAIL) {
    return NextResponse.redirect(siteRedirectUrl("/admin/users?error=superadmin", request), 303);
  }

  await db.user.update({
    where: { id },
    data: { role: targetRole },
  });
  await db.session.deleteMany({ where: { userId: id } });

  return NextResponse.redirect(siteRedirectUrl("/admin/users?revoked=1", request), 303);
}
