const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value||'')))).map(x=>x.toString(16).padStart(2,'0')).join('');
const before=localStorage.getItem('rora.recovery.v1');
if(document.querySelector('[role=dialog]')||document.activeElement?.matches('input,textarea'))throw Error('Busy owner boundary');
const result={at:new Date().toISOString(),R:'718d27d625d889d4d29ff77396d7c0a43f892605',method:'Installed WKWebView read-only UI observation; inspector activation, no trusted physical gesture'};
const settle=async node=>{await Promise.race([Promise.all(node.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))),sleep(1500)]);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);};
try{
 document.querySelector('[aria-label="Open Search users"]').click();await sleep(100);
 const s=document.querySelector('.main-mobile-search-sheet');await settle(s);
 result.searchSettled={rect:s.getBoundingClientRect().toJSON(),transform:getComputedStyle(s).transform,paddingBottom:getComputedStyle(s).paddingBottom,handle:s.querySelector('.main-mobile-sheet-handle').getBoundingClientRect().toJSON(),body:s.querySelector('.main-mobile-sheet-body').getBoundingClientRect().toJSON()};
 s.querySelector('[aria-label=Close]').click();await sleep(400);
 const comment=[...document.querySelectorAll('.main-media-tile-action')].find(b=>/^\d+ comments?$/.test(b.getAttribute('aria-label')||''));comment.click();await sleep(700);
 const sheet=document.querySelector('.main-comments-sheet');await settle(sheet);
 result.commenters=[];
 for(const img of sheet.querySelectorAll('.main-media-comment-head img')){
   const fiberKey=Object.keys(img).find(k=>k.startsWith('__reactFiber$'));let fiber=img[fiberKey],row=null;
   for(let i=0;fiber&&i<24;i++,fiber=fiber.return){if(fiber.memoizedProps?.row?.id!=null){row=fiber.memoizedProps.row;break;}}
   const src=row?.author?.avatar?.src||img.currentSrc||img.src;let u;try{u=new URL(src)}catch{}
   result.commenters.push({commentId:row?.id,postId:row?.postId,subaccountId:row?.author?.subaccountId||row?.subaccountId,userId:row?.userId,personaPresent:!!row?.author,avatarReferenceSha256:await hash(src),avatarHost:u?.host,avatarPath:u?.pathname,imageComplete:img.complete,naturalWidth:img.naturalWidth,mediaState:img.dataset.mediaState});
 }
 sheet.querySelector('[aria-label=Close]').click();await sleep(400);
 const share=[...document.querySelectorAll('.main-media-tile-action')].find(b=>/share/i.test(b.getAttribute('aria-label')||''));
 if(!share)throw Error('No existing share trigger');share.click();await sleep(900);
 const card=document.querySelector('.main-share-sheet-card');if(!card)throw Error('Share sheet missing');await settle(card);
 const head=card.querySelector('.main-share-sheet-head'),handle=card.querySelector('.main-share-sheet-handle'),friends=card.querySelector('.main-share-sheet-friends');
 card.scrollTop=180;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
 const r=card.getBoundingClientRect(),h=handle.getBoundingClientRect(),t=head.getBoundingClientRect();
 result.share={rect:r.toJSON(),scrollTop:card.scrollTop,scrollHeight:card.scrollHeight,head:t.toJSON(),handle:h.toJSON(),headBackground:getComputedStyle(head).backgroundColor,handleBackground:getComputedStyle(handle).backgroundColor,
   gapUnderGripAtLeft:document.elementsFromPoint(r.left+24,h.top+h.height/2).slice(0,4).map(n=>n.className),
   friends:friends?{count:friends.children.length,rect:friends.getBoundingClientRect().toJSON(),overflow:getComputedStyle(friends).overflowY,clientHeight:friends.clientHeight,scrollHeight:friends.scrollHeight}:null,
   recipientSearchInputs:card.querySelectorAll('input[type=search]').length};
}finally{
 document.querySelector('.main-share-sheet-head [aria-label="Close share sheet"]')?.click();document.querySelector('.main-comments-sheet [aria-label=Close]')?.click();document.querySelector('.main-mobile-search-sheet [aria-label=Close]')?.click();await sleep(600);
 result.cleanup={journalUnchanged:before===localStorage.getItem('rora.recovery.v1'),dialogs:document.querySelectorAll('[role=dialog]').length,inert:document.querySelectorAll('[inert]').length,editable:document.activeElement?.matches('input,textarea'),keyboard:document.querySelector('.main-shell-root')?.getAttribute('data-mobile-keyboard')};
}
return result;
