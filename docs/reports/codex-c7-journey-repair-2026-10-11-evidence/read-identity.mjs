// Read only the two existing API summaries on the already-running, backgrounded app.
// No foreground/navigation, conversation read endpoint, credentials export or mutation.
import {connect,snapshot,finish,assert,topActivity} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r5-physical-20261011/common.mjs';
import {writeFileSync} from 'node:fs';
const out={atUtc:new Date().toISOString(),case:'LOOKINTO_IDENTITY_READ_ONLY',installed:'pr-15',thread:'50a596f5-9edb-40b9-8550-f450a7908417'};let d;
try{
 out.activityBefore=topActivity();d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);
 out.mapping=await d.ev(`(async()=>{
  const get=async p=>{const r=await fetch('https://api.rorasocial.com'+p,{credentials:'include'});if(!r.ok)throw Error('Read failed '+r.status);return r.json()};
  const a=await get('/rora/main/messages/look-into');const summary=(a.summaries||[]).find(s=>Number(s.verseId)===1||s.verseKey==='aesthetics');const l=(summary?.threads||[]).find(t=>String(t.threadId)==='${out.thread}');
  const b=await get('/verses/dm/threads?verseType=aesthetics&verseId=1');const v=(b.threads||[]).find(t=>String(t.id)==='${out.thread}');
  const pd=v?.other?.profiledata||{};
  return {lookInto:l?{threadId:l.threadId,verseId:summary.verseId,unreadCount:l.unreadCount,otherParties:l.otherParties?.map(p=>({id:p.subaccountId,displayName:p.displayName,username:p.username}))}:null,
  verse:v?{threadId:v.id,otherSubaccountId:v.other?.id,profile:{name:pd.name,displayName:pd.displayName,username:pd.username},unreadCount:v.unreadCount}:null};
 })()`);
 assert.equal(String(out.mapping.lookInto.threadId),String(out.mapping.verse.threadId));assert.ok(out.mapping.lookInto.otherParties.some(p=>String(p.id)===String(out.mapping.verse.otherSubaccountId)));
 out.after=await snapshot(d);assert.deepEqual(out.after,out.before);out.activityAfter=topActivity();assert.equal(out.activityAfter,out.activityBefore);out.result='PASS_SAME_THREAD_AND_COUNTERPART_DIFFERENT_NAME_PRECEDENCE';
}catch(e){out.error=String(e);out.result='INCOMPLETE';process.exitCode=1;}finally{
 if(d){out.network=d.net.map(({t,...r})=>r);d.close();}
 const {adb,ui}=await import('file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r5-physical-20261011/common.mjs');if(adb('forward','--list').includes('tcp:9222'))adb('forward','--remove','tcp:9222');ui.cleanup();out.forwards=adb('forward','--list').trim();out.finishedAtUtc=new Date().toISOString();writeFileSync(new URL('identity-mapping.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,mapping:out.mapping},null,2)+'\n');
