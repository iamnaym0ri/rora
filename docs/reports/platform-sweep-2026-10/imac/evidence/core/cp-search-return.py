from phone import *
v=read((A/'private/statement-meta.js').read_text());(E/'cp-statement-affordance.json').write_text(json.dumps(v,indent=2)+'\n')
tap(label('Close statement and keep draft'))
v=read((A/'private/cp-safe.js').read_text());(E/'cp-search-return.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
