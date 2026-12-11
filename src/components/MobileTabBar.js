"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isAuthRoute } from "@/lib/auth-routes";
import { Home, Search, Calculator, Heart, Inbox } from "lucide-react";

// Mobile-only bottom tab bar. Every tab points at a route that exists and
// works unauthenticated (Saved bounces to login, which is expected UX).
// The old "Sell" tab went to a dead /newad route and advertised open
// self-onboarding; the concierge flow puts "Request" first — the buyer tells
// us what they want and BIDGARI sources it.
const TABS = [
  {
    href: "/",
    label: "Home",
    icon: Home,
    active: (p) => p === "/",
  },
  {
    href: "/cars",
    label: "Cars",
    icon: Search,
    active: (p) => p.startsWith("/cars") || p.startsWith("/search"),
  },
  {
    href: "/duty",
    label: "Duty",
    icon: Calculator,
    active: (p) => p.startsWith("/duty"),
  },
  {
    href: "/account?tab=saved",
    label: "Saved",
    icon: Heart,
    active: (p) => p.startsWith("/account"),
  },
  {
    href: "/request-car",
    label: "Request",
    icon: Inbox,
    active: (p) => p.startsWith("/request-car") || p.startsWith("/requests"),
  },
];

export default function MobileTabBar() {
  const pathname = usePathname();
  const navRef = useRef(null);

  // Publish our own height (safe-area inset included, since it is our padding)
  // so page-level fixed action bars can sit above us rather than collide: this
  // nav renders after {children} in the root layout, so at an equal z-index it
  // paints over theirs and silently swallows their taps. See .duty-action-bar.
  useEffect(() => {
    const el = navRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const write = () =>
      document.documentElement.style.setProperty(
        "--mobile-tabbar-block",
        `${Math.round(el.getBoundingClientRect().height)}px`,
      );
    write();
    const ro = new ResizeObserver(write);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auth pages are deliberately bare: a bottom bar with Home/Cars/Duty tabs is
  // exactly the header/footer noise the sign-in flow asks to remove.
  if (isAuthRoute(pathname)) return null;

  return (
    <nav
      ref={navRef}
      aria-label="Primary mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-glass/95 backdrop-blur md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map((tab) => {
          const isActive = tab.active(pathname);
          const Icon = tab.icon;
          return (
            <li key={tab.label}>
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-bold tracking-wide transition-colors ${
                  isActive ? "text-[var(--accent)]" : "text-muted hover:text-text"
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
