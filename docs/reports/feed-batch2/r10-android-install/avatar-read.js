(async()=>{
const images=[...document.querySelectorAll('.main-comments-sheet .main-media-comment-head img')];
const sources=[...new Set(images.map(i=>i.currentSrc||i.src))];
const results=[];
for(const src of sources.slice(0,2)){
 const url=new URL(src);
 const record={host:url.host,publicStoragePath:url.pathname.startsWith('/storage/v1/object/public/'),sourceSha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(src)))].map(v=>v.toString(16).padStart(2,'0')).join('')};
 try{const r=await fetch(src,{signal:AbortSignal.timeout(8000)});record.status=r.status;record.type=r.headers.get('content-type');if(!r.ok&&record.type?.includes('json')){const b=await r.json();record.code=b.error||b.code||b.statusCode;record.message=['Object not found','Bucket not found','The resource was not found','not_found'].includes(b.message)?b.message:'Error body omitted';}}catch{record.error='Same-origin-policy/network read failed';}
 results.push(record);
}
return{atUtc:new Date().toISOString(),method:'Read-only GET of current image URLs using the existing app WebView; no alternate credentials or resource path',results,images:images.map(i=>({complete:i.complete,naturalWidth:i.naturalWidth}))};
})()
