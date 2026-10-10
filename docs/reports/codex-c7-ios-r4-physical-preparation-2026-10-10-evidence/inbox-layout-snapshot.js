// One-shot readonly observation after owner action. No focus, scroll, click,
// network request, listener, timer, storage mutation or persistent collector.
const rect = el => {
  if (!el) return null;
  const r=el.getBoundingClientRect();
  return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};
};
const observe = el => {
  const r=rect(el), s=getComputedStyle(el);
  const x=r.x+r.width/2,y=r.y+r.height/2;
  const hit=(x>=0&&y>=0&&x<innerWidth&&y<innerHeight)?document.elementFromPoint(x,y):null;
  let withinClips=r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;
  for(let parent=el.parentElement;parent;parent=parent.parentElement){
    const c=parent.getBoundingClientRect(),cs=getComputedStyle(parent);
    if(cs.overflowX!=="visible")withinClips=withinClips&&r.x>=c.left-1&&r.right<=c.right+1;
    if(cs.overflowY!=="visible")withinClips=withinClips&&r.y>=c.top-1&&r.bottom<=c.bottom+1;
  }
  const range=document.createRange();range.selectNodeContents(el);
  return {rect:r,fontSize:s.fontSize,lineHeight:s.lineHeight,textSizeAdjust:s.webkitTextSizeAdjust,
    glyphBounds:rect(range),visible:s.visibility!=='hidden'&&s.display!=='none'&&r.width>0&&r.height>0,
    withinClips,centerHitsSelf:!!hit&&(hit===el||el.contains(hit)),clientWidth:el.clientWidth,scrollWidth:el.scrollWidth};
};
const sheet=document.querySelector('.main-inbox-overlay.is-visible');
const tabs=[...document.querySelectorAll('.main-inbox-tab')].map(el=>({id:el.id,label:el.innerText,selected:el.getAttribute('aria-selected'),...observe(el)}));
const fixtureFor=el=>{
  const key=Object.keys(el).find(k=>k.startsWith('__reactFiber$'));
  let f=key?el[key]:null;
  for(let n=0;f&&n<12;n++,f=f.return){
    const e=f.memoizedProps?.event;
    if(e&&typeof e==='object')return {id:e.id,type:e.event_type||e.type,bucket:e.bucket,sourceDomain:e.source_domain};
  }
  return null;
};
const rows=[...document.querySelectorAll('.main-inbox-row')].map(el=>({fixture:fixtureFor(el),classes:el.className,...observe(el),
  metadata:[...el.querySelectorAll('.main-inbox-row-meta span')].map(x=>({label:x.innerText,...observe(x)})),
  footer:el.querySelector('.main-inbox-row-footer')?observe(el.querySelector('.main-inbox-row-footer')):null,
  controls:[...el.querySelectorAll('.main-inbox-row-actions button')].map(x=>({label:x.getAttribute('aria-label')||x.innerText,...observe(x)}))}));
const list=document.querySelector('.main-inbox-list');
return {at:new Date().toISOString(),origin:location.origin,viewport:{width:innerWidth,height:innerHeight,scale:visualViewport?.scale},
  textScale:{rootInlineAdjust:document.documentElement.style.webkitTextSizeAdjust,rootComputedAdjust:getComputedStyle(document.documentElement).webkitTextSizeAdjust,rootFontSize:getComputedStyle(document.documentElement).fontSize,rootClasses:document.documentElement.className},
  sheet:sheet?observe(sheet):null,tabs,list:list?{...observe(list),scrollTop:list.scrollTop,scrollHeight:list.scrollHeight,clientHeight:list.clientHeight}:null,
  rows,activeElement:{tag:document.activeElement?.tagName,id:document.activeElement?.id},
  limits:'DOM observations do not establish physical taps, VoiceOver focus/speech, OS text setting, or touch/swipe success. Owner observation required.'};
