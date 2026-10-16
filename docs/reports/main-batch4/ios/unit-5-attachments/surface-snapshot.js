// Read-only inspection. Never activate inputs, pick files, upload or mutate drafts.
const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom};};
const visible=e=>{const r=rect(e);return r.width&&r.height&&r.bottom>0&&r.y<innerHeight&&getComputedStyle(e).visibility!=='hidden';};
const props=(e,key)=>{let f=e&&e[Object.keys(e).find(k=>k.startsWith('__reactFiber$'))];for(let i=0;f&&i<60;i++,f=f.return){if(Object.hasOwn(f.memoizedProps||{},key))return f.memoizedProps[key];}return null;};
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(s||''))))).map(x=>x.toString(16).padStart(2,'0')).join('');
const composer=document.querySelector('.main-chat-compose');const files=props(composer,'composerFiles')||[];
return {at:new Date().toISOString(),path:location.pathname,search:location.search,scrollY,visualHeight:visualViewport.height,offsetTop:visualViewport.offsetTop,
 fields:[...document.querySelectorAll('input,textarea')].filter(e=>e.type==='file'||visible(e)).map(e=>({tag:e.tagName,type:e.type,aria:e.getAttribute('aria-label'),rect:rect(e),valueLength:e.type==='file'?null:e.value.length,multiple:e.multiple||false,accept:e.accept||null,selectedFiles:e.type==='file'?e.files?.length:null})),
 buttons:[...document.querySelectorAll('button,a,[role=button]')].filter(visible).map(e=>({label:e.getAttribute('aria-label'),rect:rect(e),disabled:!!e.disabled,role:e.getAttribute('role'),class:String(e.className||'')})),
 threads:[...document.querySelectorAll('.main-thread-row')].filter(visible).map((e,index)=>({index,rect:rect(e),selected:e.classList.contains('is-selected')})),
 composer:{rect:rect(composer),mode:props(composer,'activeMode'),canReply:props(composer,'composerCanReply'),canMedia:props(composer,'composerCanSendMedia'),activeSending:props(composer,'activeSending'),canSend:props(composer,'canSendNow'),textChars:props(composer,'composerText')?.length??null,
 files:await Promise.all(files.map(async f=>({idHash:await hash(f.id),name:f.name,nameHash:await hash(f.name),size:f.file?.size??f.size,type:f.file?.type??f.type,previewScheme:f.previewUrl?new URL(f.previewUrl,location.href).protocol:null,previewHash:await hash(f.previewUrl),filePresent:f.file instanceof File}))),
 cards:[...document.querySelectorAll('.main-chat-compose-file')].map(e=>({rect:rect(e),text:e.querySelector('span')?.textContent,imageCount:e.querySelectorAll('img').length,videoCount:e.querySelectorAll('video').length,buttons:[...e.querySelectorAll('button')].map(x=>({label:x.getAttribute('aria-label'),rect:rect(x)}))})),
 },
 dialogs:[...document.querySelectorAll('[role=dialog]')].filter(visible).map(e=>({aria:e.getAttribute('aria-label'),rect:rect(e)})),inertCount:document.querySelectorAll('[inert]').length,
 activeEditable:!!document.activeElement?.matches('input,textarea,[contenteditable=true]'),entry:[...document.scripts].map(e=>e.src).filter(Boolean)};
