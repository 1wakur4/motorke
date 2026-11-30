export const metadata = {
  title: "Kenya import duty calculator | KRA CRSP estimate",
  description:
    "Free KRA-style import duty calculator for Kenya: depreciated CRSP, customs value ratio, import duty, excise, VAT, IDF & RDL. Land Cruiser, Prado, Harrier and more, then browse matching verified stock.",
  alternates: { canonical: "/duty" },
  openGraph: {
    title: { absolute: "Kenya import duty calculator | BIDGARI" },
    description:
      "Estimate landed import taxes for popular used vehicles in Kenya, then compare verified dealer listings.",
    type: "website",
  },
};

// `duty-apple` scopes the SF Pro stack and the hairline-not-boxes layout
// (globals.css) to /duty and /duty/[slug]; the rest of the site is untouched.
export default function DutyLayout({ children }) {
  return <div className="duty-apple min-h-screen bg-[var(--bg)]">{children}</div>;
}
