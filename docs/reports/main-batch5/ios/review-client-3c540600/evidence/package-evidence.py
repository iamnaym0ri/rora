from pathlib import Path
import json,shutil,hashlib
src=Path('.b5-builds/client-3c540600-evidence'); dst=Path('docs/reports/main-batch5/ios/review-client-3c540600/evidence'); dst.mkdir(exist_ok=True)
# Keep readable audit inputs, native action receipts and outputs. Exclude raw app/package and redundant bulk build output.
exclude={'before-ui.json','installed-before-apps.json'}
for f in src.iterdir():
 if f.is_file() and f.suffix in {'.json','.js','.mjs','.py','.sh'} and f.name not in exclude and f.stat().st_size:
  if f.suffix=='.json':
   try:json.loads(f.read_text())
   except Exception:continue
  shutil.copy2(f,dst/f.name)
for n in ['node-tests.log','mobile-build.log','cap-sync.log','install.log','recovery-launch.log']:
 shutil.copy2(src/n,dst/n)
screens=['cards-joined','cards-library','cards-owned','comments-before','comments-keyboard','card-detail','preview','profile-share-before','profile-share-keyboard','support-before','support-keyboard','dm-open','dm-returned','chat-work-open','feed-reader-open','feed-reader-share','post-share-keyboard','saved-reader-open','saved-reader-error','profile-clean-edge','final-feed']
for n in screens:shutil.copy2(src/(n+'.png'),dst/(n+'.png'))
frames=[]
for n in ['comments-keyboard-frames','preview-edge-frames','settings-edge-frames','dm-short-frames','dm-long-frames','profile-clean-edge-frames']:
 fs=sorted((src/n).glob('*.jpg')); (dst/n).mkdir(exist_ok=True)
 selected=sorted(set([0,len(fs)//4,len(fs)//2,3*len(fs)//4,len(fs)-1]))
 for i,f in enumerate(fs):
  frames.append({'path':n+'/'+f.name,'sha256':hashlib.sha256(f.read_bytes()).hexdigest(),'published':i in selected})
  if i in selected:shutil.copy2(f,dst/n/f.name)
(dst/'native-frames.json').write_text(json.dumps({'recordedCount':len(frames),'publishedCount':sum(x['published'] for x in frames),'frames':frames},indent=2)+'\n')
print('Packaged',len(list(dst.rglob('*'))),'entries;',len(frames),'native frames,',sum(x['published'] for x in frames),'representatives')
