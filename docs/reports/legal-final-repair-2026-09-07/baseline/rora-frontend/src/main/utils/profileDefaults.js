export const DEFAULT_PFP_URL =
  import.meta.env.VITE_DEFAULT_PFP_URL
  || "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg";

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
