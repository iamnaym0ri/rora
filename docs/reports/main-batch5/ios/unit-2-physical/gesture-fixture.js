// Isolated on-device feasibility fixture, NOT shipped client implementation.
// Covers Main with synthetic media; never reads or writes product data or sends requests.
if (window.__b5Fixture) throw new Error('Fixture already present');
const root = document.createElement('div');
root.id = 'b5-native-gesture-fixture';
root.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#080808;color:white;font:16px system-ui;overflow:hidden;touch-action:none';
const title = document.createElement('div'); title.textContent = 'B5 isolated native gesture fixture';
title.style.cssText='position:absolute;top:100px;left:30px'; root.append(title);
const canvas = document.createElement('canvas'); canvas.width=320;canvas.height=180;
const ctx=canvas.getContext('2d'); let frame=0,raf=0;
const draw=()=>{ctx.fillStyle='#4e1430';ctx.fillRect(0,0,320,180);ctx.fillStyle='#d9f77f';ctx.fillRect(frame++%280,20,40,120);ctx.fillStyle='white';ctx.font='22px sans-serif';ctx.fillText('LOCAL FIXTURE',70,160);raf=requestAnimationFrame(draw);};draw();
const image=document.createElement('img');image.src=canvas.toDataURL();image.alt='Synthetic image';
const video=document.createElement('video');video.muted=true;video.loop=true;video.playsInline=true;
for(const [element,top] of [[image,190],[video,400]]) {element.style.cssText=`position:absolute;left:57px;top:${top}px;width:300px;height:180px;object-fit:cover;touch-action:none;will-change:transform`;root.append(element);}
document.body.append(root);
const stream=canvas.captureStream(24);const recorder=new MediaRecorder(stream);const chunks=[];
const recorded=new Promise(resolve=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=resolve;});
recorder.start();await new Promise(resolve=>setTimeout(resolve,1200));recorder.stop();await recorded;
stream.getTracks().forEach(track=>track.stop());cancelAnimationFrame(raf);
const mediaURL=URL.createObjectURL(new Blob(chunks,{type:recorder.mimeType}));video.src=mediaURL;await video.play();
let active=null,scale=1,drag=null,order=['A','B'],clicks=0;
let samples=[],events=[],label='ready';
const chips=document.createElement('div');chips.style.cssText='position:absolute;top:650px;left:57px;width:300px;display:flex;gap:12px';
const renderChips=()=>{chips.replaceChildren(...order.map(id=>{const e=document.createElement('div');e.dataset.item=id;e.textContent='Fixture '+id;e.style.cssText='width:144px;height:70px;display:grid;place-items:center;background:#222;border:1px solid #aaa;border-radius:12px;touch-action:none';return e;}));};renderChips();root.append(chips);
const midpoint=touches=>({x:(touches[0].clientX+touches[1].clientX)/2,y:(touches[0].clientY+touches[1].clientY)/2});
const distance=touches=>Math.hypot(touches[1].clientX-touches[0].clientX,touches[1].clientY-touches[0].clientY);
root.addEventListener('touchstart',e=>{events.push({type:e.type,trusted:e.isTrusted,touches:e.touches.length});if(e.touches.length!==2)return;
 const element=e.target.closest('img,video');if(!element)return;e.preventDefault();
 const start=midpoint(e.touches),rect=element.getBoundingClientRect();active={element,start,distance:distance(e.touches)};
 element.style.transition='none';element.style.zIndex='2';element.style.transformOrigin=`${start.x-rect.left}px ${start.y-rect.top}px`;root.style.background='#000';
},{passive:false});
root.addEventListener('touchmove',e=>{if(!active||e.touches.length!==2)return;e.preventDefault();
 const mid=midpoint(e.touches);scale=distance(e.touches)/active.distance;
 active.element.style.transform=`translate(${mid.x-active.start.x}px,${mid.y-active.start.y}px) scale(${scale})`;
},{passive:false});
const release=()=>{if(!active)return;active.element.style.transition='transform 250ms ease-out';active.element.style.transform='none';active.element.style.zIndex='';active=null;scale=1;root.style.background='#080808';};
root.addEventListener('touchend',release);root.addEventListener('touchcancel',release);
chips.addEventListener('pointerdown',e=>{const node=e.target.closest('[data-item]');if(node){drag={id:node.dataset.item,x:e.clientX};chips.setPointerCapture(e.pointerId);}});
chips.addEventListener('pointermove',e=>{if(!drag)return;e.preventDefault();if(Math.abs(e.clientX-drag.x)>50){const next=e.clientX>207?['B','A']:['A','B'];if(next.join()!==order.join()){order=next;renderChips();events.push({type:'fixture-reorder',trusted:e.isTrusted,order:[...order]});}}});
chips.addEventListener('pointerup',()=>{drag=null;});
root.addEventListener('click',e=>{clicks++;e.preventDefault();e.stopPropagation();});
let monitor=0;
const sample=()=>{if(samples.length<1800)samples.push({t:performance.now(),scale,viewportScale:visualViewport.scale,outerX:scrollX,outerY:scrollY,feedScroll:document.querySelector('.main-packet-list')?.scrollTop,image:image.getBoundingClientRect().toJSON(),video:video.getBoundingClientRect().toJSON(),paused:video.paused,time:video.currentTime});monitor=requestAnimationFrame(sample);};sample();
window.__b5Fixture={
 reset:next=>{samples=[];events=[];clicks=0;label=next;return {label,paused:video.paused,order:[...order]};},
 pause:()=>{video.pause();return {paused:video.paused};},
 result:()=>({label,samples,events,clicks,order:[...order],videoType:recorder.mimeType,duration:video.duration}),
 destroy:()=>{const result=window.__b5Fixture.result();cancelAnimationFrame(monitor);video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(mediaURL);root.remove();delete window.__b5Fixture;return result;}
};
return {ready:true,videoType:recorder.mimeType,duration:video.duration,paused:video.paused,coordinates:{image:[207,280],video:[207,490],drag:[130,685,280,685]}};
