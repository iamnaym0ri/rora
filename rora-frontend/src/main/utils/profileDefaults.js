export function normalizeImageSource(value) {
  const source = String(value || "").trim();
  if (!source) return "";
  const lowered = source.toLowerCase();
  if (lowered === "null" || lowered === "undefined") return "";
  return source;
}

export function normalizeBioText(value) {
  const bio = String(value || "").trim();
  if (!bio) return "";
  if (bio.toLowerCase() === "add bio") return "";
  return bio;
}
