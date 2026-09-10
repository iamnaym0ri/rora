/**
 * What the owner of a Verse actually set — from a `verses` row alone.
 *
 * THE PROBLEM THIS SOLVES. A Verse has two possible homes for its owner
 * surface, and which one is authoritative depends on the lane it is on:
 *
 *   LEGACY     `verses.builder_config` is the surface. Owner edits write it
 *              and recompile the payload in the same statement.
 *   CANONICAL  `verse_configs.config.builderSurface` is the surface, and
 *              `verses.builder_config` is FROZEN at cutover — a DB trigger
 *              (VL018) refuses to update it. Owner edits write Config Core and
 *              stamp `verses.compiled_payload` co-transactionally.
 *
 * Every display reader holds a `verses` row and read `builder_config` from it.
 * On a canonical Verse that is the pre-cutover snapshot, so an owner's edit —
 * a rename, a tagline, a description, a picture — was written, acknowledged,
 * and then never shown anywhere. Measured on production 2026-09-10: 4 of 42
 * active canonical Verses already disagreed with their frozen column, across
 * `tagline`, `showcase`, `designProfile` and `reader`.
 *
 * WHY NOT JUST READ CONFIG CORE. The readers that need this most are list
 * projections — the Overview folds 37 memberships on a 30-second poll — and a
 * per-Verse authority query there is a query per card. The compiled payload is
 * already being read, already stamped in the same transaction as the config,
 * and now carries the surface it was compiled from.
 *
 * WHY THE AUTHORITY IS DECLARED RATHER THAN INFERRED. "Prefer whichever value
 * is non-empty" looks tempting and is wrong in both directions: a canonical
 * owner CHANGING an existing value would keep losing to the frozen copy, and a
 * legacy Verse whose `builder_config` was repaired directly in the database
 * (which has happened — operator-applied Verse artwork) would lose the repair
 * to a stale payload. So the writer stamps `manifest.configAuthority` and this
 * reads it. Absent, or anything other than `canonical`, means the column wins,
 * which is exactly the behaviour every reader had before.
 */

const EMPTY = Object.freeze({});

function plainObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

/** True when this payload's own surface outranks `verses.builder_config`. */
export function payloadOwnsSurface(compiledPayload) {
  const manifest = plainObject(compiledPayload?.manifest);
  if (!manifest || manifest.configAuthority !== "canonical") return false;
  return !!plainObject(manifest.builderSurface);
}

/**
 * The current owner surface for a Verse row.
 *
 * @param {object} verse a `verses` row (or a projection carrying
 *   `builder_config` and `compiled_payload`)
 * @returns {object} never null, so callers can read fields directly
 */
export function effectiveBuilderSurface(verse) {
  if (payloadOwnsSurface(verse?.compiled_payload)) {
    return verse.compiled_payload.manifest.builderSurface;
  }
  return plainObject(verse?.builder_config) || EMPTY;
}

/**
 * The same answer from PROJECTED parts, for callers that deliberately avoid
 * pulling a whole `compiled_payload` column. `manifest` here is
 * `compiled_payload->manifest` — projecting `manifest->builderSurface` and
 * `manifest->configAuthority` alone is enough.
 */
export function effectiveBuilderSurfaceFromParts({ builderConfig = null, manifest = null } = {}) {
  const block = plainObject(manifest);
  if (block && block.configAuthority === "canonical") {
    const surface = plainObject(block.builderSurface);
    if (surface) return surface;
  }
  return plainObject(builderConfig) || EMPTY;
}

/** Stamp a compiled payload as carrying the authoritative surface. */
export function markPayloadSurfaceAuthority(compiledPayload) {
  const manifest = plainObject(compiledPayload?.manifest);
  if (!manifest) return compiledPayload;
  manifest.configAuthority = "canonical";
  return compiledPayload;
}
