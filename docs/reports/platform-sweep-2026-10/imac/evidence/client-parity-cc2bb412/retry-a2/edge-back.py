from phone import *
shot('05-pre-edge-largest')
before=read((E/'modal-probe.js').read_text());log({'edgeBefore':before})
assert before['path']=='/settings' and before['dialog']
log({'nativeEdgeSwipe':run(I,'swipe','3','290','270','290','--ms','450')})
after=read((E/'modal-probe.js').read_text());(E/'edge-largest.json').write_text(json.dumps({'before':before,'after':after},indent=2)+'\n');shot('06-after-edge-largest');print(json.dumps(after))
