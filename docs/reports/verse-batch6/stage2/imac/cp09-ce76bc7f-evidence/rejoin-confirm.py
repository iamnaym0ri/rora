from flow import *
tap(text('Join'));snap('s5-rejoined');receipts('s5-rejoined')
post=read("const v=window.__CP09_FULL__.data.variants.find(v=>v.slug==='gallery-homerail-whitecube-owner-v2');return {restored:v.fixtureRejoined,left:v.fixtureLeft,persona:v.fixturePersona,entryPersona:v.responses['/verses/enter/'+v.slug].data.subAcc,path:location.pathname};")
post['samePersona']=post['persona']==json.loads((E/'s5-persona-before.json').read_text())==post['entryPersona'];(E/'s5-persona-restored.json').write_text(json.dumps(post,indent=2));assert post['samePersona'] and post['restored'] and not post['left'];print('S5 synthetic persona exact',flush=True)
