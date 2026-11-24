// Deletion verification alerts (S-05 / PS-LEGAL-API-110, PS-LEGAL-API-761; REFINEMENT #2752). Runs the real service
// against the in-memory PostgREST stand-in (tests/helpers/memoryTables.mjs), which honours limit, order and exact
// counts, so a bounded read is tested as bounded. Ids and revisions only; no subject field is read.
// Since #2752 the automatic check runs first and only EXCEPTIONS reach the owner: copies found, or an open item the
// check could not verify (system_outcome 'exception'). A deletion waiting for a copy window never alerts.
import { beforeEach, expect, test, vi } from 'vitest';
import { createMemoryTables } from './helpers/memoryTables.mjs';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: {error: vi.fn(), info: vi.fn()} }));
const { maintainDeletionVerifications } = await import('../roraArch/services/accountDeletionVerification.js');
const { sendDeletionVerificationAlert } = await import('../roraArch/services/maintenanceOperatorAlert.js');
const now = Date.parse('2026-11-06T00:00:00Z');
const noCheck = async () => ({ checked: 0, waiting: 0, exception: 0, copies_found: 0, verified: 0, skipped: 0, unrecorded: 0 });
const quiet = { info: vi.fn() };
let store;
const rows = () => store.tables.account_deletion_verifications;
function seed(list) { store = createMemoryTables({ account_deletion_verifications: list }); }
const run = (extra = {}) => maintainDeletionVerifications({ db: store.client, now: () => now, check: noCheck, log: quiet, daily: { day: null }, ...extra });
beforeEach(() => seed([{request_id:42,revision:1,completed_at:new Date(now).toISOString(),state:'pending',system_outcome:'exception',alerted_at:null}]));

test('an exception sends a count-only operator alert and durable acknowledgement prevents a repeat', async () => {
  const send = vi.fn(async () => ({sent:true}));
  const alert = args => sendDeletionVerificationAlert({...args,env:{RORA_MAINTENANCE_ALERT_EMAIL:'operator@example.invalid'},send});
  expect(await run({alert})).toEqual({alertsPending:0,awaitingReview:1});
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0].text).toContain('1 completed deletion(s) need attention');
  expect(send.mock.calls[0][0].text).not.toMatch(/42|@|user_id|request_id/);
  expect(rows()[0].alerted_at).toBe(new Date(now).toISOString());
  // The delivered alert is not a resolved review. Still awaiting, never re-sent.
  expect(await run({alert})).toEqual({alertsPending:0,awaitingReview:1}); expect(send).toHaveBeenCalledTimes(1);
  rows()[0].state = 'verified'; rows()[0].verified_at = new Date(now).toISOString();
  expect(await run({alert})).toEqual({alertsPending:0,awaitingReview:0}); expect(send).toHaveBeenCalledTimes(1);
});

test('#2752: a deletion waiting for its copy window, or not yet checked, is never announced and keeps the job ok', async () => {
  seed([{request_id:41,revision:1,completed_at:new Date(now).toISOString(),state:'pending',system_outcome:'waiting',alerted_at:null},
    {request_id:42,revision:1,completed_at:new Date(now).toISOString(),state:'pending',system_outcome:null,alerted_at:null}]);
  const alert = vi.fn(async () => ({sent:true}));
  expect(await run({alert})).toEqual({alertsPending:0,awaitingReview:0});
  expect(alert).not.toHaveBeenCalled();
  expect(rows().every((r) => r.alerted_at === null)).toBe(true);
});

test('an alerted exception and a new copies_found: only the new one is announced; both keep the review pending', async () => {
  seed([{request_id:41,revision:1,completed_at:new Date(now-86400000).toISOString(),state:'copies_found',alerted_at:new Date(now-86400000).toISOString()},
    {request_id:42,revision:1,completed_at:new Date(now).toISOString(),state:'copies_found',alerted_at:null}]);
  const alert = vi.fn(async () => ({sent:true}));
  expect(await run({alert})).toEqual({alertsPending:0,awaitingReview:2});
  expect(alert).toHaveBeenCalledExactlyOnceWith({count:1});
  expect(rows()[0].alerted_at).toBe(new Date(now-86400000).toISOString());
});

test('PS-LEGAL-API-761: 200 older alerted exceptions never starve a newer one of its first alert', async () => {
  seed(Array.from({ length: 201 }, (_, i) => ({ request_id: i + 1, revision: 1, state: 'pending', system_outcome: 'exception',
    completed_at: new Date(Date.parse('2026-11-01T00:00:00Z') + i).toISOString(), alerted_at: i < 200 ? '2026-11-02T00:00:00Z' : null })));
  const alert = vi.fn(async () => ({ sent: true }));
  expect(await run({ alert })).toEqual({ alertsPending: 0, awaitingReview: 201 });
  expect(alert).toHaveBeenCalledExactlyOnceWith({ count: 1 });
  expect(rows()[200].alerted_at).toBe(new Date(now).toISOString());
  // Bounded both ways: 450 unalerted exceptions are announced 200 per run, oldest first, and the count stays exact.
  seed(Array.from({ length: 450 }, (_, i) => ({ request_id: i + 1, revision: 1, state: 'pending', system_outcome: 'exception',
    completed_at: new Date(Date.parse('2026-11-01T00:00:00Z') + i).toISOString(), alerted_at: null })));
  const counts = [];
  for (let n = 0; n < 3; n++) {
    expect(await run({ alert: async ({ count }) => { counts.push(count); return { sent: true }; } })).toEqual({ alertsPending: 0, awaitingReview: 450 });
  }
  expect(counts).toEqual([200, 200, 50]);
  expect(rows().every((r) => r.alerted_at)).toBe(true);
});

test('an unreadable count or unalerted read fails closed (the job reports unavailable, never ok)', async () => {
  store = createMemoryTables({ account_deletion_verifications: rows() }, { failures: { 'account_deletion_verifications:select': { code: '08006' } } });
  await expect(run({ alert: async () => ({ sent: true }) })).rejects.toMatchObject({ code: 'deletion_verification_unavailable' });
});

test('failed delivery remains pending across worker instances; concurrent copy reports keep their own alert', async () => {
  expect(await run({alert:async()=>({sent:false})})).toEqual({alertsPending:1,awaitingReview:1});
  expect(rows()[0].alerted_at).toBe(null);
  await run({alert:async()=>{rows()[0].revision++;return{sent:true};}});
  expect(rows()[0].alerted_at).toBe(null);
});

test('closed evidence expires at 90 days; reopened and incomplete records survive', async () => {
  const old = new Date(now-91*86400000).toISOString();
  seed([{request_id:1,state:'verified',verified_at:old},{request_id:2,state:'copies_found',verified_at:old,completed_at:old},{request_id:3,state:'pending',completed_at:null}]);
  await run({alert:async()=>({sent:false})});
  expect(rows().map(r=>r.request_id)).toEqual([2,3]);
});

test('#2752: one quiet daily line with counts, no ids; a check that could not be recorded fails the run after alerting', async () => {
  seed([{request_id:41,revision:1,completed_at:new Date(now).toISOString(),state:'pending',system_outcome:'waiting',alerted_at:null},
    {request_id:42,revision:1,completed_at:new Date(now).toISOString(),state:'pending',system_outcome:'exception',alerted_at:null}]);
  const log = { info: vi.fn() };
  const daily = { day: null };
  const alert = vi.fn(async () => ({sent:true}));
  for (let n = 0; n < 3; n++) await maintainDeletionVerifications({ db: store.client, now: () => now, check: noCheck, log, daily, alert });
  expect(log.info).toHaveBeenCalledTimes(1);
  expect(log.info.mock.calls[0][0]).toEqual({ context: 'deletion.verification', waiting: 1, exceptions: 1, verifiedBySystem: 0, checked: 0 });
  expect(JSON.stringify(log.info.mock.calls)).not.toMatch(/4[12]/);
  await maintainDeletionVerifications({ db: store.client, now: () => now + 86400000, check: noCheck, log, daily, alert });
  expect(log.info).toHaveBeenCalledTimes(2);
  const failing = async () => ({ ...(await noCheck()), unrecorded: 1 });
  rows()[1].alerted_at = null;
  await expect(maintainDeletionVerifications({ db: store.client, now: () => now, check: failing, log, daily, alert }))
    .rejects.toMatchObject({ code: 'deletion_verification_unavailable' });
  expect(rows()[1].alerted_at).toBe(new Date(now).toISOString());
});
