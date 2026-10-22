from phone import *
v=read((E/'preservation.js').read_text());(A/'private'/'after-restore.json').write_text(json.dumps(v,indent=2));(E/'after-restore.json').write_text(json.dumps(v,indent=2))
print(json.dumps({k:v[k] for k in ['account','origin','path','counts','journalHash','durable','dialogs','viewport']}))
assert v['account']==28 and v['meStatus']==200
assert v['journalHash']==json.loads((A/'private'/'before.json').read_text())['journalHash']
