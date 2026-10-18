/**
 * MAIN-B5 §12 (C5-12): the Verse Library's sections, in the owner's order
 * (decision 2026-10-17): Predefined → Public → Invite-only → First generation,
 * Verses A–Z within each.
 *
 * `library_section` is SHELF placement only. Admission stays `join_mode` and
 * the existing join/preview guards; nothing here grants access.
 *
 * Predefined = the Car, Tech and Anime Verses, by their immutable audited IDs
 * with the slug pinned (MAIN-B4 catalog inventory). Aesthetic is not among
 * them: B5-12.2 makes it an ordinary public Verse.
 */
export const LIBRARY_SECTIONS = Object.freeze(["predefined", "public", "invite_only", "first_generation"]);

const PREDEFINED_LIBRARY_VERSES = new Map([[2, "tech"], [3, "anime"], [4, "car"]]);

/**
 * @param {{ verse_id, slug, is_predefined, catalog_generation, catalog_section }} row
 * @returns {"predefined"|"public"|"invite_only"|"first_generation"}
 */
export function librarySection(row) {
  const id = Number(row?.verse_id);
  if (row?.is_predefined === true && PREDEFINED_LIBRARY_VERSES.get(id) === String(row?.slug || "").toLowerCase()) {
    return "predefined";
  }
  if (row?.catalog_generation === "first_generation") return "first_generation";
  return row?.catalog_section === "public" ? "public" : "invite_only";
}
