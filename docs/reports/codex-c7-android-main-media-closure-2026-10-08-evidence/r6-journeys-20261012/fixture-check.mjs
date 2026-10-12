import{connect,snapshot,finish,assert,tap,R}from'./common.mjs';
const out={atUtc:new Date().toISOString(),R,build:'pr-17',case:'EXISTING_FIXTURE_READINESS'};let d;
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);
 out.fixtures=await d.ev(`(async()=>{const get=async path=>{const r=await fetch('https://api.rorasocial.com'+path,{credentials:'include'});if(!r.ok)throw Error('Fixture read unavailable');return r.json()};const a=await get('/rora/main/messages/threads'),b=await get('/rora/main/messages/look-into');return {thread210:(a.threads||[]).filter(r=>String(r.id)==='210').map(r=>({id:r.id,unreadCount:r.unreadCount})),lookInto:(b.summaries||[]).map(r=>({verseId:r.verseId,verseKey:r.verseKey,threadId:r.threadId,unreadCount:r.unreadCount,surfaceKind:r.surfaceKind,targets:r.replyTargets?.map(x=>({subaccountId:x.subaccountId,id:x.id}))}))}})()`);
 assert.equal(Number(out.fixtures.thread210[0]?.unreadCount),0,'Existing thread is not confirmed already read');
 await tap(d,`[...document.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')||'').startsWith('Messages')&&x.getBoundingClientRect().width>0)`);
 out.result='PASS_READINESS';
}catch(e){out.result='BLOCKED';out.error=String(e);process.exitCode=1}finally{finish(d,out,'fixture-check.json')}
process.stdout.write(JSON.stringify({result:out.result,fixtures:out.fixtures,error:out.error})+'\n');
