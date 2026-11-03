import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const expression=`(async()=>{
 const id='2711a9ae-1fc4-4890-af04-9d004551867e';
 const root=document.getElementById('root'),key=Object.keys(root).find(k=>k.startsWith('__reactContainer')),stack=[root[key]?.stateNode?.current||root[key]],seen=new Set();let m;
 while(stack.length&&!m){const n=stack.pop();if(!n||seen.has(n))continue;seen.add(n);let h=n.memoizedState;const hs=new Set();while(h&&typeof h==='object'&&!hs.has(h)){hs.add(h);if(Array.isArray(h.memoizedState))m=h.memoizedState.find(x=>x?.id===id)||m;h=h.next}if(n.child)stack.push(n.child);if(n.sibling)stack.push(n.sibling)}
 if(!m||!m.text?.includes('[sweep-test] R224')&&!m.content?.includes('[sweep-test] R224'))throw Error('Own test message absent');
 const url=m.attachments[0].url,u=new URL(url,location.href);if(u.protocol!=='https:'||u.hostname!=='api.rorasocial.com')throw Error('Unexpected media origin');
 const r=await fetch(url,{credentials:'include'}),data=await r.arrayBuffer();
 const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',s))).map(b=>b.toString(16).padStart(2,'0')).join('');
 const node=document.querySelector('[data-msg-id="'+id+'"]');
 return {id,at:new Date().toISOString(),admission:m._moderation,remoteStatus:r.status,contentType:r.headers.get('content-type'),bytes:data.byteLength,bytesSha256:await hash(data),urlSha256:await hash(new TextEncoder().encode(url)),images:await Promise.all([...node.querySelectorAll('img')].map(async i=>({loaded:i.complete&&i.naturalWidth>0,local:(i.currentSrc||i.src).startsWith('blob:'),canonical:i.currentSrc===url||i.src===url,width:i.naturalWidth,blobHash:(i.currentSrc||i.src).startsWith('blob:')?await hash(await (await fetch(i.currentSrc||i.src)).arrayBuffer()):null})))};
})()`;
const r=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','web','eval',expression],{encoding:'utf8'}));
writeFileSync(new URL('room-media.json',import.meta.url),JSON.stringify(r,null,2)+'\n');process.stdout.write(JSON.stringify(r)+'\n');
