// Server client-contract review of android cc2bb412 (delta from 3eef61b3): R3C-1 closure check (PS-AGE-API-904).
// Usage: node data-delete-retry.check.mjs <path to rora-frontend/src/main/settings of the reviewed tree>
// Runs the real parentDataController.js against a fake API. Contract parent-link-2026-10-30.5 operations.lostAnswer:
// after a 404 operation status, the only safe continuation is a same-key retry of the exact saved body.
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = path.resolve(process.argv[2] || '.');
const load = (name) => import(pathToFileURL(path.join(dir, name)).href);
const { createParentDataController } = await load('parentDataController.js');
const { dataKey } = await load('parentData.js');

const ACCOUNT = 7, TEEN = 9, OP = '22222222-2222-4222-8222-222222222222';
const LINK = { linkId: '11111111-1111-4111-8111-111111111111', role: 'parent', parent: { userId: ACCOUNT }, teen: { userId: TEEN, username: 'teen' } };
const err = (status, code) => Object.assign(new Error(String(status)), { response: { status, data: { code } } });
const receipt = { ok: true, operationId: OP, deleted: ['usage'], notDeleted: [] };

function harness(script) {
  const rows = new Map(), calls = [];
  const store = {
    flush: async () => true,
    get: (a, k) => rows.get(`${a}:${k}`) ?? null,
    put: (a, k, v) => { rows.set(`${a}:${k}`, JSON.parse(JSON.stringify(v))); return true; },
    removeAndFlush: async (a, k) => { rows.delete(`${a}:${k}`); return true; },
  };
  let ids = 0;
  const api = {
    post: async (url, body, opts) => { calls.push({ m: 'POST', url, body: JSON.stringify(body), key: opts?.headers?.['Idempotency-Key'] }); return script.post(calls.filter(c => c.m === 'POST').length); },
    get: async (url) => { calls.push({ m: 'GET', url }); return script.get(calls.filter(c => c.m === 'GET').length); },
  };
  let state;
  const c = createParentDataController({ account: ACCOUNT, link: LINK, api, store, emit: (s) => { state = s; },
    exportData: async () => 'x', newId: () => { ids++; return OP; } });
  return { c, calls, rows, st: () => state, ids: () => ids, saved: () => store.get(ACCOUNT, dataKey(LINK.linkId)) };
}
const posts = (h) => h.calls.filter(c => c.m === 'POST');
const out = [];

// A: lost send -> 404 -> explicit retry with the same key and body -> receipt settles.
{
  const h = harness({ post: (n) => { if (n === 1) throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }); return { status: 200, data: receipt }; },
    get: () => { throw err(404, 'parent_link_operation_not_found'); } });
  await h.c.delete(['usage'], true);
  assert.ok(h.st().pending && h.st().retryAllowed === true, 'A: pending with retry offered after a fresh 404');
  await h.c.check();
  assert.equal(posts(h).length, 1, 'A: a status check never sends');
  await h.c.retry();
  const p = posts(h);
  assert.equal(p.length, 2, 'A: exactly one retry POST');
  assert.equal(p[1].key, p[0].key, 'A: same Idempotency-Key'); assert.equal(p[1].body, p[0].body, 'A: exact body');
  assert.equal(h.ids(), 1, 'A: no new operation id');
  const gets = h.calls.map(c => c.m).join(',');
  assert.match(gets, /GET,POST$/, 'A: the retry is preceded by a fresh status read');
  assert.equal(h.st().pending, null, 'A: settled'); assert.deepEqual(h.st().result?.deleted, ['usage']); assert.equal(h.saved(), null, 'A: row removed');
  out.push('A lost send -> 404 -> retry same key+body -> receipt settles: PASS');
}
// B: the original committed after the 404: the status read in retry() settles it, no POST.
{
  let g = 0;
  const h = harness({ post: () => { throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }); },
    get: () => { g++; if (g === 1) throw err(404, 'parent_link_operation_not_found');
      return { status: 200, data: { ok: true, operation: { operationId: OP, kind: 'data_deleted', status: 200, result: receipt } } }; } });
  await h.c.delete(['usage'], true);
  await h.c.retry();
  assert.equal(posts(h).length, 1, 'B: no second POST when the status shows the commit');
  assert.equal(h.st().pending, null, 'B: settled from the status receipt');
  out.push('B in-transit commit found by the pre-retry status read, no POST: PASS');
}
// C: retry refused 409 parent_link_not_active -> cleared, no deletion claimed.
{
  const h = harness({ post: (n) => { if (n === 1) throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }); throw err(409, 'parent_link_not_active'); },
    get: () => { throw err(404, 'parent_link_operation_not_found'); } });
  await h.c.delete(['usage'], true); await h.c.retry();
  assert.equal(h.st().pending, null, 'C: cleared'); assert.equal(h.st().result, null, 'C: no deletion result');
  assert.match(h.st().error, /refused/); assert.equal(h.saved(), null);
  out.push('C retry refused parent_link_not_active -> cleared, no deletion claimed: PASS');
}
// D: retry answered 503 -> stays pending, status-first again, no new id, no automatic resend.
{
  const h = harness({ post: (n) => { if (n === 1) throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }); throw err(503, 'parent_link_unavailable'); },
    get: () => { throw err(404, 'parent_link_operation_not_found'); } });
  await h.c.delete(['usage'], true); await h.c.retry();
  assert.ok(h.st().pending, 'D: still pending'); assert.equal(posts(h).length, 2, 'D: no automatic resend'); assert.equal(h.ids(), 1);
  assert.ok(h.saved(), 'D: saved row kept');
  out.push('D retry 503 -> pending kept, no automatic resend, no new id: PASS');
}
// E: retry is a no-op unless a fresh 404 allowed it.
{
  const h = harness({ post: () => { throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }); },
    get: () => { throw err(503, 'parent_link_unavailable'); } });
  await h.c.delete(['usage'], true);
  assert.equal(h.st().retryAllowed, false, 'E: a 503 status read does not offer retry');
  await h.c.retry(); assert.equal(posts(h).length, 1, 'E: retry refused without a fresh 404');
  out.push('E retry unavailable unless the fresh status read answered 404: PASS');
}
console.log(out.join('\n')); console.log('R3C-1 CLOSED (5/5)');
