// Doctor pages live at bookmydoc.online/<slug>. These words are taken by the
// app's own pages (or kept for ones coming soon), so no doctor can have them.
export const RESERVED_SLUGS = new Set([
  "_next", "admin", "api", "app", "appointment", "auth", "b", "blog", "book", "c", "d",
  "desk", "dev", "doctor", "doctors", "forgot-password", "help", "join", "login", "logout",
  "manifest.webmanifest", "patient", "pricing", "privacy", "register", "reset-password",
  "settings", "shop", "signup", "super-admin", "support", "terms", "v",
]);

export function isReservedSlug(slug: string) {
  return RESERVED_SLUGS.has(slug.toLowerCase());
}
