from pathlib import Path
import subprocess,tarfile,io,json,hashlib,shutil
root=Path('C:/rw/main-b4'); out=root/'output/release2-a1'; dest=out/'source'
R='85b10e22ccc7936024b58d116487b95e304f324a'
manifest=json.loads(subprocess.check_output(['git','show',R+':shared/legal/release.json'],cwd=root))
paths=['rora-frontend','backend-logic','shared']
bindings=manifest['sourceBindings']
print('bindings type',type(bindings).__name__)
if isinstance(bindings,dict): bound=list(bindings)
else: bound=[x['path'] for x in bindings]
paths+= [p for p in bound if not p.startswith(('rora-frontend/','backend-logic/','shared/'))]
assert not any(p.startswith('docs/parking') for p in paths)
data=subprocess.check_output(['git','archive',R,*paths],cwd=root)
dest.mkdir(parents=True,exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(data)) as t:t.extractall(dest,filter='data')
proof={}
for d in ['rora-frontend','backend-logic']:
 proof[d]=hashlib.sha256((dest/d/'package-lock.json').read_bytes()).hexdigest()
shutil.copyfile(root/'rora-frontend/android/app/google-services.json',dest/'rora-frontend/android/app/google-services.json')
(out/'source.json').write_text(json.dumps({'release':R,'pathRoots':paths,'locks':proof},indent=2)+'\n')
print(json.dumps(proof))
