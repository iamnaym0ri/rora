/**
 * THE AUTHOR-APPLIED CONTENT WARNING.
 *
 * One place that decides what a content warning is, because it is read on the
 * way in (an unvalidated multipart `meta` object) and on the way out (a stored
 * `metadata` JSONB blob), and those two answers drifting apart is exactly how
 * the feature came to be half-built:
 *
 *   - both composers have written `metadata.contentWarning` for a long time
 *   - the feed card has had a blur and a `feed.showSensitive` setting for just
 *     as long
 *   - nothing ever connected them, so every marked post rendered unblurred
 *
 * The create route has no request schema at all — `versePostCreateSchema.js`
 * exists and nothing imports it — so the value arriving from a client can be
 * any JSON. `meta.contentWarning ?? false` defended only against null and
 * undefined; a client sending the string `"true"` stored a string, and a reader
 * testing `=== true` then ignored it. The author's mark was accepted and
 * silently dropped.
 */

/** Interpret whatever arrived as the boolean an author meant. */
export function readContentWarning(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const text = value.trim().toLowerCase();
    if (text === "true" || text === "1" || text === "yes") return true;
    if (text === "false" || text === "0" || text === "no" || text === "") return false;
  }
  if (typeof value === "number") return value === 1;
  return false;
}

/**
 * Whether a stored post carries a warning.
 *
 * Strict: only a real `true` counts. A post written before the warning existed
 * has no key at all and is not sensitive, which is what it has always rendered
 * as — reading it this way relabels nothing.
 */
export function isSensitiveMetadata(metadata) {
  return metadata?.contentWarning === true;
}
