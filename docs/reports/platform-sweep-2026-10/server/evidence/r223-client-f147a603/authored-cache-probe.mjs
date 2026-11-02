// Server client-contract probe of android f147a603 authoredPosts.js (in-memory author cache), synthetic data only.
const { createAuthoredPosts } = await import('/tmp/cr223/rora-frontend/src/verses/authoredPosts.js');
let account = '30', clock = 0; const resets = [];
const boundary = { account: () => account, onReset: fn => resets.push(fn) };
const urls = new Set(); const url = { createObjectURL: () => { const u = `blob:${urls.size + 1}`; urls.add(u); return u; }, revokeObjectURL: u => urls.delete(u) };
const cache = createAuthoredPosts({ boundary, url, now: () => clock });
const scope = { account: '30', verseId: 1, persona: 300 }, other = { account: '30', verseId: 1, persona: 301 };
const file = new File([new Uint8Array([1, 2, 3])], 'shape.png', { type: 'image/png' });
cache.remember(scope, { id: 9001, caption: '[sweep-test] probe', visibility: 'public', media: [{ file, kind: 'image' }], author: {} });
const out = {};
out.ownScopeSees = cache.read(scope).map(p => p.id);
out.otherPersonaSees = cache.read(other).map(p => p.id);
out.otherVerseSees = cache.read({ ...scope, verseId: 2 }).map(p => p.id);
account = '31'; out.otherAccountSees = cache.read(scope).map(p => p.id); account = '30';
const held = { id: 9001, caption: '[sweep-test] probe', media: [{ url: 'server.png' }], _moderation: { viewerVisibility: 'under_review_notice', admission: { state: 'checking' } } };
out.heldMergeKeepsLocalBytes = cache.merge(scope, [held])[0].media[0].url.startsWith('blob:');
const removed = { id: 9001, caption: '[This content has been removed]', media: [], mediaUrl: null, _moderation: { viewerVisibility: 'removed_notice', moderationState: 'removed' } };
const afterRemoved = cache.merge(scope, [removed]);
out.removedServerWins = afterRemoved[0].caption === removed.caption && afterRemoved[0].media.length === 0;
out.removedRevokesBlob = urls.size === 0;
out.cacheAfterRemoval = cache.read(scope).map(p => p.id);
// A removal the Feed cannot see (the ranked feed omits removed posts): the local row stays until expiry.
cache.remember(scope, { id: 9002, caption: '[sweep-test] probe 2', visibility: 'public', media: [{ file, kind: 'image' }], author: {} });
out.feedWithoutServerRow = cache.merge(scope, []).map(p => p.id);
clock = 10 * 60_000 + 1; out.feedAfterExpiry = cache.merge(scope, []).map(p => p.id); out.blobsAfterExpiry = urls.size;
cache.remember(scope, { id: 9003, caption: 'x', visibility: 'public', media: [{ file, kind: 'image' }], author: {} });
resets.forEach(fn => fn()); out.afterSessionReset = cache.read(scope).map(p => p.id); out.blobsAfterReset = urls.size;
console.log(JSON.stringify(out, null, 1));
