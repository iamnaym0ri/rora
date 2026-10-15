// Bounded GETs through the already-installed application's Axios instance.
// No exported credentials, body text, signed references or live mutations.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {Device,adb,topActivity} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const file=process.argv[2]; assert.ok(file&&!existsSync(file));
const before=JSON.parse(readFileSync(new URL('before-install.json',import.meta.url),'utf8'));
const asset=readFileSync('C:/rw/feedr11/rora-frontend/dist-mobile/assets/index-C01LpIeq.js','utf8');
const vendor=asset.match(/from"\.\/(vendor-[^"]+\.js)"/)?.[1]; assert.ok(vendor&&asset.includes('b as ne')&&asset.includes('ne.interceptors.request.use'));
const out={atUtc:new Date().toISOString(),installedR:'718d27d625d889d4d29ff77396d7c0a43f892605',S:'79b56524cfd64e52d574a683a9f42fef4a7175e9',requests:[]},d=new Device(out);
try {
  assert.match(topActivity()||'',/com\.rorasocial/); assert.equal(adb('forward','--list').trim(),''); await d.connect();
  assert.equal(await d.ev(`[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src')`),before.entry.path);
  out.reads=await d.ev(`(async()=>{
    const api=(await import('/assets/${vendor}')).b;
    if(typeof api?.get!=='function')throw Error('Compiled transport mismatch');
    const result={requests:[],native:[],avatars:[]};
    const get=async(path,params)=>{try{const r=await api.get(path,{params,timeout:10000});result.requests.push({path,status:r.status,atUtc:new Date().toISOString(),correlation:r.headers?.['x-request-id']||null});return r.data;}catch(e){result.requests.push({path,status:e.response?.status||null,code:e.response?.data?.code||e.code||null,atUtc:new Date().toISOString()});throw Error('Required read failed');}};
    const original=localStorage.getItem('rora.recovery.v1');
    try {
      const me=await get('/rora/main/me');result.accountId=me?.user?.id;
      const feed=await get('/rora/main/feed/joined-verses',{limit:40});const packets=feed.packets||[];result.feedPackets=packets.length;
      const eligible=packets.filter(p=>p.content?.contentId&&p.verse?.verseId);
      const recipe=p=>p.payload?.extra?.feedPresentation?.recipeKey||p.verse?.recipeKey;
      const targets=[...new Map(eligible.map(p=>[recipe(p),p])).values()];
      const known=eligible.find(p=>String(p.content.contentId)==='3444');if(known){const at=targets.findIndex(p=>recipe(p)===recipe(known));if(at>=0)targets[at]=known;}
      for(const p of targets.slice(0,3)) {
        const kind=recipe(p),native=['reader','showcase_wall'].includes(kind),work=String(p.content.contentId),verse=p.verse.verseId;
        const path=native?'/verses/'+verse+'/'+(kind==='reader'?'reader':'showcase')+'/works/'+encodeURIComponent(work)+'/discussion':'/rora/main/feed/posts/'+encodeURIComponent(work)+'/interactions';
        const data=await get(path,native?{limit:2}:undefined);
        const roots=(native?data.threads:data.interactions)||[];const rows=roots.flatMap(r=>[r,...r.replies||[]]);
        result.native.push({recipe:kind,verseId:verse,workId:work,roots:roots.length,rows:rows.length,editedRows:rows.filter(r=>r.editedAt||r.edited_at).length,authors:rows.map(r=>({id:r.id,authorPresent:!!r.author,avatarSourceType:typeof r.author?.avatar?.src,avatarPresent:!!r.author?.avatar?.src,canManage:r.canManage??null})),hasMore:data.hasMore??null});
        for(const row of rows.filter(r=>typeof r.author?.avatar?.src==='string').slice(0,2)) {
          const url=new URL(row.author.avatar.src,'https://api.rorasocial.com');
          const response=await fetch(url,{credentials:'include',signal:AbortSignal.timeout(10000)}),blob=await response.blob();
          let image=null;try{image=await createImageBitmap(blob);result.avatars.push({recipe:kind,commentId:row.id,origin:url.origin,pathFamily:url.pathname.startsWith('/media/v1/o/')?'/media/v1/o/:signedReference':'other',status:response.status,type:blob.type,bytes:blob.size,width:image.width,height:image.height});}finally{image?.close();}
          if(!response.ok)throw Error('Authorized avatar failed');
        }
      }
      result.missingRecipes=['reader','showcase_wall'].filter(k=>!result.native.some(r=>r.recipe===k));
      const first=await get('/rora/main/feed/share/recipients',{q:'',limit:2});
      result.recipients={query:first.query,count:first.friends?.length,hasMore:first.hasMore,ids:(first.friends||[]).map(f=>f.userId)};
      if(first.hasMore&&first.nextCursor){const second=await get('/rora/main/feed/share/recipients',{q:'',limit:2,cursor:first.nextCursor});result.recipients.continuation={count:second.friends?.length,query:second.query,hasMore:second.hasMore,noDuplicateIds:second.friends.every(f=>!result.recipients.ids.includes(f.userId))};}
      result.journalUnchanged=localStorage.getItem('rora.recovery.v1')===original;
    }catch(e){result.error=e.message;result.journalUnchanged=localStorage.getItem('rora.recovery.v1')===original;}
    return result;
  })()`);
  assert.ok(!out.reads.error,JSON.stringify(out.reads.requests));assert.equal(out.reads.accountId,before.identity.accountId);assert.ok(out.reads.feedPackets>0&&out.reads.journalUnchanged);assert.equal(out.reads.recipients.query,'');
  if(out.reads.recipients.continuation)assert.equal(out.reads.recipients.continuation.noDuplicateIds,true);
  out.result='PASS_PRESERVED_SESSION_AUTHENTICATED_READS';
}catch(e){out.error=String(e);out.result='BLOCKED';process.exitCode=1;}
finally{d.close();if(adb('forward','--list').includes('tcp:9222'))adb('forward','--remove','tcp:9222');adb('shell','input','keyevent','3');out.returnedHome=/launcher/.test(topActivity()||'');out.finishedAtUtc=new Date().toISOString();writeFileSync(file,JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify(out)+'\n');}
