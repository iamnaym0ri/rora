/**
 * DELIVERY ORDER FOR VERSE MESSAGES (contract §3.2).
 *
 * `created_at` is immutable submission time. `visible_at` is delivery time:
 * equal to `created_at` for an unheld row, NULL while a media admission holds
 * the row, and stamped at release under the conversation lock. Recipient
 * unread counts and "latest message" reads use `visible_at`, so a held message
 * is never counted or previewed, and a released one is counted once, after
 * whatever the recipient had already read.
 *
 * History paging (`before`) stays on `created_at`.
 *
 * ROLLBACK SAFETY. If the column is absent (migration not applied, or rolled
 * back), Postgres answers 42703 and these readers fall back to the legacy
 * `created_at` query. The fallback cannot expose held media: holds are
 * enforced by `moderation_subject_state`, the read filter and the byte
 * authority, independently of this column.
 */

export const DELIVERY_COLUMN = "visible_at";

export function isMissingDeliveryColumn(error) {
  if (!error) return false;
  const message = String(error.message || error.details || "");
  return error.code === "42703" || error.code === "PGRST204" || /visible_at/.test(message);
}

/**
 * Run `build(useDeliveryOrder)` and await it; on a missing-column error run it
 * again in legacy mode. `build` returns a Supabase query (thenable).
 */
export async function withDeliveryOrder(build) {
  const first = await build(true);
  if (first?.error && isMissingDeliveryColumn(first.error)) return build(false);
  return first;
}
