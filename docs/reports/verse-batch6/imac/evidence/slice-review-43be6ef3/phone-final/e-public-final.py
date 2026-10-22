import subprocess
from pathlib import Path
E=Path(__file__).resolve().parent
for script in ['e-public.py','e-public-work.py']:
 print('START '+script,flush=True)
 r=subprocess.run(['/Users/josh/.cache/rora-ios-tooling/venv/bin/python',str(E/script)])
 if r.returncode:raise SystemExit(r.returncode)
 print('PASS '+script,flush=True)
