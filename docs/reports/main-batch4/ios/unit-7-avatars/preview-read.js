// One bounded safe read using existing phone session; excludes biography and content.
const path='/verses/preview/my-liblary';
const c=new AbortController();const timer=setTimeout(()=>c.abort(),8000);
try{const r=await fetch('https://api.rorasocial.com'+path,{credentials:'include',cache:'no-store',signal:c.signal});const d=await r.json();return {at:new Date().toISOString(),path,status:r.status,keys:Object.keys(d),verse:d.verse?{id:d.verse.verse_id,slug:d.verse.slug,recipeKey:d.verse.recipe_key}:null,author:d.preview?.author||d.author||null,viewer:d.viewer};}finally{clearTimeout(timer);}
