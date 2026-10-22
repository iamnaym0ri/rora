from phone import *
import sys
name=sys.argv[1]
v=read((E/'preservation.js').read_text());(A/'private'/(name+'.json')).write_text(json.dumps(v,indent=2));(E/('preservation-'+name+'.json')).write_text(json.dumps(v,indent=2))
assert v['account']==28 and v['meStatus']==200
assert v['counts']=={'drafts':19,'actions':3,'mutations':0} and v['journalHash']=='7cf019f54586aa314eee681546199a7d51d608694feee5e184e6dc95545cc73b'
assert v['durable']['matchesWorking']
print(json.dumps({k:v[k] for k in ['at','account','counts','journalHash','path','dialogs','viewport']}))
