import {expect,test,vi} from 'vitest';
vi.mock('../shared/db.js',()=>({supabase:{}}));
vi.mock('../shared/logger.js',()=>({logger:{info(){},warn(){},error(){}}}));
const {default:express}=await import('express');
const {default:request}=await import('supertest');
const {assertMediaRuntimeReady,createMediaRuntimeBoundary,startMediaCleanupScheduler}=await import('../mediaArch/mediaRuntime.js');
const {createLegalReleaseBoundary}=await import('../middlewares/legalReleaseBoundary.js');
const {assertLegalArtifactIntegrity,assertLegalReleaseReady}=await import('../../shared/legal/releaseGuard.mjs');
const {makeDeliveryTicket,readDeliveryTicket}=await import('../mediaArch/mediaDeliveryProgress.js');
test('media needs the installed cutover even while legal collection is closed',async()=>{
 let ready=false,writes=0;const app=express();
 const env={RORA_MEDIA_CLEANUP_SCHEDULER:'true',CLOUDFLARE_PURGE_TOKEN:'synthetic',CLOUDFLARE_ZONE_ID:'synthetic',SESSION_SECRET:'synthetic',BASE_URL:'https://api.test'};
 app.use('/media',createMediaRuntimeBoundary({assertReady:()=>assertMediaRuntimeReady(async()=>ready,env)}));
 app.use(createLegalReleaseBoundary(()=>{throw Error('not published');}));
 app.get('/media/owned/fixture',(_r,s)=>s.send('authorized route would run here'));
 app.post('/rora/main/auth/signup/eligibility',(_r,s)=>{writes++;s.json({});});
 await request(app).get('/media/owned/fixture').expect(503);
 ready=true;await request(app).get('/media/owned/fixture').expect(200);
 await request(app).post('/rora/main/auth/signup/eligibility').expect(503);expect(writes).toBe(0);
});
test('ordinary artifact content checks do not claim collection readiness',()=>{
 expect(()=>assertLegalArtifactIntegrity({verifySources:false})).not.toThrow();
 expect(()=>assertLegalReleaseReady()).toThrow(/not ready/);
});
test('missing purge or scheduler configuration keeps media closed',async()=>{
 await expect(assertMediaRuntimeReady(async()=>true,{})).rejects.toThrow(/not configured/);
});
test('media scheduler bounds work, avoids overlap and alerts on pending purge',async()=>{
 let release,started;const began=new Promise(r=>started=r);const hold=new Promise(r=>release=r);
 const sweep=vi.fn(async opts=>{expect(opts.limit).toBe(5);started();await hold;return {pending:0,invalidationPending:true};});
 const log={warn:vi.fn(),error:vi.fn(),info:vi.fn()};
 const worker=startMediaCleanupScheduler({enabled:true,assertReady:async()=>{},sweep,log});
 await began;await worker.tick();expect(sweep).toHaveBeenCalledTimes(1);
 release();await new Promise(r=>setImmediate(r));expect(log.warn).toHaveBeenCalledTimes(1);worker.stop();
});
test('missing cutover prevents cleanup and produces an operator error',async()=>{
 const sweep=vi.fn(),log={warn:vi.fn(),error:vi.fn(),info:vi.fn()};
 const worker=startMediaCleanupScheduler({enabled:true,assertReady:async()=>{throw Error('RPC absent');},sweep,log});
 await new Promise(r=>setImmediate(r));expect(sweep).not.toHaveBeenCalled();expect(log.error).toHaveBeenCalled();worker.stop();
});
test('progress receipts support existing session-derived configuration',()=>{
 const dedicated=process.env.RORA_MEDIA_REFERENCE_SECRET,session=process.env.SESSION_SECRET;
 try{delete process.env.RORA_MEDIA_REFERENCE_SECRET;process.env.SESSION_SECRET='synthetic-only-session';expect(readDeliveryTicket(makeDeliveryTicket('123'))).toBe('123');}
 finally{if(dedicated===undefined)delete process.env.RORA_MEDIA_REFERENCE_SECRET;else process.env.RORA_MEDIA_REFERENCE_SECRET=dedicated;if(session===undefined)delete process.env.SESSION_SECRET;else process.env.SESSION_SECRET=session;}
});
