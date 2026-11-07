// Deletion verification alerts (S-05 / PS-LEGAL-API-110, PS-LEGAL-API-761). Runs the real service against the
// in-memory PostgREST stand-in (tests/helpers/memoryTables.mjs), which honours limit, order and exact counts, so a
// bounded read is tested as bounded. Ids and revisions only; no subject field is read.
import { beforeEach, expect, test, vi } from 'vitest';
import { createMemoryTables } from './helpers/memoryTables.mjs';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: {error: vi.fn()} }));
const { maintainDeletionVerifications } = await import('../roraArch/services/accountDeletionVerification.js');
const { sendDeletionVerificationAlert } = await import('../roraArch/services/maintenanceOperatorAlert.js');
const now = Date.parse('2026-11-06T00:00:00Z');
let store;
const rows = () => store.tables.account_deletion_verifications;
function seed(list) { store = createMemoryTables({ account_deletion_verifications: list }); }
beforeEach(() => seed([{request_id:42,revision:1,completed_at:new Date(now).toISOString(),state:'pending',alerted_at:null}]));

test('completed inventory sends a count-only operator alert and durable acknowledgement prevents a repeat', async () => {
  const send = vi.fn(async () => ({sent:true}));
  const alert = args => sendDeletionVerificationAlert({...args,env:{RORA_MAINTENANCE_ALERT_EMAIL:'operator@example.invalid'},send});
  const deps = {db:store.client,alert,now:()=>now};
  expect(await maintainDeletionVerifications(deps)).toEqual({alertsPending:0,awaitingReview:1});
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0].text).toContain('1 completed deletion(s)');
  expect(send.mock.calls[0][0].text).not.toMatch(/42|@|user_id|request_id/);
  expect(rows()[0].alerted_at).toBe(new Date(now).toISOString());
  // PS-LEGAL-API-DEL-ALERT: the delivered alert is not a resolved review. Still awaiting, never re-sent.
  expect(await maintainDeletionVerifications(deps)).toEqual({alertsPending:0,awaitingReview:1}); expect(send).toHaveBeenCalledTimes(1);
  rows()[0].state = 'verified'; rows()[0].verified_at = new Date(now).toISOString();
  expect(await maintainDeletionVerifications(deps)).toEqual({alertsPending:0,awaitingReview:0}); expect(send).toHaveBeenCalledTimes(1);
});

test('an alerted item and a new completion: only the new one is announced; both keep the review pending', async () => {
  seed([{request_id:41,revision:1,completed_at:new Date(now-86400000).toISOString(),state:'copies_found',alerted_at:new Date(now-86400000).toISOString()},
    {request_id:42,revision:1,completed_at:new Date(now).toISOString(),state:'pending',alerted_at:null}]);
  const alert = vi.fn(async () => ({sent:true}));
  expect(await maintainDeletionVerifications({db:store.client,alert,now:()=>now})).toEqual({alertsPending:0,awaitingReview:2});
  expect(alert).toHaveBeenCalledExactlyOnceWith({count:1});
  expect(rows()[0].alerted_at).toBe(new Date(now-86400000).toISOString());
});

test('PS-LEGAL-API-761: 200 older alerted reviews never starve a newer completion of its first alert', async () => {
  // The iMac's #2152 fixture: 200 older, already-alerted reviews plus one newer unalerted completion.
  seed(Array.from({ length: 201 }, (_, i) => ({ request_id: i + 1, revision: 1, state: 'pending',
    completed_at: new Date(Date.parse('2026-11-01T00:00:00Z') + i).toISOString(), alerted_at: i < 200 ? '2026-11-02T00:00:00Z' : null })));
  const alert = vi.fn(async () => ({ sent: true }));
  expect(await maintainDeletionVerifications({ db: store.client, alert, now: () => now })).toEqual({ alertsPending: 0, awaitingReview: 201 });
  expect(alert).toHaveBeenCalledExactlyOnceWith({ count: 1 });
  expect(rows()[200].alerted_at).toBe(new Date(now).toISOString());
  // Bounded both ways: 450 unalerted completions are announced 200 per run, oldest first, and the count stays exact.
  seed(Array.from({ length: 450 }, (_, i) => ({ request_id: i + 1, revision: 1, state: 'pending',
    completed_at: new Date(Date.parse('2026-11-01T00:00:00Z') + i).toISOString(), alerted_at: null })));
  const counts = [];
  for (let run = 0; run < 3; run++) {
    const out = await maintainDeletionVerifications({ db: store.client, alert: async ({ count }) => { counts.push(count); return { sent: true }; }, now: () => now });
    expect(out).toEqual({ alertsPending: 0, awaitingReview: 450 });
  }
  expect(counts).toEqual([200, 200, 50]);
  expect(rows().slice(0, 200).every((r) => r.alerted_at)).toBe(true);
  expect(rows().every((r) => r.alerted_at)).toBe(true);
});

test('an unreadable count or unalerted read fails closed (the job reports unavailable, never ok)', async () => {
  store = createMemoryTables({ account_deletion_verifications: rows() }, { failures: { 'account_deletion_verifications:select': { code: '08006' } } });
  await expect(maintainDeletionVerifications({ db: store.client, alert: async () => ({ sent: true }), now: () => now }))
    .rejects.toMatchObject({ code: 'deletion_verification_unavailable' });
});

test('failed delivery remains pending across worker instances; concurrent copy reports keep their own alert', async () => {
  expect(await maintainDeletionVerifications({db:store.client,alert:async()=>({sent:false}),now:()=>now})).toEqual({alertsPending:1,awaitingReview:1});
  expect(rows()[0].alerted_at).toBe(null);
  await maintainDeletionVerifications({db:store.client,alert:async()=>{rows()[0].revision++;return{sent:true};},now:()=>now});
  expect(rows()[0].alerted_at).toBe(null);
});

test('closed evidence expires at 90 days; reopened and incomplete records survive', async () => {
  const old = new Date(now-91*86400000).toISOString();
  seed([{request_id:1,state:'verified',verified_at:old},{request_id:2,state:'copies_found',verified_at:old,completed_at:old},{request_id:3,state:'pending',completed_at:null}]);
  await maintainDeletionVerifications({db:store.client,alert:async()=>({sent:false}),now:()=>now});
  expect(rows().map(r=>r.request_id)).toEqual([2,3]);
});
