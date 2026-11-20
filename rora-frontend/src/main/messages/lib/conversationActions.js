// Release 2.2.19n (owner, 20 Nov: N6, N16–N21): the pure half of the conversation's ⋮ menu, its centred
// confirmations, the Mute picker and the Messages button's count. No React, DOM or network: node --test runs it
// as it ships (src/platform/conversationActions2219n.test.mjs).

// ── Mute (N19) ────────────────────────────────────────────────────────────────────────────────────────────────
// The durations the server takes (POST /rora/main/messages/threads/:id/mute { duration }), in the picker's order.
export const MUTED_FOREVER = 'forever';
export const MUTE_OPTIONS = Object.freeze([
  { duration: '15m', label: '15 minutes', phrase: 'for 15 minutes', ms: 15 * 60_000 },
  { duration: '1h', label: '1 hour', phrase: 'for 1 hour', ms: 60 * 60_000 },
  { duration: '8h', label: '8 hours', phrase: 'for 8 hours', ms: 8 * 60 * 60_000 },
  { duration: '1d', label: '24 hours', phrase: 'for 24 hours', ms: 24 * 60 * 60_000 },
  { duration: '1w', label: '7 days', phrase: 'for 7 days', ms: 7 * 24 * 60 * 60_000 },
  { duration: MUTED_FOREVER, label: 'Until I unmute', phrase: 'until you unmute', ms: null },
].map((option) => Object.freeze(option)));

export const muteOption = (duration) => MUTE_OPTIONS.find((option) => option.duration === duration) || null;

/** `null` (not muted), `'forever'`, or an ISO time. Anything unreadable is "not muted", never a guess. */
export function normalizeMutedUntil(raw) {
  if (raw == null || raw === false || raw === '') return null;
  const text = String(raw).trim();
  // The column stores 'infinity'; the contract sends 'forever'. Either means "until I unmute".
  if (/^(forever|infinity|\+?infinity)$/i.test(text)) return MUTED_FOREVER;
  const at = Date.parse(text);
  return Number.isFinite(at) ? new Date(at).toISOString() : null;
}

// The server's contract may still rename the field (2.2.19n brief S4): every read of a thread's mute goes through here.
export function readMutedUntil(thread) {
  if (!thread || typeof thread !== 'object') return null;
  if (Object.hasOwn(thread, 'mutedUntil')) return normalizeMutedUntil(thread.mutedUntil);
  if (Object.hasOwn(thread, 'muted_until')) return normalizeMutedUntil(thread.muted_until);
  return null;
}

export function isMuted(mutedUntil, now = Date.now()) {
  const value = normalizeMutedUntil(mutedUntil);
  if (value === MUTED_FOREVER) return true;
  return value != null && Date.parse(value) > now;
}

export const isThreadMuted = (thread, now = Date.now()) => isMuted(readMutedUntil(thread), now);

/** "Muted until 9:30 PM" today, "Muted until Tue 9:30 PM" this week, "Muted until 27 Nov" beyond. */
export function mutedUntilText(mutedUntil, now = Date.now(), { locale, timeZone } = {}) {
  const value = normalizeMutedUntil(mutedUntil);
  if (value === MUTED_FOREVER) return 'Muted until you unmute';
  if (!isMuted(value, now)) return '';
  const at = new Date(value);
  const zone = timeZone ? { timeZone } : {};
  const format = (date, options) => new Intl.DateTimeFormat(locale, { ...zone, ...options }).format(date);
  const day = (date) => format(date, { year: 'numeric', month: '2-digit', day: '2-digit' });
  const time = format(at, { hour: 'numeric', minute: '2-digit' });
  if (day(at) === day(new Date(now))) return `Muted until ${time}`;
  if (at.getTime() - now < 6 * 24 * 60 * 60_000) return `Muted until ${format(at, { weekday: 'short' })} ${time}`;
  return `Muted until ${format(at, { day: 'numeric', month: 'short' })}`;
}

/**
 * What a confirmed mute leaves on the thread. The server answers `{ ok, mutedUntil }`; an answer that confirms the
 * mute without the time (an older build) is estimated from the duration until the next read corrects it.
 */
export function mutedUntilFromResponse(data, duration, now = Date.now()) {
  if (data && Object.hasOwn(data, 'mutedUntil')) {
    const value = normalizeMutedUntil(data.mutedUntil);
    if (value) return value;
  }
  const option = muteOption(duration);
  if (!option) return null;
  return option.ms == null ? MUTED_FOREVER : new Date(now + option.ms).toISOString();
}

// The route's own 404 (the caller has no seat in this conversation; contract 2.2.19n S4 `thread_not_found`, and the
// seat check's "Thread not found" before it) is not "the route isn't there yet".
const noSeat = (data) => data?.code === 'thread_not_found' || /^thread not found$/i.test(String(data?.message || '').trim());

// A route that is not deployed yet answers 404 (or 501): say so, and never show the thread as muted.
export function muteUnavailable(error) {
  const status = Number(error?.response?.status);
  if (status === 501) return true;
  return status === 404 && !noSeat(error?.response?.data);
}

/** The toast for a failed mute or unmute: the server's sentence for a person (`userMessage`) when it gives one. */
export function muteFailureText(error, fallback) {
  if (muteUnavailable(error)) return "Mute isn't available yet";
  const data = error?.response?.data;
  if (Number(error?.response?.status) === 404) return "This conversation isn't available anymore";
  return String(data?.userMessage || data?.message || '').trim() || fallback;
}

const muteRoute = (threadId) => `/rora/main/messages/threads/${encodeURIComponent(String(threadId))}/mute`;
const refused = (data) => Object.assign(new Error(data?.message || 'The server refused the change.'), { response: { status: 200, data } });

/** POST the mute; resolves to the thread's new `mutedUntil`. An answer of `ok: false` is a failure, not a mute. */
export async function requestMute(http, threadId, duration, now = Date.now()) {
  const response = await http.post(muteRoute(threadId), { duration });
  const data = response?.data || {};
  if (data.ok === false) throw refused(data);
  return mutedUntilFromResponse(data, duration, now);
}

/** DELETE the mute; resolves to `null` (the thread's new `mutedUntil`). */
export async function requestUnmute(http, threadId) {
  const response = await http.delete(muteRoute(threadId));
  const data = response?.data || {};
  if (data.ok === false) throw refused(data);
  return null;
}

// ── Who an action is about ───────────────────────────────────────────────────────────────────────────────────
/** "@username" when there is one (the owner's wording everywhere), else the display name. */
export function conversationHandle({ username, name } = {}) {
  const handle = String(username || '').trim().replace(/^@+/, '');
  if (handle) return `@${handle}`;
  return String(name || '').trim() || 'this person';
}

// ── Toasts (N21): one line saying what the person did ────────────────────────────────────────────────────────
export const closeDmToast = (who) => `You closed your DMs with ${who}`;
export const blockToast = (who, action = 'block') => (action === 'cleared' ? `You unblocked ${who}` : `You blocked ${who}`);
export const unmuteToast = (who) => `You unmuted ${who}`;
export function muteToast(who, duration) {
  const option = muteOption(duration);
  return option ? `You muted ${who} ${option.phrase}` : `You muted ${who}`;
}

// ── The ⋮ menu (N16) ──────────────────────────────────────────────────────────────────────────────────────────
/**
 * The items, in the owner's order: Close DM, Block, Mute, Report for a DM. A group offers its details and Mute; a
 * Look Into chat offers Enter Verse (Mute only where its thread supports one). Block reads Unblock while the viewer's
 * block stands, and Mute reads Unmute, with when it ends, while a mute runs.
 */
export function conversationMenuItems({
  kind = 'dm',
  blocked = false,
  mutedUntil = null,
  canMute = true,
  canBlock = true,
  canReport = true,
  canClose = true,
  enterVerse = null,
  now = Date.now(),
  locale,
  timeZone,
} = {}) {
  const mute = !canMute ? [] : isMuted(mutedUntil, now)
    ? [{ key: 'unmute', label: 'Unmute', detail: mutedUntilText(mutedUntil, now, { locale, timeZone }) }]
    : [{ key: 'mute', label: 'Mute' }];
  if (kind === 'lookInto') {
    const enter = enterVerse === 'available' ? [{ key: 'enter-verse', label: 'Enter Verse' }]
      : enterVerse === 'coming_soon' ? [{ key: 'enter-verse', label: 'Coming soon', disabled: true }] : [];
    return [...enter, ...mute];
  }
  if (kind === 'group') return [{ key: 'group-details', label: 'Group details' }, ...mute];
  return [
    ...(canClose ? [{ key: 'close-dm', label: 'Close DM' }] : []),
    ...(canBlock ? [blocked ? { key: 'unblock', label: 'Unblock' } : { key: 'block', label: 'Block', tone: 'danger' }] : []),
    ...mute,
    ...(canReport ? [{ key: 'report', label: 'Report', tone: 'danger' }] : []),
  ];
}

// ── The centred confirmations' words (N17, N18) ──────────────────────────────────────────────────────────────
// Each line says what the server really does (2.2.19n brief S4; messagingService close, blockService).
export function closeDmPoints(who) {
  return [
    { icon: 'hidden', text: `It leaves your messages. ${who} keeps the chat and isn't told.` },
    { icon: 'message', text: `If ${who} messages you, it comes back with the full history.` },
    { icon: 'reopen', text: 'Reopen it any time with Talk To on their profile.' },
    { icon: 'delete', text: `If ${who} closes it too, it's deleted for both of you.` },
  ];
}

export function blockSections() {
  return [
    { title: 'What happens', points: [
      { icon: 'no-message', text: 'Neither of you can message the other.' },
      { icon: 'unfriend', text: "Your friendship ends. Unblocking won't bring it back." },
      { icon: 'no-alerts', text: 'No notifications pass between you.' },
    ] },
    { title: "What they'll see", points: [
      { icon: 'hidden', text: "Your profile as unavailable. You're gone from their search." },
      { icon: 'private', text: "No notice. Rora doesn't tell them you blocked them." },
    ] },
    { title: "What you'll see", points: [
      { icon: 'chat', text: "This chat and its history, but you can't send messages." },
      { icon: 'hidden', text: "Their profile as unavailable. They're gone from your search." },
      { icon: 'settings', text: 'Unblock any time, here or in Settings.' },
    ] },
  ];
}

export function unblockPoints() {
  return [
    { icon: 'message', text: "You'll be able to message each other again." },
    { icon: 'visible', text: 'You can see and find each other again.' },
    { icon: 'unfriend', text: "Your friendship isn't restored. Add each other again to be friends." },
    { icon: 'private', text: "Rora doesn't tell them you unblocked them." },
  ];
}

/** The block state the composer and the menu read, from GET /settings/blocks/relation/:id. */
export function blockRelationFrom(userId, data) {
  return {
    userId: String(userId),
    blocked: data?.relation === 'block' || data?.blocked === true,
    blockedByTarget: data?.blockedByTarget === true,
  };
}

/** What the composer says instead of sending, or '' when it can send. */
export function blockedComposerNotice(relation, who) {
  if (relation?.blocked) return `You blocked ${who}. Unblock in Settings to message.`;
  if (relation?.blockedByTarget) return "You can't message this account.";
  return '';
}

// ── The Messages button's count (N6) ─────────────────────────────────────────────────────────────────────────
// Unread MESSAGES from everyone (closed and muted threads left out by the server), else the older thread total.
export function messagesBadgeCount({ messageCount, total } = {}) {
  const valid = (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  if (valid(messageCount)) return messageCount;
  return valid(total) ? total : 0;
}

/** Hidden at 0; "+99" beyond 99 (the owner's wording). */
export function messagesBadgeLabel(count) {
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count <= 0) return null;
  return count > 99 ? '+99' : String(count);
}
