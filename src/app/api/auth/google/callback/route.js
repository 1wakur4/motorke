import { NextResponse } from "next/server";
import { siteRedirectUrl, sharedCookieDomain } from "@/lib/request-origin";
import { createSession } from "@/lib/auth";
import {
  exchangeGoogleCode,
  verifyGoogleToken,
  upsertGoogleUser,
  destinationForRole,
  maybeWelcomeEmail,
  isGoogleOAuthConfigured,
} from "@/lib/google-auth";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "wmh_oauth_state";
const NEXT_COOKIE = "wmh_oauth_next";

// A cookie is identified by (name, domain, path). The start route writes these
// with Domain=<site>, so clearing them has to say the same thing or the browser
// treats it as a different cookie and the stale state survives for its 10 min.
function clearOauthCookies(res, request) {
  const domain = sharedCookieDomain(request);
  const attrs = { path: "/", maxAge: 0, ...(domain ? { domain } : {}) };
  res.cookies.set(STATE_COOKIE, "", attrs);
  res.cookies.set(NEXT_COOKIE, "", attrs);
  return res;
}

// 303, not the default 307: a redirect after a state-changing request tells the
// browser to arrive with GET. NextResponse.redirect() is 307, which replays the
// original method onto the destination.
function loginErrorRedirect(request, error) {
  const res = NextResponse.redirect(
    siteRedirectUrl(`/login?error=${encodeURIComponent(error)}`, request),
    303
  );
  return clearOauthCookies(res, request);
}

export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const errorParam = url.searchParams.get("error");

  if (errorParam) {
    // User dismissed the consent screen, etc.
    return loginErrorRedirect(request, "oauth_cancelled");
  }

  if (!isGoogleOAuthConfigured() || !code || !stateParam) {
    return loginErrorRedirect(request, "oauth_invalid");
  }

  const cookieState = request.cookies.get(STATE_COOKIE)?.value;
  const next = request.cookies.get(NEXT_COOKIE)?.value || null;

  if (!cookieState || cookieState !== stateParam) {
    return loginErrorRedirect(request, "oauth_state");
  }

  let tokens;
  try {
    tokens = await exchangeGoogleCode(code);
  } catch (err) {
    console.error("Google code exchange failed:", err);
    return loginErrorRedirect(request, "oauth_exchange");
  }
  if (!tokens?.id_token) {
    return loginErrorRedirect(request, "oauth_exchange");
  }

  const payload = await verifyGoogleToken(tokens.id_token);
  if (!payload?.email) {
    return loginErrorRedirect(request, "oauth_verify");
  }

  let result;
  try {
    result = await upsertGoogleUser({
      email: payload.email,
      name: payload.name,
      googleId: payload.sub,
      avatarUrl: payload.picture,
    });
  } catch (err) {
    console.error("Google upsert user failed:", err);
    return loginErrorRedirect(request, "oauth_user");
  }

  if (!result.user.active) {
    return loginErrorRedirect(request, "inactive");
  }

  await createSession(result.user.id, request);
  void maybeWelcomeEmail(result);

  const fallback = destinationForRole(result.user.role);
  const dest = next || fallback;

  const res = NextResponse.redirect(siteRedirectUrl(dest, request), 303);
  return clearOauthCookies(res, request);
}
