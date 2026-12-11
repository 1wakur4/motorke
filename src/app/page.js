// src/app/page.js
// 10 min, not 60s: renders are invalidated on publish/hide/delete via
// revalidateTag("homepage"), so the timer only needs to catch drift. At 60s
// nearly every crawler hit regenerated the page (ISR write + full CPU render).
export const revalidate = 600;
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import TrackedLink from "@/components/TrackedLink";
import HomepageSidebarRight from "@/components/home/HomepageSidebarRight";
import HomepageHeroCarFinder from "@/components/home/HomepageHeroCarFinder";
import HomepageTrustBadges from "@/components/home/HomepageTrustBadges";
import HomepageSupportWhatsApp from "@/components/home/HomepageSupportWhatsApp";
import FeaturedCarsRail from "@/components/home/FeaturedCarsRail";
import CarsInfiniteGrid from "@/components/CarsInfiniteGrid";
import { getFeaturedRailCars } from "@/lib/featured-rail";
import PushOptIn from "@/components/PushOptIn";
import { getHomepageData } from "@/lib/homepage-cache";
import { absoluteUrl, BRAND_MARK_SQUARE, getSiteOrigin, absoluteMediaUrl } from "@/lib/site-url";
import { getSupportWhatsAppHref } from "@/lib/site-contact";
import { carListingPath } from "@/lib/car-listing-url";

export const metadata = {
  title: { absolute: "Verified Cars for Sale in Kenya | BIDGARI" },
  description:
    "Verified cars in Kenya — Nairobi, Mombasa, Kisumu and beyond. BIDGARI selects every car, checks the documents, and handles the buying process from first WhatsApp message to handover.",
  alternates: { canonical: "/" },
  openGraph: {
    url: absoluteUrl("/"),
    title: { absolute: "Verified Cars in Kenya. BIDGARI Handles the Buying Process." },
    description:
      "Curated, verified cars from dealers BIDGARI trusts. Compare specs and prices, then let the BIDGARI team handle viewing, paperwork and handover.",
    type: "website",
  },
};

function homeStructuredData(origin, spotlightCars = [], newCars = []) {
  // Emit Product schemas only for cars that can actually be a Product rich
  // result — a missing price or image otherwise produces an "invalid" snippet.
  const allCars = [...spotlightCars, ...newCars.slice(0, 8)]
    .filter((car) => Boolean(car.price) && Boolean(car?.images?.[0]?.url || car?.image));
  const productSchemas = allCars.map((car) => ({
    "@type": "Product",
    "name": `${car.year} ${car.make} ${car.model} ${car.variant || ""}`.trim(),
    "image": absoluteMediaUrl(car?.images?.[0]?.url || car?.image),
    "description": `Verified ${car.condition} ${car.make} ${car.model} for sale in ${car.dealer?.location || "Kenya"} by BIDGARI.`,
    ...(car.price
      ? {
          "offers": {
            "@type": "Offer",
            "url": absoluteUrl(carListingPath(car)),
            "priceCurrency": "KES",
            "price": car.price,
            "availability": "https://schema.org/InStock",
            "itemCondition": car.condition === "NEW" ? "https://schema.org/NewCondition" : "https://schema.org/UsedCondition"
          }
        }
      : {}),
  }));

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "BIDGARI",
        url: origin,
        logo: absoluteUrl(BRAND_MARK_SQUARE),
        description: "Curated verified cars in Kenya, with one trusted team handling the buying process for Kenyan buyers.",
        address: { "@type": "PostalAddress", addressCountry: "KE" },
      },
      {
        "@type": "WebSite",
        name: "BIDGARI",
        url: origin,
        description: "Browse curated verified listings, compare vehicles, and let BIDGARI handle the buying process.",
        potentialAction: {
          "@type": "SearchAction",
          target: `${origin}/cars?search={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "ItemList",
        "name": "Featured Cars in Kenya",
        "numberOfItems": productSchemas.length,
        "itemListElement": productSchemas.map((p, i) => ({
          "@type": "ListItem",
          "position": i + 1,
          "item": p
        }))
      }
    ],
  };
}

async function LdSlot({ bundlePromise, origin }) {
  const bundle = await bundlePromise;
  const spotlightCards = (bundle?.homepageSpotlight || []).slice(0, 16);
  return (
    <script
      type="application/ld+json"
      suppressHydrationWarning
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(homeStructuredData(origin, spotlightCards, bundle?.newEnhanced)),
      }}
    />
  );
}

async function FeaturedRailSlot() {
  const cars = await getFeaturedRailCars();
  if (!cars.length) return null;
  return <FeaturedCarsRail cars={cars} />;
}

// Our Inventory is a vertical infinite feed (same engine as /cars): pages
// stream from the cached listing API as you scroll, and the footer only
// arrives once the inventory is exhausted. Empty filters object is a module
// constant so CarsInfiniteGrid's fetch callback stays stable.
const EMPTY_FILTERS = {};

function InventoryFeedSlot() {
  return (
    <section aria-label="Our inventory" className="home-shell py-8 sm:py-10">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[15px] sm:text-lg font-black uppercase tracking-[0.14em] text-text">
          Our Inventory
        </h2>
        <Link
          href="/cars"
          className="text-[11px] font-black uppercase tracking-[0.14em] text-muted transition-colors hover:text-[var(--accent)]"
        >
          View all
        </Link>
      </div>
      <CarsInfiniteGrid
        initialCars={[]}
        initialTotal={0}
        filters={EMPTY_FILTERS}
        noFiltersActive={false}
        initialLoading
      />
    </section>
  );
}

export default async function HomePage() {
  // The JSON-LD bundle is the only data-backed fetch the page still awaits, and
  // it streams in under its own Suspense boundary so the finder paints first.
  const bundlePromise = getHomepageData();
  const origin = getSiteOrigin();
  // Seller/partner doorway: when the desk number is configured, the CTA opens
  // a WhatsApp application directly; otherwise it falls back to /sell, which
  // is an application-and-contact page, not a self-serve listing form.
  const partnerHref =
    getSupportWhatsAppHref("Hi BIDGARI team, I'd like to sell with BIDGARI.") || "/sell";

  return (
    <div className="min-h-screen pb-10 bg-[var(--bg)]">
      <Suspense fallback={null}>
        <LdSlot bundlePromise={bundlePromise} origin={origin} />
      </Suspense>


      {/* Finder row: the car finder with the trust/locations rail beside it. */}
      <section className="border-b border-border bg-[var(--bg)]">
        <div className="home-shell">
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_240px] lg:gap-6 lg:items-start lg:py-6">
            <main className="min-w-0 py-5 lg:py-0">
              {/* SEO H1 (kept hidden — the page leads with search, not a carousel) */}
              <h1 className="sr-only">Cars for sale in Kenya — buy a verified car through BIDGARI</h1>

              {/* Cars first: the Latest rail owns the top of the page — the
                  five newest listings, mosaic cards, sliding sideways. The
                  car finder + budget pills sit beneath it. */}
              <Suspense
                fallback={
                  <div className="mt-1 h-[460px] animate-pulse rounded-xl bg-surface-overlay" />
                }
              >
                <FeaturedRailSlot />
              </Suspense>

              {/* Search first. A marketplace's primary job is "find me a car",
                  so the finder and the browse-all entry sit at the very top
                  rather than below a hero carousel. */}
              <div>
                <HomepageHeroCarFinder embedded />
              </div>

              {/* Equal halves rather than content-width buttons. At content width they
                  left ~73px dead on the right of a 366px row, which read as
                  a broken edge on a phone. */}
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <TrackedLink
                  href="/cars"
                  eventName="homepage_browse_click"
                  eventPayload={{ area: "top" }}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface text-[13px] font-bold text-text transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  Browse all cars <ArrowRight className="h-4 w-4" aria-hidden />
                </TrackedLink>

                {/* The seller/partner doorway. Curated supply means we do not
                    advertise an open self-serve listing form: this opens the
                    WhatsApp application (or /sell) instead. */}
                <TrackedLink
                  href={partnerHref}
                  eventName="homepage_partner_click"
                  eventPayload={{ area: "top" }}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface text-[13px] font-bold text-text transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  Partner with BIDGARI
                </TrackedLink>
              </div>

              {/* Trust strip: what BIDGARI does with every car and every
                  enquiry — the concierge promise, stated in four lines. */}
              <HomepageTrustBadges />

              <p className="mt-4 text-[12.5px] text-muted">
                Not seeing your car?{" "}
                <TrackedLink
                  href="/request-car"
                  eventName="homepage_request_car_click"
                  eventPayload={{ area: "top" }}
                  className="font-bold text-[var(--accent)] hover:underline"
                >
                  Tell us what you want to buy
                </TrackedLink>{" "}
                and we will source it.
              </p>

              {/* Budget bands, the price-chip row, the quick-link chips and the
                  trending block all used to sit here. Each one re-asked a
                  question the finder above already answers, so the inventory
                  now starts immediately after this section. */}
            </main>

            <aside className="hidden xl:block xl:sticky xl:top-28 xl:self-start">
              <HomepageSidebarRight />
            </aside>
          </div>
        </div>
      </section>

      {/* Our inventory — the listings themselves, one category, infinite
          vertically. It follows the finder directly: browse the cars, then
          scroll them. */}
      <InventoryFeedSlot />

      {/* Push opt-in stays, but below the listings so it never pushes the
          inventory down. */}
      <div className="cv-auto home-shell">
        <PushOptIn variant="banner" />
      </div>

      <HomepageSupportWhatsApp />
    </div>
  );
}
