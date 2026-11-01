from phone import *
# Fresh screenshot and DOM target locate a harmless heading outside the native menu.
tap(selector('[data-role="showcase-composer"] h1'))
v=read('return {at:new Date().toISOString(),fileCount:document.querySelector("#sw-compose-file")?.files.length,titleChars:document.querySelector("#sw-compose-title")?.value.length,publishDisabled:document.querySelector("[aria-label=\\"Publish work\\"]")?.disabled};')
assert v['fileCount']==0 and v['titleChars']==0 and v['publishDisabled']
(E/'media-menu-cancel.json').write_text(json.dumps(v,indent=2)+'\n')
tap(label('Back'))
print(json.dumps({'cancel':v,'current':inspect()}))
