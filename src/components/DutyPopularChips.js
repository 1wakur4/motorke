"use client";

/**
 * Popular estimates as a single row of small pills — quick taps, not a
 * second wall of cards competing with the results.
 */
export default function DutyPopularChips({ vehicles = [], activeId = null, onSelect, disabled = false }) {
  if (!vehicles.length) return null;

  return (
    <>
      {vehicles.map((vehicle) => {
        const isActive = activeId === vehicle.id;
        return (
          <button
            key={vehicle.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect?.(vehicle)}
            aria-pressed={isActive}
            className="duty-pill"
          >
            {vehicle.label}
          </button>
        );
      })}
    </>
  );
}
