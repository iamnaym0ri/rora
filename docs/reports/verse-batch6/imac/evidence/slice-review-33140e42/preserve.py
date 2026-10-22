"""Run inside iphone hold; hashes only. No draft/session contents emitted."""
from pathlib import Path
import json,subprocess,sys
E=Path(__file__).resolve().parent
js=(E/'preservation.js').read_text()
o=subprocess.check_output(['/Users/josh/.cache/rora-ios-tooling/wi',js],text=True,timeout=60)
d=json.loads(o);pre=json.loads((E/'after-ordinary-observation.json').read_text())
proof=json.loads((E/'expiry-verification.json').read_text());assert proof['actualSourcePredictsExactWholeJournal'] and proof['afterHash']==pre['journalHash']
for k in ['account','counts','rows','journalHash','durable','push']:assert d[k]==pre[k],k
(E/(sys.argv[1]+'.json')).write_text(o)
print(json.dumps({k:d[k] for k in ['account','counts','journalHash','path','dialogs','viewport']}))
