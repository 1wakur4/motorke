export const dynamic = "force-dynamic";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { siteRedirectUrl } from "@/lib/request-origin";

export async function POST(request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.redirect(siteRedirectUrl("/login", request), 303);
    }

    const formData = await request.formData();
    const name = formData.get("name")?.toString().trim();

    if (!name || name.length < 2) {
      return NextResponse.redirect(siteRedirectUrl("/account?profile=error=invalid", request), 303);
    }

    await db.user.update({
      where: { id: session.user.id },
      data: { name }
    });

    return NextResponse.redirect(siteRedirectUrl("/account?profile=saved=1", request), 303);

  } catch (error) {
    console.error("Profile update error:", error);
    return NextResponse.redirect(siteRedirectUrl("/account?profile=error=unknown", request), 303);
  }
}
