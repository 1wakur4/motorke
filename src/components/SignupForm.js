"use client";
import { useState } from "react";
import { Loader2, ArrowRight, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import HumanCheck from "./HumanCheck";
import GoogleAuthButton, { GoogleAuthDivider } from "./GoogleAuthButton";
import AuthLayout from "./AuthLayout";
import { invalidateClientSession } from "@/hooks/use-client-session";

function PasswordMeter({ password }) {
  let score = 0;
  if (!password) score = 0;
  else {
    if (password.length > 7) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^a-zA-Z\d]/.test(password)) score += 1;
  }

  const segments = [
    score >= 1 ? (score < 3 ? "bg-rose-500" : (score === 3 ? "bg-amber-400" : "bg-[var(--accent)]")) : "bg-surface-overlay",
    score >= 2 ? (score < 3 ? "bg-rose-500" : (score === 3 ? "bg-amber-400" : "bg-[var(--accent)]")) : "bg-surface-overlay",
    score >= 3 ? (score === 3 ? "bg-amber-400" : "bg-[var(--accent)]") : "bg-surface-overlay",
    score >= 4 ? "bg-[var(--accent)]" : "bg-surface-overlay"
  ];

  let label = "";
  if (!password) label = "";
  else if (score === 0) label = "Very Weak";
  else if (score === 1) label = "Weak";
  else if (score === 2) label = "Fair";
  else if (score === 3) label = "Good";
  else if (score === 4) label = "Strong";

  return (
    <div className="mt-1.5 space-y-1">
      <div className="flex gap-1 h-0.5">
        {segments.map((bg, i) => (
          <div key={i} className={`flex-1 rounded-full ${bg} transition-all duration-500`} />
        ))}
      </div>
      {label && (
        <p className="text-[9px] font-medium text-muted text-right">{label}</p>
      )}
    </div>
  );
}

// Every way registration can be refused, and what to tell the person about it.
// Names the thing to change; where the fault is ours it says so, because being
// told to retry a robot check that never worked is how people give up.
const ERROR_COPY = {
  exists: "An account with that email already exists. Sign in, or use “Forgot password” if you need a new one.",
  mail: "We could not send your verification email. Try again in a few minutes, or contact hello@welshmotorhub.co.ke.",
  mail_provider:
    "We could not email you your code — our mail service, not your details. Your account exists: sign in and use Resend code, or contact hello@welshmotorhub.co.ke.",
  mail_bad_address:
    "That email address rejected our verification message. Check the spelling, or try a different provider.",
  mail_unknown: "We could not send your verification email. Please try again.",
  too_many: "Too many sign-up attempts from this connection. Wait a few minutes and try once more.",
  too_many_email: "Too many attempts for that email. Wait a few minutes, or sign in if you already registered.",
  captcha_config:
    "Our security check is misconfigured, so we cannot verify you. This is our side, not yours — please try again later or contact hello@welshmotorhub.co.ke.",
  captcha_network: "We could not reach the security-check service. Please try again in a moment.",
  captcha_stale: "The security check expired before we received it. Press it again and submit straight away.",
  captcha_blocked:
    "Your browser is blocking the security check. Turn off strict tracking protection or your ad blocker for this site and try again.",
  captcha_missing: "Please wait for the security check to finish before pressing Sign Up.",
  captcha_failed: "The security check did not pass. Click it once more and try again.",
  dealer_details: "A business name and business phone are needed to register a car business.",
  bot: "This submission was rejected as automated.",
  invalid: "Please check the highlighted fields and try again.",
  oauth_used:
    "That Google sign-in link had already been used — Google codes work once. Press Continue with Google again instead of refreshing.",
  oauth_client: "Google does not recognise this site's credentials. That is our side — sign up with email for now.",
  oauth_redirect_mismatch: "Our Google app does not list this site as an allowed redirect. That is our side — sign up with email for now.",
  oauth_unavailable: "Google sign-in is not configured here. Please sign up with email.",
  oauth_no_idtoken: "Google returned a token without your profile. Please sign up with email.",
  unknown: "Something broke on our side while creating the account. Please try once more.",
};

export default function SignupForm({ error: initialError, detail: initialDetail }) {
  // ?error= arrives from a no-JS form redirect; a raw code in the URL would
  // otherwise be shown to the visitor as the message itself.
  const initialErrorMessage =
    initialDetail ||
    (initialError && (ERROR_COPY[initialError] || ERROR_COPY.unknown));

  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState(initialErrorMessage);
  // Which input caused it, so the person sees the complaint next to the box
  // rather than decoding a banner at the top of a six-field form.
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [usingSecurityFallback, setUsingSecurityFallback] = useState(false);
  const [website, setWebsite] = useState("");
  // "BUYER" is a normal account: buys and sells its own cars. "DEALER" is a
  // car business, which gets a shop to fill in (logo, banner, place, hours).
  const [accountType, setAccountType] = useState("BUYER");
  const [businessName, setBusinessName] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");
  const [businessType, setBusinessType] = useState("DEALERSHIP");
  const [county, setCounty] = useState("");

  const requiresHumanCheck =
    process.env.NEXT_PUBLIC_CAPTCHA_ENABLED === "true" &&
    Boolean(process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  const hasUsableToken =
    captchaToken.length >= 20 &&
    captchaToken !== "dev-no-captcha";
  const needsBusiness = accountType === "DEALER";
  const canSubmit =
    email.trim().length > 0 &&
    password.length > 0 &&
    (!needsBusiness || (businessName.trim().length > 0 && businessPhone.trim().length > 0)) &&
    (!requiresHumanCheck || hasUsableToken || (!requiresHumanCheck && usingSecurityFallback));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setFieldErrors({});
    setLoading(true);

    const formData = new FormData(e.target);
    if (formData.get("password") !== formData.get("confirm")) {
      setErrorMsg("The two passwords are not the same.");
      setFieldErrors({ confirm: "The two passwords are not the same." });
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Accept": "application/json" },
        body: formData
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "We could not create the account. Please try again.");
        setFieldErrors(data.fields && typeof data.fields === "object" ? data.fields : {});
        // A stale captcha token never recovers on its own, so re-arm the widget
        // instead of leaving a box that looks completed but will fail again.
        if (String(data.code || "").startsWith("captcha")) setCaptchaToken("");
        setLoading(false);
      } else if (data.success && data.mailFailed) {
        // The account exists but our mail service refused to send the code.
        // Sending them to /verify keeps a valid OTP usable; "try again" would
        // have them register a second time and hit "email already exists".
        setErrorMsg(data.warning || "We could not email you the code. Your account is created — use Resend code on the next page.");
        setTimeout(() => { window.location.href = data.redirect; }, 4000);
        setLoading(false);
      } else if (data.success && data.redirect) {
        // The server minted a session on this response. Clear the client
        // session cache so whatever mounts next knows the user is signed in.
        invalidateClientSession();
        window.location.href = data.redirect;
      }
    } catch (err) {
      setErrorMsg("Network connection failed. Please try again.");
      setLoading(false);
    }
  };

  const fieldError = (name) =>
    fieldErrors[name] ? (
      <span className="mt-1 block text-[11px] font-semibold text-rose-300">{fieldErrors[name]}</span>
    ) : null;
  const inputCls = (name) =>
    `w-full bg-surface-overlay border rounded-lg px-3 py-2 text-sm text-text outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-accent-glow transition-all placeholder:text-zinc-600 ${
      fieldErrors[name] ? "border-rose-500/70" : "border-border"
    }`;

  return (
    <AuthLayout>
      <div className="w-full">
        <h2 className="text-xl font-black text-text tracking-tight">
          Create your account
        </h2>
        <p className="mt-1 mb-4 text-xs text-muted leading-relaxed">
          Fastest: press <span className="font-semibold text-text">Sign up with Google</span> —
          one tap, no password to remember. Email works too; you will just get
          a code to confirm your inbox.
        </p>

        <div className="mb-3">
          <GoogleAuthButton mode="signup" next="/" />
        </div>
        <GoogleAuthDivider />

        {errorMsg && (
          <div className="mb-4 p-3 bg-rose-950/20 border-l-2 border-rose-500/60 rounded">
            <p className="text-xs font-semibold text-rose-200">{errorMsg}</p>
            {/* An account that exists must not be re-created: that path ends at
                "an account with that email already exists" and the person
                concludes the site is broken. */}
            {(initialError === "mail_provider" || initialError === "exists") && (
              <span className="mt-2 flex flex-wrap gap-3 text-[11px] font-bold">
                <Link href={`/verify?email=${encodeURIComponent(email)}`} className="text-[var(--accent)] hover:underline">
                  Enter your code
                </Link>
                <Link href="/login" className="text-[var(--accent)] hover:underline">
                  Sign in
                </Link>
              </span>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3">
          <input type="hidden" name="captchaToken" value={captchaToken} readOnly />
          {/* "hp", not "website": a field named website is an autofill target,
              and a password manager filling it used to fail the honeypot rule,
              which rejected the registration as "fill all fields correctly" */}
          <input type="text" name="hp" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
          <input type="hidden" name="role" value={accountType} />

          <div className="md:col-span-2">
            <span className="block text-xs font-semibold text-muted mb-1">Account type</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                { id: "BUYER", title: "Just me", copy: "Buy cars, and sell my own car" },
                { id: "DEALER", title: "Car business", copy: "I run a yard and sell stock" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccountType(opt.id)}
                  aria-pressed={accountType === opt.id}
                  className={`text-left rounded-lg border px-3 py-2.5 transition-all ${
                    accountType === opt.id
                      ? "border-[var(--accent)] bg-[var(--accent-soft,rgba(0,0,0,0.04))]"
                      : "border-border bg-surface-overlay hover:border-[var(--accent)]"
                  }`}
                >
                  <span className="block text-sm font-bold text-text">{opt.title}</span>
                  <span className="block text-[11px] text-muted mt-0.5">{opt.copy}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="signup-email" className="block text-xs font-semibold text-muted mb-1">Email</label>
            <input
              id="signup-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@email.com"
              autoComplete="email"
              className={inputCls("email")}
            />
            {fieldError("email")}
          </div>

          <div className="md:col-span-2">
            <label htmlFor="name" className="block text-xs font-semibold text-muted mb-1">Full Name</label>
            <input
              id="name"
              name="name"
              type="text"
              required
              placeholder="John Doe"
              autoComplete="name"
              className={inputCls("name")}
            />
            {fieldError("name")}
          </div>

          <div className="md:col-span-1">
            <label htmlFor="signup-password" className="block text-xs font-semibold text-muted mb-1">Password</label>
            <div className="relative">
              <input
                id="signup-password"
                name="password"
                autoComplete="new-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                className={`w-full bg-surface-overlay border rounded-lg px-3 py-2 pr-9 text-sm text-text outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-accent-glow transition-all placeholder:text-zinc-600 ${fieldErrors.password ? "border-rose-500/70" : "border-border"}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 bottom-2 text-muted hover:text-muted transition-colors"
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {fieldError("password")}
            {password && <PasswordMeter password={password} />}
          </div>

          <div className="md:col-span-1">
            <label htmlFor="confirm" className="block text-xs font-semibold text-muted mb-1">Confirm Password</label>
            <input
              id="confirm"
              name="confirm"
              type={showPassword ? "text" : "password"}
              required
              placeholder="••••••••"
              autoComplete="new-password"
              className={inputCls("confirm")}
            />
            {fieldError("confirm")}
          </div>

          {needsBusiness && (
            <>
              <div className="md:col-span-2">
                <label htmlFor="dealerName" className="block text-xs font-semibold text-muted mb-1">Business name</label>
                <input
                  id="dealerName"
                  name="dealerName"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  required
                  placeholder="e.g. Kariobangi Motors"
                  autoComplete="organization"
                  className={inputCls("dealerName")}
                />
            {fieldError("dealerName")}
              </div>

              <div className="md:col-span-1">
                <label htmlFor="businessPhone" className="block text-xs font-semibold text-muted mb-1">Business phone</label>
                <input
                  id="businessPhone"
                  name="phone"
                  type="tel"
                  value={businessPhone}
                  onChange={(e) => setBusinessPhone(e.target.value)}
                  required
                  placeholder="07xx xxx xxx"
                  autoComplete="tel"
                  className={inputCls("phone")}
                />
            {fieldError("phone")}
              </div>

              <div className="md:col-span-1">
                <label htmlFor="county" className="block text-xs font-semibold text-muted mb-1">County / town</label>
                <input
                  id="county"
                  name="county"
                  type="text"
                  value={county}
                  onChange={(e) => setCounty(e.target.value)}
                  placeholder="Nairobi"
                  className={inputCls("county")}
                />
            {fieldError("county")}
              </div>

              <div className="md:col-span-2">
                <label htmlFor="dealerType" className="block text-xs font-semibold text-muted mb-1">What are you selling as?</label>
                <select
                  id="dealerType"
                  name="dealerType"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="w-full bg-surface-overlay border border-border rounded-lg px-3 py-2 text-sm text-text outline-none focus:border-[var(--accent)] transition-all"
                >
                  <option value="DEALERSHIP">Dealership — I hold stock in my own yard</option>
                  <option value="BROKER">Broker — I sell cars held by others</option>
                </select>
              </div>
            </>
          )}

          <div className="md:col-span-2 pt-1">
            <div className="mb-3">
              <HumanCheck value={captchaToken} onChange={setCaptchaToken} onFallbackChange={setUsingSecurityFallback} compactMobile />
            </div>
            <button
              type="submit"
              disabled={loading || !canSubmit}
              className="w-full btn btn-success btn-lg"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : "Sign Up"}
              {!loading && <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />}
            </button>
          </div>
        </form>

        <p className="mt-4 text-center text-xs font-medium text-muted">
          Already have an account?{" "}
          <Link href="/login" className="text-[var(--accent)] hover:underline underline-offset-2 font-semibold">
            Sign In
          </Link>
        </p>
        <p className="text-[10px] text-dim mt-2 text-center">
          By joining, you agree to our{" "}
          <Link href="/terms" className="underline underline-offset-2 hover:text-muted">Terms</Link>
          {" "}and{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-muted">Privacy Policy</Link>.
        </p>
      </div>
    </AuthLayout>
  );
}
