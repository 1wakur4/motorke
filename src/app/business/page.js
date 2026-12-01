// src/app/business/page.js
export const dynamic = "force-dynamic";

import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import Link from "next/link";
import { MapPin, Clock, ShieldCheck, AlertTriangle, Check } from "lucide-react";
import BusinessHoursForm from "@/components/BusinessHoursForm";
import DealerIdentityForm from "@/components/DealerIdentityForm";
import { businessReadiness } from "@/lib/business-verification";
import { hoursSummary } from "@/lib/business-hours";

export const metadata = { title: { absolute: "Business details | BIDGARI" } };

export default async function BusinessDetailsPage({ searchParams }) {
  const user = await requireAuth();
  const sp = await searchParams;

  if (!user.dealerId) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <div className="container mx-auto px-4 py-16 max-w-2xl">
          <h1 className="text-2xl font-black text-text">No business account here</h1>
          <p className="mt-3 text-sm text-[var(--text-muted)] leading-relaxed">
            This login is not attached to a dealer account, so there is no yard to publish. If you
            are selling your own car, list it from{" "}
            <Link href="/sell" className="text-[var(--accent)] hover:underline">
              Sell your car
            </Link>
            .
          </p>
        </div>
      </div>
    );
  }

  const dealer = await db.dealer.findUnique({
    where: { id: user.dealerId },
    select: {
      id: true,
      name: true,
      slug: true,
      type: true,
      county: true,
      location: true,
      address: true,
      lat: true,
      lng: true,
      openHours: true,
      hoursUpdatedAt: true,
      verificationStatus: true,
      // The shop identity a buyer judges the yard by, all editable on this page.
      description: true,
      phone: true,
      whatsapp: true,
      email: true,
      website: true,
      instagramUrl: true,
      facebookUrl: true,
      tiktokUrl: true,
      responseTime: true,
      logoUrl: true,
      bannerUrl: true,
    },
  });

  const readiness = businessReadiness(dealer);
  const saved = sp?.saved === "1";

  // A PRIVATE mirror row has no premises. Rather than 404 on a dealer who
  // stumbled here, say what it actually is.
  if (dealer.type === "PRIVATE" && user.role !== "ADMIN") {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <div className="container mx-auto px-4 py-16 max-w-2xl">
          <h1 className="text-2xl font-black text-text">You are listing as a private seller</h1>
          <p className="mt-3 text-sm text-[var(--text-muted)] leading-relaxed">
            Private sellers put a meeting place on each car instead of a business address, so there
            is nothing to fill in here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <div className="container mx-auto px-4 sm:px-6 py-10 sm:py-14 max-w-3xl">
        <p className="text-[11px] uppercase font-black tracking-[0.18em] text-[var(--text-dim)]">
          Dealer verification
        </p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-black text-text tracking-tight">
          Where buyers find you
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[var(--text-muted)] max-w-[60ch]">
          Verification on BIDGARI means two things a buyer can check for themselves: the exact spot
          the car is standing, and the hours someone is there. Both go on your profile and on every
          listing you hold.
        </p>

        {saved ? (
          <div className="mt-7 flex items-start gap-3 rounded-xl border border-[var(--accent-dim)] bg-[var(--accent)]/[0.07] px-4 py-3.5">
            <Check size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" aria-hidden />
            <p className="text-[13.5px] leading-snug text-text">
              Saved. Your pin, address and opening hours are live on your profile.
            </p>
          </div>
        ) : null}

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <Requirement
            ok={readiness.locationOk}
            Icon={MapPin}
            title="Exact location"
            done={dealer.lat != null && dealer.lng != null ? `${dealer.lat.toFixed(5)}, ${dealer.lng.toFixed(5)}` : "No pin yet"}
            detail={dealer.address || dealer.location || "No address on file"}
          />
          <Requirement
            ok={readiness.hoursOk}
            Icon={Clock}
            title="Opening hours"
            done={hoursSummary(dealer.openHours)}
            detail={dealer.hoursUpdatedAt ? `Updated ${new Date(dealer.hoursUpdatedAt).toLocaleDateString("en-KE")}` : "Never filled in"}
          />
        </div>

        {dealer.verificationStatus === "VERIFIED" ? (
          <p className="mt-6 inline-flex items-center gap-2 text-[12.5px] font-bold uppercase tracking-widest text-[var(--accent)]">
            <ShieldCheck size={14} /> Verified dealer
          </p>
        ) : dealer.verificationStatus === "PENDING" ? (
          <p className="mt-6 text-[13px] text-[var(--text-muted)]">
            Your application is with the team. Keeping these two up to date is what gets it
            approved.
          </p>
        ) : (
          <p className="mt-6 flex items-start gap-2 text-[13px] text-[var(--text-muted)]">
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-400" aria-hidden />
            {readiness.complete
              ? "Both requirements are met — you can apply for the verified badge from your account page."
              : `Still needed: ${readiness.missing.join(", ")}.`}
          </p>
        )}

        <div className="mt-10">
          <DealerIdentityForm
            dealer={{
              name: dealer.name,
              type: dealer.type,
              description: dealer.description,
              phone: dealer.phone,
              whatsapp: dealer.whatsapp,
              email: dealer.email,
              website: dealer.website,
              instagramUrl: dealer.instagramUrl,
              facebookUrl: dealer.facebookUrl,
              tiktokUrl: dealer.tiktokUrl,
              responseTime: dealer.responseTime,
              logoUrl: dealer.logoUrl,
              bannerUrl: dealer.bannerUrl,
            }}
          />
        </div>

        <div className="mt-12 border-t border-white/[0.08] pt-8">
          <BusinessHoursForm
            dealer={{
              name: dealer.name,
              county: dealer.county || "Nairobi",
              location: dealer.location || "",
              address: dealer.address || "",
              lat: dealer.lat ?? null,
              lng: dealer.lng ?? null,
              hours: Array.isArray(dealer.openHours) ? dealer.openHours : null,
            }}
          />
        </div>
      </div>
    </div>
  );
}

function Requirement({ ok, Icon, title, done, detail }) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        ok ? "border-[var(--accent-dim)] bg-[var(--accent)]/[0.04]" : "border-white/[0.08] bg-white/[0.02]"
      }`}
    >
      <div className="flex items-center gap-2">
        <Icon size={14} className={ok ? "text-[var(--accent)]" : "text-[var(--text-dim)]"} aria-hidden />
        <span className="text-[11px] font-black uppercase tracking-widest text-text">{title}</span>
        <span
          className={`ml-auto text-[10px] font-black uppercase tracking-widest ${
            ok ? "text-[var(--accent)]" : "text-amber-400"
          }`}
        >
          {ok ? "Done" : "Needed"}
        </span>
      </div>
      <p className="mt-2 text-[13px] font-bold text-text">{done}</p>
      <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-dim)]">{detail}</p>
    </div>
  );
}
