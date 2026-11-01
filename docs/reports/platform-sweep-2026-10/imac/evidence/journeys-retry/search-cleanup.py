from phone import *
js='const a=JSON.parse(localStorage.getItem("rora.main.recent-searches.v1:28")||"[]");const keep=a.filter(r=>!(r.mode==="users"&&r.query.toLowerCase()==="mr.jj"));const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(v))))).map(x=>x.toString(16).padStart(2,"0")).join("");return {at:new Date().toISOString(),count:a.length,ownCount:a.length-keep.length,retainedCount:keep.length,retainedHash:await hash(keep),allHash:await hash(a)};'
before=read(js);assert before['ownCount']==1
# Fresh native screenshot + target hit test, then swipe only this newly added row.
r=tap(label('Search again for mr.jj'),perform=False)['rect']
log({'nativeSwipeSearchCleanup':run(I,'swipe',str(r['right']-40),str(r['y']+r['height']/2),str(r['left']+50),str(r['y']+r['height']/2),'--ms','400')})
time.sleep(.3)
tap(selector('button[title="Remove mr.jj"]'))
after=read(js);assert after['ownCount']==0 and after['allHash']==before['retainedHash']
tap(label('Close'));tap(label('Feed'))
v={'method':'native swipe and exact Remove mr.jj tap; all other recent-search rows retained by hash','before':before,'after':after,'finalPath':read('return location.pathname')}
(E/'search-cleanup.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
