import json, os, re, sys
mine=sys.argv[1]; regen=sys.argv[2]
LINE_KEYS={'line','verseNavLine','sourceLine'}
def walk(a,b,path):
    out=[]
    if type(a)!=type(b): return [(path,a,b)]
    if isinstance(a,dict):
        for k in sorted(set(a)|set(b)):
            if k in LINE_KEYS: continue
            if k not in a or k not in b: out.append((path+[k], a.get(k,'<absent>'), b.get(k,'<absent>')))
            else: out+=walk(a[k],b[k],path+[k])
    elif isinstance(a,list):
        if all(isinstance(x,dict) for x in a+b) and a+b and all(('id' in x and 'recipeKey' in x) for x in a+b):
            ka={(x['recipeKey'],x['id']):x for x in a}; kb={(x['recipeKey'],x['id']):x for x in b}
            for key in sorted(set(ka)|set(kb)):
                p=path+[f'{key[0]}/{key[1]}']
                if key not in ka or key not in kb: out.append((p, ka.get(key,'<absent>'), kb.get(key,'<absent>')))
                else: out+=walk(ka[key],kb[key],p)
        else:
            def strip(x):
                if isinstance(x,dict): return {k:strip(v) for k,v in x.items() if k not in LINE_KEYS}
                if isinstance(x,list): return [strip(v) for v in x]
                return x
            if strip(a)!=strip(b): out.append((path,a,b))
    elif a!=b: out.append((path,a,b))
    return out
INTENDED=[
 r'^command-inventory\.json:commandCount$',
 r'^command-inventory\.json:commands/(reader/(comms:invite|access:invite-links)|showcase_wall/(comms:invite|access:invite-links|showcase:report-wall))$',
 r'^command-inventory\.json:commands/(channel_hub|hearth|open_hours)/(comms:invite|access:invite-links)/capabilityGate$',
 r'^command-inventory\.json:commands/channel_hub/(comms:invite|access:invite-links|comms:invite-people)/roleStates/[^/]+$',
 r'^command-inventory\.json:commands/channel_hub/owner:access-requests/(requiredCapability|roleStates/[^/]+)$',
 r'^command-inventory\.json:commands/reader/reader:report-archive/(requiredCapability|roleStates/(guest|visitor|missing))$',
 r'^command-inventory\.json:commands/[a-z_]+/(members:(moderate|open-directory|report)|comms:view-members|access:invite-links|comms:invite)/confirmationToday/(mechanism|actions)$',
 r'^destination-behaviour\.json:embedded/members/(confirmation/(mechanism|actions)|http/viaImportedHelper)$',
 r'^destination-behaviour\.json:sheets/commandPanel/http/viaImportedHelper$',
]
SCANNER=[
 r'^command-inventory\.json:commands/[a-z_]+/resources:[a-z-]+/outcomeVisibleAtDestination/inlineError$',
 r'^destination-behaviour\.json:embedded/recipe/http/direct$',
 r'^destination-behaviour\.json:embedded/resources/outcome/inlineError$',
 r'^destination-behaviour\.json:embedded/serviceLifecycle/outcome/(inlineError|busyState)$',
 r'^destination-behaviour\.json:sheets/accessRequests/(http/direct|outcome/busyState)$',
 r'^destination-behaviour\.json:sheets/commandPanel/(http/direct|outcome/inlineError)$',
]
counts={'intended':0,'scanner':0,'unclassified':0}; unc=[]; applied=[]
for f in sorted(os.listdir(mine)):
    for p,x,y in walk(json.load(open(os.path.join(mine,f))), json.load(open(os.path.join(regen,f))), []):
        key=f+':'+'/'.join(map(str,p))
        if any(re.match(r,key) for r in INTENDED): counts['intended']+=1; applied.append((f,p,y,'intended'))
        elif any(re.match(r,key) for r in SCANNER): counts['scanner']+=1; applied.append((f,p,y,'scanner'))
        else: counts['unclassified']+=1; unc.append((key, json.dumps(x)[:150], json.dumps(y)[:150]))
print(counts)
for u in unc: print('UNCLASSIFIED', *u)
json.dump([[f,p,y,c] for f,p,y,c in applied], open('/tmp/b6-cp04/apply.json','w'))
