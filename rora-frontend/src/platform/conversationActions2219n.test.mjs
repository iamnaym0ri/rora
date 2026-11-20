// Release 2.2.19n (owner, 20 Nov: N6, N16–N21): the conversation ⋮ menu, its centred dialogs, Mute and the Messages
// button's count. The pure module runs as it ships; the components run with their imports injected
// (tests/contracts/cpSourceHarness.mjs), with no DOM, store or network. The browser half is
// tests/visual/mobile-messages-phase3.spec.ts; the look is for the phones.
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { sourceFunction } from '../../tests/contracts/cpSourceHarness.mjs';
import {
  blockedComposerNotice, blockRelationFrom, blockSections, blockToast, closeDmPoints, closeDmToast, conversationHandle,
  conversationMenuItems, isMuted, isThreadMuted, messagesBadgeCount, messagesBadgeLabel, MUTE_OPTIONS, MUTED_FOREVER,
  mutedUntilFromResponse, mutedUntilText, muteFailureText, muteOption, muteToast, muteUnavailable, normalizeMutedUntil, readMutedUntil,
  requestMute, requestUnmute, unblockPoints, unmuteToast,
} from '../main/messages/lib/conversationActions.js';
import { EMPTY_UNREAD, mergeUnread, unreadNumber } from '../main/messages/lib/unreadCounts.js';
import { mainDmNotice } from '../main/messages/notifications/mainDmIsland.js';

const h = React.createElement;
const NOW = Date.parse('2026-11-20T18:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const iso = (ms) => new Date(ms).toISOString();
const spaces = (text) => text.replace(/\s/g, ' ');

// ── N6: the Messages button ─────────────────────────────────────────────────────────────────────────────────
test('the badge is hidden at 0, shows 1 to 99, and reads "+99" beyond (the owner\'s wording)', () => {
  for (const value of [0, -1, null, undefined, NaN, '5', 1.5, Infinity]) assert.equal(messagesBadgeLabel(value), null, String(value));
  assert.equal(messagesBadgeLabel(1), '1');
  assert.equal(messagesBadgeLabel(99), '99');
  assert.equal(messagesBadgeLabel(100), '+99');
  assert.equal(messagesBadgeLabel(1500), '+99');
});

test('the badge counts unread messages when the server sends them, else unread conversations', () => {
  assert.equal(messagesBadgeCount({ messageCount: 150, total: 3 }), 150);
  assert.equal(messagesBadgeCount({ messageCount: 0, total: 3 }), 0, 'a measured zero is zero (closed and muted left out)');
  assert.equal(messagesBadgeCount({ messageCount: null, total: 3 }), 3);
  assert.equal(messagesBadgeCount({ total: 4 }), 4);
  assert.equal(messagesBadgeCount({ messageCount: '9', total: null }), 0);
  assert.equal(messagesBadgeCount(EMPTY_UNREAD), 0);
});

const summary = (extra = {}) => ({ direct: 2, lookInto: 1, total: 3, available: { direct: true, lookInto: true }, measuredAt: '2026-11-20T18:00:00Z', ...extra });

test('the unread store keeps the server\'s messageCount, and null when an older API sends none', () => {
  const known = mergeUnread(EMPTY_UNREAD, summary({ messageCount: 150 }));
  assert.deepEqual(known, { direct: 2, lookInto: 1, total: 3, totalFresh: true, messageCount: 150 });
  assert.equal(mergeUnread(known, summary()).messageCount, null, 'no field: the button falls back to the total');
  assert.equal(mergeUnread(known, summary({ messageCount: 0 })).messageCount, 0);
});

test('a summary with a rail down, a bad date or a bad count never replaces the last good messageCount', () => {
  const known = mergeUnread(EMPTY_UNREAD, summary({ messageCount: 40 }));
  assert.equal(mergeUnread(known, summary({ messageCount: 2, available: { direct: true, lookInto: false } })).messageCount, 40);
  assert.equal(mergeUnread(known, summary({ messageCount: 2, measuredAt: 'bad' })).messageCount, 40);
  for (const bad of [-1, '7', 1.5, null]) assert.equal(mergeUnread(known, summary({ messageCount: bad })).messageCount, 40, String(bad));
  assert.equal(EMPTY_UNREAD.messageCount, null);
});

test('UnreadBadge: "+99" on the Messages button, "99+" everywhere else', () => {
  const UnreadBadge = sourceFunction('main/messages/components/UnreadBadge.jsx', 'UnreadBadge', { React, unreadNumber });
  const render = (props) => renderToStaticMarkup(h(UnreadBadge, props));
  // 2.2.19n addendum: it says how many characters it shows, so the round dock badge can fit "+99" inside its circle.
  assert.equal(render({ count: 150, className: 'main-dock-badge', overflow: '+99' }),
    '<span class="main-unread-count main-dock-badge" aria-label="150 unread messages" data-length="3">+99</span>');
  assert.match(render({ count: 150 }), />99\+</);
  assert.match(render({ count: 42, overflow: '+99' }), /data-length="2">42</);
  assert.match(render({ count: 7 }), /data-length="1">7</);
  // The dock's round badge wraps its number so it can scale it inside the circle.
  assert.equal(render({ count: 150, className: 'main-dock-badge', overflow: '+99', fit: true }),
    '<span class="main-unread-count main-dock-badge" aria-label="150 unread messages" data-length="3"><b class="main-unread-count-text">+99</b></span>');
  assert.equal(render({ count: 0, overflow: '+99' }), '');
});

// ── N19: mute ───────────────────────────────────────────────────────────────────────────────────────────────
test('the picker offers five lengths and "Until I unmute", with the durations the server takes', () => {
  assert.deepEqual(MUTE_OPTIONS.map((option) => option.duration), ['15m', '1h', '8h', '1d', '1w', 'forever']);
  assert.deepEqual(MUTE_OPTIONS.map((option) => option.label), ['15 minutes', '1 hour', '8 hours', '24 hours', '7 days', 'Until I unmute']);
  assert.deepEqual(MUTE_OPTIONS.map((option) => option.ms), [15 * 60_000, HOUR, 8 * HOUR, 24 * HOUR, 7 * 24 * HOUR, null]);
  assert.ok(Object.isFrozen(MUTE_OPTIONS) && MUTE_OPTIONS.every(Object.isFrozen));
  assert.equal(muteOption('nope'), null);
});

test('isMuted: "forever" (or the column\'s "infinity") always; a time only until it passes; anything else never', () => {
  assert.equal(isMuted(null, NOW), false);
  assert.equal(isMuted('', NOW), false);
  assert.equal(isMuted(MUTED_FOREVER, NOW), true);
  assert.equal(isMuted('infinity', NOW), true);
  assert.equal(isMuted('Infinity', NOW), true);
  assert.equal(isMuted(iso(NOW + 1000), NOW), true);
  assert.equal(isMuted(iso(NOW), NOW), false, 'a mute ends at its time');
  assert.equal(isMuted(iso(NOW - HOUR), NOW), false);
  assert.equal(isMuted('next tuesday', NOW), false);
  assert.equal(normalizeMutedUntil('2026-11-21T02:00:00+00:00'), '2026-11-21T02:00:00.000Z');
});

test('every read of a thread\'s mute goes through readMutedUntil (the contract may rename the field)', () => {
  assert.equal(readMutedUntil({ mutedUntil: 'forever' }), 'forever');
  assert.equal(readMutedUntil({ muted_until: 'infinity' }), 'forever');
  assert.equal(readMutedUntil({ mutedUntil: null, muted_until: 'forever' }), null, 'the contract field wins, even when null');
  assert.equal(readMutedUntil({}), null);
  assert.equal(readMutedUntil(null), null);
  assert.equal(isThreadMuted({ mutedUntil: iso(NOW + HOUR) }, NOW), true);
  assert.equal(isThreadMuted({ mutedUntil: iso(NOW - HOUR) }, NOW), false);
});

test('"Muted until …": the time today, the weekday this week, the date beyond, or "you unmute"', () => {
  const at = (ms) => spaces(mutedUntilText(iso(ms), NOW, { locale: 'en-US', timeZone: 'UTC' }));
  assert.equal(mutedUntilText(MUTED_FOREVER, NOW), 'Muted until you unmute');
  assert.equal(at(NOW + 3.5 * HOUR), 'Muted until 9:30 PM');
  assert.equal(at(NOW + 8 * HOUR), 'Muted until Sat 2:00 AM');
  assert.equal(at(NOW + 7 * 24 * HOUR), 'Muted until Nov 27');
  assert.equal(mutedUntilText(iso(NOW - HOUR), NOW), '', 'an ended mute says nothing');
  assert.equal(mutedUntilText(null, NOW), '');
});

test('the toasts say what was done, naming "@username"', () => {
  assert.equal(conversationHandle({ username: 'leahspikes', name: 'leah spikes' }), '@leahspikes');
  assert.equal(conversationHandle({ username: '@@leahspikes' }), '@leahspikes');
  assert.equal(conversationHandle({ name: 'Main Group' }), 'Main Group');
  assert.equal(conversationHandle({}), 'this person');
  assert.equal(muteToast('@leah', '8h'), 'You muted @leah for 8 hours');
  assert.equal(muteToast('@leah', '15m'), 'You muted @leah for 15 minutes');
  assert.equal(muteToast('@leah', 'forever'), 'You muted @leah until you unmute');
  assert.equal(unmuteToast('@leah'), 'You unmuted @leah');
  assert.equal(blockToast('@leah'), 'You blocked @leah');
  assert.equal(blockToast('@leah', 'cleared'), 'You unblocked @leah');
  assert.equal(closeDmToast('@leah'), 'You closed your DMs with @leah');
});

test('a confirmed mute keeps the server\'s time; one without a time is estimated from the length', () => {
  assert.equal(mutedUntilFromResponse({ ok: true, mutedUntil: iso(NOW + HOUR) }, '1h', NOW), iso(NOW + HOUR));
  assert.equal(mutedUntilFromResponse({ ok: true, mutedUntil: 'forever' }, 'forever', NOW), 'forever');
  assert.equal(mutedUntilFromResponse({ ok: true }, '8h', NOW), iso(NOW + 8 * HOUR));
  assert.equal(mutedUntilFromResponse({ ok: true }, 'forever', NOW), 'forever');
  assert.equal(mutedUntilFromResponse({ ok: true }, 'bogus', NOW), null);
});

test('mute and unmute call the thread\'s own route and refuse an ok:false answer', async () => {
  const calls = [];
  const http = {
    post: async (url, body) => { calls.push(['POST', url, body]); return { data: { ok: true, mutedUntil: iso(NOW + 8 * HOUR) } }; },
    delete: async (url) => { calls.push(['DELETE', url]); return { data: { ok: true, mutedUntil: null } }; },
  };
  assert.equal(await requestMute(http, 'thread 1', '8h', NOW), iso(NOW + 8 * HOUR));
  assert.equal(await requestUnmute(http, 'thread 1'), null);
  assert.deepEqual(calls, [
    ['POST', '/rora/main/messages/threads/thread%201/mute', { duration: '8h' }],
    ['DELETE', '/rora/main/messages/threads/thread%201/mute'],
  ]);
  const refusing = { post: async () => ({ data: { ok: false, message: 'Not a participant' } }), delete: async () => ({ data: { ok: false } }) };
  await assert.rejects(requestMute(refusing, 't', '1h'), /Not a participant/);
  await assert.rejects(requestUnmute(refusing, 't'));
});

test('a mute route that is not deployed yet (404, 501) reads as unavailable; other failures do not', () => {
  assert.equal(muteUnavailable({ response: { status: 404 } }), true);
  assert.equal(muteUnavailable({ response: { status: 501 } }), true);
  for (const status of [400, 403, 429, 500, 503]) assert.equal(muteUnavailable({ response: { status } }), false, String(status));
  assert.equal(muteUnavailable(new Error('Network Error')), false);
  // The route's own 404 (no seat in the conversation) is not "not deployed".
  assert.equal(muteUnavailable({ response: { status: 404, data: { ok: false, code: 'thread_not_found' } } }), false);
  assert.equal(muteUnavailable({ response: { status: 404, data: { message: 'Thread not found' } } }), false);
});

test('a failed mute says why: not shipped, no longer here, the server\'s own sentence, or the fallback', () => {
  assert.equal(muteFailureText({ response: { status: 404 } }, 'x'), "Mute isn't available yet");
  assert.equal(muteFailureText({ response: { status: 404, data: { code: 'thread_not_found' } } }, 'x'), "This conversation isn't available anymore");
  assert.equal(muteFailureText({ response: { status: 429, data: { code: 'RATE_LIMITED', userMessage: 'Slow down a little.' } } }, 'x'), 'Slow down a little.');
  assert.equal(muteFailureText({ response: { status: 400, data: { message: 'Pick a time.' } } }, 'x'), 'Pick a time.');
  assert.equal(muteFailureText(new Error('Network Error'), "Couldn't mute. Try again."), "Couldn't mute. Try again.");
});

test('the in-app DM island never rings for a muted conversation, until its mute ends', () => {
  const thread = (mutedUntil) => ({
    id: 't1', kind: 'dm', unreadCount: 2, mutedUntil,
    counterpart: { id: 2002, username: 'leahspikes' },
    lastMessage: { id: 'm1', senderId: 2002, body: 'hey', createdAt: iso(NOW - 1000) },
  });
  assert.equal(mainDmNotice(thread(null), 1001, NOW)?.name, '@leahspikes');
  assert.equal(mainDmNotice(thread('forever'), 1001, NOW), null);
  assert.equal(mainDmNotice(thread(iso(NOW + HOUR)), 1001, NOW), null);
  assert.equal(mainDmNotice(thread(iso(NOW - HOUR)), 1001, NOW)?.messageId, 'm1', 'an ended mute rings again');
  assert.equal(mainDmNotice({ ...thread(null), kind: 'group', participantProfiles: [{ id: 2002, username: 'leahspikes' }], mutedUntil: 'forever' }, 1001, NOW), null);
});

// ── N16: the ⋮ menu ─────────────────────────────────────────────────────────────────────────────────────────
const keys = (items) => items.map((item) => item.key);
const labels = (items) => items.map((item) => item.label);

test('a DM\'s menu: Close DM, Block, Mute, Report, in the owner\'s order; Block and Report in red', () => {
  const items = conversationMenuItems({ kind: 'dm', now: NOW });
  assert.deepEqual(labels(items), ['Close DM', 'Block', 'Mute', 'Report']);
  assert.deepEqual(items.map((item) => item.tone || ''), ['', 'danger', '', 'danger']);
});

test('while blocked it offers Unblock; while muted, Unmute with when it ends', () => {
  assert.deepEqual(keys(conversationMenuItems({ blocked: true, now: NOW })), ['close-dm', 'unblock', 'mute', 'report']);
  const muted = conversationMenuItems({ mutedUntil: iso(NOW + 3.5 * HOUR), now: NOW, locale: 'en-US', timeZone: 'UTC' });
  assert.deepEqual(keys(muted), ['close-dm', 'block', 'unmute', 'report']);
  assert.equal(spaces(muted[2].detail), 'Muted until 9:30 PM');
  assert.equal(conversationMenuItems({ mutedUntil: 'forever', now: NOW })[2].detail, 'Muted until you unmute');
  assert.deepEqual(keys(conversationMenuItems({ mutedUntil: iso(NOW - HOUR), now: NOW })), ['close-dm', 'block', 'mute', 'report'], 'an ended mute offers Mute');
});

test('a DM with no one to block or report (an account gone) keeps Close DM and Mute', () => {
  assert.deepEqual(keys(conversationMenuItems({ canBlock: false, canReport: false, now: NOW })), ['close-dm', 'mute']);
});

test('a group offers its details and Mute; a Look Into chat Enter Verse (no server mute there yet)', () => {
  assert.deepEqual(labels(conversationMenuItems({ kind: 'group', now: NOW })), ['Group details', 'Mute']);
  assert.deepEqual(keys(conversationMenuItems({ kind: 'group', mutedUntil: 'forever', now: NOW })), ['group-details', 'unmute']);
  assert.deepEqual(conversationMenuItems({ kind: 'lookInto', canMute: false, enterVerse: 'available' }), [{ key: 'enter-verse', label: 'Enter Verse' }]);
  assert.deepEqual(conversationMenuItems({ kind: 'lookInto', canMute: false, enterVerse: 'coming_soon' }),
    [{ key: 'enter-verse', label: 'Coming soon', disabled: true }]);
  assert.deepEqual(conversationMenuItems({ kind: 'lookInto', canMute: false }), [], 'nothing to offer: no ⋮');
  assert.deepEqual(keys(conversationMenuItems({ kind: 'lookInto', enterVerse: 'available', now: NOW })), ['enter-verse', 'mute']);
});

test('the phone menu renders its button closed, with no menu until it is tapped', () => {
  const stubs = {
    React, useCallback: (fn) => fn, useEffect: () => {}, useId: () => 'menu-1', useLayoutEffect: () => {},
    useRef: (value) => ({ current: value ?? null }), useState: (value) => [value, () => {}],
    createPortal: () => { throw new Error('closed: no portal'); }, useDismissLayer: () => {},
    readLayoutViewport: () => ({ width: 390, height: 844 }), toLayoutRect: (rect) => rect,
    EllipsisVertical: () => h('svg', { 'data-icon': 'ellipsis-vertical' }),
  };
  const Menu = sourceFunction('main/messages/components/ConversationActions.jsx', 'ConversationOptionsMenu', stubs);
  const html = renderToStaticMarkup(h(Menu, { items: conversationMenuItems({ now: NOW }), triggerClassName: 'main-messages-mobile-detail-btn' }));
  assert.equal(html, '<button type="button" class="main-chat-menu-trigger main-messages-mobile-detail-btn" aria-label="Conversation options" title="Conversation options" aria-haspopup="menu" aria-expanded="false"><svg data-icon="ellipsis-vertical"></svg></button>');
});

// ── N17, N18, N19: the centred dialogs ──────────────────────────────────────────────────────────────────────
const Dialog = ({ open, title, handle, lede, footer, className, role, children }) => (open ? h('section', { className, role, 'data-title': title, 'data-handle': handle },
  lede ? h('p', { className: 'lede' }, lede) : null, children, footer) : null);
const Points = ({ points }) => h('ul', null, points.map((point) => h('li', { key: point.text, 'data-icon': point.icon }, point.text)));
const icon = (name) => (props) => h('svg', { 'data-icon': name, className: props.className });

test('Close DM: "Close DMs With" / "@username", what closing does, and the Close DM button', () => {
  const CloseDmDialog = sourceFunction('main/messages/components/ConversationActions.jsx', 'CloseDmDialog',
    { React, CenteredActionDialog: Dialog, ActionDialogPoints: Points, closeDmPoints });
  const html = renderToStaticMarkup(h(CloseDmDialog, { open: true, who: '@leahspikes' }));
  assert.match(html, /^<section class="main-close-dm-dialog" role="alertdialog" data-title="Close DMs With" data-handle="@leahspikes">/);
  assert.match(html, /It leaves your messages\. @leahspikes keeps the chat and isn&#x27;t told\./);
  assert.match(html, /If @leahspikes closes it too, it&#x27;s deleted for both of you\./);
  assert.match(html, /<button type="button" class="rora-action-dialog-primary is-danger">Close DM<\/button><\/section>$/);
  assert.match(renderToStaticMarkup(h(CloseDmDialog, { open: true, who: '@leahspikes', busy: true })), /disabled="">Closing…<\/button>/);
  assert.equal(renderToStaticMarkup(h(CloseDmDialog, { open: false, who: '@leahspikes' })), '');
});

test('Mute: six one-tap choices, each named for a screen reader, the busy one spinning', () => {
  const MuteDialog = sourceFunction('main/messages/components/ConversationActions.jsx', 'MuteDialog', {
    React, CenteredActionDialog: Dialog, MUTE_OPTIONS, MUTED_FOREVER, BellOff: icon('bell-off'), Clock3: icon('clock'), LoaderCircle: icon('loader'),
  });
  const html = renderToStaticMarkup(h(MuteDialog, { open: true, who: '@leahspikes', busyDuration: '8h' }));
  assert.match(html, /data-title="Mute" data-handle="@leahspikes"/);
  assert.match(html, /You won&#x27;t be alerted to their new messages\. They aren&#x27;t told\./);
  const buttons = [...html.matchAll(/<button[^>]*aria-label="([^"]+)"[^>]*>(.*?)<\/button>/g)];
  assert.deepEqual(buttons.map((match) => match[1]), [
    'Mute @leahspikes for 15 minutes', 'Mute @leahspikes for 1 hour', 'Mute @leahspikes for 8 hours',
    'Mute @leahspikes for 24 hours', 'Mute @leahspikes for 7 days', 'Mute @leahspikes until you unmute',
  ]);
  assert.equal(buttons.filter((match) => /data-icon="loader"/.test(match[2])).length, 1);
  assert.match(buttons[2][0], /is-busy/);
  assert.ok(buttons.every((match) => /disabled=""/.test(match[0])), 'one mute at a time');
  assert.match(renderToStaticMarkup(h(MuteDialog, { open: true, who: 'Main Group', group: true })), /in this group\. No one is told\./);
});

test('Block: "Block" / "@username", what happens, what they see, what you see, then Block; Unblock while blocked', () => {
  const stubs = {
    React, useCallback: (fn) => fn, useEffect: () => {}, useRef: (value) => ({ current: value ?? null }), useState: (value) => [value, () => {}],
    axios: {}, confirmRora: () => {}, failRora: () => {}, exitMs: (ms) => ms,
    CenteredActionDialog: Dialog, ActionDialogPoints: Points, blockSections, blockToast, conversationHandle, unblockPoints,
  };
  const BlockConfirmDialog = sourceFunction('main/moderation/BlockConfirmDialog.jsx', 'BlockConfirmDialog', stubs);
  const block = renderToStaticMarkup(h(BlockConfirmDialog, { target: { id: 2002, username: 'leahspikes', name: 'leah spikes' } }));
  assert.match(block, /data-title="Block" data-handle="@leahspikes"/);
  assert.deepEqual([...block.matchAll(/<p class="rora-action-dialog-section">([^<]+)<\/p>/g)].map((match) => match[1]),
    ['What happens', 'What they&#x27;ll see', 'What you&#x27;ll see']);
  assert.match(block, /Neither of you can message the other\./);
  assert.match(block, /Rora doesn&#x27;t tell them you blocked them\./);
  assert.match(block, /class="rora-action-dialog-primary is-danger" disabled="">Block<\/button>/, 'waits for the real relation first');
  const unblock = renderToStaticMarkup(h(BlockConfirmDialog, { target: { id: 2002, username: 'leahspikes', relation: 'block' } }));
  assert.match(unblock, /data-title="Unblock" data-handle="@leahspikes"/);
  assert.match(unblock, /class="rora-action-dialog-primary" disabled="">Unblock<\/button>/);
  assert.match(unblock, /Your friendship isn&#x27;t restored/);
});

test('every line of the confirmations has an icon and says what the server does', () => {
  const lines = [...closeDmPoints('@x'), ...blockSections().flatMap((section) => section.points), ...unblockPoints()];
  assert.ok(lines.every((line) => typeof line.icon === 'string' && line.icon && line.text.trim().length > 10));
  assert.deepEqual(blockSections().map((section) => section.points.length), [3, 2, 3]);
});

test('the composer gives way to a notice in a DM either side has blocked', () => {
  const mine = blockRelationFrom(2002, { relation: 'block', blocked: true, blockedByTarget: false });
  assert.deepEqual(mine, { userId: '2002', blocked: true, blockedByTarget: false });
  assert.equal(blockedComposerNotice(mine, '@leahspikes'), 'You blocked @leahspikes. Unblock in Settings to message.');
  const theirs = blockRelationFrom(2002, { relation: null, blockedByTarget: true });
  assert.equal(blockedComposerNotice(theirs, '@leahspikes'), "You can't message this account.");
  assert.equal(blockedComposerNotice(blockRelationFrom(2002, { relation: 'restrict', restricted: true }), '@x'), '', 'a restriction still lets you write');
  assert.equal(blockedComposerNotice(blockRelationFrom(2002, {}), '@x'), '');
  assert.equal(blockedComposerNotice(null, '@x'), '');
});
