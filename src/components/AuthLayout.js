"use client";

import { useRouter } from "next/navigation";
import { X } from "lucide-react";

/**
 * The whole auth shell. Deliberately bare: no site header, no footer, no
 * cookie banner, no tab bar — those live outside this component and are
 * suppressed for auth routes by SiteChrome / MobileTabBar / CookieConsent.
 *
 * The only navigation offered is the Cancel button: it returns to wherever
 * the visitor came from when there is somewhere to return to, and to the
 * home page otherwise. Someone who does not want to be here should never be
 * one tap from leaving, and should never wonder how to leave.
 */
export default function AuthLayout({ children }) {
  const router = useRouter();

  const cancel = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] flex flex-col px-4">
      <div className="w-full max-w-sm mx-auto pt-4">
        <button
          type="button"
          onClick={cancel}
          aria-label="Cancel and go back"
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-overlay px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:text-text hover:border-[var(--accent)]"
        >
          <X size={13} aria-hidden />
          Cancel
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center py-8">
        <div className="w-full max-w-sm">
          <p className="text-text font-black tracking-tight text-base mb-5 text-center select-none">
            BIDGARI
          </p>
          {children}
        </div>
      </div>
    </div>
  );
}
