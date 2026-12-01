// __tests__/google-errors.test.js
// "We could not verify your Google session. Please try again." was returned for
// every exchange failure. On a URL still carrying a spent code, "try again" is a
// trap: each refresh fails identically. These pin the split.

import { describeGoogleExchangeFailure } from "@/lib/signup-errors";

function err(googleError, description, message) {
  const e = new Error(message || `Google token exchange failed: 400 {"error":"${googleError}"}`);
  e.googleError = googleError;
  e.description = description;
  return e;
}

describe("describeGoogleExchangeFailure", () => {
  it("names a spent code as a spent code, and sends them back to the button", () => {
    const why = describeGoogleExchangeFailure(err("invalid_grant", "Code has been redeemed"));
    expect(why.code).toBe("oauth_used");
    expect(why.error).toMatch(/already been used/i);
    // the copy must not be "try again" while sitting on the URL that just failed
    expect(why.error).toMatch(/Continue with Google|start again/i);
    expect(why.error).not.toMatch(/^We could not verify your Google session/i);
  });

  it("says so when the server has no credentials at all", () => {
    const why = describeGoogleExchangeFailure(err("unconfigured"));
    expect(why.code).toBe("oauth_unavailable");
    expect(why.who).toBe("server");
    expect(why.error).toMatch(/not configured/i);
  });

  it("separates a stale secret from anything the visitor did", () => {
    const why = describeGoogleExchangeFailure(err("invalid_client", "Unauthorized"));
    expect(why.code).toBe("oauth_client");
    expect(why.who).toBe("server");
    expect(why.error).toMatch(/our side|email/i);
  });

  it("recognises a redirect allowlist problem", () => {
    expect(describeGoogleExchangeFailure(err("redirect_uri_mismatch")).code).toBe("oauth_redirect_mismatch");
  });

  it("treats a network failure as ours and retryable", () => {
    const why = describeGoogleExchangeFailure(err("", "", "fetch failed"));
    expect(why.code).toBe("oauth_network");
    expect(why.error).toMatch(/reach Google/i);
  });

  it("keeps a distinct bucket for an unrecognised code rather than guessing", () => {
    const why = describeGoogleExchangeFailure(err("brand_new_error"));
    expect(why.code).toBe("oauth_exchange");
    expect(why.who).toBe("unknown");
  });

  it("reports a cancellation as the person's own action", () => {
    expect(describeGoogleExchangeFailure(err("access_denied")).code).toBe("oauth_cancelled");
  });
});

describe("the exchange path is honest about what it learned", () => {
  const fs = require("fs");
  const path = require("path");
  const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

  it("carries Google's error code up from the token endpoint", () => {
    const lib = read("src/lib/google-auth.js");
    expect(lib).toMatch(/err\.googleError = googleError/);
    // no longer only a flattened string
    expect(lib).toMatch(/parsed\.error/);
  });

  it("refuses to reuse an authorization code", () => {
    const route = read("src/app/api/auth/google/callback/route.js");
    expect(route).toMatch(/markSpent\(code\)/);
    expect(route).toMatch(/alreadySpent\(code\)/);
    expect(route).toMatch(/oauth_used/);
  });

  it("verifies the nonce it sent", () => {
    const start = read("src/app/api/auth/google/start/route.js");
    const cb = read("src/app/api/auth/google/callback/route.js");
    expect(start).toMatch(/NONCE_COOKIE, nonce/);
    expect(cb).toMatch(/cookieNonce !== payload\.nonce/);
    // and clears it, with the same attributes it was written with
    expect(cb).toMatch(/NONCE_COOKIE, "", attrs/);
  });
});
