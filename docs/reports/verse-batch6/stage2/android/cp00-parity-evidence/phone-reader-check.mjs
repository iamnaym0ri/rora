import { execFileSync } from 'node:child_process';
import { writeFileSync, appendFileSync, readFileSync } from 'node:fs';
const holder='android-managed VERSE-B6S2 android-mvodxfiu-ynnwu';
const log='phone-actions.jsonl';
function phone(...args) {
  const r=JSON.parse(execFileSync(process.execPath,['fixture-phone.mjs',...args,'--as',holder],{encoding:'utf8',timeout:30000}));
  appendFileSync(log,JSON.stringify({args,result:r})+'\n');
  if(!r.ok)throw Error(r.error);
  return r.value ?? r;
}
function control(label) {
  const clock = phone('web','eval',`[...document.querySelectorAll('button')].some(b=>b.textContent==='Advance fixture time 28 minutes')`);
  if(clock === true)phone('web','tap',`[...document.querySelectorAll('button')].find(b=>b.textContent==='Advance fixture time 28 minutes')`);
  // Locate afresh. Touch the upper part of this test-only button so the
  // system navigation overlay at the bottom cannot intercept its centre.
  const p=phone('web','eval',`(()=>{const b=[...document.querySelectorAll('aside[aria-label="CP00 fixture controls"] button')].find(b=>(b.getAttribute('aria-label')||b.textContent)===${JSON.stringify(label)});const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x:Math.round(x*devicePixelRatio),y:Math.round(y*devicePixelRatio),onTop:b.contains(document.elementFromPoint(x,y))}})()`);
  if(!p.onTop)throw Error('Fixture control covered');
  phone('tap',String(p.x),String(p.y));
}
const start=Number(process.argv[2]||0);
const metrics=start ? JSON.parse(readFileSync('phone-reader-metrics.json','utf8')) : [];
const slugs=['night-margins','reading-room-0','broadsheet-0'];
for(const slug of slugs.slice(start)){
  if(slug!=='night-margins'){
    if(slug!==slugs[start])control('Next fixture');
    const ready=`[...document.querySelectorAll('button')].some(b=>b.textContent.trim().startsWith('The shape of a quiet morning') && b.getBoundingClientRect().width)`;
    for(let i=0;i<8&&!phone('web','eval',ready);i++)await new Promise(r=>setTimeout(r,500));
    phone('web','tap',`[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith('The shape of a quiet morning') && b.getBoundingClientRect().width && b.getBoundingClientRect().top < innerHeight)`);
  }
  for(const scale of [100,130,200,100]){
    control(`Fixture ${scale}%`);
    const value=phone('web','eval',`(()=>{const h=document.querySelector('.rd-chrome'),t=h.querySelector('.nm'),b=h.querySelector('.rd-phone-back'),r=document.createRange();r.selectNodeContents(t);const rect=e=>e?.getBoundingClientRect().toJSON();return {route:location.pathname+location.search,origin:location.origin,scale:document.documentElement.dataset.roraTextScale||'1',title:t.textContent,font:getComputedStyle(t).fontSize,header:rect(h),titleBox:rect(t),fragments:[...r.getClientRects()].map(x=>({x:x.x,y:x.y,width:x.width,height:x.height})),back:rect(b),glyph:rect(b.querySelector('svg')),menu:rect(h.querySelector('.rd-phone-menu')),paper:rect(h.querySelector('.rd-phone-paper')),outer:document.documentElement.scrollWidth-innerWidth,edgeHits:[3,45].map(x=>document.elementFromPoint(x,b.getBoundingClientRect().y+22)?.closest('button')===b)}})()`);
    if(!value.route.includes(slug)||value.scale!==String(scale/100))throw Error('Wrong fixture or scale');
    metrics.push({slug,requestedScale:scale,...value});
    phone('shot',`phone-${slug}-${scale}.png`);
  }
  // The added leftmost strip must receive real native touch and navigate Back.
  const p=phone('web','eval',`(()=>{const b=document.querySelector('.rd-phone-back'),r=b.getBoundingClientRect(),x=r.x+1,y=r.y+r.height/2;return {x:Math.round(x*devicePixelRatio),y:Math.round(y*devicePixelRatio),onTop:document.elementFromPoint(x,y)?.closest('button')===b}})()`);
  if(!p.onTop)throw Error('Back extension covered');
  phone('tap',String(p.x),String(p.y));
  const back=phone('web','eval',`({route:location.pathname+location.search,work:!!document.querySelector('.rd-phone-paper')})`);
  if(back.work)throw Error('Native Back extension did not return');
  metrics.push({slug,nativeBackExtension:back});
  writeFileSync('phone-reader-metrics.json',JSON.stringify(metrics,null,2)+'\n');
}
control('Next fixture');
process.stdout.write(JSON.stringify(phone('web','eval',`({route:location.pathname,buttons:[...document.querySelectorAll('button')].map(b=>({text:b.textContent.trim().slice(0,70),aria:b.getAttribute('aria-label'),class:b.className})).slice(0,25)})`),null,2));
