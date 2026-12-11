// src/app/cars/[id]/page.js
// Listings are invalidated explicitly by revalidateInventory() on every edit,
// so a 1h timer is plenty. 60s meant each crawled listing re-rendered every
// minute — the single biggest source of ISR writes.
export const revalidate = 3600;
import { db } from "@/lib/db";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { unstable_cache } from "next/cache";
import { formatCarPrice, formatMileage, whatsappLink } from "@/lib/utils";
import { getSalesmanWhatsappNumbers, pickSalesmanWhatsapp, toWaDigits } from "@/lib/salesman-whatsapp";
import { telHrefFromMsisdn } from "@/lib/phone-hints";
import { getPreloadImageUrl } from "@/lib/image-transform";
import { Check } from "lucide-react";
import ImageGallery from "@/components/ImageGallery";
import { TrackRecentView } from "@/components/CarActions";
import TrackEventOnMount from "@/components/TrackEventOnMount";
import Link from "next/link";
import Script from "next/script";
import { absoluteUrl, absoluteMediaUrl, BRAND_MARK_SQUARE, getSiteOrigin } from "@/lib/site-url";
import { PUBLIC_ONLY_VERIFIED_DEALERS } from "@/lib/feature-flags";
import { PUBLIC_SUPPORT_WHATSAPP } from "@/lib/site-contact";
import {
  buildCarSpecSummaryItems,
  meaningfulFeatureList,
  positiveNum,
} from "@/lib/car-display";
import { slugifyCarSegment, looksLikeCarPublicSlug } from "@/lib/seo-car-slug";
import { facetPathSegment } from "@/lib/seo-car-facets";
import { handleFromDealerSlug, isPrivateDealer } from "@/lib/private-seller";
import { carListingPath } from "@/lib/car-listing-url";
import { FUEL_LABELS } from "@/lib/constants";
import {
  buildCarListingDealerMetadata,
  buildListingSellerSchema,
} from "@/lib/seo-dealer";
import CarListingRelatedSearches from "@/components/CarListingRelatedSearches";
import AlsoViewed from "@/components/AlsoViewed";
import CarDetailMobileBar from "@/components/CarDetailMobileBar";
import MobileSection from "@/components/MobileSection";
import AdminCardControls from "@/components/AdminCardControls";
import SpecSheet from "@/components/SpecSheet";
import ListingTitleBar from "@/components/detail/ListingTitleBar";
import DetailsGrid from "@/components/detail/DetailsGrid";
import FeatureChecklist from "@/components/detail/FeatureChecklist";
import DescriptionCard from "@/components/detail/DescriptionCard";
import SellerCard from "@/components/detail/SellerCard";
import ReportListingDialog from "@/components/detail/ReportListingDialog";
import ListingRemovedNotice from "@/components/detail/ListingRemovedNotice";
import { removalNoticeFor, alternativesForRemoved } from "@/lib/listing-removal";
import CallbackRequestForm from "@/components/detail/CallbackRequestForm";
import ListingSummaryBar from "@/components/detail/ListingSummaryBar";
import CarSimilarSection from "@/components/detail/CarSimilarSection";
import CarPeopleAlsoSearch from "@/components/detail/CarPeopleAlsoSearch";
import CarReviewsBlock from "@/components/detail/CarReviewsBlock";
import CarWikiBlock from "@/components/detail/CarWikiBlock";
import CarMarketRange from "@/components/detail/CarMarketRange";
import {
  daysRemainingOnSite,
  isInSoldGracePeriod,
  publicDetailVisibilityClause,
} from "@/lib/car-sold-status";

export async function generateMetadata({ params }) {
  const { id: ref } = await params;
  const car = await getCarData(ref);
  if (!car) {
    // Removed listing: title the page after what happened and keep it out of
    // the index. A buyer searching the exact car should land on a live listing,
    // not on our take-down notice forever.
    const removal = await removalNoticeFor(ref);
    if (removal) {
      const origin = getSiteOrigin();
      const t = `${removal.car.year} ${removal.car.make} ${removal.car.model}`.trim();
      const documentTitle = `${t} — listing removed | BIDGARI`;
      return {
        title: { absolute: documentTitle },
        description: `BIDGARI removed this listing because ${removal.copy.buyer}.`,
        robots: { index: false, follow: true },
        alternates: { canonical: `${origin}/cars` },
        openGraph: { title: documentTitle, description: `Listing removed: ${removal.copy.buyer}.` },
      };
    }
    return {};
  }

  const { title, description } = buildCarListingDealerMetadata(car, car.dealer);
  const origin = getSiteOrigin();
  const canonicalPath = carListingPath(car);
  const url = `${origin}${canonicalPath}`;
  const ogImageUrl = `${origin}/api/cars/${car.id}/og-image`;
  const documentTitle = `${title} | BIDGARI`;

  return {
    title: { absolute: documentTitle },
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      title: documentTitle,
      description,
      url,
      locale: "en_KE",
      siteName: "BIDGARI",
      type: "website",
      images: [
        {
          url: ogImageUrl,
          secureUrl: ogImageUrl,
          type: "image/jpeg",
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: documentTitle,
      description,
      images: [ogImageUrl],
    },
  };
}


const getMakeSlugs = unstable_cache(
  async () => {
    const rows = await db.car.groupBy({ by: ["make"], select: { make: true } });
    return rows.map((r) => slugifyCarSegment(r.make)).filter(Boolean);
  },
  ["make-slugs-for-redirect"],
  { revalidate: 3600, tags: ["cars"] },
);

/**
 * Longest-prefix match: `2013-mercedes-benz-ml350-x` → `mercedes-benz`.
 * Returns null for refs that aren't dead listing slugs.
 */
async function resolveMakeHubFromDeadSlug(ref) {
  if (!looksLikeCarPublicSlug(ref)) return null;
  const rest = ref.split("-").slice(1).join("-");
  const makes = await getMakeSlugs();
  let best = null;
  for (const make of makes) {
    if (rest === make || rest.startsWith(`${make}-`)) {
      if (!best || make.length > best.length) best = make;
    }
  }
  return best;
}

function getCarData(ref) {
  const cached = unstable_cache(
    async () => {
      return db.car.findFirst({
        where: {
          AND: [
            publicDetailVisibilityClause(),
            { OR: [{ id: ref }, { publicSlug: ref }] },
            ...(PUBLIC_ONLY_VERIFIED_DEALERS ? [{ dealer: { verificationStatus: "VERIFIED" } }] : []),
          ],
        },
        include: {
          images: { orderBy: { order: "asc" } },
          dealer: {
            include: {
              users: { select: { avatarUrl: true }, take: 1 },
              _count: { select: { cars: true } },
            },
          },
        },
      });
    },
    ["car-detail-v4", ref],
    // Only the per-listing tag: a generic "cars" tag would wipe every detail
    // page whenever any single listing is edited.
    { revalidate: 3600, tags: [`car-detail:${ref}`] }
  );
  return cached();
}

function daysSince(date) {
  const diff = Date.now() - new Date(date).getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

function freshnessLabel(days) {
  if (days <= 1) return "Listed today";
  if (days <= 3) return "Listed recently";
  if (days <= 7) return "Listed this week";
  return "Listed recently";
}

const SYSTEM_BADGES = new Set(["HOT", "NEW", "FEATURED", "SPOTLIGHT", "SOLD"]);

function prettyKenyanPhone(digits) {
  if (!digits) return "";
  const d = String(digits).replace(/\D/g, "");
  if (d.startsWith("254") && d.length === 12) {
    return `+${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`;
  }
  if (d.length >= 9) return `+${d}`;
  return d;
}

export default async function CarDetailPage({ params }) {
  const { id: ref } = await params;
  const carData = await getCarData(ref);

  if (!carData || !carData.dealer) {
    // A listing we removed for a rule violation gets said out loud instead of
    // vanishing. Checked before the dead-slug redirect so the notice keeps the
    // URL a buyer already has, and before notFound() so it is not a 404 they
    // read as "this site is full of ghosts".
    const removal = await removalNoticeFor(ref);
    if (removal) {
      const alternatives = await alternativesForRemoved(removal.car);
      return <ListingRemovedNotice notice={removal} alternatives={alternatives} />;
    }
    // Dead listing URL (sold/removed). Old keyword slugs are year-first
    // (`2013-mercedes-benz-ml350-…`), so route the crawler — and its
    // backlink equity — to the matching make hub instead of a hard 404.
    const makeHub = await resolveMakeHubFromDeadSlug(ref);
    if (makeHub) permanentRedirect(`/cars/${makeHub}`);
    notFound();
  }

  if (carData.publicSlug && ref === carData.id) {
    permanentRedirect(carListingPath(carData));
  }

  const { car, dealer } = { car: carData, dealer: carData.dealer };
  const soldGrace = isInSoldGracePeriod(car);
  daysRemainingOnSite(car);

  const { title } = buildCarListingDealerMetadata(car, dealer);
  const carName = `${car.make} ${car.model}${car.variant ? ` ${car.variant}` : ""} ${car.year}${car.color ? ` ${car.color}` : ""}`;
  const primaryImg = car.images.find((i) => i.isPrimary) || car.images[0];
  const specItems = buildCarSpecSummaryItems(car);
  const specString = specItems.join(", ");
  // Used only to decide whether the Features section renders at all; the list
// itself is built inside FeatureChecklist.
const hasFeatures = meaningfulFeatureList(car.features).length > 0;

  const freshLabel = freshnessLabel(daysSince(car.createdAt));
  // "Price negotiable" is omitted: the title bar already labels the price as
  // negotiable, and Negotiable repeats again in the Details grid.
  const sellerNotes = Array.isArray(car.badges)
    ? [...new Set(car.badges.map((b) => String(b).trim()).filter((b) => b && !SYSTEM_BADGES.has(b.toUpperCase())))]
    : [];

  const salesmanNumbers = await getSalesmanWhatsappNumbers();
  // Concierge routing: the buyer reaches the BIDGARI desk, and BIDGARI
  // qualifies the buyer before handing off to the dealer. Priority: the
  // configured support number (env) → the admin-managed salesman pool → the
  // dealer's own row only as a last resort so the CTA is never dead.
  const sellerDigits = toWaDigits(dealer.whatsapp || dealer.phone);
  const bidgariDigits = toWaDigits(PUBLIC_SUPPORT_WHATSAPP);
  const waDigits =
    bidgariDigits || pickSalesmanWhatsapp(salesmanNumbers, car.id) || sellerDigits;
  const contactName = "BIDGARI";
  const listingUrl = absoluteUrl(carListingPath(car));
  const priceLabel = formatCarPrice(car);
  // Prefill carries the car, the price, and the URL so the desk can answer
  // without a "which car?" round-trip.
  const whatsappHref = whatsappLink(waDigits, title, contactName, {
    price: priceLabel,
    url: listingUrl,
  });
  const viewingHref = whatsappLink(waDigits, title, contactName, {
    price: priceLabel,
    url: listingUrl,
    bookViewing: true,
  });
  const callHref = telHrefFromMsisdn(waDigits);
  const prettyPhone = prettyKenyanPhone(waDigits);
  const locationLabel = car.location || dealer.location || dealer.county || "Kenya";

  // Who is actually selling. A PRIVATE mirror dealer is a person listing their
  // own car, so their name and profile belong on the page; DEALERSHIP and
  // BROKER stock is presented the way it always has been.
  const privateSeller = isPrivateDealer(dealer);
  const sellerHandle = privateSeller ? handleFromDealerSlug(dealer.slug) : null;
  const sellerLine = privateSeller ? `Listed by ${dealer.name}` : null;
  // The trust signal that replaces the removed gate: say plainly that this is
  // a person, not a yard, and that we have not checked them yet.
  const sellerUnverified = privateSeller && dealer.verified === false;

  // C&B's headline is the car, not a marketing sentence: year, make, model,
  // trim — and a one-line spec summary under it.
  const heading = `${car.year} ${car.make} ${car.model}${car.variant ? ` ${car.variant}` : ""}`.trim();
  const engineSize = positiveNum(car.engineCC)
    ? `${(Number(car.engineCC) / 1000).toFixed(1)}L${positiveNum(car.cylinders) ? ` ${Math.round(Number(car.cylinders))}-cyl` : ""}`
    : null;
  const TRANSMISSION_LABEL = { AUTOMATIC: "Automatic", MANUAL: "Manual", CVT: "CVT" };
  const specLine = [
    [engineSize, FUEL_LABELS[car.fuelType]].filter(Boolean).join(" ") || null,
    TRANSMISSION_LABEL[car.transmission] || car.transmission || null,
    car.drivetrain || null,
    car.color || null,
  ]
    .filter(Boolean)
    .join(", ");

  // The strip under the gallery: the deal stated in four numbers.
  const summaryFacts = [
    positiveNum(car.mileage)
      ? { label: "Odometer", value: formatMileage(car.mileage) }
      : { label: "Condition", value: car.condition === "NEW" ? "New" : "Pre-owned" },
    car.condition === "CERTIFIED" ? { label: "Verified", value: "Inspected" } : null,
    { label: "Location", value: locationLabel },
    { label: "Listed", value: freshLabel },
  ].filter(Boolean);

  const seoDescription = `${car.year} ${car.make} ${car.model}${car.variant ? ` ${car.variant}` : ""} in ${car.location || car.dealer?.location || "Kenya"} at ${formatCarPrice(car)}.${car.mileage ? ` ${formatMileage(car.mileage)}.` : ""} Sold by BIDGARI with full buyer support.`;

  const absImages = (car.images?.length ? car.images : [{ url: BRAND_MARK_SQUARE }]).map((i) =>
    absoluteMediaUrl(i.url, BRAND_MARK_SQUARE)
  );

  // ── Schema.org maps for enum values ─────────────────────────────────────
  const FUEL_TYPE_LD = {
    PETROL: "Gasoline",
    DIESEL: "Diesel",
    HYBRID: "Hybrid",
    ELECTRIC: "Electric",
    LPG: "LPG",
  };
  const TRANSMISSION_LD = {
    AUTOMATIC: "Automatic",
    MANUAL: "Manual",
    CVT: "Continuously Variable Transmission",
  };
  const DRIVETRAIN_LD = {
    FWD: "https://schema.org/FrontWheelDriveConfiguration",
    RWD: "https://schema.org/RearWheelDriveConfiguration",
    AWD: "https://schema.org/AllWheelDriveConfiguration",
    FOURWD: "https://schema.org/FourWheelDriveConfiguration",
  };
  const conditionLd =
    car.condition === "NEW"
      ? "https://schema.org/NewCondition"
      : car.condition === "CERTIFIED"
        ? "https://schema.org/RefurbishedCondition"
        : "https://schema.org/UsedCondition";

  const priceValidUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Vehicle",
    name: title,
    description: seoDescription,
    image: absImages,
    url: listingUrl,
    sku: car.id,
    mpn: car.id,
    brand: { "@type": "Brand", name: car.make },
    manufacturer: { "@type": "Organization", name: car.make },
    model: car.model,
    vehicleConfiguration: car.variant || undefined,
    vehicleModelDate: String(car.year),
    productionDate: String(car.year),
    bodyType: car.bodyType,
    color: car.color || undefined,
    numberOfDoors: car.doors || undefined,
    vehicleSeatingCapacity: car.seats || undefined,
    fuelType: FUEL_TYPE_LD[car.fuelType] || car.fuelType,
    vehicleTransmission: TRANSMISSION_LD[car.transmission] || car.transmission,
    driveWheelConfiguration: DRIVETRAIN_LD[car.drivetrain] || undefined,
    steeringPosition:
      car.steering === "LHD"
        ? "https://schema.org/LeftHandDriving"
        : "https://schema.org/RightHandDriving",
    itemCondition: conditionLd,
    countryOfOrigin: car.importCountry || undefined,
    ...(positiveNum(car.mileage)
      ? {
          mileageFromOdometer: {
            "@type": "QuantitativeValue",
            value: car.mileage,
            unitCode: "KMT",
          },
        }
      : {}),
    ...(positiveNum(car.engineCC)
      ? {
          vehicleEngine: {
            "@type": "EngineSpecification",
            engineDisplacement: {
              "@type": "QuantitativeValue",
              value: car.engineCC,
              unitCode: "CMQ",
            },
            ...(positiveNum(car.horsepower)
              ? {
                  enginePower: {
                    "@type": "QuantitativeValue",
                    value: car.horsepower,
                    unitCode: "BHP",
                  },
                }
              : {}),
            fuelType: FUEL_TYPE_LD[car.fuelType] || car.fuelType,
          },
        }
      : {}),
    ...(car.price
      ? {
          offers: {
            "@type": "Offer",
            price: car.price,
            priceCurrency: "KES",
            priceValidUntil,
            itemCondition: conditionLd,
            availability: car.available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            url: listingUrl,
            seller: buildListingSellerSchema(),
          },
        }
      : {}),
  };

  const breadcrumbItems = [
    { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
    { "@type": "ListItem", position: 2, name: "Cars", item: absoluteUrl("/cars") },
  ];
  breadcrumbItems.push({
    "@type": "ListItem",
    position: breadcrumbItems.length + 1,
    name: `${car.year} ${car.make} ${car.model}`,
    item: listingUrl,
  });
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbItems,
  };

  const heroPreloadUrl = primaryImg?.url ? getPreloadImageUrl(primaryImg.url) : null;

  return (
    <>
      {heroPreloadUrl && (
        <link rel="preload" as="image" href={heroPreloadUrl} fetchPriority="high" />
      )}
      <div className="min-h-screen bg-[var(--bg)] pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-20">
        <TrackEventOnMount
          name="view_car"
          payload={{
            car_id: car.id,
            dealer_id: dealer.id,
            make: car.make,
            model: car.model,
            price: Number(car.price || 0),
          }}
        />
        {/* Plain <script>, not next/script: JSON-LD must be present in the
            initial server-rendered HTML. next/script injects it client-side,
            which puts the Vehicle/Offer schema outside what crawlers and
            link-preview scrapers read without executing JS. */}
        <script
          id="car-json-ld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <script
          id="car-breadcrumb-json-ld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />

        <TrackRecentView car={{ id: car.id, year: car.year, make: car.make, model: car.model, price: car.price, image: primaryImg?.url }} />

        {/* One column, C&B order: the car, its photos, the deal, then the
            story and the numbers. The contact rail is gone — it existed to
            hold five competing CTAs, and a buyer scrolling a listing does not
            need one of them parked beside them. */}
        <div className="mx-auto max-w-[1000px] px-4 pb-24 pt-5 sm:px-6 lg:pb-14">
          <ListingTitleBar
            carId={car.id}
            heading={heading}
            specLine={specLine}
            soldGrace={soldGrace}
          />

          {/* Photos: one large frame with a rail of stills beside it on
              desktop. On a phone the gallery is edge-to-edge — a rail there
              would only push the first photo up out of view. The gallery keeps
              its own back arrow; the breadcrumb itself ships as structured data
              for crawlers rather than on screen. */}
          <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_196px] lg:gap-2.5">
            <ImageGallery
              images={car.images}
              title={title}
              carId={car.id}
              sold={soldGrace}
              rail
            />
          </div>

          {soldGrace ? (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[12.5px] font-medium text-red-700">
              This vehicle has been sold. Message the BIDGARI team if you would like
              something similar — we usually have fresh stock moving weekly.
            </div>
          ) : null}

          {/* The deal, said once: price, the four numbers that place it, and a
              single way to get in touch. */}
          <ListingSummaryBar
            carId={car.id}
            dealerId={car.dealerId}
            carTitle={carName}
            priceLabel={priceLabel}
            negotiable={Boolean(car.negotiable)}
            facts={summaryFacts}
            whatsappHref={whatsappHref}
            viewingHref={viewingHref}
            callHref={callHref}
            prettyPhone={prettyPhone}
            soldGrace={soldGrace}
          />

          <div className="mt-9 space-y-9">
            {sellerNotes.length > 0 && (
              <section aria-labelledby="listing-notes-heading">
                <h2
                  id="listing-notes-heading"
                  className="border-b border-[var(--border-strong)] pb-2.5 text-[17px] font-bold tracking-tight text-text"
                >
                  Seller notes
                </h2>
                <ul className="mt-3 grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
                  {sellerNotes.map((note, i) => (
                    <li key={i} className="flex items-start gap-2 text-[13.5px] leading-snug text-[var(--text-muted)]">
                      <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={2.5} aria-hidden />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <DescriptionCard car={car} specString={specString} />

            <DetailsGrid car={car} title="Vehicle details" />

            {hasFeatures && <FeatureChecklist car={car} title="Features & options" />}

            <Suspense fallback={<ReviewsSkeleton />}>
              <CarReviewsBlock carId={car.id} />
            </Suspense>

            <Suspense fallback={null}>
              <CarMarketRange car={car} />
            </Suspense>

            {/* Who sells it and how to reach them. The phone number is text to
                read, not a button, because WhatsApp above already is the call
                to action — two buttons for one job is how listings start to
                look like a control panel. */}
            <section aria-labelledby="listing-seller-heading">
              <h2
                id="listing-seller-heading"
                className="border-b border-[var(--border-strong)] pb-2.5 text-[17px] font-bold tracking-tight text-text"
              >
                Seller
              </h2>
              <div className="mt-4 grid gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-start">
                <SellerCard
                  dealer={dealer}
                  carId={car.id}
                  carTitle={carName}
                  locationLabel={locationLabel}
                  callHref={callHref}
                  prettyPhone={prettyPhone}
                  count={dealer._count?.cars}
                />
                <div>
                  <h3 className="text-[13px] font-semibold text-text">Rather we called you?</h3>
                  <p className="mt-1 mb-3 text-[12.5px] leading-snug text-[var(--text-muted)]">
                    Leave a number and a BIDGARI agent calls back about this car.
                  </p>
                  <CallbackRequestForm
                    carId={car.id}
                    dealerId={car.dealerId}
                    carTitle={carName}
                  />
                </div>
              </div>

              {/* The buyer's side of moderation. A text link, not a button: a
                  listing should not advertise that it might be fake. */}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-[12.5px] text-[var(--text-muted)]">
                {sellerUnverified ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                    New seller — not yet verified
                  </span>
                ) : null}
                {sellerLine ? (
                  <span>
                    {sellerLine}
                    {sellerHandle ? (
                      <>
                        {" · "}
                        <Link href={`/u/${sellerHandle}`} className="text-[var(--accent)] hover:underline">
                          View profile
                        </Link>
                      </>
                    ) : null}
                  </span>
                ) : (
                  <span>Stock sourced and sold by the BIDGARI team.</span>
                )}
                <span className="ml-auto">
                  <ReportListingDialog carId={car.id} carTitle={title} />
                </span>
              </div>
            </section>

            {/* SEO depth — folded on mobile so it does not lengthen a phone
                scroll past the point anyone is still reading. */}
            <MobileSection summary="More about this car">
              <Suspense fallback={null}>
                <CarWikiBlock car={car} />
              </Suspense>
              <CarListingRelatedSearches car={car} />
            </MobileSection>

            <nav
              aria-label="Browse related listings"
              className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border pt-5 text-[13px] text-[var(--text-muted)]"
            >
              <span className="mr-1 font-semibold text-[var(--text-secondary)]">Browse:</span>
              <Link href={`/cars/${slugifyCarSegment(car.make)}`} className="text-[var(--accent)] hover:underline">
                All {car.make}
              </Link>
              <span className="text-[var(--text-dim)]">·</span>
              <Link href={`/cars/${slugifyCarSegment(car.make)}/${slugifyCarSegment(car.model)}`} className="text-[var(--accent)] hover:underline">
                {car.make} {car.model}
              </Link>
              {car.fuelType ? (
                <>
                  <span className="text-[var(--text-dim)]">·</span>
                  <Link href={`/cars/${slugifyCarSegment(car.make)}/${facetPathSegment("fuel", car.fuelType)}`} className="text-[var(--accent)] hover:underline">
                    {FUEL_LABELS[car.fuelType] || car.fuelType}
                  </Link>
                </>
              ) : null}
              <span className="text-[var(--text-dim)]">·</span>
              <Link href="/request-car" className="text-[var(--accent)] hover:underline">
                Can&rsquo;t find it? Request a car
              </Link>
            </nav>

            <div className="flex justify-end">
              <AdminCardControls car={car} inline />
            </div>
          </div>

          {/* People also search for — cross-inventory shortlist with a reason
              on every card. Ahead of the same-make strip because it is the
              better answer to "what else should I look at?". */}
          <Suspense fallback={null}>
            <CarPeopleAlsoSearch car={car} />
          </Suspense>

          {/* Similar cars — same make, full width */}
          <div className="mt-10">
            <Suspense fallback={null}>
              <CarSimilarSection car={car} />
            </Suspense>
          </div>

          {/* People who viewed this also looked at */}
          <AlsoViewed carId={car.id} />
        </div>

        {/* Mobile bottom bar */}
        <CarDetailMobileBar
          whatsappHref={whatsappHref}
          viewingHref={viewingHref}
          callHref={callHref}
          priceLabel={priceLabel}
          subLabel={[car.negotiable ? "Price negotiable" : null, "Verified stock"].filter(Boolean).join(" · ")}
          carId={car.id}
          dealerId={car.dealerId}
          carTitle={carName}
        />

        <SpecSheet car={car} />
      </div>
    </>
  );
}

function ReviewsSkeleton() {
  return (
    <section className="animate-pulse overflow-hidden rounded-xl border border-border bg-surface">
      <div className="bg-surface-overlay px-4 py-2.5">
        <div className="h-3 w-24 rounded bg-surface-overlay" />
      </div>
      <div className="space-y-3 p-4">
        <div className="h-3 w-2/3 rounded bg-surface-overlay" />
        <div className="h-3 w-1/2 rounded bg-surface-overlay" />
        <div className="h-24 w-full rounded bg-surface-overlay" />
      </div>
    </section>
  );
}
