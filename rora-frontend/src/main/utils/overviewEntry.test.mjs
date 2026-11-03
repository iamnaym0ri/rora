import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOverviewVerseEntryPath, overviewEntryState, restoredOverviewSelection } from './overviewEntry.js';
import { createActiveDeepLinkReturn, resolveDeepLinkOrigin } from './deepLinkReturn.js';

test('Overview keeps recipe, predefined and board entry destinations', () => {
  assert.equal(buildOverviewVerseEntryPath({ verseKey: 'aesthetic', isPredefined: true }), '/verse/aesthetics?surface=activity');
  assert.equal(buildOverviewVerseEntryPath({ verseKey: 'self', slug: 'my archive', defaultSurface: 'feed' }), '/verse/my%20archive/feed');
  assert.equal(buildOverviewVerseEntryPath({ slug: 'hub', defaultSurface: 'messages' }), '/verse/hub/messages');
  const boards = { verseKey: 'aesthetics', isPredefined: true, deepLink: { surface: 'boards' } };
  assert.equal(buildOverviewVerseEntryPath(boards), '/verse/aesthetics?surface=profile-boards');
  assert.equal(buildOverviewVerseEntryPath(boards, { tablet: true }), '/verse/aesthetics/board');
  assert.equal(buildOverviewVerseEntryPath({}), '');
});

test('Overview entry carries the exact Verse ID and returns to Overview with selection, once', () => {
  const state = overviewEntryState({ verseId: 145 }, {
    location: { pathname: '/main/overview', search: '?filter=joined', state: { marker: 'kept' } },
    accountId: 30, subaccountId: 315,
  });
  assert.equal(state.verseId, 145);
  const exit = createActiveDeepLinkReturn(resolveDeepLinkOrigin(state));
  const returned = exit();
  assert.equal(returned.path, '/main/overview?filter=joined');
  assert.equal(returned.state.marker, 'kept');
  assert.equal(restoredOverviewSelection(returned.state, 30), 315);
  assert.equal(restoredOverviewSelection(returned.state, 28), null);
  assert.equal(restoredOverviewSelection(returned.state, undefined), null);
  assert.equal(exit(), null);
});

test('a mounted Verse keeps the Overview exit after a long visit', t => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const exit = createActiveDeepLinkReturn(resolveDeepLinkOrigin(overviewEntryState({ verseId: 1 }, { accountId: 30, subaccountId: 12 })));
  now += 60 * 60 * 1000;
  assert.equal(exit().path, '/main/overview');
});

test('untrusted route segments remain encoded and invalid IDs are never relabelled', () => {
  assert.equal(buildOverviewVerseEntryPath({ slug: '../other?x=1', defaultSurface: 'feed/#x' }), '/verse/..%2Fother%3Fx%3D1/feed%2F%23x');
  for (const verseId of [null, 0, -1, 'oops']) assert.equal(overviewEntryState({ verseId }).verseId, undefined);
});
