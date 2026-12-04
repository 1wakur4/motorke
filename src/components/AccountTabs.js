"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Settings, Bookmark, MessageSquare, History, Phone, ShieldCheck, Clock, MapPin, Eye, EyeOff, Globe, GlobeOff, CarFront, Loader2 } from "lucide-react";
import { formatCarPrice, whatsappLink } from "@/lib/utils";
import { PHONE_COUNTRY_CODE_HELPER, PHONE_PLACEHOLDER_INTERNATIONAL, telHrefFromMsisdn } from "@/lib/phone-hints";
import { PUBLIC_SUPPORT_WHATSAPP, PUBLIC_SUPPORT_PHONE } from "@/lib/site-contact";
import { clsx } from "clsx";
import BuyerLocationSettings from "./BuyerLocationSettings";
import CarCard from "./CarCard";
import { carListingPath } from "@/lib/car-listing-url";
import { RECENT_COOKIE_KEY, readRecentCarsFromStorage, readJsonCookie } from "@/lib/personalization";
import ProfileCompletenessPanel from "./ProfileCompletenessPanel";
import PhoneVerificationControl from "./PhoneVerificationControl";
import ProfileVerificationCard from "./ProfileVerificationCard";
import { suggestHandle } from "@/lib/handle";
import { PHONE_VERIFICATION_ENABLED } from "@/lib/feature-flags";


const fmtDate = (iso) => new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });

const sanitizeHandleInput = (v) =>
  v.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-{2,}/g, "-").replace(/^-+/, "").slice(0, 24);

export default function AccountTabs({ tab: init, user, savedCars, enquiries }) {
  const [tab, setTab] = useState(init || "profile");
  const [saved, setSaved] = useState(savedCars);
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  // The email is shown masked — it is the login, not editable here, and should
  // not sit in plaintext on a shared screen. The real value is re-attached on
  // save whenever the field was left untouched.
  const emailMasked = String(user.email || "").replace(/^(.).+(@.+)$/, (_m, a, b) => a + "•••••" + b);
  const [emailShown, setEmailShown] = useState(false);
  const [phone, setPhone] = useState(user.phone || "");
  const [handle, setHandle] = useState(user.handle || "");
  const [bio, setBio] = useState(user.bio || "");
  const [whatsapp, setWhatsapp] = useState(user.whatsapp || "");
  const [locationLabel, setLocationLabel] = useState(user.locationLabel || "");
  const [publicProfile, setPublicProfile] = useState(user.publicProfile !== false);
  const [profErr, setProfErr] = useState("");
  const [profMsg, setProfMsg] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [recent, setRecent] = useState([]);
  const [listings, setListings] = useState(null);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  useEffect(() => {
    try {
      const localRecent = readRecentCarsFromStorage();
      if (Array.isArray(localRecent) && localRecent.length > 0) {
        setRecent(localRecent);
        return;
      }
      const cookieRecent = readJsonCookie(RECENT_COOKIE_KEY, []);
      if (Array.isArray(cookieRecent)) {
        setRecent(cookieRecent);
      }
    } catch {}
  }, []);

  const tabs = [
    { id: "profile", label: "Profile Settings", icon: <Settings size={14} /> },
    { id: "saved", label: `Watchlist (${saved.length})`, icon: <Bookmark size={14} /> },
    { id: "enquiries", label: `Enquiries (${enquiries.length})`, icon: <MessageSquare size={14} /> },
    { id: "listings", label: `My listings${listings === null ? "" : ` (${listings.length})`}`, icon: <CarFront size={14} /> },
    { id: "recent", label: "Browsing History", icon: <History size={14} /> },
  ];

  // Selling is a first-class half of a normal account, not a separate portal:
  // the same login buys and lists. /api/my-cars already scopes rows to this
  // user's dealer mirror, and works unchanged for a dealer account.
  useEffect(() => {
    let active = true;
    fetch("/api/my-cars", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { listings: [] }))
      .then((d) => active && setListings(Array.isArray(d?.listings) ? d.listings : []))
      .catch(() => active && setListings([]));
    return () => { active = false; };
  }, []);

  async function saveProfile(e) {
    e.preventDefault();
    setProfErr("");
    const res = await fetch("/api/account/profile", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name, email: emailShown ? email : user.email, phone,
        handle: handle.trim() || null,
        bio: bio.trim() || null,
        whatsapp: whatsapp.trim() || null,
        locationLabel: locationLabel.trim() || null,
        publicProfile,
      }),
    });
    if (res.ok) {
      setProfMsg("success");
    } else {
      const data = await res.json().catch(() => ({}));
      setProfErr(data.error || "Could not save profile.");
      setProfMsg("error");
    }
    setTimeout(() => { setProfMsg(""); setProfErr(""); }, 5000);
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwErr(""); setPwMsg("");
    const fd = new FormData(e.target);
    const cur = fd.get("current"), np = fd.get("new"), cf = fd.get("confirm");
    if (np !== cf) { setPwErr("Passwords don't match."); return; }
    if (np.length < 8) { setPwErr("Must be at least 8 characters."); return; }
    const res = await fetch("/api/profile/password", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current: cur, newPassword: np, confirm: cf }),
    });
    if (res.ok) { setPwMsg("success"); e.target.reset(); setTimeout(() => setPwMsg(""), 3000); }
    else setPwErr("Current password is incorrect.");
  }

  async function unsave(carId) {
    await fetch(`/api/saved/${carId}`, { method: "DELETE" });
    setSaved(prev => prev.filter(c => c.id !== carId));
  }

  const inputCls = "w-full bg-surface-hover border border-border focus:border-[var(--accent)] focus:ring-1 focus:ring-accent-glow rounded-2xl py-2.5 px-4 text-sm font-medium text-text outline-none transition-colors placeholder:text-dim";
  const labelCls = "text-xs font-bold uppercase tracking-wider text-muted mb-1.5 block";
  const buyerProfileItems = [
    { label: "Profile photo", done: Boolean(user.avatarUrl) },
    { label: "Full name", done: Boolean(name?.trim()) },
    { label: "Email", done: Boolean(user.email?.trim()) },
    { label: "Handle", done: Boolean(handle?.trim()) },
    { label: "Location", done: Number.isFinite(user.lat) && Number.isFinite(user.lng) },
    { label: "Watchlist started", done: saved.length > 0 },
  ];
  const buyerMissingFieldIds = [];
  if (!name?.trim()) buyerMissingFieldIds.push("buyer-name-input");
  if (!(Number.isFinite(user.lat) && Number.isFinite(user.lng))) buyerMissingFieldIds.push("buyer-location-settings");

  return (
    <div className="flex flex-col h-full bg-surface">
      {/* Tab bar — sticks to the top while long tabs scroll (TikTok-style) */}
      <div className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80 rounded-t-xl px-6 pt-0 overflow-x-auto">
        <div className="flex items-center gap-6 min-w-max">
          {tabs.map(({ id, label, icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={clsx(
                "flex items-center gap-2 py-4 text-[13px] font-bold tracking-tight transition-all border-b-2",
                tab === id
                  ? "text-text border-b-2 border-[var(--accent)]"
                  : "text-muted hover:text-secondary border-b-2 border-transparent"
              )}
            >
              {icon} {label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-6 sm:p-8">
        {/* ── PROFILE ── */}
        {tab === "profile" && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-black text-text tracking-tight flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-2xl bg-[var(--accent)]" /> General Details
                </h2>
                <p className="text-sm font-medium text-muted mt-1 mb-8">Ensure your contact details are accurate so sellers can reach you.</p>
              </div>
              <ProfileCompletenessPanel
                title="Buyer profile completeness"
                items={buyerProfileItems}
                missingFieldIds={buyerMissingFieldIds}
              />
              {!user.avatarUrl && (
                <p className="text-[11px] font-semibold text-muted -mt-2">
                  Add your photo from the account header for a complete profile.
                </p>
              )}

              {profMsg === "success" && <Alert type="success">Profile saved.</Alert>}
              {profErr && <Alert type="error">{profErr}</Alert>}

              <form onSubmit={saveProfile} className="space-y-6">
                <div>
                  <label className={labelCls}>Full Legal Name</label>
                  <input
                    id="buyer-name-input"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    required
                    className={inputCls}
                    placeholder="e.g. John Doe"
                  />
                </div>
                <div>
                  <label className={labelCls}>Profile handle</label>
                  <div className="flex">
                    <span className="inline-flex items-center px-3 rounded-l-2xl border border-r-0 border-border bg-surface-hover text-muted text-sm font-bold">@</span>
                    <input
                      value={handle}
                      onChange={e => setHandle(sanitizeHandleInput(e.target.value))}
                      onBlur={() => !handle && setHandle(suggestHandle(name) || "")}
                      maxLength={24}
                      className={clsx(inputCls, "rounded-l-none")}
                      placeholder="johndoe"
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] font-medium text-muted">
                    Your public address: bidgari.com/u/{handle || "johndoe"}
                  </p>
                </div>
                <div>
                  <label className={labelCls}>Short bio</label>
                  <textarea
                    value={bio}
                    onChange={e => setBio(e.target.value.slice(0, 280))}
                    rows={3}
                    className={clsx(inputCls, "resize-none")}
                    placeholder="e.g. Nairobi. Looking for a clean Prado. Happily selling my old one."
                  />
                  <p className="mt-1 text-right text-[10px] font-bold text-dim">{bio.length}/280</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>WhatsApp (optional)</label>
                    <input
                      value={whatsapp}
                      onChange={e => setWhatsapp(e.target.value)}
                      type="tel"
                      inputMode="tel"
                      placeholder="+254 7xx xxx xxx"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Location label (optional)</label>
                    <input
                      value={locationLabel}
                      onChange={e => setLocationLabel(e.target.value)}
                      maxLength={60}
                      placeholder="e.g. Nairobi, Westlands"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <label className={labelCls}>Primary Email</label>
                  <div className="flex items-center gap-2">
                    <input
                      value={emailShown ? email : emailMasked}
                      onChange={e => { setEmailShown(true); setEmail(e.target.value); }}
                      type={emailShown ? "email" : "text"}
                      readOnly={!emailShown}
                      className={clsx(inputCls, "bg-surface-overlay text-dim cursor-default")}
                    />
                    <button type="button" onClick={() => setEmailShown(v => !v)} className="text-[11px] font-bold text-[var(--accent)] hover:text-[var(--accent-hover)] shrink-0">
                      {emailShown ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Contact phone</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder={PHONE_PLACEHOLDER_INTERNATIONAL}
                    className={inputCls}
                  />
                  <p className="mt-1.5 text-[10px] font-medium text-muted">{PHONE_COUNTRY_CODE_HELPER}</p>
                  {PHONE_VERIFICATION_ENABLED ? (
                    <div className="mt-2">
                      <PhoneVerificationControl phone={phone} />
                    </div>
                  ) : null}
                </div>
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={publicProfile}
                    onChange={e => setPublicProfile(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)]"
                  />
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-muted">
                    {publicProfile ? <Globe size={14} className="text-[var(--accent)]" /> : <GlobeOff size={14} />}
                    Show my public profile page
                  </span>
                </label>
                <button type="submit" className="btn btn-dark btn-sm">
                  Save Changes
                </button>
              </form>

              <ProfileVerificationCard
                status={user.verificationStatus}
                rejectionReason={user.verificationRejectionReason}
                handle={handle}
                publicProfile={publicProfile}
              />
            </div>

            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-black text-text tracking-tight flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-2xl bg-rose-500" /> Security Access
                </h2>
                <p className="text-sm font-medium text-muted mt-1 mb-8">Maintain healthy security hygiene by rotating passwords periodically.</p>
              </div>

              {pwMsg === "success" && <Alert type="success">Security vault updated.</Alert>}
              {pwErr && <Alert type="error">{pwErr}</Alert>}

              <form onSubmit={changePassword} className="space-y-6">
                <div>
                  <label className={labelCls}>Current Password</label>
                  <div className="relative group">
                    <input name="current" type={showCurrent ? "text" : "password"} required className={inputCls} placeholder="••••••••" />
                    <button type="button" onClick={() => setShowCurrent(!showCurrent)} className="absolute right-4 top-1/2 -translate-y-1/2 text-dim hover:text-muted transition-colors">
                      {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>New Password</label>
                    <div className="relative group">
                      <input name="new" type={showNew ? "text" : "password"} required minLength={8} className={inputCls} placeholder="••••••••" />
                      <button type="button" onClick={() => setShowNew(!showNew)} className="absolute right-4 top-1/2 -translate-y-1/2 text-dim hover:text-muted transition-colors">
                        {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Verify Password</label>
                    <input name="confirm" type={showNew ? "text" : "password"} required minLength={8} className={inputCls} placeholder="••••••••" />
                  </div>
                </div>
                <button type="submit" className="btn btn-danger btn-sm">
                  Update Password
                </button>
              </form>
            </div>

            {/* Location Settings */}
            <div id="buyer-location-settings" className="lg:col-span-2 border-t border-border pt-8">
              <BuyerLocationSettings initialLat={user.lat} initialLng={user.lng} />
            </div>
            </div>
          </div>
        )}

        {/* ── SAVED CARS ── */}
        {tab === "saved" && (
          saved.length === 0
            ? <Empty icon={<Bookmark size={32} className="text-amber-500" />} title="No Watchlist Assets" desc="You haven't bookmarked any listings yet. When you find an interesting unit, save it to track price changes." href="/cars" cta="Explore Inventory Drop" />
            : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {saved.map(car => (
                  <div key={car.id} className="relative flex flex-col h-full">
                    <CarCard 
                      car={car} 
                      onRemove={unsave}
                    />
                    <div className="mt-4 px-2">
                       <span className="text-[11px] font-black uppercase tracking-widest text-dim">Tracked {fmtDate(car.savedAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )
        )}

        {/* ── ENQUIRIES ── */}
        {tab === "enquiries" && (
          enquiries.length === 0
            ? <Empty icon={<MessageSquare size={32} className="text-[var(--accent)]" />} title="No Messages Yet" desc="Messages and enquiries you send through BIDGARI will appear here." href="/cars" cta="Browse Cars" />
            : (
              <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {enquiries.map(e => (
                  <div key={e.id} className="bg-surface border border-border rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row gap-6 shadow-sm group hover:border-[var(--accent-dim)] transition-colors">
                    <div className="w-14 h-14 rounded-2xl bg-accent-wash border border-[var(--accent-dim)] flex items-center justify-center font-black text-xl text-[var(--accent)] shrink-0">
                      {e.dealer?.name?.[0] || "B"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                        <div>
                          <h3 className="font-black text-text text-lg tracking-tight leading-tight">{e.dealer?.name || "BIDGARI"}</h3>
                          <Link href={carListingPath(e.car)} className="text-xs font-bold text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors line-clamp-1 block mt-1">
                            Regarding:{" "}
                            <span className="font-sans font-semibold text-[var(--accent)]">
                              {e.car.year} {e.car.make} {e.car.model}
                            </span>{" "}
                            — {formatCarPrice(e.car.price)}
                          </Link>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={clsx(
                            "px-3 py-1 rounded-2xl text-[11px] font-black uppercase tracking-widest border",
                            e.channel === "whatsapp" ? "bg-emerald-50 text-[var(--accent)] border-emerald-100" : "bg-surface-hover text-muted border-border"
                          )}>
                            {e.channel === "whatsapp" ? "WhatsApp Sent" : "Form Sent"}
                          </span>
                          <span className="text-[11px] font-black uppercase tracking-widest text-dim flex items-center gap-1.5"><Clock size={12}/> {fmtDate(e.createdAt)}</span>
                        </div>
                      </div>
                      
                      {e.message && (
                        <div className="bg-surface-hover rounded-2xl p-5 mb-5 border border-border">
                          <p className="text-sm font-medium text-muted">"{e.message}"</p>
                        </div>
                      )}
                      
                      <div className="flex flex-wrap gap-2">
                        {(() => {
                          // Follow-up goes to the seller of this car, not the
                          // BIDGARI office, whenever their row has a number.
                          const sellerTel = e.dealer?.phone || PUBLIC_SUPPORT_PHONE;
                          const sellerWa = e.dealer?.whatsapp || e.dealer?.phone || PUBLIC_SUPPORT_WHATSAPP;
                          const sellerName = e.dealer?.phone || e.dealer?.whatsapp ? e.dealer.name : "BIDGARI";
                          return (
                            <>
                              {sellerTel && telHrefFromMsisdn(sellerTel) ? (
                                <a href={telHrefFromMsisdn(sellerTel)} className="btn btn-dark btn-sm">
                                  <Phone size={14} /> Call {sellerName}
                                </a>
                              ) : null}
                              {sellerWa ? (
                                <a
                                  href={whatsappLink(sellerWa, `${e.car.year} ${e.car.make} ${e.car.model}`, sellerName)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-primary btn-sm"
                                >
                                  <MessageSquare size={14} className="fill-white" /> WhatsApp
                                </a>
                              ) : null}
                            </>
                          );
                        })()}
                        {!e.car.available && (
                          <span className="flex items-center gap-2 bg-rose-50 text-rose-500 border border-rose-100 px-4 py-2.5 rounded-2xl text-xs font-black">
                            Unit Sold
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
        )}

        {/* ── RECENTLY VIEWED ── */}
        {tab === "listings" && (
          listings === null ? (
            <div className="flex items-center gap-2 text-sm text-muted py-16 justify-center">
              <Loader2 size={14} className="animate-spin" /> Loading your listings
            </div>
          ) : listings.length === 0 ? (
            <Empty
              icon={<CarFront size={32} className="text-accent" />}
              title="Nothing listed yet"
              desc="List a car yourself — it goes live immediately, and there is no cap on how many you can have out at once."
              href="/sell/new"
              cta="List a car"
            />
          ) : (
            <div className="space-y-3 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex items-center justify-between">
                <p className="text-[13px] text-muted">
                  {listings.filter((c) => c.available).length} live · {listings.length} total
                </p>
                <Link href="/sell/new" className="btn btn-dark btn-sm">List another car</Link>
              </div>
              {listings.map((car) => (
                <Link
                  key={car.id}
                  href={`/seller?car=${car.id}`}
                  className="flex items-center gap-4 rounded-xl border border-border bg-surface p-3 hover:border-[var(--accent)] transition-colors"
                >
                  {car.images?.[0]?.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={car.images[0].url} alt="" className="h-14 w-20 rounded-lg object-cover bg-surface-hover" />
                  ) : (
                    <div className="h-14 w-20 rounded-lg bg-surface-hover" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-text truncate">
                      {car.year} {car.make} {car.model}
                    </p>
                    <p className="text-[12px] text-muted">
                      KES {Number(car.price || 0).toLocaleString("en-KE")}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-black uppercase tracking-widest ${
                      car.available ? "text-[var(--accent)]" : "text-amber-400"
                    }`}
                  >
                    {car.available ? "Live" : car.listingStatus === "REJECTED" ? "Taken down" : "Hidden"}
                  </span>
                </Link>
              ))}
            </div>
          )
        )}

        {tab === "recent" && (
          recent.length === 0
            ? <Empty icon={<History size={32} className="text-accent" />} title="Blank Horizon" desc="Cars you examine will automatically be cached here for rapid access." href="/cars" cta="Scan Marketplace" />
            : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {recent.map(car => (
                  <CarCard 
                    key={car.id} 
                    car={{
                      ...car,
                      // Ensure images is an array for CarCard
                      images: car.image ? [{ url: car.image }] : (car.images || [])
                    }} 
                  />
                ))}
              </div>
            )
        )}
      </div>
    </div>
  );
}

function Alert({ type, children }) {
  return (
    <div className={clsx(
      "flex items-center gap-3 px-5 py-4 rounded-2xl border mb-6",
      type === "success" ? "bg-emerald-50 border-emerald-100 text-emerald-800" : "bg-rose-50 border-rose-100 text-rose-800"
    )}>
      {type === "success" ? <ShieldCheck size={18} className="text-[var(--accent)]" /> : <div className="text-rose-500 font-bold">⚠</div>}
      <span className="text-xs font-bold">{children}</span>
    </div>
  );
}

function Empty({ icon, title, desc, href, cta }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 px-6 text-center max-w-lg mx-auto bg-surface border border-border rounded-3xl animate-in zoom-in-95 duration-500">
      <div className="w-20 h-20 bg-surface-hover rounded-2xl border border-border shadow-sm flex items-center justify-center mb-6">
        {icon}
      </div>
      <h3 className="text-2xl font-black text-text tracking-tight mb-2">{title}</h3>
      <p className="text-sm font-medium text-muted mb-8">{desc}</p>
      <Link href={href} className="btn btn-dark btn-lg">
        {cta}
      </Link>
    </div>
  );
}
