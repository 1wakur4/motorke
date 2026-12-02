/**
 * Routes that are pure account tasks: sign in, sign up, email verification,
 * password reset. These render as bare, focused pages — no marketing nav,
 * no footer, no cookie banner, no mobile tab bar — so the only decisions on
 * screen are "continue" (Google or email) and "cancel".
 */
export const AUTH_ROUTES = ["/login", "/signup", "/verify", "/forgot-password", "/reset-password"];

export function isAuthRoute(pathname) {
  if (!pathname) return false;
  return AUTH_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}
