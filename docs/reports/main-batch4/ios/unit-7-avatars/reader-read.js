// Bounded GET of the exact native discussion opened by native input; no comment text retained.
const path='/verses/219/reader/works/2920/discussion?limit=20';
const c=new AbortController();const timer=setTimeout(()=>c.abort(),8000);
const author=a=>a?{subaccountId:a.subaccountId,avatar:a.avatar}:null;
try{const r=await fetch('https://api.rorasocial.com'+path,{credentials:'include',cache:'no-store',signal:c.signal});const d=await r.json();return {at:new Date().toISOString(),path,status:r.status,keys:Object.keys(d),capabilities:d.capabilities,nextCursor:d.nextCursor,threads:(d.threads||[]).map(t=>({id:t.id,author:author(t.author),replies:(t.replies||[]).map(s=>({id:s.id,author:author(s.author)}))}))};}finally{clearTimeout(timer);}
