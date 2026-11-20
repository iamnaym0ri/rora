// Release 2.2.19n (owner, 20 Nov: N26): the Verse preview's info overlay explains the Verse in plain sentences.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVersePreviewGuide, compactNumber, joinSentence, previewRecipeKey, sinceWords, monthYear,
} from '../pages/versePreviewGuide.js';

const NOW = Date.parse('2026-11-20T12:00:00Z');

test('each recipe gets its own plain explanation; an unknown kind names itself', () => {
  const showcase = buildVersePreviewGuide({ preview: { verse: { recipe_key: 'showcase_wall' } }, joinState: 'joinable', now: NOW });
  assert.equal(showcase.kind.title, 'A Showcase Wall');
  assert.match(showcase.kind.intro, /gallery of finished work/);
  assert.deepEqual(showcase.actions.map(([icon]) => icon), ['ImagePlus', 'Star', 'MessageCircle']);
  assert.equal(buildVersePreviewGuide({ preview: { verse: { recipe_key: 'reader' } } }).kind.title, 'A Reader Verse');
  assert.equal(buildVersePreviewGuide({ preview: { verse: {} }, verseKey: 'aesthetics' }).kind.title, 'An Aesthetic Verse');
  assert.equal(buildVersePreviewGuide({ preview: { verse: { recipe_key: 'open_hours' } }, kindLabel: 'Open Hours' }).kind.title, 'An Open Hours Verse');
  assert.equal(buildVersePreviewGuide({ preview: { verse: {} } }).kind.title, 'A Verse');
  assert.equal(previewRecipeKey({ product: { recipeKey: 'SHOWCASE' } }), 'showcase_wall');
  // Every user-made Verse is built on the aesthetic_club template: that never makes it "An Aesthetic Verse".
  assert.equal(previewRecipeKey({ verse: { template_key: 'aesthetic_club', slug: 'cipher' } }, 'aesthetic_club'), '');
  assert.equal(buildVersePreviewGuide({ preview: { verse: { template_key: 'aesthetic_club', slug: 'cipher' } }, verseKey: 'aesthetic_club' }).kind.title, 'A Verse');
});

test('the join sentence fits the viewer: member, open, invite only, requested, invited, coming soon, dormant, signed out', () => {
  assert.match(joinSentence({ joinState: 'member', ctaKind: 'member' })[1], /You are a member/);
  assert.match(joinSentence({ joinState: 'joinable', ctaKind: 'joinable' })[1], /Anyone can join/);
  assert.match(joinSentence({ joinState: 'requestable', ctaKind: 'requestable' })[1], /invite only/);
  assert.match(joinSentence({ joinState: 'requested', ctaKind: 'requested' })[1], /waiting for the owner/);
  assert.match(joinSentence({ joinState: 'requestable', ctaKind: 'accept_invite' })[1], /You have been invited/);
  assert.match(joinSentence({ joinState: 'joinable', comingSoon: true })[1], /Coming soon/);
  assert.match(joinSentence({ joinState: 'member', isDormant: true })[1], /resting/);
  assert.match(joinSentence({ catalogPreview: true })[1], /Sign in/);
});

test('facts read as short sentences, from the S10 fields first, and missing data is left out', () => {
  const guide = buildVersePreviewGuide({
    now: NOW,
    preview: {
      verse: { recipe_key: 'reader', member_count: 1, post_count: 42, like_count: 1234, created_at: '2026-03-09T10:00:00Z', last_activity_at: '2026-11-20T09:00:00Z' },
      showcase: { stats: [{ label: 'Episodes', value: '12' }, { label: '', value: '3' }, { label: 'Launch state', value: 'Ready' }, { label: 'Owner setup', value: 'Command Panel' }] },
    },
  });
  assert.deepEqual(guide.facts, [
    ['Users', '1 member so far'],
    ['LayoutGrid', '42 works shared'],
    ['Heart', '1.2K likes'],
    ['Activity', 'Last active 3 hours ago'],
    ['CalendarDays', 'Started in March 2026'],
  ]);
  assert.deepEqual(guide.highlights, ['12 Episodes']);
  const sparse = buildVersePreviewGuide({ now: NOW, preview: { verse: { recipe_key: 'aesthetic' }, stats: { memberCount: 0, likeCount: 0 } } });
  assert.deepEqual(sparse.facts, [['Users', 'No members yet. You could be the first.']]);
});

test('numbers and times are written the way people say them', () => {
  assert.deepEqual([999, 1000, 1234, 15400, 999999, 1200000].map(compactNumber), ['999', '1K', '1.2K', '15.4K', '1M', '1.2M']);
  assert.equal(sinceWords('2026-11-20T11:59:30Z', NOW), 'just now');
  assert.equal(sinceWords('2026-11-20T11:30:00Z', NOW), '30 minutes ago');
  assert.equal(sinceWords('2026-11-19T12:00:00Z', NOW), '1 day ago');
  assert.equal(sinceWords('2026-01-01T00:00:00Z', NOW), null, 'too long ago to say "active"');
  assert.equal(monthYear('2025-12-31T23:00:00Z'), 'December 2025');
  assert.equal(monthYear('not a date'), null);
});

// 2.2.19n (iMac, N26): the preview of an invite-only Verse to a signed-in non-member is the server's `catalog` one too
// (access "catalog", viewer.authenticated true, joinState "requestable"); its sheet said "Sign in to Rora to join".
test('a signed-in viewer of a catalog preview reads the invite-only sentence; a signed-out one is asked to sign in', () => {
  const invited = { access: 'catalog', verse: { visibility: 'invite_only' }, viewer: { authenticated: true, isMember: false, cta: 'invite_required', joinState: 'requestable' } };
  const signedIn = buildVersePreviewGuide({ preview: invited, joinState: 'requestable', ctaKind: 'requestable', catalogPreview: true, now: NOW });
  assert.match(signedIn.join[1], /This Verse is invite only/);
  assert.doesNotMatch(signedIn.join[1], /Sign in/);
  const signedOut = buildVersePreviewGuide({ preview: { ...invited, viewer: { authenticated: false } }, joinState: 'requestable', ctaKind: 'requestable', catalogPreview: true, now: NOW });
  assert.match(signedOut.join[1], /Sign in to Rora to join/);
  const noViewer = buildVersePreviewGuide({ preview: { access: 'catalog', verse: {} }, joinState: 'joinable', ctaKind: 'joinable', catalogPreview: true, now: NOW });
  assert.match(noViewer.join[1], /Sign in to Rora to join/, 'a preview with no viewer block stays a signed-out one');
});
