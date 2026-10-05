/** Older-page boundary proof against actual Main routes, model and PostgREST.
 * Requires current-schema proof environment. Historical ties are inserted with
 * only the insert-order trigger disabled inside this isolated clone; live rows
 * from before that trigger already retain such timestamps.
 * RORA_PROOF_STATE=/abs/state.json node --experimental-test-module-mocks --test tests/messagesOlderCursor.pgproof.mjs
 */
import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import request from 'supertest';
import { startMessagesProofStack } from './helpers/messagesProofStack.mjs';
import { mockRequireAuth, proofEnvironment, proofPeople, proofProvenance, startMessagesApp } from './helpers/messagesProofApp.mjs';

let stack, app, people;
const evidence = { ...proofProvenance(), generatedAt: new Date().toISOString(), cases: [] };
before(async () => {
  stack = await startMessagesProofStack({ state: process.env.RORA_PROOF_STATE, database: 'msg_older_boundary', productionState: false });
  await proofEnvironment(stack);
  mockRequireAuth(mock);
  app = await startMessagesApp();
  people = proofPeople(stack, { firstPerson: 9_480_001, firstThread: 9_480_001 });
});
after(async () => {
  app?.close();
  await stack?.stop();
  if (process.env.RORA_PROOF_EVIDENCE) writeFileSync(process.env.RORA_PROOF_EVIDENCE, `${JSON.stringify(evidence, null, 2)}\n`);
});
async function scene(label) {
  const viewer = await people.person(`${label}-v`);
  const peer = await people.person(`${label}-p`);
  const outsider = await people.person(`${label}-o`);
  const thread = await people.thread('dm', [viewer, peer]);
  const client = request.agent(app.server);
  await client.post('/test/login').send({ userId: viewer }).expect(200);
  const page = async (params = {}) => {
    const answer = await client.get(`/rora/main/messages/threads/${thread}`).query({ limit: 3, ...params }).expect(200);
    return answer.body;
  };
  // Give the old data exact microsecond ties. IDs cross a digit boundary to
  // distinguish numeric database order from lexical in-memory sorting.
  await stack.query('BEGIN');
  try {
    await stack.query('ALTER TABLE main_messages DISABLE TRIGGER thread_commit_order');
    const start = label === 'ties' ? 999_997 : 2_999_997;
    for (let n = 0; n < 7; n++) {
      const at = n === 0 ? '2026-10-01T10:00:00.000000Z' : n === 6 ? '2026-10-01T10:00:02.000000Z' : '2026-10-01T10:00:01.123456Z';
      await stack.query('INSERT INTO main_messages(id,thread_id,sender_id,body,created_at) OVERRIDING SYSTEM VALUE VALUES ($1,$2,$3,$4,$5)', [start + n, thread, peer, `fixture-${n}`, at]);
    }
    await stack.query('ALTER TABLE main_messages ENABLE TRIGGER thread_commit_order');
    await stack.query('COMMIT');
  } catch (error) { await stack.query('ROLLBACK'); throw error; }
  return { viewer, peer, outsider, thread, client, page };
}
async function drain(page, initial = {}) {
  const pages = [];
  let before = initial.before;
  for (let n = 0; n < 10; n++) {
    const current = await page({ ...initial, ...(before ? { before } : {}) });
    pages.push(current);
    if (!current.pagination.hasMore) break;
    assert.ok(current.pagination.nextBefore, 'a further page has its cursor');
    assert.notEqual(current.pagination.nextBefore, before, 'cursor advances');
    before = current.pagination.nextBefore;
  }
  return pages;
}

test('Main older pages deliver every equal-time row exactly once with stable numeric-ID ordering', async () => {
  const s = await scene('ties');
  const pages = await drain(s.page);
  const ids = pages.flatMap((p) => p.messages.map((m) => String(m.id)));
  const stored = await stack.query('SELECT id::text FROM main_messages WHERE thread_id=$1 ORDER BY main_messages.created_at,main_messages.id', [s.thread]);
  evidence.cases.push({ name: 'historical ties across older boundary', pages: pages.map((p) => ({ ids: p.messages.map((m) => String(m.id)), pagination: p.pagination })), expected: stored.map((r) => r.id), received: ids.length });
  assert.deepEqual([...ids].sort(), stored.map((r) => r.id).sort(), 'a timestamp-only boundary must not skip tied messages');
  assert.equal(new Set(ids).size, ids.length, 'pages do not overlap');
  for (const page of pages) {
    const actual = page.messages.map((m) => Number(m.id));
    assert.deepEqual(actual, [...actual].sort((a, b) => a - b), 'response order follows numeric IDs within the historical instant');
    for (const participant of page.thread.participants) {
      assert.equal(Object.hasOwn(participant, 'lastReadAt'), Number(participant.userId) === s.viewer, 'own read mark only');
    }
  }
  const repeated = await s.page({ before: pages[0].pagination.nextBefore });
  assert.deepEqual(repeated.messages.map((m) => m.id), pages[1].messages.map((m) => m.id), 'exact cursor retry is stable');
  const singleRows = (await drain(s.page, { limit: 1 })).flatMap((p) => p.messages.map((m) => String(m.id)));
  assert.deepEqual(singleRows, stored.map((r) => r.id).reverse(), 'one-row pages resume within the same timestamp');
  const unauthorized = request.agent(app.server);
  await unauthorized.post('/test/login').send({ userId: s.outsider }).expect(200);
  await unauthorized.get(`/rora/main/messages/threads/${s.thread}`).query({ before: pages[0].pagination.nextBefore }).expect(404);
});

test('Main accepts a legacy timestamp and composite cursor after its anchor is edited/deleted; since and read semantics stay intact', async () => {
  const s = await scene('changes');
  const first = await s.page();
  const anchor = first.messages[0];
  const legacy = await s.page({ before: anchor.createdAt });
  assert.deepEqual(legacy.messages.map((m) => m.body), ['fixture-0'], 'bare timestamps retain strict created_at < timestamp semantics');
  const before = first.pagination.nextBefore;
  const olderBefore = await s.page({ before });
  await stack.query("UPDATE main_messages SET body='edited fixture',edited_at=now() WHERE id=$1", [anchor.id]);
  await stack.query('DELETE FROM main_messages WHERE id=$1', [anchor.id]);
  await stack.query("INSERT INTO main_messages(thread_id,sender_id,body) VALUES ($1,$2,'newer fixture')", [s.thread, s.peer]);
  const olderAfter = await s.page({ before });
  assert.deepEqual(olderAfter.messages.map((m) => m.id), olderBefore.messages.map((m) => m.id), 'deleted anchor and new tail do not move older cursor');
  const newest = first.messages.at(-1);
  const delta = await s.page({ since: `${newest.createdAt}|${newest.id}` });
  assert.deepEqual(delta.messages.map((m) => m.body), ['newer fixture']);
  const read = await s.client.post(`/rora/main/messages/threads/${s.thread}/read`).expect(200);
  assert.equal(Object.hasOwn(read.body, 'changed'), false);
  evidence.cases.push({ name: 'legacy and mutation compatibility', legacyStrictTimestamp: true, deletedAnchorResumes: true, sinceDelivered: delta.messages.length, readChangedAbsent: true });
});
