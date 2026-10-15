// Read-only dependency gate using the preserved installed session. No credentials leave the WebView.
if (location.origin !== 'capacitor://app.rorasocial.com') throw Error('Unexpected installed origin');
if (document.querySelector('[role=dialog]') || document.activeElement?.matches('input,textarea,[contenteditable=true]')) throw Error('Busy owner boundary');
const before = localStorage.getItem('rora.recovery.v1');
const output = {at:new Date().toISOString(),installedBaseline:'R11',reads:[],comments:[],media:[],missingRecipes:[],socialWrites:0,credentialsExported:false};
const digest = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',value))).map(x=>x.toString(16).padStart(2,'0')).join('');
const read = async (path,label) => {
 const start=performance.now(), response=await fetch('https://api.rorasocial.com'+path,{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(7000)});
 let data;try{data=await response.json();}catch{data={};}
 output.reads.push({label,path:path.split('?')[0],status:response.status,elapsedMs:Math.round(performance.now()-start),requestId:response.headers.get('x-request-id'),code:data?.code});
 if(!response.ok)throw Error('Dependency gate: '+label+' returned '+response.status);
 return data;
};
try {
 const me=await read('/rora/main/me','account');output.account=me?.user?.id;
 if(!output.account)throw Error('Authenticated account missing');
 const feed=await read('/rora/main/feed/joined-verses?limit=10','joined Feed');
 const packets=Array.isArray(feed.packets)?feed.packets:[];output.packetCount=packets.length;
 const recipe=p=>String(p.payload?.extra?.feedPresentation?.recipeKey||p.verse?.recipeKey||p.nav?.params?.recipeKey||'').toLowerCase();
 const urls=new Map();
 for(const kind of ['aesthetics','reader','showcase_wall']){
  const eligible=packets.filter(p=>recipe(p)===kind || kind==='aesthetics' && !['reader','showcase_wall'].includes(recipe(p)));
  const p=eligible.find(p=>Number(p.meta?.commentCount)>0)||eligible[0];
  if(!p){output.missingRecipes.push(kind);continue;}
  const verseId=p.verse?.verseId??p.nav?.params?.verseId??p.payload?.extra?.verseId;
  const id=p.content?.contentId;if(!id || kind!=='aesthetics'&&!verseId)throw Error('Eligible resource identity missing');
  const path=kind==='aesthetics'?'/rora/main/feed/posts/'+encodeURIComponent(id)+'/interactions':'/verses/'+encodeURIComponent(verseId)+'/'+(kind==='reader'?'reader':'showcase')+'/works/'+encodeURIComponent(id)+'/discussion';
  const data=await read(path,kind+' comments');
  const roots=kind==='aesthetics'?data.interactions:data.threads;
  if(!Array.isArray(roots))throw Error('Comment response shape missing');
  const rows=roots.flatMap(row=>[row,...(row.replies||[])]);
  output.comments.push({recipe:kind,verseId:verseId||null,contentId:id,roots:roots.length,loadedRows:rows.length,hasContinuation:!!data.nextCursor,personaRows:rows.filter(r=>!!r.author).length,avatarRows:rows.filter(r=>!!r.author?.avatar?.src).length,editedRows:rows.filter(r=>!!(r.editedAt||r.edited_at)).length,capabilities:data.capabilities});
  for(const row of rows){const src=row.author?.avatar?.src;if(src&&urls.size<2&&!urls.has(src))urls.set(src,{recipe:kind,personaId:row.author.subaccountId||row.subaccountId||null});}
 }
 const first=await read('/rora/main/feed/share/recipients?limit=4','share recipients');
 if(!Array.isArray(first.friends)||first.query!=='')throw Error('Recipient contract mismatch');
 output.recipients={firstCount:first.friends.length,hasMore:first.hasMore===true,queryMatches:true,continuationChecked:false};
 if(first.hasMore){if(!first.nextCursor)throw Error('Missing continuation');const second=await read('/rora/main/feed/share/recipients?limit=4&cursor='+encodeURIComponent(first.nextCursor),'recipient continuation');
  const ids=new Set(first.friends.map(f=>String(f.userId)));output.recipients.secondCount=second.friends?.length;output.recipients.noDuplicateIds=Array.isArray(second.friends)&&second.friends.every(f=>!ids.has(String(f.userId)));output.recipients.continuationChecked=true;if(!output.recipients.noDuplicateIds)throw Error('Recipient continuation duplicated IDs');}
 for(const [src,identity] of urls){
  const url=new URL(src,'https://api.rorasocial.com');
  if(url.origin!=='https://api.rorasocial.com')throw Error('Unexpected canonical avatar origin');
  const response=await fetch(url.href,{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(7000)});
  const media={...identity,path:url.pathname.startsWith('/media/v1/o/')?'/media/v1/o/:signedReference':url.pathname.replace(/[^/]+$/,'<resource>'),status:response.status,type:response.headers.get('content-type'),requestId:response.headers.get('x-request-id')};output.media.push(media);
  if(!response.ok)throw Error('Viewer avatar request failed '+response.status);
  const bytes=await response.arrayBuffer();media.bytes=bytes.byteLength;media.sha256=await digest(bytes);
  const blobUrl=URL.createObjectURL(new Blob([bytes],{type:media.type}));
  try {const img=new Image();img.src=blobUrl;await Promise.race([img.decode(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Image decode timeout')),4000))]);media.width=img.naturalWidth;media.height=img.naturalHeight;media.decoded=!!img.naturalWidth;}finally{URL.revokeObjectURL(blobUrl);}
 }
 output.pass=true;
} catch(error) {output.pass=false;output.error=String(error.message||error).slice(0,200);}
output.journalUnchanged=before===localStorage.getItem('rora.recovery.v1');output.finishedAt=new Date().toISOString();
return output;
