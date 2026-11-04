import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction, stateStore } from './cpSourceHarness.mjs';
import { recipeWorkShareTarget, canShareRecipeWork } from '../../src/blocks/features/recipeShare.js';
import { publicShowcaseShareUrl } from '../../src/blocks/features/showcase/showcaseShare.js';
import { trustedShareUrl } from '../../src/platform/sharePolicy.js';
import { normalizeWork as readerWork } from '../../src/blocks/features/reader/readerWork.js';
import { normalizeWork as legacyWork } from '../../src/blocks/features/showcase/showcaseWork.js';
import { normalizeRuntimeWork } from '../../src/blocks/features/showcase/showcaseRuntimeModel.js';

const read = { id: '41', title: 'Fixture', visibility: 'public', updatedAt: 'v1', capabilities: { canShare: true },
  share: { type: 'verse-post', id: '91', url: 'https://rorasocial.com/s/verse-post/91/work' } };
const reader = 'blocks/features/reader/useReaderRuntime.js';
const showcase = 'blocks/features/showcase/useShowcaseRuntime.js';
const host = 'blocks/features/showcase/ShowcaseHost.jsx';
const captureShare = () => () => true;
const flush = () => new Promise(resolve => setImmediate(resolve));

test('canonical target preserves post identity, never guesses it from native work id', () => {
  assert.deepEqual(recipeWorkShareTarget(read), read.share);
  for (const share of [null, { ...read.share, id: '41' }, { ...read.share, type: 'post' },
    { ...read.share, url: 'https://evil.invalid/s/verse-post/91/work' },
    { ...read.share, url: read.share.url + '?title=private' }, { ...read.share, url: read.share.url + '/extra' }]) {
    assert.equal(canShareRecipeWork({ ...read, share }), false);
  }
  for (const value of [false, undefined, null, 1, 'true']) assert.equal(canShareRecipeWork({ ...read, capabilities: { canShare: value } }), false);
});
for (const [name, normalize] of [['Reader', readerWork], ['Showcase', normalizeRuntimeWork], ['legacy Showcase', legacyWork]]) {
  test(`${name} adapter retains share projection; mutation echo stays unavailable`, () => {
    assert.deepEqual(recipeWorkShareTarget(normalize(read)), read.share);
    const echo = normalize({ id: 41, visibility: 'public' });
    assert.ok(echo); assert.equal(canShareRecipeWork(echo), false);
    assert.equal(canShareRecipeWork(normalize({ ...read, capabilities: {} })), false);
  });
}
for (const [name, value] of [['missing', undefined], ['false', false], ['truthy string', 'true']]) {
  test(`Reader share handler refuses ${name} capability despite public label`, () => {
    const intents = [], notices = [];
    const share = sourceFunction(reader, 'shareWork', { captureShare, recipeWorkShareTarget, emitIntent: v => intents.push(v), raiseNotice: v => notices.push(v), verseType: 'reader' });
    share({ ...read, capabilities: { canShare: value } });
    assert.equal(intents.length, 0); assert.equal(notices.length, 1);
  });
}
test('Reader shares the returned target even when the legacy visibility label is missing', () => {
  const intents = [];
  sourceFunction(reader, 'shareWork', { captureShare, recipeWorkShareTarget, emitIntent: v => intents.push(v), raiseNotice: () => {}, verseType: 'reader' })({ ...read, visibility: undefined });
  assert.equal(intents.length, 1); assert.equal(intents[0].payload.postId, '91'); assert.equal(intents[0].payload.canonicalUrl, read.share.url);
});
for (const recipe of ['reader', 'showcase']) {
  const command = recipe === 'reader' ? 'reader:share-archive' : 'showcase:share-wall';
  const build = sourceFunction(`commands/providers/${recipe}Commands.js`, 'buildCommands', {
    COMMAND_SOURCE: {}, GROUP_KEYS: {}, VERSE_CAPABILITY: {}, ARCHIVE: () => ({}), WALL: () => ({}),
    can: () => false, declaresControl: () => false, buildDeclaredInviteCommands: () => [], isLegacyRecipeDesignRetired: () => true,
  });
  test(`${recipe} command uses recipe_state capability, not owner role or declaration`, () => {
    for (const value of [undefined, false, 'true']) assert.equal(build({ role: 'owner', capabilities: { canShare: true }, recipeState: { capabilities: { canShare: value } } }).some(x => x.id === command), false);
    assert.equal(build({ role: 'member', recipeState: { capabilities: { canShare: true } } }).some(x => x.id === command), true);
  });
}
function shareHarness(overrides = {}) {
  const posts = [];
  const bindings = { base: '/verses/81/showcase', captureShare, isPublic: false,
    runtime: { capabilities: { canShare: true }, share: { wallUrl: 'https://rorasocial.com/s/verse/81/shapes' } },
    activeWork: read, works: [read], publicShowcaseShareUrl, recipeWorkShareTarget, trustedShareUrl, LOCAL_OUTCOME: {},
    axios: { post: async (...args) => { posts.push(args); return { data: { url: read.share.url, publiclyReadable: true } }; } }, ...overrides };
  return { posts, bindings, share: sourceFunction(showcase, 'share', bindings) };
}
test('public Showcase work uses canonical target without a resolver write or wall URL guess', async () => {
  const h = shareHarness({ isPublic: true }); const result = await h.share('work', '41');
  assert.equal(result.url, read.share.url); assert.equal(h.posts.length, 0);
});
test('member Showcase resolves current authority using native work id, returns canonical post target', async () => {
  const h = shareHarness(); const result = await h.share('work', '41');
  assert.equal(h.posts.length, 1); assert.deepEqual(h.posts[0][1], { target: 'work', workId: '41' });
  assert.equal(result.share?.id, '91'); assert.equal(result.publiclyReadable, true);
});
test('private work under a public wall cannot call resolve; missing runtime flag cannot share wall', async () => {
  const h = shareHarness({ activeWork: { ...read, capabilities: {} }, works: [] });
  await assert.rejects(h.share('work', '41')); assert.equal(h.posts.length, 0);
  const wall = shareHarness({ runtime: { share: { wallUrl: 'https://rorasocial.com/s/verse/81/shapes' } } });
  await assert.rejects(wall.share()); assert.equal(wall.posts.length, 0);
});
test('unknown target and vanished work are refused without network', async () => {
  const h = shareHarness(); await assert.rejects(h.share('not-a-target')); await assert.rejects(h.share('work', 'missing'));
  assert.equal(h.posts.length, 0);
});
test('later denial is returned once with no resend', async () => {
  let calls = 0; const h = shareHarness({ axios: { post: async () => { calls++; throw Object.assign(Error('Sharing unavailable'), { response: { status: 403 } }); } } });
  await assert.rejects(h.share('work', '41')); assert.equal(calls, 1);
});
test('resolver cannot return a private, foreign or mismatched canonical target', async () => {
  for (const data of [{ url: read.share.url, publiclyReadable: false }, { url: 'https://evil.invalid', publiclyReadable: true }, { url: 'https://rorasocial.com/s/verse-post/44/work', publiclyReadable: true }]) {
    const h = shareHarness({ axios: { post: async () => ({ data }) } }); await assert.rejects(h.share('work', '41'));
  }
});
test('late Showcase resolver cannot escape after its account or route departs', async () => {
  let live = true;
  const h = shareHarness({ captureShare: () => () => live, axios: { post: async () => { live = false; return { data: { url: read.share.url, publiclyReadable: true } }; } } });
  await assert.rejects(h.share('work', '41'));
});
test('late host response cannot open Main Share or toast on a departed mount', async () => {
  let live = true; const intents = [], notices = [];
  const share = sourceFunction(host, 'shareWork', { captureShare: () => () => live, recipeWorkShareTarget, isPublic: false, verse: {},
    actions: { share: async () => { live = false; return { url: read.share.url, share: read.share }; } },
    emitIntent: v => intents.push(v), failRora: v => notices.push(v), confirmRora: v => notices.push(v) });
  await share(read); assert.equal(intents.length, 0); assert.equal(notices.length, 0);
});
test('Showcase host opens existing Main Share with the canonical post identity', async () => {
  const intents = [];
  const share = sourceFunction(host, 'shareWork', { captureShare, recipeWorkShareTarget, isPublic: false, verse: {},
    actions: { share: async () => ({ url: read.share.url, share: read.share }) },
    emitIntent: v => intents.push(v), failRora: () => assert.fail('unexpected notice') });
  await share(read); assert.equal(intents[0].payload.postId, '91'); assert.equal(intents[0].payload.canonicalUrl, read.share.url);
});
test('Main Share adapter preserves the returned target through the existing integration seam', () => {
  const build = sourceFunction('verseNav.jsx', 'buildVersePostShareTarget', {
    normalizeVerseAvailabilityKey: v => v, resolveSharePreviewImage: () => '', canonicalVerseType: 'reader', canonicalWriteVerseType: 'reader',
    verseName: 'fixture', verseManifest: {}, defaultSurface: 'archive', subAccnt: {}, resolvedVerseId: 81,
  });
  const result = build({ postId: read.share.id, post: { id: read.id }, canonicalUrl: read.share.url, recipeKey: 'reader' });
  assert.equal(result.id, '91'); assert.equal(result.internalShare.contentId, '91'); assert.equal(result.canonicalUrl, read.share.url);
});
test('Reader archive is fail closed and a cancelled native share never records setup', async () => {
  let copies = 0, posts = 0;
  const previous = globalThis.navigator; Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { share: async () => { copies++; throw Object.assign(Error('cancel'), { name: 'AbortError' }); } } });
  try {
    for (const canShare of [false, true]) {
      const share = sourceFunction(reader, 'shareArchive', { window: {}, captureShare, trustedShareUrl, capabilities: { canShare, canManageWorks: true }, runtime: { share: { archiveUrl: 'https://rorasocial.com/s/verse/81/archive' } },
        raiseNotice: () => {}, showToast: () => {}, axios: { post: async () => posts++ }, verseId: 81 });
      assert.equal(await share(), false);
    }
    assert.equal(copies, 1); assert.equal(posts, 0);
  } finally { Object.defineProperty(globalThis, 'navigator', { configurable: true, value: previous }); }
});
test('post-edit read updates only share fields of the same version, never an intervening edit', async () => {
  const store = stateStore({ works: [{ ...read, title: 'Latest local', updatedAt: 'v2' }], archived: [], saved: [], active: { ...read, title: 'Accepted', share: null } });
  const refresh = sourceFunction(reader, 'refreshShareProjection', { captureShare, fetchWork: async () => ({ ...read, title: 'Read title' }),
    setWorks: store.set('works'), setArchivedWorks: store.set('archived'), setSavedWorks: store.set('saved'), setActiveWork: store.set('active') });
  refresh(read); await flush(); assert.equal(store.state.works[0].updatedAt, 'v2'); assert.equal(store.state.works[0].title, 'Latest local');
  assert.equal(store.state.active.title, 'Accepted'); assert.deepEqual(store.state.active.share, read.share);
});
test('failed post-edit read keeps accepted content without granting a share', async () => {
  const store = stateStore({ active: { ...read, share: null, capabilities: {} } });
  const refresh = sourceFunction(reader, 'refreshShareProjection', { captureShare, fetchWork: async () => { throw Error('offline'); },
    setWorks: () => assert.fail('no state change'), setArchivedWorks: () => {}, setSavedWorks: () => {}, setActiveWork: store.set('active') });
  refresh(read); await flush(); assert.equal(store.state.active.id, '41'); assert.equal(canShareRecipeWork(store.state.active), false);
});
test('post-edit read does not publish after unmount or account departure', async () => {
  let live = true, changed = 0;
  const refresh = sourceFunction(reader, 'refreshShareProjection', { captureShare: () => () => live,
    fetchWork: async () => { live = false; return read; },
    setWorks: () => changed++, setArchivedWorks: () => changed++, setSavedWorks: () => changed++, setActiveWork: () => changed++ });
  refresh(read); await flush(); assert.equal(changed, 0);
});
