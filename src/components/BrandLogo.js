import Image from "next/image";
import { BRAND_HEADER_LOGO } from "@/lib/site-url";

/**
 * Brand wordmark. The site is light-only, so the green-on-transparent logo is
 * the only variant; the old white one (logo-dark.png) was swapped in by the
 * `dark` class, which no longer exists.
 */
export default function BrandLogo({ className = "", priority, sizes }) {
  return (
    <Image
      src={BRAND_HEADER_LOGO}
      alt="BIDGARI"
      priority={priority}
      sizes={sizes}
      width={1000}
      height={333}
      className={`h-full w-auto object-contain object-left ${className}`}
    />
  );
}
