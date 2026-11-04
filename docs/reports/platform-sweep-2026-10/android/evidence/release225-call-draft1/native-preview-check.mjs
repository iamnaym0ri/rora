import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const adb='C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const device='R5GL54K932P', holder='android-managed W18 android-mw1wsprq-xw4dm';
const run=(...args)=>execFileSync(adb,['-s',device,...args],{encoding:'utf8'}).trim();
const lock=JSON.parse(readFileSync('C:/Users/Joshua/.local/state/rora-device/android.lock.json','utf8'));
if(lock.holder!==holder||Date.parse(lock.expires_at)<Date.now())throw Error('own lock required');
const top=()=>{if(!run('shell','dumpsys','activity','activities').match(/topResumedActivity[^\n]*CallUiPreviewActivity/))throw Error('preview is not foreground');};
top();
if(run('forward','--list'))throw Error('existing forward; do not replace');
const pid=run('shell','pidof','com.rorasocial.app').split(/\s+/)[0];
const port=run('forward','tcp:0',`localabstract:webview_devtools_remote_${pid}`);
let ws;
try {
  const pages=await(await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page=pages.find(x=>x.type==='page'&&x.url.startsWith('https://call-preview.invalid/'));
  if(!page)throw Error('isolated preview target missing');
  ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let seq=0;const pending=new Map();ws.onmessage=e=>{const x=JSON.parse(e.data);if(pending.has(x.id)){pending.get(x.id)(x);pending.delete(x.id);}};
  const read=async expression=>{const id=++seq;const result=await new Promise(r=>{pending.set(id,r);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}));});if(result.result?.exceptionDetails)throw Error('read failed');return result.result.result.value;};
  const selector=process.argv[3]; const cmd=process.argv[2];
  const locate=async()=>read(`(()=>{const e=[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(selector)}||e.textContent.trim()===${JSON.stringify(selector)});if(!e)return null;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {label:e.getAttribute('aria-label')||e.textContent.trim(),x:Math.round(x*devicePixelRatio),y:Math.round(y*devicePixelRatio),width:r.width,height:r.height,visible:r.width>0&&r.height>0&&x>=0&&y>=0&&x<innerWidth&&y<innerHeight,onTop:e.contains(document.elementFromPoint(x,y))}})()`);
  const taps=[];
  if(cmd==='tap'||cmd==='double'){
    top();for(let i=0;i<(cmd==='double'?2:1);i++){const point=await locate();if(!point?.visible||!point.onTop)throw Error('target missing/covered '+JSON.stringify(point));const at=Date.now();run('shell','input','tap',String(point.x),String(point.y));taps.push({at,...point});}
  } else if(cmd==='drag'){
    const point=await locate();if(!point?.visible||!point.onTop)throw Error('target missing/covered');top();run('shell','input','swipe',String(point.x),String(point.y),process.argv[4],process.argv[5],'500');taps.push(point);
  } else if(cmd!=='read')throw Error('unsupported command');
  const state=await read(`(()=>({url:location.href,mode:document.querySelector('[data-call-mode]')?.dataset.callMode,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},buttons:[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().width>0).map(e=>({label:e.getAttribute('aria-label')||e.textContent.trim(),pressed:e.getAttribute('aria-pressed'),disabled:e.disabled})),orbs:[...document.querySelectorAll('.call-orb')].map(e=>({label:e.getAttribute('aria-label'),x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})),storageKeys:Object.keys(localStorage)}))()`);
  process.stdout.write(JSON.stringify({evidence:cmd==='read'?'js-inspection':'native-js-located',command:cmd,at:new Date().toISOString(),taps,state})+'\n');
} finally {ws?.close();run('forward','--remove',`tcp:${port}`);}
