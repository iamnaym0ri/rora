import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
export const dir=fileURLToPath(new URL('.',import.meta.url));
export const holder='android-mvigywgm-xy3ux';
const phone='C:/rw/main-b4/output/b6-fixture-phone.mjs';
const adb='C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const lock=JSON.parse(readFileSync('C:/Users/Joshua/.local/state/rora-device/android.lock.json'));
if(lock.holder!==holder||Date.parse(lock.expires_at)<=Date.now())throw Error('Exclusive lock required');
export const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
export const fixtureSha256=createHash('sha256').update(readFileSync('C:/rw/main-b4/output/b6-unit-b-fixture.apk')).digest('hex');
export const pause=ms=>new Promise(r=>setTimeout(r,ms));
export function save(name,value){writeFileSync(dir+name+'.json',JSON.stringify(value,null,2)+'\n');}
export function run(args){const r=JSON.parse(execFileSync(process.execPath,[phone,...args],{encoding:'utf8',timeout:35000,maxBuffer:16*1024*1024}));appendFileSync(dir+'phone-events.jsonl',JSON.stringify(r)+'\n');if(!r.ok)throw Error(JSON.stringify(r));return r;}
export const read=expression=>JSON.parse(run(['web','eval',`JSON.stringify(${expression})`]).value);
export const inspect=()=>read(`({origin:location.origin,route:location.pathname+location.search,focus:document.activeElement?.tagName,outer:scrollY,buttons:[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().height).map(e=>({text:e.innerText,label:e.getAttribute('aria-label'),section:e.dataset.section,rect:e.getBoundingClientRect().toJSON()}))})`);
if(inspect().origin!=='https://b6-reader-fixture.local')throw Error('Isolated origin only');
export const byLabel=label=>`document.querySelector('button[aria-label=${JSON.stringify(label)}]')`;
export const bySection=section=>`document.querySelector('.v-command-panel-section-btn[data-section="${section}"]')`;
export async function key(key){inspect();run(['key',key,'--as',holder]);await pause(300);}
export async function tap(expression,activate=true){
 for(let attempt=0;attempt<25;attempt++){
  inspect();
  const g=read(`(()=>{const e=${expression};if(!e)return null;const r=e.getBoundingClientRect();let p=e.parentElement;while(p&&!(p.scrollHeight>p.clientHeight+2&&/auto|scroll/.test(getComputedStyle(p).overflowY)))p=p.parentElement;const s=p?.getBoundingClientRect(),top=Math.max(100,s?.top||0);let bottom=Math.min(innerHeight-48,s?.bottom||innerHeight);while(p&&bottom>top+80&&!p.contains(document.elementFromPoint(innerWidth*.65,bottom-20)))bottom-=20;const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return{onTop:!!hit&&(e===hit||e.contains(hit)),r:r.toJSON(),top,bottom,dpr:devicePixelRatio,width:innerWidth}})()`);
  if(!g?.r.height)throw Error('Missing target '+expression);
  const center=(g.r.top+g.r.bottom)/2;
  if(g.onTop&&center>0&&center<g.bottom){if(activate)run(['web','tap',expression,'--as',holder]);await pause(180);return;}
  const down=center>(g.top+g.bottom)/2,x=Math.round(g.width*.65*g.dpr),low=Math.round((g.bottom-20)*g.dpr),high=Math.round(Math.max(g.top+20,g.bottom-Math.min(500,Math.max(100,down?center-g.bottom+70:g.top-center+70)))*g.dpr);
  run(['swipe',String(x),String(down?low:high),String(x),String(down?high:low),'--ms','300','--as',holder]);await pause(180);
 }
 throw Error('Could not reach '+expression);
}
export function scale(value,name){const r=JSON.parse(execFileSync(process.execPath,[dir+'fixture-text-scale.mjs',String(value)],{encoding:'utf8'}));save(name+'-scale-'+value,r);}
export async function immediateBack(expression,name){
 inspect();const loc=run(['web','locate',expression]);
 save(name+'-locate',loc);
 // Fresh JS geometry, then two native inputs without a settling delay.
 const point=loc.element;
 if(!point?.visible||!point.onTop)throw Error('Fresh native target must be visible and on top');
 const started=Date.now();
 execFileSync(adb,['-s','R5GL54K932P','shell','input','tap',String(point.x),String(point.y)]);
 const tapped=Date.now();
 execFileSync(adb,['-s','R5GL54K932P','shell','input','keyevent','4']);
 save(name+'-inputs',{evidence:'native',started,tapped,backFinished:Date.now(),delayAfterTapMs:0,locate:loc,source,fixtureSha256});
 await pause(500);
}
