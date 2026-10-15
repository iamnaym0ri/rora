import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {Device,adb,topActivity} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const file=process.argv[2];assert.ok(file&&!existsSync(file));
const asset=readFileSync('C:/rw/feedr11/rora-frontend/dist-mobile/assets/index-C01LpIeq.js','utf8');
const vendor=asset.match(/from"\.\/(vendor-[^"]+\.js)"/)?.[1];assert.ok(vendor);
const out={atUtc:new Date().toISOString(),scope:'Existing authorized Aesthetic post3444 from carried Android/server evidence; current Feed identity metadata only'},d=new Device(out);
try{
  assert.match(topActivity()||'',/launcher/);assert.equal(adb('forward','--list').trim(),'');adb('shell','am','start','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');await d.connect();
  out.reads=await d.ev(`(async()=>{
    const api=(await import('/assets/${vendor}')).b,original=localStorage.getItem('rora.recovery.v1'),result={requests:[],avatars:[]};
    const get=async path=>{try{const r=await api.get(path,{timeout:10000});result.requests.push({path,status:r.status,correlation:r.headers?.['x-request-id']||null,atUtc:new Date().toISOString()});return r.data;}catch(e){result.requests.push({path,status:e.response?.status,code:e.response?.data?.code||e.code,atUtc:new Date().toISOString()});throw Error('Required authenticated read failed');}};
    try{
      const data=await get('/rora/main/feed/posts/3444/interactions');
      result.comments=(data.interactions||[]).map(r=>({id:r.id,authorPresent:!!r.author,avatarPresent:!!r.author?.avatar?.src,sourceType:typeof r.author?.avatar?.src,edited:!!(r.editedAt||r.edited_at)}));
      for(const row of (data.interactions||[]).filter(r=>typeof r.author?.avatar?.src==='string').slice(0,2)){
        const url=new URL(row.author.avatar.src,'https://api.rorasocial.com'),response=await fetch(url,{credentials:'include',signal:AbortSignal.timeout(10000)}),blob=await response.blob();
        const image=await createImageBitmap(blob);result.avatars.push({commentId:row.id,status:response.status,type:blob.type,bytes:blob.size,width:image.width,height:image.height,origin:url.origin,pathFamily:url.pathname.startsWith('/media/v1/o/')?'/media/v1/o/:signedReference':'other'});image.close();if(!response.ok)throw Error('Avatar bytes unavailable');
      }
      const feed=await get('/rora/main/feed/joined-verses');
      result.packets=(feed.packets||[]).map(p=>({packetId:p.packetId,contentId:p.content?.contentId,verseId:p.verse?.verseId,navVerseId:p.nav?.params?.verseId,recipe:p.payload?.extra?.feedPresentation?.recipeKey||p.verse?.recipeKey||p.nav?.params?.recipeKey||null,verseKey:p.verse?.verseKey,verseType:p.content?.verseType}));
      const native=(feed.packets||[]).filter(p=>['reader','showcase_wall'].includes(p.payload?.extra?.feedPresentation?.recipeKey||p.verse?.recipeKey||p.nav?.params?.recipeKey));
      result.native=[];
      for(const recipe of ['reader','showcase_wall']){
        const p=native.find(p=>(p.payload?.extra?.feedPresentation?.recipeKey||p.verse?.recipeKey||p.nav?.params?.recipeKey)===recipe);
        if(!p){result.native.push({recipe,available:false});continue;}
        const id=p.verse?.verseId||p.nav?.params?.verseId,work=p.content?.contentId;
        const data=await get('/verses/'+id+'/'+(recipe==='reader'?'reader':'showcase')+'/works/'+encodeURIComponent(work)+'/discussion');
        result.native.push({recipe,verseId:id,workId:work,available:true,roots:data.threads?.length,editedRoots:data.threads?.filter(r=>r.editedAt||r.edited_at).length});
      }
    }catch(e){result.error=e.message;}
    result.journalUnchanged=localStorage.getItem('rora.recovery.v1')===original;return result;
  })()`);
  assert.ok(!out.reads.error);assert.ok(out.reads.journalUnchanged);assert.ok(out.reads.avatars.length>0&&out.reads.avatars.every(a=>a.status===200&&a.width>0));out.result='PASS_AUTHORIZED_COMMENT_AVATAR_BYTES';
}catch(e){out.error=String(e);out.result='BLOCKED';process.exitCode=1;}
finally{d.close();if(adb('forward','--list').includes('tcp:9222'))adb('forward','--remove','tcp:9222');adb('shell','input','keyevent','3');out.returnedHome=/launcher/.test(topActivity()||'');writeFileSync(file,JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify(out)+'\n');}
