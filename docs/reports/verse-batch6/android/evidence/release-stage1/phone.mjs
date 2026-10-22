// Native input only. Read-only WebView inspection locates each fresh target.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
const holder = 'android-managed VERSE-B6 android-mvjtb2h0-oaua8';
const tool = 'C:/Users/Joshua/rora-device-tools/android/phone.mjs';
const call = (...args) => {
  const result = JSON.parse(execFileSync(process.execPath, [tool,...args], {encoding:'utf8'}));
  appendFileSync(dir+'/native-actions.jsonl', JSON.stringify({args,...result})+'\n');
  if (!result.ok) throw new Error('Device guard refused action');
  return result;
};
const geometry = `(()=>{const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};
return {route:location.pathname,outerY:scrollY,headings:[...document.querySelectorAll('h1,h2,h3')].filter(e=>e.getBoundingClientRect().height).map(e=>({text:e.textContent,rect:rect(e)})),
 buttons:[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().height).map(e=>({text:e.textContent,label:e.getAttribute('aria-label'),disabled:e.disabled,rect:rect(e)})),
 scrollers:[...document.querySelectorAll('*')].filter(e=>e.scrollHeight>e.clientHeight+5&&/auto|scroll/.test(getComputedStyle(e).overflowY)).map(e=>({class:e.className,top:e.scrollTop})),
 bodyClass:document.body.className,viewport:{width:innerWidth,height:innerHeight},keyboard:window.__roraKeyboardCover};})()`;
const [mode,arg] = process.argv.slice(2);
if(mode==='capture') {
  const g=call('web','eval',geometry);const status=call('status');
  const path='C:/rw/main-b4/output/b6-release-smoke/'+arg+'.png';mkdirSync('C:/rw/main-b4/output/b6-release-smoke',{recursive:true});
  call('shot',path);const sha256=createHash('sha256').update(readFileSync(path)).digest('hex');
  const receipt={...g,screen:status.screen,screenshot:{path,sha256}};
  writeFileSync(dir+'/'+arg+'.json',JSON.stringify(receipt,null,2)+'\n');
  process.stdout.write(JSON.stringify(receipt));
} else if(mode==='tap') {call('web','eval',geometry);process.stdout.write(JSON.stringify(call('web','tap',arg,'--as',holder)));
} else if(mode==='key') {process.stdout.write(JSON.stringify(call('key',arg,'--as',holder)));
} else if(mode==='inspect') {process.stdout.write(JSON.stringify(call('web','eval',geometry)));
} else if(mode==='swipe') {call('web','eval',geometry);process.stdout.write(JSON.stringify(call('swipe',...arg.split(','),'--as',holder)));
} else throw new Error('Unknown operation');
