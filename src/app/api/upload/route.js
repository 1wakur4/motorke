// src/app/api/upload/route.js
// Receives a file from the CarForm, uploads to Supabase Storage
// Returns { url } — the public URL stored in the database

import sharp from "sharp";
import { uploadImage, imagePath } from "@/lib/storage";
import { applyListingWatermark } from "@/lib/watermark";
import { getSessionFromRequest } from "@/lib/auth";
import { NextResponse } from "next/server";

const MAX_SIZE_MB = 10;
const MAX_DIMENSION = 2000;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif"];

function inferImageType(file) {
  const explicit = String(file?.type || "").toLowerCase().trim();
  if (explicit === "image/jpg") return "image/jpeg";
  if (explicit) return explicit;
  const name = String(file?.name || "").toLowerCase();
  if (/\.(jpe?g)$/i.test(name)) return "image/jpeg";
  if (/\.png$/i.test(name)) return "image/png";
  if (/\.webp$/i.test(name)) return "image/webp";
  if (/\.heic$/i.test(name)) return "image/heic";
  if (/\.heif$/i.test(name)) return "image/heif";
  if (/\.avif$/i.test(name)) return "image/avif";
  return "";
}

/**
 * Last resort for iOS files that arrive with an empty MIME type AND no usable
 * filename: read the magic bytes. Only formats already in ALLOWED_TYPES.
 */
function sniffImageType(buffer) {
  if (!buffer || buffer.length < 12) return "";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buffer.toString("ascii", 4, 8) === "ftyp") {
    const brand = buffer.toString("ascii", 8, 12).toLowerCase();
    if (/^(heic|heix|heim|hevc|hevm|hevs|hevx|mif1|msf1)$/.test(brand)) return "image/heic";
    if (/^(avif|avis)$/.test(brand)) return "image/avif";
  }
  return "";
}

export async function POST(request) {
  // Must be logged in
  const session = await getSessionFromRequest();
  if (!session) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file     = formData.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // Validate type (iOS may omit MIME type for camera-roll HEIC photos —
    // fall back to filename, then to magic bytes of the actual content).
    const buffer = Buffer.from(await file.arrayBuffer());
    let detectedType = inferImageType(file);
    if (!detectedType) detectedType = sniffImageType(buffer);
    if (!ALLOWED_TYPES.includes(detectedType)) {
      return NextResponse.json(
        { error: "Only JPG, PNG, WEBP, HEIC, and AVIF images are allowed" },
        { status: 400 }
      );
    }

    // Validate size
    if (buffer.byteLength > MAX_SIZE_MB * 1024 * 1024) {
      return NextResponse.json(
        { error: `Image must be under ${MAX_SIZE_MB}MB` },
        { status: 400 }
      );
    }

    // Normalise HEIC/HEIF/AVIF to JPEG — sharp's libvips build may not
    // include libheif, so we convert early when possible.
    const isHeic = ["image/heic", "image/heif", "image/avif"].includes(detectedType);
    const effectiveType = isHeic ? "image/jpeg" : detectedType;

    // Resize to cap the longest dimension so phones aren't downloading
    // 4000px originals. Failure is non-fatal — fall back to raw buffer.
    let processedBuffer = buffer;
    try {
      // Re-check decodeability from content: a sniffed "image/jpeg" that sharp
      // cannot read is treated like the HEIC case below, with a clear error.
      const pipeline = sharp(buffer, { failOn: "none" })
        .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true });
      processedBuffer = isHeic
        ? await pipeline.jpeg({ quality: 90 }).toBuffer()
        : await pipeline.toBuffer();
    } catch (resizeError) {
      console.error("Image resize failed:", resizeError);
      if (isHeic) {
        return NextResponse.json(
          {
            error:
              "This photo couldn't be processed (HEIC/HEIF). On iPhone, use Camera Settings > Formats > Most Compatible, or pick a JPEG/PNG photo.",
          },
          { status: 422 }
        );
      }
      processedBuffer = buffer;
    }

    // Apply the brand watermark before upload. Failure is non-fatal —
    // we'd rather have an un-watermarked listing than block the dealer
    // from uploading.
    try {
      processedBuffer = await applyListingWatermark(processedBuffer, effectiveType);
    } catch (watermarkError) {
      console.error("Watermark processing failed:", watermarkError);
    }

    // Generate a unique path
    const path = imagePath(
      `tmp-${session.user.id}`,   // temp prefix; overwritten when car is saved
      Date.now(),
      effectiveType
    );

    const url = await uploadImage(processedBuffer, path, effectiveType);
    return NextResponse.json({ url });
  } catch (err) {
    console.error("Upload error:", err);
    return NextResponse.json({ error: err.message || "Upload failed" }, { status: 500 });
  }
}
