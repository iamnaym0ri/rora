import { beforeEach, expect, test, vi } from 'vitest';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));
const { default: express } = await import('express');
const { default: request } = await import('supertest');
const { createMediaDeliveryProgress, createDeliveryStatusHandler, makeDeliveryTicket, readDeliveryTicket } = await import('../mediaArch/mediaDeliveryProgress.js');
const { createMediaDeliveryTracker } = await import('../../rora-frontend/src/api/mediaDeliveryProgress.js');
beforeEach(() => { process.env.RORA_MEDIA_REFERENCE_SECRET = 'synthetic-progress-secret'; });
const { currentRequestContext, runWithRequestContext, attributeDatabaseFetch, REQUEST_ID_HEADER } = await import('../shared/requestContext.js');

// A stand-in for the database: the request ids whose own transactions enqueued
// an invalidation, and the generation each one produced (what the trigger
// records through `x-rora-request-id`).
function fakeDatabase() {
  const produced = new Map();
  let global = 1;
  return {
    produced,
    enqueue(requestId) { global += 1; if (requestId) produced.set(requestId, global); return global; },
    rpc: async (name, args) => {
      if (name === 'media_request_generation_v1') {
        const g = produced.get(args.p_request_id) ?? null;
        produced.delete(args.p_request_id);
        return g;
      }
      return null;
    },
  };
}

test('a mutation that changed media reports pending delivery until ITS generation is processed', async () => {
  const db = fakeDatabase();
  let complete = false;
  const app = express(); app.use(createMediaDeliveryProgress({ rpc: db.rpc }));
  app.post('/rora/main/content/delete', (_req, res) => {
    const context = currentRequestContext(); context.wrote = true; db.enqueue(context.requestId);
    res.json({ deleted: true });
  });
  app.get('/media/delivery-status/:ticket', createDeliveryStatusHandler({ rpc: async () => ({ complete, state: complete ? 'complete' : 'retrying' }) }));
  const saved = await request(app).post('/rora/main/content/delete').expect(200);
  expect(saved.body).toEqual({ deleted: true });
  const ticket = saved.headers['x-rora-media-delivery']; expect(readDeliveryTicket(ticket)).toBe('2');
  const pending = await request(app).get('/media/delivery-status/' + ticket).expect(200);
  expect(pending.body).toEqual({ complete: false, state: 'retrying' }); expect(pending.headers['cache-control']).toContain('no-store');
  complete = true; expect((await request(app).get('/media/delivery-status/' + ticket)).body.complete).toBe(true);
});

test('a read or heartbeat gets no receipt even while somebody else moves the global generation', async () => {
  const db = fakeDatabase();
  const rpc = vi.fn(db.rpc);
  const app = express(); app.use(createMediaDeliveryProgress({ rpc }));
  app.post('/rora/main/presence/heartbeat', (_req, res) => { db.enqueue(null); db.enqueue(null); res.json({ success: true }); });
  const beat = await request(app).post('/rora/main/presence/heartbeat').expect(200);
  expect(beat.headers['x-rora-media-delivery']).toBeUndefined();
  expect(rpc).not.toHaveBeenCalled();
});

test('a write that enqueued nothing (a read mark) gets no receipt', async () => {
  const db = fakeDatabase();
  const app = express(); app.use(createMediaDeliveryProgress({ rpc: db.rpc }));
  app.post('/rora/main/messages/threads/:id/read', (_req, res) => { currentRequestContext().wrote = true; db.enqueue(null); res.json({ message: 'Thread marked as read' }); });
  const read = await request(app).post('/rora/main/messages/threads/2/read').expect(200);
  expect(read.headers['x-rora-media-delivery']).toBeUndefined();
});

test('overlapping requests: only the one that changed media gets a receipt, for its own generation', async () => {
  const db = fakeDatabase();
  let release; const gate = new Promise((resolve) => { release = resolve; });
  const app = express(); app.use(createMediaDeliveryProgress({ rpc: db.rpc }));
  app.post('/rora/main/messages/threads/:id/read', async (_req, res) => { currentRequestContext().wrote = true; await gate; res.json({ ok: true }); });
  app.post('/rora/main/profile/picture', (_req, res) => { const c = currentRequestContext(); c.wrote = true; db.enqueue(c.requestId); release(); res.json({ ok: true }); });
  const [read, media] = await Promise.all([
    request(app).post('/rora/main/messages/threads/2/read'),
    request(app).post('/rora/main/profile/picture'),
  ]);
  expect(read.headers['x-rora-media-delivery']).toBeUndefined();
  expect(readDeliveryTicket(media.headers['x-rora-media-delivery'])).toBe('2');
});

test('a failed lookup marks the receipt unconfirmed instead of claiming anything', async () => {
  const app = express(); app.use(createMediaDeliveryProgress({ rpc: async () => { throw new Error('rpc down'); } }));
  app.post('/rora/main/content/delete', (_req, res) => { currentRequestContext().wrote = true; res.json({}); });
  const saved = await request(app).post('/rora/main/content/delete').expect(200);
  expect(saved.headers['x-rora-media-delivery']).toBe('unconfirmed');
});

test('missing signing configuration blocks the mutation; changed or expired receipts cannot query', async () => {
  let writes = 0, reads = 0;
  delete process.env.RORA_MEDIA_REFERENCE_SECRET; const session = process.env.SESSION_SECRET; delete process.env.SESSION_SECRET;
  const app = express(); app.use(createMediaDeliveryProgress({ rpc: async () => 1 }));
  app.post('/rora/main/content/delete', (_req, res) => { writes++; res.json({}); });
  await request(app).post('/rora/main/content/delete').expect(503); expect(writes).toBe(0);
  process.env.RORA_MEDIA_REFERENCE_SECRET = 'synthetic-progress-secret'; if (session) process.env.SESSION_SECRET = session;
  app.get('/media/delivery-status/:ticket', createDeliveryStatusHandler({ rpc: async () => { reads++; return {}; } }));
  const ticket = makeDeliveryTicket('2', Date.now() - 900001);
  await request(app).get('/media/delivery-status/' + ticket).expect(404);
  await request(app).get('/media/delivery-status/' + ticket.slice(0, -5) + 'aaaaa').expect(404); expect(reads).toBe(0);
});

test('the database client tags calls inside a request, notes writes, and leaves other calls alone', async () => {
  const seen = [];
  const fetchImpl = async (input, init) => { seen.push({ input, method: init?.method || 'GET', id: new Headers(init?.headers).get(REQUEST_ID_HEADER), keep: new Headers(init?.headers).get('apikey') }); return { ok: true }; };
  const db = attributeDatabaseFetch(fetchImpl);
  await db('https://db.example/rest/v1/t', { method: 'GET', headers: { apikey: 'k' } });
  const context = { requestId: 'request-id-0123456789abcdef', wrote: false };
  await runWithRequestContext(context, async () => {
    await db('https://db.example/rest/v1/t', { method: 'GET', headers: { apikey: 'k' } });
    expect(context.wrote).toBe(false);
    await db('https://db.example/rest/v1/rpc/f', { method: 'POST', headers: { apikey: 'k' } });
  });
  expect(context.wrote).toBe(true);
  expect(seen.map((s) => [s.method, s.id, s.keep])).toEqual([
    ['GET', null, 'k'],
    ['GET', 'request-id-0123456789abcdef', 'k'],
    ['POST', 'request-id-0123456789abcdef', 'k'],
  ]);
});

test('frontend stays pending on retries and reports completion only after confirmation', async () => {
  const jobs=[],notices=[];let complete=false;
  const track=createMediaDeliveryTracker({fetchStatus:async()=>({complete,state:complete?'complete':'retrying'}),notify:s=>notices.push(s),schedule:f=>jobs.push(f)});
  track('receipt');expect(notices).toEqual(['pending']);
  await jobs.shift()();expect(notices).toEqual(['pending','retrying']);
  complete=true;await jobs.shift()();expect(notices.at(-1)).toBe('complete');
});
test('frontend timeout does not claim delivery revocation completed', async () => {
  const jobs=[],notices=[];let time=0;
  const track=createMediaDeliveryTracker({fetchStatus:async()=>({complete:false}),notify:s=>notices.push(s),schedule:f=>jobs.push(f),now:()=>time});
  track('receipt');time=300001;await jobs.shift()();expect(notices).toEqual(['pending','unconfirmed']);
});
test('duplicate receipts cannot extend the timeout or restart a completed poller', async () => {
  const jobs=[],notices=[];let time=0;
  const fetchStatus=vi.fn(async()=>({complete:true}));
  const track=createMediaDeliveryTracker({fetchStatus,notify:s=>notices.push(s),schedule:f=>jobs.push(f),now:()=>time});
  track('finished');track('finished');expect(jobs).toHaveLength(1);
  await jobs.shift()();track('finished');
  expect(fetchStatus).toHaveBeenCalledOnce();expect(jobs).toHaveLength(0);
  track('expires');time=299000;track('expires');time=300001;
  await jobs.shift()();track('expires');
  expect(fetchStatus).toHaveBeenCalledOnce();expect(jobs).toHaveLength(0);
  expect(notices).toEqual(['pending','complete','pending','unconfirmed']);
});
test('repeated network failures retry quietly until the bounded timeout', async () => {
  const jobs=[],notices=[];let time=0;
  const track=createMediaDeliveryTracker({fetchStatus:async()=>{throw new Error('offline');},notify:s=>notices.push(s),schedule:f=>jobs.push(f),now:()=>time});
  track('receipt');
  for(let i=0;i<3;i++){time+=5000;await jobs.shift()();}
  expect(notices).toEqual(['pending','retrying']);
  time=300001;await jobs.shift()();
  expect(notices).toEqual(['pending','retrying','unconfirmed']);expect(jobs).toHaveLength(0);
});
test('repeated retry statuses emit one change and an unresolved receipt prevents false completion', async () => {
  const jobs=[],notices=[];let complete=false;
  const track=createMediaDeliveryTracker({fetchStatus:async()=>({complete,state:'retrying'}),notify:s=>notices.push(s),schedule:f=>jobs.push(f)});
  track('receipt');await jobs.shift()();await jobs.shift()();
  expect(notices).toEqual(['pending','retrying']);
  track('unconfirmed');track('unconfirmed');complete=true;await jobs.shift()();
  expect(notices).toEqual(['pending','retrying','unconfirmed']);expect(jobs).toHaveLength(0);
});
