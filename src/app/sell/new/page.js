// src/app/sell/new/page.js
export const dynamic = "force-dynamic";

import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import Link from "next/link";
import { ShieldCheck, LogIn } from "lucide-react";
import SellCarForm from "@/components/SellCarForm";
import { isPhoneVerified } from "@/lib/private-seller";

export const metadata = { title: { absolute: "List Your Car | BIDGARI" } };

export default async function NewPrivateListingPage() {
  const session = await getSession();
  const user = session
    ? await db.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          role: true,
          name: true,
          handle: true,
          emailVerified: true,
          active: true,
        },
      })
    : null;

  const phoneOk = user ? await isPhoneVerified(user.id) : false;
  // Both account types list here. A dealer's cars go to the business they
  // signed up with; a normal account gets a PRIVATE mirror row minted on first
  // post. Neither has a listing cap. Phone confirmation is required of normal
  // accounts because a private seller has no storefront to be judged by; a
  // dealer has already declared a business.
  const isDealer = user?.role === "DEALER";
  // Verification (email, phone) is deliberately NOT required to post — it
  // comes later. The mail sender is not live, and a new seller should not
  // hit a wall before their first listing. Moderation reviews after
  // publication; the banner below nudges until the account is confirmed.
  const eligible =
    user &&
    (isDealer || user.role === "BUYER") &&
    user.active !== false &&
    (isDealer || Boolean(user.handle));
  const trustPending =
    eligible && !isDealer && (!user.emailVerified || !phoneOk);

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <div className="container mx-auto px-4 sm:px-6 py-10 sm:py-16 max-w-3xl">
        <p className="text-[11px] uppercase font-black tracking-[0.15em] text-dim mb-2">Self-service</p>
        <h1 className="text-3xl sm:text-4xl font-black text-text tracking-tight mb-2">
          List your car yourself
        </h1>
        <p className="text-sm text-muted mb-8">
          Free. Your car goes live straight away, and we review it after — take down anything that does not check out, and buyers can report it. Still not an auction.
        </p>

        {!user && (
          <div className="bg-surface border border-border rounded-2xl p-8 text-center">
            <LogIn size={28} className="mx-auto text-muted mb-3" />
            <p className="text-sm font-bold text-text mb-4">Sign in to list your car.</p>
            <Link href="/login" className="btn btn-primary btn-sm">Sign in</Link>{" "}
            <Link href="/signup" className="btn btn-dark btn-sm">Create account</Link>
          </div>
        )}

        {user && !eligible && (
          <div className="bg-surface border border-border rounded-2xl p-8">
            <ShieldCheck size={28} className="text-[var(--accent)] mb-3" />
            <h2 className="text-lg font-black text-text mb-2">One step away</h2>
            <p className="text-sm text-muted mb-5">
              {user.active === false
                ? "This account is suspended. Contact us if you think that is a mistake."
                : user.role === "DEALER"
                ? "Set up your business details — name, location, and opening hours — so buyers can see who they are dealing with."
                : !user.handle
                ? "Pick a profile handle on your account page first — it becomes your public profile address."
                : "Confirm your phone number on your account page. It takes a minute, and it is what lets a buyer trust a private seller."}
            </p>
            {user.role === "DEALER" ? (
              <Link href="/business" className="btn btn-dark btn-sm">Complete business details</Link>
            ) : (
              <Link href="/account" className="btn btn-dark btn-sm">Go to my account</Link>
            )}
          </div>
        )}

        {eligible && (
          <>
          {trustPending && (
            <div className="mb-4 rounded-2xl border border-amber-500/40 bg-amber-950/20 px-4 py-3">
              <p className="text-xs font-semibold text-amber-200">
                You can post right now — but finish confirming your{" "}
                {!user.emailVerified && "email"}{!user.emailVerified && !phoneOk && " and "}{!phoneOk && "phone number"}{" "}
                on <Link href="/account" className="underline font-bold">your account page</Link> when
                you get a minute. Buyers see confirmed sellers first.
              </p>
            </div>
          )}
          <div className="bg-surface border border-border rounded-2xl p-5 sm:p-8">
            <SellCarForm />
          </div>
          </>
        )}

        <p className="mt-8 text-xs text-muted">
          Prefer us to handle everything — valuation, photos, paperwork?{" "}
          <Link href="/sell" className="text-[var(--accent)] hover:underline">Use the managed sale</Link>.
        </p>
      </div>
    </div>
  );
}
