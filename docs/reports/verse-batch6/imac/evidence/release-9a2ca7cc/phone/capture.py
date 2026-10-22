from phone import *
def snapshot(name):
 p=A/'private'/(name+'.png');run(I,'screenshot',str(p))
 v=read("""const root=document.querySelector('[data-reader-layout],.ch-phone,[data-showcase-layout]');return {at:new Date().toISOString(),path:location.pathname+location.search,origin:location.origin,outer:scrollY,viewport:{height:innerHeight,visible:visualViewport.height,top:visualViewport.offsetTop,scale:visualViewport.scale},active:document.activeElement?.tagName,dialogs:document.querySelectorAll('[role=dialog]').length,scroll:document.querySelector('.main-verses-mobile-stage')?.scrollTop,fixture:!!window.__B6_DEVICE_FIXTURE__,root:root?{class:root.className,dataset:{...root.dataset}}:null};""")
 v.update({'source':'9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc','method':'native WDA capture and input with separate read-only Inspector geometry','privateScreenshot':str(p),'screenshotSha256':hashlib.sha256(p.read_bytes()).hexdigest()})
 (E/(name+'.json')).write_text(json.dumps(v,indent=2));print(json.dumps(v),flush=True);return v
