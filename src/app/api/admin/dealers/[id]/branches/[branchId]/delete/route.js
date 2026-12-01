export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { NextResponse } from "next/server";
import { siteRedirectUrl } from "@/lib/request-origin";

export async function POST(request, { params }) {
  const { id, branchId } = await params;
  const session = await getSessionFromRequest();

  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.redirect(siteRedirectUrl("/login", request), 303);
  }

  try {
    await db.dealerBranch.delete({
      where: { id: branchId }
    });

    return NextResponse.redirect(siteRedirectUrl(`/admin/dealers/${id}/edit?deleted=1`, request), 303);
  } catch (err) {
    console.error("Failed to delete branch:", err);
    return NextResponse.redirect(siteRedirectUrl(`/admin/dealers/${id}/edit?error=delete_failed`, request), 303);
  }
}
