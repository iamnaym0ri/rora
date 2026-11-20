import { useEffect, useState } from 'react';

// Release 2.2.19n (owner, 20 Nov: N3): "make sure stats actually increase both in verse and in joined verse feed and
// they always stay linked". Every surface that changes a post's numbers (a view, a share, a star or like, a save, a
// comment) publishes what it now knows here; every surface showing the same post (the Joined feed card and its open
// overlay, the work inside its Verse) takes it at once. The server's next read takes over again, as before.
//
// A patch speaks the recipe-stats vocabulary (recipeStats.js): reactionCount, reacted, commentCount, shareCount,
// saveCount, saved, viewCount. Patches are keyed by account and post, so a switched account never sees another's.

const listeners = new Set();
const POST_ID = /^[1-9]\d{0,18}$/;
const keyOf = (accountId, postId) => `${accountId ?? ''}:${postId ?? ''}`;

export function publishPostStats(accountId, postId, patch, { source = null } = {}) {
  const id = String(postId ?? '');
  if (!POST_ID.test(id) || !patch || typeof patch !== 'object') return;
  const event = { key: keyOf(accountId, id), postId: id, patch: { ...patch }, source };
  for (const listener of [...listeners]) {
    try { listener(event); } catch { /* one surface must never stop another */ }
  }
}

export function subscribePostStats(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const finite = (value) => typeof value === 'number' && Number.isFinite(value);

// Views and shares only grow, so of a guess and an older number the larger is the newer. A number the server just
// answered (`exact: true`) is taken as it is, which also takes back an early +1 the server didn't count.
// Everything else is the event's own value.
const grow = (current, value, exact) => (exact ? Math.max(0, value) : Math.max(Number(current) || 0, value));

export function applyPostStatsPatch(stats, patch) {
  if (!stats || !patch) return stats;
  const next = { ...stats };
  for (const field of ['viewCount', 'shareCount']) {
    if (finite(patch[field])) next[field] = grow(stats[field], patch[field], patch.exact === true);
  }
  for (const field of ['reactionCount', 'commentCount', 'saveCount']) {
    if (finite(patch[field])) next[field] = Math.max(0, patch[field]);
  }
  for (const field of ['reacted', 'saved']) {
    if (typeof patch[field] === 'boolean') next[field] = patch[field];
  }
  return next;
}

/** Everything published for one post since the calling component mounted, merged (newest wins). */
export function useLinkedPostStats(accountId, postId) {
  const key = keyOf(accountId, String(postId ?? ''));
  const [state, setState] = useState({ key, patch: null });
  useEffect(() => subscribePostStats((event) => {
    if (event.key !== key) return;
    // `exact` belongs to the numbers it came with; a later guess must not inherit it.
    setState((previous) => ({ key, patch: { ...(previous.key === key ? previous.patch : null), exact: false, ...event.patch } }));
  }), [key]);
  return state.key === key ? state.patch : null;
}

// The Joined feed keeps posts as packets: a patch is written into the packet the feed holds, the fields
// packetRecipeStats reads first (payload.stats), and the like action's own active flag and the saved flag.
export function applyPostStatsPatchToPacket(packet, patch) {
  if (!packet || !patch) return packet;
  const stats = { ...packet.payload?.stats };
  const recipe = String(packet?.payload?.extra?.feedPresentation?.recipeKey || packet?.verse?.recipeKey || '').toLowerCase();
  if (finite(patch.viewCount)) stats.viewCount = grow(stats.viewCount ?? stats.view_count, patch.viewCount, patch.exact === true);
  if (finite(patch.shareCount)) stats.shareCount = grow(stats.shareCount ?? stats.share_count, patch.shareCount, patch.exact === true);
  if (finite(patch.commentCount)) stats.commentCount = Math.max(0, patch.commentCount);
  if (finite(patch.saveCount)) stats.saveCount = Math.max(0, patch.saveCount);
  if (finite(patch.reactionCount)) {
    stats.likeCount = Math.max(0, patch.reactionCount);
    if (recipe === 'showcase_wall') stats.starCount = Math.max(0, patch.reactionCount);
  }
  const actions = Array.isArray(packet.payload?.actions) && typeof patch.reacted === 'boolean'
    ? packet.payload.actions.map((action) => (action?.key === 'like' ? { ...action, active: patch.reacted } : action))
    : packet.payload?.actions;
  const meta = typeof patch.saved === 'boolean' ? { ...packet.meta, isSaved: patch.saved } : packet.meta;
  return { ...packet, meta, payload: { ...packet.payload, stats, actions } };
}
