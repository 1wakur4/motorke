import { NextResponse } from "next/server";
import { getSiteOrigin } from "@/lib/site-url";
import crypto from "node:crypto";
import { siteRedirectUrl } from "@/lib/request-origin";
import {
  buildGoogleAuthUrl,
  isGoogleOAuthConfigured,
} from "@/lib/google-auth";

export const dynamic = "force-dynamic";

/**
 * Scope the OAuth state cookie to the site's own hostname so apex and www can
 * both read it (the callback always lands on the canonical apex, because that
 * is what is registered in the Google console). Nothing for a bare IP or
 * localhost — a cookie domain has to be a real domain or the browser drops it.
 *
 * Uses the full hostname rather than the last two labels: `bidgari.co.ke` must
 * not become `.co.ke`, and a public-suffix slice would be refused anyway.
 */
function oauthCookieDomain() {
  try {
    const host = new URL(getSiteOrigin()).hostname.toLowerCase();
    if (/^[0-9.]+$/.test(host) || host === "[::1]" || host === "::1") return null;
    if (host === "localhost") return null;
    if (!host.includes(".")) return null;
    return `.${host}`;
  } catch {
    return null;
  }
}

const STATE_COOKIE = "wmh_oauth_state";
const NEXT_COOKIE = "wmh_oauth_next";

/**
 * Restrict the post-auth redirect to internal absolute paths to prevent
 * open-redirect abuse via ?next= manipulation.
 */
function sanitizeNext(raw) {
  if (!raw || typeof raw !== "string") return null;
  if (!raw.startsWith("/")) return null;
  if (raw.startsWith("//")) return null;
  return raw.slice(0, 500);
}

export async function GET(request) {
  const url = new URL(request.url);

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      siteRedirectUrl("/login?error=oauth_unavailable", request)
    );
  }

  const next = sanitizeNext(url.searchParams.get("next"));
  const mode = url.searchParams.get("mode") === "signup" ? "signup" : "signin";

  const state = crypto.randomBytes(24).toString("hex");
  const nonce = crypto.randomBytes(16).toString("hex");

  const authUrl = buildGoogleAuthUrl({ state, nonce, mode });
  if (!authUrl) {
    return NextResponse.redirect(
      siteRedirectUrl("/login?error=oauth_unavailable", request)
    );
  }

  const res = NextResponse.redirect(authUrl);
  const isProd = process.env.NODE_ENV === "production";
  // The redirect_uri is always the canonical apex (that is what is registered
  // in the Google console), so a flow started on www.bidgari.com finishes on
  // bidgari.com. Scope the state cookie to the registrable domain so the two
  // halves of that handshake can see each other; cookies are host-minted, and
  // without this the callback reads no state and answers oauth_state.
  const cookieDomain = oauthCookieDomain();
  const attrs = {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 600,
    ...(cookieDomain ? { domain: cookieDomain } : {}),
  };
  res.cookies.set(STATE_COOKIE, state, attrs);
  if (next) res.cookies.set(NEXT_COOKIE, next, attrs);
  return res;
}
