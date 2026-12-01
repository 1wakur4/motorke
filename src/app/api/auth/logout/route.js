// src/app/api/auth/logout/route.js
import { destroySession } from "@/lib/auth";
import { NextResponse } from "next/server";
import { siteRedirectUrl } from "@/lib/request-origin";

export async function POST(request) {
  await destroySession(request);
  return NextResponse.redirect(siteRedirectUrl("/login", request), 303);
}
