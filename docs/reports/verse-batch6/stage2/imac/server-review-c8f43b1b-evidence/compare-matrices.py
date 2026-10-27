from pathlib import Path
import json
p=Path(__file__).resolve().parent
old=json.loads((p/'matrix-ee289ddc.json').read_text())
new=json.loads((p/'matrix-c8f43b1b.json').read_text())
assert len(old)==len(new)
changes=[]
for a,b in zip(old,new):
    assert {k:v for k,v in a.items() if k!='responses'}=={k:v for k,v in b.items() if k!='responses'}
    x=[r['status'] for r in a['responses']];y=[r['status'] for r in b['responses']]
    assert x[2]==y[2]
    if a['kind']=='builtin':assert x==y
    elif a['status']!='active':assert x==y==[403,403,403]
    elif a['role']=='review-only':assert x==[200,200,200] and y==[403,403,200]
    elif a['role']=='analytics-only':assert x==[403,403,403] and y==[200,200,403]
    elif a['role']=='both':assert x==y==[200,200,200]
    elif a['role']=='neither':assert x==y==[403,403,403]
    if x!=y:changes.append({k:b[k] for k in ['recipe','kind','role','status']}|{'before':x,'after':y})
    if b['kind']=='custom' and b['status']=='active' and b['role'] in ['review-only','neither']:
        assert all(r['code']=='ANALYTICS_VIEW_REQUIRED' for r in b['responses'][:2])
summary={'pass':True,'recordsPerSource':len(new),'httpReadsPerSource':len(new)*3,'builtinRecordsUnchanged':sum(b['kind']=='builtin' for b in new),'reportQueueRecordsUnchanged':len(new),'changedRows':changes}
(p/'matrix-comparison.json').write_text(json.dumps(summary,indent=2)+'\n')
print('PASS: only the six active custom-role/recipe combinations change analytics access; report queue unchanged')
