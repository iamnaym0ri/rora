/**
 * Reading the founding marker off whatever Verse shape a surface holds
 * (Track A / A2c, R1). Separate from the badge component so both can be
 * imported without tripping fast refresh.
 *
 * The marker is display-only metadata. Nothing here decides access, and no
 * caller should use it to.
 */

/** The founding date from any Verse-ish object, snake or camel, or null. */
export function foundingAtOf(...sources) {
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    const raw = source.foundingAt ?? source.founding_at
      ?? source.verse?.foundingAt ?? source.verse?.founding_at;
    if (raw) return raw;
  }
  return null;
}

export function isFoundingVerse(...sources) {
  return foundingAtOf(...sources) !== null;
}
