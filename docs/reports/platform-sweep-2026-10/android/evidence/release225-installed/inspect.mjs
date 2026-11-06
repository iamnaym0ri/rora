import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const name=process.argv[2];if(!/^[a-z0-9-]+$/.test(name))throw Error('Bad name');
const expression=`(()=>{
 const tag='[sweep-test] R225',root=document.getElementById('root'),key=Object.keys(root).find(k=>k.startsWith('__reactContainer'));
 const stack=[root[key]?.stateNode?.current||root[key]],seen=new Set(),test=[],scopes=[];
 const scalar=new Set(['id','postId','workId','messageId','senderId','senderSubaccountId','authorId','authorSubaccountId','threadId','verseId','roomId','state','status','stage','reason','releasedAt','createdAt','visibility','available','pending','failed','admissionStatus','viewerVisibility','likeCount','likesCount','commentCount','commentsCount']);
 const safe=v=>v&&typeof v==='object'?Object.fromEntries(Object.entries(v).flatMap(([k,x])=>scalar.has(k)&&['string','number','boolean'].includes(typeof x)?[[k,x]]:x&&typeof x==='object'&&!Array.isArray(x)&&['review','admission','moderation','_moderation','publication','availability'].includes(k)?[[k,safe(x)]]:[])):undefined;
 while(stack.length){const n=stack.pop();if(!n||seen.has(n))continue;seen.add(n);const p=n.memoizedProps;
  const values=[p?.message,p?.post,p?.work,...(Array.isArray(p?.messages)?p.messages:[]),...(Array.isArray(p?.posts)?p.posts:[]),...(Array.isArray(p?.works)?p.works:[])];
  let h=n.memoizedState;const hs=new Set();while(h&&typeof h==='object'&&!hs.has(h)){hs.add(h);if(Array.isArray(h.memoizedState))values.push(...h.memoizedState);else values.push(h.memoizedState);h=h.next;}
  for(const v of values)if(v&&typeof v==='object'&&['title','caption','body','text','content'].some(k=>typeof v[k]==='string'&&v[k].includes(tag)))test.push(safe(v));
  if(p?.target?.verseId)scopes.push(safe(p.target));if(n.child)stack.push(n.child);if(n.sibling)stack.push(n.sibling);
 }
 const text=document.body.textContent;return {route:location.pathname,query:location.search,test:[...new Map(test.map(x=>[JSON.stringify(x),x])).values()],scopes:[...new Map(scopes.map(x=>[JSON.stringify(x),x])).values()],tagPresent:text.includes(tag),scanNotice:/Your post is in review|awaiting review|Awaiting human review/.test(text),inputs:[...document.querySelectorAll('textarea,input[type=text]')].map(e=>({label:e.getAttribute('aria-label'),tag:e.value.includes(tag),empty:e.value===''})),testDom:[...document.querySelectorAll('[data-message-id]')].filter(e=>e.textContent.includes(tag)).map(e=>({id:e.dataset.messageId,scanLabel:/checking|under review|delivering/i.test(e.textContent),images:[...e.querySelectorAll('img')].map(i=>({loaded:i.complete&&i.naturalWidth>0,local:(i.currentSrc||i.src).startsWith('blob:')}))}))};
})()`;
const result=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','web','eval',expression],{encoding:'utf8'}));
writeFileSync(new URL(name+'.json',import.meta.url),JSON.stringify(result,null,2)+'\n');process.stdout.write(JSON.stringify(result)+'\n');
