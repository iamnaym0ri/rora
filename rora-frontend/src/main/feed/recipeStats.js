// Release 2.2.19k (owner, 19 Nov: B0-B9, C1-C8, D1-D2, E15). The ONE adapter between every recipe stat row and its
// data. The Joined feed cards, the opened post, DMs, Saved, the share preview and the Showcase and Reader work views
// all read their numbers, flags and Verse facts through here, so the server's contract is mapped in one place.
//
// What each recipe shows (owner):
//   Showcase  star (the like, as a golden star) · comment (always) · share (public Verses only) · Enter
//   Reader    view · comment (only when the work's discussion is on) · share (public Verses only) · save · Enter
//             Reader has no like and no star anywhere.
//   Others    heart · comment · share, as before, but never share in an invite-only Verse (E15).
//
// THE SERVER CONTRACT (2219k-client-contract.md, S1.1 and S1.5) — read first:
//   engagement  { v:1, kind:'showcase'|'reader'|'post', stars:{count,byMe}, likes:{count,byMe},
//               comments:{count,enabled}, views:{count}, saves:{count,byMe}, shares:{count}|null, shareable }
//               on packet.payload.engagement (Joined feed, single packet, DM full packet), card.engagement (DM
//               shared-post card) and work.engagement (Showcase and Reader runtime works). A key that is absent is
//               not offered; shareable:false / shares:null means no share button and no share count.
//               What is offered (kind, the keys, comments.enabled, shareable) is always the engagement's. The NUMBERS
//               and "by me" flags this device changes itself are still written to the older fields by the Joined
//               feed (its star and save toggles write actions[like].active, stats.likeCount and meta.isSaved; its
//               30-second count read writes stats.likeCount/commentCount/shareCount). Those were filled from the same
//               server function as engagement, so they agree on arrival and differ only once this device updated
//               them; where they exist they are therefore the fresher copy and are read before engagement.
//   colour      packet.verse.colour = { scheme:'dark'|'light', value:'#rrggbb', source } or null (null keeps the
//               current look). value is the shell's background, scheme picks the ink.
//
// OLDER SERVERS (no engagement), kept as the fallback:
//   A packet:   payload.stats.likeCount/commentCount/shareCount/saveCount/viewCount (snake_case too; a starCount first
//               for Showcase), payload.actions[key=like].active/.endpoint (the star IS the like), meta.isSaved,
//               payload.extra.recipeContent.discussionEnabled (Reader), and the Verse's visibility for share:
//               payload.capabilities.canShare, else verse.visibility / verse.privacy / verse.joinMode / join_mode.
//   A Showcase runtime work (normalizeRuntimeWork keeps its entry as work.raw): viewCount; a Reader runtime work
//   (normalizeWork keeps its post as work.rawPost): saved and discussion.{enabled,total}. Inside a Verse whose works
//   carry no engagement, the opened work's packet (GET /rora/main/feed/posts/:id/packet, read once by
//   useWorkStats.js) supplies what the work lacks.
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
  const kind = engagementOf(packet?.payload?.engagement)?.kind;
  return kind ? recipeOf(kind) : recipeOf(getPacketFeedPresentation(packet || {}).recipeKey);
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

// The contract's engagement object (S1.1), or null when the server sent none (an older server).
// Release 2.2.19n (owner, 20 Nov: N2): whether this viewer has already been counted as a view of the post (server
// S6 sends `views.viewerViewed`). Null when the server does not say; the view call then settles the count.
export function viewerViewed(engagementLike) {
  const views = plain(engagementOf(engagementLike)?.views);
  return typeof views.viewerViewed === 'boolean' ? views.viewerViewed : null;
}

export function engagementOf(value) {
  const engagement = plain(value);
  return engagement.v === 1 || typeof engagement.kind === 'string' ? engagement : null;
}

function likeAction(packet) {
  const actions = Array.isArray(packet?.payload?.actions) ? packet.payload.actions : [];
  return actions.find(action => String(action?.key || '').toLowerCase() === 'like') || null;
}

// 'public', 'invite_only', 'restricted' (unlisted / link only) or null when nothing says. (Older servers.)
// The server's own answers come first: `inviteOnly` and the admission mode (`joinMode` / `join_mode`) already count a
// first-generation Verse as invite-only, whatever its stored `visibility` says (Library rows carry both).
export function verseAccess(verse) {
  const source = plain(verse);
  if (source.inviteOnly === true) return 'invite_only';
  const joinMode = String(source.joinMode ?? source.join_mode ?? '').trim().toLowerCase();
  if (joinMode === 'public') return 'public';
  if (joinMode === 'invite_only') return 'invite_only';
  if (joinMode) return 'restricted';
  const visibility = String(source.visibility ?? source.privacy ?? '').trim().toLowerCase();
  if (visibility) {
    if (visibility === 'public') return 'public';
    if (visibility === 'invite_only' || visibility === 'private') return 'invite_only';
    return 'restricted';
  }
  return null;
}

// Share follows the Verse (owner, 19 Nov: "share button ( ONLY if its a public verse)"; contract section 6): only a
// public Verse offers share, in every recipe and for the Verse itself. Unlisted and invite-only Verses offer none
// (E15). A server capability decides first; a Verse nothing describes keeps today's button.
export function shareAvailable(verse, capabilities) {
  const canShare = plain(capabilities).canShare;
  if (typeof canShare === 'boolean') return canShare;
  const access = verseAccess(verse);
  return access === null || access === 'public';
}

// A packet's share: the engagement says (shareable / shares), else the Verse's visibility (older servers).
export function packetShareAvailable(packet) {
  const engagement = engagementOf(packet?.payload?.engagement);
  if (engagement) return engagement.shareable !== false && engagement.shares !== null && 'shares' in engagement;
  return shareAvailable(packet?.verse, packet?.payload?.capabilities);
}

function readerDiscussionEnabled(packet) {
  const content = plain(packet?.payload?.extra?.recipeContent);
  const flag = firstFlag(plain(packet?.payload?.stats).discussionEnabled, content.discussionEnabled,
    plain(plain(packet?.payload?.extra?.metadata).reader).discussionEnabled);
  return flag === null ? true : flag;
}

// The reaction a recipe offers: Showcase's star is the like, other posts keep the heart, Reader has none.
function engagementReaction(engagement) {
  if (engagement.stars) return 'star';
  if (engagement.likes) return 'like';
  return null;
}

export function packetRecipeStats(packet, { shareIncrement = 0 } = {}) {
  const recipe = packetRecipe(packet);
  const stats = plain(packet?.payload?.stats);
  const like = likeAction(packet);
  const engagement = engagementOf(packet?.payload?.engagement);
  const increment = Math.max(0, Number(shareIncrement) || 0);
  const reaction = engagement ? engagementReaction(engagement)
    : recipe === RECIPE_READER ? null : recipe === RECIPE_SHOWCASE ? 'star' : 'like';
  const reacting = plain(reaction === 'star' ? engagement?.stars : engagement?.likes);
  const postId = String(packet?.content?.contentId ?? '');
  const ownEndpoint = typeof like?.endpoint === 'string' && like.endpoint.trim() ? like.endpoint.trim() : null;
  const shares = engagement ? (engagement.shares === null ? null : plain(engagement.shares)) : null;
  return {
    recipe,
    reaction,
    reacted: reaction ? (typeof like?.active === 'boolean' ? like.active : reacting.byMe === true) : false,
    reactionCount: (recipe === RECIPE_SHOWCASE
      ? firstCount(stats.starCount, stats.star_count, stats.likeCount, stats.like_count, reacting.count)
      : firstCount(stats.likeCount, stats.like_count, reacting.count)) ?? 0,
    reactionEndpoint: !reaction ? null : ownEndpoint
      ?? (engagement && /^[1-9]\d*$/.test(postId) ? `/rora/main/feed/posts/${postId}/like` : null),
    commentsAvailable: engagement
      ? Boolean(engagement.comments) && plain(engagement.comments).enabled !== false
      : recipe === RECIPE_READER ? readerDiscussionEnabled(packet) : true,
    commentCount: firstCount(stats.commentCount, stats.comment_count, plain(engagement?.comments).count) ?? 0,
    shareAvailable: packetShareAvailable(packet),
    shareCount: (firstCount(stats.shareCount, stats.share_count, shares?.count) ?? 0) + increment,
    saved: firstFlag(packet?.meta?.isSaved, plain(engagement?.saves).byMe) === true,
    saveCount: firstCount(stats.saveCount, stats.save_count, plain(engagement?.saves).count) ?? 0,
    viewCount: firstCount(stats.viewCount, stats.view_count, plain(engagement?.views).count) ?? 0,
    inviteOnly: engagement ? engagement.shareable === false : verseAccess(packet?.verse) === 'invite_only',
  };
}

// The order each recipe's stats are shown in (owner, 19 Nov). Enter always follows them. A stat that is not offered
// (no star, discussion off, no share) is simply not there.
export function recipeStatOrder(stats) {
  const comment = stats?.commentsAvailable ? ['comment'] : [];
  const share = stats?.shareAvailable ? ['share'] : [];
  if (stats?.recipe === RECIPE_SHOWCASE) return [...(stats.reaction === 'star' ? ['star'] : []), ...comment, ...share];
  if (stats?.recipe === RECIPE_READER) return ['view', ...comment, ...share, 'save'];
  return [...(stats?.reaction === 'like' ? ['like'] : []), ...comment, ...share];
}

// A count measured with one saved state, shown after the viewer changed it: one more when they saved since, one
// fewer when they unsaved. Never below zero.
export function acknowledgedCount(count, activeWhenCounted, activeNow) {
  const base = Math.max(0, Number(count) || 0);
  if (Boolean(activeWhenCounted) === Boolean(activeNow)) return base;
  return Math.max(0, base + (activeNow ? 1 : -1));
}

/** A runtime work's own engagement (S1.1), wherever its normalizer kept the server's row. */
export function workEngagement(work) {
  return engagementOf(work?.engagement) || engagementOf(work?.raw?.engagement) || engagementOf(work?.rawPost?.engagement);
}

// The opened work inside its Verse: its own engagement first (S1.1, sent with the work), the work projection where it
// is the authority (views from the view call, the Reader save and discussion), and the work's packet (read only for
// works that carry no engagement) for the rest.
export function workRecipeStats(recipeKey, work, packet = null) {
  const recipe = recipeOf(recipeKey);
  const engagement = workEngagement(work);
  const fromPacket = packet ? packetRecipeStats(packet) : null;
  const raw = plain(recipe === RECIPE_READER ? work?.rawPost : work?.raw);
  const own = plain(raw.stats);
  const packetSaved = fromPacket?.saved ?? null;
  const saved = recipe === RECIPE_READER ? work?.saved === true : packetSaved === true;
  const discussion = plain(work?.discussion);
  const ownComments = recipe === RECIPE_READER && discussion.enabled === true ? firstCount(discussion.total) : null;
  // Views only grow, so of two reads the larger is the newer.
  const views = [firstCount(work?.viewCount), firstCount(plain(engagement?.views).count), firstCount(own.viewCount, own.view_count),
    fromPacket?.viewCount ?? null].filter(value => value !== null);
  const stars = plain(engagement?.stars);
  const saves = plain(engagement?.saves);
  const shares = engagement?.shares === null ? null : plain(engagement?.shares);
  return {
    recipe,
    reaction: recipe === RECIPE_READER ? null : 'star',
    reacted: engagement?.stars ? stars.byMe === true
      : fromPacket ? fromPacket.reacted : firstFlag(raw.starredByMe, raw.likedByMe) === true,
    reactionCount: (engagement?.stars ? firstCount(stars.count) : null)
      ?? fromPacket?.reactionCount ?? firstCount(own.starCount, own.likeCount, own.like_count) ?? 0,
    reactionEndpoint: fromPacket?.reactionEndpoint
      ?? (/^[1-9]\d*$/.test(String(work?.id ?? '')) ? `/rora/main/feed/posts/${work.id}/like` : null),
    // 2.2.19n (owner, 20 Nov: N3, "not two different values"): the post's own engagement count first, the number the
    // Joined feed shows. The Reader discussion total (every row, replies included, unfiltered) only stands in for it.
    commentCount: firstCount(plain(engagement?.comments).count) ?? ownComments ?? fromPacket?.commentCount
      ?? firstCount(own.commentCount, own.comment_count) ?? 0,
    shareCount: firstCount(shares?.count) ?? fromPacket?.shareCount ?? firstCount(own.shareCount, own.share_count) ?? 0,
    saved,
    // The projection's saved state can be newer than the count it came with: the viewer's save since moves it.
    saveCount: engagement?.saves ? acknowledgedCount(firstCount(saves.count) ?? 0, saves.byMe === true, saved)
      : fromPacket ? acknowledgedCount(fromPacket.saveCount, packetSaved, saved)
        : firstCount(own.saveCount, own.save_count) ?? 0,
    viewCount: views.length ? Math.max(...views) : 0,
  };
}

/** The star a like action's answer describes (S1.1: the like response carries the fresh engagement), or null. */
export function engagementStar(data) {
  const engagement = engagementOf(data?.engagement);
  const reaction = plain(engagement?.stars || engagement?.likes);
  const count = firstCount(reaction.count);
  return engagement && count !== null && typeof reaction.byMe === 'boolean' ? { reacted: reaction.byMe, count } : null;
}

// The Verse's native colour, and whether it is light or dark, so a post's shell can take it (B4, C8; S1.5).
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
  if (source == null) return null;
  const object = plain(source);
  const background = hex6(typeof source === 'string' ? source : object.value ?? object.background);
  if (!background) return null;
  // The server's scheme (S1.5) decides; without one, black text is the more readable above this luminance.
  const scheme = String(object.scheme || '').trim().toLowerCase();
  const tone = scheme === 'dark' || scheme === 'light' ? scheme : luminance(background) > 0.179 ? 'light' : 'dark';
  const ink = hex6(object.ink) || (tone === 'light' ? '#000000' : '#ffffff');
  return { background, ink, tone };
}
