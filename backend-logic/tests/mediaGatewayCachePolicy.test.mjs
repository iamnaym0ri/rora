import {beforeEach,afterEach,expect,test,vi} from 'vitest';
import {state,resetAuthorityFixture} from './helpers/mediaAuthorityFixture.mjs';
const {default:express}=await import('express'),{default:request}=await import('supertest');
const {mountMediaGateway}=await import('../mediaArch/mediaRouter.js');
const {default:ownedRouter}=await import('../mediaArch/ownedMedia.js');
const {CACHE_POLICY}=await import('../mediaArch/mediaContract.js');
const {mintObjectReference,resetMediaReferenceKeys}=await import('../mediaArch/mediaReference.js');
let app,urls;
beforeEach(()=>{
 resetAuthorityFixture();resetMediaReferenceKeys();app=express();
 app.use((req,_res,next)=>{if(state.session)req.session={user:{id:77}};next();});
 mountMediaGateway(app);app.use('/media',ownedRouter);
 urls=['/media/v1/o/'+mintObjectReference({bucket:'rora-media',objectKey:state.objectKey}),'/media/owned/'+state.id];
});
afterEach(()=>vi.unstubAllGlobals());
test('public user content is cacheable without manual independent review',async()=>{
 for(const audience of ['owner','profile'])for(const url of urls){state.audience=audience;
  expect((await request(app).get(url).expect(200)).headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
  expect((await request(app).head(url+'?v=1').expect(200)).headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
 }
 expect(state.calls.some(c=>c.name==='media_public_cache_window_v2')).toBe(false);
});
test('public Resource fallback is cacheable only with anonymous resource authority',async()=>{
 state.registered=false;
 expect((await request(app).get(urls[0]).expect(200)).headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
 state.publicAllowed=false;await request(app).get(urls[0]).expect(404);
});
test('independent public review expiry bounds caching; missing/expired/invalid review denies bytes',async()=>{
 state.audience='independent';state.cacheUntil=new Date(Date.now()+86_400_000).toISOString();
 for(const url of urls){
  expect((await request(app).get(url).expect(200)).headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
  expect((await request(app).head(url+'?v=1').expect(200)).headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
 }
 for(const expiry of [null,'invalid',new Date(Date.now()-1000).toISOString()])for(const url of urls){
  state.cacheUntil=expiry;expect((await request(app).get(url).expect(404)).headers['cache-control']).toContain('no-store');
 }
});
test('viewer permission never turns failed anonymous authority into shared delivery',async()=>{
 state.publicAllowed=false;state.session=true;
 for(const url of urls)for(const tail of ['','?v=1']){
  const r=await request(app).get(url+tail).expect(200);
  expect(r.headers['cache-control']).toBe(CACHE_POLICY.PRIVATE);
  expect(r.headers['cross-origin-resource-policy']).toBe('same-site');
 }
 expect(state.calls.filter(c=>c.name==='authorize_owned_media').map(c=>c.p_viewer)).toEqual(Array(4).fill([null,77,77]).flat());
 state.sessionValid=false;for(const url of urls)await request(app).get(url).expect(404);
 state.sessionValid=true;state.viewerAllowed=false;for(const url of urls)await request(app).get(url).expect(404);
});
test('public delivery remains anonymous with an existing session',async()=>{
 state.session=true;state.sessionValid=false;
 for(const url of urls)expect((await request(app).get(url).expect(200)).headers['cache-control']).toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
 expect(state.sessionChecks).toBe(0);
 expect(state.calls.filter(c=>c.name==='authorize_owned_media').every(c=>c.p_viewer===null)).toBe(true);
});
test('missing required SQL fails closed and never falls back on a lookup error',async()=>{
 state.session=true;state.rpcError='authorize_owned_media';
 for(const url of urls)expect((await request(app).get(url).expect(502)).headers['cache-control']).toContain('no-store');
 expect(state.sessionChecks).toBe(0);expect(state.storageCalls).toBe(0);
 state.rpcError='media_public_cache_window_v2';state.audience='independent';
 for(const url of urls)await request(app).get(url).expect(502);
 expect(state.storageCalls).toBe(0);
});
test('rejection precedes GET, HEAD, Range and conditional reuse',async()=>{
 state.allowed=false;
 for(const url of urls)for(const method of ['get','head'])for(const headers of [{},{Range:'bytes=0-3'},{'If-None-Match':'"fixture"'}]){
  const r=await request(app)[method](url).set(headers).expect(404);expect(r.headers['cache-control']).toContain('no-store');
 }
 expect(state.calls.filter(c=>c.name==='authorize_owned_media')).toHaveLength(12);expect(state.storageCalls).toBe(0);
});
test('a tampered reference cannot reach the authorizer',async()=>{
 await request(app).get('/media/v1/o/not-valid').expect(404);expect(state.calls).toEqual([]);
});
