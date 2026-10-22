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
const [palette, scale, version] = process.argv.slice(2);const layout=version;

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


setScale('100');
const name=version==='V2'?(palette==='night'?'Night Margins':'Daylight Letters'):`${palette==='night'?'Night':'Daylight'} ${version}`;
await tap(`(() => {let e=document.querySelector('.main-verses-mobile-stage button[aria-label="Open details for ${name}"]');while(e){const b=[...e.querySelectorAll('button')].filter(x=>x.innerText==='Enter');if(b.length===1)return b[0];e=e.parentElement;}return null;})()`);
await pause(350);await tap(byLabel('Open Verse menu'));
if(read(`!![...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')`))await tap(`[...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')`);
await tap(`document.querySelector('[data-role="command-panel-input"]')`);
run(['text','Design Studio','--as',holder]);await pause(900);run(['key','BACK','--as',holder]);await pause(350);
await tap(`document.querySelector('[data-command-id="design:studio"]')`);await pause(600);
setScale(scale);await pause(200);
const results=[];
async function capture(name) {
 const popover=read(`(() => {const e=document.querySelector('.rd-studio-page .dsx-tools .dsx-pop');if(!e)return null;const r=e.getBoundingClientRect(),frame=e.closest('.rd-studio-page').getBoundingClientRect();return {box:r.toJSON(),frame:frame.toJSON(),outside:r.left<frame.left||r.right>frame.right||r.top<frame.top||r.bottom>frame.bottom};})()`);
 if(popover?.outside)throw new Error('Popover outside phone: '+JSON.stringify(popover));
 writeFileSync(dir+`${version}-${palette}-${scale}-${name}-popover.json`,JSON.stringify(popover,null,2));
 const value=read(`(() => {const root=document.querySelector('.rd-studio-page');const frame=root.getBoundingClientRect();const rows=[...root.querySelectorAll('.dsx-truth,.dsx-scope,.dsx-tools .dsx-tool,.dsx-head button')].filter(e=>e.getBoundingClientRect().height).map(e=>{const r=e.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(e);const text=range.getBoundingClientRect();return {label:e.textContent,box:r.toJSON(),text:text.toJSON(),width:e.clientWidth,scrollWidth:e.scrollWidth,outside:r.left<frame.left-1||r.right>frame.right+1,textOutside:!!e.textContent.trim()&&(text.left<r.left-1||text.right>r.right+1)}});const state=root.querySelectorAll('.dsx-tools .dsx-tool .cv')[1],range=document.createRange();range.selectNodeContents(state);return {origin:location.origin,route:location.pathname,outer:scrollY,scale:visualViewport.scale,textAdjust:document.documentElement.style.getPropertyValue('-webkit-text-size-adjust'),frame:frame.toJSON(),rows,scope:root.querySelector('.dsx-scope').textContent,stateLines:range.getClientRects().length,options:[...root.querySelectorAll('.dsx-pop [role="option"]')].map(e=>e.textContent),contrast:(() => {const parts=[...root.querySelectorAll('.dsx-tools,.dsx-tag')].map(e=>(${commandTextContrast.toString()})(e)),rows=parts.flatMap(c=>c.rows);return {rows,failures:rows.filter(r=>!r.disabled&&r.ratio<4.5),unsupported:parts.flatMap(c=>c.unsupported)};})()};})()`);
 writeFileSync(dir+`${version}-${palette}-${scale}-${name}.json`,JSON.stringify(value,null,2));run(['shot',dir+`${version}-${palette}-${scale}-${name}.png`]);results.push({name,...value});
 process.stdout.write(JSON.stringify({name,version,palette,scale,outer:value.outer,failures:value.rows.filter(r=>r.outside||r.textOutside||r.scrollWidth>r.width+1),stateLines:value.stateLines})+'\n');
}
await capture('preview');
for (const [i,label] of ['frame','state','view'].entries()) {
 await tap(`document.querySelectorAll('.dsx-tools .dsx-tool')[${i}]`);await pause(200);await capture(label);
 await tap(`document.querySelectorAll('.dsx-tools .dsx-tool')[${i}]`);await pause(180);
}
await tap(byLabel('Open design map'));await pause(250);await tap(`document.querySelector('button[data-section="top_mast"]')`);await pause(200);
await tap(byLabel('Close Design Studio'));await pause(250);setScale('restore');
await tap(`document.querySelector('.rd-chrome .rd-phone-exit')`);await pause(300);
writeFileSync(dir+`${version}-${palette}-${scale}-receipt.json`,JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),fixtureSha256:createHash('sha256').update(readFileSync('C:/rw/main-b4/output/b6-unit-b-fixture.apk')).digest('hex'),results,finish:inspect()},null,2));
if(results.some(r=>r.outer||r.contrast.failures.length||r.rows.some(b=>b.outside||b.textOutside||b.scrollWidth>b.width+1)||r.stateLines!==1||!r.scope.includes('Entire Verse')))process.exitCode=1;
