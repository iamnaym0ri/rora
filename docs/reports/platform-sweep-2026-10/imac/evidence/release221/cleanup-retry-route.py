from phone import *
assert not (E/'cleanup-retry-route.json').exists(), 'one retry route already used; inspect first'
d=read("if(location.origin!=='capacitor://app.rorasocial.com')throw Error('origin');history.pushState({},'', '/verse/aesthetics/feed/item?postId=3494');window.dispatchEvent(new PopStateEvent('popstate'));return {at:new Date().toISOString(),path:location.pathname+location.search,setup:'owner-authorized cleanup retry, exact owned post'};")
(E/'cleanup-retry-route.json').write_text(json.dumps(d,indent=2)+'\n')
time.sleep(3)
d=read("return {at:new Date().toISOString(),path:location.pathname+location.search,id:document.querySelector('[data-post-id]')?.getAttribute('data-post-id'),ownCaption:document.body.innerText.includes('[sweep-test] iPhone R2.1 20261101'),dialogs:[...document.querySelectorAll('[role=dialog]')].map(e=>e.textContent.trim().slice(0,400))};")
print(json.dumps(d));(E/'cleanup-retry-loaded.json').write_text(json.dumps(d,indent=2)+'\n')
