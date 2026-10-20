// Read-only WebView evidence, not a touch substitute.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const expression = `(()=>{
 const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}};
 const info=e=>{const s=getComputedStyle(e);return {rect:rect(e),background:s.backgroundColor,color:s.color,borderColor:s.borderTopColor,borderWidth:s.borderTopWidth,outlineColor:s.outlineColor}};
 const dialog=document.querySelector('.rora-service-dialog'),icon=dialog?.querySelector('.rora-service-icon > svg');
 return {route:location.pathname,dpr:devicePixelRatio,viewport:{width:innerWidth,height:innerHeight,scale:visualViewport?.scale,offset:visualViewport?.offsetTop},
 entry:[...document.scripts].map(s=>s.src).filter(Boolean),
 dialog:dialog?{kind:dialog.dataset.serviceKind,title:dialog.querySelector('h2').textContent,body:dialog.querySelector('p').textContent,...info(dialog),
   icon:icon?{class:icon.getAttribute('class'),name:icon.getAttribute('data-service-icon'),count:dialog.querySelectorAll('.rora-service-icon svg').length,...info(icon)}:null,
   buttons:[...dialog.querySelectorAll('button')].map(e=>({text:e.textContent,...info(e)}))}:null,
 layers:document.querySelectorAll('.rora-service-layer').length,resume:document.querySelectorAll('.rora-service-resume').length,
 inert:[...document.querySelectorAll('[inert]')].map(e=>({tag:e.tagName,id:e.id,class:e.className})),
 lock:{html:document.documentElement.style.overflow,body:document.body.style.overflow,touch:document.body.style.touchAction},
 active:{tag:document.activeElement?.tagName,fixtureKind:document.activeElement?.dataset?.fixtureKind||null},
 fixtures:document.querySelectorAll('[data-service-notice-fixture]').length,
 controls:[...document.querySelectorAll('[data-service-notice-fixture] button,.rora-service-dialog button')].map(e=>({text:e.textContent,rect:rect(e),inert:!!e.closest('[inert]')})),
 };
})()`;
const result = JSON.parse(execFileSync(process.execPath, ['C:/Users/Joshua/rora-device-tools/android/phone.mjs', 'web', 'eval', expression], { encoding: 'utf8' }));
if (!result.ok) throw new Error('Read-only modal inspection failed');
writeFileSync(fileURLToPath(new URL(`${process.argv[2]}.json`, import.meta.url)), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result));
