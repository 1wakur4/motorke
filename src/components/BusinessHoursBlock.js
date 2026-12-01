// src/components/BusinessHoursBlock.js
// Where a business is and when it is open, in the two lines a buyer reads
// before deciding to drive out. Used on the public profile and the listing's
// seller block, so it stays presentational: no fetch, no state.
import { MapPin, Clock, Navigation } from "lucide-react";
import { openState, hoursSummary, normalizeWeek, formatDayRange, DAYS } from "@/lib/business-hours";

export default function BusinessHoursBlock({ dealer, compact = false, className = "" }) {
  if (!dealer) return null;

  const hasPin = Number.isFinite(dealer.lat) && Number.isFinite(dealer.lng);
  const where = dealer.address || dealer.location || dealer.county;
  const week = normalizeWeek(dealer.openHours);
  const state = openState(dealer.openHours);
  const summary = hoursSummary(dealer.openHours);
  const mapsHref = hasPin
    ? `https://www.google.com/maps/dir/?api=1&destination=${dealer.lat},${dealer.lng}`
    : dealer.address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${dealer.address}, Kenya`)}`
      : null;

  if (compact) {
    return (
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${className}`}>
        {where ? (
          <span className="inline-flex items-center gap-1 text-[12px] text-[var(--text-muted)]">
            <MapPin size={12} className="text-[var(--accent)]" aria-hidden />
            {where}
          </span>
        ) : null}
        {state.known ? (
          <span
            className={`inline-flex items-center gap-1 text-[12px] ${
              state.open ? "text-[var(--accent)]" : "text-[var(--text-dim)]"
            }`}
          >
            <Clock size={12} aria-hidden />
            {state.label}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {where ? (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-text">
            <MapPin size={13} className="text-[var(--accent)]" aria-hidden />
            {where}
            {dealer.county && dealer.address ? (
              <span className="text-[var(--text-dim)]">· {dealer.county}</span>
            ) : null}
          </span>
        ) : null}
        {mapsHref ? (
          <a
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-widest text-[var(--accent)] hover:underline"
          >
            <Navigation size={12} aria-hidden />
            Directions
          </a>
        ) : null}
      </div>

      {state.known ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
          <span
            className={`inline-flex items-center gap-1.5 font-bold ${
              state.open ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${state.open ? "bg-[var(--accent)]" : "bg-amber-400"}`}
              aria-hidden
            />
            {state.label}
          </span>
          <span className="text-[var(--text-dim)]">{summary}</span>
        </p>
      ) : (
        <p className="mt-2 text-[13px] text-[var(--text-dim)]">
          Opening hours not published — call before you drive out.
        </p>
      )}

      <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {week.map((row) => (
          <li key={row.day} className="flex items-baseline justify-between gap-3 text-[12px]">
            <span className={row.closed ? "text-[var(--text-dim)]" : "text-[var(--text-muted)]"}>
              {DAYS[row.day].label}
            </span>
            <span
              className={
                row.closed
                  ? "text-[var(--text-dim)]"
                  : "font-semibold tabular-nums text-text"
              }
            >
              {formatDayRange(row)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
