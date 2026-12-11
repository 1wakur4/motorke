"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import PushOptIn from "@/components/PushOptIn";
import BrandLogo from "@/components/BrandLogo";
import {
  HOMEPAGE_BUDGET_LINKS,
  HOMEPAGE_BODY_LINKS,
  HOMEPAGE_POPULAR_SUV_LINKS,
} from "@/lib/homepage-discovery-links";
import { PUBLIC_SUPPORT_EMAIL, PUBLIC_SUPPORT_PHONE, PUBLIC_BUSINESS_ADDRESS, getSupportWhatsAppHref } from "@/lib/site-contact";
import { telHrefFromMsisdn } from "@/lib/phone-hints";

const COLUMNS = [
  {
    title: "Browse",
    links: [
      { label: "All cars", href: "/cars" },
      { label: "Luxury", href: "/luxury" },
      { label: "Compare cars", href: "/compare" },
      { label: "Duty calculator", href: "/duty" },
      { label: "Cars in Nairobi", href: "/kenya" },
      { label: "Request a car", href: "/request-car" },
    ],
  },
  {
    title: "Selling",
    links: [
      { label: "Sell with BIDGARI", href: "/sell" },
      { label: "Dealers", href: "/dealers" },
      { label: "Showrooms", href: "/showrooms" },
      { label: "How it works", href: "/how-to-buy" },
      { label: "Testimonials", href: "/testimonials" },
    ],
  },
  {
    title: "Trust",
    links: [
      { label: "Safety guide", href: "/safety" },
      { label: "Report a scam", href: "/report" },
      { label: "Trust & verification", href: "/trust" },
      { label: "Help center", href: "/faq" },
      { label: "Contact us", href: "/contact" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Our mission", href: "/mission" },
      { label: "Guides", href: "/guides" },
      { label: "Blog", href: "/blog" },
      { label: "Privacy policy", href: "/privacy" },
      { label: "Terms of service", href: "/terms" },
    ],
  },
];

export default function GlobalFooter() {
  const pathname = usePathname() || "";
  const currentYear = new Date().getFullYear();

  if (pathname.startsWith("/admin") || pathname.startsWith("/account")) {
    return null;
  }

  const whatsappHref = getSupportWhatsAppHref();

  return (
    <footer className="relative mt-auto border-t border-border bg-surface">
      <div className="container mx-auto max-w-7xl px-6">
        <div className="grid gap-x-8 gap-y-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
          {/* Brand block */}
          <div className="min-w-0">
            <Link href="/" className="inline-flex h-8 items-center transition-opacity hover:opacity-80">
              <BrandLogo />
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
              Verified cars in Kenya. Every listing inspected, every payment made
              at handover — BIDGARI handles the buying process from first message
              to final paperwork.
            </p>
            <div className="mt-5 space-y-2.5 text-[13px] font-medium text-muted">
              <a
                href={`mailto:${PUBLIC_SUPPORT_EMAIL}`}
                className="flex items-center gap-2.5 transition-colors hover:text-[var(--accent)]"
              >
                <Mail size={14} className="shrink-0 text-dim" /> {PUBLIC_SUPPORT_EMAIL}
              </a>
              {PUBLIC_SUPPORT_PHONE && telHrefFromMsisdn(PUBLIC_SUPPORT_PHONE) ? (
                <a
                  href={telHrefFromMsisdn(PUBLIC_SUPPORT_PHONE)}
                  className="flex items-center gap-2.5 transition-colors hover:text-[var(--accent)]"
                >
                  <Phone size={14} className="shrink-0 text-dim" /> {PUBLIC_SUPPORT_PHONE}
                </a>
              ) : null}
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 transition-colors hover:text-[var(--accent)]"
                >
                  <MessageCircle size={14} className="shrink-0 text-dim" /> WhatsApp the BIDGARI desk
                </a>
              )}
              <p className="flex items-center gap-2.5">
                <MapPin size={14} className="shrink-0 text-dim" /> {PUBLIC_BUSINESS_ADDRESS}
              </p>
            </div>
            <div className="mt-5">
              <PushOptIn variant="compact" />
            </div>
          </div>

          {/* Link columns */}
          <nav
            aria-label="Footer"
            className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4"
          >
            {COLUMNS.map((col) => (
              <div key={col.title} className="min-w-0">
                <h4 className="mb-3.5 text-[10px] font-black uppercase tracking-[0.22em] text-dim">
                  {col.title}
                </h4>
                <ul className="space-y-2.5">
                  {col.links.map((link) => (
                    <li key={link.href + link.label}>
                      <Link
                        href={link.href}
                        className="text-[13px] font-medium leading-snug text-muted transition-colors hover:text-[var(--accent)]"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        {/* Facet hubs. These links used to live in the homepage's budget-pill
            and quick-chip blocks; the footer is on every page, so they are
            crawled from more places than before, not fewer. */}
        <div className="grid gap-x-8 gap-y-6 border-t border-border py-8 sm:grid-cols-3">
          {[
            { title: "Browse by budget", links: HOMEPAGE_BUDGET_LINKS },
            { title: "Browse by body type", links: HOMEPAGE_BODY_LINKS },
            { title: "Popular SUV searches", links: HOMEPAGE_POPULAR_SUV_LINKS },
          ].map((group) => (
            <div key={group.title} className="min-w-0">
              <h4 className="mb-3 text-[10px] font-black uppercase tracking-[0.22em] text-dim">
                {group.title}
              </h4>
              <ul className="flex flex-wrap gap-x-4 gap-y-2">
                {group.links.map((link) => (
                  <li key={link.href} className="min-w-0">
                    <Link
                      href={link.href}
                      className="text-[12px] font-medium leading-snug text-muted transition-colors hover:text-[var(--accent)]"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Safety — the homepage used to carry this as its own section. It is
            one promise and two links, so it lives where the trust links
            already are. */}
        <div className="border-t border-border py-8 sm:py-10">
          <h3 className="text-[10px] font-black uppercase tracking-[0.22em] text-dim">
            Don&rsquo;t get scammed
          </h3>
          <p className="mt-2.5 max-w-3xl text-[13px] leading-relaxed text-muted">
            Car fraud in Kenya runs on deposits and ghost brokers. BIDGARI is built so
            neither can touch you: every listing is physically inspected before it goes
            live, money only moves at handover, and the same BIDGARI desk carries your
            enquiry from first message to final paperwork.
          </p>
          <div className="mt-3.5 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link
              href="/safety"
              className="text-[12px] font-black uppercase tracking-[0.14em] text-[var(--accent)] underline-offset-4 hover:underline"
            >
              Read the safety guide
            </Link>
            <Link
              href="/report"
              className="text-[12px] font-black uppercase tracking-[0.14em] text-muted transition-colors hover:text-[var(--accent-red)]"
            >
              Report a scam
            </Link>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="flex flex-col items-start justify-between gap-3 border-t border-border py-6 sm:flex-row sm:items-center">
          <p className="text-xs font-medium text-dim">
            © {currentYear} BIDGARI Ltd. All rights reserved.
          </p>
          <p className="text-xs font-semibold tracking-wide text-dim">
            Built in Nairobi 🇰🇪 — for the way Kenya buys cars
          </p>
        </div>
      </div>
    </footer>
  );
}
