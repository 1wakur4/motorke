// src/app/api/admin/users/route.js  — POST create user
export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { getSessionFromRequest, hashPassword } from "@/lib/auth";
import { NextResponse } from "next/server";
import { siteRedirectUrl } from "@/lib/request-origin";

export async function POST(request) {
  const session = await getSessionFromRequest();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.redirect(siteRedirectUrl("/login", request), 303);
  }

  const formData  = await request.formData();
  const name      = formData.get("name")?.toString().trim();
  const email     = formData.get("email")?.toString().toLowerCase().trim();
  const password  = formData.get("password")?.toString();
  const confirm   = formData.get("confirm")?.toString();
  const role      = formData.get("role")?.toString() || "DEALER";
  let dealerId    = formData.get("dealerId")?.toString() || null;
  const dealerName  = formData.get("dealerName")?.toString().trim() || "";
  const dealerPhone = formData.get("dealerPhone")?.toString().trim() || "";
  const dealerType  = ["DEALERSHIP", "BROKER"].includes(formData.get("dealerType")?.toString())
    ? formData.get("dealerType").toString()
    : "DEALERSHIP";

  if (role === "ADMIN") {
    return NextResponse.redirect(siteRedirectUrl("/admin/users/new?error=notallowed", request), 303);
  }

  if (password !== confirm) {
    return NextResponse.redirect(siteRedirectUrl("/admin/users/new?error=mismatch", request), 303);
  }

  try {
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.redirect(siteRedirectUrl("/admin/users/new?error=exists", request), 303);
    }

    // "New dealership" on the form: create the business and the login together.
    // Without this an admin could only hand a DEALER role to an account that
    // already had a Dealer row, which no self-serve path produces.
    if (role === "DEALER" && (dealerId === "__new__" || !dealerId)) {
      if (!dealerName) {
        return NextResponse.redirect(siteRedirectUrl("/admin/users/new?error=dealername", request), 303);
      }
      const base = dealerName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
      let created = null;
      for (let attempt = 0; attempt < 6 && !created; attempt++) {
        try {
          created = await db.dealer.create({
            data: {
              name: dealerName,
              slug: attempt === 0 ? base : `${base}-${Date.now()}-${attempt}`,
              phone: dealerPhone,
              county: "Nairobi",
              location: dealerName,
              type: dealerType,
              verified: false,
              verificationStatus: "PENDING",
            },
          });
        } catch (err) {
          if (err?.code !== "P2002") throw err;
        }
      }
      if (!created) {
        return NextResponse.redirect(siteRedirectUrl("/admin/users/new?error=dealerslug", request), 303);
      }
      dealerId = created.id;
    } else if (dealerId === "__new__") {
      dealerId = null;
    }

    const hashedPassword = await hashPassword(password);
    
    await db.user.create({
      data: {
        name,
        email,
        passwordHash: hashedPassword,
        role,
        dealerId: dealerId || null,
        active: true,
      },
    });

    return NextResponse.redirect(siteRedirectUrl("/admin/users?created=1", request), 303);
  } catch (err) {
    console.error(err);
    return NextResponse.redirect(siteRedirectUrl("/admin/users/new?error=unknown", request), 303);
  }
}
