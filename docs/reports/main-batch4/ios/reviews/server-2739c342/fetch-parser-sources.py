"""Read locked registry archives into a virtual source map for parser review.

No npm install, lifecycle scripts, application node_modules or config changes.
Archives are integrity-checked against the exact candidate lockfile. Only source
text/JSON is retained privately; the public receipt contains URLs and hashes.
"""
from pathlib import Path, PurePosixPath
import base64, concurrent.futures, hashlib, io, json, subprocess, tarfile, urllib.request

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[5]
SOURCE='2739c3428e54a94cfb33c2b6cf9633c10a312d5f'
lock=json.loads(subprocess.check_output(['git','show',SOURCE+':backend-logic/package-lock.json'],cwd=ROOT))['packages']
selected=set()
def resolve(parent,name):
 p=PurePosixPath(parent)
 while True:
  key=str(p/'node_modules'/name)
  if key in lock:return key
  if p==PurePosixPath('.'):raise RuntimeError((parent,name))
  p=p.parent
def walk(p):
 if p in selected:return
 selected.add(p)
 for name in lock[p].get('dependencies',{}):walk(resolve(p,name))
walk('node_modules/multer')
def fetch(p):
 d=lock[p];url=d['resolved'];assert url.startswith('https://registry.npmjs.org/')
 with urllib.request.urlopen(url,timeout=30) as r:body=r.read(8*1024*1024)
 algo,expected=d['integrity'].split('-',1)
 assert base64.b64encode(hashlib.new(algo,body).digest()).decode()==expected
 files={}
 with tarfile.open(fileobj=io.BytesIO(body),mode='r:gz') as tar:
  for f in tar:
   if not f.isfile():continue
   relative=PurePosixPath(*PurePosixPath(f.name).parts[1:])
   assert '..' not in relative.parts
   if relative.suffix not in ['.js','.json']:continue
   raw=tar.extractfile(f).read();files[p+'/'+str(relative)]=raw.decode('utf-8')
 receipt={'path':p,'version':d['version'],'url':url,'integrity':d['integrity'],'archiveSha256':hashlib.sha256(body).hexdigest(),
  'sourceHashes':{k:hashlib.sha256(v.encode()).hexdigest() for k,v in sorted(files.items())}}
 return files,receipt
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:results=list(pool.map(fetch,sorted(selected)))
files={k:v for f,r in results for k,v in f.items()}
assert hashlib.sha256(files['node_modules/multer/lib/make-middleware.js'].encode()).hexdigest()=='889b6e953c5d7b99576491b96d727734598b862dfd7abc0ce4e87f5fb28a3e48'
(HERE/'private').mkdir(exist_ok=True)
(HERE/'private/parser-sources.json').write_text(json.dumps(files))
(HERE/'parser-source-receipt.json').write_text(json.dumps({'source':SOURCE,'packages':[r for f,r in results],'installed':False,'lifecycleScriptsRun':False},indent=2)+'\n')
print(json.dumps({'pass':True,'packages':len(results),'sourceFiles':len(files),'installed':False,'multerMiddlewareMatchesServerHash':True}))
