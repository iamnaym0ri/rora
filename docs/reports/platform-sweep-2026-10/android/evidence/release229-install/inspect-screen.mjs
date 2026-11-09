import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const expression = `(()=>{
 const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight};
 return {route:location.pathname,focus:document.activeElement?.tagName,
 mainFeed:!!document.querySelector('.main-feed-page,.main-packet-list'),
 aestheticFeed:!!document.querySelector('[data-role="feed-masonry"]'),
 feedCards:document.querySelectorAll('[data-role="feed-card"]').length,
 feedImagesLoaded:Array.from(document.querySelectorAll('[data-role="feed-masonry"] img')).filter(e=>e.complete&&e.naturalWidth>0).length,
 dialogs:document.querySelectorAll('[role="dialog"]').length,
 controls:Array.from(document.querySelectorAll('button,a')).filter(visible).map(e=>({tag:e.tagName,label:e.getAttribute('aria-label')||e.getAttribute('title')||e.textContent?.trim().slice(0,60),href:e.getAttribute('href')})).filter(e=>/feed|verse|aesthetic|enter|exit|back/i.test(e.label||''))};
})()`;
const result=JSON.parse(execFileSync('node',['C:/Users/Joshua/rora-device-tools/android/phone.mjs','web','eval',expression],{encoding:'utf8'}));
if(!result.ok)throw Error('Screen inspection failed');
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result)+'\n');
