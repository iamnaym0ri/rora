/**
 * The iPhone's icon badge, from the server's total (notificationBridge.js).
 *
 * Two asks can be in flight: the foreground sync, and a read here, which skips
 * the sync's cooldown. Their answers can land in either order. Each ask takes
 * the next number, and an answer older than the last one applied is dropped,
 * since it would put back a count the newer answer replaced. A newer ask that
 * fails applies nothing, so an older answer can still land.
 *
 * The session boundary is captured before asking. A logout or account change
 * clears the badge (clearNotificationState, on the boundary's reset), so an
 * answer that lands after one belongs to the previous account and is dropped;
 * its count never comes back on the icon.
 *
 * An unknown total (null, not a whole number, negative) or a failed ask leaves
 * the badge as it is; it is never set to a made-up 0. A real 0 clears it.
 *
 * No imports, so node can test it without Capacitor or axios.
 */
export function createBadgeSync({ boundary, fetchTotal, apply }) {
  let issued = 0;
  let applied = 0;
  return async function refresh() {
    const sequence = ++issued;
    const generation = boundary.capture();
    try {
      const total = await fetchTotal();
      if (!Number.isInteger(total) || total < 0) return;
      if (!boundary.current(generation) || sequence < applied) return;
      // Before the await: an older answer that lands while this one is being
      // applied must already see it.
      applied = sequence;
      await apply(total);
    } catch {
      // Unknown: the badge stays as it is.
    }
  };
}
