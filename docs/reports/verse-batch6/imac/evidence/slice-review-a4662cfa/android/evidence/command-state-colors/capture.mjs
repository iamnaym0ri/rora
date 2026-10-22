// Native A16 evidence runner. Synthetic fixture only; no saves or submissions.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { commandContainment } from '../../../../../../rora-frontend/tests/fixtures/verse-b6-containment.mjs';
import { commandTextContrast } from '../../../../../../rora-frontend/tests/fixtures/verse-b6-contrast.mjs';
const dir = fileURLToPath(new URL('.', import.meta.url));
const holder = 'android-mvhw04hp-fx5fl';
const phone = 'C:/rw/main-b4/output/b6-fixture-phone.mjs';
const [palette, scale] = process.argv.slice(2);
const resume = process.argv[4] === 'resume';
if (!['night', 'daylight'].includes(palette) || !['100', '200'].includes(scale)) throw new Error('palette and scale required');
const lock = JSON.parse(readFileSync('C:/Users/Joshua/.local/state/rora-device/android.lock.json'));
if (lock.holder !== holder || Date.parse(lock.expires_at) <= Date.now()) throw new Error('Exclusive lock required');
appendFileSync(dir + 'phone-events.jsonl', JSON.stringify({ evidence: 'source-binding', at: new Date().toISOString(), palette, scale, source: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), fixtureSha256: createHash('sha256').update(readFileSync('C:/rw/main-b4/output/b6-unit-b-fixture.apk')).digest('hex') }) + '\n');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
function run(args) {
  const result = JSON.parse(execFileSync(process.execPath, [phone, ...args], { encoding: 'utf8', timeout: 35000 }));
  appendFileSync(dir + 'phone-events.jsonl', JSON.stringify(result) + '\n');
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result;
}
const read = expression => JSON.parse(run(['web', 'eval', `JSON.stringify(${expression})`]).value);
const inspect = () => read(`({origin:location.origin,route:location.pathname,focus:document.activeElement?.tagName,buttons:[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().height).map(e=>({text:e.innerText,label:e.getAttribute('aria-label'),section:e.dataset.section,rect:e.getBoundingClientRect().toJSON()})),outer:scrollY})`);
if (inspect().origin !== 'https://b6-reader-fixture.local') throw new Error('Isolated fixture required');
async function tap(expression) {
  for (let attempt = 0; attempt < 12; attempt++) {
    inspect(); // fresh screen before each native target/gesture
    const geometry = read(`(() => {const e=${expression};if(!e)return null;const r=e.getBoundingClientRect();let p=e.parentElement;while(p&&!(p.scrollHeight>p.clientHeight+2&&/auto|scroll/.test(getComputedStyle(p).overflowY)))p=p.parentElement;const s=p?.getBoundingClientRect();const top=Math.max(140,s?.top||0);let bottom=Math.min(innerHeight-48,s?.bottom||innerHeight);while(p&&bottom>top+80&&!p.contains(document.elementFromPoint(innerWidth*.65,bottom-20)))bottom-=20;return {rect:r.toJSON(),top,bottom,scrolls:!!p,dpr:devicePixelRatio,width:innerWidth};})()`);
    if (!geometry || !geometry.rect.height) throw new Error('Target missing: ' + expression);
    const center = (geometry.rect.top + geometry.rect.bottom) / 2;
    if (!geometry.scrolls && center > 0 && center < 130 || center >= geometry.top + 6 && center <= geometry.bottom - 6) {
      run(['web', 'tap', expression, '--as', holder]);
      await pause(220);
      return;
    }
    const down = center > geometry.bottom;
    const x = Math.round(geometry.width * .65 * geometry.dpr);
    const low = Math.round((geometry.bottom - 20) * geometry.dpr);
    const high = Math.round((geometry.top + 20) * geometry.dpr);
    run(['swipe', String(x), String(down ? low : high), String(x), String(down ? high : low), '--ms', '350', '--as', holder]);
    await pause(180);
  }
  throw new Error('Target not reached: ' + expression);
}
const byLabel = label => `document.querySelector('button[aria-label=${JSON.stringify(label)}]')`;
const bySection = section => `document.querySelector('.v-command-panel-section-btn[data-section="${section}"]')`;
function setScale(value) {
  const result = JSON.parse(execFileSync(process.execPath, [dir + 'fixture-text-scale.mjs', value], { encoding: 'utf8' }));
  writeFileSync(dir + `${palette}-${scale}-scale-${value}.json`, JSON.stringify(result, null, 2) + '\n');
}
if (!resume) {
setScale('100');
const name = palette === 'night' ? 'Night Margins' : 'Daylight Letters';
await tap(`(() => {let e=${byLabel('Open details for ' + name)};while(e){const buttons=[...e.querySelectorAll('button')].filter(b=>b.innerText==='Enter');if(buttons.length===1)return buttons[0];e=e.parentElement;}return null;})()`);
await pause(600);
await tap(`[...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')`);
setScale(scale);
await pause(200);
await tap(byLabel('Open Verse menu'));
await pause(500);
}
const sections = read(`[...document.querySelectorAll('.v-command-panel-section-btn[data-section]')].map(e=>e.dataset.section)`);
const results = [];
async function capture(name, selector) {
  const value = read(`(() => {const root=document.querySelector(${JSON.stringify(selector)});if(!root)throw new Error('Missing capture root');return {...(${commandContainment.toString()})(root),contrast:(${commandTextContrast.toString()})(root)};})()`);
  writeFileSync(dir + `${palette}-${scale}-${name}.json`, JSON.stringify(value, null, 2) + '\n');
  run(['shot', dir + `${palette}-${scale}-${name}.png`]);
  results.push({ name, ...value });
  process.stdout.write(JSON.stringify({ palette, scale, page: name, sampled: value.rows.length, failures: value.failures, contrastFailures:value.contrast.failures.map(r=>({text:r.text,ratio:r.ratio})), textRoles:value.contrast.rows.length }) + '\n');
}
if (!resume) {
await capture('index', '.rd-command-page .v-command-panel');
for (const section of sections) {
  await tap(bySection(section));
  await pause(450);
  await capture(section, '.rd-command-page .v-command-panel');
  await tap(byLabel('Back to Verse menu'));
}
} else {
 for(const name of ['index',...sections])results.push({name,...JSON.parse(readFileSync(dir+`${palette}-${scale}-${name}.json`,'utf8'))});
}
if (!read(`!!document.querySelector('[data-b6-state-samples]')`)) {
await tap(`document.querySelector('[data-b6-state-launcher]')`);
await pause(450);
await capture('state-samples', '[data-b6-state-samples]');
// Each state sample is brought into view by a native swipe. Capture the full
// specimen column in overlapping screens; no DOM scroll assignment.
for(let i=1;i<=12;i++) {
 const pos=read(`(() => {const e=document.querySelector('[data-b6-state-samples]');return {top:e.scrollTop,max:e.scrollHeight-e.clientHeight,rect:e.getBoundingClientRect().toJSON(),dpr:devicePixelRatio};})()`);
 if(pos.top>=pos.max-2)break;
 inspect();
 run(['swipe',String(Math.round(250*pos.dpr)),String(Math.round((pos.rect.bottom-24)*pos.dpr)),String(Math.round(250*pos.dpr)),String(Math.round((pos.rect.top+24)*pos.dpr)),'--ms','400','--as',holder]);
 await pause(180);
 run(['shot',dir+`${palette}-${scale}-states-scroll-${i}.png`]);
}
} else results.push({name:'state-samples',...JSON.parse(readFileSync(dir+`${palette}-${scale}-state-samples.json`,'utf8'))});
await tap(`[...document.querySelectorAll('button')].find(e=>e.textContent==='Close state samples')`);
await tap(bySection('recipe'));
await tap(`[...document.querySelectorAll('button')].find(e=>e.innerText.startsWith('Edit archive identity'))`);
await pause(450);
await capture('identity-editor', '.rd-note');
await tap(byLabel('Close Edit archive identity'));
setScale('restore');
await pause(200);
await tap(byLabel('Exit Verse to Rora'));
writeFileSync(dir + `${palette}-${scale}-sweep.json`, JSON.stringify({ palette, scale, sections, results }, null, 2) + '\n');
if (results.some(row => row.failures.length || row.contrast.failures.length || row.contrast.unsupported.length)) process.exitCode = 1;
