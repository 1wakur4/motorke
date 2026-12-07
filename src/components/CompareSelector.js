"use client";
import { useState, useEffect } from "react";
import { useCompare } from "./CompareContext";
import Link from "next/link";
import Image from "next/image";
import { getThumbnailUrl } from "@/lib/image-transform";
import { BOTTOM_BAR_CLASS } from "@/lib/use-bottom-action-bar";

export function CompareBar() {
  const { compareCars, removeFromCompare, clearCompare } = useCompare();
  const [collides, setCollides] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia("(max-width: 1023px)").matches &&
      document.body.classList.contains(BOTTOM_BAR_CLASS)
    );
  });

  // A page-level fixed bottom action bar (car detail / compare / dealer / duty)
  // paints over the floating tray on mobile, so back off while one is visible.
  useEffect(() => {
    const el = document.body;
    const update = () =>
      setCollides(
        window.matchMedia("(max-width: 1023px)").matches &&
          el.classList.contains(BOTTOM_BAR_CLASS)
      );
    update();
    const observer = new MutationObserver(update);
    observer.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  if (compareCars.length === 0 || collides) return null;

  const compareUrl = `/compare?${compareCars.map((c, i) => `${"abc"[i]}=${c.id}`).join("&")}`;

  const handleRemove = (event, carId) => {
    event.preventDefault();
    event.stopPropagation();
    removeFromCompare(carId);
  };

  const handleClear = (event) => {
    event.preventDefault();
    event.stopPropagation();
    clearCompare();
  };

  return (
    <div className="fixed bottom-3 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1rem)] sm:w-[95%] max-w-2xl animate-in fade-in slide-in-from-bottom-6 duration-700" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
      <div className="bg-glass/90 backdrop-blur-3xl border border-border p-2 shadow-2xl flex items-center justify-between gap-3 sm:gap-4 rounded-xl">
        {/* Selected Cars Thumbnails */}
        <div className="hidden sm:flex items-center gap-2 px-2 overflow-x-auto no-scrollbar">
          {compareCars.map((car) => (
            <div key={car.id} className="relative group shrink-0">
              <div className="w-12 h-12 overflow-hidden bg-surface border border-border shadow-lg transition-transform hover:scale-110 rounded-lg">
                {car.image ? (
                  <Image src={getThumbnailUrl(car.image)} alt={car.model} fill className="object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs">🚗</div>
                )}
              </div>
              <button
                type="button"
                onClick={(event) => handleRemove(event, car.id)}
                className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-[#1a1a1a] border border-white/[0.15] rounded-full flex items-center justify-center text-white hover:bg-red-500 transition-all opacity-100 sm:opacity-0 sm:group-hover:opacity-100 shadow-xl"
              >
                <span className="text-[11px] leading-none">×</span>
              </button>
            </div>
          ))}

          {Array.from({ length: 3 - compareCars.length }).map((_, i) => (
            <Link
              key={`empty-${i}`}
              href="/cars"
              className="w-12 h-12 border border-dashed border-border hover:border-accent-glow flex items-center justify-center text-dim hover:text-[var(--accent)] transition-colors rounded-lg"
              title="Add another car"
            >
              <span className="text-xl">+</span>
            </Link>
          ))}
        </div>

        {/* Info + Actions */}
        <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 pr-1 sm:pr-4 w-full sm:w-auto">
          <div className="sm:hidden text-left min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">Compare</p>
            <p className="text-[10px] font-bold text-muted">{compareCars.length}/3 selected</p>
            {compareCars.length >= 3 && (
              <p className="text-[9px] font-semibold text-dim mt-0.5 leading-tight">
                Full — tap × on a thumbnail to remove a car
              </p>
            )}
            <div className="mt-1.5 flex flex-wrap gap-1.5 sm:hidden">
              {compareCars.map((car) => (
                <button
                  key={car.id}
                  type="button"
                  onClick={(event) => handleRemove(event, car.id)}
                  className="inline-flex items-center gap-1 border border-border px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-secondary rounded-lg"
                >
                  <span className="max-w-[72px] truncate">{car.make}</span>
                  <span className="text-dim">×</span>
                </button>
              ))}
              {Array.from({ length: 3 - compareCars.length }).map((_, i) => (
                <Link
                  key={`mobile-empty-${i}`}
                  href="/cars"
                  className="inline-flex items-center justify-center w-7 h-7 border border-dashed border-border text-dim hover:text-[var(--accent)] hover:border-accent-glow rounded-lg"
                  title="Add another car"
                >
                  +
                </Link>
              ))}
            </div>
          </div>

          <div className="hidden sm:block text-right min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">Comparison Tool</p>
            <p className="text-xs font-bold text-muted">{compareCars.length}/3 selected</p>
            {compareCars.length >= 3 && (
              <p className="text-[9px] font-semibold text-dim mt-0.5">
                Full — remove one to add another
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
               type="button"
               onClick={handleClear}
               className="btn btn-neutral btn-sm"
            >
               Clear
            </button>
            <Link 
              href={compareUrl}
              className="btn btn-primary btn-sm"
            >
              Compare
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CompareButton({ car, className = "" }) {
  const { isInCompare, addToCompare, removeFromCompare, isFull } = useCompare();
  const [fullHint, setFullHint] = useState(false);
  const selected = isInCompare(car.id);
  const cantAdd = !selected && isFull;

  useEffect(() => {
    if (!fullHint) return;
    const t = setTimeout(() => setFullHint(false), 5000);
    return () => clearTimeout(t);
  }, [fullHint]);

  const handleToggle = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (selected) {
      removeFromCompare(car.id);
      return;
    }
    if (isFull) {
      setFullHint(true);
      return;
    }
    addToCompare(car);
  };

  return (
    <div className={className}>
    <button
      type="button"
      onClick={handleToggle}
      className={`relative h-11 sm:h-10 w-full sm:w-auto text-[10px] font-bold uppercase tracking-widest transition-all duration-500 overflow-hidden group rounded-xl ${
        selected
          ? "bg-[var(--accent)] text-[var(--on-accent)] px-6"
          : cantAdd
            ? "bg-surface-hover border border-border text-muted px-4"
            : "bg-surface border border-border text-muted hover:text-text hover:border-border px-6 active:scale-95"
      }`}
    >
      <span className="relative z-10 flex items-center justify-center gap-2">
        {selected ? (
          <>
            <span className="text-sm">✓</span>
            <span>Added</span>
          </>
        ) : isFull ? (
          <span>3/3 full</span>
        ) : (
          <>
            <span className="text-lg leading-none">+</span>
            <span>Compare</span>
          </>
        )}
      </span>
      {!selected && !isFull && (
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-accent-wash to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
      )}
    </button>
    {fullHint && (
      <p className="mt-1.5 text-[10px] font-semibold text-muted leading-snug max-w-[220px]">
        Compare is full. Remove a car from the bar at the bottom, then add this one.
      </p>
    )}
    </div>
  );
}
