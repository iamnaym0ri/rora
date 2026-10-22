import {dir,holder,source,fixtureSha256,pause,save,run,read,inspect,byLabel,bySection,key,tap,scale,immediateBack} from './device.mjs';
import {commandTextContrast} from '../../../../../../rora-frontend/tests/fixtures/verse-b6-contrast.mjs';
const [layout,palette]=process.argv.slice(2);
if(!['switchboard','stage_forward_rail','community_map'].includes(layout)||!['foundry','porcelain'].includes(palette))throw Error('layout/palette');
const prefix=layout+'-'+palette, results=[];
const title=(palette==='foundry'?'Kiln Assembly':'Open Bench')+(layout==='switchboard'?'':layout==='community_map'?' Terraces':' Rail');
const enter=`[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')===${JSON.stringify('Open details for '+title)})?.closest('article')?.querySelector('.main-verses-mobile-enter')`;
const field='document.querySelector("[data-role=command-panel-input]")';
async function capture(name,selector='.ch-phone'){
 const value=read(`(()=>{const root=document.querySelector(${JSON.stringify(selector)});if(!root)throw Error('Missing capture root');const frame=root.getBoundingClientRect(),a=document.activeElement,cover=Number(window.__roraKeyboardCover)||0;const rows=[...root.querySelectorAll('h1,h2,h3,button,input,textarea,select')].filter(e=>e.getBoundingClientRect().height&&!e.closest('[inert],.dsx-specbox,.ch-phone-context-nav,.ch-phone-room-tabs')).map(e=>({text:e.innerText||e.getAttribute('aria-label'),r:e.getBoundingClientRect().toJSON()}));const contrast=(${commandTextContrast.toString()})(root);return{route:location.pathname+location.search,outer:scrollY,scale:visualViewport.scale,cover,visible:innerHeight-cover,frame:frame.toJSON(),field:{tag:a.tagName,rect:a.getBoundingClientRect().toJSON(),value:a.value},rows,overflow:rows.filter(e=>e.r.left<frame.left-1||e.r.right>frame.right+1),contrast:contrast.failures.filter(r=>!r.disabled&&!r.chain.some(c=>Number(c.opacity)===0||/dsx-specbox|dsx-sr/.test(c.class))),images:[...root.querySelectorAll('img')].map(e=>({src:e.src,naturalWidth:e.naturalWidth,naturalHeight:e.naturalHeight})),floor:root.querySelector('.ch-phone-floor')?.scrollTop,inert:!!document.querySelector('.rora-verse-runtime [inert]'),inputs:[...root.querySelectorAll('input,textarea')].map(e=>({label:e.getAttribute('aria-label'),placeholder:e.placeholder,type:e.type})),text:root.innerText};})()`);
 save(prefix+'-'+name,value);run(['shot',dir+prefix+'-'+name+'.png']);results.push({name,...value});
 process.stdout.write(JSON.stringify({prefix,name,outer:value.outer,cover:value.cover,overflow:value.overflow.map(r=>r.text),contrast:value.contrast.map(r=>({text:r.text,ratio:r.ratio}))})+'\n');
 return value;
}
async function keyboard(name,expression,selector='.ch-phone'){
 for(const size of [100,200]){scale(size,prefix);await tap(expression);await pause(350);const v=await capture(name+'-'+size+'-keyboard',selector);if(v.cover<100||v.field.rect.bottom>v.visible+2||v.outer)throw Error('Keyboard containment '+name);await key('BACK');}
}
await keyboard('report-note',`document.querySelector('textarea[aria-label="Report decision note"]')`,'.rd-command-page');
await tap(byLabel('Cancel report decision'));await key('BACK');scale(100,prefix);
await tap(field);run(['text','Design Studio','--as',holder]);await pause(300);await key('BACK');
await tap(`document.querySelector('[data-command-id="design:studio"]')`);await pause(500);
await capture('studio-preview-100','.rd-studio-page');scale(200,prefix);await capture('studio-preview-200','.rd-studio-page');scale(100,prefix);
await tap(byLabel('Open design map'));await tap(`document.querySelector('button[data-section="context_pane"]')`);
await tap(`[...document.querySelectorAll('[role=tab]')].find(e=>e.innerText==='Edit')`);
await keyboard('studio-color','document.querySelector(".dsx-prop[data-property=islandBackground] .stc-hex input")','.rd-studio-page');
scale(100,prefix);await tap(byLabel('Close Design Studio'));await pause(300);
// Studio returns to Menu; the required worded exit preserves the Main origin.
if(!read(`!!document.querySelector('.v-command-panel-index-exit')`))await key('BACK');
await tap(`document.querySelector('.v-command-panel-index-exit')`);await pause(500);scale('restore',prefix);
const finish=read(`({route:location.pathname+location.search,scroll:document.querySelector('.main-verses-mobile-stage')?.scrollTop,outer:scrollY})`);
save(prefix+'-tasks-receipt',{source,fixtureSha256,finish,results});
