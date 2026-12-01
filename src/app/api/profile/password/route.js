export const dynamic = "force-dynamic";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { siteRedirectUrl } from "@/lib/request-origin";

export async function POST(request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.redirect(siteRedirectUrl("/login", request), 303);
    }

    const formData = await request.formData();
    const password = formData.get("password")?.toString();
    const confirm = formData.get("confirm")?.toString();

    if (!password || password.length < 6 || password !== confirm) {
      return NextResponse.redirect(siteRedirectUrl("/account?profile=error=password_mismatch", request), 303);
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await db.user.update({
      where: { id: session.user.id },
      data: { passwordHash: hashedPassword }
    });

    return NextResponse.redirect(siteRedirectUrl("/account?profile=saved=1", request), 303);

  } catch (error) {
    console.error("Password update error:", error);
    return NextResponse.redirect(siteRedirectUrl("/account?profile=error=unknown", request), 303);
  }
}
