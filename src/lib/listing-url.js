/**
 * Absolute public URLs for car listings — for WhatsApp/SMS reply templates and
 * shares (the site already has carListingPath + site-url for internal links).
 */

import { carListingPath } from "@/lib/car-listing-url";
import { getSiteOrigin } from "@/lib/site-url";

/** Absolute listing URL for a car. Returns null when there is nothing to link to. */
export function carListingUrl(car) {
  if (!car?.id && !car?.publicSlug) return null;
  return `${getSiteOrigin()}${carListingPath(car)}`;
}

/** Browse link pre-filtered to a buyer's requested make/model. */
export function makeModelSearchUrl({ make, model }) {
  const params = new URLSearchParams();
  if (make) params.set("make", make);
  if (model) params.set("model", model);
  const qs = params.toString();
  return `${getSiteOrigin()}/cars${qs ? `?${qs}` : ""}`;
}
