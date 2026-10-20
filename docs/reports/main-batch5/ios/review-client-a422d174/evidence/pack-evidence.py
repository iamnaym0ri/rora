from pathlib import Path
import shutil,json,hashlib
p=Path(__file__).resolve().parent;dest=Path('/Users/josh/Projects/rora-main-b4/docs/reports/main-batch5/ios/review-client-a422d174/evidence');dest.mkdir(parents=True,exist_ok=True)
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
manifest=[]
images={f'{kind}-{state}.png' for kind in ['uncertain','offline','service'] for state in ['open','closed']}|{'before.png','preinstall.png','final-feed.png','outside-closed.png','interruption-closed.png'}
for f in sorted(p.iterdir()):
 if not f.is_file() or f.name=='manifest.json':continue
 include=f.suffix in ['.js','.mjs','.py','.sh','.json','.plist'] or f.name in images or f.suffix=='.log' and f.name!='xcode-build.log'
 manifest.append({'file':f.name,'bytes':f.stat().st_size,'sha256':sha(f),'published':include})
 if include:shutil.copy2(f,dest/f.name)
log=p/'xcode-build.log';(dest/'xcode-build-tail.log').write_text('\n'.join(log.read_text().splitlines()[-100:])+'\n')
frames=[]
for directory in sorted(p.glob('*-frames')):
 fs=sorted(directory.glob('*.jpg'));selected=sorted({0,1,2,4,8,len(fs)//2,len(fs)-1})
 for i,f in enumerate(fs):
  keep=i in selected;frames.append({'file':str(f.relative_to(p)),'sha256':sha(f),'published':keep})
  if keep:(dest/directory.name).mkdir(exist_ok=True);shutil.copy2(f,dest/directory.name/f.name)
(dest/'manifest.json').write_text(json.dumps({'files':manifest,'frames':frames},indent=2)+'\n')
print(json.dumps({'publishedFiles':len(list(dest.rglob('*'))),'nativeFrames':len(frames),'publishedFrames':sum(x['published'] for x in frames)},indent=2))
