import {dir,holder,source,fixtureSha256,pause,save,run,read,inspect,byLabel,key,tap,scale,immediateBack} from './device.mjs';
export {dir,holder,source,fixtureSha256,pause,save,run,read,inspect,byLabel,key,tap,scale,immediateBack};
export const textButton=text=>`[...document.querySelectorAll('button')].find(e=>e.innerText.trim().toLowerCase()===${JSON.stringify(text.toLowerCase())}&&e.getBoundingClientRect().height)`;
export async function capture(name,root='body',shot=true){
 const value=read(`(()=>{const root=document.querySelector(${JSON.stringify(root)});if(!root)throw Error('Capture root absent');const cover=Number(window.__roraKeyboardCover)||0,a=document.activeElement;return{source:${JSON.stringify(source)},fixtureSha256:${JSON.stringify(fixtureSha256)},route:location.pathname+location.search,outer:scrollY,scale:visualViewport.scale,cover,visible:innerHeight-cover,frame:root.getBoundingClientRect().toJSON(),background:getComputedStyle(root).backgroundColor,font:getComputedStyle(root).fontFamily,field:{tag:a.tagName,id:a.id,label:a.getAttribute('aria-label'),rect:a.getBoundingClientRect().toJSON(),value:a.value},buttons:[...root.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().height).map(e=>({label:e.getAttribute('aria-label'),text:e.innerText,rect:e.getBoundingClientRect().toJSON()})),text:root.innerText,images:[...root.querySelectorAll('img')].map(e=>({src:e.src,w:e.naturalWidth,h:e.naturalHeight})),inert:!!document.querySelector('.rora-verse-runtime [inert]')}})()`);
 save(name,value);if(shot)run(['shot',dir+name+'.png']);process.stdout.write(JSON.stringify({name,cover:value.cover,outer:value.outer,field:value.field.id||value.field.label})+'\n');return value;
}
export async function keyboard(name,expression,root='body'){
 await tap(expression);await pause(400);let v=await capture(name+'-keyboard',root);
 if(v.cover<100||v.field.rect.top<0||v.field.rect.bottom>v.visible+2||v.outer||v.scale!==1)throw Error('Keyboard containment '+name);
 await key('BACK');
 // NR-1: refocus and immediately dismiss with no added delay, native only.
 await immediateBack(expression,name+'-immediate');
 const status=run(['status']);v=await capture(name+'-dismissed',root,false);save(name+'-status',status);
 const retained=read(`!!(${expression})`);save(name+'-retained',{retained,source,fixtureSha256});
 if(status.screen.keyboardShown||v.cover||v.outer||!retained)throw Error('NR-1 '+name);
}
export async function enter(title){
 const e=`[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')===${JSON.stringify('Open details for '+title)})?.closest('article')?.querySelector('.main-verses-mobile-enter')`;
 scale(100,'start');await tap(e,false);const origin=read(`({route:location.pathname+location.search,scroll:document.querySelector('.main-verses-mobile-stage').scrollTop})`);
 await tap(e);await pause(1000);return origin;
}
export async function exit(name,origin){
 if(!read(`!!document.querySelector('.rd-command-page')`))await tap(byLabel('Open Verse menu'));
 for(let i=0;i<3&&!read(`!!document.querySelector('.v-command-panel-index-exit')`);i++)await key('BACK');
 await tap(`document.querySelector('.v-command-panel-index-exit')`);await pause(500);scale('restore',name);
 const finish=read(`({route:location.pathname+location.search,scroll:document.querySelector('.main-verses-mobile-stage')?.scrollTop,outer:scrollY})`);
 save(name+'-return',{origin,finish,source,fixtureSha256});if(origin.route!==finish.route||Math.abs(origin.scroll-finish.scroll)>1||finish.outer)throw Error('Origin mismatch');
}
export async function command(id,search){
 if(!read(`!!document.querySelector('.rd-command-page')`))await tap(byLabel('Open Verse menu'));
 const input='document.querySelector("[data-role=command-panel-input]")';
 await tap(input);const current=read(`(${input}).value`);for(let i=0;i<current.length;i++)run(['key','DEL','--as',holder]);
 run(['text',search,'--as',holder]);await pause(250);await key('BACK');await tap(`document.querySelector('[data-command-id="${id}"]')`);await pause(450);
}
