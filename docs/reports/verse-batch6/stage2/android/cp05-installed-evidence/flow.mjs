// Native fixture input only. Re-read geometry before every swipe and tap.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const step=fileURLToPath(new URL('device-step.mjs',import.meta.url));
export function run(kind,...args){return JSON.parse(execFileSync(process.execPath,[step,kind,...args],{encoding:'utf8'}));}
export function read(expr){return run('read',expr).value;}
export function tap(expr){
 let previous=null,stalled=0;
 for(let n=0;n<24;n++){
  const v=read(`(()=>{const e=${expr};if(!e)return null;const r=e.getBoundingClientRect(),m=document.querySelector('main'),b=m?.querySelector('.cp-prototype-body')?.getBoundingClientRect(),end=parseFloat(m?.style.getPropertyValue('--mobile-visible-height'))||innerHeight;return {top:r.top,bottom:r.bottom,height:r.height,dpr:devicePixelRatio,end,scrollTop:b?.top||160,width:innerWidth}})()`);
  if(!v)throw Error('Missing '+expr);
  stalled=previous===v.top?stalled+1:0;previous=v.top;
  if(stalled>2)throw Error('Native scroll did not reveal '+expr);
  if(v.height&&v.top>=36&&v.bottom<=v.end-28)return run('tap',expr);
  const y1=v.bottom>v.end-28?Math.min(v.end-65,700):Math.max(v.scrollTop+50,230),y2=v.bottom>v.end-28?Math.max(v.scrollTop+40,210):Math.min(v.end-70,650);
  run('swipe',String(Math.round(v.width*.75*v.dpr)),String(Math.round(y1*v.dpr)),String(Math.round(v.width*.75*v.dpr)),String(Math.round(y2*v.dpr)),'--ms','180');
 }
 throw Error('Target not reachable '+expr);
}
export const button=text=>tap(`[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(text)}&&e.getBoundingClientRect().height>0)`);
export const label=text=>tap(`[...document.querySelectorAll('label')].find(e=>e.textContent.trim().startsWith(${JSON.stringify(text)}))?.querySelector('input,textarea,select')`);
export function navigate(text){
 if(!read('document.querySelector(".cp-review-controls details").open'))tap('document.querySelector(".cp-review-controls summary")');
 tap(`[...document.querySelectorAll('.cp-review-controls a')].find(e=>e.textContent===${JSON.stringify(text)})`);
}
if(process.argv[2]==='nav')navigate(process.argv[3]);
else if(process.argv[2]==='button')button(process.argv[3]);
else if(process.argv[2]==='label')label(process.argv[3]);
else if(process.argv[2]==='aria')tap(`[...document.querySelectorAll('[aria-label]')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(process.argv[3])}&&e.getBoundingClientRect().height>0)`);
else if(process.argv[2]==='prefix')tap(`[...document.querySelectorAll('button')].find(e=>e.textContent.trim().startsWith(${JSON.stringify(process.argv[3])})&&e.getBoundingClientRect().height>0)`);
