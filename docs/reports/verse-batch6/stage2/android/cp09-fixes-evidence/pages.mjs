// Native inputs only. Each helper freshly locates its target; stop on refusal.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const device=fileURLToPath(new URL('device.mjs',import.meta.url));
function run(...args){return JSON.parse(execFileSync(process.execPath,[device,...args],{encoding:'utf8'}));}
for(const page of ['Overview','Insights','Health','Activity','Members','Setup','About']){
 const selector=`[...document.querySelectorAll('.v-command-panel button')].find(e=>e.textContent.trim()===${JSON.stringify(page)})`;
 run('reveal',selector);run('edge',selector);
 const name=`larger-${page.toLowerCase()}`;
 const audit=run('audit',name+'-targets');run('shot',name);
 process.stdout.write(JSON.stringify({page,controls:audit.value.controls.length,below44:audit.value.below44.length,below48:audit.value.below48.length})+'\n');
 run('aria','Back to Command Panel');
}
