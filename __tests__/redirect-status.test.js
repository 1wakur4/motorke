// __tests__/redirect-status.test.js
// NextResponse.redirect() defaults to 307, and 307 means "repeat this exact
// request, same method, at the new URL". Every sign-in and sign-out here is a
// native <form method="POST">, so a 307 to "/" made the browser POST the
// credentials at the homepage, Next answered 409, and the user saw an error
// page while already holding a valid session cookie — the reason people had to
// refresh after logging in. 303 says the same thing but switches to GET.

import fs from "fs";
import path from "path";

const API_DIR = path.join(process.cwd(), "src/app/api");

function jsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) jsFiles(full, out);
    else if (entry.name.endsWith(".js")) out.push(full);
  }
  return out;
}

/** Every `NextResponse.redirect(` call, with its argument text. */
function redirectCalls(rawSrc) {
  // Drop line comments: the explanatory note in the callback file quotes
  // `NextResponse.redirect()` and would otherwise read as an unguarded call.
  const src = rawSrc.replace(/^\s*\/\/.*$/gm, "");
  const needle = "NextResponse.redirect(";
  const found = [];
  let at = 0;
  while (true) {
    const idx = src.indexOf(needle, at);
    if (idx === -1) break;
    const open = idx + needle.length - 1;
    let depth = 0;
    let i = open;
    let quote = null;
    for (; i < src.length; i++) {
      const c = src[i];
      if (quote) {
        if (c === "\\") i++;
        else if (c === quote) quote = null;
        continue;
      }
      if (c === '"' || c === "'" || c === "`") quote = c;
      else if (c === "(") depth++;
      else if (c === ")") {
        depth--;
        if (depth === 0) break;
      }
    }
    found.push({ args: src.slice(open + 1, i), line: src.slice(0, idx).split("\n").length });
    at = i + 1;
  }
  return found;
}

describe("API redirects state their status", () => {
  const files = jsFiles(API_DIR);

  it("finds the redirect-heavy routes it is meant to police", () => {
    const withRedirects = files.filter((f) => redirectCalls(fs.readFileSync(f, "utf8")).length);
    expect(withRedirects.length).toBeGreaterThan(20);
  });

  it("never leaves a redirect on Next's implicit 307 default", () => {
    const offenders = [];
    for (const file of files) {
      for (const call of redirectCalls(fs.readFileSync(file, "utf8"))) {
        const trimmed = call.args.trim();
        const declares = /,\s*30[2378]$/.test(trimmed) || /status:/.test(trimmed);
        if (!declares) {
          offenders.push(`${path.relative(process.cwd(), file)}:${call.line}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("uses 303 for the auth round trip specifically", () => {
    for (const route of [
      "src/app/api/auth/login/route.js",
      "src/app/api/auth/signup/route.js",
      "src/app/api/auth/logout/route.js",
    ]) {
      const src = fs.readFileSync(path.join(process.cwd(), route), "utf8");
      const calls = redirectCalls(src);
      expect(calls.length).toBeGreaterThan(0);
      expect(calls.every((c) => /,\s*303\s*$/.test(c.args.trim()))).toBe(true);
    }
  });
});

describe("session cookie scope", () => {
  it("createSession and destroySession both receive the request", () => {
    const auth = fs.readFileSync(path.join(process.cwd(), "src/lib/auth.js"), "utf8");
    expect(auth).toMatch(/export async function createSession\(userId, request\)/);
    expect(auth).toMatch(/export async function destroySession\(request\)/);
    // and every caller passes it, or the delete targets the wrong cookie
    const callers = jsFiles(API_DIR)
      .map((f) => [f, fs.readFileSync(f, "utf8")])
      .filter(([, src]) => /(await\s+)?(createSession|destroySession)\(/.test(src));
    expect(callers.length).toBeGreaterThan(3);
    const offenders = [];
    for (const [file, src] of callers) {
      for (const m of src.matchAll(/(?:await\s+)?(createSession|destroySession)\(([^)]*)\)/g)) {
        const args = m[2].trim();
        // createSession takes (userId, request); destroySession takes (request).
        const ok = m[1] === "createSession" ? /,\s*request$/.test(args) : args === "request";
        if (!ok) offenders.push(`${path.relative(process.cwd(), file)}: ${m[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
