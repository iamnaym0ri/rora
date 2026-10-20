from pathlib import Path
import json, hashlib
p=Path(__file__).resolve().parent
read=lambda n: json.loads((p/n).read_text())
base=read('before-preservation.json')
assert base['account']==28 and base['counts']=={'drafts':29,'actions':3,'mutations':0}
for n in ['preinstall-preservation.json','after-preservation.json','before-recovery-preservation.json','after-recovery-preservation.json']:
 d=read(n)
 for key in ['account','counts','journalHash','rows','durable','push']:assert d[key]==base[key],(n,key)
final=read('final-preservation.json'); original={r['key']:r for r in base['rows']}; now={r['key']:r for r in final['rows']}
assert final['account']==28 and final['push']==base['push']
assert all(now.get(k)==v for k,v in original.items())
assert now.keys()-original.keys()=={'draft:message:main:211'}
added=now['draft:message:main:211'];assert added['type']=='draft' and added['textChars']==0 and added['files']==0
assert final['counts']=={'drafts':30,'actions':3,'mutations':0} and final['durable']['matchesWorking']
for n in ['before-assets.json','after-assets.json']:assert read(n)=={'count':160,'matching':160,'mismatches':[]}
assert read('build.json')['source']=='3c540600df9104274fc46bc254f0ef66b1ff18dc'
cardCount=0
for n in ['cards-joined.json','cards-library.json','cards-owned.json']:
 cards=read(n)['cards'];assert cards
 for c in cards:assert abs(c['card']['bottom']-c['row']['bottom']-1)<.05,(n,c['id'])
 cardCount+=len(cards)
a=read('comments-before.json');b=read('comments-keyboard.json')
assert a['sheets'][0]['rect']==b['sheets'][0]['rect']
assert b['viewport']['vv']==508 and b['fields'][0]['rect']['bottom']==500
for n,cls in [('support-keyboard.json','main-surface-modal-card'),('post-share-keyboard.json','main-share-sheet-card')]:
 d=read(n); s=next(s for s in d['sheets'] if cls in s['class']);assert s['rect']['bottom']==896 and d['viewport']['vv']==508
assert read('feed-share-child-closed.json')['parent']==1 and read('feed-share-child-closed.json')['share']==0
assert read('feed-reader-closed.json')['parent']==0
short=read('dm-short.json')['frames'];long=read('dm-long.json')['frames']
assert short[-1]['view']=='thread' and short[-1]['x']==0 and max(f['x'] for f in short)>40
assert long[-1]['view']=='list' and max(f['x'] for f in long)>300
assert read('profile-clean-nonedge.json')['path']=='/profile/rora'
assert read('profile-clean-edge.json')['path']=='/main/messages' and 'rora' in read('profile-clean-edge.json')['text']
assert read('browser-summary.json')['count']==454
assert '# pass 48' in (p/'node-tests.log').read_text() and '# fail 0' in (p/'node-tests.log').read_text()
font=read('font-check.json');assert 'Edu AU VIC WA NT Pre' in font['mainFont'] and 'Playwrite IS' in font['nativeIdentityToken']
assert read('incident-after-leave.json')['rooms']==0 and read('incident-after-leave.json')['dialogs']==[]
assert read('final-ui.json')=={'path':'/main/feed','dialogs':0,'rooms':0}
frames=read('native-frames.json')
for f in frames['frames']:
 if f['published']:assert hashlib.sha256((p/f['path']).read_bytes()).hexdigest()==f['sha256']
result={'verification':'PASS: evidence consistency, not unrestricted U3 compliance','source':read('build.json')['source'],'originalRowsPreserved':len(original),'finalCounts':final['counts'],'additionalEmptyDraft':added['key'],'u3Incident':'unintended call join, left; no certification for this turn','cardMeasurements':cardCount,'nodeTests':48,'browserAssertions':454,'nativeFrames':frames['recordedCount'],'publishedFrames':frames['publishedCount'],'swipeSamples':len(short)+len(long),'unverified':['Saved viewer: API timeout','physical destructive confirmation','star/Sent native animation: no mutation fixture','new backend deployment behavior']}
(p/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2))
