from phone import *
tap(selector('input[placeholder="Search commands"]'))
v=read('const e=document.activeElement;return {tag:e?.tagName,value:e?.value,start:e?.selectionStart,end:e?.selectionEnd};')
assert v=={'tag':'INPUT','value':'statement','start':9,'end':9},v
run(I,'screenshot',str(A/'private/cp-search-pre-clear.png'));run(I,'type','\b'*9)
for _ in range(10):
 if read('return document.querySelector("input[placeholder=\\"Search commands\\"]")?.value.length===0;'):break
 time.sleep(.2)
v=read((A/'private/cp-safe.js').read_text());v['searchFocused']=read('return document.activeElement===document.querySelector("input[placeholder=\\"Search commands\\"]");')
run(I,'screenshot',str(A/'private/cp-search-cleared.png'));v['privateScreenshotSha256']=hashlib.sha256((A/'private/cp-search-cleared.png').read_bytes()).hexdigest();(E/'cp-search-cleared.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
