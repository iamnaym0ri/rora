import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createAuthoredPosts } from '../../src/verses/authoredPosts.js';
import { createSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { createRecoveryStore } from '../../src/platform/recoveryStore.js';
import { prepareShowcasePosting, submitShowcasePosting } from '../../src/blocks/features/showcase/showcasePosting.js';
const base = '1c1bafa718ea614e8ae6572ae651c153e238d118';
async function prior(relative) {
  const source = execFileSync('git', ['show', `${base}:rora-frontend/${relative}`], { encoding: 'utf8' })
    .replace(/from\s+(['"])(\.[^'"]+)\1/g, (_, q, p) => `from ${q}${pathToFileURL(path.resolve(path.dirname(relative), p)).href}${q}`);
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
}
const oldCache = (await prior('src/verses/authoredPosts.js')).createAuthoredPosts;
const oldShowcase = await prior('src/blocks/features/showcase/showcasePosting.js');
const cache = factory => {
  const boundary = createSessionBoundary(); boundary.reset(30); let now = 0, signalled = false;
  const store = factory({ boundary, now: () => now, url: { createObjectURL: () => 'blob:generated', revokeObjectURL() {} } });
  store.onRetired?.(() => { signalled = true; }); const scope = { account: 30, verseId: 1, persona: 12 };
  store.remember(scope, { id: '501', composerOperationId: 'original', media: [{ file: new Blob(['shapes']) }] });
  now = 600001; store.read(scope); return signalled;
};
async function showcase(prepare, submit) {
  let disk; const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, v) => { disk = v; } } });
  const key = 'draft:showcase:1:1:new';
  store.put(30, key, { draft: { title: 'Original shapes', resourceIds: [], coverResourceId: 'fixture-resource', visibility: 'members' }, attemptId: 'original', uploadId: 'original-upload' });
  const args = { store, account: 30, key, live: () => true, verseId: 1, personaId: 12,
    progress() {}, actions: { createWork: async () => ({ work: { id: '501' } }) } };
  const posting = await prepare(args); await submit({ ...args, posting });
  return store.entries(30, 'published-post:').some(row => row.value.postId === '501' && JSON.parse(row.value.draftSnapshot).title === 'Original shapes');
}
const results = [
  { scenario: 'cache-expiry-must-signal-exact-post', parentPass: cache(oldCache), currentPass: cache(createAuthoredPosts) },
  { scenario: 'acknowledged-showcase-must-retain-original-for-later-removal',
    parentPass: await showcase(oldShowcase.prepareShowcasePosting, oldShowcase.submitShowcasePosting),
    currentPass: await showcase(prepareShowcasePosting, submitShowcasePosting) },
].map(row => ({ ...row, parent: base, expectedRegression: !row.parentPass && row.currentPass }));
writeFileSync(process.argv[2], JSON.stringify(results, null, 2) + '\n'); process.stdout.write(JSON.stringify(results) + '\n');
if (results.some(row => !row.expectedRegression)) process.exitCode = 1;
