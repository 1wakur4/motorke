// src/components/detail/ListingRemovedNotice.js
// A listing we took down does not get to pretend it never existed. A buyer who
// clicked this URL from a search result, a WhatsApp share or the BIDGARI bot
// deserves to know the car is gone because we removed it, and why — that is the
// difference between a marketplace with rules and a noticeboard.
//
// Deliberately understated: no red alert box, no accusation of a named person,
// no "scam" word on a photo we are no longer showing. The finding is one
// sentence, then what to do instead.
import Link from "next/link";
import { ShieldX, ArrowRight, Search } from "lucide-react";
import { formatPrice } from "@/lib/utils";

function daysAgoLabel(date) {
  if (!date) return "recently";
  const days = Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(date).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });
}

export default function ListingRemovedNotice({ notice, alternatives }) {
  const { car, copy } = notice;
  const title = `${car.year} ${car.make} ${car.model}`.trim();

  return (
    <div className="min-h-[70vh] bg-[var(--bg)] px-4 py-14 sm:py-20">
      <div className="mx-auto max-w-[680px]">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.03] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
          <ShieldX size={13} className="text-[var(--accent)]" aria-hidden />
          Listing removed
        </div>

        <h1 className="mt-6 text-[30px] sm:text-[40px] font-black leading-[1.06] tracking-[-0.02em] text-text">
          {title} is no longer on BIDGARI
        </h1>

        <p className="mt-4 text-[17px] leading-[1.6] text-[var(--text-muted)]">
          We took this listing down <strong className="text-[var(--text-secondary)] font-semibold">{daysAgoLabel(car.removedAt)}</strong> because{" "}
          {copy.buyer}. No money changed hands through BIDGARI on this listing, and the car is not
          available here.
        </p>

        <div className="mt-8 border-t border-white/[0.08] pt-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--text-dim)]">
            What happens next
          </p>
          <ul className="mt-3 space-y-2.5 text-[15px] leading-[1.55] text-[var(--text-muted)]">
            <li className="flex gap-3">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden />
              The seller has been told which rule the listing broke and what would make it
              acceptable.
            </li>
            <li className="flex gap-3">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden />
              Anyone who reported it has been emailed the outcome.
            </li>
            <li className="flex gap-3">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden />
              If the seller fixes it, the listing can come back. If it does not, the account stays
              under review.
            </li>
          </ul>
        </div>

        <p className="mt-6 text-[13.5px] leading-relaxed text-[var(--text-dim)]">
          Buying a car from a listing you found anywhere else? The same checks we ran here are the
          ones worth running yourself: see the car, check the logbook against the plate, and never
          pay a deposit to view.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/cars" className="btn btn-primary">
            <Search size={15} />
            Browse cars
          </Link>
          <Link href="/duty" className="btn btn-neutral">
            Calculate duty
          </Link>
        </div>

        {alternatives?.length ? (
          <section className="mt-14 border-t border-white/[0.08] pt-8">
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-[19px] font-black tracking-tight text-text">
                Other {car.make} cars on BIDGARI
              </h2>
              <Link
                href={`/cars/${String(car.make || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                className="text-[11px] font-bold uppercase tracking-[0.15em] text-[var(--accent)] hover:underline"
              >
                All {car.make}
              </Link>
            </div>

            <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-6">
              {alternatives.map((alt) => (
                <li key={alt.id}>
                  <Link href={`/cars/${alt.publicSlug || alt.id}`} className="group block">
                    <div className="aspect-[4/3] overflow-hidden rounded-lg bg-white/[0.04]">
                      {alt.images?.[0]?.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={alt.images[0].url}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      ) : null}
                    </div>
                    <p className="mt-2.5 text-[14px] font-bold leading-snug text-text truncate">
                      {alt.year} {alt.make} {alt.model}
                    </p>
                    <p className="mt-0.5 text-[13px] font-bold text-[var(--accent)]">
                      {formatPrice(alt.price)}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-[var(--text-dim)]">
                      {alt.mileage ? `${alt.mileage.toLocaleString("en-KE")} km · ` : ""}
                      {alt.location || "Kenya"}
                      <ArrowRight
                        size={11}
                        className="ml-1 inline opacity-0 transition-opacity group-hover:opacity-100"
                        aria-hidden
                      />
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
