// Native A16 evidence runner. Synthetic fixture only; no saves or submissions.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { commandContainment } from '../../../../../../rora-frontend/tests/fixtures/verse-b6-containment.mjs';
import { commandTextContrast } from '../../../../../../rora-frontend/tests/fixtures/verse-b6-contrast.mjs';
const dir = fileURLToPath(new URL('.', import.meta.url));
const holder = 'android-mvi2ejh7-j4jd6';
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

setScale('100');
const name=version==='V2'?(palette==='night'?'Night Margins':'Daylight Letters'):`${palette==='night'?'Night':'Daylight'} ${version}`;
await tap(`(() => {let e=document.querySelector('.main-verses-mobile-stage button[aria-label="Open details for ${name}"]');while(e){const b=[...e.querySelectorAll('button')].filter(x=>x.innerText==='Enter');if(b.length===1)return b[0];e=e.parentElement;}return null;})()`);
await pause(450);
await tap(byLabel('Open Verse menu'));
if(read(`!![...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')`))await tap(`[...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')`);
await tap(`document.querySelector('[data-role="command-panel-input"]')`);
run(['text',version==='unbound'?'Customize design':'Design Studio','--as',holder]);run(['key','BACK','--as',holder]);await pause(250);
await tap(`document.querySelector('[data-command-id="${version==='unbound'?'reader:design':'design:studio'}"]')`);await pause(800);
setScale(scale);await pause(200);
const results=[];
async function capture(name,selector=version==='unbound'?'.rd-design-page':'.rd-studio-page') {
 const value=read(`(() => {const root=document.querySelector(${JSON.stringify(selector)});if(!root)throw new Error('No capture root');const frame=root.getBoundingClientRect();const rows=[...root.querySelectorAll('h1,h2,h3,button,input,select,textarea')].filter(e=>e.getBoundingClientRect().width>1&&!e.closest('.dsx-specbox')).map(e=>({label:e.innerText||e.getAttribute('aria-label')||e.tagName,rect:e.getBoundingClientRect().toJSON()}));const a=document.activeElement;const contrast=(${commandTextContrast.toString()})(root);contrast.failures=contrast.failures.filter(r=>!r.disabled&&!r.chain.some(c=>/dsx-specbox|dsx-sr/.test(c.class)));return {route:location.href,outer:scrollY,viewport:{width:innerWidth,height:innerHeight,keyboardCover:parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rora-keyboard-cover'))||0,visible:Math.min(visualViewport.height,innerHeight-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rora-keyboard-cover'))||0)),scale:visualViewport.scale},frame:frame.toJSON(),focused:a?.tagName,field:a?.getBoundingClientRect().toJSON(),header:[...root.querySelectorAll('.dsx-head button,.dsx-verse-name')].map(e=>({label:e.textContent||e.getAttribute('aria-label'),rect:e.getBoundingClientRect().toJSON(),frame:e.closest('.dsx-head').getBoundingClientRect().toJSON()})),legacy:(() => {const sheet=root.querySelector('.v-sheet');if(!sheet)return null;const box=e=>e.getBoundingClientRect().toJSON(),close=sheet.querySelector('.v-sheet-close'),range=document.createRange();range.selectNodeContents(close);return {panel:box(sheet.parentElement),sheet:box(sheet),header:box(sheet.querySelector('.v-sheet-head')),close:box(close),glyph:range.getBoundingClientRect().toJSON(),safeBottom:parseFloat(getComputedStyle(root).paddingBottom)}})(),rows,failures:rows.filter(x=>x.rect.left<frame.left-1||x.rect.right>frame.right+1),contrast};})()`);
 writeFileSync(dir+`${version}-${palette}-${scale}-${name}.json`,JSON.stringify(value,null,2));run(['shot',dir+`${version}-${palette}-${scale}-${name}.png`]);results.push({name,...value});process.stdout.write(JSON.stringify({name,version,palette,scale,outer:value.outer,failures:value.failures,contrast:value.contrast.failures.map(r=>({text:r.text,ratio:r.ratio})),fieldBottom:value.field?.bottom,visible:value.viewport.visible})+'\n');
}
if(version==='unbound') {
 await tap(`[...document.querySelectorAll('button')].find(e=>e.innerText==='Custom')`);await capture('editor');
 await tap(`document.querySelector('[data-role="design-accent"]')`);await pause(500);await capture('keyboard');run(['key','BACK','--as',holder]);await pause(300);
 // The isolated adapter refuses every write; this never reaches production.
 await tap(`document.querySelector('[data-role="sheet-submit"]')`);await pause(550);
 if(read(`!!document.querySelector('.rora-service-dialog')`)) {await tap(`[...document.querySelectorAll('.rora-service-dialog button')].find(e=>e.innerText==='Close')`);await pause(400);}
 await capture('failed-save');
 if(read(`!!document.querySelector('[data-role="sheet-success"]')`))throw new Error('Refused fixture write claimed success');
 await tap(`document.querySelector('.v-sheet-close')`);
} else {
 await capture('preview');
 for(const section of version==='V2'?['reader_shell','top_mast','archive_identity','works','featured_work','topic_rail','curator_card','discussion']:['top_mast']){
  await tap(byLabel('Open design map'));await pause(250);await tap(`document.querySelector('button[data-section="${section}"]')`);await pause(250);
  await tap(`[...document.querySelectorAll('[role="tab"]')].find(e=>e.innerText==='Edit')`);await pause(450);await capture(section);
  if(section==='top_mast'){
    await tap(`document.querySelector('.dsx-prop[data-property="mastBackground"] .stc-hex input')`);await pause(600);await capture('keyboard');run(['key','BACK','--as',holder]);await pause(300);
  }
 }
 await tap(byLabel('Close Design Studio'));
}
await pause(300);setScale('restore');await tap(`document.querySelector('.rd-chrome .rd-phone-exit')`);await pause(400);
writeFileSync(dir+`${version}-${palette}-${scale}-receipt.json`,JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),fixtureSha256:createHash('sha256').update(readFileSync('C:/rw/main-b4/output/b6-unit-b-fixture.apk')).digest('hex'),results,finish:inspect()},null,2));
if(results.some(r=>r.failures.length||r.outer||r.contrast.failures.length||(r.legacy&&(Math.abs(r.legacy.sheet.bottom-r.frame.bottom+r.legacy.safeBottom)>1||r.legacy.glyph.top<r.legacy.close.top-1||r.legacy.glyph.bottom>r.legacy.close.bottom+1))||r.header.some(h=>h.rect.height&&(h.rect.top<h.frame.top-1||h.rect.bottom>h.frame.bottom+1))||(/keyboard/.test(r.name)&&r.field.bottom>r.viewport.visible+2)))process.exitCode=1;
