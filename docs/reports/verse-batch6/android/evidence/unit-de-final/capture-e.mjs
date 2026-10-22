import {holder,pause,save,run,read,byLabel,key,tap,scale,textButton,capture,keyboard,enter,exit,command} from './matrix.mjs';
import { existsSync,readFileSync } from 'node:fs';
if(existsSync(new URL('./pause-after-case',import.meta.url))&&process.argv[2]!=='homeRail')throw Error('Safe Main pause for synthetic-media fixture upgrade');
if(!existsSync(new URL('./after-color-install.json',import.meta.url)))throw Error('Pause before Showcase for the scheduled colour/fixture build');
const [layout,palette,version='V2']=process.argv.slice(2),prefix=`E-${layout}-${palette}-${version}`;
const title=`${palette==='whiteCube'?'White Cube':'Moss Atelier'} ${layout} ${version}`;
const resume=process.argv.includes("--editor");
const origin=resume?JSON.parse(readFileSync(new URL(prefix+"-origin.json",import.meta.url))):await enter(title);save(prefix+"-origin",origin);
if(!resume){
for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-home-'+size,'.sw-phone');}
scale(100,prefix);
const work=`document.querySelectorAll('.sw-phone-piece')[1]`;await tap(work,false);
const listTop=read(`document.querySelector('[data-showcase-scroll-owner]').scrollTop`);await tap(work);await pause(400);
for(const size of [100,200]){
 scale(size,prefix);await capture(prefix+'-work-'+size,'.sw-phone');
 await keyboard(prefix+'-discussion-'+size,`document.querySelector('textarea[aria-label="Add to the discussion"]')`,'.sw-phone');
 await tap(`document.querySelector('[data-role=showcase-discussion] button[aria-label="Reply"]')`);
 await keyboard(prefix+'-reply-'+size,`document.querySelector('textarea[aria-label="Write a reply"]')`,'.sw-phone');
 await tap(`document.querySelector('button[aria-label="Cancel reply"]')`);
}
scale(100,prefix);await tap(byLabel('Manage work'));await capture(prefix+'-manage','[role=dialog]');await key('BACK');
await tap(`document.querySelector('.sw-phone-chrome button')`);await pause(350);
save(prefix+'-gallery-return',{listTop,restored:read(`document.querySelector('[data-showcase-scroll-owner]').scrollTop`)});
await command('showcase:new-work','Add a new work');}
await tap(textButton('Advanced details'));
for(const size of [100,200]){
 scale(size,prefix);await capture(prefix+'-editor-'+size,'.sw-compose');
 const fields=read(`[...document.querySelectorAll('.sw-compose input:not([type=file]):not([type=checkbox]),.sw-compose textarea')].map(e=>e.id)`);
 for(const id of (layout==='homeRail'?fields:fields.filter(id=>['sw-compose-title','sw-compose-process'].includes(id))))await keyboard(prefix+'-'+id+'-'+size,`document.getElementById(${JSON.stringify(id)})`,'.sw-phone');
}
await tap(byLabel('Close editor and keep draft'));scale(100,prefix);
await command('showcase:edit-statement','Edit wall statement');
for(const size of [100,200]){scale(size,prefix);await keyboard(prefix+'-statement-'+size,`document.getElementById('sw-wall-statement')`,'.sw-phone');}
await tap(byLabel('Close statement and keep draft'));scale(100,prefix);
if(version!=='unbound'){
 await command('design:studio','Design Studio');
 for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-studio-'+size,'.rd-studio-page');}
 scale(100,prefix);await tap(byLabel('Open design map'));await tap(`document.querySelector('button[data-section="wall_canvas"]')`);await tap(textButton('Edit'));
 for(const size of [100,200]){scale(size,prefix);await keyboard(prefix+'-studio-color-'+size,`document.querySelector('.dsx-prop[data-property="wallBackground"] .stc-hex input')`,'.rd-studio-page');}
 await tap(byLabel('Close Design Studio'));
}else{
 await tap(byLabel('Open Verse menu'));await tap(`document.querySelector('button[data-section="design"]')`);
 for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-legacy-'+size,'.rd-command-page');}
}
await exit(prefix,origin);
