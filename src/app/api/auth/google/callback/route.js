import { NextResponse } from "next/server";
import { siteRedirectUrl, sharedCookieDomain } from "@/lib/request-origin";
import { describeGoogleExchangeFailure } from "@/lib/signup-errors";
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

// An authorization code is spendable once. Google answers a second attempt with
// invalid_grant, and the old copy said "please try again" — on a URL that still
// contains the spent code, so every retry failed the same way and the person was
// trapped on the callback page. Codes are remembered briefly so a re-hit gets the
// truth ("press Continue with Google again") instead of an instruction to fail.
// Best-effort across replicas by design: missing the dedupe is not a security
// issue, only a slightly less helpful message.
const spentCodes = new Map(); // code -> expiry epoch ms
const SPENT_MS = 10 * 60 * 1000;

function markSpent(code) {
  const now = Date.now();
  for (const [k, expires] of spentCodes) if (expires < now) spentCodes.delete(k);
  spentCodes.set(code, now + SPENT_MS);
  if (spentCodes.size > 5000) spentCodes.delete(spentCodes.keys().next().value);
}

function alreadySpent(code) {
  const expires = spentCodes.get(code);
  if (!expires) return false;
  if (expires < Date.now()) {
    spentCodes.delete(code);
    return false;
  }
  return true;
}

const STATE_COOKIE = "wmh_oauth_state";
const NEXT_COOKIE = "wmh_oauth_next";
const NONCE_COOKIE = "wmh_oauth_nonce";

// A cookie is identified by (name, domain, path). The start route writes these
// with Domain=<site>, so clearing them has to say the same thing or the browser
// treats it as a different cookie and the stale state survives for its 10 min.
function clearOauthCookies(res) {
  const domain = sharedCookieDomain();
  const attrs = { path: "/", maxAge: 0, ...(domain ? { domain } : {}) };
  res.cookies.set(STATE_COOKIE, "", attrs);
  res.cookies.set(NEXT_COOKIE, "", attrs);
  res.cookies.set(NONCE_COOKIE, "", attrs);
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
  return clearOauthCookies(res);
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

  if (alreadySpent(code)) {
    console.warn("[google] replayed authorization code");
    return loginErrorRedirect(request, "oauth_used");
  }
  markSpent(code);

  let tokens;
  try {
    tokens = await exchangeGoogleCode(code);
  } catch (err) {
    // The precise Google code goes to the log; the person gets the sentence that
    // matches their actual situation, including "this is our side".
    const why = describeGoogleExchangeFailure(err);
    console.error("[google] exchange failed:", why.code, why.detail, "|", err?.message);
    return loginErrorRedirect(request, why.code);
  }
  if (!tokens?.id_token) {
    // A 200 with no id_token means the consent did not include the openid scope,
    // which is a configuration fault rather than anything the visitor did.
    console.error("[google] token response had no id_token:", Object.keys(tokens || {}).join(","));
    return loginErrorRedirect(request, "oauth_no_idtoken");
  }

  const payload = await verifyGoogleToken(tokens.id_token);
  if (!payload?.email) {
    return loginErrorRedirect(request, "oauth_verify");
  }

  // The id_token must carry the nonce this browser was sent. Without this check
  // a token from any other Google flow with the same audience would be accepted.
  const cookieNonce = request.cookies.get(NONCE_COOKIE)?.value;
  if (cookieNonce && payload.nonce && cookieNonce !== payload.nonce) {
    console.warn("[google] nonce mismatch on id_token");
    return loginErrorRedirect(request, "oauth_nonce");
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
  return clearOauthCookies(res);
}
