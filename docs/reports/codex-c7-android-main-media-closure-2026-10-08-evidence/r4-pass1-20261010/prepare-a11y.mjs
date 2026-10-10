import {connect,finish,tap,snapshot,assert,sleep} from './common.mjs';
import {writeFileSync} from 'node:fs';
const out={atUtc:new Date().toISOString(),purpose:'Accessible structure only; no TalkBack speech/physical focus claim'};let d;
try {
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);assert.equal(out.before.editorOpen,false);
 if(await d.ev(`document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view')==='thread'`)){
  await tap(d,`document.querySelector('button[aria-label="Back to conversations"]')`);await sleep(350);
 }
 await tap(d,`[...document.querySelectorAll('button[aria-label="Feed"]')].find(x=>x.checkVisibility())`);await sleep(600);
 await tap(d,`[...document.querySelectorAll('button[aria-label^="Open inbox"]')].find(x=>x.checkVisibility())`);
 assert.ok(await d.until(`document.querySelector('.main-inbox-overlay.is-visible')`,5000));await sleep(500);
 const ax=await d.s.send('Accessibility.getFullAXTree');
 const safe=/^(All|Unread\s*0|Requests|Content|Mentions|Social|Close inbox|Refresh inbox|Select items|Mark all read|Inbox filters|Main inbox)$/;
 out.accessibilityNodes=(ax.result?.nodes||[]).filter(n=>!n.ignored&&safe.test(n.name?.value||'')).map(n=>({role:n.role?.value,name:n.name?.value,properties:(n.properties||[]).filter(p=>['focusable','focused','selected','disabled','settable','orientation'].includes(p.name)).map(p=>({name:p.name,value:p.value?.value}))}));
 out.dom=await d.ev(`({selected:document.querySelector('.main-inbox-tab[aria-selected="true"]')?.id,hidden:document.querySelector('.main-inbox-overlay')?.getAttribute('aria-hidden'),tabs:[...document.querySelectorAll('.main-inbox-tabs button')].map(e=>({name:e.textContent.trim(),role:e.getAttribute('role'),tabIndex:e.tabIndex,selected:e.getAttribute('aria-selected')}))})`);
 assert.equal(out.dom.tabs.length,6);assert.equal(out.accessibilityNodes.filter(n=>n.role==='tab').length,6);
 const clip=await d.ev(`(()=>{const p=document.querySelector('.main-inbox-overlay'),h=document.querySelector('.main-inbox-toolbar'),r=p.getBoundingClientRect(),b=h.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:b.bottom-r.y,scale:1};})()`);
 const shot=await d.s.send('Page.captureScreenshot',{format:'png',clip});
 if(shot.result?.data)writeFileSync(new URL('normal-inbox-header.png',import.meta.url),Buffer.from(shot.result.data,'base64'));
 await tap(d,`document.querySelector('.main-inbox-head-actions button[aria-label="Close inbox"]')`);await sleep(400);
 out.after=await snapshot(d);assert.equal(out.after.actions,0);assert.equal(out.after.editorOpen,false);
 out.result='AX_STRUCTURE_PASS_OWNER_SPEECH_FOCUS_ACTIVATION_PENDING';
}catch(e){out.result='INCOMPLETE';out.error=e.message;process.exitCode=1;}
finally{finish(d,out,'accessibility-preparation-settled.json');}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,nodes:out.accessibilityNodes})+'\n');
