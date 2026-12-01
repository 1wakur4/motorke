// __tests__/request-origin.test.js
// The bug these tests pin is a real one: inside the Azure Container App the
// server binds HOSTNAME=0.0.0.0 PORT=3000, and Next builds request.url from
// that, so every auth redirect sent the browser to https://0.0.0.0:3000 and
// Chrome reported ERR_SSL_PROTOCOL_ERROR. Sign-up and log-in looked broken.

import {
  requestOrigin,
  siteRedirectUrl,
  allowedHosts,
  isTrustedHost,
  sharedCookieDomain,
} from "@/lib/request-origin";

function req({ url, host, forwardedHost, forwardedProto, siteUrl, production = true } = {}) {
  process.env.NEXT_PUBLIC_SITE_URL = siteUrl || "https://bidgari.com";
  // The container runs production; jest defaults to "test", which would make
  // the loopback bind address look trustworthy and hide the bug.
  process.env.NODE_ENV = production ? "production" : "test";
  const headers = new Map();
  if (host) headers.set("host", host);
  if (forwardedHost) headers.set("x-forwarded-host", forwardedHost);
  if (forwardedProto) headers.set("x-forwarded-proto", forwardedProto);
  return {
    url: url || "https://0.0.0.0:3000/api/auth/login",
    headers: { get: (k) => headers.get(String(k).toLowerCase()) ?? null },
  };
}

describe("requestOrigin", () => {
  it("uses the public host the browser used, not the container bind address", () => {
    expect(requestOrigin(req({ forwardedHost: "bidgari.com", forwardedProto: "https" }))).toBe(
      "https://bidgari.com"
    );
  });

  it("keeps a visitor on www on www", () => {
    expect(
      requestOrigin(req({ forwardedHost: "www.bidgari.com", forwardedProto: "https" }))
    ).toBe("https://www.bidgari.com");
  });

  it("falls back to the canonical origin when nothing was forwarded", () => {
    expect(requestOrigin(req({ host: "0.0.0.0:3000" }))).toBe("https://bidgari.com");
  });

  it("never reflects an attacker-controlled host", () => {
    const evil = req({ forwardedHost: "evil.com", forwardedProto: "https" });
    expect(requestOrigin(evil)).toBe("https://bidgari.com");
    expect(requestOrigin(evil)).not.toContain("evil.com");
  });

  it("rejects the suffix trick bidgari.com.evil.com", () => {
    expect(requestOrigin(req({ forwardedHost: "bidgari.com.evil.com" }))).toBe("https://bidgari.com");
  });

  it("rejects a host that only ends with the site name", () => {
    expect(isTrustedHost("notbidgari.com")).toBe(false);
    expect(isTrustedHost("bidgari.com")).toBe(true);
    expect(isTrustedHost("www.bidgari.com")).toBe(true);
  });

  it("accepts an extra host listed in ALLOWED_REQUEST_HOSTS", () => {
    process.env.ALLOWED_REQUEST_HOSTS = "staging.bidgari.co.ke, preview.example.com";
    expect(
      requestOrigin(req({ forwardedHost: "staging.bidgari.co.ke", forwardedProto: "https" }))
    ).toBe("https://staging.bidgari.co.ke");
    process.env.ALLOWED_REQUEST_HOSTS = "";
  });

  it("trusts a loopback dev server on any port", () => {
    const origin = requestOrigin(
      req({
        url: "http://0.0.0.0:3077/api/auth/login",
        host: "0.0.0.0:3077",
        siteUrl: "http://localhost:3000",
        production: false,
      })
    );
    expect(origin).toBe("http://0.0.0.0:3077");
  });

  it("lists the apex and www of the canonical site as allowed", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://bidgari.com";
    expect([...allowedHosts()]).toEqual(expect.arrayContaining(["bidgari.com", "www.bidgari.com"]));
  });
});

describe("sharedCookieDomain", () => {
  // bidgari.com and www.bidgari.com both serve the site. A host-only session
  // cookie is invisible across that line, so signing in on one reads as signed
  // out on the other.
  it("scopes the cookie to the site so apex and www share a session", () => {
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_SITE_URL = "https://bidgari.com";
    expect(sharedCookieDomain(req({ host: "bidgari.com" }))).toBe(".bidgari.com");
    expect(sharedCookieDomain(req({ host: "www.bidgari.com" }))).toBe(".bidgari.com");
  });

  it("stays host-only on localhost so the cookie is still accepted", () => {
    expect(
      sharedCookieDomain(req({ siteUrl: "http://localhost:3000", host: "localhost:3000" }))
    ).toBeNull();
  });

  // The first version of this helper refused to claim .bidgari.com unless the
  // request's own Host looked like the site. That was wrong on this
  // infrastructure and shipped a silent no-op: Cloudflare overwrites
  // X-Forwarded-Host (proven against production — sending
  // `X-Forwarded-Host: www.bidgari.com` still resolves the apex) and the
  // Container App reports its own FQDN, so the server cannot see the hostname
  // the visitor used and never claimed the domain. The cookie scope follows the
  // canonical origin instead; on a host that is not the site the cookie is
  // ignored, which only affects the ACA URL directly, and COOKIE_DOMAIN=
  // overrides it for any deployment that needs host-only cookies.
  it("follows the canonical origin, since the request host is not observable", () => {
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_SITE_URL = "https://bidgari.com";
    expect(sharedCookieDomain(req({ host: "sharp-fern.azurecontainerapps.io" }))).toBe(".bidgari.com");
    expect(sharedCookieDomain(req({ host: "0.0.0.0:3000" }))).toBe(".bidgari.com");
  });

  it("honours an explicit COOKIE_DOMAIN, including an empty one", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://bidgari.com";
    process.env.COOKIE_DOMAIN = ".auth.bidgari.com";
    expect(sharedCookieDomain()).toBe(".auth.bidgari.com");
    process.env.COOKIE_DOMAIN = "";
    expect(sharedCookieDomain()).toBeNull();
    delete process.env.COOKIE_DOMAIN;
  });

  it("shares the cookie when the container reports its own bind address", () => {
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_SITE_URL = "https://bidgari.com";
    expect(
      sharedCookieDomain(
        req({ url: "https://0.0.0.0:3000/api/auth/login", host: "0.0.0.0:3000", forwardedHost: "bidgari.com", forwardedProto: "https" })
      )
    ).toBe(".bidgari.com");
    // no forwarded header at all -> canonical fallback, still the right domain
    expect(
      sharedCookieDomain(req({ url: "https://0.0.0.0:3000/api/auth/login", host: "0.0.0.0:3000" }))
    ).toBe(".bidgari.com");
  });

  it("tolerates a missing request", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://bidgari.com";
    expect(() => sharedCookieDomain()).not.toThrow();
  });
});

describe("siteRedirectUrl", () => {
  it("builds an absolute URL on the trusted origin", () => {
    const u = siteRedirectUrl(
      "/login?error=captcha",
      req({ forwardedHost: "bidgari.com", forwardedProto: "https" })
    );
    expect(u.toString()).toBe("https://bidgari.com/login?error=captcha");
  });

  it("does not need a leading slash", () => {
    const u = siteRedirectUrl("signup?error=exists", req({ forwardedHost: "bidgari.com" }));
    expect(u.pathname).toBe("/signup");
  });

  it("keeps the path of an absolute URL but rewrites a hostile host", () => {
    const u = siteRedirectUrl(
      "https://evil.com/steal?next=1",
      req({ forwardedHost: "bidgari.com", forwardedProto: "https" })
    );
    expect(u.origin).toBe("https://bidgari.com");
    expect(u.pathname).toBe("/steal");
  });

  it("passes through an absolute URL that is already on the site", () => {
    const u = siteRedirectUrl(
      "https://bidgari.com/account?tab=saved",
      req({ forwardedHost: "bidgari.com" })
    );
    expect(u.toString()).toBe("https://bidgari.com/account?tab=saved");
  });

  it("survives a missing request argument rather than throwing at the user", () => {
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_SITE_URL = "https://bidgari.com";
    expect(siteRedirectUrl("/login", null).toString()).toBe("https://bidgari.com/login");
  });
});
