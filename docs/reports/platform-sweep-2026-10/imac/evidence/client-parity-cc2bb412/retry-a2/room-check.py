import importlib.util
from phone import *
spec=importlib.util.spec_from_file_location('fp',E/'fixture-phone.py');fp=importlib.util.module_from_spec(spec);spec.loader.exec_module(fp)
before=fp.fs();assert "Couldn't be sent" in before['text'],before
assert not any(x in before['text'] for x in ['Checking media','Awaiting review','Delivering'])
row=fp.frame_read("const e=document.querySelector('[data-room-failed]');return {text:e?.innerText,buttons:[...e?.querySelectorAll('button')||[]].map(x=>({text:x.innerText,rect:x.getBoundingClientRect().toJSON()})),account:window.fixtureStore?.entries(999).length,storageIsolated:localStorage!==parent.localStorage,bridge:!window.__PS_NATIVE_MOCK__,denied:window.__psDenied,errors:window.__psErrors};")
(E/'room-before-diagnostic.json').write_text(json.dumps(row,indent=2));print(json.dumps(row),flush=True)
assert [x['text'] for x in row['buttons']]==['Remove'];assert row['storageIsolated'] and not row['bridge'];assert not row['errors']
shot('08-room-failed');fp.ftap("document.querySelector('[data-room-failed] button')")
after=fp.frame_read("return{remaining:!!document.querySelector('[data-room-failed]'),calls:window.fixtureCalls,denied:window.__psDenied,errors:window.__psErrors};")
(E/'room-proof.json').write_text(json.dumps({'before':row,'after':after},indent=2)+'\n');print(json.dumps({'remaining':after['remaining'],'callCount':len(after['calls']),'errors':after['errors'],'denied':after['denied']}));shot('09-room-removed')
