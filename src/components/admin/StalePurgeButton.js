"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Hard-deletes the passed stale listing IDs via /api/admin/cars/purge.
// Two-step confirm: deletion is permanent (photos + rows). The server still
// re-checks each id and refuses anything with leads or recently changed cars.
export default function StalePurgeButton({ ids = [] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (ids.length === 0) return null;

  async function purgeAll() {
    if (
      !confirm(
        `Delete ${ids.length} stale listing${ids.length > 1 ? "s" : ""} for good? ` +
          "Their rows and photos are removed permanently. Listings with leads are never touched."
      )
    )
      return;
    if (!confirm("This cannot be undone. Purge anyway?")) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/cars/purge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        alert(`Purged ${data.purged ?? 0} listing(s)${data.skipped ? `, skipped ${data.skipped}` : ""}.`);
        router.refresh();
      } else {
        alert(data.error || "Purge failed");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={purgeAll}
      disabled={busy}
      className="rounded-md bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 transition-colors disabled:opacity-50"
    >
      {busy ? "Deleting…" : `Delete ${ids.length} for good`}
    </button>
  );
}
