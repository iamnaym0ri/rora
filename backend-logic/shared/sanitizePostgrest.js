/**
 * Escape characters that have meaning in PostgREST filter syntax.
 * Apply to user-supplied values before interpolation into .or(), .filter(), .ilike() strings.
 */
export function sanitizePostgrestValue(value) {
  if (typeof value !== 'string') return value;
  return value.replace(/[(),.:]/g, '');
}
