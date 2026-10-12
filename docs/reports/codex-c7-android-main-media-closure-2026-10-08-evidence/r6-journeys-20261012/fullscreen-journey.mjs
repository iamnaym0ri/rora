import{connect,snapshot,finish,assert,tap,adb,sleep,R}from'./common.mjs';
import{writeFileSync}from'node:fs';import{execFileSync}from'node:child_process';
const out={atUtc:new Date().toISOString(),R,build:'pr-17',revision:6,case:'EXISTING_VIDEO323_FULLSCREEN_BACK'};let d;
const shot=name=>writeFileSync(new URL(name,import.meta.url),execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P','exec-out','screencap','-p'],{timeout:10000,maxBuffer:16*1024*1024}));
const state=()=>d.ev(`(()=>{const s=document.querySelector('.main-chat-body'),v=document.querySelector('[data-message-id="323"] video');return {atUtc:new Date().toISOString(),route:location.pathname,phoneView:document.querySelector('.main-messaging-core')?.dataset.phoneView,fullscreen:!!document.fullscreenElement,fullTag:document.fullscreenElement?.tagName,video:v?{y:v.getBoundingClientRect().y,paused:v.paused,readyState:v.readyState}:null,scroll:s?{top:s.scrollTop,height:s.scrollHeight,client:s.clientHeight}:null}})()`);
async function enter(){
 const doc=await d.s.send('DOM.getDocument',{depth:1}),q=await d.s.send('DOM.querySelector',{nodeId:doc.result.root.nodeId,selector:'[data-message-id="323"] video'}),tree=await d.s.send('DOM.describeNode',{nodeId:q.result.nodeId,depth:-1,pierce:true}),candidates=[];
 function walk(n){const a=n.attributes||[];if(a.includes('-webkit-media-controls-fullscreen-button')&&!a.includes('display: none;'))candidates.push(n.backendNodeId);for(const c of [...(n.children||[]),...(n.shadowRoots||[])])walk(c)}walk(tree.result.node);assert.equal(candidates.length,1);
 const node=await d.s.send('DOM.resolveNode',{backendNodeId:candidates[0]}),rect=await d.s.send('Runtime.callFunctionOn',{objectId:node.result.object.objectId,functionDeclaration:'function(){const r=this.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,dpr:devicePixelRatio,h:innerHeight}}',returnByValue:true});const p=rect.result.result.value;assert.ok(p.width>0&&p.y>0&&p.y+p.height<p.h,'Native fullscreen control is not on screen');
 adb('shell','input','tap',String(Math.round((p.x+p.width/2)*p.dpr)),String(Math.round((p.y+p.height/2)*p.dpr)));assert.ok(await d.until('!!document.fullscreenElement',4000));await sleep(350);
}
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);
 await tap(d,`[...document.querySelectorAll('.main-thread-row')].find(x=>{const k=Object.keys(x).find(k=>k.startsWith('__reactFiber$'));return k&&String(x[k]?.key)==='210'})`);
 assert.ok(await d.until(`document.querySelector('[data-message-id="323"] video')&&document.querySelector('.main-messaging-core')?.dataset.phoneView==='thread'`,12000));await sleep(1000);
 out.inline=await state();shot('fullscreen-inline.png');
 await d.ev(`(()=>{const trace=[];const take=event=>trace.push({event,t:performance.now(),utc:new Date().toISOString(),full:!!document.fullscreenElement,view:document.querySelector('.main-messaging-core')?.dataset.phoneView});const full=()=>take('fullscreenchange'),observer=new MutationObserver(()=>take('phone-view'));document.addEventListener('fullscreenchange',full);observer.observe(document.querySelector('.main-messaging-core'),{attributes:true,attributeFilter:['data-phone-view']});window.__r6JourneyTrace={trace,remove(){document.removeEventListener('fullscreenchange',full);observer.disconnect()}};take('start')})()`);
 await enter();out.entered=await state();shot('fullscreen-entered.png');
 adb('shell','input','keyevent','4');assert.ok(await d.until('!document.fullscreenElement',4000));await sleep(500);out.firstBack=await state();shot('fullscreen-single-back.png');
 assert.equal(out.firstBack.phoneView,'thread');assert.equal(out.firstBack.route,'/main/messages');assert.ok(Math.abs(out.firstBack.video.y-out.inline.video.y)<=2,'Watched video moved on single Back');
 await sleep(2200);out.settled=await state();assert.ok(Math.abs(out.settled.video.y-out.inline.video.y)<=2,'Late settling moved video');
 await enter();out.rapidEntered=await state();out.rapidKeysAtUtc=new Date().toISOString();adb('shell','input','keyevent','4','4');await sleep(1400);out.rapidBack=await state();
 assert.equal(out.rapidBack.fullscreen,false);assert.equal(out.rapidBack.route,'/main/messages');
 out.trace=await d.ev('window.__r6JourneyTrace.trace');
 assert.ok(!out.trace.some(e=>e.full&&e.view==='list'),'Conversation closed while fullscreen remained active');
 if(out.rapidBack.phoneView==='thread'){adb('shell','input','keyevent','4');await sleep(500)}out.conversationBack=await state();assert.equal(out.conversationBack.phoneView,'list');
 await d.ev('window.__r6JourneyTrace.remove();delete window.__r6JourneyTrace');out.after=await snapshot(d);assert.deepEqual(out.after.drafts,out.before.drafts);assert.equal(out.after.actions,0);
 out.result='PASS';out.limit='Real device, native fullscreen-control coordinate taps and Android system key events. Paused existing fixture; no new playback/delivery or pre-entry displacement claim.';
}catch(e){out.error=String(e);out.result='FAIL_OR_INCOMPLETE';process.exitCode=1}
finally{if(d){try{await d.ev('window.__r6JourneyTrace?.remove();delete window.__r6JourneyTrace')}catch{}}finish(d,out,'fullscreen-journey.json')}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,inline:out.inline,firstBack:out.firstBack,rapidBack:out.rapidBack,conversationBack:out.conversationBack},null,2)+'\n');
