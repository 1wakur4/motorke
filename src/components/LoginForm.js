"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import HumanCheck from "./HumanCheck";
import GoogleAuthButton, { GoogleAuthDivider } from "./GoogleAuthButton";
import AuthLayout from "./AuthLayout";

export default function LoginForm({ error }) {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [usingSecurityFallback, setUsingSecurityFallback] = useState(false);
  const [website, setWebsite] = useState("");

  const searchParams = useSearchParams();
  const next = searchParams?.get("from") || searchParams?.get("next") || "/";

  const requiresHumanCheck =
    process.env.NEXT_PUBLIC_CAPTCHA_ENABLED === "true" &&
    Boolean(process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  const hasUsableToken =
    captchaToken.length >= 20 &&
    captchaToken !== "dev-no-captcha";
  const canSubmit =
    email.trim().length > 0 &&
    password.length > 0 &&
    (!requiresHumanCheck || hasUsableToken || (!requiresHumanCheck && usingSecurityFallback));

  return (
    <AuthLayout>
      <div className="w-full">
        <h2 className="text-xl font-black text-text tracking-tight">
          Welcome back
        </h2>
        <p className="mt-1 mb-5 text-xs text-muted leading-relaxed">
          Fastest: press <span className="font-semibold text-text">Continue with Google</span> —
          one tap, no password to remember. Or sign in with the email and
          password you registered with.
        </p>

        {error && (
          <div className="mb-4 p-3 bg-rose-950/20 border-l-2 border-rose-500/60 rounded">
            <p className="text-xs font-semibold text-rose-200">
              {error === "invalid" && "The email or password entered is incorrect."}
              {error === "inactive" && "This account is currently inactive. Please contact support."}
              {error === "captcha" && "The security check did not complete. Try once more."}
              {error === "captcha_config" && "Our security check is misconfigured, so we cannot let anyone in. This is a fault on our side — please try again later."}
              {error === "captcha_network" && "We could not reach the security-check service. Please try again in a moment."}
              {error === "captcha_stale" && "The security check expired before we received it. Press it again and sign in straight away."}
              {error === "captcha_blocked" && "Your browser is blocking the security check. Turn off strict tracking protection or your ad blocker for this site and try again."}
              {error === "captcha_missing" && "Please wait for the security check to finish before pressing Sign In."}
              {error === "captcha_failed" && "The security check did not pass. Click it once more and try again."}
              {error === "too_many" && "Too many attempts. Please try again later."}
              {error === "unknown" && "A system error occurred. Please try again."}
              {error === "oauth_unavailable" && "Google sign-in is not configured. Please use email."}
              {error === "oauth_invalid" && "Google sign-in request was invalid. Please try again."}
              {error === "oauth_state" && "Your Google sign-in session expired. Please try again."}
              {error === "oauth_exchange" && "Google did not complete the sign-in. Start again from this page, or use your email and password."}
              {error === "oauth_used" && "That Google sign-in link had already been used — Google codes work once. Press “Continue with Google” again rather than refreshing or reopening the link."}
              {error === "oauth_no_idtoken" && "Google returned a token without your profile. This is our configuration — use email sign-in for now."}
              {error === "oauth_redirect_mismatch" && "Our Google app does not list this site as an allowed redirect. That is our side; use email sign-in for now."}
              {error === "oauth_client" && "Google does not recognise this site's credentials (stale client secret). That is our side; use email sign-in for now."}
              {error === "oauth_unauthorized_client" && "This Google app is not allowed to sign users in this way. Use email sign-in for now."}
              {error === "oauth_network" && "We could not reach Google to confirm your sign-in. Try once more, or use email."}
              {error === "oauth_request" && "That sign-in attempt was malformed. Press “Continue with Google” to start again."}
              {error === "oauth_nonce" && "That Google response did not match this sign-in attempt. Press “Continue with Google” to start again."}
              {error === "oauth_verify" && "Google did not return a valid profile. Please try again."}
              {error === "oauth_user" && "We could not set up your account. Please try email signup."}
              {error === "oauth_cancelled" && "Google sign-in was cancelled."}
            </p>
          </div>
        )}

        <GoogleAuthButton mode="signin" next={next} />
        <GoogleAuthDivider />

        <form action="/api/auth/login" method="POST" className="space-y-3">
          <input type="hidden" name="captchaToken" value={captchaToken} readOnly />
          {/* named "hp", not "website": password managers autofill a field named
              website, which used to fail the honeypot rule and reject a real
              sign-in as a bot submission */}
          <input type="text" name="hp" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />

          <div>
            <label htmlFor="emailAddress" className="block text-xs font-semibold text-muted mb-1">
              Email
            </label>
            <input
              id="emailAddress"
              name="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@email.com"
              className="w-full bg-surface-overlay border border-border rounded-lg px-3 py-2 text-sm text-text outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-accent-glow transition-all placeholder:text-zinc-600"
            />
          </div>

          <div className="relative">
            <label htmlFor="securePassword" className="block text-xs font-semibold text-muted mb-1">
              Password
            </label>
            <input
              id="securePassword"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-surface-overlay border border-border rounded-lg px-3 py-2 pr-9 text-sm text-text outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-accent-glow transition-all placeholder:text-zinc-600"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-2.5 bottom-2 text-muted hover:text-muted transition-colors"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <label className="flex items-center gap-2 cursor-pointer group">
              <input type="checkbox" name="remember" className="w-3 h-3 rounded border border-border bg-surface-overlay checked:bg-[var(--accent)] checked:border-[var(--accent)] accent-[var(--accent)]" />
              <span className="text-[10px] font-medium text-muted group-hover:text-muted transition-colors">Remember</span>
            </label>
            <Link href="/forgot-password" className="text-[10px] font-medium text-muted hover:text-[var(--accent)] transition-colors">
              Forgot password?
            </Link>
          </div>

          <HumanCheck value={captchaToken} onChange={setCaptchaToken} onFallbackChange={setUsingSecurityFallback} compactMobile />

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full btn btn-success btn-lg"
          >
            Sign In
            <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
          </button>
        </form>

        <p className="mt-4 text-center text-xs font-medium text-muted">
          New here?{" "}
          <Link href="/signup" className="text-[var(--accent)] hover:underline underline-offset-2 font-semibold">
            Create an account
          </Link>{" "}
          — takes under a minute.
        </p>
      </div>
    </AuthLayout>
  );
}
