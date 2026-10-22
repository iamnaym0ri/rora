import {holder,pause,save,run,read,byLabel,key,tap,scale,textButton,capture,keyboard,enter,exit,command} from './matrix.mjs';
const palette=process.argv[2],layout=process.argv[3]||'switchboard',prefix=`D-${layout}-${palette}`;
const title=(palette==='foundry'?'Kiln Assembly':'Open Bench')+(layout==='switchboard'?'':layout==='community_map'?' Terraces':' Rail');
const resume=process.argv.includes('--profile');const origin=resume?JSON.parse((await import('node:fs')).readFileSync(new URL('./D-origin.json',import.meta.url))):await enter(title);if(!resume)save('D-origin',origin);
if(read(`document.querySelector('.ch-phone')?.dataset.phoneView`)==='floor')await tap(`document.querySelector('.ch-phone-channel')`);
if(!resume)for(const size of [100,200]){
 scale(size,prefix);await capture(prefix+'-composer-'+size,'.ch-phone');
 const boxes=read(`[...document.querySelectorAll('.sbw-composer-send,.sbw-composer-attach-btn,.sbw-composer-gif-btn')].map(e=>e.getBoundingClientRect().toJSON())`);
 save(prefix+'-buttons-'+size,boxes);const width=read('innerWidth');if(boxes.some(r=>Math.abs(r.width-44)>1||Math.abs(r.height-44)>1||r.right>width+1))throw Error('Composer target bounds');
 await keyboard(prefix+'-composer-'+size,`document.querySelector('.sbw-composer-input')`,'.ch-phone');
 await tap(byLabel('Choose a GIF'));await keyboard(prefix+'-gif-'+size,`document.querySelector('input[aria-label="Search GIFs"]')`,'.ch-phone');
 await capture(prefix+'-gif-'+size,'.ch-phone');await tap(byLabel('Close GIF picker'));
}
scale(100,prefix);
if(layout==='switchboard'){
 if(!resume){await tap(textButton('People'));await tap(`[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')?.startsWith('Open profile for'))`);await pause(300);}
 await tap(byLabel('Edit profile'));
 for(const size of [100,200]){
  scale(size,prefix);await capture(prefix+'-profile-'+size,'.chp-panel');
  for(const group of ['Identity','About','What I listen to','Profile canvas']){
   const e=`[...document.querySelectorAll('.chp-root button')].find(e=>e.innerText.startsWith(${JSON.stringify(group)}))`;
   if(read(`(${e})?.getAttribute('aria-expanded')`)!=='true')await tap(e);
   if(group==='Profile canvas'&&read(`!!(${textButton('Paint my canvas')})`))await tap(textButton('Paint my canvas'));
   const fields=read(`[...document.querySelectorAll('.chpe-accordion[data-open=true] input:not([type=file]):not([type=range]):not([type=checkbox]),.chpe-accordion[data-open=true] textarea')].map(e=>({id:e.id,label:e.getAttribute('aria-label')}))`);
   for(const [i,f]of fields.entries())await keyboard(prefix+'-profile-'+size+'-'+group.replaceAll(' ','-')+'-'+i,`document.querySelectorAll('.chpe-accordion[data-open=true] input:not([type=file]):not([type=range]):not([type=checkbox]),.chpe-accordion[data-open=true] textarea')[${i}]`,'.chp-panel');
  }
 }
 await tap(byLabel('Close profile'));await capture(prefix+'-dirty','.chp-root');await key('BACK');await tap(byLabel('Close profile'));await tap(textButton('Discard changes'));await key('BACK');scale(100,prefix);
 for(const [name,id]of [['Create room','room:create'],['Edit room','room:edit'],['Create channel','channel:create'],['Edit channel','channel:edit']]){
  // Find the actual command id after native search; command declarations stay authoritative.
  await tap(byLabel('Open Verse menu'));const input='document.querySelector("[data-role=command-panel-input]")';await tap(input);run(['text',name,'--as',holder]);await key('BACK');
  await tap(`[...document.querySelectorAll('[data-role=command-panel-item]')].find(e=>e.innerText.toLowerCase().includes(${JSON.stringify(name.toLowerCase())}))`);
  for(const size of [100,200]){
   scale(size,prefix);await capture(prefix+'-'+id.replace(':','-')+'-'+size,'[data-role=action-sheet]');
   const count=read(`document.querySelectorAll('[data-role=action-sheet] input:not([type=checkbox])').length`);
   for(let i=0;i<count;i++)await keyboard(prefix+'-'+id.replace(':','-')+'-'+size+'-'+i,`document.querySelectorAll('[data-role=action-sheet] input:not([type=checkbox])')[${i}]`,'[data-role=action-sheet]');
  }
  await tap(`document.querySelector('[data-role=action-sheet] button[aria-label="Cancel"]')`);scale(100,prefix);
 }
}
await exit(prefix,origin);
