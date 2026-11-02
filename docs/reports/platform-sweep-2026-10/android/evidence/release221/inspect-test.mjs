// Read only: inspect the one tagged test row. No response/request interception.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const name=process.argv[2];
if(!/^[a-z-]+$/.test(name))throw Error('Invalid evidence name');
const expression=`(()=>{
 const tag='[sweep-test] R221 Android';
 const root=document.getElementById('root');const key=Object.keys(root).find(k=>k.startsWith('__reactContainer'));
 const stack=[root[key]?.stateNode?.current||root[key]],seen=new Set(),test=[];let thread;
 while(stack.length){const n=stack.pop();if(!n||seen.has(n))continue;seen.add(n);
  const p=n.memoizedProps;
  const hookMessages=[];let h=n.memoizedState;const hooks=new Set();
  while(h&&typeof h==='object'&&!hooks.has(h)){hooks.add(h);if(Array.isArray(h.memoizedState))hookMessages.push(...h.memoizedState);h=h.next;}
  for(const v of [p?.message,...(Array.isArray(p?.messages)?p.messages:[]),...hookMessages]){
   if(v&&String(v.body||v.text||'').includes(tag))test.push({id:v.id,senderId:v.senderId,threadId:v.threadId,pending:v.pending===true,failed:v.failed===true,moderation:v._moderation,admission:v.admissionStatus,visibility:v.visibility});
  }
  if(p?.selectedMainThreadId)thread=p.selectedMainThreadId;
  if(n.child)stack.push(n.child);if(n.sibling)stack.push(n.sibling);
 }
 const rows=[...document.querySelectorAll('[data-message-id]')].filter(e=>e.textContent.includes(tag));
 return {route:location.pathname,thread,rows:rows.map(e=>({id:e.dataset.messageId,scanLabel:/checking|under review|delivering/i.test(e.textContent),failed:/couldn't be sent|not sent/i.test(e.textContent),images:[...e.querySelectorAll('img')].map(i=>({loaded:i.complete&&i.naturalWidth>0,local:(i.currentSrc||i.src).startsWith('blob:')}))})),test:[...new Map(test.map(m=>[m.id,m])).values()],composerEmpty:document.querySelector('textarea[aria-label="Message"]')?.value==='',attachments:document.querySelectorAll('.main-chat-compose img').length};
})()`;
const result=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','web','eval',expression],{encoding:'utf8'}));
writeFileSync(new URL(name+'.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result)+'\n');
