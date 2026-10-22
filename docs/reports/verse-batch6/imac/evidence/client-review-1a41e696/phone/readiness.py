from phone import *
run(I,'screenshot',str(A/'private'/'native-preservation-before.png'))
# All owner data stays outside Git; publish hashes/shapes only.
v=read((E/'preservation.js').read_text());(A/'private'/'before.json').write_text(json.dumps(v,indent=2))
raw=read("return {raw:localStorage.getItem('rora.recovery.v1')};")
(A/'private'/'before-raw.json').write_text(json.dumps(raw))
print(json.dumps({k:v[k] for k in ['at','origin','path','account','meStatus','counts','journalHash','durable','focus','dialogs','viewport']}))
(E/'readiness-receipt.json').write_text(json.dumps(v,indent=2))
