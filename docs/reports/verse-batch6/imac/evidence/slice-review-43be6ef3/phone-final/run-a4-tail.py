import subprocess, json, datetime
from pathlib import Path
E=Path(__file__).resolve().parent; A=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/unit-e-review-artifacts'); P='/Users/josh/.cache/rora-ios-tooling/venv/bin/python'
cases=[['e-review.py','cabinet','mossAtelier']]+[['e-extras.py',p,v] for v in ['V1','unbound'] for p in ['whiteCube','mossAtelier']]+[['e-secondary.py',p] for p in ['whiteCube','mossAtelier']]+[['e-tasks.py',p] for p in ['whiteCube','mossAtelier']]+[['e-roles.py'],['e-media.py'],['d-inline-final.py'],['e-text-probe.py']]
for c in cases:
 n='-'.join(c).replace('.py',''); log=A/(n+'.log'); print('START '+n,flush=True)
 with log.open('w') as f: result=subprocess.run([P,str(E/c[0]),*c[1:]],stdout=f,stderr=subprocess.STDOUT)
 with (E/'run-log.jsonl').open('a') as f:f.write(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'case':c,'exit':result.returncode,'log':str(log)})+'\n')
 if result.returncode: print('STOP '+n,flush=True);raise SystemExit(result.returncode)
 print('PASS '+n,flush=True)
