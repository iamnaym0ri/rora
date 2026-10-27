// Release-only navigation helper. Native input; read-only WebView inspection.
// Raw captures stay private outside the repository. No business-action helper.
import {execFileSync} from 'node:child_process';
import {appendFileSync, writeFileSync} from 'node:fs';
const phone='C:/Users/Joshua/rora-device-tools/android/phone.mjs';
const root='C:/Users/Joshua/.local/state/rora-device/evidence/verse-b6s2-release-r2/';
const holder='android-managed VERSE-B6S2 android-mvr2a6fc-2aupf';
const run=args=>{let r;try{r=JSON.parse(execFileSync(process.execPath,[phone,...args],{encoding:'utf8',maxBuffer:16777216}));}catch(e){appendFileSync(root+'actions.jsonl',JSON.stringify({args,error:String(e.stdout||e.message)})+'\n');throw e;}appendFileSync(root+'actions.jsonl',JSON.stringify({args,...r})+'\n');if(!r.ok)throw Error(r.error);return r;};
const read=expr=>run(['web','eval',expr]).value;
const visible="e.getBoundingClientRect().height && getComputedStyle(e).visibility!=='hidden'";
const state=()=>read(`({route:location.pathname+location.search,text:(document.querySelector('.v-command-panel')||document.getElementById('root')).innerText,controls:[...document.querySelectorAll('button,input,textarea,select,a')].filter(e=>${visible}).map(e=>({tag:e.tagName,text:e.textContent?.trim().slice(0,150),aria:e.getAttribute('aria-label'),id:e.id,disabled:e.disabled,top:Math.round(e.getBoundingClientRect().top),bottom:Math.round(e.getBoundingClientRect().bottom)})),height:innerHeight,outer:scrollY,overflow:document.documentElement.scrollWidth>innerWidth})`);
const reveal=expr=>{for(let i=0;i<12;i++){const v=read(`(()=>{const e=(${expr}),r=e?.getBoundingClientRect();let a=e?.parentElement;while(a&&!getComputedStyle(a).overflowY.match(/auto|scroll/))a=a.parentElement;const c=a?.getBoundingClientRect(),hit=r&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {exists:!!e,onTop:hit&&(hit===e||e.contains(hit)),top:r?.top,bottom:r?.bottom,lo:Math.max(0,c?.top||0),hi:Math.min(innerHeight-70,c?.bottom||innerHeight),w:innerWidth,dpr:devicePixelRatio}})()`);if(!v.exists)throw Error('Missing target');if(v.top>=v.lo&&(v.top+v.bottom)/2<=v.hi&&v.onTop)return;const above=v.top<v.lo,start=above?v.lo+60:v.hi-100,dist=Math.min((v.hi-v.lo)*.55,Math.max(55,above?v.lo-v.top+25:v.bottom-v.hi+25));run(['swipe',String(Math.round(v.w*.5*v.dpr)),String(Math.round(start*v.dpr)),String(Math.round(v.w*.5*v.dpr)),String(Math.round((start+(above?dist:-dist))*v.dpr)),'--ms','450','--as',holder]);}throw Error('Target not reachable');};
const tap=expr=>{reveal(expr);const before=read(`({route:location.pathname,label:(${expr})?.getAttribute('aria-label'),text:(${expr})?.textContent?.trim()})`);if(/^(Save|Send|Join|Request|Follow|Like|Favourite|Report|Block|Upload|Invite|Remove|Restore|Delete|Leave)$/i.test(before.text||before.label||''))throw Error('Business action refused');return run(['web','tap',expr,'--as',holder]);};
const [cmd,...args]=process.argv.slice(2),value=args.join(' ');let result;
if(cmd==='state')result=state();
else if(cmd==='page'){
 const [label,name]=value.split('|');tap(`[...document.querySelectorAll('.v-command-panel-section-btn')].find(e=>e.textContent.trim()===${JSON.stringify(label)})`);
 await new Promise(resolve=>setTimeout(resolve,1800));result=state();writeFileSync(root+name+'.json',JSON.stringify(result,null,2));run(['shot',root+name+'.png']);
 result={route:result.route,text:result.text,overflow:result.overflow};run(['key','BACK','--as',holder]);
}
else if(cmd==='read')result=read(value);
else if(cmd==='aria')result=tap(`[...document.querySelectorAll('button,a')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(value)}&&${visible})`);
else if(cmd==='button')result=tap(`[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(value)}&&${visible})`);
else if(cmd==='tap')result=tap(value);
else if(cmd==='back')result=run(['key','BACK','--as',holder]);
else if(cmd==='capture'){result=state();writeFileSync(root+value+'.json',JSON.stringify(result,null,2));run(['shot',root+value+'.png']);result={file:root+value+'.png',route:result.route};}
else throw Error('Unknown command');
process.stdout.write(JSON.stringify(result,null,2)+'\n');
