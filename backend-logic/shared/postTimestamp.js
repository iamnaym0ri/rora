/** rora_posts.created_at/updated_at store UTC wall-clock values in PostgreSQL
 * timestamp WITHOUT time zone columns (UTC database/writer sessions). This
 * formatter is only for those columns, not arbitrary timezone-free dates.
 * Preserve microseconds and already qualified timestamps; Date.toISOString()
 * would truncate precision and local Date parsing would shift the instant.
 */
export function serializeUtcPostTimestamp(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (typeof value !== "string") return null;
  const text = value.replace(" ", "T");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?$/.test(text)) return null;
  const qualified = /(?:Z|[+-]\d{2}:?\d{2})$/.test(text) ? text : `${text}Z`;
  return Number.isFinite(Date.parse(qualified)) ? qualified : null;
}
