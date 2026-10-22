import {dir,holder,source,fixtureSha256,pause,save,run,read,inspect,byLabel,bySection,key,tap,scale,immediateBack} from './device.mjs';
import {commandTextContrast} from '../../../../../../rora-frontend/tests/fixtures/verse-b6-contrast.mjs';
const [layout,palette]=process.argv.slice(2);
if(!['switchboard','stage_forward_rail','community_map'].includes(layout)||!['foundry','porcelain'].includes(palette))throw Error('layout/palette');
const prefix=layout+'-'+palette, results=[];
const title=(palette==='foundry'?'Kiln Assembly':'Open Bench')+(layout==='switchboard'?'':layout==='community_map'?' Terraces':' Rail');
const enter=`[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')===${JSON.stringify('Open details for '+title)})?.closest('article')?.querySelector('.main-verses-mobile-enter')`;
const field='document.querySelector("[data-role=command-panel-input]")';
async function capture(name,selector='.ch-phone'){
 const value=read(`(()=>{const root=document.querySelector(${JSON.stringify(selector)});if(!root)throw Error('Missing capture root');const frame=root.getBoundingClientRect(),a=document.activeElement,cover=Number(window.__roraKeyboardCover)||0;const rows=[...root.querySelectorAll('h1,h2,h3,button,input,textarea,select')].filter(e=>e.getBoundingClientRect().height&&!e.closest('[inert],.dsx-specbox,.ch-phone-context-nav,.ch-phone-room-tabs')).map(e=>({text:e.innerText||e.getAttribute('aria-label'),r:e.getBoundingClientRect().toJSON()}));const contrast=(${commandTextContrast.toString()})(root);return{route:location.pathname+location.search,outer:scrollY,scale:visualViewport.scale,cover,visible:innerHeight-cover,frame:frame.toJSON(),overlays:[...root.querySelectorAll('.main-gif-modal-card')].map(e=>e.getBoundingClientRect().toJSON()),field:{tag:a.tagName,rect:a.getBoundingClientRect().toJSON(),value:a.value},rows,overflow:rows.filter(e=>e.r.left<frame.left-1||e.r.right>frame.right+1),contrast:contrast.failures.filter(r=>!r.disabled&&!r.chain.some(c=>Number(c.opacity)===0||/dsx-specbox|dsx-sr/.test(c.class))),images:[...root.querySelectorAll('img')].map(e=>({src:e.src,naturalWidth:e.naturalWidth,naturalHeight:e.naturalHeight})),floor:root.querySelector('.ch-phone-floor')?.scrollTop,inert:!!document.querySelector('.rora-verse-runtime [inert]'),inputs:[...root.querySelectorAll('input,textarea')].map(e=>({label:e.getAttribute('aria-label'),placeholder:e.placeholder,type:e.type})),text:root.innerText};})()`);
 save(prefix+'-'+name,value);run(['shot',dir+prefix+'-'+name+'.png']);results.push({name,...value});
 process.stdout.write(JSON.stringify({prefix,name,outer:value.outer,cover:value.cover,overflow:value.overflow.map(r=>r.text),contrast:value.contrast.map(r=>({text:r.text,ratio:r.ratio}))})+'\n');
 return value;
}
async function keyboard(name,expression,selector='.ch-phone'){
 for(const size of [100,200]){scale(size,prefix);await tap(expression);await pause(350);const v=await capture(name+'-'+size+'-keyboard',selector);if(v.cover<100||v.field.rect.top<0||v.field.rect.bottom>v.visible+2||v.overlays.some(r=>r.bottom>v.visible+2)||v.outer||v.scale!==1)throw Error('Keyboard containment '+name);await key('BACK');}
}
scale(100,prefix);await tap(enter,false);
const origin=read(`({route:location.pathname+location.search,scroll:document.querySelector('.main-verses-mobile-stage').scrollTop})`);
await tap(enter);await pause(1200);
if(read(`document.querySelector('.ch-phone')?.dataset.phoneView`)==='channel')await tap(`document.querySelector('.ch-phone-chrome button[aria-label="Back"]')`);
await pause(400);
if(read(`document.querySelector('.ch-phone')?.dataset.phoneView`)!=='floor')throw Error('Wait for restored channel before starting floor matrix');
await capture('floor-100');scale(200,prefix);await capture('floor-200');
await tap(byLabel('Search channels'));
await keyboard('channel-search','document.querySelector(".ch-phone-search input")');
await tap(byLabel('Close search'));scale(100,prefix);
const channel='document.querySelectorAll(".ch-phone-channel")[1]';await tap(channel,false);
const floor=read(`document.querySelector('.ch-phone-floor').scrollTop`);
await tap(channel);await pause(600);
await capture('conversation-100');scale(200,prefix);await capture('conversation-200');
await keyboard('composer','document.querySelector(".sbw-composer-input")');
scale(100,prefix);
await tap(byLabel('Choose a GIF'));
await keyboard('gif-search',`document.querySelector('input[aria-label="Search GIFs"]')`);await tap(byLabel('Close GIF picker'));scale(100,prefix);
await tap(byLabel('Earlier messages'),false);
const anchor=read(`(()=>{const root=document.querySelector('.sbw-stage-scroll'),top=root.getBoundingClientRect().top;const row=[...root.querySelectorAll('[data-message-id]')].find(e=>e.getBoundingClientRect().bottom>top);return{id:row?.dataset.messageId,top:row?.getBoundingClientRect().top,count:root.querySelectorAll('[data-message-id]').length}})()`);
await tap(byLabel('Earlier messages'));await pause(800);
const history=read(`({count:document.querySelectorAll('[data-message-id]').length,top:document.querySelector('[data-message-id="${anchor.id}"]')?.getBoundingClientRect().top})`);
save(prefix+'-history',{anchor,history});if(history.count!==100||Math.abs(history.top-anchor.top)>3)throw Error('History anchor');
await capture('history-100');await tap(byLabel('Return to latest messages and composer'));await pause(600);
// Real native scroll reaches the available image; denied and withheld rows never
// obtain bytes. The server authority here is the explicit isolated fixture.
await tap(`document.querySelector('.sbw-msg-media-image img')`,false);await pause(350);await capture('media-100');
await tap(`document.querySelector('[data-message-id="11111111-1111-4111-8111-000000000147"] .sbw-msg-text')`);
await tap(`document.querySelector('[data-message-id="11111111-1111-4111-8111-000000000147"] summary[aria-label="Message actions"]')`);await capture('message-actions-100');
await tap(`[...document.querySelectorAll('[role=menuitem]')].find(e=>e.innerText==='Edit message'&&e.getBoundingClientRect().top>0)`);
await keyboard('inline-edit',`document.querySelector('input[aria-label="Edit message"]')`);await tap(byLabel('Cancel edit'));scale(100,prefix);
for(const pane of ['People','Material','References']){
 await tap(`[...document.querySelectorAll('.ch-phone-context-nav button')].find(e=>e.innerText===${JSON.stringify(pane)})`);await pause(350);await capture('context-'+pane.toLowerCase());scale(200,prefix);await capture('context-'+pane.toLowerCase()+'-200');await key('BACK');scale(100,prefix);
}
await tap(byLabel('Open Verse menu'));await pause(300);
if(read(`!![...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')`))await tap(`[...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')`);
await keyboard('menu-search',field,'.rd-command-page');scale(100,prefix);
await tap(field);run(['text','access','--as',holder]);await pause(300);await key('BACK');
for(const size of [100,200]){
 scale(size,prefix);await immediateBack(field,prefix+'-immediate-'+size);
 const screen=run(['status']);const v=await capture('immediate-back-'+size,'.rd-command-page');
 save(prefix+'-immediate-'+size+'-status',screen);
 if(screen.screen.keyboardShown||v.cover||read(`(${field}).value`)!=='access')throw Error('D-IME-01');
}
await tap(`document.querySelector('[data-command-id="owner:access-requests"]')`);await pause(350);await capture('access-200','.rd-command-page');scale(100,prefix);await capture('access-100','.rd-command-page');await key('BACK');
await tap(bySection('moderation'));await pause(350);await tap(byLabel('Review report 17'));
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
if(!read(`!!document.querySelector('.rd-command-page')`))await tap(byLabel('Open Verse menu'));
if(!read(`!!document.querySelector('.v-command-panel-index-exit')`))await key('BACK');
await tap(`document.querySelector('.v-command-panel-index-exit')`);await pause(500);scale('restore',prefix);
const finish=read(`({route:location.pathname+location.search,scroll:document.querySelector('.main-verses-mobile-stage')?.scrollTop,outer:scrollY})`);
save(prefix+'-receipt',{source,fixtureSha256,origin,finish,floor,anchor,history,results});
if(results.some(r=>r.outer||r.overflow.length||r.contrast.length)||origin.route!==finish.route||Math.abs(origin.scroll-finish.scroll)>1)process.exitCode=1;
