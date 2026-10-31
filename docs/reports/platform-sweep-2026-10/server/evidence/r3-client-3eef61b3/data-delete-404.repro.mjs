// Server client-contract review of android 3eef61b3 (PS-AGE-API-904, finding R3C-1).
// Usage: node data-delete-404.repro.mjs <path to rora-frontend/src/main/settings of the reviewed tree>
// A parent's data deletion whose request never committed (transport failure, then the
// operation status answers 404 parent_link_operation_not_found) stays pending with no
// converging action: "Check deletion status" re-reads the same 404 forever, there is no
// same-key retry and no discard, and the pending row blocks "End parent link" and every
// controls save for that link on that device (recovery 'mutation' rows have no TTL).
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = path.resolve(process.argv[2] || '.');
const load = (name) => import(pathToFileURL(path.join(dir, name)).href);
const { createParentDataController } = await load('parentDataController.js');
const { createParentLinkController } = await load('parentLinkController.js');
const { dataKey } = await load('parentData.js');

const ACCOUNT = 7, TEEN = 9;
const LINK = { linkId: '11111111-1111-4111-8111-111111111111', role: 'parent', parent: { userId: ACCOUNT }, teen: { userId: TEEN, username: 'teen' } };
const rows = new Map();
const store = {
  flush: async () => true,
  get: (a, k) => rows.get(`${a}:${k}`) ?? null,
  put: (a, k, v) => { rows.set(`${a}:${k}`, JSON.parse(JSON.stringify(v))); return true; },
  removeAndFlush: async (a, k) => { rows.delete(`${a}:${k}`); return true; },
};
const calls = [];
const notFound = () => Object.assign(new Error('404'), { response: { status: 404, data: { code: 'parent_link_operation_not_found' } } });
const api = {
  post: async (url) => { calls.push(['POST', url]); throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }); },
  get: async (url) => { calls.push(['GET', url]); if (url.includes('/operations/')) throw notFound(); throw new Error('unexpected ' + url); },
};
let state;
const data = createParentDataController({ account: ACCOUNT, link: LINK, api, store, emit: (s) => { state = s; },
  exportData: async () => 'x', newId: () => '22222222-2222-4222-8222-222222222222' });

await data.delete(['usage'], true);
assert.equal(calls.filter(([m]) => m === 'POST').length, 1, 'one POST');
assert.ok(state.pending, 'deletion stays pending after the 404 status read');
console.log('after send failure + 404:', JSON.stringify({ pending: Boolean(state.pending), error: state.error }));

for (let i = 0; i < 3; i++) await data.check();
assert.ok(state.pending, 'still pending after repeated status checks');
assert.equal(calls.filter(([m]) => m === 'POST').length, 1, 'no converging same-key retry exists');
assert.ok(!('retryAllowed' in state), 'the data controller exposes no retry state');
console.log('after 3 more checks:', JSON.stringify({ pending: Boolean(state.pending), posts: calls.filter(([m]) => m === 'POST').length }));
assert.ok(store.get(ACCOUNT, dataKey(LINK.linkId)), 'the saved row remains (mutation rows have no TTL)');

// The same device can no longer end the link.
let linkState;
const linkApi = { get: async () => ({ status: 200, data: { ok: true, version: 'parent-link-2026-10-30.5', asTeen: null,
  asParent: { invitations: [], links: [{ linkId: LINK.linkId, role: 'parent', state: 'active', teen: { userId: TEEN, username: 'teen', displayName: '' }, parent: { userId: ACCOUNT, username: 'p', displayName: '' }, expiresAt: '', revision: 1 }], capacity: { max: 5, active: 1 } } } }),
  post: async () => { throw new Error('end must not be sent'); } };
const lc = createParentLinkController({ account: ACCOUNT, api: linkApi, store, emit: (s) => { linkState = s; } });
await lc.start();
assert.ok(linkState.snapshot, 'link snapshot loaded');
await lc.submit('end', LINK.linkId, { confirm: true });
assert.match(linkState.error, /still unconfirmed/);
console.log('end link refused on this device:', JSON.stringify(linkState.error));
console.log('REPRODUCED R3C-1');
