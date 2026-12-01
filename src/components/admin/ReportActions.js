"use client";

// src/components/admin/ReportActions.js
// The three moves that matter on a report, in the order an admin usually wants
// them. "Suspend seller" is styled as the heavy one because it takes every live
// listing that seller has off the site, not just this one.
//
// The reason select is not decoration: whatever is picked here becomes the
// sentence the seller is emailed and the sentence the public take-down notice
// shows. An unexplained take-down is the thing buyers never forgive.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Check, EyeOff, UserX } from "lucide-react";
import { REMOVAL_CODES } from "@/lib/removal-codes";

export default function ReportActions({ reportId, sellerId, defaultCode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(null);
  const [done, setDone] = useState(false);
  const [code, setCode] = useState(defaultCode || "POLICY_OTHER");

  async function act(action) {
    setBusy(action);
    try {
      const res = await fetch(`/api/admin/reports/${reportId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, code }),
      });
      if (res.ok) {
        setDone(true);
        router.refresh();
      } else {
        const data = await res.json().catch(() => ({}));
        window.alert(data?.error || "That did not go through.");
      }
    } finally {
      setBusy(null);
    }
  }

  if (done) {
    return (
      <p className="mt-2 text-[11px] font-bold uppercase tracking-widest text-[var(--accent)]">
        Handled
      </p>
    );
  }

  const base =
    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[10px] font-black uppercase tracking-widest transition-colors disabled:opacity-50";

  return (
    <div className="mt-3 border-t border-white/[0.06] pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-dim)]">
          Rule broken
        </span>
        <select
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="rounded-lg border border-white/[0.1] bg-[#141414] px-2.5 py-1.5 text-[12px] text-text focus:border-[var(--accent)] focus:outline-none"
        >
          {REMOVAL_CODES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => act("TAKE_DOWN")}
          disabled={Boolean(busy)}
          className={`${base} bg-amber-500/10 border border-amber-500/30 text-amber-300 hover:bg-amber-500/20`}
        >
          {busy === "TAKE_DOWN" ? <Loader2 size={12} className="animate-spin" /> : <EyeOff size={12} />}
          Take listing down
        </button>

        {sellerId ? (
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  "Suspend this seller? All their live listings come off the site and their sessions are killed."
                )
              ) {
                act("SUSPEND_SELLER");
              }
            }}
            disabled={Boolean(busy)}
            className={`${base} bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20`}
          >
            {busy === "SUSPEND_SELLER" ? <Loader2 size={12} className="animate-spin" /> : <UserX size={12} />}
            Suspend seller
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => act("DISMISS")}
          disabled={Boolean(busy)}
          className={`${base} border border-white/[0.1] text-[var(--text-muted)] hover:text-text`}
        >
          {busy === "DISMISS" ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
          Not a problem
        </button>
      </div>
    </div>
  );
}
