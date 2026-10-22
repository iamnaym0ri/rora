import {holder,pause,save,run,read,byLabel,key,tap,scale,textButton,capture,keyboard,enter,exit,command} from './matrix.mjs';
const [palette='whiteCube',version='V1']=process.argv.slice(2),prefix=`E-extra-${palette}-${version}`;
const origin=await enter(`${palette==='whiteCube'?'White Cube':'Moss Atelier'} homeRail ${version}`);
if(version==='V1'){
 await command('design:studio','Design Studio');
 for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-preview-'+size,'.rd-studio-page');}
 scale(100,prefix);await tap(byLabel('Open design map'));await tap(`document.querySelector('button[data-section="wall_canvas"]')`);await tap(textButton('Edit'));
 for(const size of [100,200]){scale(size,prefix);await keyboard(prefix+'-field-'+size,`document.querySelector('.dsx-prop[data-property="wallBackground"] .stc-hex input')`,'.rd-studio-page');}
 await tap(byLabel('Close Design Studio'));
}else{
 await tap(byLabel('Open Verse menu'));await tap(`document.querySelector('button[data-section="design"]')`);
 for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-legacy-held-'+size,'.rd-command-page');}
 await key('BACK');
}
scale(100,prefix);
if(!read(`!!document.querySelector('.rd-command-page')`))await tap(byLabel('Open Verse menu'));
save(prefix+'-task-inventory',read(`[...document.querySelectorAll('button[data-section]')].map(e=>({section:e.dataset.section,label:e.innerText}))`));
for(const section of ['setup','resources','content','identity','insights','moderation']){
 const e=`document.querySelector('button[data-section="${section}"]')`;
 if(!read(`!!(${e})`))continue;
 await tap(e);await pause(300);
 for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-'+section+'-'+size,'.rd-command-page');}
 if(section==='resources'&&version==='V1'){
  for(const kind of ['link','text','file']){
   scale(100,prefix);await tap(`document.querySelector('button[data-role="resource-create-${kind}"]')`);
   for(const size of [100,200]){
    scale(size,prefix);const count=read(`document.querySelectorAll('[data-role="resource-create-${kind}-form"] input:not([type=file]):not([type=checkbox]),[data-role="resource-create-${kind}-form"] textarea').length`);
    for(let i=0;i<count;i++)await keyboard(prefix+'-resource-'+kind+'-'+size+'-'+i,`document.querySelectorAll('[data-role="resource-create-${kind}-form"] input:not([type=file]):not([type=checkbox]),[data-role="resource-create-${kind}-form"] textarea')[${i}]`,'.rd-command-page');
   }
   await tap(byLabel('Close create form'));
  }
 }
 await key('BACK');scale(100,prefix);
}
await exit(prefix,origin);
