// src/lib/request-origin.js
// The origin a redirect should be built against — and why `request.url` is not
// it.
//
// Inside the Azure Container App the server binds `HOSTNAME=0.0.0.0 PORT=3000`,
// and Next's standalone server builds `request.url` from that bind address
// rather than the public host the browser used. So every
// `NextResponse.redirect(new URL("/login?error=…", request.url))` sent visitors
// to `https://0.0.0.0:3000/…` — Chrome answered ERR_SSL_PROTOCOL_ERROR and the
// flow died before the error message could be read. Sign-up, log-in and the
// Google callback all went through this path.
//
// The host is taken from `x-forwarded-host` (Cloudflare and Container Apps both
// set it), falling back to the canonical site origin. A Host header is only
// ever trusted if it is on the allow-list, because reflecting an arbitrary
// attacker-controlled host into a redirect is a host-header injection and an
// open redirect in one move.

import { getSiteOrigin } from "@/lib/site-url";

const DEV_LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]"]);

function hostOf(value) {
  if (!value) return "";
  const raw = String(value).trim().toLowerCase();
  try {
    return new URL(raw.includes("://") ? raw : `https://${raw}`).host.toLowerCase();
  } catch {
    return raw;
  }
}

function bareHostname(host) {
  const h = host.replace(/^\[/, "");
  if (h.includes("]")) return h.slice(0, h.indexOf("]"));
  return h.split(":")[0];
}

/** Hostnames this app is willing to redirect to. */
export function allowedHosts() {
  const canonical = hostOf(getSiteOrigin());
  const bare = bareHostname(canonical);
  const hosts = new Set([canonical, `www.${bare}`]);

  // Retired domains and any extra preview host, comma-separated.
  for (const extra of (process.env.ALLOWED_REQUEST_HOSTS || "").split(",")) {
    const h = hostOf(extra.trim());
    if (h) hosts.add(h);
  }

  if (process.env.NODE_ENV !== "production") {
    for (const local of DEV_LOCAL_HOSTS) hosts.add(local);
  }
  return hosts;
}

export function isTrustedHost(host) {
  if (!host) return false;
  const allowed = allowedHosts();
  if (allowed.has(host)) return true;
  // Dev servers run on a port; the allow-list holds bare names.
  const bare = bareHostname(host);
  if (allowed.has(bare)) return true;
  for (const entry of allowed) {
    if (bareHostname(entry) === bare && entry.includes(":")) return true;
  }
  return false;
}

function firstHeader(value) {
  if (!value) return "";
  return String(value).split(",")[0].trim();
}

/**
 * The origin the browser believes it is talking to. Never returns a
 * container-internal address.
 */
export function requestOrigin(request) {
  const header = (name) => {
    try {
      return request?.headers?.get?.(name) ?? null;
    } catch {
      return null;
    }
  };
  const forwardedHost = hostOf(firstHeader(header("x-forwarded-host")));
  const plainHost = hostOf(header("host"));
  const urlHost = (() => {
    try {
      return hostOf(new URL(request.url).host);
    } catch {
      return "";
    }
  })();

  const host =
    [forwardedHost, plainHost, urlHost].find(isTrustedHost) || hostOf(getSiteOrigin());

  let proto = firstHeader(header("x-forwarded-proto")) || "https";
  const bare = bareHostname(host);
  // A local dev server speaks plain http; do not let a stale forwarded-proto
  // header push the browser onto https://localhost and break the flow again.
  if (process.env.NODE_ENV !== "production" && DEV_LOCAL_HOSTS.has(bare)) proto = "http";

  return `${proto}://${host}`;
}

/**
 * Drop-in for `new URL(path, request.url)`. Accepts an absolute path or an
 * absolute URL that is already on a trusted host.
 */
export function siteRedirectUrl(path, request) {
  const value = String(path || "/");
  if (/^https?:\/\//i.test(value)) {
    try {
      const u = new URL(value);
      if (isTrustedHost(hostOf(u.host))) return u;
    } catch {
      /* fall through to the safe origin below */
    }
    const origin = requestOrigin(request);
    return new URL(new URL(value).pathname + new URL(value).search, origin);
  }
  return new URL(value.startsWith("/") ? value : `/${value}`, requestOrigin(request));
}

/** Convenience for the very common `NextResponse.redirect(siteRedirect(...))`. */
export function siteRedirect(path, request, init) {
  return new Response(null, {
    status: init?.status || 307,
    headers: { Location: siteRedirectUrl(path, request).toString(), ...(init?.headers || {}) },
  });
}
