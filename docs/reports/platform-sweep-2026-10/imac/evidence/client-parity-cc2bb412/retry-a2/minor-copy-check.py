import importlib.util
from phone import *
spec=importlib.util.spec_from_file_location('fp',E/'fixture-phone.py');fp=importlib.util.module_from_spec(spec);spec.loader.exec_module(fp)
r=fp.frame_read("return {text:document.body.innerText,overflow:document.documentElement.scrollWidth>innerWidth,errors:window.__psErrors,denied:window.__psDenied};")
assert 'Existing Rora Main conversations are unaffected by this setting' in r['text'];assert 'minor mode limits them to friends unless a linked parent allows more' in r['text'];assert 'Verse direct messages check this setting on every send' in r['text'];assert not r['overflow'] and not r['errors'] and not r['denied'];shot('17-minor-dm-copy');(E/'minor-dm-copy.json').write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(r))
