import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction, stateStore } from './cpSourceHarness.mjs';
import { readerErrorMessage } from '../../src/blocks/features/reader/readerRuntimeModel.js';

const rejected = status => { throw Object.assign(new Error('Synthetic response'), { response: { status, data: { code: status === 422 ? 'content_refused' : undefined } } }); };
for (const [profile, favourites] of [[422,503],[503,422],[403,200],[200,422],[200,503],[503,200],[408,503],[422,422],[200,200]]) {
  test(`CP07-IOS-CURATOR-01: profile ${profile}, favourites ${favourites} keep independent outcomes`, async () => {
    const editor = { displayName: 'Curator draft', bio: 'Kept biography', links: [], favouriteWorkIds: [9001], avatarChanged: true, stagedAvatarResourceId: 'staged', avatar: {} };
    const store = stateStore({ editor, runtime: { identity: { curator: {} }, viewer: {} } }), calls = [], notices = [];
    const save = sourceFunction('blocks/features/reader/useReaderRuntime.js', 'saveCuratorProfile', {
      curatorEditor: editor, verseId: 71, READER_CURATOR_LIMITS: { displayName: 80, bio: 400, links: 5 },
      setCuratorEditor: store.set('editor'), setRuntime: store.set('runtime'), managedReaderAvatar: value => value,
      errorMessage: readerErrorMessage, raiseNotice: (...args) => notices.push(args),
      axios: { patch: async (url, body) => { calls.push({ url, body }); return profile === 200 ? { data: { curator: { displayName: body.displayName } } } : rejected(profile); },
        put: async (url, body) => { calls.push({ url, body }); return favourites === 200 ? { data: { favouriteWorkIds: body.workIds } } : rejected(favourites); } },
    });
    await save();
    assert.equal(calls.length, 2, 'one request per operation, no resend');
    if (profile === 200 && favourites === 200) { assert.equal(store.state.editor, null); assert.equal(notices.length, 1); return; }
    assert.equal(notices.length, 0);
    assert.equal(store.state.editor.displayName, editor.displayName);
    assert.equal(store.state.editor.bio, editor.bio);
    assert.deepEqual(store.state.editor.favouriteWorkIds, editor.favouriteWorkIds);
    assert.equal(store.state.editor.busy, false);
    for (const [label,status] of [['Profile',profile],['Favourite works',favourites]]) {
      const expected = status === 200 ? 'saved.' : [403,422].includes(status) ? 'not saved.' : "couldn't be confirmed.";
      assert.ok(store.state.editor.error.includes(`${label} ${expected}`), store.state.editor.error);
    }
    if ([profile,favourites].includes(422)) assert.match(store.state.editor.error, /appears to break Rora’s rules/);
    if (profile !== 200) assert.equal(store.state.editor.stagedAvatarResourceId, 'staged');
  });
}
for (const phonePage of [true,false]) test(`CP07-IOS-HUB-SCROLL-01: ${phonePage ? 'phone heading' : 'desktop surface'} entry`, () => {
  const events = [];
  const element = name => ({ scrollIntoView: value => events.push([name,'scroll',value]), setAttribute: () => {}, focus: value => events.push([name,'focus',value]) });
  const heading = element('heading'), target = { ...element('surface'), getAttribute: () => 'owner:edit-channel', closest: () => ({ querySelector: () => heading }) };
  sourceFunction('blocks/features/commandPanelBlock.jsx', 'focusSurface', { panelRef: { current: { querySelectorAll: () => [target] } }, commandId: 'owner:edit-channel', phonePage })();
  assert.equal(events[0][0], phonePage ? 'heading' : 'surface');
  assert.equal(events[0][2].block, phonePage ? 'start' : 'center');
  assert.deepEqual(events[1][2], { preventScroll: true });
});
