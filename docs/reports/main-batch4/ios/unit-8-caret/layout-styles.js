// Read-only source/geometry correlation. No focus, selection, DOM or style writes.
const input=document.querySelector('.main-comments-sheet textarea');
const chain=[];
for(let n=input;n;n=n.parentElement){const s=getComputedStyle(n),r=n.getBoundingClientRect();chain.push({tag:n.tagName,class:n.className,rect:{x:r.x,y:r.y,width:r.width,height:r.height},transform:s.transform,transition:s.transition,position:s.position,overflow:s.overflow,half:s.getPropertyValue('--sheet-half-height'),full:s.getPropertyValue('--sheet-full-height'),keyboard:n.getAttribute('data-mobile-keyboard')});}
const sheet=document.querySelector('.main-comments-sheet');
let resource=null,packet=null;
const key=sheet&&Object.keys(sheet).find(k=>k.startsWith('__reactFiber$'));
for(let f=key?sheet[key]:null;f;f=f.return){const p=f.memoizedProps;if(p?.resource?.workId){resource={key:p.resource.key,verseId:p.resource.verseId,workId:p.resource.workId,recipe:p.resource.recipe};}if(p?.post?.contentId){packet={contentId:p.post.contentId,verseId:p.post.verse?.verseId};}}
return {at:new Date().toISOString(),path:location.pathname,resource,packet,chain};
