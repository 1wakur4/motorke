export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { hashPassword, createSession } from "@/lib/auth";
import { createEmailOTP, sendVerificationEmail, emailVerificationRequired } from "@/lib/mail";
import { captchaEnabled, verifyTurnstileToken } from "@/lib/captcha";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { z } from "zod";
import { siteRedirectUrl } from "@/lib/request-origin";
import { getSiteOrigin } from "@/lib/site-url";
import { describeMailFailure, isOwnSiteUrl } from "@/lib/signup-errors";
import {
  fieldErrorsFromZod,
  firstFieldSentence,
  describeCaptchaFailure,
  resetInWords,
} from "@/lib/signup-errors";

function isBotHoneypot(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  return isOwnSiteUrl(raw, getSiteOrigin()) ? "" : raw;
}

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
  // Renamed from "website": that is a recognised autofill name, so a password
  // manager fills the hidden field, the max(0) rule then fails the whole
  // submission, and the person is told their details are wrong. A value that is
  // this site's own origin is accepted for the same reason — autofill, not a bot.
  hp: z.string().max(400).optional(),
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
      // Named, per-field, and the actual rule that failed. "Please fill all
      // required fields correctly." was a lie about a password missing a
      // capital letter, and gave the visitor nothing to change.
      const fields = fieldErrorsFromZod(parsed.error);
      if (wantsJson) {
        return NextResponse.json(
          { error: firstFieldSentence(fields), fields, code: "fields" },
          { status: 400 }
        );
      }
      const first = fields.password || fields.email || fields.name || fields.confirm || fields.dealerName;
      return NextResponse.redirect(
        siteRedirectUrl(`/signup?error=fields${first ? `&detail=${encodeURIComponent(first)}` : ""}`, request),
        303
      );
    }
    
    const {
    name, email, password, role, dealerName, dealerType, county, phone, captchaToken,
  } = parsed.data;
  // A filled honeypot that is not our own origin is a bot. Anything else (an
  // autofilled bidgari.com URL) is a password manager helping a human.
  const website = isBotHoneypot(parsed.data.hp);

    if (website) {
      if (wantsJson) return NextResponse.json({ error: "This submission was rejected as automated.", code: "bot" }, { status: 400 });
      return NextResponse.redirect(siteRedirectUrl("/signup?error=bot", request), 303);
    }

    const ip = getClientIp(request);

    const ipLimit = checkRateLimit({
      name: "signup-ip",
      key: ip,
      windowMs: 10 * 60 * 1000,
      maxRequests: 10,
    });
    if (ipLimit.limited) {
      const wait = resetInWords(ipLimit.retryAfter);
      const msg = `Too many sign-up attempts from this connection. You can try again in about ${wait}.`;
      if (wantsJson) return NextResponse.json({ error: msg, code: "too_many", retryAfter: ipLimit.retryAfter }, { status: 429 });
      return NextResponse.redirect(siteRedirectUrl(`/signup?error=too_many&wait=${ipLimit.retryAfter}`, request), 303);
    }

    const emailLimit = checkRateLimit({
      name: "signup-email",
      key: email,
      windowMs: 10 * 60 * 1000,
      maxRequests: 5,
    });
    if (emailLimit.limited) {
      const wait = resetInWords(emailLimit.retryAfter);
      const msg = `Too many attempts for that email. Wait about ${wait} and try once more, or sign in if you already created an account.`;
      if (wantsJson) return NextResponse.json({ error: msg, code: "too_many_email", retryAfter: emailLimit.retryAfter }, { status: 429 });
      return NextResponse.redirect(siteRedirectUrl(`/signup?error=too_many&wait=${emailLimit.retryAfter}`, request), 303);
    }

    if (captchaEnabled()) {
      const captchaCheck = await verifyTurnstileToken({ token: captchaToken, ip });
      if (!captchaCheck.success) {
        const why = describeCaptchaFailure(captchaCheck.reason, captchaCheck.provider);
        // Log the machine-readable reason; the visitor gets the human one. When
        // this says captcha_config, the fix is in the Cloudflare dashboard, not
        // in anything the person can do.
        console.warn("[signup] captcha rejected:", why.code, why.detail || captchaCheck.reason, "provider:", captchaCheck.provider);
        if (wantsJson) return NextResponse.json({ error: why.error, code: why.code }, { status: 400 });
        return NextResponse.redirect(siteRedirectUrl(`/signup?error=${why.code}`, request), 303);
      }
    }

    if (role === "DEALER" && (!dealerName || !phone)) {
       const missing = !dealerName && !phone
         ? "Business name and business phone are both needed to register a dealership."
         : !dealerName
         ? "Your business name is needed to register a dealership."
         : "A business phone number is needed to register a dealership.";
       const fields = !dealerName && !phone
         ? { dealerName: "Business name is required.", phone: "Business phone is required." }
         : !dealerName
         ? { dealerName: "Business name is required." }
         : { phone: "Business phone is required." };
       if (wantsJson) return NextResponse.json({ error: missing, fields, code: "dealer_details" }, { status: 400 });
       return NextResponse.redirect(siteRedirectUrl("/signup?error=dealer_details", request), 303);
    }

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      // Verification is off (mail sender not live yet): a person who already
      // registered — verified or not — simply signs in here. The old path
      // resent an OTP that could not be delivered and left them stranded.
      if (!emailVerificationRequired()) {
        await createSession(existing.id, request);
        const dest = existing.role === "ADMIN" ? "/admin" : "/";
        if (wantsJson) return NextResponse.json({ success: true, redirect: dest });
        return NextResponse.redirect(siteRedirectUrl(dest, request), 303);
      }
      // Recovery path: if account exists but is not verified, issue a fresh OTP and continue verification flow.
      if (!existing.emailVerified) {
        const emailOtp = await createEmailOTP(email);
        const verificationSend = await sendVerificationEmail(email, existing.name || name, emailOtp);
        if (!verificationSend?.success) {
          const why = describeMailFailure(verificationSend?.error);
          console.warn("[signup] verification resend failed:", why.code, why.detail);
          // A fresh OTP already exists in the DB, and /verify offers Resend
          // code. The account is fine — this is a mail-delivery problem, so
          // hand the person to the page where they can finish, with a 200:
          // a 5xx through Cloudflare replaces our sentence with an HTML
          // error page and the visitor sees "something went wrong" instead.
          const redirectUrl = `/verify?email=${encodeURIComponent(email)}&notice=mail_failed${existing.role === "DEALER" ? "&next=%2Fbusiness" : ""}`;
          if (why.who === "address") {
            if (wantsJson) {
              return NextResponse.json({ error: why.error, code: why.code }, { status: 400 });
            }
            return NextResponse.redirect(siteRedirectUrl(`/signup?error=${why.code}`, request), 303);
          }
          if (wantsJson) {
            return NextResponse.json({ success: true, redirect: redirectUrl, mailFailed: true, warning: why.error });
          }
          return NextResponse.redirect(siteRedirectUrl(redirectUrl, request), 303);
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
    if (!emailVerificationRequired()) {
      // No working mail sender yet: create the account and log them straight
      // in. emailVerified stays null, so turning REQUIRE_EMAIL_VERIFICATION
      // back on later still asks these accounts to confirm their address.
      await createSession(user.id, request);
      const dest = user.role === "ADMIN" ? "/admin" : "/";
      if (wantsJson) return NextResponse.json({ success: true, redirect: dest });
      return NextResponse.redirect(siteRedirectUrl(dest, request), 303);
    }

    const emailOtp = await createEmailOTP(email);
    const verificationSend = await sendVerificationEmail(email, name, emailOtp);
    if (!verificationSend?.success) {
      const why = describeMailFailure(verificationSend?.error);
      console.warn("[signup] verification dispatch failed:", why.code, why.detail);

      if (why.who === "server") {
        // Our mail service is the thing that failed. The user row and a valid
        // 30-minute OTP exist, so keeping them and handing the person to the
        // verification page costs nothing and saves them registering twice.
        const redirectUrl = `/verify?email=${encodeURIComponent(email)}&notice=mail_failed${role === "DEALER" ? "&next=%2Fbusiness" : ""}`;
        if (wantsJson) {
          return NextResponse.json({ success: true, redirect: redirectUrl, mailFailed: true, warning: why.error });
        }
        return NextResponse.redirect(
          siteRedirectUrl(`/signup?error=mail_provider&email=${encodeURIComponent(email)}`, request), 303
        );
      }

      // The address itself rejected us: no point leaving an account that can
      // never be confirmed. Roll back so they can sign up with a working one.
      await db.$transaction(async (tx) => {
        await tx.verificationToken.deleteMany({ where: { identifier: email } });
        await tx.user.delete({ where: { id: user.id } });
        if (parsedDealerId) {
          await tx.dealer.delete({ where: { id: parsedDealerId } });
        }
      });

      // 400, not 502: Cloudflare rewrites a 5xx origin response into its own
      // HTML error page, which hides the one sentence that tells the person
      // their address — not the site — is the problem.
      if (wantsJson) {
        return NextResponse.json({ error: why.error, code: why.code }, { status: 400 });
      }
      return NextResponse.redirect(siteRedirectUrl(`/signup?error=${why.code}`, request), 303);
    }
    
    // Redirect all users to the interactive Verification Portal first
    const redirectUrl = `/verify?email=${encodeURIComponent(email)}${role === "DEALER" ? "&next=%2Fbusiness" : ""}`;
    if (wantsJson) return NextResponse.json({ success: true, redirect: redirectUrl });
    return NextResponse.redirect(siteRedirectUrl(redirectUrl, request), 303);
  } catch (err) {
    console.error("Signup error:", err);
    const wantsJson = request.headers.get("accept")?.includes("application/json");
    if (wantsJson) {
      return NextResponse.json(
        { error: "Something broke on our side while creating the account. Please try once more; if it keeps happening, contact hello@welshmotorhub.co.ke." },
        { status: 500 }
      );
    }
    return NextResponse.redirect(siteRedirectUrl("/signup?error=unknown", request), 303);
  }
}
