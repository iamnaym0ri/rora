import sys,subprocess,json,datetime,pathlib
E=pathlib.Path(__file__).resolve().parent;A=pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/unit-e-review-artifacts');P='/Users/josh/.cache/rora-ios-tooling/venv/bin/python'
kind=sys.argv[1]
if kind=='d':cases=[['profile-contrast.py']]+[['d-review.py',p,l] for l in ['stage_forward_rail','community_map'] for p in ['foundry','porcelain']]
elif kind=='e':cases=[['e-review.py',l,p] for l in ['homeRail','promenade','cabinet'] for p in ['whiteCube','mossAtelier'] if not(l=='homeRail' and p=='whiteCube')]
elif kind=='extras':cases=[['e-extras.py',p,v] for v in ['V1','unbound'] for p in ['whiteCube','mossAtelier']]+[['e-secondary.py',p] for p in ['whiteCube','mossAtelier']]+[['e-tasks.py',p] for p in ['whiteCube','mossAtelier']]+[['e-roles.py'],['e-media.py']]
else:raise ValueError(kind)
for c in cases:
 n='-'.join(c).replace('.py','');log=A/(n+'.log');print('START '+n,flush=True)
 with log.open('w') as f:r=subprocess.run([P,str(E/c[0]),*c[1:]],stdout=f,stderr=subprocess.STDOUT)
 with (E/'run-log.jsonl').open('a') as f:f.write(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'case':c,'exit':r.returncode,'log':str(log)})+'\n')
 if r.returncode:print('STOP '+n+' '+str(r.returncode),flush=True);sys.exit(r.returncode)
 print('PASS '+n,flush=True)
