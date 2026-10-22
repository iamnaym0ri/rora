// Native A16 evidence runner. Synthetic fixture only; no saves or submissions.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { commandContainment } from '../../../../../../rora-frontend/tests/fixtures/verse-b6-containment.mjs';
import { commandTextContrast } from '../../../../../../rora-frontend/tests/fixtures/verse-b6-contrast.mjs';
const dir = fileURLToPath(new URL('.', import.meta.url));
const holder = 'android-mvifhchi-empic';
const phone = 'C:/rw/main-b4/output/b6-fixture-phone.mjs';
const [layout, palette] = process.argv.slice(2); const scale='tasks';
if(layout!=='switchboard'||palette!=='foundry')throw Error('Bounded checkpoint: first Hub only; Reader palette correction takes priority');

if (!['foundry', 'porcelain'].includes(palette) || !['switchboard','stage_forward_rail','community_map'].includes(layout)) throw new Error('palette and scale required');
const lock = JSON.parse(readFileSync('C:/Users/Joshua/.local/state/rora-device/android.lock.json'));
if (lock.holder !== holder || Date.parse(lock.expires_at) <= Date.now()) throw new Error('Exclusive lock required');
appendFileSync(dir + 'phone-events.jsonl', JSON.stringify({ evidence: 'source-binding', at: new Date().toISOString(), palette, scale, source: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), fixtureSha256: createHash('sha256').update(readFileSync('C:/rw/main-b4/output/b6-unit-b-fixture.apk')).digest('hex') }) + '\n');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
function run(args) {
  const result = JSON.parse(execFileSync(process.execPath, [phone, ...args], { encoding: 'utf8', timeout: 35000, maxBuffer: 16 * 1024 * 1024 }));
  appendFileSync(dir + 'phone-events.jsonl', JSON.stringify(result) + '\n');
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result;
}
const read = expression => JSON.parse(run(['web', 'eval', `JSON.stringify(${expression})`]).value);
const inspect = () => read(`({origin:location.origin,route:location.pathname,focus:document.activeElement?.tagName,buttons:[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().height).map(e=>({text:e.innerText,label:e.getAttribute('aria-label'),section:e.dataset.section,rect:e.getBoundingClientRect().toJSON()})),outer:scrollY})`);
if (inspect().origin !== 'https://b6-reader-fixture.local') throw new Error('Isolated fixture required');
let lastWorkListPosition=null;
async function tap(expression, activate=true) {
  for (let attempt = 0; attempt < 24; attempt++) {
    inspect(); // fresh screen before each native target/gesture
    const geometry = read(`(() => {const e=${expression};if(!e)return null;const r=e.getBoundingClientRect();let p=e.parentElement;while(p&&!(p.scrollHeight>p.clientHeight+2&&/auto|scroll/.test(getComputedStyle(p).overflowY)))p=p.parentElement;const s=p?.getBoundingClientRect();const top=Math.max(140,s?.top||0);let bottom=Math.min(innerHeight-48,s?.bottom||innerHeight);while(p&&bottom>top+80&&!p.contains(document.elementFromPoint(innerWidth*.65,bottom-20)))bottom-=20;const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {onTop:!!hit&&(e===hit||e.contains(hit)),rect:r.toJSON(),top,bottom,scrolls:!!p,dpr:devicePixelRatio,width:innerWidth};})()`);
    if (!geometry || !geometry.rect.height) throw new Error('Target missing: ' + expression);
    const center = (geometry.rect.top + geometry.rect.bottom) / 2;
    if (geometry.onTop && center > 0 && center < geometry.bottom) {
      if(expression.includes('rd-work-open'))lastWorkListPosition=read(`document.querySelector('.rd-reader-phone .rd-scroll').scrollTop`);
      if(activate)run(['web', 'tap', expression, '--as', holder]);
      await pause(220);
      return;
    }
    const down = center > (geometry.top + geometry.bottom) / 2;
    const x = Math.round(geometry.width * .65 * geometry.dpr);
    const low = Math.round((geometry.bottom - 20) * geometry.dpr);
    const high = Math.round(Math.max(geometry.top + 20, geometry.bottom - 180) * geometry.dpr);
    run(['swipe', String(x), String(down ? low : high), String(x), String(down ? high : low), '--ms', '350', '--as', holder]);
    await pause(180);
  }
  throw new Error('Target not reached: ' + expression);
}
const byLabel = label => `document.querySelector('button[aria-label=${JSON.stringify(label)}]')`;
const bySection = section => `document.querySelector('.v-command-panel-section-btn[data-section="${section}"]')`;
function setScale(value) {
  const result = JSON.parse(execFileSync(process.execPath, [dir + 'fixture-text-scale.mjs', value], { encoding: 'utf8' }));
  writeFileSync(dir + `${layout}-${palette}-${scale}-scale-${value}.json`, JSON.stringify(result, null, 2) + '\n');
}



const results=[];
const title=(palette==='foundry'?'Kiln Assembly':'Open Bench')+(layout==='switchboard'?'':layout==='community_map'?' Terraces':' Rail');
const enter=`[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')===${JSON.stringify('Open details for '+title)})?.closest('article')?.querySelector('.main-verses-mobile-enter')`;
setScale('100');await tap(enter,false);
const origin=read(`({route:location.pathname+location.search,scroll:document.querySelector('.main-verses-mobile-stage').scrollTop})`);
await tap(enter);await pause(700);
await tap(byLabel('Open Verse menu'));
if(read(`!![...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')`))await tap(`[...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')`);
async function capture(name,selector='.rd-command-page') {
 const value=read(`(() => {const root=document.querySelector(${JSON.stringify(selector)}),frame=root.getBoundingClientRect(),field=document.activeElement,cover=Number(window.__roraKeyboardCover)||0,visible=innerHeight-cover;const rows=[...root.querySelectorAll('h1,h2,h3,h4,p,button,input,textarea,select')].filter(e=>e.getBoundingClientRect().height&&!e.closest('[inert]')).map(e=>({label:e.getAttribute('aria-label')||e.innerText,box:e.getBoundingClientRect().toJSON()}));return {frame:frame.toJSON(),rows,overflow:rows.filter(x=>x.box.left<frame.left-1||x.box.right>frame.right+1),outer:scrollY,scale:visualViewport.scale,cover,visible,focused:field.tagName,field:field.getBoundingClientRect().toJSON(),inert:!!root.querySelector('[inert]'),text:root.innerText};})()`);
 writeFileSync(dir+`D-${layout}-${palette}-${name}.json`,JSON.stringify(value,null,2));run(['shot',dir+`D-${layout}-${palette}-${name}.png`]);results.push({name,...value});
 process.stdout.write(JSON.stringify({name,layout,palette,overflow:value.overflow,outer:value.outer,cover:value.cover,fieldBottom:value.field.bottom,visible:value.visible})+'\n');
}
await capture('menu-100');
for(const size of ['100','200']){setScale(size);await tap(`document.querySelector('[data-role="command-panel-input"]')`);await pause(1000);await capture('search-'+size+'-keyboard');run(['key','BACK','--as',holder]);await pause(500);}
setScale('100');await tap(`document.querySelector('[data-role="command-panel-input"]')`);run(['text','access','--as',holder]);await pause(1000);run(['key','BACK','--as',holder]);await pause(500);await tap(`document.querySelector('[data-command-id="owner:access-requests"]')`);await pause(500);
await capture('access-100');setScale('200');await pause(200);await capture('access-200');
if(!read(`document.querySelector('[data-role="channel-access-page"]').innerText`).includes('Lena in this Verse'))throw Error('Access names absent');
run(['key','BACK','--as',holder]);await pause(350);setScale('100');
// Access returns to the same Menu index, then choose moderation.
await tap(bySection('moderation'));await pause(600);
await capture('reports-100');
await tap(byLabel('Review report 17'));
for(const size of ['100','200']){
 setScale(size);await tap(`document.querySelector('textarea[aria-label="Report decision note"]')`);await pause(1000);await capture('note-'+size+'-keyboard');
 run(['key','BACK','--as',holder]);await pause(500);
}
await tap(byLabel('Cancel report decision'));await pause(250);run(['key','BACK','--as',holder]);await pause(350);
setScale('100');
if(palette==='porcelain')await tap(byLabel('Exit Verse'));
else {run(['key','BACK','--as',holder]);await pause(350);await tap(`document.querySelector('.ch-phone-chrome button[aria-label="Exit Verse"]')`);}
await pause(600);setScale('restore');
const finish=read(`({route:location.pathname+location.search,scroll:document.querySelector('.main-verses-mobile-stage')?.scrollTop,outer:scrollY})`);
writeFileSync(dir+`D-${layout}-${palette}-receipt.json`,JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),fixtureSha256:createHash('sha256').update(readFileSync('C:/rw/main-b4/output/b6-unit-b-fixture.apk')).digest('hex'),origin,finish,results},null,2));
if(results.some(r=>r.overflow.length||r.outer||(/keyboard/.test(r.name)&&(r.cover<100||r.field.bottom>r.visible+2||(/note/.test(r.name)&&!r.inert))))||finish.route!==origin.route||Math.abs(finish.scroll-origin.scroll)>1)process.exitCode=1;
