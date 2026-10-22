from pathlib import Path
import subprocess,sys,json
E=Path(__file__).resolve().parent
for script,args in [('review-showcase.py',['whiteCube','--resume','--resume-edit']),('review-showcase.py',['mossAtelier']),('review-menu.py',['whiteCube']),('review-menu.py',['mossAtelier']),('review-legacy-fixture.py',[])]:
 print('START',script,args,flush=True)
 subprocess.run([sys.executable,str(E/script),*args],check=True,cwd=E)
 print('PASS',script,args,flush=True)
