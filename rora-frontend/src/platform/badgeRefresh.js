/**
 * The iPhone's icon badge from Rora's authoritative total (`GET
 * /rora/main/push/badge`, notification contract v2 §6). A foreground asks at
 * most every `cooldownMs`; a read asks at once (`force`).
 *
 * An answer that arrives after a session boundary (logout, another account)
 * is dropped: it is the previous account's count, and the boundary already
 * set the badge to 0 (clearNotificationState). So is an answer the server
 * attributes to another account than the one on screen (r5 `account`), or one
 * with no account at all. Signed out, nothing is asked. An unknown total
 * (`{ badge: null }`, an error, a server without the route) leaves the badge
 * as it is; it is never set to a made-up 0.
 */
export function createBadgeRefresher({ fetchBadge, setBadge, boundary, cooldownMs = 15_000, now = Date.now }) {
  let last = -Infinity;
  return async function refresh({ force = false } = {}) {
    const account = boundary.account();
    if (account == null) return "signed_out";
    if (!force && now() - last < cooldownMs) return "cooldown";
    last = now();
    const generation = boundary.capture();
    let answer;
    try {
      answer = await fetchBadge();
    } catch {
      return "unknown";
    }
    if (!boundary.current(generation)) return "stale";
    if (answer?.account == null || String(answer.account) !== String(account)) return "foreign";
    const badge = answer.badge;
    if (!Number.isInteger(badge) || badge < 0) return "unknown";
    await setBadge(badge);
    return "applied";
  };
}
