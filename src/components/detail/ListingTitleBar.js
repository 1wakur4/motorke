"use client";

// src/components/detail/ListingTitleBar.js
// C&B's opening: the car's name as one line, its one-line spec summary under
// it, and the only two page-level actions on the right — Watch and Share.
// Price deliberately does not live here: it belongs to the summary strip under
// the gallery, next to the one action we actually want a buyer to take.
import { useEffect, useState } from "react";
import { Heart, Share2 } from "lucide-react";
import { useRouter } from "next/navigation";

export default function ListingTitleBar({
  carId,
  heading,
  specLine,
  soldGrace = false,
  initiallySaved = false,
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initiallySaved);
  const [saving, setSaving] = useState(false);
  const [shared, setShared] = useState(false);

  // The button must open in the buyer's real state, otherwise a car already on
  // their watchlist reads "Watch" and the first click looks like it did nothing.
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/saved/${carId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && typeof data?.saved === "boolean") setSaved(data.saved);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [carId]);

  async function toggleWatch() {
    if (saving) return;
    const next = !saved;
    // Optimistic flip, and no gate on the client session: it is null until
    // /api/auth/me resolves, so an early click would bounce a signed-in buyer.
    // A 401 from the API is the authoritative signal instead.
    setSaving(true);
    setSaved(next);
    try {
      const res = await fetch(`/api/saved/${carId}`, { method: next ? "POST" : "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error("save failed");
      setSaved(typeof data.saved === "boolean" ? data.saved : next);
    } catch (err) {
      setSaved(saved);
      if (err?.status === 401 || String(err?.message).includes("401")) {
        router.push(`/login?next=${encodeURIComponent(`/cars/${carId}`)}`);
      }
    } finally {
      setSaving(false);
    }
  }

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: heading, url });
        return;
      } catch {
        /* user cancelled or the sheet is unavailable — fall through to copy */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShared(true);
      setTimeout(() => setShared(false), 2000);
    } catch {
      /* clipboard blocked: nothing useful to do, leave the button inert */
    }
  }

  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-[22px] font-bold leading-[1.15] tracking-[-0.02em] text-text sm:text-[26px] lg:text-[30px]">
          {soldGrace ? <span className="text-[var(--text-muted)]">SOLD — </span> : null}
          {heading}
        </h1>
        {specLine ? (
          <p className="mt-1.5 text-[13px] leading-snug text-[var(--text-muted)] sm:text-[14px]">{specLine}</p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={toggleWatch}
          aria-pressed={saved}
          aria-busy={saving}
          className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 text-[13px] font-semibold transition-colors ${
            saved
              ? "border-[var(--accent)] bg-accent-wash text-[var(--accent)]"
              : "border-border bg-surface text-[var(--text-secondary)] hover:bg-surface-hover hover:text-text"
          }`}
        >
          <Heart className="h-4 w-4" strokeWidth={2} fill={saved ? "currentColor" : "none"} aria-hidden />
          <span className="hidden sm:inline">{saved ? "Watching" : "Watch"}</span>
        </button>

        <button
          type="button"
          onClick={share}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-[13px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-surface-hover hover:text-text"
        >
          <Share2 className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{shared ? "Link copied" : "Share"}</span>
        </button>
      </div>
    </header>
  );
}
