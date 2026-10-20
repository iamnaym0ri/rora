from pathlib import Path
import shutil,json,hashlib
p=Path(__file__).resolve().parent;dest=Path('/Users/josh/Projects/rora-main-b4/docs/reports/main-batch5/ios/release-55a42b25/evidence');dest.mkdir(parents=True,exist_ok=True)
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
images={'before.png','preinstall.png','install-ready.png','installed.png','final-feed.png'}
manifest=[]
for f in sorted(p.iterdir()):
 if not f.is_file() or f.name=='manifest.json':continue
 include=f.suffix in ['.json','.js','.mjs','.py','.sh','.plist'] or f.name in images or f.suffix=='.log' and f.name!='xcode-build.log'
 manifest.append({'file':f.name,'bytes':f.stat().st_size,'sha256':sha(f),'published':include})
 if include:shutil.copy2(f,dest/f.name)
log=p/'xcode-build.log';(dest/'xcode-build-tail.log').write_text('\n'.join(log.read_text().splitlines()[-100:])+'\n')
(dest/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
shutil.copy2(p/'receipt.json',dest.parent/'receipt.json')
print('Packed',sum(f['published'] for f in manifest),'evidence files plus Xcode tail and manifest.')
