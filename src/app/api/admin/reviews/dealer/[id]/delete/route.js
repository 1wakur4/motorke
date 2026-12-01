import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { siteRedirectUrl } from "@/lib/request-origin";

export async function POST(request, { params }) {
  await requireAdmin();
  const { id } = await params;
  await db.dealerReview.delete({ where: { id } });
  revalidateTag("dealer-reviews");
  return NextResponse.redirect(siteRedirectUrl("/admin/reviews", request), 303);
}
