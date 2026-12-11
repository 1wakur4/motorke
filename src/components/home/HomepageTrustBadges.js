import { ShieldCheck, FileCheck2, HandCoins, MessageCircle } from "lucide-react";

// A quiet strip of what BIDGARI actually does per car — one line per item, no
// cards. Every claim here is a service step the team performs, not a number we
// cannot verify.
const ITEMS = [
  {
    icon: ShieldCheck,
    label: "Every car verified",
    desc: "Physically inspected before it goes live",
  },
  {
    icon: FileCheck2,
    label: "Document checks",
    desc: "Logbook, customs and ownership reviewed",
  },
  {
    icon: HandCoins,
    label: "Guided viewing & purchase",
    desc: "A BIDGARI agent is with you end to end",
  },
  {
    icon: MessageCircle,
    label: "Fast WhatsApp reply",
    desc: "One desk, one team, during working hours",
  },
];

export default function HomepageTrustBadges() {
  return (
    <section aria-label="How BIDGARI protects buyers" className="mt-6">
      <ul className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-1">
        {ITEMS.map((item) => (
          <li key={item.label} className="flex items-start gap-3">
            <item.icon
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
              strokeWidth={1.8}
              aria-hidden
            />
            <div className="min-w-0">
              <p className="text-[12.5px] font-bold text-text">{item.label}</p>
              <p className="text-[11.5px] font-medium leading-snug text-muted">{item.desc}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
