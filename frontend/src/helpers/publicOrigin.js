/**
 * Origin used for public share links (/l/{slug}/instagram).
 * Prefer VITE_PUBLIC_APP_ORIGIN in production so local CRM doesn't copy localhost URLs.
 */
export function getPublicAppOrigin() {
  const fromEnv = String(import.meta.env.VITE_PUBLIC_APP_ORIGIN || "")
    .trim()
    .replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return "";
}
