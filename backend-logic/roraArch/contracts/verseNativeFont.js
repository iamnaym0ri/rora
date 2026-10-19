/**
 * A Verse's own display (title) font stack, as its compiled design names it:
 * the design-token display font, then the theme-token one. Null when the Verse
 * names none (predefined Verses: their `fontClass` comes from verse_metadata).
 *
 * One rule, shared by the membership payload (`identity.nativeFontFamily`) and,
 * since MAIN-B5 C5-8.1, the Joined-feed packet (`verse.identity`).
 */
export function nativeFontFamilyOf(verse) {
  const candidates = [
    verse?.designFontDisplay,
    verse?.themeFontDisplay,
    verse?.compiled_payload?.manifest?.runtime?.designTokens?.fontDisplay,
    verse?.compiled_payload?.manifest?.runtime?.themeTokens?.fontDisplay,
  ];
  for (const candidate of candidates) {
    const fontFamily = String(candidate || "").trim();
    if (fontFamily) return fontFamily;
  }
  return null;
}
