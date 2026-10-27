import {execFileSync} from 'node:child_process';
import {appendFileSync,writeFileSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=new URL('.',import.meta.url),phone='C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp00-parity-evidence/fixture-phone.mjs';
const holder='android-managed VERSE-B6S2 android-mvqlspcb-2rc2h';
const run=args=>{let r;try{r=JSON.parse(execFileSync(process.execPath,[phone,...args],{maxBuffer:16777216,encoding:'utf8',stdio:['pipe','pipe','pipe']}));}catch(error){r=JSON.parse(error.stdout||'{}');appendFileSync(new URL('actions.jsonl',root),JSON.stringify({args,...r})+'\n');if(r.error?.includes('target is not visible')&&JSON.parse(readFileSync('C:/Users/Joshua/.local/state/rora-device/android.lock.json')).holder===holder)execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P','forward','--remove','tcp:9222']);throw Error(r.error||'Phone tool failed');}appendFileSync(new URL('actions.jsonl',root),JSON.stringify({args,...r})+'\n');if(!r.ok)throw Error(JSON.stringify(r));return r;};
const check=run(['web','eval',`({origin:location.origin,fixture:!!(window.__B6_DEVICE_FIXTURE__||window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__)})`]);
if(check.value.origin!=='https://b6-reader-fixture.local'||!check.value.fixture)throw Error('Refuse nonfixture');
const [kind,...args]=process.argv.slice(2),expr=args.join(' ');
const select=(tag,text)=>`[...document.querySelectorAll(${JSON.stringify(tag)})].find(e=>(e.textContent||'').trim()===${JSON.stringify(text)})`;
const tap=expr=>run(['web','tap',expr,'--as',holder]);
const reachable=expr=>{execFileSync(process.execPath,[fileURLToPath(import.meta.url),'reveal',expr]);return JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url),'edge',expr],{maxBuffer:16777216,encoding:'utf8'}));};
let result;
if(kind==='goto') {
 if(!run(['web','eval',"document.querySelector('.cp09-launcher')?.open"]).value)tap("document.querySelector('.cp09-launcher summary')");
 tap("document.querySelector('.cp09-launcher input')");run(['text',expr,'--as',holder]);run(['key','BACK','--as',holder]);result=tap(select('.cp09-launcher a',expr));
}
else if(kind==='goto-key') {
 if(!run(['web','eval',"document.querySelector('.cp09-launcher')?.open"]).value)tap("document.querySelector('.cp09-launcher summary')");
 for(let i=0;i<65;i++){const active=run(['web','eval',"({label:document.activeElement?.textContent,launcher:!!document.activeElement?.closest('.cp09-launcher')})"]).value;if(active.launcher&&active.label===expr){result=run(['key','ENTER','--as',holder]);break;}run(['key','61','--as',holder]);}
 if(!result)throw Error('Launcher key target not found');
}
else if(kind==='tap')result=tap(expr);
else if(kind==='edge'){
 const point=run(['web','eval',`(()=>{const e=(${expr}),r=e?.getBoundingClientRect();if(!r||!r.width||!r.height)return null;for(const x of [r.x+5,r.right-5]){const y=r.y+r.height/2,t=document.elementFromPoint(x,y);if(t&&(t===e||e.contains(t)))return {x:Math.round(x*devicePixelRatio),y:Math.round(y*devicePixelRatio),label:e.getAttribute('aria-label')||e.textContent};}return null})()`]).value;
 if(!point)throw Error('No visible target edge');result=run(['tap',String(point.x),String(point.y),'--as',holder]);
}
else if(kind==='aria')result=reachable(`[...document.querySelectorAll('[aria-label]')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(expr)}&&e.getBoundingClientRect().height)`);
else if(kind==='command')result=tap(`[...document.querySelectorAll('[data-command-id]')].find(e=>e.getAttribute('data-command-id')===${JSON.stringify(expr)})`);
else if(kind==='prefix')result=reachable(`[...document.querySelectorAll('button')].find(e=>(e.textContent||'').trim().startsWith(${JSON.stringify(expr)}))`);
else if(kind==='label')result=tap(`(()=>{const l=[...document.querySelectorAll('label')].find(e=>(e.textContent||'').trim().startsWith(${JSON.stringify(expr)}));return l?.querySelector('input,textarea,select')||document.getElementById(l?.htmlFor)})()`);
else if(kind==='button'||kind==='link')result=reachable(select(kind==='button'?'button':'a',expr));
else if(kind==='reveal'){
 for(let i=0;i<12;i++){
  const v=run(['web','eval',`(()=>{const e=(${expr}),r=e?.getBoundingClientRect();let a=e?.parentElement;while(a&&!getComputedStyle(a).overflowY.match(/auto|scroll/))a=a.parentElement;const clip=a?.getBoundingClientRect();const hit=r&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {exists:!!e,onTop:hit&&(hit===e||e.contains(hit)),top:r?.top,bottom:r?.bottom,lo:Math.max(100,clip?.top||0),h:Math.min(innerHeight-48,innerHeight-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rora-keyboard-cover'))||0),clip?.bottom||innerHeight),w:innerWidth,dpr:devicePixelRatio}})()`]).value;
  if(!v.exists)throw Error('Target missing');
  if(v.top>=0&&(v.top+v.bottom)/2<=v.h&&v.onTop){result=v;break;}
  const above=v.top<v.lo, distance=Math.min((v.h-v.lo)*.5,Math.max(45,above?v.lo-v.top+24:v.bottom-v.h+24));
  const start=above?v.lo+60:v.h-Math.min(110,(v.h-v.lo)/3), end=start+(above?distance:-distance), x=Math.round(v.w*.48*v.dpr);
  run(['swipe',String(x),String(Math.round(start*v.dpr)),String(x),String(Math.round(end*v.dpr)),'--ms','600','--as',holder]);
 }
 if(!result)throw Error('Target not reachable');
}
else if(kind==='state')result=run(['web','eval',`({route:location.pathname,text:document.querySelector('.v-command-panel')?.innerText||document.querySelector('main')?.innerText||document.getElementById('root').innerText,controls:[...document.querySelectorAll('button,input,textarea,select')].filter(e=>e.getBoundingClientRect().height).map(e=>({tag:e.tagName,text:e.textContent?.trim()||e.getAttribute('aria-label')||e.type,name:e.getAttribute('aria-label'),value:e.value,top:e.getBoundingClientRect().top,bottom:e.getBoundingClientRect().bottom})),h:innerHeight,vh:visualViewport?.height,outer:scrollY,overflow:document.documentElement.scrollWidth>innerWidth})`]);
else if(kind==='read')result=run(['web','eval',expr]);
else if(kind==='audit'){
 result=run(['web','eval',`(()=>{const root=[...document.querySelectorAll('.cp-choice-sheet,.v-command-panel-confirm,.v-sheet[data-sheet="reportTarget"]')].find(e=>e.getBoundingClientRect().height)||document.querySelector('.v-command-panel')||document.querySelector('.cp-prototype')||document.querySelector('main');const controls=[...(root?.querySelectorAll('button,a[href],input:not([type=hidden]),textarea,select,summary,[role=button]')||[])].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&getComputedStyle(e).visibility!=='hidden'}).map(e=>{const hit=e.matches('input[type=checkbox],input[type=radio],input[type=file]')?e.closest('label')||e:e,r=hit.getBoundingClientRect();return {tag:e.tagName,label:e.getAttribute('aria-label')||e.textContent?.trim()||e.id||e.type,role:e.getAttribute('data-role'),width:r.width,height:r.height,top:r.top,bottom:r.bottom,disabled:e.disabled||false}});return {root:root?.className,route:location.pathname,outer:scrollY,width:innerWidth,height:innerHeight,visualHeight:visualViewport?.height,safeTop:getComputedStyle(document.querySelector('.rora-verse-runtime')||document.documentElement).getPropertyValue('--verse-safe-top'),keyboard:getComputedStyle(document.querySelector('.rora-verse-runtime')||document.documentElement).getPropertyValue('--mobile-keyboard-inset'),controls,below44:controls.filter(c=>c.width<43.9||c.height<43.9),below48:controls.filter(c=>c.width<47.9||c.height<47.9)}})()`]);
 writeFileSync(new URL(expr+'.json',root),JSON.stringify(result,null,2));
}
else if(kind==='shot'){result=run(['shot',fileURLToPath(new URL(expr+'.png',root))]);const state=run(['web','eval',`({fields:[...document.querySelectorAll("input:not([type=file]),textarea,select")].filter(e=>e.getBoundingClientRect().height).map(e=>({id:e.id,value:e.value,checked:e.checked})),route:location.pathname,active:document.activeElement?.outerHTML?.slice(0,400),vh:visualViewport?.height,outer:scrollY,text:document.getElementById('root').innerText,requests:(window.__CP09_FULL__||window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__)?.requests,overflow:document.documentElement.scrollWidth>innerWidth})`]);writeFileSync(new URL(expr+'.json',root),JSON.stringify(state,null,2));}
else if(['text','key','swipe','tapnode'].includes(kind))result=run([kind,...args,'--as',holder]);
else throw Error('Unknown step');
process.stdout.write(JSON.stringify(result));
