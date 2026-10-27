import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const device=fileURLToPath(new URL('device.mjs',import.meta.url));
const step=(...args)=>JSON.parse(execFileSync(process.execPath,[device,...args],{encoding:'utf8'}));
const [label='reader-100',mode='pages']=process.argv.slice(2);
if(mode==='pages'){
  step('audit',label+'-index-targets');step('shot',label+'-index');
  for(const name of ['Overview','Insights','Activity','Resources','Content and identity','Members','Moderation','Design','Health','Setup','About']){
    const expr=`[...document.querySelectorAll('.v-command-panel button')].find(e=>e.textContent.trim()===${JSON.stringify(name)})`;
    if(!step('read',`!!(${expr})`).value){process.stdout.write(name+': not exposed\n');continue;}
    step('reveal',expr);step('tap',expr);
    step('audit',label+'-'+name.toLowerCase().replaceAll(' ','-')+'-targets');
    step('shot',label+'-'+name.toLowerCase().replaceAll(' ','-'));
    step('key','BACK');
    process.stdout.write(name+': captured\n');
  }
}
