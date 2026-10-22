// Native A16 evidence runner. Synthetic fixture only; no saves or submissions.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { commandContainment } from '../../../../../../rora-frontend/tests/fixtures/verse-b6-containment.mjs';
import { commandTextContrast } from '../../../../../../rora-frontend/tests/fixtures/verse-b6-contrast.mjs';
const dir = fileURLToPath(new URL('.', import.meta.url));
const holder = 'android-mvhzktcu-s6g6f';
const phone = 'C:/rw/main-b4/output/b6-fixture-phone.mjs';
const [palette, scale, layout] = process.argv.slice(2);

if (!['night', 'daylight'].includes(palette) || !['100', '200'].includes(scale)) throw new Error('palette and scale required');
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
    const down = center > geometry.bottom;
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
for(let i=0;i<4&&inspect().route.startsWith('/verse/');i++){await tap(`document.querySelector('.rd-chrome .rd-phone-exit')`);await pause(300);}
setScale('100');
const name = `${palette === 'night' ? 'Night' : 'Daylight'} ${layout === 'reading_room' ? 'Rooms' : 'Edition'}`;
await tap(`(() => {let e=document.querySelector('.main-verses-mobile-stage button[aria-label="Open details for ${name}"]');while(e){const b=[...e.querySelectorAll('button')].filter(x=>x.innerText==='Enter');if(b.length===1)return b[0];e=e.parentElement;}return null;})()`);
await pause(500);
if(read(`!![...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')`))await tap(`[...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')`);
setScale(scale);await pause(200);
const results=[]; let shelfBefore=null; let shelfAfter=null;
async function capture(name, selector='.rd-reader-phone') {
 const value=read(`(() => {const root=document.querySelector(${JSON.stringify(selector)});if(!root)throw new Error('Missing capture root');const parent=root.getBoundingClientRect();const rows=[...root.querySelectorAll('h1,h2,h3,button,input,textarea')].filter(e=>e.getBoundingClientRect().height).map(e=>({text:e.innerText||e.getAttribute('aria-label')||e.tagName,rect:e.getBoundingClientRect().toJSON()}));const a=document.activeElement;return {route:location.href,outer:scrollY,viewport:{width:innerWidth,height:innerHeight,visible:Math.min(visualViewport.height,innerHeight-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rora-keyboard-cover'))||0)),keyboardCover:parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rora-keyboard-cover'))||0},frame:parent.toJSON(),scroll:document.querySelector('.rd-reader-phone .rd-scroll')?.scrollTop,focused:a?.tagName,field:a?.getBoundingClientRect().toJSON(),rows,failures:rows.filter(x=>x.rect.left<parent.left-1||x.rect.right>parent.right+1),contrast:(${commandTextContrast.toString()})(root)};})()`);
 writeFileSync(dir+`polish-${layout}-${palette}-${scale}-${name}.json`,JSON.stringify(value,null,2));run(['shot',dir+`polish-${layout}-${palette}-${scale}-${name}.png`]);results.push({name,...value});process.stdout.write(JSON.stringify({name,layout,palette,scale,outer:value.outer,failures:value.failures,contrastFailures:value.contrast.failures.map(r=>({text:r.text,ratio:r.ratio}))})+'\n');
}
await capture('home');
await tap(`document.querySelectorAll('.rd-room-number')[2]`,false);await capture('ordinals');
const ordinals=read(`([...document.querySelectorAll('.rd-room-number')].map(e=>({text:e.innerText,height:e.getBoundingClientRect().height,lineHeight:parseFloat(getComputedStyle(e).lineHeight),right:e.getBoundingClientRect().right,labelLeft:e.nextElementSibling.getBoundingClientRect().left})))`);
if(ordinals.some(r=>r.height>r.lineHeight+1||r.right>=r.labelLeft))throw new Error('Ordinal did not stay on one line');
if(scale==='200') {
 await tap(byLabel('Open Verse menu'));await tap(bySection('resources'));
 await tap(`document.querySelector('[data-resource-id="res-file"]')`);await pause(300);
 await tap(`document.querySelector('[data-role="resource-open-file"]')`,false);await capture('resource-open','.rd-command-page');
 const open=read(`({label:document.querySelector('[data-role="resource-open-file"]').getAttribute('aria-label'),text:document.querySelector('[data-role="resource-open-file"]').innerText})`);
 if(open.label!=='Open file'||open.text)throw new Error('File utility is not labelled icon');
 await tap(byLabel('Edit resource'));await tap(byLabel('Save resource'),false);await capture('resource-edit','.rd-command-page');
 const save=read(`({label:document.querySelector('[data-role="resource-edit-save"]').getAttribute('aria-label'),text:document.querySelector('[data-role="resource-edit-save"]').innerText})`);
 if(save.label!=='Save resource'||save.text)throw new Error('Save utility is not labelled icon');
 await tap(byLabel('Cancel editing'));await tap(byLabel('Back to Verse menu'));await tap(`document.querySelector('.v-command-panel-index-exit')`);
} else await tap(`document.querySelector('.rd-chrome .rd-phone-exit')`);
setScale('restore');
writeFileSync(dir+`polish-${layout}-${palette}-${scale}-receipt.json`,JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),fixtureSha256:createHash('sha256').update(readFileSync('C:/rw/main-b4/output/b6-unit-b-fixture.apk')).digest('hex'),ordinals,results,finish:inspect()},null,2));
if(results.some(x=>x.failures.length||x.outer))process.exitCode=1;
