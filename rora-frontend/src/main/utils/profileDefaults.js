/**
 * The fallback avatar, served from Rora's own origin.
 *
 * This was a hotlink to `i.pinimg.com`, so every profile rendered without a
 * picture was a request to Pinterest's CDN carrying the device's IP and
 * User-Agent — and the asset was never rights-cleared for the use. A root-
 * relative path resolves against the site on the web and against the packaged
 * bundle in the native app, so neither one leaves the origin.
 */
export const DEFAULT_PFP_URL =
  import.meta.env.VITE_DEFAULT_PFP_URL
  || "/brand/default-avatar.png";

export function normalizeImageSource(value) {
  const source = String(value || "").trim();
  if (!source) return "";
  const lowered = source.toLowerCase();
  if (lowered === "null" || lowered === "undefined") return "";
  return source;
}

export function normalizeAvatarSource(value) {
  return normalizeImageSource(value) || DEFAULT_PFP_URL;
}

export function normalizeBioText(value) {
  const bio = String(value || "").trim();
  if (!bio) return "";
  if (bio.toLowerCase() === "add bio") return "";
  return bio;
}
