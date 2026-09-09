import {beforeEach,afterEach,expect,test,vi} from 'vitest';
import {state,resetAuthorityFixture,bytes} from './helpers/mediaAuthorityFixture.mjs';
const {default:express}=await import('express'),{default:request}=await import('supertest');
const {mountMediaGateway}=await import('../mediaArch/mediaRouter.js');
const {default:ownedRouter}=await import('../mediaArch/ownedMedia.js');
const {mintObjectReference,resetMediaReferenceKeys}=await import('../mediaArch/mediaReference.js');
let app,urls;
beforeEach(()=>{
 resetAuthorityFixture('fixture.txt');resetMediaReferenceKeys();app=express();
 app.use((req,_res,next)=>{if(state.session)req.session={user:{id:77}};next();});
 mountMediaGateway(app);app.use('/media',ownedRouter);
 urls=['/media/v1/o/'+mintObjectReference({bucket:'rora-media',objectKey:state.objectKey}),'/media/owned/'+state.id];
});
afterEach(()=>vi.unstubAllGlobals());
test('actual streamer supports legitimate GET/HEAD/Range and conditional requests',async()=>{
 for(const url of urls){
  expect((await request(app).get(url).expect(200)).text).toBe(bytes);
  expect((await request(app).head(url).expect(200)).headers['content-length']).toBe(String(bytes.length));
  expect((await request(app).get(url).set('Range','bytes=0-3').expect(206)).text).toBe(bytes.slice(0,4));
  await request(app).get(url).set('If-None-Match','"fixture"').expect(304);
 }
});
test('a formerly authorized URL and all tested variants deny bytes after revocation',async()=>{
 for(const url of urls)await request(app).get(url).expect(200);
 state.allowed=false;const before=state.storageCalls;
 for(const url of urls)for(const suffix of ['','?v=1','?dl=1','?v=1&dl=1','?dl=1&v=1'])for(const method of ['get','head']){
  const r=await request(app)[method](url+suffix).set('Range','bytes=0-3').set('If-None-Match','"fixture"').expect(404);
  expect(r.text||'').not.toContain(bytes);expect(r.headers.etag).toBeUndefined();expect(r.headers['cache-control']).toContain('no-store');
 }
 expect(state.storageCalls).toBe(before);
});
test('restriction during Storage fetch prevents a validating 304 even for an allowed owner',async()=>{
 state.session=true;state.duringFetch=()=>{state.publicAllowed=false;};
 for(const url of urls){state.publicAllowed=true;
  const r=await request(app).get(url).set('If-None-Match','"fixture"').expect(404);
  expect(r.headers.etag).toBeUndefined();expect(r.headers['cache-control']).toContain('no-store');
 }
 expect(state.sessionChecks).toBe(0);
});
test('review shortened during Storage fetch shortens response caching and expiry denies a 304',async()=>{
 state.audience='independent';
 for(const url of urls){
  state.cacheUntil=new Date(Date.now()+86400000).toISOString();
  state.duringFetch=()=>{state.cacheUntil=new Date(Date.now()+15000).toISOString();};
  const r=await request(app).get(url+'?v=1').expect(200);
  const seconds=Number(r.headers['cache-control'].match(/s-maxage=(\d+)/)[1]);
  expect(seconds).toBeGreaterThan(0);expect(seconds).toBeLessThanOrEqual(15);
  state.duringFetch=()=>{state.cacheUntil=new Date(Date.now()-1000).toISOString();};
  await request(app).get(url).set('If-None-Match','"fixture"').expect(404);
 }
});
