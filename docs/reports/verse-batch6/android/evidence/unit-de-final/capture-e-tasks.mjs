import {pause,save,read,byLabel,key,tap,scale,capture,keyboard,enter,exit} from './matrix.mjs';
if(read(`!!document.querySelector('.rd-command-page')`)){await tap(byLabel('Back to Verse menu'));await tap(`document.querySelector('.v-command-panel-index-exit')`);}
for(const palette of ['whiteCube','mossAtelier']){
 const prefix='E-tasks-'+palette,origin=await enter(`${palette==='whiteCube'?'White Cube':'Moss Atelier'} homeRail V1`);
 await tap(byLabel('Open Verse menu'));
 const sections=read(`[...document.querySelectorAll('button[data-section]')].map(e=>e.dataset.section)`);save(prefix+'-inventory',sections);
 for(const section of sections.filter(s=>s!=='design'&&(!process.argv.includes('--remaining')||['recipe','members','setup','diagnostics'].includes(s))&&(!process.argv.includes('--core')||(palette==='whiteCube'?['resources']:['overview','insights','logs','resources']).includes(s)))){
  await tap(`document.querySelector('button[data-section="${section}"]')`);await pause(200);
  for(const size of [100,200]){
   scale(size,prefix);await capture(prefix+'-'+section+'-'+size,'.rd-command-page');
   const selector='.rd-command-page input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([disabled]):not([readonly]),.rd-command-page textarea:not([disabled]):not([readonly])';
   const count=read(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
   for(let i=0;i<count;i++)await keyboard(prefix+'-'+section+'-input-'+size+'-'+i,`document.querySelectorAll(${JSON.stringify(selector)})[${i}]`,'.rd-command-page');
  }
  if(section==='resources')for(const kind of ['link','text','file']){
   scale(100,prefix);await tap(`document.querySelector('button[data-role="resource-create-${kind}"]')`);
   for(const size of [100,200]){
    scale(size,prefix);const selector=`[data-role="resource-create-${kind}-form"] input:not([type=file]):not([type=checkbox]),[data-role="resource-create-${kind}-form"] textarea`;
    const count=read(`document.querySelectorAll(${JSON.stringify(selector)}).length`);if(!count)throw Error('Missing resource inputs '+kind);
    for(let i=0;i<count;i++)await keyboard(prefix+'-resource-'+kind+'-'+size+'-'+i,`document.querySelectorAll(${JSON.stringify(selector)})[${i}]`,'.rd-command-page');
   }
   await tap(byLabel('Close create form'));
  }
  await tap(byLabel('Back to Verse menu'));scale(100,prefix);
 }
 await exit(prefix,origin);
}
