import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { NextResponse } from "next/server";
import { siteRedirectUrl } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const session = await getSessionFromRequest();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.redirect(siteRedirectUrl("/login", request), 303);
  }

  const formData = await request.formData();
  const keys = [
    "platform_fee", "support_email",
    "salesman_whatsapp_1", "salesman_whatsapp_2", "salesman_whatsapp_3",
  ];

  try {
    for (const key of keys) {
      const val = formData.get(key)?.toString();
      if (val !== undefined) {
        await db.setting.upsert({
          where: { key },
          update: { value: val },
          create: { key, value: val, description: `Global configuration for ${key}` },
        });
      }
    }
    
    return NextResponse.redirect(siteRedirectUrl("/admin/settings?saved=1", request), 303);
  } catch (err) {
    console.error(err);
    return NextResponse.redirect(siteRedirectUrl("/admin/settings?error=1", request), 303);
  }
}
