import { resourceCache as defaultCache } from "../../platform/resourceCache.js";

/**
 * The Joined feed's first page, kept per account across app restarts
 * (refinement list 03 A4). A cold start shows it on the first frame, then the
 * feed reads its first page again quietly and that answer replaces it whole
 * (a post removed meanwhile drops out). Kept in resourceCache (persisted,
 * bounded, per account, cleared on logout, the account's removal and a
 * restriction). A block forgets it (profileCacheForget.js), as does a feed
 * the server refuses.
 */
export const FEED_FIRST_PAGE_KEY = "feed.joined.first";
const MAX_PACKETS = 30;

export function readFeedFirstPage(account, cache = defaultCache) {
  if (account == null || account === "") return null;
  const data = cache.data(String(account), FEED_FIRST_PAGE_KEY, null);
  if (!data || !Array.isArray(data.packets) || !data.packets.length) return null;
  return {
    packets: data.packets,
    nextCursor: typeof data.nextCursor === "string" && data.nextCursor ? data.nextCursor : null,
    hasMore: data.hasMore === true,
  };
}

export function keepFeedFirstPage(account, { packets, nextCursor = null, hasMore = false } = {}, cache = defaultCache) {
  if (account == null || account === "" || !Array.isArray(packets)) return;
  if (!packets.length) { cache.remove(String(account), FEED_FIRST_PAGE_KEY); return; }
  cache.put(String(account), FEED_FIRST_PAGE_KEY, {
    packets: packets.slice(0, MAX_PACKETS),
    nextCursor: nextCursor || null,
    hasMore: Boolean(hasMore && nextCursor),
  });
}

export function forgetFeedFirstPage(account, cache = defaultCache) {
  if (account == null || account === "") return;
  cache.remove(String(account), FEED_FIRST_PAGE_KEY);
}
