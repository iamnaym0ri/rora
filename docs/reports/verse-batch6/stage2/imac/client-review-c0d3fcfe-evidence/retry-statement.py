from flow import *
scene('verse=gallery-homerail-whitecube-owner-v2')
open_command('statement','showcase:edit-statement')
snap('retry-statement-initial')
v=read("const v=window.__CP09_FULL__.data.variants.find(v=>v.slug==='gallery-homerail-whitecube-owner-v2');return {name:v.name,slug:v.slug,canonical:v.responses['/verses/enter/'+v.slug].data.verse.manifest.builderSurface.tagline,hasRaw:Object.hasOwn(v.responses['/verses/enter/'+v.slug].data.verse,'builder_config'),field:document.querySelector('#sw-wall-statement').value,disabled:document.querySelector('[aria-label=\"Save statement\"]').disabled,patches:window.__CP09_FULL__.requests.filter(r=>r.method==='patch'&&r.path.endsWith('/admin/config')).length};")
assert not v['hasRaw'] and v['field']==v['canonical'] and v['disabled'] and v['patches']==0,v
(E/'retry-statement-initial-state.json').write_text(json.dumps(v,indent=2))
tap(selector('#sw-wall-statement'));type_text(' iPhone candidate checked.');snap('retry-statement-keyboard')
expected=read("return document.querySelector('#sw-wall-statement').value;")
tap(label('Save statement'));time.sleep(.5);snap('retry-statement-saved');receipts('retry-statement-saved')
p=read("return window.__CP09_FULL__.requests.filter(r=>r.method==='patch'&&r.path.endsWith('/admin/config'));")
assert len(p)==1 and p[0]['response']['verse']['compiled_payload']['manifest']['builderSurface']['tagline']==expected,p
assert p[0]['response']['verse']['builder_config'].get('tagline')!=expected
command('statement','showcase:edit-statement');snap('retry-statement-reopened')
assert read("return document.querySelector('#sw-wall-statement').value;")==expected
tap(label('Close statement and keep draft'))
# Return through actual Exit/Enter so runtime and entry are requested afresh.
tap(text('Exit Verse'));time.sleep(.5)
search_enter(v['name']);open_command('statement','showcase:edit-statement');snap('retry-statement-fresh-entry')
assert read("return document.querySelector('#sw-wall-statement').value;")==expected
r=receipts('retry-statement-fresh-entry')
assert len([x for x in r['full'] if x['method']=='patch' and x['path'].endswith('/admin/config')])==1
assert sum(x['path'].endswith('/showcase/runtime') and x['method']=='get' for x in r['full'])>=2
(E/'retry-statement-result.json').write_text(json.dumps({'initial':v,'expected':expected,'patchCount':1,'freshRuntimeRead':True,'freshEntry':True,'reopenedValueMatches':True,'staleRawIgnored':True},indent=2))
tap(label('Close statement and keep draft'))
print('STATEMENT physical PASS',flush=True)
