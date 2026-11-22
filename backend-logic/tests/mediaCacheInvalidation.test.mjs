import { beforeEach, expect, test, vi } from 'vitest';
const logs=vi.hoisted(()=>[]);
vi.mock('../shared/db.js',()=>({supabase:{}}));
vi.mock('../shared/logger.js',()=>({logger:{warn:(...x)=>logs.push(x),error:(...x)=>logs.push(x),info:(...x)=>logs.push(x)}}));
const {CACHE_POLICY,publicCacheControl}=await import('../mediaArch/mediaContract.js');
const {purgeMediaReferences,PURGE_OUTCOME,resetCdnPurgeWarnings}=await import('../mediaArch/cdnPurge.js');
const env={CLOUDFLARE_PURGE_TOKEN:'synthetic-secret',CLOUDFLARE_ZONE_ID:'d1343ab529fc97ee0f1281eca178a637'};
beforeEach(()=>{logs.length=0;resetCdnPurgeWarnings();process.env.RORA_PUBLIC_MEDIA_ORIGIN='https://api.rorasocial.com';});
const ok=async()=>({ok:true,json:async()=>({success:true})});
test('cache budgets are fixed caps and never extend an expiring permission review',()=>{
 const now=Date.now(),cacheUntil=new Date(now+86_400_000).toISOString();
 expect(publicCacheControl({versioned:true,cacheUntil,now})).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
 expect(publicCacheControl({cacheUntil,now})).toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
 expect(publicCacheControl({cacheUntil:new Date(now+12_000).toISOString(),now})).toBe('public, max-age=0, s-maxage=12, must-revalidate');
 expect(publicCacheControl({versioned:true})).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
 expect(publicCacheControl({cacheUntil:'invalid',now})).toBe(CACHE_POLICY.PRIVATE);
 expect(publicCacheControl({cacheUntil:new Date(now-1).toISOString(),now})).toBe(CACHE_POLICY.PRIVATE);
 // REFINEMENT List 02 S2: only the two immutable classes (bytes that can never change) say `immutable`; nothing
 // serves stale, and an immutable copy still never outlives an expiring review, on the device or the edge.
 for(const [name,value] of Object.entries(CACHE_POLICY)){
  expect(value).not.toMatch(/stale-while-revalidate/);
  if(!/IMMUTABLE$/.test(name))expect(value).not.toMatch(/immutable/);
 }
 expect(publicCacheControl({immutable:true})).toBe(CACHE_POLICY.PUBLIC_IMMUTABLE);
 expect(publicCacheControl({immutable:true,cacheUntil,now})).toBe('public, max-age=86400, s-maxage=3600, immutable');
 expect(publicCacheControl({immutable:true,cacheUntil:new Date(now+12_000).toISOString(),now})).toBe('public, max-age=12, s-maxage=12, immutable');
 expect(publicCacheControl({immutable:true,cacheUntil:new Date(now-1).toISOString(),now})).toBe(CACHE_POLICY.PRIVATE);
});
test('namespace covers old signing keys and every query variant; reviewed transforms are included',async()=>{
 let sent;const result=await purgeMediaReferences([], {entireNamespace:true,env:{...env,RORA_MEDIA_PURGE_EXTRA_PREFIXES:'api.rorasocial.com/cdn-cgi/image/'},fetchImpl:async(url,init)=>{sent=JSON.parse(init.body);return ok();}});
 expect(sent).toEqual({prefixes:['api.rorasocial.com/media/','api.rorasocial.com/cdn-cgi/image/']});
 expect(result.outcome).toBe(PURGE_OUTCOME.ACCEPTED);expect(result).not.toHaveProperty('requested');
});
test('conservative 30-prefix batches and duplicate suppression',async()=>{
 const calls=[];const refs=Array.from({length:65},(_,i)=>'fixture-'+i);
 await purgeMediaReferences([...refs,refs[0]],{env,fetchImpl:async(u,o)=>{calls.push(JSON.parse(o.body).prefixes);return ok();}});
 expect(calls.map(x=>x.length)).toEqual([30,30,5]);
});
test('unconfigured, rejected and network-error purges cannot report success or log secrets',async()=>{
 expect((await purgeMediaReferences([], {entireNamespace:true,env:{}})).outcome).toBe(PURGE_OUTCOME.SKIPPED_UNCONFIGURED);
 for(const fetchImpl of [async()=>({ok:false,json:async()=>({errors:[{message:'synthetic-secret private-url'}]})}),async()=>{throw new Error('synthetic-secret private-url');}]) {
  expect((await purgeMediaReferences([], {entireNamespace:true,env,fetchImpl})).outcome).toBe(PURGE_OUTCOME.FAILED);
 }
 expect(JSON.stringify(logs)).not.toMatch(/synthetic-secret|private-url/);
});

// Verify the actual caller, which distinguishes current anonymous audience
// from independent source review. A helper default alone is not authority.
test('delivery boundary keeps private and unreviewed independent objects uncacheable', async () => {
 const { deliveryCacheControl } = await import('../mediaArch/ownedMedia.js');
 expect(deliveryCacheControl({publicDelivery:false,object:{audience:'owner'}},true)).toBe(CACHE_POLICY.PRIVATE);
 expect(deliveryCacheControl({publicDelivery:true,object:{audience:'independent'}},true)).toBe(CACHE_POLICY.PRIVATE);
 expect(deliveryCacheControl({publicDelivery:true,object:{audience:'independent',cache_until:'invalid'}},true)).toBe(CACHE_POLICY.PRIVATE);
 expect(deliveryCacheControl({publicDelivery:true,object:{audience:'owner'}},true)).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
 expect(deliveryCacheControl({publicDelivery:true,object:{audience:'independent',cache_until:new Date(Date.now()+86400000).toISOString()}},true)).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
});
