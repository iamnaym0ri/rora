from phone import *
assert read('return location.origin;')=='capacitor://app.rorasocial.com'
v=read('''const c=new AbortController();const t=setTimeout(()=>c.abort(),15000);const r=await fetch('https://api.rorasocial.com/rora/main/verses/hub',{credentials:'include',signal:c.signal});const d=await r.json();clearTimeout(t);return {at:new Date().toISOString(),status:r.status,joined:(d.joined||[]).map(v=>({verseId:v.verseId??v.verse_id??v.id,verseType:v.verseType??v.verse_type,slug:v.slug,name:v.displayName??v.display_name??v.name,recipeKey:v.recipeKey??v.recipe_key,generation:v.generation??v.catalog_generation,keys:Object.keys(v)}))};''')
(E/'live-catalog.json').write_text(json.dumps(v,indent=2));print(json.dumps(v))
