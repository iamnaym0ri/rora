// Release 2.2.19k (owner, 19 Nov: B0-B9, C1-C8, D1-D2, E15). The ONE adapter between every recipe stat row and its
// data. The Joined feed cards, the opened post, DMs, Saved, the share preview and the Showcase and Reader work views
// all read their numbers, flags and Verse facts through here, so the server's counts contract is mapped in one place.
//
// What each recipe shows (owner):
//   Showcase  star (the like, as a golden star) · comment (always) · share (public Verses only) · Enter
//   Reader    view · comment (only when the work's discussion is on) · share (public Verses only) · save · Enter
//             Reader has no like and no star anywhere.
//   Others    heart · comment · share, as before, but never share in an invite-only Verse (E15).
//
// FIELD NAMES ASSUMED. Map the server's contract here and nowhere else.
//   A packet (Joined feed, DMs, Saved, share preview, and GET /rora/main/feed/posts/:id/packet):
//     counts      payload.stats.likeCount, commentCount, shareCount, saveCount, viewCount (sent today by
//                 contentDeliveryService; snake_case is read too). A server `starCount` is read first for Showcase.
//                 The visible-counts poll refreshes likeCount, commentCount and shareCount.
//     star        Showcase's star IS the like: the same counter and the same endpoint,
//                 payload.actions[key=like].active / .endpoint (sent today).
//     saved       meta.isSaved (sent today).
//     discussion  payload.stats.discussionEnabled if the server sends it, else
//                 payload.extra.recipeContent.discussionEnabled (sent today for Reader works).
//     visibility  payload.capabilities.canShare (boolean) wins; else verse.visibility ('public' | 'unlisted' |
//                 'invite_only' | 'private'), verse.privacy, or verse.joinMode / verse.join_mode
//                 ('public' | 'link' | 'invite_only'). NOT SENT ON PACKETS TODAY: until one is, the share button
//                 stays as it was, and the server refuses shares of invite-only posts (E15).
//     colour      verse.colour or verse.color: '#rrggbb' / '#rgb', or { background, ink }. NOT SENT TODAY: until it
//                 is, cards keep their default black shell.
//   A Showcase runtime work (normalizeRuntimeWork keeps its entry as work.raw):
//     viewCount (sent today, and the view call's answer), stats.{starCount|likeCount, commentCount, shareCount},
//     starredByMe | likedByMe. Only viewCount is sent today.
//   A Reader runtime work (normalizeWork keeps its post as work.rawPost):
//     saved and discussion.{enabled,total} (sent today), stats.{viewCount, shareCount, saveCount} (not sent today).
//   Inside a Verse the opened work's packet (GET /rora/main/feed/posts/:id/packet, read once by useWorkStats.js)
//   supplies what the work projection lacks.
import { getPacketFeedPresentation } from './joinedVerseBundles.js';

export const RECIPE_SHOWCASE = 'showcase';
export const RECIPE_READER = 'reader';
export const RECIPE_STANDARD = 'standard';

export function recipeOf(recipeKey) {
  const key = String(recipeKey || '').trim().toLowerCase();
  if (key === 'showcase_wall' || key === 'showcase') return RECIPE_SHOWCASE;
  if (key === 'reader') return RECIPE_READER;
  return RECIPE_STANDARD;
}

export function packetRecipe(packet) {
  return recipeOf(getPacketFeedPresentation(packet || {}).recipeKey);
}

const plain = value => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});

function firstCount(...values) {
  for (const value of values) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') continue;
    const count = Number(value);
    if (Number.isFinite(count) && count >= 0) return Math.floor(count);
  }
  return null;
}

function firstFlag(...values) {
  for (const value of values) if (typeof value === 'boolean') return value;
  return null;
}

function likeAction(packet) {
  const actions = Array.isArray(packet?.payload?.actions) ? packet.payload.actions : [];
  return actions.find(action => String(action?.key || '').toLowerCase() === 'like') || null;
}

// 'public', 'invite_only', 'restricted' (unlisted / link only) or null when nothing says.
export function verseAccess(verse) {
  const source = plain(verse);
  const visibility = String(source.visibility ?? source.privacy ?? '').trim().toLowerCase();
  if (visibility) {
    if (visibility === 'public') return 'public';
    if (visibility === 'invite_only' || visibility === 'private') return 'invite_only';
    return 'restricted';
  }
  const joinMode = String(source.joinMode ?? source.join_mode ?? '').trim().toLowerCase();
  if (joinMode === 'public') return 'public';
  if (joinMode === 'invite_only') return 'invite_only';
  if (joinMode) return 'restricted';
  if (source.inviteOnly === true) return 'invite_only';
  return null;
}

// Share follows the Verse. Showcase and Reader share only a public Verse's works (`publicOnly`; inside the Verse their
// server capability already says so), and no recipe offers share in an invite-only Verse (E15). A server capability
// decides first; a Verse nothing describes keeps today's button.
export function shareAvailable(verse, capabilities, { publicOnly = false } = {}) {
  const canShare = plain(capabilities).canShare;
  if (typeof canShare === 'boolean') return canShare;
  const access = verseAccess(verse);
  if (access === null || access === 'public') return true;
  return access === 'invite_only' ? false : !publicOnly;
}

function readerDiscussionEnabled(packet) {
  const content = plain(packet?.payload?.extra?.recipeContent);
  const flag = firstFlag(plain(packet?.payload?.stats).discussionEnabled, content.discussionEnabled,
    plain(plain(packet?.payload?.extra?.metadata).reader).discussionEnabled);
  return flag === null ? true : flag;
}

export function packetRecipeStats(packet, { shareIncrement = 0 } = {}) {
  const recipe = packetRecipe(packet);
  const stats = plain(packet?.payload?.stats);
  const like = likeAction(packet);
  const increment = Math.max(0, Number(shareIncrement) || 0);
  return {
    recipe,
    // The reaction a recipe offers: Showcase's star is the like; Reader has none.
    reaction: recipe === RECIPE_READER ? null : recipe === RECIPE_SHOWCASE ? 'star' : 'like',
    reacted: like?.active === true,
    reactionCount: (recipe === RECIPE_SHOWCASE
      ? firstCount(stats.starCount, stats.star_count, stats.likeCount, stats.like_count)
      : firstCount(stats.likeCount, stats.like_count)) ?? 0,
    reactionEndpoint: typeof like?.endpoint === 'string' && like.endpoint.trim() ? like.endpoint.trim() : null,
    commentsAvailable: recipe === RECIPE_READER ? readerDiscussionEnabled(packet) : true,
    commentCount: firstCount(stats.commentCount, stats.comment_count) ?? 0,
    shareAvailable: shareAvailable(packet?.verse, packet?.payload?.capabilities, { publicOnly: recipe !== RECIPE_STANDARD }),
    shareCount: (firstCount(stats.shareCount, stats.share_count) ?? 0) + increment,
    saved: packet?.meta?.isSaved === true,
    saveCount: firstCount(stats.saveCount, stats.save_count) ?? 0,
    viewCount: firstCount(stats.viewCount, stats.view_count) ?? 0,
    inviteOnly: verseAccess(packet?.verse) === 'invite_only',
  };
}

// The order each recipe's stats are shown in (owner, 19 Nov). Enter always follows them.
export function recipeStatOrder(stats) {
  const share = stats?.shareAvailable ? ['share'] : [];
  if (stats?.recipe === RECIPE_SHOWCASE) return ['star', 'comment', ...share];
  if (stats?.recipe === RECIPE_READER) return ['view', ...(stats.commentsAvailable ? ['comment'] : []), ...share, 'save'];
  return ['like', 'comment', ...share];
}

// A count measured with one saved state, shown after the viewer changed it: one more when they saved since, one
// fewer when they unsaved. Never below zero.
export function acknowledgedCount(count, activeWhenCounted, activeNow) {
  const base = Math.max(0, Number(count) || 0);
  if (Boolean(activeWhenCounted) === Boolean(activeNow)) return base;
  return Math.max(0, base + (activeNow ? 1 : -1));
}

// The opened work inside its Verse: the work projection first where it is the authority (views, the Reader save,
// the Reader discussion), the work's packet (when it was read) for the rest.
export function workRecipeStats(recipeKey, work, packet = null) {
  const recipe = recipeOf(recipeKey);
  const fromPacket = packet ? packetRecipeStats(packet) : null;
  const raw = plain(recipe === RECIPE_READER ? work?.rawPost : work?.raw);
  const own = plain(raw.stats);
  const packetSaved = fromPacket?.saved ?? null;
  const saved = recipe === RECIPE_READER ? work?.saved === true : packetSaved === true;
  const discussion = plain(work?.discussion);
  const ownComments = recipe === RECIPE_READER && discussion.enabled === true ? firstCount(discussion.total) : null;
  // Views only grow, so of two reads the larger is the newer.
  const views = [firstCount(work?.viewCount, own.viewCount, own.view_count), fromPacket?.viewCount ?? null].filter(value => value !== null);
  return {
    recipe,
    reaction: recipe === RECIPE_READER ? null : 'star',
    reacted: fromPacket ? fromPacket.reacted : firstFlag(raw.starredByMe, raw.likedByMe) === true,
    reactionCount: fromPacket?.reactionCount ?? firstCount(own.starCount, own.likeCount, own.like_count) ?? 0,
    reactionEndpoint: fromPacket?.reactionEndpoint
      ?? (/^[1-9]\d*$/.test(String(work?.id ?? '')) ? `/rora/main/feed/posts/${work.id}/like` : null),
    commentCount: ownComments ?? fromPacket?.commentCount ?? firstCount(own.commentCount, own.comment_count) ?? 0,
    shareCount: fromPacket?.shareCount ?? firstCount(own.shareCount, own.share_count) ?? 0,
    saved,
    saveCount: fromPacket
      ? acknowledgedCount(fromPacket.saveCount, packetSaved, saved)
      : firstCount(own.saveCount, own.save_count) ?? 0,
    viewCount: views.length ? Math.max(...views) : 0,
  };
}

// The Verse's native colour, and whether it is light or dark, so a post's shell can take it (B4, C8).
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
function hex6(value) {
  const text = String(value ?? '').trim();
  if (!HEX.test(text)) return null;
  const digits = text.slice(1).toLowerCase();
  return `#${digits.length === 3 ? digits.split('').map(digit => digit + digit).join('') : digits}`;
}

function luminance(hex) {
  const channel = index => {
    const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

export function verseColour(verse) {
  const source = plain(verse).colour ?? plain(verse).color ?? null;
  const background = hex6(typeof source === 'string' ? source : plain(source).background);
  if (!background) return null;
  // Black text is the more readable above this luminance (WCAG contrast crossover).
  const tone = luminance(background) > 0.179 ? 'light' : 'dark';
  const ink = hex6(plain(source).ink) || (tone === 'light' ? '#000000' : '#ffffff');
  return { background, ink, tone };
}
