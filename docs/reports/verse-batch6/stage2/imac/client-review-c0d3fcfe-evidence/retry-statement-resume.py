from flow import *
v=json.loads((E/'retry-statement-initial-state.json').read_text())
p=read("return window.__CP09_FULL__.requests.filter(r=>r.method==='patch'&&r.path.endsWith('/admin/config'));")
assert len(p)==1
expected=p[0]['response']['verse']['compiled_payload']['manifest']['builderSurface']['tagline']
command('statement','showcase:edit-statement');snap('retry-statement-reopened')
assert read("return document.querySelector('#sw-wall-statement').value;")==expected
tap(label('Close statement and keep draft'))
tap(label('Back to Command Panel'));tap(text('Exit Verse'));time.sleep(.4)
search_enter(v['name']);open_command('statement','showcase:edit-statement');snap('retry-statement-fresh-entry')
assert read("return document.querySelector('#sw-wall-statement').value;")==expected
r=receipts('retry-statement-fresh-entry')
assert len([x for x in r['full'] if x['method']=='patch' and x['path'].endswith('/admin/config')])==1
assert sum(x['path'].endswith('/showcase/runtime') and x['method']=='get' for x in r['full'])>=2
(E/'retry-statement-result.json').write_text(json.dumps({'initial':v,'expected':expected,'patchCount':1,'freshRuntimeRead':True,'freshEntry':True,'reopenedValueMatches':True,'staleRawIgnored':True},indent=2))
tap(label('Close statement and keep draft'))
print('STATEMENT physical PASS',flush=True)
