/**
 * MAIN-B5 C5-3.01 (B5-3.01.5): a Verse's OWN description, by the one rule the
 * Verse preview's info (where the owner reads it in full) already uses
 * (`verseArch/verseService.js` buildVersePreviewPayload): the showcase
 * description, then the surface description. Pass the Verse's authoritative
 * surface (`effectiveBuilderSurface`). Empty string when it has none; the card
 * then shows "No description yet", never a placeholder.
 */
export function verseOwnDescription(surface) {
  const showcase = surface?.showcase && typeof surface.showcase === "object" ? surface.showcase : {};
  return String(showcase.description || surface?.description || "").trim();
}
