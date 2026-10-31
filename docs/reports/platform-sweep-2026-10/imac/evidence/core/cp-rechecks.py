from phone import *
def capture(name):
 v=read((A/'private/cp-safe.js').read_text());run(I,'screenshot',str(A/'private'/f'{name}.png'));v['privateScreenshotSha256']=hashlib.sha256((A/'private'/f'{name}.png').read_bytes()).hexdigest();(E/f'{name}.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v),flush=True)
capture('cp-health')
tap(label('Back to Command Panel'))
tap(text('Members'))
time.sleep(.6)
# Do not save names or member rows, only counts and action labels.
v=read('return {at:new Date().toISOString(),path:location.pathname,headings:[...document.querySelectorAll("h1,h2,h3")].map(e=>e.textContent.trim()),failed:document.body.textContent.includes("Could not load")||document.body.textContent.includes("Can’t reach Rora"),backPresent:!!document.querySelector("button[aria-label=\\"Back to Command Panel\\"]")};')
run(I,'screenshot',str(A/'private/cp-members.png'));v['privateScreenshotSha256']=hashlib.sha256((A/'private/cp-members.png').read_bytes()).hexdigest();(E/'cp-members.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
