"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Loader2, XCircle, RotateCcw } from "lucide-react";

export default function MyListingRowActions({ carId, available = true }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function setAvailability(toAvailable) {
    const verb = toAvailable ? "Re-list this car as available?" : "Mark this car as sold?";
    if (!confirm(verb)) return;
    setBusy(true);
    try {
      const res = await fetch("/api/my-cars", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: carId, available: toAvailable }),
      });
      if (res.ok) router.refresh();
      else alert("Something went wrong — try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm("Remove this listing? This cannot be undone.")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/my-cars?id=${carId}`, { method: "DELETE" });
      if (res.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      {available ? (
        <button
          onClick={() => setAvailability(false)}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-widest text-amber-400 hover:bg-amber-500/10 border border-transparent hover:border-amber-500/20 disabled:opacity-50"
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <XCircle size={13} />} Sold
        </button>
      ) : (
        <button
          onClick={() => setAvailability(true)}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-widest text-emerald-400 hover:bg-emerald-500/10 border border-transparent hover:border-emerald-500/20 disabled:opacity-50"
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />} Re-list
        </button>
      )}
      <button
        onClick={remove}
        disabled={busy}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-widest text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 disabled:opacity-50"
      >
        <Trash2 size={13} /> Remove
      </button>
    </div>
  );
}
