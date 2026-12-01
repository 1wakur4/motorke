"use client";

// src/components/detail/ReportListingDialog.js
// "Report this listing" — the buyer's side of active moderation. It is a text
// link, not a button: a listing should not advertise that it might be fake,
// and the people who need this link are looking for it already.
import { useEffect, useRef, useState } from "react";
import { Flag, X, ShieldAlert, CheckCircle2 } from "lucide-react";

const REASONS = [
  { value: "SCAM", label: "I think this is a scam" },
  { value: "STOLEN_PHOTOS", label: "Photos are from another site" },
  { value: "FAKE_LISTING", label: "The car does not exist" },
  { value: "SELLER_UNRESPONSIVE", label: "Seller stopped replying after payment talk" },
  { value: "PROHIBITED_ITEM", label: "Prohibited or unsafe to sell" },
  { value: "ALREADY_SOLD", label: "Already sold / still listed" },
  { value: "OTHER", label: "Something else" },
];

export default function ReportListingDialog({ carId, carTitle }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("idle"); // idle | sending | done | error
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    // Focus the first reason so the dialog is usable from the keyboard.
    panelRef.current?.querySelector("select")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  async function submit(e) {
    e.preventDefault();
    if (!reason) return;
    setStatus("sending");
    try {
      const res = await fetch(`/api/cars/${carId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, details, contactEmail: email, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Could not send.");
      setStatus("done");
      setMessage(data?.message || "Reported.");
    } catch (err) {
      setStatus("error");
      setMessage(err.message || "Could not send.");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => { setOpen(true); setStatus("idle"); setMessage(""); }}
        className="text-[12.5px] text-[var(--text-muted)] underline decoration-dotted underline-offset-2 transition-colors hover:text-text"
      >
        Report this listing
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setOpen(false)}
          role="presentation"
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Report this listing"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-2xl border border-border bg-surface p-5 sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 className="flex items-center gap-2 text-[16px] font-bold text-text">
                <ShieldAlert className="h-4 w-4 text-[var(--accent)]" aria-hidden />
                Report this listing
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="-mr-1 -mt-1 p-1 text-[var(--text-muted)] hover:text-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-[12.5px] leading-snug text-[var(--text-muted)]">
              {carTitle ? <span className="font-medium text-text">{carTitle}. </span> : null}
              Reports go to the BIDGARI team, not to the seller.
            </p>

            {status === "done" ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-lg bg-emerald-50 px-4 py-3.5 text-[13px] leading-relaxed text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{message}</span>
              </div>
            ) : (
              <form onSubmit={submit} className="mt-4 space-y-3.5">
                <label className="block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                    What is wrong with it?
                  </span>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-[14px] text-text focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="" disabled>
                      Choose one
                    </option>
                    {REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                    Anything we should know? <span className="normal-case">(optional)</span>
                  </span>
                  <textarea
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    rows={3}
                    maxLength={2000}
                    placeholder="e.g. They asked me to pay a deposit before viewing."
                    className="mt-1.5 w-full resize-none rounded-lg border border-border bg-surface px-3 py-2.5 text-[14px] text-text placeholder:text-[var(--text-dim)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                    Email for the outcome <span className="normal-case">(optional)</span>
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-[14px] text-text focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>

                {/* Honeypot: bots fill it, people never see it. */}
                <input
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  aria-hidden="true"
                  className="hidden"
                />

                {status === "error" ? (
                  <p className="rounded-md bg-red-50 px-3 py-2 text-[12.5px] font-medium text-red-600">{message}</p>
                ) : null}

                <button
                  type="submit"
                  disabled={!reason || status === "sending"}
                  className="btn btn-dark w-full"
                >
                  <Flag className="h-4 w-4" aria-hidden />
                  {status === "sending" ? "Sending…" : "Send report"}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
