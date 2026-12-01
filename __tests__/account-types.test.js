// __tests__/account-types.test.js
// Three account types: admin (created by a super admin), dealer (a business
// with a shop), and a normal account that both buys and sells its own cars.
// These guard the invariants the UI depends on, since none of them are visible
// from a single page.

import fs from "fs";
import path from "path";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

describe("account types", () => {
  it("signup offers exactly the two self-serve types", () => {
    const api = read("src/app/api/auth/signup/route.js");
    expect(api).toMatch(/role: z\.enum\(\["BUYER", "DEALER"\]\)/);
    // ADMIN is never a self-serve choice.
    expect(api).not.toMatch(/role: z\.enum\(\[[^\]]*"ADMIN"/);
  });

  it("the signup form sends the chosen role instead of a hardcoded BUYER", () => {
    const form = read("src/components/SignupForm.js");
    expect(form).toMatch(/name="role" value=\{accountType\}/);
    expect(form).not.toMatch(/name="role" value="BUYER"/);
    expect(form).toContain("DEALERSHIP");
    expect(form).toContain("BROKER");
  });

  it("a dealer signup creates the business with an explicit type", () => {
    const api = read("src/app/api/auth/signup/route.js");
    expect(api).toMatch(/type: dealerType/);
    // DealerType @default(BROKER) meant every dealership was stored as a broker.
    expect(read("src/app/api/admin/users/route.js")).toMatch(/type: dealerType/);
    expect(read("src/lib/private-seller.js")).toMatch(/type: "DEALERSHIP"/);
  });

  it("routes a new dealer to the shop profile after verifying email", () => {
    const api = read("src/app/api/auth/signup/route.js");
    expect(api).toContain("next=%2Fbusiness");
    const verify = read("src/app/api/auth/verify/route.js");
    expect(verify).toMatch(/"\/business"/);
    // and refuses anything that is not a known path, so `next` cannot open-redirect
    expect(verify).toMatch(/allowed\.includes\(requested\)/);
  });
});

describe("normal accounts sell without a limit", () => {
  it("no listing cap is enforced anywhere in the posting path", () => {
    const route = read("src/app/api/my-cars/route.js");
    expect(route).not.toMatch(/>= *cap/);
    expect(route).not.toMatch(/privateListingCapFor/);
    const lib = read("src/lib/private-seller.js");
    // The tiered constants are gone; what remains is a deprecated shim that
    // returns Infinity so any stale `count >= cap` comparison can never be true.
    expect(lib).not.toMatch(/PRIVATE_LISTING_LIMIT_NEW = 1/);
    expect(lib).toMatch(/return Infinity/);
  });

  it("both account types list through the same route", () => {
    const lib = read("src/lib/private-seller.js");
    expect(lib).toMatch(/if \(user\.role === "DEALER"\) return ensureDealerShopFor\(user\)/);
    const page = read("src/app/sell/new/page.js");
    expect(page).toMatch(/isDealer \|\| user\.role === "BUYER"/);
  });

  it("keeps a dealer on their own business row, not a PRIVATE mirror", () => {
    const lib = read("src/lib/private-seller.js");
    // ensureDealerShopFor must not mint a u-<handle> slug: that is the private
    // seller's profile address and would collide with the shop slug.
    const fn = lib.slice(lib.indexOf("export async function ensureDealerShopFor"));
    expect(fn).toMatch(/type: "DEALERSHIP"/);
    expect(fn).not.toMatch(/`u-\$\{user\.handle\}`/);
  });
});

describe("dealer profile", () => {
  it("saves identity separately from the verifiable place + hours", () => {
    const api = read("src/app/api/dealer/business/route.js");
    expect(api).toMatch(/body\.section === "identity"/);
    expect(api).toMatch(/async function saveIdentity/);
    // A dealership's phone is what buyers call, so a junk value must not stick.
    expect(api).toMatch(/does not look like a phone number/);
    // Links get a scheme, and a non-http(s) URL is rejected rather than stored.
    expect(api).toMatch(/INVALID/);
  });

  it("uploads shop images without the listing watermark", () => {
    // comments stripped: this file explains what it deliberately avoids, and
    // the explanation would otherwise match the pattern it is warning about
    const route = read("src/app/api/dealer/branding/route.js").replace(/^\s*\/\/.*$/gm, "");
    expect(route).not.toMatch(/applyListingWatermark/);
    expect(route).toContain("branding/");
    // must not write under cars/, the prefix whose ownership the listing commit
    // step checks — shop images must not be claimable as someone's car photos
    expect(route).not.toMatch(/`cars\//);
  });

  it("the public profile prefers shop branding over the personal photo", () => {
    const page = read("src/app/u/[handle]/page.js");
    expect(page).toMatch(/business\?\.bannerUrl \|\| user\.bannerUrl/);
    expect(page).toMatch(/business\?\.logoUrl \|\| user\.avatarUrl/);
    expect(page).toMatch(/business\?\.name \|\| user\.name/);
    // and calls the business line first
    expect(page).toMatch(/business\?\.whatsapp \|\| business\?\.phone/);
  });
});
