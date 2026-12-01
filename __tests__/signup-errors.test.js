// __tests__/signup-errors.test.js
// Registration failures used to arrive as "Please fill all required fields
// correctly." whatever the cause — including a password missing a capital
// letter, a misconfigured captcha, and a password manager filling the honeypot.
// These pin the translations that replace it.

import {
  fieldErrorsFromZod,
  firstFieldSentence,
  describeCaptchaFailure,
  describeMailFailure,
  resetInWords,
  isOwnSiteUrl,
} from "@/lib/signup-errors";
import { z } from "zod";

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
}).refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] });

function issues(input) {
  const r = signupSchema.safeParse(input);
  return r.success ? {} : fieldErrorsFromZod(r.error);
}

describe("field errors", () => {
  it("names the password rule that failed instead of blaming the form", () => {
    expect(issues({ name: "Jane Doe", email: "jane@x.com", password: "alllowercase1", confirm: "alllowercase1" }))
      .toEqual({ password: "Password must include at least one uppercase letter." });
  });

  it("says what is wrong with an email in words a person can act on", () => {
    const f = issues({ name: "Jane Doe", email: "nope", password: "StrongPass23", confirm: "StrongPass23" });
    expect(f.email).toMatch(/does not look like an email/);
  });

  it("does not quote the validator at someone whose name is short", () => {
    const f = issues({ name: "J", email: "jane@x.com", password: "StrongPass23", confirm: "StrongPass23" });
    expect(f.name).toBe("Please enter your full name — at least 2 characters.");
    expect(f.name).not.toMatch(/Too small/i);
  });

  it("reports the mismatch against the confirm field", () => {
    const f = issues({ name: "Jane Doe", email: "jane@x.com", password: "StrongPass23", confirm: "StrongPass99" });
    expect(f.confirm).toBe("The two passwords are not the same.");
  });

  it("reports every failing field, not just the first", () => {
    const f = issues({ name: "J", email: "nope", password: "abc", confirm: "xyz" });
    expect(Object.keys(f).sort()).toEqual(["confirm", "email", "name", "password"]);
  });

  it("gives the banner a sentence to show", () => {
    expect(firstFieldSentence({})).toMatch(/check the form/i);
    expect(firstFieldSentence({ email: "bad email" })).toBe("bad email");
  });
});

describe("captcha failures", () => {
  it("says so when the fault is our configuration, not the visitor", () => {
    for (const code of ["site-pkey-error", "invalid-input-secret", "unconfigured-sitekey", "bad-request"]) {
      const why = describeCaptchaFailure(code, "turnstile");
      expect(why.who).toBe("server");
      expect(why.error).toMatch(/our side|misconfigured|security-check service/i);
    }
  });

  it("distinguishes an expired token from a blocked widget", () => {
    expect(describeCaptchaFailure("timeout-or-duplicate").code).toBe("captcha_stale");
    expect(describeCaptchaFailure("invalid-input-response").code).toBe("captcha_blocked");
    expect(describeCaptchaFailure("invalid-input-response").error).toMatch(/blocking|tracking protection/i);
  });

  it("treats a network failure as ours", () => {
    expect(describeCaptchaFailure("verification-network-error").who).toBe("server");
  });

  it("keeps an honest fallback for an unrecognized code", () => {
    const why = describeCaptchaFailure("something-new");
    expect(why.code).toBe("captcha_failed");
    expect(why.who).toBe("human");
  });
});

describe("mail failures", () => {
  it("tells a typo from our outage — they need opposite handling", () => {
    expect(describeMailFailure("Mail command rejected: 550 5.1.1 No such user").code).toBe("mail_bad_address");
    expect(describeMailFailure("Mail command rejected: 550 5.1.1 No such user").who).toBe("address");
    expect(describeMailFailure("Invalid API key").code).toBe("mail_provider");
    expect(describeMailFailure("connect ECONNREFUSED 127.0.0.1:587").who).toBe("server");
  });

  it("keeps the account when our provider is the thing that broke", () => {
    expect(describeMailFailure("429 too many requests").error).toMatch(/account is created/i);
    expect(describeMailFailure("429 too many requests").error).toMatch(/Resend code/i);
  });
});

describe("rate limit copy", () => {
  it("names the wait so the person stops hammering the button", () => {
    expect(resetInWords(45)).toBe("about a minute");
    expect(resetInWords(600)).toMatch(/10 minutes/);
    expect(resetInWords(7200)).toMatch(/hours/);
    expect(resetInWords(undefined)).toBe("a few minutes");
  });
});

describe("honeypot vs password manager", () => {
  // "website" was the field name, which managers autofill; the rule then failed
  // the whole registration and blamed the user's details.
  it("accepts our own hostnames, on any port or subdomain", () => {
    expect(isOwnSiteUrl("https://bidgari.com", "https://bidgari.com")).toBe(true);
    expect(isOwnSiteUrl("https://www.bidgari.com", "https://bidgari.com")).toBe(true);
    expect(isOwnSiteUrl("bidgari.com", "https://bidgari.com")).toBe(true);
    expect(isOwnSiteUrl("http://localhost:3056", "http://localhost:3000")).toBe(true);
  });

  it("still rejects a bot's link and anything that is not a URL", () => {
    expect(isOwnSiteUrl("http://cheap-cars.example.com", "https://bidgari.com")).toBe(false);
    expect(isOwnSiteUrl("javascript:alert(1)", "https://bidgari.com")).toBe(false);
    expect(isOwnSiteUrl("bidgari.com.evil.com", "https://bidgari.com")).toBe(false);
    expect(isOwnSiteUrl("", "https://bidgari.com")).toBe(false);
  });

  it("is not fooled by a suffix on a lookalike domain", () => {
    expect(isOwnSiteUrl("https://notbidgari.com", "https://bidgari.com")).toBe(false);
  });
});
