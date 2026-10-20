from pathlib import Path
import json, shutil, hashlib
s=Path('.b5-builds/release-1805fe28-evidence');d=Path('docs/reports/main-batch5/ios/release-1805fe28/evidence');d.mkdir(exist_ok=True)
# Preserve app bytes locally, publish hashes and selected native evidence. Raw AX trees remain local; their hashes are inventoried.
local=[]
for f in s.iterdir():
 if not f.is_file() or not f.stat().st_size:continue
 if f.name.endswith('-tree.json') or f.name=='final-tree.json':
  local.append({'path':str(f),'sha256':hashlib.sha256(f.read_bytes()).hexdigest()});continue
 if f.suffix in ['.json','.js','.py','.sh'] or f.name in ['npm-ci.log','mobile-build.log','cap-sync.log','install.log','xcode-build.log','health-probe.txt']:
  if f.suffix=='.json':
   try:json.loads(f.read_text())
   except Exception:continue
  shutil.copy2(f,d/f.name)
for n in ['readiness','preinstall','cards-initial','cards-library','cards-owned','comments-before','comments-keyboard','detail','preview','preview-return','saved-reader-open','saved-share','share-keyboard','share-child-closed','final-feed','return-guard']:
 f=s/(n+'.png')
 if f.exists():shutil.copy2(f,d/f.name)
frames=[]
for folder in sorted(s.glob('*-frames')):
 fs=sorted(folder.glob('*.jpg'));out=d/folder.name;out.mkdir(exist_ok=True)
 keep={0,2,4,6,len(fs)//3,2*len(fs)//3,len(fs)-1}
 for i,f in enumerate(fs):
  frames.append({'path':str(f.relative_to(s)),'sha256':hashlib.sha256(f.read_bytes()).hexdigest(),'published':i in keep})
  if i in keep:shutil.copy2(f,out/f.name)
(d/'native-frames.json').write_text(json.dumps({'recordedCount':len(frames),'publishedCount':sum(x['published'] for x in frames),'frames':frames},indent=2)+'\n')
(d/'local-native-trees.json').write_text(json.dumps(local,indent=2)+'\n')
manifest={'source':'1805fe28588588fc8b744c73ba0c0ca0f8d701da','files':[{'path':str(f.relative_to(d)),'sha256':hashlib.sha256(f.read_bytes()).hexdigest()} for f in sorted(d.rglob('*')) if f.is_file() and f.name!='manifest.json']}
(d/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('Published',len(manifest['files']),'files;',len(frames),'native frames,',sum(x['published'] for x in frames),'representatives')
