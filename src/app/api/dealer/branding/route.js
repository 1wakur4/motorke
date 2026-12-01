// src/app/api/dealer/branding/route.js
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { uploadImage } from "@/lib/storage";
import { revalidateTag } from "next/cache";

// A dealership's logo and banner. Kept separate from /api/upload on purpose:
// that route watermarks, and you never watermark a logo. It also writes to a
// `branding/` prefix rather than `cars/tmp-…`, because the listing commit step
// proves ownership by that prefix and must not be able to claim shop images.

const MAX_SIZE_MB = 5;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

// Logo: square-ish, small. Banner: wide, and the one that gets resized hardest
// because it renders full-bleed on the profile.
const SPECS = {
  logo: { width: 512, height: 512, fit: "inside" },
  banner: { width: 1600, height: 500, fit: "inside" },
};

export async function POST(request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, dealerId: true },
  });
  if (!user?.dealerId) {
    return NextResponse.json({ error: "No business account attached to this login." }, { status: 400 });
  }
  if (user.role !== "DEALER" && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorised" }, { status: 403 });
  }

  const dealer = await db.dealer.findUnique({
    where: { id: user.dealerId },
    select: { id: true, type: true },
  });
  if (!dealer) return NextResponse.json({ error: "Business not found." }, { status: 404 });
  if (dealer.type === "PRIVATE" && user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Private sellers use their own photos on each listing, not a shop identity." },
      { status: 400 }
    );
  }

  const formData = await request.formData().catch(() => null);
  const kind = String(formData?.get("kind") || "").trim().toLowerCase();
  const file = formData?.get("file");

  if (!SPECS[kind]) {
    return NextResponse.json({ error: "kind must be logo or banner" }, { status: 400 });
  }
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json({ error: "Use a JPG, PNG or WEBP image." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.byteLength > MAX_SIZE_MB * 1024 * 1024) {
    return NextResponse.json({ error: `Image must be under ${MAX_SIZE_MB}MB` }, { status: 400 });
  }

  const spec = SPECS[kind];
  let encoded;
  try {
    // Transparent PNG logos stay transparent; everything else lands on white.
    encoded = await sharp(buffer, { failOn: "none" })
      .resize({ width: spec.width, height: spec.height, fit: spec.fit, withoutEnlargement: true })
      .webp({ quality: kind === "logo" ? 92 : 82 })
      .toBuffer();
  } catch (err) {
    console.error("[branding] resize failed:", err);
    return NextResponse.json({ error: "That image could not be read. Try another." }, { status: 422 });
  }

  const key = `branding/${dealer.id}/${kind}-${Date.now()}.webp`;
  let url;
  try {
    url = await uploadImage(encoded, key, "image/webp");
  } catch (err) {
    // Storage unreachable, or the bucket rejected the write. Without this the
    // route throws and the client shows a blank failure; the uploader needs to
    // say the upload did not happen so they can retry rather than assume it did.
    console.error("[branding] upload failed:", err);
    return NextResponse.json(
      { error: "Could not save that image right now. Try again in a moment." },
      { status: 502 }
    );
  }

  await db.dealer.update({
    where: { id: dealer.id },
    data: kind === "logo" ? { logoUrl: url } : { bannerUrl: url },
  });

  revalidateTag("cars");
  revalidateTag("seo-hubs");

  return NextResponse.json({ success: true, url, kind });
}
