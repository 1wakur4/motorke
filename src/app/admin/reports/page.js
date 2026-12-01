// src/app/admin/reports/page.js
export const dynamic = "force-dynamic";

import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import Link from "next/link";
import { Flag, Inbox, ExternalLink } from "lucide-react";
import ReportActions from "@/components/admin/ReportActions";
import { carListingPath } from "@/lib/car-listing-url";
import { defaultCodeForReason } from "@/lib/removal-codes";

export const metadata = { title: "Reports | BIDGARI Admin" };

const REASON_LABEL = {
  SCAM: "Scam",
  STOLEN_PHOTOS: "Stolen photos",
  FAKE_LISTING: "Fake listing",
  SELLER_UNRESPONSIVE: "Seller unresponsive",
  PROHIBITED_ITEM: "Prohibited item",
  ALREADY_SOLD: "Already sold",
  OTHER: "Other",
};

export default async function AdminReportsPage({ searchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const showResolved = sp?.view === "resolved";

  const [open, resolved, openCount] = await Promise.all([
    db.report.findMany({
      where: { status: "NEW" },
      include: {
        reporter: { select: { id: true, name: true, email: true } },
        car: {
          select: {
            id: true,
            publicSlug: true,
            year: true,
            make: true,
            model: true,
            price: true,
            available: true,
            listingStatus: true,
            createdAt: true,
            images: { orderBy: [{ isPrimary: "desc" }, { order: "asc" }], take: 1, select: { url: true } },
            dealer: {
              select: {
                id: true,
                name: true,
                slug: true,
                type: true,
                phone: true,
                verificationStatus: true,
                users: { select: { id: true, name: true, email: true, active: true }, take: 1 },
                _count: { select: { cars: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    showResolved
      ? db.report.findMany({
          where: { status: { in: ["ACTING", "DISMISSED"] } },
          include: {
            car: { select: { id: true, publicSlug: true, year: true, make: true, model: true } },
          },
          orderBy: { handledAt: "desc" },
          take: 50,
        })
      : Promise.resolve([]),
    db.report.count({ where: { status: "NEW" } }),
  ]);

  // Group by car: three people flagging one listing is one job, not three.
  const byCar = new Map();
  for (const r of open) {
    if (!r.car) continue;
    const row = byCar.get(r.carId) || { car: r.car, reports: [] };
    row.reports.push(r);
    byCar.set(r.carId, row);
  }
  const groups = [...byCar.values()];

  return (
    <div className="animate-in fade-in slide-in-from-bottom-2 duration-700">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-2 h-2 rounded-xl bg-rose-500 animate-pulse" />
        <span className="text-[11px] font-bold uppercase tracking-[0.3em] text-[var(--text-secondary)]">
          Buyer reports
        </span>
      </div>
      <h1 className="text-4xl font-black text-text tracking-tight mb-2">
        Reports <span className="text-[var(--text-muted)] font-medium ml-3">/ {openCount} open</span>
      </h1>
      <p className="text-sm text-[var(--text-muted)] mb-8">
        Self-posted listings go live immediately, so this queue is where the trust is enforced. A
        listing reported more than once, or a seller reported across listings, is the pattern to act
        on.
      </p>

      <div className="mb-8 flex items-center gap-4 text-[11px] font-bold uppercase tracking-widest">
        <Link href="/admin/reports" className={showResolved ? "text-[var(--text-muted)]" : "text-[var(--accent)]"}>
          Open
        </Link>
        <Link href="/admin/reports?view=resolved" className={showResolved ? "text-[var(--accent)]" : "text-[var(--text-muted)]"}>
          Resolved
        </Link>
      </div>

      {groups.length === 0 && !showResolved ? (
        <div className="py-24 text-center bg-[#1c1c1c] border border-white/[0.08] rounded-xl">
          <Inbox size={32} className="text-[var(--text-muted)] mx-auto mb-4" />
          <p className="text-lg font-black text-text uppercase tracking-tight">Nothing flagged</p>
          <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-muted)] mt-2">
            No open buyer reports.
          </p>
        </div>
      ) : null}

      <div className="space-y-6">
        {groups.map(({ car, reports }) => {
          const seller = car.dealer.users?.[0];
          const reasons = [...new Set(reports.map((r) => r.reason))];
          return (
            <div key={car.id} className="bg-[#1c1c1c] border border-white/[0.08] rounded-xl p-6">
              <div className="flex flex-col lg:flex-row gap-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={car.images?.[0]?.url || "/images/bidgari-logo-on-dark.png"}
                  alt=""
                  className="h-28 w-40 shrink-0 rounded-lg object-cover border border-white/[0.08]"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">
                      {reports.length} report{reports.length !== 1 ? "s" : ""}
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-widest text-[var(--text-muted)]">
                      {reasons.map((r) => REASON_LABEL[r]).join(" · ")}
                    </span>
                    {!car.available ? (
                      <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                        already down
                      </span>
                    ) : null}
                  </div>

                  <h2 className="mt-1.5 text-lg font-black text-text tracking-tight">
                    <Link href={carListingPath(car)} className="hover:underline">
                      {car.year} {car.make} {car.model}
                    </Link>
                    <Link href={carListingPath(car)} aria-label="Open listing" className="ml-2 inline-flex text-[var(--text-muted)] hover:text-text">
                      <ExternalLink size={14} />
                    </Link>
                  </h2>

                  <p className="mt-1 text-[12.5px] text-[var(--text-muted)]">
                    Seller: <span className="text-text">{car.dealer.name}</span>{" "}
                    <span className="uppercase tracking-widest text-[10px]">({car.dealer.type})</span>
                    {seller ? (
                      <>
                        {" · "}
                        {seller.active ? "account active" : <span className="text-rose-400">account suspended</span>}
                        {" · "}{seller.email}
                      </>
                    ) : (
                      " · no linked account"
                    )}
                    {" · "}{car.dealer._count.cars} listing{car.dealer._count.cars !== 1 ? "s" : ""} out
                  </p>

                  <ul className="mt-3 space-y-2">
                    {reports.map((r) => (
                      <li key={r.id} className="rounded-lg border border-white/[0.06] bg-black/20 px-3.5 py-2.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-muted)]">
                          <Flag size={11} className="text-rose-400" aria-hidden />
                          <span className="font-bold uppercase tracking-widest">{REASON_LABEL[r.reason]}</span>
                          <span>·</span>
                          <span>{new Date(r.createdAt).toLocaleString("en-KE")}</span>
                          <span>·</span>
                          <span>{r.reporter ? `${r.reporter.name} (${r.reporter.email})` : r.contactEmail || "anonymous"}</span>
                        </div>
                        {r.details ? (
                          <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-snug text-text">{r.details}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>

                  {/* One set of moves per listing, not per report — taking it
                      down closes every open report on it. */}
                  <ReportActions
                    reportId={reports[0].id}
                    sellerId={seller?.id || null}
                    defaultCode={defaultCodeForReason(reports[0].reason)}
                  />
                </div>
              </div>
            </div>
          );
        })}

        {showResolved && resolved.length > 0 ? (
          <div className="border-t border-white/[0.08] pt-6">
            <h2 className="text-[11px] font-black uppercase tracking-widest text-[var(--text-muted)] mb-4">
              Recently handled
            </h2>
            <ul className="space-y-1.5">
              {resolved.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--text-muted)]">
                  <span className="uppercase tracking-widest text-[10px] font-bold text-text">{r.status}</span>
                  <span>·</span>
                  <span>
                    {r.car ? `${r.car.year} ${r.car.make} ${r.car.model}` : "listing removed"}
                  </span>
                  <span>·</span>
                  <span>{REASON_LABEL[r.reason]}</span>
                  {r.adminNote ? <span className="text-text">· {r.adminNote}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
