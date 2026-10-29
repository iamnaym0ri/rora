from phone import *
v=read("const out={};for(const [key,path] of [['joined','/rora/main/verses/joined-list'],['owned','/verses/mine?scope=owned']]){const r=await fetch('https://api.rorasocial.com'+path,{credentials:'include'});out[key]={status:r.status,data:await r.json()};}return out;")
(A/'private/memberships.json').write_text(json.dumps(v,indent=2))
print({key: {'status':entry['status'],'keys':list(entry['data'])} for key,entry in v.items()})
