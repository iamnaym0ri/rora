"""Generated fixture data only. No product edit; same authority setup as role regression."""
import json,copy,sys
from pathlib import Path
p=Path(sys.argv[1]);d=json.loads(p.read_text())
for role in ['member','reviewer']:
 for palette in ['foundry','porcelain']:
  original=next(v for v in d['variants'] if v.get('channelHub') and v['layout']=='switchboard' and v['slug'].startswith(palette))
  v=copy.deepcopy(original);oldid=v['id'];newid=9800+len(d['variants']);oldslug=v['slug'];newslug=oldslug+'-'+role
  v=json.loads(json.dumps(v).replace(str(oldid),str(newid)).replace(oldslug,newslug));v['name']+=' '+role.title()
  for r in v['responses'].values():
   body=r.get('data',{})
   if 'verse' in body:
    body['verse']['owner_user_id']=9999
    if role=='reviewer':body['verse']['governance']['roles']=[{'id':'reviewer','label':'Reviewer','capabilities':['verse.moderation.review']}]
   if 'subAcc' in body:
    body['subAcc']['membership']['role']='member'
    if role=='reviewer':body['subAcc']['membership']['metadata']={'custom_role':'reviewer'}
  d['variants'].append(v)
p.write_text(json.dumps(d))
print('Added four isolated member/reviewer variants')
