// Isolated CP04 origin only; input is native, never DOM mutation.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
const base = new URL('.', import.meta.url);
const phone = 'C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp00-parity-evidence/fixture-phone.mjs';
const holder = 'android-managed VERSE-B6S2 android-mvpzqlnr-44tv8';
function run(args) {
  const result = JSON.parse(execFileSync(process.execPath, [phone, ...args], { encoding: 'utf8' }));
  appendFileSync(new URL('a16-actions.jsonl', base), JSON.stringify({ args, ...result }) + '\n');
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result;
}
const current = run(['web', 'eval', `({origin:location.origin,fixture:!!(window.__CP0607_FIXTURE__ || window.__CP05_FIXTURE__ || window.__CP04_FIXTURE__),heading:document.querySelector('.cp-task-heading')?.innerText,focused:document.activeElement?.getAttribute('aria-label'),requests:(window.__CP0607_FIXTURE__ || window.__CP05_FIXTURE__ || window.__CP04_FIXTURE__)?.requests.length,blocked:(window.__CP0607_FIXTURE__ || window.__CP05_FIXTURE__ || window.__CP04_FIXTURE__)?.blocked})`]);
if (current.value.origin !== 'https://b6-reader-fixture.local' || !current.value.fixture) throw new Error('Refuse: not isolated CP04');
const [kind, ...args] = process.argv.slice(2);
let result;
if (kind === 'reveal') {
 const expression = args.join(' ');
 for (let i=0;i<18;i++) {
  const sample = run(['web','eval', `(()=>{const e=(${expression}); const r=e?.getBoundingClientRect();return {exists:!!e,top:r?.top,bottom:r?.bottom,h:innerHeight,w:innerWidth}})()`]).value;
  if (!sample.exists) throw new Error('Reveal target missing');
  if(sample.top>=180 && sample.bottom<=sample.h-90) {result=sample;break;}
  const x=Math.round(1080*.45), from=Math.round((sample.top<180?.3:.78)*2340), to=Math.round((sample.top<180?.76:.28)*2340);
  run(['swipe',String(x),String(from),String(x),String(to),'--as',holder]);
 }
 if(!result) throw new Error('Reveal did not reach target');
}
else if (kind === 'tap') result = run(['web','tap',args.join(' '),'--as',holder]);
else if (['button','link','label'].includes(kind)) {
 const selector=kind==='button'?'button':kind==='link'?'a':'label';
 const expr=`[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>(e.innerText||e.textContent).trim().startsWith(${JSON.stringify(args.join(' '))}))${kind==='label'?"?.querySelector('input,textarea,select')":''}`;
 result=run(['web','tap',expr,'--as',holder]);
}
else if(kind==='state') result=run(['web','eval',`({text:document.querySelector('main')?.innerText,controls:[...document.querySelectorAll('button,input,textarea,select,summary')].map(e=>({tag:e.tagName,text:e.innerText||e.getAttribute('aria-label')||e.type,value:e.value,rect:{top:e.getBoundingClientRect().top,bottom:e.getBoundingClientRect().bottom}})),requests:(window.__CP0607_FIXTURE__ || window.__CP05_FIXTURE__ || window.__CP04_FIXTURE__).requests,operations:(window.__CP0607_FIXTURE__ || window.__CP05_FIXTURE__ || window.__CP04_FIXTURE__).operations(),overflow:document.documentElement.scrollWidth>innerWidth})`]);
else if (kind === 'read') result = run(['web','eval',args.join(' ')]);
else if (kind === 'shot') result = run(['shot',new URL(`${args[0]}.png`,base).pathname.replace(/^\//,'')]);
else if (['text','key','swipe','tapnode'].includes(kind)) result = run([kind,...args,'--as',holder]);
else throw new Error('Unknown step');
process.stdout.write(JSON.stringify(result));
