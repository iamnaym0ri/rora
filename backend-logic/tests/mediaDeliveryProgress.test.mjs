import { beforeEach, expect, test, vi } from 'vitest';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));
const { default: express } = await import('express');
const { default: request } = await import('supertest');
const { createMediaDeliveryProgress, createDeliveryStatusHandler, makeDeliveryTicket, readDeliveryTicket } = await import('../mediaArch/mediaDeliveryProgress.js');
const { createMediaDeliveryTracker } = await import('../../rora-frontend/src/api/mediaDeliveryProgress.js');
beforeEach(() => { process.env.RORA_MEDIA_REFERENCE_SECRET = 'synthetic-progress-secret'; });
test('saved mutation reports pending delivery until its generation is processed', async () => {
  let generation = 1, complete = false;
  const rpc = async name => name === 'media_delivery_generation_v1' ? generation : { complete, state: complete ? 'complete' : 'retrying' };
  const app = express();app.use(createMediaDeliveryProgress({ rpc }));
  app.post('/rora/main/content/delete', (_req,res) => { generation++;res.json({ deleted:true }); });
  app.get('/media/delivery-status/:ticket', createDeliveryStatusHandler({ rpc }));
  const saved = await request(app).post('/rora/main/content/delete').expect(200);
  expect(saved.body).toEqual({ deleted:true });
  const ticket = saved.headers['x-rora-media-delivery'];expect(readDeliveryTicket(ticket)).toBe('2');
  const pending = await request(app).get('/media/delivery-status/'+ticket).expect(200);
  expect(pending.body).toEqual({ complete:false,state:'retrying' });expect(pending.headers['cache-control']).toContain('no-store');
  complete = true;expect((await request(app).get('/media/delivery-status/'+ticket)).body.complete).toBe(true);
});
test('missing progress SQL blocks the mutation; changed or expired receipts cannot query it', async () => {
  let writes = 0, reads = 0;
  const app = express();app.use(createMediaDeliveryProgress({ rpc:async()=>{throw new Error('missing RPC');} }));
  app.post('/rora/main/content/delete',(_req,res)=>{writes++;res.json({});});
  app.get('/media/delivery-status/:ticket',createDeliveryStatusHandler({rpc:async()=>{reads++;return {};}}));
  await request(app).post('/rora/main/content/delete').expect(503);expect(writes).toBe(0);
  const ticket=makeDeliveryTicket('2',Date.now()-900001);
  await request(app).get('/media/delivery-status/'+ticket).expect(404);
  await request(app).get('/media/delivery-status/'+ticket.slice(0,-5)+'aaaaa').expect(404);expect(reads).toBe(0);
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
