// Read-only replacement-boundary inventory; never return stored values.
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(v=>v.toString(16).padStart(2,'0')).join('');
const inventory=async store=>Promise.all(Object.keys(store).sort().map(async key=>({key,length:store.getItem(key)?.length||0,sha256:await hash(store.getItem(key)||'')})));
return {at:new Date().toISOString(),path:location.pathname,local:await inventory(localStorage),session:await inventory(sessionStorage),databases:await indexedDB.databases()};
