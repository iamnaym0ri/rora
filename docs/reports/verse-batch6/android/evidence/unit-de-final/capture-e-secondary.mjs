import {pause,save,read,byLabel,key,tap,scale,textButton,capture,keyboard,enter,exit,command} from './matrix.mjs';
for(const palette of ['whiteCube','mossAtelier']){
 const prefix='E-secondary-'+palette,origin=await enter(`${palette==='whiteCube'?'White Cube':'Moss Atelier'} homeRail V2`);
 await tap(`document.querySelector('.sw-phone-piece')`);await pause(400);
 for(const size of [100,200]){
  scale(size,prefix);await tap(`document.querySelector('[data-role=showcase-discussion] button[aria-label="Edit"]')`);
  await keyboard(prefix+'-edit-'+size,`document.querySelector('textarea[aria-label="Edit comment"]')`,'.sw-phone');
  await tap(byLabel('Cancel edit'));
 }
 scale(100,prefix);await tap(byLabel('Open Verse menu'));
 for(const size of [100,200]){scale(size,prefix);await keyboard(prefix+'-menu-search-'+size,`document.querySelector('[data-role=command-panel-input]')`,'.rd-command-page');}
 scale(100,prefix);await command('showcase:open-materials','Open materials');
 await tap(textButton('Notes'));await tap(`document.querySelector('.sw-mat')`);
 for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-note-'+size,'[role=dialog]');}
 await key('BACK');scale(100,prefix);await exit(prefix,origin);
}
for(const role of ['member','visitor']){
 const prefix='E-role-'+role,origin=await enter(`White Cube homeRail ${role}`);
 await tap(`document.querySelector('.sw-phone-piece')`);await pause(350);
 if(read(`!!document.querySelector('button[aria-label="Manage work"]')`))throw Error('Unauthorized owner work control');
 await tap(byLabel('Open Verse menu'));
 for(const size of [100,200]){
  scale(size,prefix);const state=await capture(prefix+'-'+size,'.rd-command-page');
  if(!state.text.includes('Exit Verse')||/Add a new work|Edit wall statement|Design Studio/.test(state.text))throw Error('Role menu mismatch');
 }
 scale(100,prefix);await tap(textButton(role==='member'?'Your resources':'About this Verse'));
 await capture(prefix+'-task','.rd-command-page');await key('BACK');await exit(prefix,origin);
}
