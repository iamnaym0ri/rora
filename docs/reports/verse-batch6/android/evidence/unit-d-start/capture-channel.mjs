// Native A16 evidence runner. Synthetic fixture only; no saves or submissions.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { commandTextContrast } from '../../../../../../rora-frontend/tests/fixtures/verse-b6-contrast.mjs';
const dir = fileURLToPath(new URL('.', import.meta.url));
const holder = 'android-mvhiae1v-ntv6a';
const phone = 'C:/rw/main-b4/output/b6-fixture-phone.mjs';
const [layout, palette] = process.argv.slice(2);const scale='matrix';

if (!['switchboard','stage_forward_rail','community_map'].includes(layout) || !['foundry','porcelain'].includes(palette)) throw new Error('layout/palette required');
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
let channelOrigin=null;
async function tap(expression, activate=true) {
  for (let attempt = 0; attempt < 24; attempt++) {
    inspect(); // fresh screen before each native target/gesture
    const geometry = read(`(() => {const e=${expression};if(!e)return null;const r=e.getBoundingClientRect();let p=e.parentElement;while(p&&!(p.scrollHeight>p.clientHeight+2&&/auto|scroll/.test(getComputedStyle(p).overflowY)))p=p.parentElement;const s=p?.getBoundingClientRect();const top=Math.max(140,s?.top||0);let bottom=Math.min(innerHeight-48,s?.bottom||innerHeight);while(p&&bottom>top+80&&!p.contains(document.elementFromPoint(innerWidth*.65,bottom-20)))bottom-=20;const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {onTop:!!hit&&(e===hit||e.contains(hit)),rect:r.toJSON(),top,bottom,scrolls:!!p,dpr:devicePixelRatio,width:innerWidth};})()`);
    if (!geometry || !geometry.rect.height) throw new Error('Target missing: ' + expression);
    const center = (geometry.rect.top + geometry.rect.bottom) / 2;
    if (geometry.onTop && center > 0 && center < geometry.bottom) {
      if(expression.includes('ch-phone-channel')&&activate) channelOrigin=read(`({scroll:document.querySelector('.ch-phone-floor').scrollTop,channel:(${expression}).textContent,room:(${expression}).closest('.ch-phone-room')?.querySelector('h2')?.textContent})`);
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
function setScale(value) {
  const result = JSON.parse(execFileSync(process.execPath, [dir + 'fixture-text-scale.mjs', value], { encoding: 'utf8' }));
  writeFileSync(dir + `${layout}-${palette}-${scale}-scale-${value}.json`, JSON.stringify(result, null, 2) + '\n');
}


const results=[];
async function capture(name) {
 const value=read(`(() => {const root=document.querySelector('.ch-phone');const frame=root.getBoundingClientRect();const rows=[...root.querySelectorAll('h1,h2,button,input,textarea')].filter(e=>e.getBoundingClientRect().width>1&&!e.closest('[inert]')).map(e=>({label:e.innerText||e.getAttribute('aria-label')||e.tagName,rect:e.getBoundingClientRect().toJSON(),nav:!!e.closest('.ch-phone-room-tabs,.ch-phone-context-nav')}));const a=document.activeElement;const cover=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rora-keyboard-cover'))||0;return {route:location.href,outer:scrollY,viewport:{width:innerWidth,height:innerHeight,visible:Math.min(visualViewport.height,innerHeight-cover),scale:visualViewport.scale},frame:frame.toJSON(),focused:a?.tagName,field:a?.getBoundingClientRect().toJSON(),send:root.querySelector('.sbw-composer-send')?.getBoundingClientRect().toJSON(),floor:root.querySelector('.ch-phone-floor')?.scrollTop,rows,failures:rows.filter(x=>!x.nav&&(x.rect.left<frame.left-1||x.rect.right>frame.right+1)),contrast:(${commandTextContrast.toString()})(root)};})()`);
 writeFileSync(dir+`${layout}-${palette}-${name}.json`,JSON.stringify(value,null,2));run(['shot',dir+`${layout}-${palette}-${name}.png`]);results.push({name,...value});process.stdout.write(JSON.stringify({name,layout,palette,outer:value.outer,failures:value.failures,contrast:value.contrast.failures.filter(r=>!r.disabled).map(r=>({text:r.text,ratio:r.ratio})),fieldBottom:value.field?.bottom,send:value.send?.bottom,visible:value.viewport.visible})+'\n');
}
setScale('100');
const title=(palette==='foundry'?'Kiln Assembly':'Open Bench')+(layout==='switchboard'?'':layout==='community_map'?' Terraces':' Rail');
if(!read(`location.pathname`).includes('/verse/')) await tap(`[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')===${JSON.stringify('Open details for ')}+${JSON.stringify(title)})?.closest('article')?.querySelector('.main-verses-mobile-enter')`);
await pause(700);
if(read(`document.querySelector('.ch-phone')?.dataset.phoneLayout`)!==layout || read(`document.querySelector('.ch-phone-title')?.textContent`)!==(palette==='foundry'?'Kiln Assembly':'Open Bench')) throw new Error('Unexpected fixture');
if(read(`document.querySelector('.ch-phone')?.dataset.phoneView`)==='channel') await tap(byLabel('Back'));
await pause(400);
await capture('floor-100');setScale('200');await pause(250);await capture('floor-200');
await tap(byLabel('Search channels'));await tap(`document.querySelector('.ch-phone-search input')`);await pause(500);await capture('search-200-keyboard');run(['key','BACK','--as',holder]);await pause(350);await tap(byLabel('Close search'));
setScale('100');await tap(`document.querySelectorAll('.ch-phone-channel')[${layout==='community_map'?9:1}]`);await pause(750);
for(const size of ['100','200']){
 setScale(size);await pause(250);await capture(`conversation-${size}`);
 await tap(`document.querySelector('.sbw-composer-input')`);await pause(500);await capture(`composer-${size}-keyboard`);
 run(['key','BACK','--as',holder]);await pause(350);
}
await tap(`[...document.querySelectorAll('.ch-phone-context-nav button')].find(e=>e.innerText==='People')`);await pause(500);await capture('people-200');
run(['key','BACK','--as',holder]);await pause(400);
setScale('100');run(['key','BACK','--as',holder]);await pause(400);await capture('floor-return-100');
await tap(byLabel('Open exit menu'));await pause(400);setScale('100');
// Existing shared handler deliberately opens the old panel. Direct root exit
// is a named post-Unit-C dependency; use its actual Exit Verse control to clean up.
run(['key','BACK','--as',holder]);await pause(350);
await tap(byLabel('Exit Verse'));await pause(500);setScale('restore');
writeFileSync(dir+`${layout}-${palette}-receipt.json`,JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),fixtureSha256:createHash('sha256').update(readFileSync('C:/rw/main-b4/output/b6-unit-b-fixture.apk')).digest('hex'),channelOrigin,results,finish:inspect()},null,2));
if(results.some(r=>r.failures.length||r.outer||(/keyboard/.test(r.name)&&(r.field.bottom>r.viewport.visible+2||r.send?.bottom>r.viewport.visible+2))) || Math.abs(results.find(r=>r.name==='floor-return-100').floor-channelOrigin.scroll)>1)process.exitCode=1;

