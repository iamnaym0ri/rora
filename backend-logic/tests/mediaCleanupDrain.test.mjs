// 2.2.19z.14 (#2893/#2898): a normal two-pass CDN drain logs info and sends no operator alert. Pending work, `retrying`,
// sweep failures and a drain still open after 45 minutes still warn and alert, through the existing throttle.
// The real scheduler and the real alert run together on one fake clock, one tick every 15 s as in production.
import {expect,test,vi} from 'vitest';
vi.mock('../shared/db.js',()=>({supabase:{}}));
vi.mock('../shared/logger.js',()=>({logger:{info(){},warn(){},error(){}}}));
vi.mock('../roraArch/services/emailSender.js',()=>({sendTransactionalEmail:vi.fn()}));
const {startMediaCleanupScheduler,classifyMediaSweep,MEDIA_DRAIN_BACKSTOP_MS}=await import('../mediaArch/mediaRuntime.js');
const {createMediaOperatorAlert}=await import('../mediaArch/mediaOperatorAlert.js');

const DRAIN={completed:0,pending:0,invalidationPending:true,invalidationState:'revoking'};
const DONE={completed:0,pending:0,invalidationPending:false,invalidationState:'complete'};
const flush=async()=>{for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));};
async function harness(sweepResult){
  const clock={at:0};let next=sweepResult;
  const send=vi.fn(async()=>({sent:true}));
  const log={info:vi.fn(),warn:vi.fn(),error:vi.fn()};
  const attention=createMediaOperatorAlert({env:{RORA_MEDIA_ALERT_EMAIL:'operator@example.test'},send,now:()=>clock.at});
  const sweep=vi.fn(async()=>{if(next instanceof Error)throw next;return {...next};});
  const worker=startMediaCleanupScheduler({enabled:true,assertReady:async()=>{},sweep,log,attention,now:()=>clock.at,intervalMs:3_600_000});
  await flush();
  const runUntil=async ms=>{while(clock.at+15000<=ms){clock.at+=15000;await worker.tick();}};
  return {clock,send,log,sweep,worker,runUntil,set:r=>{next=r;}};
}
const messages=fn=>fn.mock.calls.map(c=>c[1]);

test('a normal drain logs info "Media cleanup draining" with the same fields, and sends no alert',async()=>{
  const h=await harness(DRAIN);
  await h.runUntil(10*60000);
  expect(h.log.warn).not.toHaveBeenCalled();
  expect(h.send).not.toHaveBeenCalled();
  expect(messages(h.log.info).every(m=>m==='Media cleanup draining')).toBe(true);
  expect(h.log.info.mock.calls[0][0]).toEqual({...DRAIN,context:'media.cleanup.scheduler'});
  h.set(DONE);h.clock.at+=15000;await h.worker.tick();
  expect(messages(h.log.info).at(-1)).toBe('Media cleanup heartbeat');
  expect(h.send).not.toHaveBeenCalled();h.worker.stop();
});

test('pending removal or object cleanup still warns, and alerts after two minutes',async()=>{
  const h=await harness({completed:0,pending:1,invalidationPending:false,invalidationState:'complete'});
  await h.runUntil(105000);
  expect(h.log.warn).toHaveBeenCalled();expect(messages(h.log.warn).every(m=>m==='Media cleanup retry required')).toBe(true);
  expect(h.send).not.toHaveBeenCalled();
  await h.runUntil(120000);
  expect(h.send).toHaveBeenCalledTimes(1);
  expect(h.send.mock.calls[0][0]).toMatchObject({to:'operator@example.test',purpose:'media_cleanup_attention'});
  h.worker.stop();
});

test('pending work during a drain is not a normal drain: warn and alert',async()=>{
  const h=await harness({...DRAIN,pending:2});
  await h.runUntil(120000);
  expect(h.log.info).not.toHaveBeenCalled();expect(h.send).toHaveBeenCalledTimes(1);h.worker.stop();
});

test('a retrying purge (purge error) still warns, and alerts after two minutes',async()=>{
  const h=await harness({...DRAIN,invalidationState:'retrying'});
  await h.runUntil(105000);
  expect(h.log.warn).toHaveBeenCalled();expect(h.send).not.toHaveBeenCalled();
  await h.runUntil(120000);
  expect(h.send).toHaveBeenCalledTimes(1);h.worker.stop();
});

test('a sweep failure logs the error and alerts at once',async()=>{
  const h=await harness(new Error('synthetic sweep failure'));
  expect(h.log.error).toHaveBeenCalledWith(expect.objectContaining({code:'media_cleanup_sweep_failed'}),'Media cleanup needs operator attention');
  expect(h.send).toHaveBeenCalledTimes(1);h.worker.stop();
});

test('a drain still open after 45 minutes warns and alerts (fake clock)',async()=>{
  expect(MEDIA_DRAIN_BACKSTOP_MS).toBe(45*60000);
  const h=await harness(DRAIN);
  await h.runUntil(45*60000-15000);
  expect(h.log.warn).not.toHaveBeenCalled();expect(h.send).not.toHaveBeenCalled();
  await h.runUntil(45*60000);
  expect(h.log.warn).toHaveBeenCalledTimes(1);
  expect(h.log.warn.mock.calls[0]).toEqual([{...DRAIN,context:'media.cleanup.scheduler',drainOpenMinutes:45},'Media cleanup retry required']);
  expect(h.send).toHaveBeenCalledTimes(1);h.worker.stop();
});

test('the throttle still holds: one alert per 15 minutes while a stale drain stays open, and again after',async()=>{
  const h=await harness(DRAIN);
  await h.runUntil(45*60000);expect(h.send).toHaveBeenCalledTimes(1);
  await h.runUntil(60*60000-15000);expect(h.send).toHaveBeenCalledTimes(1);
  await h.runUntil(60*60000);expect(h.send).toHaveBeenCalledTimes(2);
  h.set(DONE);h.clock.at+=15000;await h.worker.tick();
  h.set(DRAIN);await h.runUntil(80*60000);expect(h.send).toHaveBeenCalledTimes(2);h.worker.stop();
});

test('the backstop clock restarts when a drain completes',async()=>{
  const h=await harness(DRAIN);
  await h.runUntil(30*60000);h.set(DONE);await h.runUntil(30*60000+15000);
  h.set(DRAIN);await h.runUntil(70*60000);
  expect(h.log.warn).not.toHaveBeenCalled();expect(h.send).not.toHaveBeenCalled();h.worker.stop();
});

test('classification: only revoking with nothing pending is a drain; unknown states stay loud',()=>{
  expect(classifyMediaSweep(DONE)).toBe('idle');
  expect(classifyMediaSweep(DRAIN,0,60000)).toBe('draining');
  expect(classifyMediaSweep(DRAIN,0,MEDIA_DRAIN_BACKSTOP_MS)).toBe('stale');
  expect(classifyMediaSweep({...DRAIN,invalidationState:'retrying'},0,1)).toBe('attention');
  expect(classifyMediaSweep({pending:0,invalidationPending:true},0,1)).toBe('attention');
  expect(classifyMediaSweep({...DONE,pending:3})).toBe('attention');
});

test('the alert treats stale like a failure (immediate) and shares the throttle',async()=>{
  let at=0;const send=vi.fn(async()=>({sent:true}));
  const alert=createMediaOperatorAlert({env:{RORA_MEDIA_ALERT_EMAIL:'operator@example.test'},send,now:()=>at});
  await alert({stale:true});expect(send).toHaveBeenCalledTimes(1);
  at=60000;await alert({failed:true});at=120000;await alert({pending:true});expect(send).toHaveBeenCalledTimes(1);
  at=900000;await alert({stale:true});expect(send).toHaveBeenCalledTimes(2);
  at=901000;await alert({});at=902000;await alert({});expect(send).toHaveBeenCalledTimes(2);
});
