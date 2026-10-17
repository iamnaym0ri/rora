"""Fetch locked Zod source into an ignored virtual map; no install or scripts."""
from pathlib import Path
import subprocess,json,urllib.request,hashlib,base64,tarfile,io
HERE=Path(__file__).resolve().parent
ROOT=next(p for p in HERE.parents if (p/'.git').exists())
SOURCE='6e4473cf7479849635d1fb70916191b49c46709a'
lock=json.loads(subprocess.check_output(['git','show',SOURCE+':backend-logic/package-lock.json'],cwd=ROOT))['packages']['node_modules/zod']
raw=urllib.request.urlopen(lock['resolved'],timeout=30).read()
algorithm,expected=lock['integrity'].split('-',1)
assert base64.b64encode(hashlib.new(algorithm,raw).digest()).decode()==expected
files={}
with tarfile.open(fileobj=io.BytesIO(raw),mode='r:gz') as tar:
 for item in tar.getmembers():
  if item.isfile() and item.name.startswith('package/') and item.name.endswith(('.cjs','.json')):
   files['node_modules/zod/'+item.name[len('package/'):]]=tar.extractfile(item).read().decode()
(HERE/'private').mkdir(exist_ok=True)
(HERE/'private/zod-sources.json').write_text(json.dumps(files))
receipt={'source':SOURCE,'package':lock,'archiveSha256':hashlib.sha256(raw).hexdigest(),'sourceHashes':{p:hashlib.sha256(s.encode()).hexdigest() for p,s in files.items()}}
(HERE/'zod-source-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps({'passed':True,'version':lock['version'],'sourceFiles':len(files),'installed':False}))
