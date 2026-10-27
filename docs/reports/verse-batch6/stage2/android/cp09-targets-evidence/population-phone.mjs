import {step,cap} from './flow.mjs';
import {writeFileSync,readFileSync,existsSync} from 'node:fs';
const file=new URL('population-native.json',import.meta.url);
const results=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[];
const labels=['Reader Reading Room','Reader Broadsheet','Reader Ink','Hub Switchboard','Hub Stage','Hub Map','Showcase Home Rail','Showcase Cabinet','Showcase Promenade',
 'Reader member','Hub member','Showcase member',...['Reader','Hub','Showcase'].flatMap(r=>['mod','visitor','no_analytics','resource_manager','partial_moderation','revoked'].map(t=>r+' '+t))];
for(const label of labels.slice(Number(process.argv[2]||0),Number(process.argv[3]||labels.length))){
 step('goto',label);
 const menu=step('read',"!![...document.querySelectorAll('[aria-label]')].find(e=>e.getAttribute('aria-label')==='Open Verse menu'&&e.getBoundingClientRect().height)").value;
 if(menu)step('aria','Open Verse menu');
 const name='population-'+label.replaceAll(' ','-');
 cap(name);
 results.push({label,menu,...step('read',"({route:location.pathname,query:location.search,layout:[...document.querySelectorAll('[data-showcase-layout],[data-phone-layout],[data-reader-layout],[data-channel-hub-layout]')].map(e=>({...e.dataset})),panel:document.querySelector('.v-command-panel')?.innerText,requests:window.__CP09_FULL__?.requests})").value});
 writeFileSync(file,JSON.stringify(results,null,2)+'\n');
}
