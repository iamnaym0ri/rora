import { getPacketVerseIdentity } from './joinedVerseBundles.js';

// Activate only with the reviewed combined release and its counts migration.
export const POST_COUNTS_RELEASE = Object.freeze({ enabled: true, contract: 'walkthrough-2026-11-04.17' });
export const COUNT_ACTIONS = Object.freeze({ likeCount: 'like', commentCount: 'comments', shareCount: 'shares' });
// Release 2.2.19n (owner, 20 Nov: N3): the refresh also brings views and saves when the server sends them (it did,
// and they stayed frozen until the feed reloaded). They are optional: a row without them still updates the rest.
export const OPTIONAL_COUNT_ACTIONS = Object.freeze({ viewCount: 'view', saveCount: 'save' });
const ALL_COUNT_ACTIONS = Object.freeze({ ...COUNT_ACTIONS, ...OPTIONAL_COUNT_ACTIONS });
export const validPostCount = value => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const postId = value => typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? value : null;

// contentId may be a native work ID. Only a canonical Main post action identifies
// the reference accepted by the counts endpoint; never borrow a Verse/persona ID.
export function packetCountPostId(packet) {
  const ids = new Set();
  for (const action of packet?.payload?.actions || []) {
    const match = typeof action.endpoint === 'string' && action.endpoint.match(/^\/rora\/main\/(?:feed\/posts|content)\/([1-9]\d*)\/(?:like|interaction)$/);
    if (match && postId(match[1])) ids.add(match[1]);
  }
  return ids.size === 1 ? [...ids][0] : null;
}

export const hasPostCounts = data => data != null && Object.hasOwn(data, 'counts');
export function validatedPostCounts(counts, expectedId) {
  if (!expectedId || postId(counts?.postId) !== expectedId || !Object.keys(COUNT_ACTIONS).every(key => validPostCount(counts[key]))) return null;
  if (typeof counts.measuredAt !== 'string' || !Number.isFinite(Date.parse(counts.measuredAt))) return null;
  return counts;
}

// Release 2.2.19k (contract S1.1): the like route's answer carries the post's fresh engagement; its star (Showcase) or
// like count is the newest number there is. Older servers answer with counts or likeCount, as before.
function engagementLikeCount(engagement) {
  const reaction = engagement && typeof engagement === 'object' ? engagement.stars || engagement.likes : null;
  return validPostCount(reaction?.count) ? reaction.count : null;
}

export function acknowledgedLikeCount(data, packet, previous) {
  const fromEngagement = engagementLikeCount(data?.engagement);
  if (fromEngagement !== null) return fromEngagement;
  if (hasPostCounts(data)) return validatedPostCounts(data.counts, packetCountPostId(packet))?.likeCount ?? previous;
  return validPostCount(data?.likeCount) ? data.likeCount : previous;
}

// A count read owns totals only, never liked/saved flags, uncertainty or access.
// A mutation or newer count read retires only the fields it changed.
export function prepareCountUpdates(packets, items, versions, snapshot) {
  const rows = new Map();
  for (const item of items || []) {
    if (!postId(item?.postId) || rows.has(item.postId)) return new Map();
    rows.set(item.postId, item.counts);
  }
  const updates = new Map();
  for (const packet of packets) {
    const id = packetCountPostId(packet);
    const counts = validatedPostCounts(rows.get(id), id);
    if (!counts) continue;
    const fields = {};
    for (const [field, action] of Object.entries(ALL_COUNT_ACTIONS)) {
      if (!validPostCount(counts[field])) continue; // only an optional count can be absent here
      const key = `count:${field}`;
      if (versions.changed(packet, action, snapshot) || versions.changed(packet, key, snapshot)) continue;
      fields[field] = { value: counts[field], version: versions.advance(packet, key) };
    }
    if (Object.keys(fields).length) updates.set(String(packet.packetId), fields);
  }
  return updates;
}

export function countUpdateCurrent(packet, field, update, versions, snapshot) {
  return update && versions.current(packet, `count:${field}`, update.version) && !versions.changed(packet, ALL_COUNT_ACTIONS[field], snapshot);
}

export function applyCountUpdates(packet, updates, versions, snapshot) {
  const fields = updates.get(String(packet.packetId));
  const stats = {};
  for (const [field, update] of Object.entries(fields || {})) {
    if (countUpdateCurrent(packet, field, update, versions, snapshot)) stats[field] = update.value;
  }
  return Object.keys(stats).length ? { ...packet, payload: { ...packet.payload, stats: { ...packet.payload?.stats, ...stats } } } : packet;
}

const verseId = value => typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value) ? value : null;

// 2.2.19y (owner, 23 Nov): the Verse whose `verse.stats:<id>` topic carries a post's counts. A built-in Verse's post
// (Aesthetic etc.) has no numeric verseId, so the server names its predefined row in `verse.statsVerseId`; a user
// Verse's equals its verseId. Kept out of getPacketVerseIdentity: there `verseId != null` means a user Verse.
export function packetStatsVerseId(packet) {
  const id = value => (typeof value === 'string' || typeof value === 'number') ? verseId(String(value)) : null;
  return id(packet?.verse?.statsVerseId) ?? id(getPacketVerseIdentity(packet).verseId);
}

/** The posts on screen in order, each with its Verse when the card names one (`data-count-verse-id`). */
export function visibleCountPosts(root, viewport = { width: innerWidth, height: innerHeight }) {
  if (!root || !root.getClientRects().length || root.closest('[inert], [hidden], [aria-hidden="true"]')) return [];
  const bounds = root.getBoundingClientRect();
  const top = Math.max(0, bounds.top), bottom = Math.min(viewport.height, bounds.bottom);
  const left = Math.max(0, bounds.left), right = Math.min(viewport.width, bounds.right);
  if (bottom <= top || right <= left) return [];
  return [...root.querySelectorAll('[data-count-post-id]')].filter(node => {
    if (!node.getClientRects().length) return false;
    const rect = node.getBoundingClientRect();
    return rect.bottom > top && rect.top < bottom && rect.right > left && rect.left < right;
  }).map(node => ({ postId: postId(node.dataset.countPostId), verseId: verseId(node.dataset.countVerseId) })).filter(post => post.postId);
}

export function visibleCountPostIds(root, viewport) {
  return [...new Set(visibleCountPosts(root, viewport).map(post => post.postId))];
}

// List 04 item 3 (owner, 23 Nov): the Joined feed's counts live, not polled. The Verses of the posts on screen are
// subscribed (verse.stats:<verseId>, through the one shared hub, verses/useVerseLiveStats.js): at most
// LIVE_STATS_MAX_VERSES, in screen order, dropped when they leave it. While a Verse's subscription stands (confirmed,
// the stream open), its posts' counts arrive as events and the count read is a fallback at most every
// LIVE_COUNTS_FALLBACK_MS; without a stream, or for a Verse whose topic is refused or not subscribed, it stays 30 s.
export const LIVE_STATS_MAX_VERSES = 8;
export const COUNTS_POLL_MS = 30_000;
export const LIVE_COUNTS_FALLBACK_MS = 60_000;

/** The Verses to subscribe for the posts on screen: distinct, in screen order, at most `max`. */
export function liveStatsVerseIds(posts, max = LIVE_STATS_MAX_VERSES) {
  const ids = [];
  for (const post of Array.isArray(posts) ? posts : []) {
    const id = verseId(post?.verseId == null ? '' : String(post.verseId));
    if (id && !ids.includes(id)) ids.push(id);
    if (ids.length >= max) break;
  }
  return ids;
}

/**
 * Whether a timed (30 s) tick reads this post: always when its Verse is not covered by live stats; when it is, once
 * the fallback is due (half a tick early, so a tick that comes a moment soon still counts).
 */
export function countReadDue({ covered = false, lastReadAt = null, now = Date.now(), pollMs = COUNTS_POLL_MS, fallbackMs = LIVE_COUNTS_FALLBACK_MS } = {}) {
  if (!covered) return true;
  return lastReadAt == null || now - lastReadAt >= fallbackMs - pollMs / 2;
}

export function createVisibleCountsReader({ get, visibleIds, current, capture, apply, due = ids => ids }) {
  let stopped = false, running = false, controller;
  const live = () => !stopped && current();
  return {
    // `reason`: 'interval' (the timed tick) or what asked for a read now; `due` picks what this read covers.
    async read(reason = 'interval') {
      if (!live() || running) return;
      const ids = due([...new Set(visibleIds())].filter(id => postId(id)), reason);
      if (!ids.length) return;
      running = true; controller = new AbortController();
      const snapshot = capture();
      try {
        for (let index = 0; index < ids.length && live(); index += 50) {
          const visible = new Set(visibleIds());
          const batch = ids.slice(index, index + 50).filter(id => visible.has(id));
          if (!batch.length) continue;
          const response = await get('/rora/main/content/counts', { params: { postIds: batch.join(',') }, signal: controller.signal, timeout: 15000 });
          if (!live()) return;
          const nowVisible = new Set(visibleIds());
          if (Array.isArray(response?.data?.items)) apply(response.data.items.filter(item => batch.includes(item.postId) && nowVisible.has(item.postId)), snapshot);
        }
      } catch { /* Quiet read: failures and opaque nulls keep the last known totals. */ }
      finally { running = false; }
    },
    stop() { stopped = true; controller?.abort(); },
  };
}
