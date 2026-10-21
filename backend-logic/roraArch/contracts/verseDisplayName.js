import { effectiveBuilderSurface } from "../../verseArch/shared/verseOwnerSurface.js";

/**
 * A Verse's official display name, by one rule (U11: never the slug while a
 * real name exists): the compiled name, then the owner's builder name, then the
 * slug made readable, then "Verse".
 *
 * Extracted unchanged from the membership payload (Overview, Joined, cards) so
 * that the Reader runtime's official title and the invite notification name a
 * Verse exactly as Main does (VERSE-B6 C6-ID.F1, F3). Accepts a `verses` row or
 * the membership service's projected shape (`compiledName`).
 */
export function humanizeVerseSlug(slug) {
  return String(slug || "")
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function verseDisplayName(verse) {
  const compiled = String(verse?.compiledName ?? verse?.compiled_payload?.name ?? "").trim();
  if (compiled) return compiled;
  const builder = String(effectiveBuilderSurface(verse).name || "").trim();
  if (builder) return builder;
  return humanizeVerseSlug(verse?.slug) || "Verse";
}
