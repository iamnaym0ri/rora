import {connect,snapshot,finish,assert,adb,settings,R,C,frontendTree} from './common.mjs';
import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const name=process.argv[2];assert.match(name,/^[a-z0-9-]+$/);
const out={atUtc:new Date().toISOString(),case:name,build:'pr-15',revision:5,R,C,frontendTree};let d;
try{d=await connect(out);out.settings=settings();out.state=await snapshot(d);
 assert.equal(out.state.actions,0);
 out.geometry=await d.ev(`(()=>{const rect=x=>{if(!x)return null;const r=x.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right};};return {route:location.pathname,viewport:{width:innerWidth,height:innerHeight,scale:visualViewport?.scale,dpr:devicePixelRatio},orientation:{type:screen.orientation?.type,angle:screen.orientation?.angle},shell:rect(document.querySelector('.main-shell-root')),keyboardCover:window.__roraKeyboardCover||0,editor:rect(document.querySelector('.main-chat-inline-edit')),editActions:[...document.querySelectorAll('.main-chat-inline-edit button')].map(x=>({label:x.textContent,rect:rect(x)})),headings:[...document.querySelectorAll('.main-inbox-title,.main-header-title,.main-chat-title')].filter(x=>x.checkVisibility()).map(x=>({className:x.className,rect:rect(x)})),fetchNative:/native code/.test(String(fetch)),transactionNative:/native code/.test(String(IDBDatabase.prototype.transaction)),hooks:Object.getOwnPropertyNames(window).filter(k=>/^__(c7|r2|r3|r4|r5)/i.test(k))};})()`);
 out.activity=adb('shell','dumpsys','activity','activities').split('\n').filter(x=>/topResumedActivity|mRequestedOrientation=|mLastReportedConfiguration/.test(x)&&(/rorasocial|mRequestedOrientation|mLastReportedConfiguration/.test(x))).map(x=>x.trim());
 out.display=adb('shell','dumpsys','window','displays').split('\n').filter(x=>/mCurrentRotation|mLastOrientation|mRotation=|mUserRotationMode/.test(x)).map(x=>x.trim());
 writeFileSync(new URL(name+'.png',import.meta.url),execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P','exec-out','screencap','-p'],{timeout:10000,maxBuffer:16*1024*1024}));out.screenshot=name+'.png';
 out.result='CAPTURED';
}catch(e){out.error=String(e);process.exitCode=1;}finally{finish(d,out,name+'.json');}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,state:out.state,geometry:out.geometry,display:out.display},null,2)+'\n');
