const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),frames=async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);};
const wait=async test=>{const end=performance.now()+8000;while(!test()){if(performance.now()>end)throw Error('Readiness bound expired');await sleep(60);}};
if(document.querySelector('[role=dialog]')||document.activeElement?.matches('input,textarea'))throw Error('Busy owner boundary');
const before=localStorage.getItem('rora.recovery.v1'),out={at:new Date().toISOString(),R:'8de78a8b100e91055ed02401c9864bdb53af21c2',method:'Wait for actual protected-media readiness and CSS fade completion; no arbitrary product delay or mutation'};
try{
 const comment=[...document.querySelectorAll('.main-media-tile-action')].find(b=>/^2 comments$/.test(b.getAttribute('aria-label')||''));if(!comment)throw Error('Existing Aesthetic comment trigger missing');comment.click();await wait(()=>document.querySelectorAll('.main-comments-sheet .main-media-comment-head img').length===2);
 const sheet=document.querySelector('.main-comments-sheet');
 await wait(()=>[...sheet.querySelectorAll('.main-media-comment-head img')].every(img=>img.dataset.mediaState==='ready'&&img.naturalWidth>0&&parseFloat(getComputedStyle(img).opacity)>.99));
 out.avatars=[...sheet.querySelectorAll('.main-media-comment-head img')].map(img=>({state:img.dataset.mediaState,complete:img.complete,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,rect:img.getBoundingClientRect().toJSON(),opacity:getComputedStyle(img).opacity,visibility:getComputedStyle(img).visibility,blobTransport:img.currentSrc.startsWith('blob:')}));
 out.genericName={size:getComputedStyle(sheet.querySelector('.main-media-comment-head p')).fontSize,weight:getComputedStyle(sheet.querySelector('.main-media-comment-head p')).fontWeight};
 sheet.querySelector('[aria-label=Close]').click();await wait(()=>!sheet.isConnected);
 const share=[...document.querySelectorAll('.main-media-tile-action')].find(b=>/share/i.test(b.getAttribute('aria-label')||''));share.click();await wait(()=>document.querySelectorAll('.main-share-recipient-list > button').length===5);
 const card=document.querySelector('.main-share-sheet-card'),chrome=card.querySelector('.main-share-sheet-chrome'),list=card.querySelector('.main-share-recipient-list'),input=card.querySelector('input[type=search]');await frames();
 card.scrollTop+=list.getBoundingClientRect().bottom-card.getBoundingClientRect().bottom+12;await frames();
 const cb=card.getBoundingClientRect(),lb=list.getBoundingClientRect(),ib=input.getBoundingClientRect(),rows=[...list.children];
 out.visiblePicker={card:cb.toJSON(),list:lb.toJSON(),search:ib.toJSON(),header:chrome.getBoundingClientRect().toJSON(),firstFourFullyVisible:rows.slice(0,4).every(r=>{const b=r.getBoundingClientRect();return b.top>=lb.top-1&&b.bottom<=lb.bottom+1&&b.top>=cb.top&&b.bottom<=cb.bottom;}),searchVisible:ib.top>=chrome.getBoundingClientRect().bottom&&ib.bottom<=cb.bottom,internalOverflow:list.scrollHeight>list.clientHeight};
 list.scrollTop=list.scrollHeight;await frames();const last=rows.at(-1).getBoundingClientRect();out.visiblePicker.fifthReachable=last.bottom<=list.getBoundingClientRect().bottom+1;
 card.querySelector('.main-share-sheet-close').click();await wait(()=>!card.isConnected);
}catch(error){out.error=String(error.message||error).slice(0,160);}
finally{document.querySelector('.main-comments-sheet [aria-label=Close]')?.click();document.querySelector('.main-share-sheet-close')?.click();await wait(()=>!document.querySelector('.main-comments-sheet,.main-share-sheet-card'));await frames();out.cleanup={journalUnchanged:before===localStorage.getItem('rora.recovery.v1'),dialogs:document.querySelectorAll('[role=dialog]').length,inert:document.querySelectorAll('[inert]').length,editable:!!document.activeElement?.matches('input,textarea')};}
return out;
