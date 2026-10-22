from phone import *
import phone
phone.ALLOW_LIVE=True
assert read('return location.origin;')=='capacitor://app.rorasocial.com'
if read('return !![...document.querySelectorAll("[role=dialog] button")].find(e=>e.innerText==="Close");'):
 tap('[...document.querySelectorAll("[role=dialog] button")].find(e=>e.innerText==="Close")')
run(I,'screenshot',str(A/'private'/'pre-install.png'))
v=read((E/'preservation.js').read_text());(A/'private'/'before.json').write_text(json.dumps(v,indent=2));(E/'preservation-before.json').write_text(json.dumps(v,indent=2))
assert v['account']==28 and v['meStatus']==200 and v['counts']=={'drafts':19,'actions':3,'mutations':0}
assert v['journalHash']=='7cf019f54586aa314eee681546199a7d51d608694feee5e184e6dc95545cc73b' and v['durable']['matchesWorking']
print(json.dumps({k:v[k] for k in ['account','path','counts','journalHash','dialogs']}))
