/**
 * The iPhone's icon badge, from Rora's authoritative total (`GET
 * /rora/main/push/badge`, notification contract v2 §6, r5). The one owner of
 * the badge's scheduling: notificationBridge.js asks through this only.
 *
 * - A foreground asks at most every `cooldownMs`; a read here or a confirmed
 *   registration asks at once (`force`). Signed out, nothing is asked.
 * - Two asks can be in flight (a foreground and a read), and their answers can
 *   land in either order. Each ask takes the next number, and an answer older
 *   than the last one applied is dropped, since it would put back a count the
 *   newer answer replaced. A newer ask that fails applies nothing, so an older
 *   answer can still land.
 * - The session boundary is captured before asking. A logout or account change
 *   clears the badge (clearNotificationState, on the boundary's reset), so an
 *   answer that lands after one belongs to the previous account and is
 *   dropped; its count never comes back on the icon. The server also names
 *   the session's account (r5 `account`): an answer for another account than
 *   the one on screen, or for none, is never applied.
 * - An unknown total (null, not a whole number, negative) or a failed ask
 *   leaves the badge as it is; it is never set to a made-up 0. A real 0 clears
 *   it. A shell without setBadgeCount changes nothing and does not throw.
 *
 * No imports, so node can test it without Capacitor or axios.
 */
export function createBadgeSync({ boundary, fetchBadge, apply, cooldownMs = 15_000, now = Date.now }) {
  let issued = 0;
  let applied = 0;
  let last = -Infinity;
  return async function refresh({ force = false } = {}) {
    const account = boundary.account();
    if (account == null) return "signed_out";
    if (!force && now() - last < cooldownMs) return "cooldown";
    last = now();
    const sequence = ++issued;
    const generation = boundary.capture();
    let answer;
    try {
      answer = await fetchBadge();
    } catch {
      return "unknown";
    }
    if (!boundary.current(generation)) return "stale";
    if (answer?.account == null || String(answer.account) !== String(account)) return "foreign";
    const total = answer.badge;
    if (!Number.isInteger(total) || total < 0) return "unknown";
    if (sequence < applied) return "older";
    // Before the await: an older answer that lands while this one is being
    // applied must already see it.
    applied = sequence;
    try {
      await apply(total);
    } catch {
      return "unknown";
    }
    return "applied";
  };
}
