// src/lib/signup-errors.js
// What a failed registration actually means, in the user's language.
//
// The signup route previously collapsed every zod failure into "Please fill all
// required fields correctly." and every captcha rejection into "Captcha
// verification failed." Both were true statements about nothing: a person whose
// password lacked a capital letter was told their fields were wrong, and a
// siteowner whose Turnstile widget was misconfigured was told the visitor was a
// bot. The information needed to fix either case was already in hand and thrown
// away.
//
// Each helper returns { code, error, fields? } so the caller can answer both
// transports it has: a JSON body for the fetch-based form, and a ?error=<code>
// redirect for a no-JS submit.

const FIELD_LABELS = {
  name: "Full name",
  email: "Email",
  password: "Password",
  confirm: "Password confirmation",
  dealerName: "Business name",
  dealerType: "Business type",
  county: "County",
  phone: "Phone",
  role: "Account type",
  hp: "Spam check",
  website: "Spam check",
};

/** zod issues -> one sentence per field, plus a sentence for the banner. */
export function fieldErrorsFromZod(error) {
  const fields = {};
  for (const issue of error?.issues || []) {
    const key = issue.path?.[0];
    if (typeof key !== "string" || fields[key]) continue;
    fields[key] = messageForIssue(key, issue);
  }
  return fields;
}

function messageForIssue(field, issue) {
  const label = FIELD_LABELS[field] || field;

  // The fields a person gets wrong most often, said in their words rather than
  // the library's. "Too small: expected string to have >=2 characters" is
  // technically true and useless next to a name box.
  // zod 4 reports an email failure as invalid_format/format:"email"; zod 3 used
  // invalid_string/validation:"email". Handle both, since the message shown here
  // is the one a person acts on.
  if (field === "email" && (issue.code === "invalid_string" || issue.code === "invalid_format")) {
    return "That does not look like an email address — check for a typo, or a missing @ or .com.";
  }
  if (field === "name" && issue.code === "too_small") {
    return "Please enter your full name — at least 2 characters.";
  }
  if (field === "confirm") {
    return "The two passwords are not the same.";
  }
  if (field === "password" && issue.code === "too_small") {
    return "Password must be at least 8 characters.";
  }

  // Zod carries a purpose-built message for the password rules; use it.
  if (issue.message && issue.code !== "invalid_type" && issue.code !== "invalid_enum_value") {
    return issue.message;
  }
  switch (issue.code) {
    case "invalid_type":
      return `${label} is required.`;
    case "invalid_format":
      if (issue.format === "email") return "That does not look like an email address.";
      return `${label} is not in the right format.`;
    case "invalid_string":
      if (issue.validation === "email") return "That does not look like an email address.";
      if (issue.validation?.startsWith?.("regex")) return `${label} is not in the right format.`;
      return `${label} is not in the right format.`;
    case "too_small":
      if (field === "password") return "Password must be at least 8 characters.";
      if (field === "name") return "Please enter your full name — at least 2 characters.";
      return `${label} is too short.`;
    case "too_big":
      if (field === "password") return "Password must be under 128 characters.";
      return `${label} is too long.`;
    case "invalid_enum_value":
      return `${label} must be one of: ${issue.options?.join(", ")}.`;
    default:
      return issue.message || `${label} is not right.`;
  }
}

/** One line for the banner: the first field problem, named. */
export function firstFieldSentence(fields) {
  const keys = Object.keys(fields || {});
  if (!keys.length) return "Please check the form and try again.";
  return fields[keys[0]];
}

/**
 * Turnstile / reCAPTCHA error-codes, translated.
 *
 * The distinction that matters is between the visitor and us. `human` means the
 * widget genuinely did not complete; `server` means our configuration or network
 * is at fault, and telling a real person they failed a robot test because of
 * that is both a lie and the reason they give up on registering.
 */
export function describeCaptchaFailure(reason, provider) {
  const raw = String(reason || "");
  const codes = raw.split(",").map((c) => c.trim()).filter(Boolean);

  const serverSide = codes.filter((c) =>
    ["bad-request", "invalid-input-secret", "site-pkey-error", "site-secret-mismatched", "unconfigured-sitekey"].includes(c)
  );
  if (serverSide.length) {
    return {
      who: "server",
      code: "captcha_config",
      detail: serverSide.join(","),
      error:
        "Our security check is misconfigured, so we cannot verify you. This is our side, not yours — please try again in a few minutes or contact hello@welshmotorhub.co.ke.",
    };
  }

  if (codes.includes("timeout-or-duplicate")) {
    return {
      who: "stale",
      code: "captcha_stale",
      error:
        "The security check had expired before we received it. Press the button in the box again and submit straight away.",
    };
  }

  if (codes.includes("invalid-input-response") || codes.includes("malformed-response")) {
    return {
      who: "blocked",
      code: "captcha_blocked",
      error:
        "Your browser is blocking the security check, so it could not run. Turn off strict tracking protection or ad blockers for this site and try again.",
    };
  }

  if (raw === "verification-network-error" || raw === "verification-request-failed") {
    return {
      who: "server",
      code: "captcha_network",
      error:
        "We could not reach the security-check service to confirm you are human. Please try again in a moment.",
    };
  }

  if (raw === "missing-token") {
    return {
      who: "early",
      code: "captcha_missing",
      error: "Please wait for the security check to finish before pressing Sign Up.",
    };
  }

  return {
    who: "human",
    code: "captcha_failed",
    error: "The security check did not pass. Click it once more and try again.",
  };
}

/**
 * How long until a rate-limited window clears. checkRateLimit reports
 * retryAfter in seconds; naming the wait is what stops a person hammering the
 * button, which is the only way to extend it.
 */
export function resetInWords(retryAfterSeconds) {
  const secs = Number(retryAfterSeconds);
  if (!Number.isFinite(secs) || secs <= 0) return "a few minutes";
  if (secs <= 90) return "about a minute";
  const minutes = Math.ceil(secs / 60);
  if (minutes < 60) return `${minutes} minutes`;
  return `${Math.ceil(minutes / 60)} hours`;
}

/**
 * A verification email can fail for two reasons that need opposite handling, and
 * the signup route previously treated them identically: it deleted the account
 * and told the person to try again.
 *
 * - the ADDRESS is unreachable (a typo, a domain that rejects us). Registering
 *   again with the same spelling fails the same way, so rolling back and saying
 *   "check the address" is the only useful answer.
 * - OUR MAIL SERVICE is down, unauthenticated, or rate limited. The account and
 *   its code are fine and the code is valid for 30 minutes, so deleting them
 *   turns our outage into their lost work. Send them to /verify instead and let
 *   the resend button do its job when the provider recovers.
 */
export function describeMailFailure(rawError) {
  const msg = String(rawError || "").toLowerCase();

  // Our sender got in trouble, not the recipient. Zoho answers every send
  // with "550 5.4.6 Unusual sending activity detected" once it abuse-blocks
  // the account; reading that as a bad address rolled back real sign-ups and
  // blamed the visitor for our locked mailbox. Checked before the generic
  // 5xx codes for exactly that reason.
  const senderBlocked = [
    "unusual sending activity", "to unblock", "usage policy",
    "sending limit exceeded", "account temporarily blocked", "sender blocked",
    "5.7.1", "relay not permitted", "relay access denied",
  ];
  if (senderBlocked.some((needle) => msg.includes(needle))) {
    return {
      who: "server",
      code: "mail_provider",
      error:
        "We could not send your verification email right now — that is our side, not yours. Your account is created and your code is still valid: open the verification page and use “Resend code” in a few minutes, or contact hello@welshmotorhub.co.ke.",
      detail: String(rawError || "").slice(0, 200),
    };
  }

  const badAddress = [
    "no such user", "user unknown", "does not exist", "mailbox unavailable",
    "550", "551", "553", "address rejected", "recipient rejected", "unacceptable",
    "does not like recipient",
  ];
  if (badAddress.some((needle) => msg.includes(needle))) {
    return {
      who: "address",
      code: "mail_bad_address",
      error:
        "That email address rejected our verification message — check the spelling, and whether the provider (for example a work or school inbox) blocks mail from outside.",
      detail: String(rawError || "").slice(0, 200),
    };
  }

  const ourFault = [
    "auth", "invalid api key", "unauthorized", "forbidden", "econnrefused",
    "enotfound", "econnreset",
    "etimedout", "enossl", "emfile", "too many", "rate limit", "quota",
    "network", "socket hang up", "verify domain", "not verified",
  ];
  if (ourFault.some((needle) => msg.includes(needle))) {
    return {
      who: "server",
      code: "mail_provider",
      error:
        "We could not send your verification email right now — that is our side, not yours. Your account is created and your code is still valid: open the verification page and use “Resend code” in a few minutes, or contact hello@welshmotorhub.co.ke.",
      detail: String(rawError || "").slice(0, 200),
    };
  }

  return {
    who: "unknown",
    code: "mail_unknown",
    error:
      "We could not send your verification email. Try once more, and if it happens again contact hello@welshmotorhub.co.ke.",
    detail: String(rawError || "").slice(0, 200),
  };
}

/**
 * A honeypot field whose value is our own site URL was filled by a password
 * manager (the previous field name, "website", is a recognised autofill target),
 * not by a bot. Treat it as empty so a human is never blocked by their own
 * tooling — which reads as "registration silently refuses to work".
 */
export function isOwnSiteUrl(value, origin) {
  let raw = String(value ?? "").trim();
  if (!raw) return false;
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  let host;
  try {
    host = new URL(raw).hostname.toLowerCase();
  } catch {
    return false;
  }

  // Any host of ours counts as autofill, not just the exact origin: a password
  // manager on www.bidgari.com fills https://www.bidgari.com while the canonical
  // origin is the apex, and comparing origins would reject that human.
  const sites = [origin, process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_APP_URL]
    .filter(Boolean)
    .map((o) => {
      try {
        return new URL(o).hostname.toLowerCase();
      } catch {
        return "";
      }
    })
    .filter(Boolean);

  // Dev and CI: a manager filling localhost:3056 when the site is localhost:3000.
  if (/^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(host)) {
    return sites.some((h) => /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(h));
  }
  return sites.some((h) => host === h || host.endsWith(`.${h}`));
}

/**
 * Why Google refused to trade the authorization code for a session.
 *
 * "We could not verify your Google session. Please try again." was returned for
 * all five causes, and four of them do not resolve by trying again. The codes
 * come from Google's token endpoint (oauth2.googleapis.com/token).
 */
export function describeGoogleExchangeFailure(err) {
  const code = String(err?.googleError || "");
  const detail = String(err?.description || err?.message || "").slice(0, 200);

  switch (code) {
    case "unconfigured":
      return {
        who: "server",
        code: "oauth_unavailable",
        detail,
        error:
          "Google sign-in is not configured on this server, so no one can use it. This is our side — please sign in with email, or contact hello@welshmotorhub.co.ke.",
      };

    case "invalid_grant":
      // One code, one exchange. Reached again by a refresh, a back button, a link
      // pasted into a new tab, or a prefetch — never by anything the person can do
      // on this page. Telling them to "try again" sends them to Google again, which
      // issues a fresh code, so this is recoverable: they just need to say what it is.
      return {
        who: "stale",
        code: "oauth_used",
        detail,
        error:
          "That Google sign-in link has already been used. Google codes work once. Start again from the sign-in page — do not refresh or reopen this URL.",
      };

    case "redirect_uri_mismatch":
      return {
        who: "server",
        code: "oauth_redirect_mismatch",
        detail,
        error:
          "Our Google app settings do not list this site as an allowed redirect. This is our side — please sign in with email for now.",
      };

    case "invalid_client":
      return {
        who: "server",
        code: "oauth_client",
        detail,
        error:
          "Google does not recognise this site's credentials — the client secret on the server is stale. This is our side; email sign-in still works.",
      };

    case "unauthorized_client":
      return {
        who: "server",
        code: "oauth_unauthorized_client",
        detail,
        error:
          "This Google app is not allowed to sign users in this way. This is our side — please sign in with email.",
      };

    case "access_denied":
      return {
        who: "human",
        code: "oauth_cancelled",
        detail,
        error: "Google sign-in was cancelled before it finished.",
      };

    case "invalid_request":
      return {
        who: "stale",
        code: "oauth_request",
        detail,
        error: "That sign-in attempt was malformed. Start again from the sign-in page.",
      };

    default:
      if (/network|fetch failed|ECONN|ETIMEDOUT|ENOTFOUND/i.test(String(err?.message || ""))) {
        return {
          who: "server",
          code: "oauth_network",
          detail,
          error:
            "We could not reach Google to confirm your sign-in. Please try once more — if it keeps happening, use email.",
        };
      }
      return {
        who: "unknown",
        code: "oauth_exchange",
        detail,
        error:
          "Google did not complete the sign-in. Try once more from the sign-in page, or use your email and password.",
      };
  }
}
