if(location.origin!=='capacitor://app.rorasocial.com')throw Error('Unexpected native origin');
const digest=async path=>{const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error('Missing app resource');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');};
const entries=[...document.scripts].map(x=>x.getAttribute('src')).filter(Boolean);
const index=await digest('/index.html');const hashes=[];for(const entry of entries)hashes.push({path:entry,sha256:await digest(entry)});
return {at:new Date().toISOString(),origin:location.origin,path:location.pathname,visibility:document.visibilityState,indexSha256:index,entries:hashes,scope:'Fresh actual installed web identity before replacement; compare to prior signed R10 artifact'};
