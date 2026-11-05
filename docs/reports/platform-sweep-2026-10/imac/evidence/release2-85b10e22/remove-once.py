from phone import *
marker=E/'remove-attempt.json';assert not marker.exists(),'Already attempted; status-first only'
assert read("return document.querySelector('[data-role=phone-post-focus]')?.dataset.postId;")=='3491'
tap(label('Post actions'));tap(selector('[data-action=owner-delete]'))
v=read("return {at:new Date().toISOString(),postId:document.querySelector('[data-role=phone-post-focus]')?.dataset.postId,confirmation:document.querySelector('[data-role=actions-sheet]')?.textContent};")
assert v['postId']=='3491' and 'Remove this post permanently?' in v['confirmation']
marker.write_text(json.dumps({'account':28,'postId':3491,'intent':'one native removal of this turn own sweep test only','before':v},indent=2)+'\n')
tap("[...document.querySelectorAll('[data-role=actions-sheet] button')].find(e=>e.textContent.trim()==='Remove')")
print('Native Remove tapped once; verify with GET before any further action')
