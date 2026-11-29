"use client";

/**
 * Popular estimates as a single row of small pills — quick taps, not a
 * second wall of cards competing with the results.
 */
export default function DutyPopularChips({ vehicles = [], activeId = null, onSelect, disabled = false }) {
  if (!vehicles.length) return null;

  return (
    <div className="flex flex-wrap gap-1.5" aria-label="Popular estimates">
      {vehicles.map((vehicle) => {
        const isActive = activeId === vehicle.id;
        return (
          <button
            key={vehicle.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect?.(vehicle)}
            aria-pressed={isActive}
            className={`px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors disabled:opacity-50 ${
              isActive
                ? "border-[var(--accent)] bg-accent text-white"
                : "border-border bg-surface text-secondary hover:border-strong"
            }`}
          >
            {vehicle.label}
          </button>
        );
      })}
    </div>
  );
}
