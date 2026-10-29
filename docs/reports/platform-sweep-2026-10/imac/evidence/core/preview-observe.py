from phone import *
tap(label('Preview anShow'))
for _ in range(45):
 v=read("return {at:new Date().toISOString(),path:location.pathname,error:document.body.textContent.includes('Could not load this verse preview.'),timeout:document.body.textContent.includes('The connection timed out'),dialogs:document.querySelectorAll('[role=dialog]').length,hasRetry:[...document.querySelectorAll('button')].some(e=>e.textContent.trim()==='Retry')};")
 if v['error'] or v['timeout']:break
 time.sleep(.8)
run(I,'screenshot',str(A/'private/preview-outcome.png'))
v['privateScreenshotSha256']=hashlib.sha256((A/'private/preview-outcome.png').read_bytes()).hexdigest()
(E/'preview-outcome.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
