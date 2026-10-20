// Read-only WebView geometry; native inputs and screenshots are separate evidence.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const code = `(()=>{
 const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right}};
 const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.y<innerHeight&&r.right>0&&r.x<innerWidth};
 const info=e=>({tag:e.tagName,class:e.className,text:(e.textContent||'').trim().slice(0,90),font:getComputedStyle(e).fontFamily,rect:rect(e)});
 return {route:location.pathname,viewport:{width:innerWidth,height:innerHeight,visual:visualViewport?.height,offset:visualViewport?.offsetTop},
 entry:[...document.scripts].map(x=>x.src).find(x=>x.includes('/assets/index-')),
 titles:[...document.querySelectorAll('h1,h2,h3,.main-verse-name,[class*="verse-font-"]')].filter(visible).map(info),
 buttons:[...document.querySelectorAll('button,[role="tab"]')].filter(visible).map(e=>({text:(e.textContent||'').trim().slice(0,65),aria:e.getAttribute('aria-label'),class:e.className,disabled:e.disabled,rect:rect(e)})),
 cards:[...document.querySelectorAll('.main-verses-mobile-card')].map(e=>({class:e.className,id:e.dataset.verseId,rect:rect(e),actions:e.querySelector('.main-verses-mobile-card-actions')&&rect(e.querySelector('.main-verses-mobile-card-actions')),titles:[...e.querySelectorAll('strong,[class*="title"]')].map(info),description:e.querySelector('.main-verses-mobile-card-description')?.textContent})),
 surfaces:[...document.querySelectorAll('[role="dialog"],.main-surface-layer,.main-surface-card,.main-share-sheet-card,.main-comments-sheet,.main-shared-post-dialog')].filter(visible).map(e=>({class:e.className,rect:rect(e),z:getComputedStyle(e).zIndex,background:getComputedStyle(e).backgroundColor})),
 fields:[...document.querySelectorAll('input,textarea,[contenteditable="true"]')].filter(visible).map(e=>({tag:e.tagName,class:e.className,placeholder:e.placeholder,length:e.value?.length,rect:rect(e),focused:e===document.activeElement,background:getComputedStyle(e).backgroundColor})),
 };
})()`;
const raw=execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','web','eval',code],{encoding:'utf8'});
const result=JSON.parse(raw);
if(!result.ok) throw new Error(raw);
writeFileSync(fileURLToPath(new URL(`${process.argv[2]}.json`,import.meta.url)),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify({at:result.at,route:result.value.route,titles:result.value.titles,buttons:result.value.buttons.map(({text,aria,class:className})=>({text,aria,class:className})),cards:result.value.cards.length,surfaces:result.value.surfaces,fields:result.value.fields}));
