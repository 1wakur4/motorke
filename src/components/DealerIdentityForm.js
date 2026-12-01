"use client";

// src/components/DealerIdentityForm.js
// Who the business is, as a buyer meets it: a logo, a banner, a name, the kind
// of yard it is, and the ways to reach it. The verifiable half (pin and hours)
// lives in BusinessHoursForm below it, because that is what the badge is made
// of and it should read as the harder, separate step.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Check, Image as ImageIcon, Upload, Star } from "lucide-react";

const input =
  "w-full rounded-lg border border-white/[0.1] bg-[#141414] px-3 py-2.5 text-[14px] text-text placeholder:text-[var(--text-dim)] focus:border-[var(--accent)] focus:outline-none";
const labelCls = "text-[11px] font-bold uppercase tracking-wider text-[var(--text-dim)]";

export default function DealerIdentityForm({ dealer }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: dealer.name || "",
    type: dealer.type || "DEALERSHIP",
    description: dealer.description || "",
    phone: dealer.phone || "",
    whatsapp: dealer.whatsapp || "",
    email: dealer.email || "",
    responseTime: dealer.responseTime || "",
    website: dealer.website || "",
    instagramUrl: dealer.instagramUrl || "",
    facebookUrl: dealer.facebookUrl || "",
    tiktokUrl: dealer.tiktokUrl || "",
  });
  const [logoUrl, setLogoUrl] = useState(dealer.logoUrl || "");
  const [bannerUrl, setBannerUrl] = useState(dealer.bannerUrl || "");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(null);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState(null);
  const logoInput = useRef(null);
  const bannerInput = useRef(null);

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  async function upload(kind, file) {
    if (!file) return;
    setUploading(kind);
    setError("");
    const fd = new FormData();
    fd.append("kind", kind);
    fd.append("file", file);
    try {
      const res = await fetch("/api/dealer/branding", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || `Could not upload the ${kind}.`);
        return;
      }
      // An old shop image is now unreferenced; the listing cleanup cron does not
      // scan branding/, so replace-in-place is the only garbage collection.
      (kind === "logo" ? setLogoUrl : setBannerUrl)(data.url);
      router.refresh();
    } catch {
      setError(`Could not upload the ${kind}. Check the connection and try again.`);
    } finally {
      setUploading(null);
    }
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSavedAt(null);
    try {
      const res = await fetch("/api/dealer/business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "identity", ...form, logoUrl, bannerUrl }),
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

  return (
    <form onSubmit={save}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-black text-text tracking-tight">Your dealership</h2>
        <button
          type="submit"
          disabled={busy}
          className="btn btn-primary disabled:opacity-50"
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
          Save details
        </button>
      </div>
      <p className="mt-1.5 text-[13.5px] text-[var(--text-muted)]">
        This is what a buyer sees before they decide to drive to you.
      </p>

      {/* Images first: a profile with a logo and a banner reads as a shop, and
          the empty grey boxes make the rest of the form feel optional. */}
      <div className="mt-6 grid gap-4 sm:grid-cols-[128px_1fr]">
        <div>
          <span className={labelCls}>Logo</span>
          <button
            type="button"
            onClick={() => logoInput.current?.click()}
            disabled={uploading === "logo"}
            className="mt-1.5 flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-white/[0.1] bg-[#141414] hover:border-[var(--accent)] disabled:opacity-60"
          >
            {uploading === "logo" ? (
              <Loader2 size={20} className="animate-spin text-[var(--text-dim)]" />
            ) : logoUrl ? (
              <img src={logoUrl} alt="" className="h-full w-full object-contain p-2" />
            ) : (
              <ImageIcon size={22} className="text-[var(--text-dim)]" />
            )}
          </button>
          <input
            ref={logoInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => upload("logo", e.target.files?.[0])}
          />
        </div>

        <div>
          <span className={labelCls}>Banner — shown across the top of your profile</span>
          <button
            type="button"
            onClick={() => bannerInput.current?.click()}
            disabled={uploading === "banner"}
            className="mt-1.5 flex h-[104px] w-full items-center justify-center overflow-hidden rounded-xl border border-white/[0.1] bg-[#141414] hover:border-[var(--accent)] disabled:opacity-60"
          >
            {uploading === "banner" ? (
              <Loader2 size={20} className="animate-spin text-[var(--text-dim)]" />
            ) : bannerUrl ? (
              <img src={bannerUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="inline-flex items-center gap-2 text-[12.5px] text-[var(--text-dim)]">
                <Upload size={14} /> Add a banner photo of your yard
              </span>
            )}
          </button>
          <input
            ref={bannerInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => upload("banner", e.target.files?.[0])}
          />
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className={labelCls}>Business name</span>
          <input className={`${input} mt-1.5`} value={form.name} onChange={set("name")} required />
        </label>

        <label className="block">
          <span className={labelCls}>Selling as</span>
          <select className={`${input} mt-1.5`} value={form.type} onChange={set("type")}>
            <option value="DEALERSHIP">Dealership — stock in my own yard</option>
            <option value="BROKER">Broker — cars held by others</option>
          </select>
        </label>

        <label className="block">
          <span className={labelCls}>Typical response time</span>
          <input
            className={`${input} mt-1.5`}
            value={form.responseTime}
            onChange={set("responseTime")}
            placeholder="e.g. within 1 hour"
          />
        </label>

        <label className="block">
          <span className={labelCls}>Business phone</span>
          <input className={`${input} mt-1.5`} value={form.phone} onChange={set("phone")} placeholder="07xx xxx xxx" />
        </label>

        <label className="block">
          <span className={labelCls}>WhatsApp</span>
          <input className={`${input} mt-1.5`} value={form.whatsapp} onChange={set("whatsapp")} placeholder="2547xx xxx xxx" />
        </label>

        <label className="block sm:col-span-2">
          <span className={labelCls}>Business email</span>
          <input className={`${input} mt-1.5`} value={form.email} onChange={set("email")} placeholder="sales@youryard.co.ke" />
        </label>

        <label className="block sm:col-span-2">
          <span className={labelCls}>About the yard — what a buyer should know</span>
          <textarea
            className={`${input} mt-1.5 min-h-[96px] resize-y`}
            value={form.description}
            onChange={set("description")}
            placeholder="e.g. 12 years on Kirinyaga Road. Every car comes with a completed inspection report and we handle change of ownership."
          />
        </label>

        <label className="block">
          <span className={labelCls}>Website</span>
          <input className={`${input} mt-1.5`} value={form.website} onChange={set("website")} placeholder="youryard.co.ke" />
        </label>

        <label className="block">
          <span className={labelCls}>Instagram</span>
          <input className={`${input} mt-1.5`} value={form.instagramUrl} onChange={set("instagramUrl")} placeholder="instagram.com/youryard" />
        </label>

        <label className="block">
          <span className={labelCls}>Facebook</span>
          <input className={`${input} mt-1.5`} value={form.facebookUrl} onChange={set("facebookUrl")} placeholder="facebook.com/youryard" />
        </label>

        <label className="block">
          <span className={labelCls}>TikTok</span>
          <input className={`${input} mt-1.5`} value={form.tiktokUrl} onChange={set("tiktokUrl")} placeholder="tiktok.com/@youryard" />
        </label>
      </div>

      {error ? (
        <p className="mt-5 rounded-lg bg-rose-500/10 px-3.5 py-2.5 text-[13px] font-medium text-rose-300">{error}</p>
      ) : null}

      {savedAt ? (
        <p className="mt-4 inline-flex items-center gap-2 text-[12.5px] font-bold text-[var(--accent)]">
          <Star size={13} /> Saved just now
        </p>
      ) : null}
    </form>
  );
}
