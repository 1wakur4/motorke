import { NextResponse } from "next/server";
import { siteRedirectUrl } from "@/lib/request-origin";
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

function clearOauthCookies(res) {
  res.cookies.set(STATE_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(NEXT_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}

// `origin` here used to be `new URL(request.url).origin`, which in the
// Container App is the bind address (https://0.0.0.0:3000) — the browser then
// reported ERR_SSL_PROTOCOL_ERROR instead of the error we meant to show.
function loginErrorRedirect(request, error) {
  return clearOauthCookies(
    NextResponse.redirect(siteRedirectUrl(`/login?error=${encodeURIComponent(error)}`, request))
  );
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

  await createSession(result.user.id);
  void maybeWelcomeEmail(result);

  const fallback = destinationForRole(result.user.role);
  const dest = next || fallback;

  return clearOauthCookies(NextResponse.redirect(siteRedirectUrl(dest, request)));
}
