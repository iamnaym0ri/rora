export function buildVersePreviewPath(slug) {
  const cleanSlug = String(slug || "").trim();
  if (!cleanSlug) return "/main/verses";
  return `/main/${encodeURIComponent(cleanSlug)}/preview`;
}
