// Ordinary-origin navigation only; no real business writes or content captured.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const phone='C:/Users/Joshua/rora-device-tools/android/phone.mjs';
const holder='android-managed VERSE-B6S2 android-mvqhdkfl-cie7t';
const results=[];
function run(args){const result=JSON.parse(execFileSync(process.execPath,[phone,...args],{encoding:'utf8'}));if(!result.ok)throw new Error(JSON.stringify(result));results.push({args,...result});return result;}
const before=run(['web','eval',`({origin:location.origin,path:location.pathname,fixture:!!(window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__),menu:!![...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')==='Open menu')})`]);
if(before.value.origin!=='https://localhost'||before.value.fixture||before.value.path!=='/profile/mr.jj'||!before.value.menu)throw new Error('Unexpected ordinary boundary');
run(['web','tap',`[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')==='Open menu')`,'--as',holder]);
run(['web','eval',`({path:location.pathname,dialogs:[...document.querySelectorAll('[role=dialog]')].map(e=>({label:e.getAttribute('aria-label'),visible:e.getBoundingClientRect().height>0})),overflow:document.documentElement.scrollWidth>innerWidth})`]);
run(['key','BACK','--as',holder]);
run(['web','eval',`({path:location.pathname,dialogs:document.querySelectorAll('[role=dialog]').length,overflow:document.documentElement.scrollWidth>innerWidth})`]);
writeFileSync(new URL('ordinary-smoke.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
process.stdout.write(JSON.stringify(results)+'\n');
