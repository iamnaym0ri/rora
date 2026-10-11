import {Device,snapshot,finish,assert,adb,sleep,R} from './common.mjs';
const out={atUtc:new Date().toISOString(),case:'R5_VERSE_RETURN_EXIT',build:'pr-15',R};let d;
try{d=new Device(out);await d.connect();out.steps=[];
 for(let i=0;i<3;i++){
  const state=await d.ev(`({route:location.pathname,search:location.search,phoneView:document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view'),rail:document.querySelector('.main-message-rail-tabs')?.getAttribute('data-active-tab'),title:document.querySelector('.main-chat-head h3')?.textContent,historyIndex:history.state?.idx,returnIntent:history.state?.usr?.messageThreadReturn||null})`);out.steps.push(state);if(state.route==='/main/messages')break;
  assert.ok(state.route.startsWith('/verse/'));adb('shell','input','keyevent','4');await sleep(1200);
 }
 out.after=await snapshot(d);assert.equal(out.after.actions,0);out.result=out.after.route==='/main/messages'&&out.after.phoneView==='list'?'CONFIRMED_RETURN_TO_MAIN_LIST':'CAPTURED';
}catch(e){out.error=String(e);process.exitCode=1;}finally{finish(d,out,'verse-return-exit.json');}
process.stdout.write(JSON.stringify(out.steps,null,2)+'\n');
