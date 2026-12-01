"use client";

// src/components/BusinessHoursForm.js
// The dealer's own edit of where and when they exist. Two things the buyer
// cannot guess for themselves, entered once, shown on every listing.
//
// The pin has three ways in, because dealers are not one kind of person: paste
// the Google Maps link (what most already have in their WhatsApp bio), use the
// phone's GPS while standing in the yard, or let the address be geocoded.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPin, Crosshair, Check } from "lucide-react";
import { DAYS } from "@/lib/business-hours";

const COUNTIES = [
  "Nairobi",
  "Mombasa",
  "Kisumu",
  "Nakuru",
  "Uasin Gishu",
  "Kiambu",
  "Machakos",
  "Kajiado",
  "Bungoma",
  "Kakamega",
  "Meru",
  "Nyeri",
  "Other",
];

function defaultWeek() {
  // Mon–Sat 09:00–18:00, Sunday closed: the shape most Kenyan yards actually
  // keep, so a dealer edits rather than fills from nothing.
  return DAYS.map(({ day }) => ({
    day,
    closed: day === 0,
    open: day === 0 ? null : "09:00",
    close: day === 0 ? null : "18:00",
  }));
}

export default function BusinessHoursForm({ dealer }) {
  const router = useRouter();
  const [county, setCounty] = useState(dealer.county || "Nairobi");
  const [location, setLocation] = useState(dealer.location || "");
  const [address, setAddress] = useState(dealer.address || "");
  const [mapsUrl, setMapsUrl] = useState("");
  const [pin, setPin] = useState(
    dealer.lat != null && dealer.lng != null ? { lat: dealer.lat, lng: dealer.lng } : null
  );
  const [hours, setHours] = useState(dealer.hours?.length === 7 ? dealer.hours : defaultWeek());
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState(null);

  function setDay(day, patch) {
    setHours((prev) => prev.map((r) => (r.day === day ? { ...r, ...patch } : r)));
  }

  function setWeekdays(value) {
    setHours((prev) =>
      prev.map((r) =>
        r.day >= 1 && r.day <= 5 ? { ...r, ...value } : r
      )
    );
  }

  async function useMyLocation() {
    setError("");
    if (!navigator.geolocation) {
      setError("This browser cannot share a location. Paste the Google Maps link instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setError(
          err?.code === 1
            ? "Location permission was declined. Paste your Google Maps link instead."
            : "Could not get a fix. Try again standing where the cars are, or paste the Maps link."
        );
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  async function save() {
    setBusy(true);
    setError("");
    setSavedAt(null);
    try {
      const res = await fetch("/api/dealer/business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ county, location, address, mapsUrl, lat: pin?.lat, lng: pin?.lng, hours }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "That did not save.");
        return;
      }
      setSavedAt(new Date());
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const input =
    "w-full rounded-lg border border-white/[0.1] bg-[#141414] px-3 py-2.5 text-[14px] text-text placeholder:text-[var(--text-dim)] focus:border-[var(--accent)] focus:outline-none";

  return (
    <div>
      <h2 className="text-xl font-black text-text tracking-tight">Business details</h2>
      <p className="mt-1.5 text-[13.5px] text-[var(--text-muted)]">
        Save this and it shows on your profile and every car you hold.
      </p>

      <section className="mt-7">
        <div className="flex items-center gap-2">
          <MapPin size={14} className="text-[var(--accent)]" aria-hidden />
          <h3 className="text-[11px] font-black uppercase tracking-widest text-text">
            Exact location
          </h3>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-dim)]">
              Town / area
            </span>
            <input
              className={`${input} mt-1.5`}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Kirinyaga Road"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-dim)]">
              County
            </span>
            <select className={`${input} mt-1.5`} value={county} onChange={(e) => setCounty(e.target.value)}>
              {COUNTIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-3 block">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-dim)]">
            Street address — what a taxi driver reads
          </span>
          <input
            className={`${input} mt-1.5`}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="e.g. Kirinyaga Road, Opposite Nakumatt, Nairobi"
          />
        </label>

        <label className="mt-3 block">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-dim)]">
            Google Maps link to your yard{" "}
            <span className="normal-case font-medium">(optional, most accurate)</span>
          </span>
          <input
            className={`${input} mt-1.5`}
            value={mapsUrl}
            onChange={(e) => setMapsUrl(e.target.value)}
            placeholder="https://maps.app.goo.gl/…"
            inputMode="url"
          />
        </label>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] px-3 py-2 text-[11px] font-black uppercase tracking-widest text-text hover:bg-white/[0.04] disabled:opacity-50"
          >
            {locating ? <Loader2 size={13} className="animate-spin" /> : <Crosshair size={13} />}
            Use my current location
          </button>
          {pin ? (
            <span className="text-[12px] text-[var(--text-muted)]">
              Pin:{" "}
              <span className="font-mono text-text">
                {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
              </span>{" "}
              <a
                href={`https://www.google.com/maps?q=${pin.lat},${pin.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                check it
              </a>
            </span>
          ) : (
            <span className="text-[12px] text-amber-400">No pin yet</span>
          )}
        </div>
      </section>

      <section className="mt-9">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-text">
              Opening hours
            </h3>
            <span className="text-[11px] text-[var(--text-dim)]">East Africa Time</span>
          </div>
          <button
            type="button"
            onClick={() => setWeekdays({ closed: false, open: "09:00", close: "18:00" })}
            className="text-[10.5px] font-black uppercase tracking-widest text-[var(--accent)] hover:underline"
          >
            Mon–Fri 9 to 6
          </button>
        </div>

        <ul className="mt-3 divide-y divide-white/[0.06] rounded-xl border border-white/[0.08]">
          {hours.map((row) => (
            <li key={row.day} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <span className="w-20 shrink-0 text-[12.5px] font-bold text-text">
                {DAYS[row.day].label}
              </span>
              <label className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
                <input
                  type="checkbox"
                  checked={!row.closed}
                  onChange={(e) =>
                    setDay(row.day, {
                      closed: !e.target.checked,
                      open: e.target.checked ? row.open || "09:00" : null,
                      close: e.target.checked ? row.close || "18:00" : null,
                    })
                  }
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
                Open
              </label>
              {row.closed ? (
                <span className="text-[12px] text-[var(--text-dim)]">Closed</span>
              ) : (
                <>
                  <input
                    type="time"
                    value={row.open || ""}
                    onChange={(e) => setDay(row.day, { open: e.target.value })}
                    className="rounded-md border border-white/[0.1] bg-[#141414] px-2 py-1.5 text-[12.5px] text-text focus:border-[var(--accent)] focus:outline-none"
                  />
                  <span className="text-[var(--text-dim)]">to</span>
                  <input
                    type="time"
                    value={row.close || ""}
                    onChange={(e) => setDay(row.day, { close: e.target.value })}
                    className="rounded-md border border-white/[0.1] bg-[#141414] px-2 py-1.5 text-[12.5px] text-text focus:border-[var(--accent)] focus:outline-none"
                  />
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      {error ? (
        <p className="mt-5 rounded-lg bg-rose-500/10 px-3.5 py-2.5 text-[13px] font-medium text-rose-300">
          {error}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="btn btn-primary disabled:opacity-50"
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
          Save business details
        </button>
        {savedAt ? (
          <span className="text-[12.5px] font-bold text-[var(--accent)]">Saved just now</span>
        ) : null}
      </div>
    </div>
  );
}
