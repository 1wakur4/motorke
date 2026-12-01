import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { deleteImage, storagePublicOrigin } from "@/lib/storage";
import { ensureCarPublicSlugInTx, finalizeNewCarPublicSlug } from "@/lib/car-public-slug";
import { availabilityUpdateData } from "@/lib/car-sold-status";
import { ensurePrivateDealerFor, privateListingCapFor } from "@/lib/private-seller";
import { revalidateTag } from "next/cache";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const FUEL = ["PETROL", "DIESEL", "HYBRID", "ELECTRIC"];
const TRANS = ["AUTOMATIC", "MANUAL", "CVT"];
const DRIVE = ["FWD", "RWD", "AWD", "FOURWD"];
const normDrivetrain = (v) => (v === "4WD" ? "FOURWD" : v); // form sends 4WD
const BODY = ["SEDAN", "SUV", "HATCHBACK", "COUPE", "CONVERTIBLE", "PICKUP", "VAN", "WAGON", "STATION_WAGON"];

async function sellerSession() {
  const session = await getSession();
  if (!session) return { error: "Unauthorised", status: 401 };
  const user = await db.user.findUnique({ where: { id: session.user.id } });
  if (!user) return { error: "Not found", status: 404 };
  // A suspended account keeps reading the site but cannot put stock out.
  if (user.active === false) return { error: "This account is suspended.", status: 403 };
  return { user };
}

/** GET — my listings with moderation status. */
export async function GET() {
  const s = await sellerSession();
  if (s.error) return NextResponse.json({ error: s.error }, { status: s.status });
  if (!s.user.dealerId) return NextResponse.json({ listings: [] });

  const listings = await db.car.findMany({
    where: { dealerId: s.user.dealerId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, publicSlug: true, make: true, model: true, year: true, price: true,
      available: true, listingStatus: true, moderationNote: true, createdAt: true,
      images: { where: { isPrimary: true }, take: 1, select: { url: true } },
    },
  });
  return NextResponse.json({ listings });
}

/** POST — commit a listing. Photos must already be uploaded via /api/my-cars/photo. */
export async function POST(request) {
  const s = await sellerSession();
  if (s.error) return NextResponse.json({ error: s.error }, { status: s.status });

  const ensured = await ensurePrivateDealerFor(s.user);
  if (ensured.error) return NextResponse.json({ error: ensured.error }, { status: 400 });
  const dealer = ensured.dealer;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Malformed request" }, { status: 400 });
  }

  const str = (k) => (body[k] == null ? "" : String(body[k]).trim());
  const num = (k) => { const n = Number(str(k)); return Number.isFinite(n) ? n : null; };

  const make = str("make"), model = str("model");
  const year = num("year"), price = num("price");
  const photos = Array.isArray(body.photos) ? body.photos.filter((u) => typeof u === "string") : [];

  const errors = [];
  if (!make || !model) errors.push("Make and model are required.");
  if (!year || year < 1970 || year > new Date().getFullYear() + 1) errors.push("Year looks wrong.");
  if (!price || price < 100000 || price > 500_000_000) errors.push("Price (KES) looks wrong.");
  if (photos.length === 0) errors.push("At least one photo is required.");
  if (photos.length > 8) errors.push("Max 8 photos.");

  // Ownership: only our storage, only tmp paths minted for THIS user.
  const origin = storagePublicOrigin();
  const prefix = origin ? `${origin}/cars/tmp-${s.user.id}-` : null;
  if (!prefix || photos.some((u) => !u.startsWith(prefix))) {
    errors.push("Photo URLs are not valid for this account.");
  }
  if (errors.length) return NextResponse.json({ error: [...new Set(errors)].join(" ") }, { status: 400 });

  const activeCount = await db.car.count({
    where: { dealerId: dealer.id, available: true },
  });
  const pendingCount = await db.car.count({
    where: { dealerId: dealer.id, listingStatus: "PENDING_REVIEW" },
  });
  // Tiered: one car until the account has a confirmed phone and a listing
  // that survived review, then two.
  const cap = await privateListingCapFor({ ...s.user, dealerId: dealer.id });
  if (activeCount + pendingCount >= cap) {
    return NextResponse.json(
      { error: `You can have ${cap} car${cap === 1 ? "" : "s"} out at a time. Sell one, then list the next.` },
      { status: 400 },
    );
  }

  const mileage = num("mileage");
  const engineCC = num("engineCC");
  const fuelType = FUEL.includes(str("fuelType").toUpperCase()) ? str("fuelType").toUpperCase() : "PETROL";
  const transmission = TRANS.includes(str("transmission").toUpperCase()) ? str("transmission").toUpperCase() : "AUTOMATIC";
  const drivetrain = DRIVE.includes(normDrivetrain(str("drivetrain").toUpperCase())) ? normDrivetrain(str("drivetrain").toUpperCase()) : "FWD";
  const bodyType = BODY.includes(str("bodyType").toUpperCase()) ? str("bodyType").toUpperCase() : "SEDAN";

  const car = await db.car.create({
    data: {
      dealerId: dealer.id,
      make: make.slice(0, 40),
      model: model.slice(0, 60),
      variant: str("variant").slice(0, 60) || null,
      year,
      price,
      negotiable: true,
      mileage,
      engineCC,
      fuelType,
      transmission,
      drivetrain,
      bodyType,
      color: str("color").slice(0, 30) || null,
      description: str("description").slice(0, 4000) || null,
      videoUrl: str("videoUrl").slice(0, 300) || null,
      condition: "USED",
      imported: false,          // local stock: inherits the 30-day listing lifecycle
      dutyPaid: true,
      registered: true,
      // Live immediately. Moderation happens in the open — the listing sits
      // in the review queue and can be reported, and we take it down rather
      // than holding it back from the buyer who is already shopping.
      available: true,
      listingStatus: "PENDING_REVIEW",
    },
  });

  await db.carImage.createMany({
    data: photos.map((url, i) => ({ carId: car.id, url, isPrimary: i === 0, order: i })),
  });

  // Live now, so the URL goes to the index the same as a dealer listing.
  const withSlug = await finalizeNewCarPublicSlug(car);

  revalidateTag("cars");
  return NextResponse.json({
    success: true,
    id: withSlug.id,
    status: "PENDING_REVIEW",
    message: "Your car is live. We check every self-posted listing within a day and take down anything that does not add up.",
  });
}

/** DELETE ?id= — pull a listing (seller can always remove their own). */
/** PATCH — sold / relist toggle on the seller's own listing. */
export async function PATCH(request) {
  const s = await sellerSession();
  if (s.error) return NextResponse.json({ error: s.error }, { status: s.status });

  const body = await request.json().catch(() => null);
  const id = body?.id;
  const available = body?.available;
  if (!id || typeof available !== "boolean" || !s.user.dealerId) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const car = await db.car.findFirst({
    where: { id, dealerId: s.user.dealerId },
    select: { id: true },
  });
  if (!car) return NextResponse.json({ error: "Not your listing" }, { status: 404 });

  await db.car.update({ where: { id }, data: availabilityUpdateData(available) });

  revalidateTag("cars");
  revalidateTag("homepage");
  return NextResponse.json({ success: true });
}

export async function DELETE(request) {
  const s = await sellerSession();
  if (s.error) return NextResponse.json({ error: s.error }, { status: s.status });
  const id = request.nextUrl.searchParams.get("id");
  if (!id || !s.user.dealerId) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const car = await db.car.findFirst({
    where: { id, dealerId: s.user.dealerId },
    include: { images: { select: { url: true } } },
  });
  if (!car) return NextResponse.json({ error: "Not your listing" }, { status: 404 });

  await db.car.delete({ where: { id } });
  for (const img of car.images) await deleteImage(img.url).catch(() => {});

  revalidateTag("cars");
  revalidateTag("homepage");
  return NextResponse.json({ success: true });
}
