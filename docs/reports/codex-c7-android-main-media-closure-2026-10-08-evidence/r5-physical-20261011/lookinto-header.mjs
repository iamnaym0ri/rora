import {connect,snapshot,finish,assert,adb,sleep,tap,R,C,frontendTree} from './common.mjs';
const out={atUtc:new Date().toISOString(),case:'R5_LOOK_INTO_HEADER_INFO_VERSE_COMPOSER',build:'pr-15',revision:5,R,C,frontendTree};let d;
const normalize=rows=>[...rows].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);assert.equal(out.before.editorOpen,false);
 out.header=await d.ev(`(()=>{const h=document.querySelector('.main-chat-head.is-look-into-chat');const item=x=>{const r=x.getBoundingClientRect();return {text:x.textContent,rect:r.toJSON(),clientWidth:x.clientWidth,scrollWidth:x.scrollWidth,hit:x.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}};return {title:item(h.querySelector('h3')),buttons:[...h.querySelectorAll('.main-chat-head-right button')].map(item),rect:h.getBoundingClientRect().toJSON()}})()`);
 assert.ok(out.header.title.scrollWidth<=out.header.title.clientWidth+1);
 await tap(d,`document.querySelector('button[aria-label="Conversation details"]')`);
 assert.ok(await d.until(`document.querySelector('.main-messages-conversation-sheet')`,5000));
 out.info=await d.ev(`(()=>{const s=document.querySelector('.main-messages-conversation-sheet');return {title:s.querySelector('h2,h3')?.textContent,rect:s.getBoundingClientRect().toJSON(),closeVisible:!!s.querySelector('button[aria-label="Close"]')}})()`);
 await tap(d,`document.querySelector('.main-messages-conversation-sheet button[aria-label="Close"]')`);
 assert.ok(await d.until(`!document.querySelector('.main-messages-conversation-sheet')`,3000));
 await tap(d,`document.querySelector('.main-chat-head .main-enter-verse-btn')`);
 assert.ok(await d.until(`location.pathname.startsWith('/verse/')&&!location.pathname.endsWith('/aesthetic_club')`,12000));
 await sleep(800);out.verse=await d.ev(`({route:location.pathname,query:location.search,orientation:screen.orientation.type})`);
 adb('shell','input','keyevent','4');assert.ok(await d.until(`location.pathname==='/main/messages'&&document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view')==='thread'`,7000));
 out.returnedTitle=await d.ev(`document.querySelector('.main-chat-head.is-look-into-chat h3')?.textContent`);assert.equal(out.returnedTitle,out.header.title.text);
 await tap(d,`document.querySelector('.main-chat-compose textarea')`);await sleep(600);out.keyboardCover=await d.ev('window.__roraKeyboardCover||0');assert.ok(out.keyboardCover>0);
 adb('shell','input','keyevent','4');await sleep(500);out.after=await snapshot(d);assert.equal(out.after.actions,0);assert.deepEqual(normalize(out.after.drafts),normalize(out.before.drafts));assert.equal(out.after.attachmentCount,0);
 out.result='PASS_EXISTING_NAME_INFO_VERSE_RETURN_COMPOSER';out.limit='Existing name only; no extreme-long-name fixture or native Look Into renderer.';
}catch(e){out.error=String(e);out.result='FAIL_OR_INCOMPLETE';process.exitCode=1;}finally{finish(d,out,'lookinto-header.json');}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,header:out.header,verse:out.verse},null,2)+'\n');
