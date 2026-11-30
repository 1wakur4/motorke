import Link from "next/link";
import { getDutyPageRelatedLinks } from "@/lib/seo-duty";

export default function DutyRelatedSearches({ vehicle = null }) {
  const links = getDutyPageRelatedLinks(vehicle, { take: 8 });
  if (!links.length) return null;

  return (
    <nav
      className="duty-rule mt-12 pt-6 flex flex-wrap items-baseline gap-x-5 gap-y-2 text-[0.9375rem] duty-print-hide"
      aria-label="Related searches"
    >
      <span className="duty-label w-full sm:w-auto">Related</span>
      {links.map((item) => (
        <Link key={item.href} href={item.href} className="duty-link">
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
