import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const run=(...args)=>JSON.parse(execFileSync(process.execPath,[new URL('phone-run.mjs',import.meta.url).pathname.replace(/^\/C:/,'C:'),...args],{encoding:'utf8'}));
const expected='[sweep-test] Android release 1 benign shapes 20261029.';
const before=run('web','eval',"({text:document.querySelector('textarea[aria-label=Message]')?.value,focused:document.activeElement?.getAttribute('aria-label')==='Message'})");
if(before.value?.text!==expected||!before.value.focused)throw Error('Not our test caption');
run('key','123');
// Native Backspace only, under the same exclusive phone lock.
execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P','shell','input','keyevent',...Array(expected.length).fill('67')]);
const after=run('web','eval',"({empty:document.querySelector('textarea[aria-label=Message]')?.value==='',images:document.querySelectorAll('.main-chat-compose img').length})");
const result={at:new Date().toISOString(),evidence:'native keyevent backspaces with js-inspection before/after',deletedCharacters:expected.length,...after.value};
writeFileSync(new URL('cleared-test-text.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
if(!result.empty)throw Error('Caption not empty');
run('key','BACK');
process.stdout.write(JSON.stringify(result)+'\n');
