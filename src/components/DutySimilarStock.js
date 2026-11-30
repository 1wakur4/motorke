"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowUpRight, Car } from "lucide-react";
import { formatCarPrice, formatMileage } from "@/lib/utils";
import { FUEL_LABELS } from "@/lib/constants";
import { carListingPath } from "@/lib/car-listing-url";
import TrackedLink from "@/components/TrackedLink";
import { getThumbnailUrl } from "@/lib/image-transform";

/**
 * Listings as rows on hairlines — the photo is the only thing with a surface.
 */
function ListingRow({ car }) {
  const title = `${car.year} ${car.make} ${car.model}`;
  const href = carListingPath(car);

  return (
    <TrackedLink
      href={href}
      eventName="duty_similar_stock_click"
      eventPayload={{ car_id: car.id, make: car.make, model: car.model }}
      className="flex items-center gap-4 py-4 group"
    >
      <div className="relative w-[92px] h-[64px] shrink-0 overflow-hidden bg-surface-overlay rounded-[10px]">
        {car.image ? (
          <Image src={getThumbnailUrl(car.image, 160)} alt="" fill className="object-cover" sizes="92px" />
        ) : (
          <div className="flex h-full items-center justify-center text-dim">
            <Car className="w-5 h-5" aria-hidden />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[0.9375rem] font-medium text-text truncate group-hover:text-accent transition-colors">
          {title}
        </p>
        <p className="duty-note mt-0.5 truncate">
          {car.engineCC ? `${car.engineCC}cc` : "n/a"}, {FUEL_LABELS[car.fuelType] || car.fuelType}
          {car.mileage ? `, ${formatMileage(car.mileage)}` : ""}
        </p>
      </div>
      <p className="shrink-0 text-[0.9375rem] font-semibold tabular-nums text-accent">
        {formatCarPrice(car)}
      </p>
    </TrackedLink>
  );
}

export default function DutySimilarStock({ make, model }) {
  const [cars, setCars] = useState(() => []);
  const [hubPath, setHubPath] = useState("/cars");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!make) {
      setCars([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ make });
        if (model) params.set("model", model);
        const res = await fetch(`/api/duty/similar-stock?${params}`);
        const data = await res.json();
        if (!cancelled) {
          setCars(data.cars || []);
          setHubPath(data.hubPath || "/cars");
        }
      } catch {
        if (!cancelled) setCars([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [make, model]);

  return (
    <aside>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="duty-title text-text">Similar stock for sale</h2>
        {make && (
          <TrackedLink
            href={hubPath}
            eventName="duty_similar_stock_view_all"
            eventPayload={{ make, model: model || "" }}
            className="duty-link inline-flex items-center gap-1 text-[0.9375rem]"
          >
            View all {make} {model || "cars"} <ArrowUpRight className="w-3.5 h-3.5" aria-hidden />
          </TrackedLink>
        )}
      </div>

      {!make && (
        <p className="duty-note mt-2">
          Run an estimate to see matching listings we sell directly.
        </p>
      )}

      {make && loading && <p className="duty-note mt-2 animate-pulse">Loading inventory…</p>}

      {make && !loading && cars.length === 0 && (
        <p className="duty-note mt-2">
          No {make} {model || ""} listings right now. Browse all stock.
        </p>
      )}

      {cars.length > 0 && (
        <ul className="duty-rule mt-4">
          {cars.map((car) => (
            <li key={car.id} className="duty-hairline-bottom">
              <ListingRow car={car} />
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
