// src/app/account/page.js
export const dynamic = "force-dynamic";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import Link from "next/link";
import AccountTabs from "@/components/AccountTabs";
import AvatarUpload from "@/components/AvatarUpload";
import BannerUpload from "@/components/BannerUpload";
import { Heart, MessageSquare, ShieldCheck, MapPin, BadgeCheck } from "lucide-react";

export const metadata = { title: "My Account | BIDGARI Digital Garage" };

export default async function AccountPage({ searchParams }) {
  const sp = await searchParams;
  const user = await requireAuth();
  if (user.role === "ADMIN")  redirect("/admin");
  if (user.role === "DEALER") redirect("/");

  // Full profile fields (session carries only the basics).
  const profile = await db.user.findUnique({
    where: { id: user.id },
    select: {
      handle: true, bannerUrl: true, bio: true, whatsapp: true, locationLabel: true,
      publicProfile: true, verificationStatus: true, verificationRejectionReason: true,
    },
  });

  const tab = sp.tab || "profile";

  const buyerPhoneSetting = await db.setting.findUnique({
    where: { key: `buyer-phone:${user.id}` },
  });
  let buyerPhone = "";
  try {
    buyerPhone = JSON.parse(buyerPhoneSetting?.value || "{}")?.phone || "";
  } catch {}
  const phoneTail = buyerPhone.replace(/\D/g, "").slice(-9);

  const [savedCars, enquiries] = await Promise.all([
    db.savedCar.findMany({
      where:   { userId: user.id },
      include: {
        car: {
          include: {
            images: { where: { isPrimary: true }, take: 1 },
            dealer: { select: { name: true, location: true, slug: true, verified: true, verificationStatus: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.lead.findMany({
      where: {
        OR: [
          { userId: user.id },
          { email: { equals: user.email, mode: "insensitive" } },
          ...(phoneTail.length >= 9 ? [{ phone: { contains: phoneTail } }] : []),
        ],
      },
      include: {
        car:    { select: { id: true, publicSlug: true, make: true, model: true, year: true, price: true, engineCC: true, fuelType: true, available: true } },
        dealer: { select: { name: true, slug: true, phone: true, whatsapp: true } },
      },
      orderBy: { createdAt: "desc" },
      take:    50,
    }),
  ]);

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <div className="container mx-auto px-4 sm:px-6 py-4 sm:py-16 max-w-4xl">
        
        {/* TikTok-style profile header: full-bleed banner, avatar overlapping
            its bottom edge, then the identity stack (name, handle, stats, bio,
            contacts) with actions — the profile *is* the page title. */}
        <header className="mb-6 sm:mb-8">
          <div className="relative">
            {/* Banner */}
            <div className="h-32 sm:h-44 overflow-hidden rounded-xl border border-border bg-surface">
              {profile?.bannerUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.bannerUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="h-full w-full bg-[linear-gradient(120deg,var(--accent-wash),var(--bg)_55%,var(--surface-hover))]" />
              )}
            </div>
            <div className="absolute right-2 top-2">
              <BannerUpload currentUrl={profile?.bannerUrl || ""} compact />
            </div>

            {/* Avatar overlapping the banner edge, ringed in page background */}
            <div className="absolute left-4 sm:left-6 -bottom-10 sm:-bottom-12 flex flex-col items-start gap-1">
              <div className="rounded-full bg-[var(--bg)] p-1">
                <AvatarUpload
                  currentUrl={user.avatarUrl || ""}
                  userName={user.name}
                  size="lg"
                  circle
                  showRemove={false}
                />
              </div>
            </div>
          </div>

          {/* Identity stack — pt leaves room for the overlapping avatar */}
          <div className="pt-14 sm:pt-16 px-4 sm:px-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-text">{user.name}</h1>
                {profile?.handle && (
                  <span className="text-sm font-semibold text-muted">@{profile.handle}</span>
                )}
                {profile?.verificationStatus === "VERIFIED" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-wash border border-[var(--accent-dim)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                    <BadgeCheck size={13} /> Verified
                  </span>
                )}
              </div>

              <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
                <span className="inline-flex items-center gap-1.5"><Heart size={13} className="text-rose-500" /><strong className="font-black text-text">{savedCars.length}</strong> Saved</span>
                <span className="inline-flex items-center gap-1.5"><MessageSquare size={13} className="text-[var(--accent)]" /><strong className="font-black text-text">{enquiries.length}</strong> Enquiries</span>
                <span>Member since {new Date(user.createdAt || Date.now()).getFullYear()}</span>
              </p>

              {profile?.bio && (
                <p className="mt-2 max-w-prose text-sm font-medium leading-snug text-text">{profile.bio}</p>
              )}

              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
                {profile?.locationLabel && (
                  <span className="inline-flex items-center gap-1.5"><MapPin size={13} className="text-dim" />{profile.locationLabel}</span>
                )}
                {profile?.whatsapp && (
                  <span className="inline-flex items-center gap-1.5"><MessageSquare size={13} className="text-dim" />{profile.whatsapp}</span>
                )}
                <span className="inline-flex items-center gap-1.5">{user.email}</span>
              </p>
            </div>

            <div className="flex flex-row sm:flex-col lg:flex-row gap-2 shrink-0">
              <Link href="/seller" className="btn btn-neutral w-full sm:w-auto">
                My listings
              </Link>
              <Link href="/cars" className="btn btn-dark w-full sm:w-auto">
                Browse
              </Link>
            </div>
          </div>
        </header>

        {/* Tabbed Interface — no overflow-hidden here: the tab bar sticks */}
        <div className="bg-surface rounded-xl min-h-[600px] shadow-sm border border-border">
          <AccountTabs
            tab={tab}
            user={{
              id: user.id,
              name: user.name,
              email: user.email,
              avatarUrl: user.avatarUrl || null,
              bannerUrl: profile?.bannerUrl || null,
              lat: user.lat ?? null,
              lng: user.lng ?? null,
              phone: buyerPhone,
              handle: profile?.handle || null,
              bio: profile?.bio || "",
              whatsapp: profile?.whatsapp || "",
              locationLabel: profile?.locationLabel || "",
              publicProfile: profile?.publicProfile !== false,
              verificationStatus: profile?.verificationStatus || "UNVERIFIED",
              verificationRejectionReason: profile?.verificationRejectionReason || null,
            }}
            savedCars={savedCars.map(sc => ({
              savedId:   sc.id,
              savedAt:   sc.createdAt.toISOString(),
              id:        sc.car.id,
              publicSlug: sc.car.publicSlug,
              make:      sc.car.make,
              model:     sc.car.model,
              year:      sc.car.year,
              price:     sc.car.price,
              mileage:   sc.car.mileage,
              available: sc.car.available,
              image:     sc.car.images[0]?.url || null,
              dealer:    sc.car.dealer,
            }))}
            enquiries={enquiries.map(e => ({
              id:        e.id,
              message:   e.message,
              channel:   e.channel,
              createdAt: e.createdAt.toISOString(),
              car:       e.car,
              dealer:    e.dealer,
            }))}
          />
        </div>
      </div>
    </div>
  );
}
