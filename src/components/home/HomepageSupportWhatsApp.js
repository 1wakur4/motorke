"use client";

import { MessageCircle } from "lucide-react";
import { getSupportWhatsAppHref } from "@/lib/site-contact";
import { trackUiEvent } from "@/lib/analytics";

export default function HomepageSupportWhatsApp() {
  const href = getSupportWhatsAppHref();
  if (!href) return null;

  function onClick() {
    trackUiEvent("open_whatsapp", {
      channel: "whatsapp",
      context: "homepage_support_fab",
    });
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      aria-label="Chat with BIDGARI support on WhatsApp"
      // the value below lifts the FAB above the mobile tab bar (published as
      // --mobile-tabbar-block by MobileTabBar) so the two never collide
      style={{ bottom: "calc(var(--mobile-tabbar-block, 0px) + max(1.25rem, env(safe-area-inset-bottom)))" }}
      className="fixed z-50 flex h-14 w-14 items-center justify-center rounded-md bg-[#25D366] text-white shadow-[0_8px_32px_rgba(37,211,102,0.4)] ring-2 ring-black/20 transition-all hover:bg-[#20bd5a] hover:scale-105 active:scale-95 right-4 sm:right-6"
    >
      <MessageCircle className="h-7 w-7" aria-hidden />
      <span className="sr-only">WhatsApp support</span>
    </a>
  );
}
