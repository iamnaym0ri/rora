// Read-only comparison of the published .2 fixture with the completed client.
// Run from the repository root. No server import, HTTP, build or mutation.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { sourceFunction, errorFrom } from '../../../../../../rora-frontend/tests/contracts/cpSourceHarness.mjs';
import { canonicalAestheticPostId, curatedPostCredit } from '../../../../../../rora-frontend/src/verses/aestheticPhone/curatedPosts.js';
import * as packet from '../../../../../../rora-frontend/src/main/contracts/contentPacket.js';
import { isLocalPostId } from '../../../../../../rora-frontend/src/verses/postIdentity.js';
import { acknowledgedVerseLikeCount } from '../../../../../../rora-frontend/src/verses/postCountsStore.js';

const previous = '7aff4fd2d266b57e9ccf953d9ac18d20fe514174';
const published = 'e76f4696a30adc56173ca382cba89ae12d34dee7';
const client = 'b18d4d5e005403c67dade7a522470d5b98f129bf';
const base = 'docs/reports/platform-sweep-2026-10/server/contracts/pexels-as-posts-2026-11-09';
const directory = 'docs/reports/platform-sweep-2026-10/android/evidence/round228';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
const bytes = (ref, path) => git('show', `${ref}:${path}`);
const hash = value => createHash('sha256').update(value).digest('hex');
const oldText = bytes(previous, `${base}.md`), newText = bytes(published, `${base}.md`);
const oldFixtures = JSON.parse(bytes(previous, `${base}.fixtures.json`));
const fixtures = JSON.parse(bytes(published, `${base}.fixtures.json`));
assert.equal(fixtures.contract, 'pexels-as-posts-2026-11-09.2');
const checks = [];
const section = (text, number) => text.split(/(?=^## )/m).find(part => part.startsWith(`## ${number}.`));
for (const number of [1, 4, 5, 6]) {
  assert.ok(section(newText, number));
  assert.equal(section(newText, number), section(oldText, number));
}
checks.push('Identity, attribution, feed and client sections 1/4/5/6 are byte-identical');
const retained = Object.keys(oldFixtures).filter(key => key !== 'contract');
for (const key of retained) assert.deepEqual(fixtures[key], oldFixtures[key], key);
assert.deepEqual(Object.keys(fixtures).filter(key => !(key in oldFixtures)).sort(), ['carryRecovered', 'seedEventPrivate']);
checks.push(`All ${retained.length} existing fixture objects are unchanged; only two new objects`);

const common = { ...packet, canonicalAestheticPostId, isLocalPostId, asText: value => String(value || '').trim(), SEED_ASSET_CONTENT_ORIGIN: 'editorial_seed' };
for (const surface of ['feed', 'focus']) {
  const path = `verses/aestheticPhone/AestheticPhone${surface === 'feed' ? 'Feed' : 'PostFocus'}.jsx`;
  const normalize = surface === 'feed'
    ? sourceFunction(path, 'normalizeItem', { ...common, isSeedAsset: sourceFunction(path, 'isSeedAsset', common), pickMediaUrl: row => row.media?.[0]?.url, pickAuthorSubaccountId: packet.getPacketSubaccountId })
    : sourceFunction(path, 'normalizePost', { ...common, isSeedAssetLikePost: sourceFunction(path, 'isSeedAssetLikePost', common), extractHashtags: () => [], extractMedia: row => row.media, extractSeedAssetId: () => null });
  // Published historicalLiker fields projected onto the unchanged focus shape.
  // This composition is a client fixture, not a new server response assertion.
  let row = normalize({ ...fixtures.focus.post, ...fixtures.carryRecovered.historicalLiker, seedAssetId: 'obsolete', contentOrigin: 'editorial_seed' });
  assert.equal(row.likedByMe, true);
  assert.equal(row.likeCount, 2);
  assert.equal(row.seedAssetId, null);
  assert.equal(curatedPostCredit(row.raw).label, 'Curated by Rora');
  checks.push(`${surface}: actual normalizer keeps recovered historical like/count and attribution`);

  const paths = [];
  const toggle = sourceFunction(path, 'toggleLike', {
    canonicalAestheticPostId, isLocalPostId, verseType: 'aesthetics', verseId: 81, post: row,
    withVersePostCounts: (_, __, write) => write(), acknowledgedVerseLikeCount,
    axios: { post: async (url, body) => { paths.push(url); assert.deepEqual(body, { verseType: 'aesthetics', verseId: 81 }); throw errorFrom(fixtures.seedEventPrivate); } },
    toast: { error() {} }, setItems: update => { [row] = update([row]); }, setPost: update => { row = update(row); },
  });
  await toggle(row);
  assert.equal(row.likedByMe, true);
  assert.equal(row.likeCount, 2);
  assert.deepEqual(paths, ['/verses/posts/9001/like']);
  checks.push(`${surface}: actual ordinary like callback rolls back published private-403 shape, no retry/seed-event`);
}

const request = JSON.parse(readFileSync('docs/reports/platform-sweep-2026-10/android/legal-binding-request.json', 'utf8'));
const manifest = JSON.parse(bytes(published, 'shared/legal/release.json'));
const pendingBindings = Object.entries(request.files).map(([path, values]) => {
  const clientHash = hash(bytes(client, path));
  assert.equal(clientHash, values.required);
  assert.equal(manifest.sourceBindings[path], values.current);
  assert.notEqual(manifest.sourceBindings[path], clientHash);
  return { path, published: manifest.sourceBindings[path], required: clientHash };
});
assert.equal(pendingBindings.length, 4);
assert.equal(manifest.activationAllowed, false);
const frozenPath = 'backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json';
const freeze = JSON.parse(bytes(published, frozenPath));
assert.equal(freeze.arms[102].bodyHash, '02185f8b2b5de6f1');
assert.equal(bytes(previous, frozenPath), bytes(published, frozenPath));
checks.push('Published source still needs exactly the existing four binding hashes and one frozen bodyHash');

const paths = git('diff', '--name-only', previous, published).trim().split('\n');
assert.equal(paths.some(path => /^(rora-frontend|rora-admin-portal|embed-worker)\//.test(path)), false);
const locks = ['package-lock.json', 'rora-frontend/package-lock.json'];
for (const path of locks) assert.equal(bytes(previous, path), bytes(published, path));
checks.push('Published delta has no frontend/admin/worker or lockfile changes');
const result = {
  source: 'fixture/read-only Git objects; not incorporated, independently accepted, built or deployed',
  client, previous, published, contract: fixtures.contract,
  hashes: { contract: hash(newText), fixtures: hash(bytes(published, `${base}.fixtures.json`)), clientSection6: hash(section(newText, 6)) },
  checks, pendingBindings, frozenIntent: { path: frozenPath, pointer: '/arms/102/bodyHash', published: freeze.arms[102].bodyHash, required: 'edc55d0d6ccadd04' },
  limits: ['No new seed-event consumer: its 409/503 do not add a client API path.', 'Recovered historical fields are composed with the unchanged focus fixture.', 'Private 403 is injected into the ordinary callback; no backend/DB authority certification.', 'Prior full Node/Chromium evidence carries; independent server review and final fold remain pending.'],
};
writeFileSync(`${directory}/contract2-compatibility.json`, JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ checks: checks.length, passed: checks.length, contract: result.contract, hashes: result.hashes }) + '\n');
