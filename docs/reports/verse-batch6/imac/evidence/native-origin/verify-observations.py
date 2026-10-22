import json,hashlib
from pathlib import Path
p=Path(__file__).resolve().parent
load=lambda name:json.loads((p/name).read_text())
before=load('before-preservation.json')
for name in ['preinstall','after','native-final','restored','final']:
 value=load(name+'-preservation.json')
 for k in ['account','counts','journalHash','rows','durable','push','entry','origin']:
  assert before[k]==value[k],(name,k)
assert before['account']==28 and before['counts']=={'drafts':28,'actions':3,'mutations':0}
final=load('final-preservation.json')
assert final['path']=='/main/feed' and final['focus']=='BODY' and final['dialogs']==0
assert final['viewport']['vvHeight']==896 and final['viewport']['offsetTop']==0
results={}
for name in ['02-main-search','09-search-before','10-search-focus','11-search-dismissed','12-collection','13-work-before','14-discussion-focus','15-discussion-dismissed','16-collection-return','17-main-return','18-aesthetic-feed','19-aesthetic-explore','20-native-final']:
 value=load(name+'-geometry.json')
 assert value['scroll']['y']==0 and value['viewport']['vvTop']==0,name
 results[name]={'path':value['path'],'outerY':0,'visibleHeight':value['viewport']['vvHeight'],'innerScroll':{e['selector']:e['scrollTop'] for e in value['elements'] if e['selector'] in ['.rd-scroll','.main-verses-mobile-stage']}}
for name,selector,visible in [('10-search-focus','input:focus',True),('14-discussion-focus','textarea:focus',False)]:
 value=load(name+'-geometry.json');field=next(e for e in value['elements'] if e['selector']==selector)
 root=next(e for e in value['elements'] if e['selector']=='.rora-verse-runtime')
 assert root['vars']['--mobile-keyboard-inset']=='388px'
 assert root['vars']['--mobile-visible-height']=='508px' and root['vars']['--mobile-visible-top']=='0px'
 assert value['viewport']['height']==896
 bottom=field['rect']['y']+field['rect']['height'];assert (bottom<=508)==visible
 results[name]['fieldBottom']=bottom;results[name]['fieldVisible']=visible
for name in ['before-assets.json','restored-assets.json']:
 value=load(name);assert value['count']==152 and value['matching']==152 and not value['mismatches']
assert load('post-asset-probe.json')['assets']=={'count':152,'matching':152,'mismatches':[]}
assert load('build.json')['source']=='1a00eb448dc2ff5ff0695c1a3799c8689ed527c8'
assert load('restore-artifact.json')['source']=='dec33f2181d378b97cae4d62e7281a672d27692d'
report={'nativeOuterOriginChecks':'pass for measured iPhone paths','keyboardJourney':'INTEGRATION REQUIRED: I6-NATIVE-02 discussion below keyboard','preservation':'31 rows identical across 6 checkpoints','journalHash':before['journalHash'],'finalInstalledSource':'dec33f2181d378b97cae4d62e7281a672d27692d','results':results}
(p/'observation-verification.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:v for k,v in report.items() if k!='results'},indent=2))
