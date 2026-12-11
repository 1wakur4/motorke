"use client";

// src/components/detail/ListingSummaryBar.js
// The one strip between the gallery and the spec table — C&B puts "Time left /
// High bid / Bids / Place Bid" here, which is the same job: state the deal and
// offer exactly one action. Price, three facts, one WhatsApp button. The
// phone number stays as text under the button rather than as a second button,
// because a buyer who wants to call will read it off the screen.
import { recordLeadIntent } from "@/lib/record-lead";
import { trackUiEvent } from "@/lib/analytics";

// Same literal the other contact components carry.
const WHATSAPP_ICON_PATH =
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z";

export default function ListingSummaryBar({
  carId,
  dealerId,
  carTitle,
  priceLabel,
  negotiable = false,
  facts = [],
  whatsappHref,
  viewingHref,
  callHref,
  prettyPhone,
  soldGrace = false,
}) {
  // Shared tracker: lead record + UI event (with placement) + per-car counter.
  function trackTap(eventName, channel, message) {
    recordLeadIntent({ carId, dealerId, name: `${channel} tap`, message, channel });
    trackUiEvent(eventName, {
      car_id: carId,
      dealer_id: dealerId,
      channel,
      context: "summary_bar",
    });
    fetch(`/api/cars/${carId}/track-action`, {
      method: "POST",
      body: JSON.stringify({ action: channel === "call" ? "call" : "whatsapp" }),
      headers: { "Content-Type": "application/json" },
      keepalive: true,
    }).catch(() => {});
  }

  function onWhatsApp() {
    trackTap(
      "open_whatsapp",
      "whatsapp",
      `Buyer tapped WhatsApp for: ${carTitle}`
    );
  }

  function onCall() {
    trackTap("open_call", "call", `Buyer tapped the phone number for: ${carTitle}`);
  }

  function onViewing() {
    trackTap(
      "book_viewing",
      "book_viewing",
      `Buyer tapped Book a viewing for: ${carTitle}`
    );
  }

  return (
    <div className="mt-3 rounded-xl border border-border bg-surface px-4 py-3.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6 sm:px-5">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
          {soldGrace ? "Sold" : "Asking price"}
        </p>
        <p
          className={`mt-0.5 text-[22px] font-bold leading-none tracking-tight tabular-nums sm:text-[24px] ${
            soldGrace ? "text-[var(--text-muted)] line-through" : "text-text"
          }`}
        >
          {priceLabel}
        </p>
        {negotiable && !soldGrace ? (
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">Price negotiable</p>
        ) : null}
      </div>

      {facts.length > 0 ? (
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 sm:mt-0 sm:flex sm:min-w-0 sm:flex-1 sm:flex-wrap sm:items-center">
          {facts.map((fact) => (
            <div key={fact.label} className="min-w-0">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                {fact.label}
              </dt>
              <dd className="mt-0.5 whitespace-nowrap text-[14px] font-semibold text-text">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {whatsappHref && !soldGrace ? (
        <div className="mt-3.5 sm:ml-auto sm:mt-0 sm:shrink-0 sm:text-right">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onWhatsApp}
            className="btn btn-success btn-lg flex w-full justify-center sm:inline-flex sm:w-auto sm:min-w-[11rem]"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d={WHATSAPP_ICON_PATH} />
            </svg>
            Ask BIDGARI
          </a>
          <p className="mt-1.5 text-[11px] text-[var(--text-dim)]">
            {callHref && prettyPhone ? (
              <>
                Or{" "}
                <a href={callHref} onClick={onCall} className="font-medium text-[var(--text-muted)] hover:underline">
                  call {prettyPhone}
                </a>
              </>
            ) : null}
            {viewingHref ? (
              <>
                {callHref && prettyPhone ? " · " : "Or "}
                <a
                  href={viewingHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onViewing}
                  className="font-medium text-[var(--text-muted)] hover:underline"
                >
                  book a viewing
                </a>
              </>
            ) : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}
