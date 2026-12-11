"use client";
// src/components/CarDetailMobileBar.js
// The sticky conversion bar. On a phone the summary strip scrolls away, so the
// bar repeats what a buyer needs — the price and the ways to get the car.
// Concierge model: all three actions reach the BIDGARI desk (WhatsApp, call,
// book viewing); BIDGARI qualifies the buyer and hands off to the dealer.
import { recordLeadIntent } from "@/lib/record-lead";
import { trackUiEvent } from "@/lib/analytics";
import MobileBottomBarSignal from "@/components/MobileBottomBarSignal";

const WHATSAPP_ICON_PATH =
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074 1.49 1.98 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z";

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}

export default function CarDetailMobileBar({
  whatsappHref,
  viewingHref,
  callHref,
  priceLabel,
  subLabel,
  carId,
  dealerId,
  carTitle,
}) {
  if (!whatsappHref) return null;

  // One tracker for every tap: lead record + UI event (with placement) +
  // per-car action counter, so the funnel reads WhatsApp vs call vs viewing.
  function trackTap(eventName, channel, message) {
    recordLeadIntent({ carId, dealerId, name: `${channel} tap`, message, channel });
    trackUiEvent(eventName, {
      car_id: carId,
      dealer_id: dealerId,
      channel,
      context: "mobile_sticky_bar",
    });
    fetch(`/api/cars/${carId}/track-action`, {
      method: "POST",
      body: JSON.stringify({ action: channel === "call" ? "call" : "whatsapp" }),
      headers: { "Content-Type": "application/json" },
      keepalive: true,
    }).catch(() => {});
  }

  const onWhatsApp = () =>
    trackTap("open_whatsapp", "whatsapp", `Buyer tapped mobile WhatsApp bar for: ${carTitle}`);
  const onCall = () =>
    trackTap("open_call", "call", `Buyer tapped mobile call button for: ${carTitle}`);
  const onViewing = () =>
    trackTap("book_viewing", "book_viewing", `Buyer tapped mobile Book viewing for: ${carTitle}`);

  return (
    <>
      <MobileBottomBarSignal />
      <div
        className="fixed inset-x-0 z-50 flex items-center gap-2 border-t border-border bg-surface px-3 pb-2.5 pt-2.5 sm:px-4 lg:hidden"
        style={{
          // Sit above the mobile tab bar (--mobile-tabbar-block is published by
          // MobileTabBar) so neither bar swallows the other's taps.
          bottom: "var(--mobile-tabbar-block, 0px)",
          paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))",
        }}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold tabular-nums text-text">{priceLabel}</p>
          {subLabel ? (
            <p className="truncate text-[11px] text-[var(--text-muted)]">{subLabel}</p>
          ) : null}
        </div>

        {callHref ? (
          <a
            href={callHref}
            onClick={onCall}
            aria-label={`Call BIDGARI about the ${carTitle}`}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-[12px] font-bold text-text transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] active:scale-95"
          >
            <PhoneIcon />
            Call
          </a>
        ) : null}

        {viewingHref && viewingHref !== whatsappHref ? (
          <a
            href={viewingHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onViewing}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-[12px] font-bold text-text transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] active:scale-95"
          >
            <CalendarIcon />
            Viewing
          </a>
        ) : null}

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onWhatsApp}
          className="btn btn-success h-10 shrink-0"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4">
            <path d={WHATSAPP_ICON_PATH} />
          </svg>
          WhatsApp
        </a>
      </div>
    </>
  );
}
