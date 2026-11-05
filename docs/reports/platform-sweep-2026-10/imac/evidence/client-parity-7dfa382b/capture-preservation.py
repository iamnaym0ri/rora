from phone import *
from pathlib import Path
import sys
body=Path('docs/reports/platform-sweep-2026-10/imac/evidence/release1-attempt3/preservation.js').read_text()
d=read(body)
(E/(sys.argv[1]+'.json')).write_text(json.dumps(d,indent=2)+'\n')
print(json.dumps({k:d[k] for k in ['at','path','account','meStatus','journalHash','durable','counts','focus','dialogs','entry']}))
