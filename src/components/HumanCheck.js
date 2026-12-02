"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

export default function HumanCheck({ value, onChange, onFallbackChange, compactMobile = false }) {
  // Off unless explicitly re-enabled (see captchaEnabled() in lib/captcha.js).
  // When disabled the forms do not require a token at all, so this renders
  // nothing rather than a box that blocks the submit button.
  const captchaOn = process.env.NEXT_PUBLIC_CAPTCHA_ENABLED === "true";
  const recaptchaSiteKey = captchaOn ? process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY : null;
  const turnstileSiteKey = captchaOn ? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY : null;
  const widgetRef = useRef(null);
  const widgetIdRef = useRef(null);
  const [scriptReady, setScriptReady] = useState(() => {
    if (typeof window === "undefined") return false;
    return Boolean(window.turnstile || window.grecaptcha);
  });
  const [scriptTimeout, setScriptTimeout] = useState(false);
  const [scriptError, setScriptError] = useState(false);
  // The widget script loaded but the challenge itself failed (Cloudflare
  // error-callback, or a render exception). Without this the submit button
  // stays disabled forever with no explanation — 110200 "domain not
  // authorized" used to leave visitors staring at a dead button.
  const [widgetFailed, setWidgetFailed] = useState(false);
  const [provider, setProvider] = useState(null);

  useEffect(() => {
    const isMobile = window.innerWidth < 640;
    const selectedProvider = isMobile
      ? (turnstileSiteKey ? "turnstile" : recaptchaSiteKey ? "recaptcha" : null)
      : (recaptchaSiteKey ? "recaptcha" : turnstileSiteKey ? "turnstile" : null);
    setProvider(selectedProvider);
  }, [recaptchaSiteKey, turnstileSiteKey]);

  const isMobileRef = useRef(false);
  useEffect(() => {
    if (typeof window !== "undefined") {
      isMobileRef.current = window.innerWidth < 640;
    }
  }, []);

  useEffect(() => {
    if (!provider) {
      onChange("dev-no-captcha");
      onFallbackChange?.(true);
    }
  }, [onChange, onFallbackChange, provider]);

  useEffect(() => {
    if (!provider || scriptReady) return undefined;
    const timeout = setTimeout(() => {
      if (!scriptReady) {
        setScriptTimeout(true);
      }
    }, 12000);
    return () => clearTimeout(timeout);
  }, [provider, scriptReady]);

  useEffect(() => {
    if (!provider || scriptReady) return;
    if (typeof window === "undefined") return;
    if (provider === "turnstile" && window.turnstile) {
      setScriptReady(true);
    } else if (provider === "recaptcha" && window.grecaptcha) {
      setScriptReady(true);
    }
  }, [provider, scriptReady]);

  useEffect(() => {
    if (scriptReady) {
      setScriptTimeout(false);
      onFallbackChange?.(false);
    }
  }, [onFallbackChange, scriptReady]);

  useEffect(() => {
    if (!provider || !scriptReady || !widgetRef.current || widgetIdRef.current !== null) return;

    try {
      if (provider === "recaptcha") {
        if (!window.grecaptcha || !recaptchaSiteKey) return;

        window.grecaptcha.ready(() => {
          try {
            widgetIdRef.current = window.grecaptcha.render(widgetRef.current, {
              sitekey: recaptchaSiteKey,
              theme: "dark",
              callback: (token) => onChange(token),
              "expired-callback": () => onChange(""),
              "error-callback": () => { onChange(""); setWidgetFailed(true); },
            });
          } catch (e) {
            console.error("reCAPTCHA render error:", e);
            setScriptError(true);
          }
        });
        return;
      }

      if (provider === "turnstile") {
        if (!window.turnstile || !turnstileSiteKey) return;
        try {
          widgetIdRef.current = window.turnstile.render(widgetRef.current, {
            sitekey: turnstileSiteKey,
            callback: (token) => onChange(token),
            "expired-callback": () => onChange(""),
            "error-callback": () => { onChange(""); setWidgetFailed(true); },
            "timeout-error-callback": () => { onChange(""); setWidgetFailed(true); },
            theme: "dark",
            size: isMobileRef.current ? "compact" : "normal",
          });
        } catch (e) {
          console.error("Turnstile render error:", e);
          setScriptError(true);
        }
      }
    } catch (e) {
      console.error("Widget setup error:", e);
      setScriptError(true);
    }

    // Watchdog: on some hosts (unauthorized hostname, blocked third-party
    // frames) the widget neither issues a token nor fires an error callback —
    // it simply never appears. If the container is still empty after 9s, say
    // so instead of leaving a silently disabled button.
    const watchdog = setTimeout(() => {
      if (!widgetRef.current?.querySelector("iframe")) {
        setWidgetFailed(true);
      }
    }, 9000);

    return () => {
      clearTimeout(watchdog);
      if (widgetIdRef.current === null) return;
      try {
        if (provider === "turnstile" && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current);
        }
        if (provider === "recaptcha" && window.grecaptcha) {
          window.grecaptcha.reset(widgetIdRef.current);
        }
      } catch (e) {
        console.error("Widget cleanup error:", e);
      }
      widgetIdRef.current = null;
    };
  }, [onChange, provider, recaptchaSiteKey, scriptReady, turnstileSiteKey]);

  if (!provider) {
    // Captcha disabled (or no site key configured): render nothing. A box
    // here used to be the very widget that blocked the submit button.
    return null;
  }

  function reloadPage() {
    if (typeof window !== "undefined") window.location.reload();
  }

  const shellClass = "rounded-lg border border-border bg-surface p-2 flex justify-center overflow-hidden";

  return (
    <div className="space-y-2">
      <Script
        id={provider === "recaptcha" ? "wmh-recaptcha" : "wmh-turnstile"}
        src={provider === "recaptcha" ? "https://www.google.com/recaptcha/api.js?render=explicit" : "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"}
        strategy="afterInteractive"
        onReady={() => setScriptReady(true)}
        onLoad={() => setScriptReady(true)}
        onError={() => {
          console.error("Failed to load security script");
          setScriptError(true);
          setScriptTimeout(true);
        }}
      />

      {!scriptReady && !scriptTimeout && !scriptError && (
        <div className="rounded-lg border border-border bg-surface px-3 py-3 flex items-center justify-center gap-2">
          <Loader2 size={14} className="animate-spin text-muted" />
          <p className="text-xs font-medium text-muted">Loading security check...</p>
        </div>
      )}

      {(scriptTimeout || scriptError) && !scriptReady && (
        <div className="space-y-2 rounded-lg border border-border bg-surface px-3 py-2.5">
          <p className="text-xs font-medium text-muted">
            We couldn&rsquo;t load the security check. Check your connection and reload the page to try again.
          </p>
          <button
            type="button"
            onClick={reloadPage}
            className="text-xs font-semibold text-[var(--accent)] hover:underline underline-offset-2 transition-colors"
          >
            Reload page
          </button>
        </div>
      )}

      {scriptReady && !scriptError && (
        <div className={shellClass}>
          <div ref={widgetRef} />
        </div>
      )}

      {widgetFailed && (
        <div className="space-y-1.5 rounded-lg border border-amber-500/40 bg-amber-950/20 px-3 py-2.5">
          <p className="text-xs font-semibold text-amber-200">
            The security check could not finish in your browser. Reload and try
            once more — or use <span className="font-bold">Google</span> above,
            which needs no check at all.
          </p>
          <button
            type="button"
            onClick={reloadPage}
            className="text-xs font-semibold text-[var(--accent)] hover:underline underline-offset-2 transition-colors"
          >
            Reload the security check
          </button>
        </div>
      )}

      <p className="text-[10px] font-medium text-dim">
        {provider === "recaptcha" ? "Protected by Google reCAPTCHA" : "Powered by Cloudflare Turnstile"}
      </p>
    </div>
  );
}

/* global grecaptcha */
/* global turnstile */
