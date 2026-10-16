// Bounded authenticated GETs to the existing Showcase work and image routes.
// Inspects/decode bytes off-DOM; never writes product state or records a work view.
const base='https://api.rorasocial.com';
const path='/verses/195/showcase/works/1943';
const get=async p=>{const c=new AbortController();const t=setTimeout(()=>c.abort(),8000);try{return await fetch(base+p,{credentials:'include',cache:'no-store',signal:c.signal});}finally{clearTimeout(t);}};
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(n=>n.toString(16).padStart(2,'0')).join('');
const r=await get(path); const raw=await r.text();let data;try{data=JSON.parse(raw);}catch{data={};}
const work=data.work||{};
const metadata={at:new Date().toISOString(),path,status:r.status,keys:Object.keys(data),workKeys:Object.keys(work),work,bodyHash:await hash(new TextEncoder().encode(raw))};
if(!r.ok)return {metadata};
const m=await get(path+'/image');
const bytes=await m.arrayBuffer();
const media={path:path+'/image',status:m.status,mime:m.headers.get('content-type'),bytes:bytes.byteLength,sha256:await hash(bytes)};
if(m.ok&&bytes.byteLength<10000000&&media.mime?.startsWith('image/')){
 const url=URL.createObjectURL(new Blob([bytes],{type:media.mime})); const img=new Image();
 try{img.src=url;await img.decode();media.decoded=true;media.width=img.naturalWidth;media.height=img.naturalHeight;}
 catch(e){media.decoded=false;media.error=e.name;}
 finally{img.removeAttribute('src');URL.revokeObjectURL(url);media.objectUrlRevoked=true;}
}
return {metadata,media};
