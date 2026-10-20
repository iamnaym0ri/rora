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

/**
 * MAIN-B5 round 2 (C5-2.10, B5-2.10.1/10.2): the Library also shows one shelf
 * per recipe, titled "‹Recipe› Recipe Verses", between Invite-only and First
 * generation, A–Z by title. These are the recipes in production (live
 * `verse_recipe_instances`, 2026-10-19).
 */
export const LIBRARY_RECIPE_SHELVES = Object.freeze([
  ["channel_hub", "Channel Hub"],
  ["collection_atlas", "Collection Atlas"],
  ["discovery_loop", "Discovery Loop"],
  ["hearth", "Hearth"],
  ["open_hours", "Open Hours"],
  ["reader", "Reader"],
  ["showcase_wall", "Showcase Wall"],
].map(([recipeKey, label]) => Object.freeze({ key: `recipe:${recipeKey}`, kind: "recipe", recipeKey, title: `${label} Recipe Verses` }))
  .sort((a, b) => a.title.localeCompare(b.title, "en")));

/**
 * Every shelf, in the owner's order: Predefined, Public, Invite-only, the
 * recipe shelves, then First generation last. `key` is what `library_shelves`
 * and the `section` filter use. A client hides a shelf with no visible Verse.
 */
export const LIBRARY_SHELVES = Object.freeze([
  Object.freeze({ key: "predefined", kind: "predefined", recipeKey: null, title: "Predefined" }),
  Object.freeze({ key: "public", kind: "access", recipeKey: null, title: "Public" }),
  Object.freeze({ key: "invite_only", kind: "access", recipeKey: null, title: "Invite-only" }),
  ...LIBRARY_RECIPE_SHELVES,
  Object.freeze({ key: "first_generation", kind: "generation", recipeKey: null, title: "First generation" }),
]);

const RECIPE_SHELF_KEYS = new Set(LIBRARY_RECIPE_SHELVES.map((shelf) => shelf.key));
export const LIBRARY_SHELF_KEYS = Object.freeze(LIBRARY_SHELVES.map((shelf) => shelf.key));

/**
 * Every shelf a row appears on (B5-2.10.2). A Public or Invite-only Verse is
 * also on its recipe's shelf; Predefined and First generation Verses are on
 * that one shelf only. Placement only: admission never changes.
 *
 * @param {{ library_section, recipe_key }} row  `library_section` from librarySection()
 * @returns {string[]} shelf keys in LIBRARY_SHELVES order
 */
export function libraryShelves(row) {
  const section = row?.library_section || librarySection(row);
  if (section === "predefined" || section === "first_generation") return [section];
  const recipeShelf = `recipe:${String(row?.recipe_key || "").trim().toLowerCase()}`;
  return RECIPE_SHELF_KEYS.has(recipeShelf) ? [section, recipeShelf] : [section];
}
