import {holder,source,fixtureSha256,pause,save,run,read,byLabel,key,tap,scale,textButton,capture,keyboard,enter,exit,command} from './matrix.mjs';
import {commandTextContrast} from '../../../../../../rora-frontend/tests/fixtures/verse-b6-contrast.mjs';
const [mode,palette]=process.argv.slice(2), prefix=`F-${mode}-${palette}`;
const assert=(value,message)=>{if(!value)throw Error(message);};
function contrast(name,selector){
 const v=read(`(${commandTextContrast.toString()})(document.querySelector(${JSON.stringify(selector)}))`);
 save(name+'-contrast',{source,fixtureSha256,...v});
 assert(!v.failures.filter(r=>!r.disabled).length,'Contrast '+name);
 return v;
}
function targets(name,selector){
 const rows=read(`[...document.querySelectorAll(${JSON.stringify(selector)})].filter(e=>e.getBoundingClientRect().height).map(e=>({label:e.getAttribute('aria-label'),text:e.innerText,rect:e.getBoundingClientRect().toJSON()}))`);
 save(name+'-targets',{source,fixtureSha256,rows});
 assert(rows.length&&rows.every(r=>r.rect.width>=43.99&&r.rect.height>=43.99),'Targets '+name);
 return rows;
}
if(mode==='profile'){
 const origin=await enter(palette==='foundry'?'Kiln Assembly':'Open Bench');save(prefix+'-origin',origin);
 if(read(`document.querySelector('.ch-phone')?.dataset.phoneView`)==='floor')await tap(`document.querySelector('.ch-phone-channel')`);
 await tap(textButton('People'));await tap(`[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')?.startsWith('Open profile for'))`);
 for(const size of [100,200]){
  scale(size,prefix);await capture(prefix+'-read-'+size,'.chp-panel');
  const result=read(`(()=>{const root=document.querySelector('.chp-root'),rgb=s=>s.match(/[\\d.]+/g).map(Number),lum=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
   const scrim=rgb(getComputedStyle(root.querySelector('.chp-canvas-scrim')).backgroundColor),panel=rgb(getComputedStyle(root.querySelector('.chp-panel')).backgroundColor),background=panel.map((v,i)=>v*(1-scrim[3])+scrim[i]*scrim[3]);
   return{scrim,panel,background,nameTop:root.querySelector('.chp-name').getBoundingClientRect().top,canvasTop:root.querySelector('.chp-canvas').getBoundingClientRect().top,rows:[...root.querySelectorAll('.chp-name,.chp-bio,.chp-section-label,.chp-music-note,.chp-music-artist,.chp-shelf,.chp-ordinal,.chp-meta-fact')].map(el=>{const color=getComputedStyle(el).color,a=lum(rgb(color)),b=lum(background);return{class:el.className,color,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};})};})()`);
  save(prefix+'-read-'+size+'-contrast',{source,fixtureSha256,...result});assert(result.rows.length>=8&&result.rows.every(r=>r.ratio>=4.5)&&result.nameTop>=result.canvasTop,'Canvas contrast and title containment');
 }
 scale(100,prefix);await tap(byLabel('Edit profile'));
 for(const group of ['What I listen to','Profile canvas']){
  const expression=`[...document.querySelectorAll('.chpe-accordion-btn')].find(e=>e.innerText.startsWith(${JSON.stringify(group)}))`;
  if(read(`(${expression}).getAttribute('aria-expanded')`)!=='true')await tap(expression);
  if(group==='Profile canvas')await tap(textButton('Paint my canvas'));
  for(const size of [100,200]){
   scale(size,prefix);targets(prefix+'-'+group+'-'+size,'.chpe-accordion[data-open=true] .chpe-list-row > button,.chpe-accordion[data-open=true] .chpe-stop button');
   await capture(prefix+'-'+group+'-'+size,'.chp-panel');
  }
 }
 await tap(byLabel('Close profile'));await tap(textButton('Discard changes'));await key('BACK');scale(100,prefix);await exit(prefix,origin);
}
if(mode==='showcase'){
 const title=(palette==='whiteCube'?'White Cube':'Moss Atelier')+' cabinet V2',origin=await enter(title);save(prefix+'-origin',origin);
 await tap(`document.querySelector('.sw-phone-piece')`);await pause(350);
 for(const size of [100,200]){
  scale(size,prefix);await capture(prefix+'-work-'+size,'.sw-phone');contrast(prefix+'-record-'+size,'.sw-lbl.steel');
  for(const kind of ['discussion','reply','edit']){
   if(kind==='reply')await tap(`document.querySelector('[data-role=showcase-discussion] button[aria-label="Reply"]')`);
   if(kind==='edit')await tap(`document.querySelector('[data-role=showcase-discussion] button[aria-label="Edit"]')`);
   const field='document.querySelector("[data-role=showcase-discussion] textarea")';
   await keyboard(prefix+'-'+kind+'-'+size,field,'.sw-phone');
   contrast(prefix+'-'+kind+'-'+size,'[data-role=showcase-discussion] textarea');
   // Placeholder paint is inspected even when edit's legitimate fixture text
   // fills the field; nothing is deleted or submitted for this observation.
   save(prefix+'-'+kind+'-'+size+'-placeholder',read(`(()=>{const e=${field},s=getComputedStyle(e,'::placeholder');return{color:s.color,fill:s.webkitTextFillColor,opacity:s.opacity,background:getComputedStyle(e).backgroundColor,valuePresent:!!e.value};})()`));
   if(kind!=='discussion')await tap(byLabel(kind==='reply'?'Cancel reply':'Cancel edit'));
  }
 }
 scale(100,prefix);await command('showcase:new-work','Add a new work');await tap(textButton('Advanced details'));
 for(const size of [100,200]){
  scale(size,prefix);const c=contrast(prefix+'-editor-'+size,'.sw-compose');assert(c.rows.filter(r=>r.placeholder).length===11,'All eleven empty fields');
  const fields=read(`[...document.querySelectorAll('.sw-compose input:not([type=file]):not([type=checkbox]),.sw-compose textarea')].map(e=>e.id)`);
  for(const id of fields)await keyboard(prefix+'-'+id+'-'+size,`document.getElementById(${JSON.stringify(id)})`,'.sw-phone');
 }
 await tap(byLabel('Close editor and keep draft'));scale(100,prefix);await command('showcase:edit-statement','Edit wall statement');
 for(const size of [100,200]){scale(size,prefix);await keyboard(prefix+'-statement-'+size,`document.getElementById('sw-wall-statement')`,'.sw-phone');contrast(prefix+'-statement-'+size,'.sw-statement-editor');}
 await tap(byLabel('Close statement and keep draft'));scale(100,prefix);await exit(prefix,origin);
}
if(mode==='menu'||mode==='setup'){
 const origin=await enter((palette==='whiteCube'?'White Cube':'Moss Atelier')+' homeRail V2');save(prefix+'-origin',origin);await tap(byLabel('Open Verse menu'));
 for(const section of (mode==='setup'?['setup']:['insights','diagnostics','members','setup','recipe'])){
  await tap(`document.querySelector('button[data-section="${section}"]')`);await pause(250);
  for(const size of [100,200]){
   scale(size,prefix);await capture(prefix+'-'+section+'-'+size,'.rd-command-page');
   const selector='.v-command-panel-utility,.v-command-panel-insights-retry,.v-command-panel-members-refresh,[data-role="command-panel-setup-open"],.v-command-panel-lifecycle button';
   const count=read(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
   if(count){const rows=targets(prefix+'-'+section+'-'+size,selector);assert(rows.filter(r=>/^(Refresh|Open) /.test(r.label)).every(r=>!r.text.trim()),'Icon-only utilities');}
  }
  await tap(byLabel('Back to Verse menu'));scale(100,prefix);
 }
 await exit(prefix,origin);
}
if(mode==='legacy'){
 const origin=await enter((palette==='whiteCube'?'White Cube':'Moss Atelier')+' homeRail unbound');save(prefix+'-origin',origin);
 for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-home-'+size,'.sw-phone');save(prefix+'-palette-'+size,read(`({wall:getComputedStyle(document.querySelector('.sw-phone')).getPropertyValue('--wall'),font:getComputedStyle(document.querySelector('.sw-phone')).getPropertyValue('--ui')})`));}
 scale(100,prefix);await tap(byLabel('Open Verse menu'));await tap(`document.querySelector('button[data-section="design"]')`);
 for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-held-'+size,'.rd-command-page');assert(read(`document.querySelector('.rd-command-page').innerText.toLowerCase().includes('waiting for review')`),'Held badge');}
 await tap(byLabel('Back to Verse menu'));scale(100,prefix);await exit(prefix,origin);
}
