import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './cpSourceHarness.mjs';
import { isLocalPostId } from '../../src/verses/postIdentity.js';

// Execute the real delete callback into the real navigation handler. No HTTP,
// router, phone or owner data is used; delayed responses are controlled promises.
function harness({ result = 'success', seed = false, directId = null } = {}) {
  const preview = { id: 997, text: '[sweep-test] deleted preview', media: ['/fixture.svg'] };
  const initial = { postFocus: { postId: '997', post: preview },
    postFocusStack: [{ postId: '996', post: { id: 996 } }, { postId: '997', post: preview }],
    postFocusReturnTo: { pathname: '/verse/aesthetics/you' },
    phoneTab: 'you', composerSeed: { text: 'unrelated draft' }, feedNonce: 1 };
  const routeStateRef = { current: structuredClone(initial) };
  const routes = [], notices = [], requests = [], intents = [], sheets = [];
  let finish;
  const pending = new Promise((resolve, reject) => { finish = () => result === 'success' ? resolve({ status: 200 }) : reject(new Error('Fixture failure')); });
  const navigate = sourceFunction('verseNav.jsx', 'handleIntent', {
    location: { pathname: directId ? '/verse/aesthetics/feed/item' : '/verse/aesthetics/you', search: directId ? `?postId=${directId}` : '' },
    isAestheticPhone: true, routeStateRef, stripEphemeral: state => ({ ...state }),
    setRouteState: state => { routeStateRef.current = state; },
    navigate: (...args) => routes.push(args), resolvedVerseId: 998, verseName: 'aesthetics',
    logBestEffortIntentError: (_label, error) => { throw error; },
  });
  const remove = sourceFunction('verses/aestheticPhone/AestheticPhonePostFocus.jsx', 'handleDelete', {
    isLocalPostId,
    runtime: { userId: 30, subaccountId: 12 }, authoredPosts: { forget() {} },
    post: { id: 997, isSeedAsset: seed }, verseId: 998, verseType: 'aesthetics',
    axios: { delete: (...args) => { requests.push(args); return pending; } },
    toast: { success: text => notices.push(text), error: text => notices.push(text) },
    setActiveSheet: value => sheets.push(value),
    emitIntent: intent => { intents.push(intent); return navigate(intent); },
  });
  return { initial, routeStateRef, routes, notices, requests, intents, sheets, remove, finish, navigate };
}

test('confirmed delete clears the focused preview and replaces its route immediately', async () => {
  const h = harness(), action = h.remove();
  assert.deepEqual(h.routeStateRef.current, h.initial, 'no optimistic deletion before confirmation');
  assert.deepEqual(h.routes, []);
  h.finish(); await action;
  assert.equal(h.requests.length, 1);
  assert.equal(h.intents.length, 1);
  assert.equal(h.routeStateRef.current.postFocus, null);
  assert.deepEqual(h.routeStateRef.current.postFocusStack, []);
  assert.equal(h.routeStateRef.current.postFocusReturnTo, null);
  assert.equal(h.routeStateRef.current.lastCreatedPostId, null);
  assert.ok(h.routeStateRef.current.feedNonce > 1);
  assert.deepEqual(h.routeStateRef.current.composerSeed, h.initial.composerSeed);
  assert.equal(h.routes[0][0], '/verse/aesthetics/feed');
  assert.equal(h.routes[0][1].replace, true);
  assert.equal(h.routes[0][1].state.postFocus, null);
  assert.deepEqual(h.sheets, [null]);
});

test('direct-route delete closes without a saved focus, but another direct focus remains open', async () => {
  for (const directId of ['997', '995']) {
    const h = harness({ directId });
    h.routeStateRef.current.postFocus = null;
    const action = h.remove(); h.finish(); await action;
    assert.equal(h.routes.length, directId === '997' ? 1 : 0);
    if (directId === '997') assert.equal(h.routes[0][1].replace, true);
  }
});

test('failed delete retains the focused post and return path without a refresh or navigation', async () => {
  const h = harness({ result: 'failure' }), action = h.remove();
  h.finish(); await action;
  assert.deepEqual(h.routeStateRef.current, h.initial);
  assert.deepEqual(h.routes, []);
  assert.deepEqual(h.intents, []);
  assert.deepEqual(h.sheets, []);
  assert.deepEqual(h.notices, ['Could not remove this post.']);
});

test('late delete success prunes only its stale preview and never closes a different focus', async () => {
  const h = harness(), action = h.remove();
  const other = { postId: '995', post: { id: 995, text: 'another post' } };
  h.routeStateRef.current.postFocus = other;
  h.finish(); await action;
  assert.equal(h.routeStateRef.current.postFocus, other);
  assert.deepEqual(h.routeStateRef.current.postFocusStack, [h.initial.postFocusStack[0]]);
  assert.deepEqual(h.routes, []);
  assert.equal(h.routeStateRef.current.phoneTab, 'you');
});

test('seed content never issues a delete or changes navigation', async () => {
  const h = harness({ seed: true });
  await h.remove();
  assert.deepEqual(h.requests, []);
  assert.deepEqual(h.routeStateRef.current, h.initial);
});

for (const mode of ['create', 'edit']) test(`${mode} keeps its existing success route`, async () => {
  const h = harness();
  await h.navigate({ type: 'POST_CREATED', payload: { postId: 998, mode } });
  assert.deepEqual(h.routeStateRef.current.postFocus, h.initial.postFocus);
  assert.equal(h.routeStateRef.current.lastCreatedPostId, 998);
  assert.equal(h.routeStateRef.current.composerSeed, null);
  assert.equal(h.routes[0][0], '/verse/aesthetics/feed');
  assert.equal(h.routes[0][1].replace, undefined);
});
