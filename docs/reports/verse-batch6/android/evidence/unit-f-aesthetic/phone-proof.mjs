// Native-only actions; WebView inspection is read-only. Real screenshots stay private.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
const phone = 'C:/Users/Joshua/rora-device-tools/android/phone.mjs';
const holder = 'android-mvj76yl9-c2cmq';
const call = (...args) => {
  const result = JSON.parse(execFileSync(process.execPath, [phone, ...args], { encoding: 'utf8' }));
  appendFileSync(`${dir}/native-actions.jsonl`, JSON.stringify({ args, ...result }) + '\n');
  if (!result.ok) throw new Error('Phone guard refused action; inspect before continuing');
  return result;
};
const geometry = `(()=>{
 const root=document.querySelector('.rora-verse-runtime');
 const shell=document.querySelector('[data-role="phone-shell"]');
 const bar=document.querySelector('[data-role="tabbar"]');
 const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom}};
 return {route:location.pathname,outerY:scrollY,viewport:{height:visualViewport.height,top:visualViewport.offsetTop,scale:visualViewport.scale},
 nativeCover:window.__roraKeyboardCover,inset:root?getComputedStyle(root).getPropertyValue('--mobile-keyboard-inset'):null,
 shell:shell?{...shell.dataset}:null,bar:bar?{hidden:bar.dataset.hidden,inert:bar.inert,opacity:getComputedStyle(bar).opacity,rect:rect(bar)}:null,
 focus:document.activeElement?.tagName,inputs:[...document.querySelectorAll('input,textarea')].filter(e=>e.getBoundingClientRect().height).map(e=>({label:e.getAttribute('aria-label'),placeholder:e.placeholder,length:e.value.length,rect:rect(e)})),
 buttons:[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().height).map(e=>({label:e.getAttribute('aria-label'),tab:e.dataset.tab,disabled:e.disabled,rect:rect(e)}))};
})()`;
const [mode, arg] = process.argv.slice(2);
if (mode === 'capture') {
  const record = call('web', 'eval', geometry);
  const status = call('status');
  mkdirSync('C:/rw/main-b4/output/b6-aesthetic-native', { recursive: true });
  const path = `C:/rw/main-b4/output/b6-aesthetic-native/${arg}.png`;
  call('shot', path);
  const sha256 = createHash('sha256').update(readFileSync(path)).digest('hex');
  const receipt = { ...record, screen:status.screen, screenshot:{ path,sha256 } };
  writeFileSync(`${dir}/${arg}.json`, JSON.stringify(receipt,null,2)+'\n');
  process.stdout.write(JSON.stringify(receipt));
} else if (mode === 'tap') {
  // Re-read current screen and then locate afresh in the guarded native tool.
  call('web', 'eval', geometry);
  process.stdout.write(JSON.stringify(call('web', 'tap', arg, '--as', holder)));
} else if (mode === 'key') {
  process.stdout.write(JSON.stringify(call('key', arg, '--as', holder)));
} else throw new Error('Expected capture/tap/key');
