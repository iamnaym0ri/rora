import subprocess
from pathlib import Path
E=Path(__file__).resolve().parent
for args in [['d-inline-final.py','--resume'],['e-text-probe.py'],['e-legacy-pending.py']]:
 print('START '+str(args),flush=True)
 r=subprocess.run(['/Users/josh/.cache/rora-ios-tooling/venv/bin/python',str(E/args[0]),*args[1:]])
 if r.returncode:raise SystemExit(r.returncode)
 print('PASS '+str(args),flush=True)
