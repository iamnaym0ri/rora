from phone import *
assert not (E/'remove-attempt.json').exists(), 'removal already attempted; read outcome before any next step'
d=read("return {at:new Date().toISOString(),path:location.pathname+location.search,id:document.querySelector('[data-post-id]')?.getAttribute('data-post-id'),ownCaption:document.body.innerText.includes('[sweep-test] iPhone R2.1 20261101'),confirm:document.body.innerText.includes('Remove this post permanently?')};")
assert d['id']=='3494' and d['confirm'],d
(E/'remove-attempt.json').write_text(json.dumps(d,indent=2)+'\n')
tap(text('Remove'))
time.sleep(2)
d=read("return {at:new Date().toISOString(),path:location.pathname+location.search,removedToast:document.body.innerText.includes('Post removed'),dialog:[...document.querySelectorAll('[role=dialog]')].map(e=>e.textContent.trim().slice(0,300))};")
(E/'remove-outcome.json').write_text(json.dumps(d,indent=2)+'\n');print(json.dumps(d))
