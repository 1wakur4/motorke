export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { createEmailOTP, sendVerificationEmail } from "@/lib/mail";
import { isCaptchaConfigured, verifyTurnstileToken } from "@/lib/captcha";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { z } from "zod";
import { siteRedirectUrl } from "@/lib/request-origin";

const slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

const signupSchema = z.object({
  name: z.string().min(2).max(80).trim(),
  email: z.string().email().toLowerCase().trim(),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/, "Password must include at least one uppercase letter.")
    .regex(/[a-z]/, "Password must include at least one lowercase letter.")
    .regex(/[0-9]/, "Password must include at least one number."),
  confirm: z.string(),
  role: z.enum(["BUYER", "DEALER"]).default("BUYER"),
  // Which kind of shop a DEALER account is. "PRIVATE" is not offered here: that
  // type is minted automatically for a normal account's own car.
  dealerType: z.enum(["DEALERSHIP", "BROKER"]).default("DEALERSHIP"),
  dealerName: z.string().trim().max(120).optional(),
  county: z.string().trim().max(60).optional(),
  phone: z.string().trim().max(32).optional(),
  captchaToken: z.string().max(2048).optional(),
  website: z.string().max(0).optional(),
}).refine(data => data.password === data.confirm, {
  message: "Passwords don't match",
  path: ["confirm"]
});

export async function POST(request) {
  try {
    const wantsJson = request.headers.get("accept")?.includes("application/json");

    const formData = await request.formData();
    const rawData = Object.fromEntries(formData.entries());
    const parsed = signupSchema.safeParse(rawData);
    
    if (!parsed.success) {
      if (wantsJson) return NextResponse.json({ error: "Please fill all required fields correctly." }, { status: 400 });
      return NextResponse.redirect(siteRedirectUrl("/signup?error=invalid", request), 303);
    }
    
    const {
    name, email, password, role, dealerName, dealerType, county, phone, captchaToken, website,
  } = parsed.data;

    if (website) {
      if (wantsJson) return NextResponse.json({ error: "Please fill all required fields correctly." }, { status: 400 });
      return NextResponse.redirect(siteRedirectUrl("/signup?error=invalid", request), 303);
    }

    const ip = getClientIp(request);

    const ipLimit = checkRateLimit({
      name: "signup-ip",
      key: ip,
      windowMs: 10 * 60 * 1000,
      maxRequests: 10,
    });
    if (ipLimit.limited) {
      if (wantsJson) return NextResponse.json({ error: "Too many signup attempts. Please try again shortly." }, { status: 429 });
      return NextResponse.redirect(siteRedirectUrl("/signup?error=too_many", request), 303);
    }

    const emailLimit = checkRateLimit({
      name: "signup-email",
      key: email,
      windowMs: 10 * 60 * 1000,
      maxRequests: 5,
    });
    if (emailLimit.limited) {
      if (wantsJson) return NextResponse.json({ error: "Too many signup attempts. Please try again shortly." }, { status: 429 });
      return NextResponse.redirect(siteRedirectUrl("/signup?error=too_many", request), 303);
    }

    if (isCaptchaConfigured()) {
      const captchaCheck = await verifyTurnstileToken({ token: captchaToken, ip });
      if (!captchaCheck.success) {
        if (wantsJson) return NextResponse.json({ error: "Captcha verification failed." }, { status: 400 });
        return NextResponse.redirect(siteRedirectUrl("/signup?error=captcha", request), 303);
      }
    }

    if (role === "DEALER" && (!dealerName || !phone)) {
       if (wantsJson) return NextResponse.json({ error: "Missing required dealership details." }, { status: 400 });
       return NextResponse.redirect(siteRedirectUrl("/signup?error=invalid", request), 303);
    }

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      // Recovery path: if account exists but is not verified, issue a fresh OTP and continue verification flow.
      if (!existing.emailVerified) {
        const emailOtp = await createEmailOTP(email);
        const verificationSend = await sendVerificationEmail(email, existing.name || name, emailOtp);
        if (!verificationSend?.success) {
          console.error("Verification resend failed:", verificationSend?.error);
          if (wantsJson) {
            return NextResponse.json(
              { error: "We could not send the verification code right now. Please contact support at hello@welshmotorhub.co.ke." },
              { status: 502 }
            );
          }
          return NextResponse.redirect(siteRedirectUrl("/signup?error=mail", request), 303);
        }
        const redirectUrl = `/verify?email=${encodeURIComponent(email)}${existing.role === "DEALER" ? "&next=%2Fbusiness" : ""}`;
        if (wantsJson) return NextResponse.json({ success: true, redirect: redirectUrl, resent: true });
        return NextResponse.redirect(siteRedirectUrl(redirectUrl, request), 303);
      }

      if (wantsJson) return NextResponse.json({ error: "An account with that email already exists." }, { status: 400 });
      return NextResponse.redirect(siteRedirectUrl("/signup?error=exists", request), 303);
    }

    let parsedDealerId = null;

    if (role === "DEALER") {
      // The business row is created here, not later, so a dealer lands on a
      // shop that already has a name, phone, and county, and /business can
      // focus on what earns the badge: an exact location and opening hours.
      // logoUrl/bannerUrl stay empty until they add them.
      const slug = slugify(dealerName);
      const existingDealer = await db.dealer.findUnique({ where: { slug } });
      const finalSlug = existingDealer ? `${slug}-${Date.now()}` : slug;
      const dealerCounty = county?.toString().trim() || "Nairobi";

      const newDealer = await db.dealer.create({
         data: {
           name: dealerName,
           slug: finalSlug,
           phone,
           county: dealerCounty,
           location: rawData.location?.toString().trim() || dealerCounty,
           address:  rawData.address?.toString().trim() || null,
           whatsapp: rawData.whatsapp?.toString().trim() || phone,
           description: rawData.description?.toString().trim() || null,
           lat:      rawData.lat ? parseFloat(rawData.lat) : null,
           lng:      rawData.lng ? parseFloat(rawData.lng) : null,
           type: dealerType,
           verified: false,
           verificationStatus: "PENDING",
         }
      });
      parsedDealerId = newDealer.id;
    }

    const user = await db.user.create({
      data: {
        name,
        email,
        passwordHash: await hashPassword(password),
        role: role,
        dealerId: parsedDealerId,
        active: true,
      },
    });

    // ── OTP Verification Dispatch (Email Only) ─────────────────
    const emailOtp = await createEmailOTP(email);
    const verificationSend = await sendVerificationEmail(email, name, emailOtp);
    if (!verificationSend?.success) {
      console.error("Verification dispatch failed:", verificationSend?.error);

      // Roll back partial signup so the user can retry cleanly.
      await db.$transaction(async (tx) => {
        await tx.verificationToken.deleteMany({ where: { identifier: email } });
        await tx.user.delete({ where: { id: user.id } });
        if (parsedDealerId) {
          await tx.dealer.delete({ where: { id: parsedDealerId } });
        }
      });

      if (wantsJson) {
        return NextResponse.json(
          { error: "Signup could not be completed because verification email failed to send. Please try again or contact hello@welshmotorhub.co.ke." },
          { status: 502 }
        );
      }
      return NextResponse.redirect(siteRedirectUrl("/signup?error=mail", request), 303);
    }
    
    // Redirect all users to the interactive Verification Portal first
    const redirectUrl = `/verify?email=${encodeURIComponent(email)}${role === "DEALER" ? "&next=%2Fbusiness" : ""}`;
    if (wantsJson) return NextResponse.json({ success: true, redirect: redirectUrl });
    return NextResponse.redirect(siteRedirectUrl(redirectUrl, request), 303);
  } catch (err) {
    console.error("Signup error:", err);
    const wantsJson = request.headers.get("accept")?.includes("application/json");
    if (wantsJson) return NextResponse.json({ error: "An unexpected error occurred. Please try again." }, { status: 500 });
    return NextResponse.redirect(siteRedirectUrl("/signup?error=unknown", request), 303);
  }
}
