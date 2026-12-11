"use client";

// src/components/detail/SellerCard.js
// Who is selling, where they are, and the number to ring. Deliberately no
// buttons: WhatsApp lives in the summary strip and Watch lives in the header,
// so this block answers "who am I dealing with?" and nothing else. The phone is
// a text-styled link — tappable on a phone, readable on a desktop — and still
// records the call intent the lead pipeline counts.
import { BadgeCheck, Clock, MapPin, ShieldCheck } from "lucide-react";
import { openState } from "@/lib/business-hours";
import { recordLeadIntent } from "@/lib/record-lead";
import { trackUiEvent } from "@/lib/analytics";

export default function SellerCard({
  dealer,
  carId,
  carTitle,
  locationLabel,
  callHref,
  prettyPhone,
  count,
}) {
  function onCall() {
    recordLeadIntent({
      carId,
      dealerId: dealer?.id,
      name: "Call tap",
      message: `Buyer tapped call for: ${carTitle}`,
      channel: "call",
    });
    trackUiEvent("open_call", {
      car_id: carId,
      dealer_id: dealer?.id,
      channel: "call",
      context: "seller_card",
    });
    fetch(`/api/cars/${carId}/track-action`, {
      method: "POST",
      body: JSON.stringify({ action: "call" }),
      headers: { "Content-Type": "application/json" },
      keepalive: true,
    }).catch(() => {});
  }

  const sellerName = dealer?.name || "BIDGARI";
  const sellerVerified = dealer?.verified || dealer?.verificationStatus === "VERIFIED";

  return (
    <div className="min-w-0">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-overlay)] text-[17px] font-bold text-text">
          {sellerName[0]}
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[15px] font-semibold text-text">
            {sellerName}
            {sellerVerified ? (
              <BadgeCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-label="Verified seller" />
            ) : null}
          </p>
          <p className="mt-1 text-[13px] leading-snug text-[var(--text-muted)]">
            Listings are checked by BIDGARI, and the BIDGARI desk carries your enquiry to the dealer.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[var(--text-muted)]">
            {locationLabel ? (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {locationLabel}
              </span>
            ) : null}
            {(() => {
              const state = openState(dealer?.openHours);
              if (!state.known) return null;
              return (
                <span
                  className={`flex items-center gap-1.5 ${
                    state.open ? "text-[var(--accent)]" : ""
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {state.label}
                </span>
              );
            })()}
            {typeof count === "number" && count > 0 ? (
              <span>
                {count} vehicle{count !== 1 ? "s" : ""} available
              </span>
            ) : null}
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden />
              Title and import checks handled
            </span>
          </div>
        </div>
      </div>

      {callHref && prettyPhone ? (
        <p className="mt-3 text-[13px] text-[var(--text-muted)]">
          Prefer to talk?{" "}
          <a href={callHref} onClick={onCall} className="font-medium text-text hover:underline">
            {prettyPhone}
          </a>
        </p>
      ) : null}
    </div>
  );
}
