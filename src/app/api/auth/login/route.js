export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { verifyPassword, createSession } from "@/lib/auth";
import { captchaEnabled, verifyTurnstileToken } from "@/lib/captcha";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { z } from "zod";
import { siteRedirectUrl } from "@/lib/request-origin";
import { describeCaptchaFailure, isOwnSiteUrl } from "@/lib/signup-errors";
import { getSiteOrigin } from "@/lib/site-url";

const loginSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(1).max(128),
  captchaToken: z.string().max(2048).optional(),
  hp: z.string().max(400).optional(),
});

export async function POST(request) {
  try {
    const formData = await request.formData();
    const rawData = Object.fromEntries(formData.entries());
    const parsed = loginSchema.safeParse(rawData);

    if (!parsed.success) {
      return NextResponse.redirect(siteRedirectUrl("/login?error=invalid", request), 303);
    }

    const { email, password, captchaToken, hp } = parsed.data;
    // A filled honeypot that is our own origin came from a password manager
    // autofilling a field named "website", not from a bot.
    const website = hp && !isOwnSiteUrl(hp, getSiteOrigin()) ? hp : "";
    if (website) {
      return NextResponse.redirect(siteRedirectUrl("/login?error=invalid", request), 303);
    }

    const ip = getClientIp(request);

    const ipLimit = checkRateLimit({
      name: "login-ip",
      key: ip,
      windowMs: 10 * 60 * 1000,
      maxRequests: 20,
    });
    if (ipLimit.limited) {
      return NextResponse.redirect(siteRedirectUrl("/login?error=too_many", request), 303);
    }

    const emailLimit = checkRateLimit({
      name: "login-email",
      key: email,
      windowMs: 10 * 60 * 1000,
      maxRequests: 10,
    });
    if (emailLimit.limited) {
      return NextResponse.redirect(siteRedirectUrl("/login?error=too_many", request), 303);
    }

    if (captchaEnabled()) {
      const captchaCheck = await verifyTurnstileToken({ token: captchaToken, ip });
      if (!captchaCheck.success) {
        const why = describeCaptchaFailure(captchaCheck.reason, captchaCheck.provider);
        console.warn("[login] captcha rejected:", why.code, why.detail || captchaCheck.reason);
        return NextResponse.redirect(siteRedirectUrl(`/login?error=${why.code}`, request), 303);
      }
    }

    const user = await db.user.findUnique({ where: { email } });

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.redirect(siteRedirectUrl("/login?error=invalid", request), 303);
    }

    if (!user.active) {
      return NextResponse.redirect(siteRedirectUrl("/login?error=inactive", request), 303);
    }

    if (!user.emailVerified && (await import("@/lib/mail")).emailVerificationRequired()) {
      const { createEmailOTP, sendVerificationEmail } = await import("@/lib/mail");
      const otp = await createEmailOTP(user.email);
      await sendVerificationEmail(user.email, user.name, otp);
      return NextResponse.redirect(siteRedirectUrl(`/verify?email=${encodeURIComponent(user.email)}`, request), 303);
    }

    await createSession(user.id, request);

    // Redirect based on role
    let dest = "/";
    if (user.role === "ADMIN")  dest = "/admin";
    
    return NextResponse.redirect(siteRedirectUrl(dest, request), 303);
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.redirect(siteRedirectUrl("/login?error=unknown", request), 303);
  }
}
