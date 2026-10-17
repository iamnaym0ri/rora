// Read-only current DOM/media and per-card draft props; never play, upload or mutate.
const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(s||''))))).map(x=>x.toString(16).padStart(2,'0')).join('');
const cards=await Promise.all([...document.querySelectorAll('.main-chat-compose-file')].map(async e=>{
let f=e[Object.keys(e).find(k=>k.startsWith('__reactFiber$'))],draft;
for(let i=0;f&&i<10;i++,f=f.return){const p=f.memoizedProps;if(p?.draft){draft=p.draft;break}const ds=p?.files;if(ds){draft=ds.find(d=>d.name===e.querySelector('.main-chat-compose-file-name')?.textContent);break}}
const v=e.querySelector('video'),img=e.querySelector('img'),url=v?.currentSrc||img?.currentSrc;
return {name:e.querySelector('.main-chat-compose-file-name')?.textContent,rect:rect(e),draftSize:draft?.file?.size??draft?.size,draftType:draft?.file?.type??draft?.type,urlHash:await hash(url),scheme:url?.split(':')[0],video:v?{readyState:v.readyState,error:v.error?.code??null,width:v.videoWidth,height:v.videoHeight,duration:v.duration,time:v.currentTime,paused:v.paused,ended:v.ended,controls:v.controls,rect:rect(v)}:null,image:img?{complete:img.complete,width:img.naturalWidth,height:img.naturalHeight,rect:rect(img)}:null};}));
return {at:new Date().toISOString(),path:location.pathname,cards,composerChars:document.querySelector('.main-chat-compose-textarea')?.value.length,placeholder:document.querySelector('.main-chat-compose-textarea')?.placeholder,fileInputMultiple:document.querySelector('input[type=file]')?.multiple};
