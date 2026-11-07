import { beforeEach, expect, test, vi } from 'vitest';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: {error: vi.fn()} }));
const { maintainDeletionVerifications } = await import('../roraArch/services/accountDeletionVerification.js');
const { sendDeletionVerificationAlert } = await import('../roraArch/services/maintenanceOperatorAlert.js');
let rows;
let reads;
const now = Date.parse('2026-11-06T00:00:00Z');
function database() {
  return { from(table) {
    expect(table).toBe('account_deletion_verifications');
    const filters = []; let action = 'select'; let update; let picked = ['request_id', 'revision'];
    const q = {
      select(columns) { reads.push(columns); picked = columns.split(','); return q; }, delete() { action = 'delete'; return q; },
      update(value) { action = 'update'; update = value; return q; },
      eq(c,v) { filters.push(r => r[c] === v); return q; }, neq(c,v) { filters.push(r => r[c] !== v); return q; },
      lt(c,v) { filters.push(r => r[c] < v); return q; }, is(c,v) { filters.push(r => (r[c] ?? null) === v); return q; },
      not(c,_op,v) { filters.push(r => (r[c] ?? null) !== v); return q; }, order() { return q; }, limit() { return q; },
      then(resolve) {
        const found = rows.filter(r => filters.every(f => f(r)));
        if (action === 'delete') rows = rows.filter(r => !found.includes(r));
        if (action === 'update') found.forEach(r => Object.assign(r,update));
        return Promise.resolve({ data: found.map(r => Object.fromEntries(picked.map(c => [c, r[c] ?? null]))), error:null }).then(resolve);
      },
    }; return q;
  } };
}
beforeEach(() => { reads = []; rows = [{request_id:42,revision:1,completed_at:new Date(now).toISOString(),state:'pending',alerted_at:null}]; });
test('completed inventory sends a count-only operator alert and durable acknowledgement prevents a repeat', async () => {
  const send = vi.fn(async () => ({sent:true}));
  const alert = args => sendDeletionVerificationAlert({...args,env:{RORA_MAINTENANCE_ALERT_EMAIL:'operator@example.invalid'},send});
  const deps = {db:database(),alert,now:()=>now};
  expect(await maintainDeletionVerifications(deps)).toEqual({alertsPending:0,awaitingReview:1});
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0].text).toContain('1 completed deletion(s)');
  expect(send.mock.calls[0][0].text).not.toMatch(/42|@|user_id|request_id/);
  expect(reads).toEqual(['request_id,revision,alerted_at']);
  expect(rows[0].alerted_at).toBe(new Date(now).toISOString());
  // PS-LEGAL-API-DEL-ALERT: the delivered alert is not a resolved review. Still awaiting, never re-sent.
  expect(await maintainDeletionVerifications(deps)).toEqual({alertsPending:0,awaitingReview:1}); expect(send).toHaveBeenCalledTimes(1);
  rows[0].state = 'verified'; rows[0].verified_at = new Date(now).toISOString();
  expect(await maintainDeletionVerifications(deps)).toEqual({alertsPending:0,awaitingReview:0}); expect(send).toHaveBeenCalledTimes(1);
});
test('an alerted item and a new completion: only the new one is announced; both keep the review pending', async () => {
  rows = [{request_id:41,revision:1,completed_at:new Date(now-86400000).toISOString(),state:'copies_found',alerted_at:new Date(now-86400000).toISOString()},
    {request_id:42,revision:1,completed_at:new Date(now).toISOString(),state:'pending',alerted_at:null}];
  const alert = vi.fn(async () => ({sent:true}));
  expect(await maintainDeletionVerifications({db:database(),alert,now:()=>now})).toEqual({alertsPending:0,awaitingReview:2});
  expect(alert).toHaveBeenCalledExactlyOnceWith({count:1});
  expect(rows[0].alerted_at).toBe(new Date(now-86400000).toISOString());
});
test('failed delivery remains pending across worker instances; concurrent copy reports keep their own alert', async () => {
  expect(await maintainDeletionVerifications({db:database(),alert:async()=>({sent:false}),now:()=>now})).toEqual({alertsPending:1,awaitingReview:1});
  expect(rows[0].alerted_at).toBe(null);
  await maintainDeletionVerifications({db:database(),alert:async()=>{rows[0].revision++;return{sent:true};},now:()=>now});
  expect(rows[0].alerted_at).toBe(null);
});
test('closed evidence expires at 90 days; reopened and incomplete records survive', async () => {
  const old = new Date(now-91*86400000).toISOString();
  rows = [{request_id:1,state:'verified',verified_at:old},{request_id:2,state:'copies_found',verified_at:old,completed_at:old},{request_id:3,state:'pending',completed_at:null}];
  await maintainDeletionVerifications({db:database(),alert:async()=>({sent:false}),now:()=>now});
  expect(rows.map(r=>r.request_id)).toEqual([2,3]);
});
