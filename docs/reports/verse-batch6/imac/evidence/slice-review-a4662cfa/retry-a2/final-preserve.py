from pathlib import Path
import subprocess,json
E=Path(__file__).resolve().parent;W='/Users/josh/.cache/rora-ios-tooling/wi'
d=json.loads(subprocess.check_output([W,(E.parent/'preservation.js').read_text()],text=True,timeout=60));p=json.loads((E/'preinstall-preservation.json').read_text())
for k in ['account','counts','rows','journalHash','durable','push']:assert d[k]==p[k],k
assert d['path']=='/main/feed' and d['dialogs']==0 and d['viewport']['vvHeight']==896
(E/'final-preservation.json').write_text(json.dumps(d,indent=2)+'\n');print(json.dumps({k:d[k] for k in ['account','counts','path','journalHash','viewport']}))
x=json.loads(subprocess.check_output([W,"return {at:new Date().toISOString(),fixture:!!window.__B6_DEVICE_FIXTURE__,sample:!!document.querySelector('[data-b6-state-samples]'),scale:document.documentElement.style.webkitTextSizeAdjust,clockText:document.body.innerText.includes('Advance fixture time'),path:location.pathname};"],text=True,timeout=60));assert not x['fixture'] and not x['sample'] and not x['clockText'] and x['scale']=='';(E/'final-fixture-absence.json').write_text(json.dumps(x,indent=2)+'\n')
