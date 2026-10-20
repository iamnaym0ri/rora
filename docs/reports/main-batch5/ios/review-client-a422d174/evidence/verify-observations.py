from pathlib import Path
from PIL import Image
import json,hashlib
p=Path(__file__).resolve().parent
load=lambda n:json.loads((p/n).read_text())
base=load('before-preservation.json');results={}
assert base['account']==28 and base['counts']=={'drafts':30,'actions':3,'mutations':0}
assert all(r['state']=='failed' for r in base['rows'] if r['type']=='action')
for name in ['preinstall-preservation','after-preservation','final-preservation']:
 d=load(name+'.json')
 for k in ['account','journalHash','rows','durable','push','counts','origin']:assert d[k]==base[k],(name,k)
 assert d['meStatus']==200 and d['durable']['matchesWorking'],name
 results[name]={'account':d['account'],'counts':d['counts'],'journalHash':d['journalHash'],'allRowHashesEqual':True,'durableAndPushEqual':True}
assert load('before-assets.json')['matching']==160
assert load('after-assets.json')['matching']==160
pixels={}
for k in ['uncertain','offline','service']:
 d=load(k+'-open.json');closed=load(k+'-closed.json')
 assert d['kind']==k and d['iconCount']==1 and d['warningCount']==0
 assert d['dialog']['background']=='rgb(0, 0, 0)' and d['dialog']['border']=='1px solid rgb(255, 255, 255)'
 assert d['icon']['color']=='rgb(216, 58, 123)' and d['icon']['width']=='52px'
 for b in d['buttons']:assert b['background']=='rgb(0, 0, 0)' and b['color']=='rgb(255, 255, 255)' and b['border']=='1px solid rgb(255, 255, 255)'
 assert closed['layerCount']==closed['resumeCount']==closed['inertCount']==0
 assert closed['focus']['fixtureKind']==k
 assert not any(closed['body'].values()) and not closed['html']['overflow']
 im=Image.open(p/(k+'-open.png')).convert('RGB');scale=im.width/414;rect=d['dialog']['rect'];ir=d['icon']['rect']
 bounds=lambda r:(int(r['x']*scale),int(r['y']*scale),int((r['x']+r['width'])*scale),int((r['y']+r['height'])*scale))
 regions={'background':bounds(rect),'border':bounds(rect),'icon':bounds(ir)}
 colors={'background':(0,0,0),'border':(255,255,255),'icon':(216,58,123)};px={}
 for n,col in colors.items():
  x0,y0,x1,y1=regions[n];found=[]
  for y in range(y0,y1):
   for x in range(x0,x1):
    # White must be on the outer edge, not text or button borders.
    if n=='border' and not (x<x0+3 or x>=x1-3 or y<y0+3 or y>=y1-3):continue
    if im.getpixel((x,y))==col:found.append([x,y])
  assert found,(k,n)
  px[n]={'rgb':list(col),'sampleXY':found[len(found)//2],'exactPixelCount':len(found)}
 pixels[k]=px
for k in ['outside-closed','interruption-closed','final-ui']:
 d=load(k+'.json');assert d['layerCount']==d['resumeCount']==d['inertCount']==0,(k,d)
 assert not any(d['body'].values()) and not d['html']['overflow'],(k,d)
assert load('diagnostic-cleanup.json')=={'diagnosticFields':0,'layer':0}
assert load('final-ui.json')['fixtures']==0 and load('final-ui.json')['path']=='/main/feed'
out={'source':'a422d17433a2a1125c9aa6bf6b311393395c81fc','review':'pass','build':load('build.json'),'preservation':results,'pixels':pixels,'installedAssets':load('after-assets.json'),'close':'all three: native Close; zero layers/resume/inert/scroll locks; fixture focus returned','outside':'native outside tap; full cleanup','interruption':'temporary inert-free diagnostic field INSIDE notice; native tap without typing; notice dismissed, input removed, keyboard restored; not a real app form','testPortability':'original 13/16 macOS; 3 plain Tab assertions fail also in plain HTML. Option-Tab test-only adaptation 16/16. Candidate unchanged.','releaseFixtureAbsent':{n:load(n+'-fixture-absence.json')['fixtureAbsent'] for n in ['web','mobile']},'final':'Feed; fixtures and diagnostic field removed; no live writes/network toggles; dev fixture build stays installed until R4','ownerAccepted':False}
(p/'receipt.json').write_text(json.dumps(out,indent=2)+'\n');print(json.dumps(out,indent=2))
