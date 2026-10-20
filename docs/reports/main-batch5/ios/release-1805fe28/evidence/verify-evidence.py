from pathlib import Path
import json, hashlib
p=Path(__file__).resolve().parent
read=lambda n:json.loads((p/n).read_text())
b=read('before-preservation.json')
assert b['account']==28 and b['counts']=={'drafts':30,'actions':3,'mutations':0}
for n in ['preinstall-preservation.json','after-preservation.json','final-preservation.json']:
 d=read(n)
 for k in ['account','counts','rows','journalHash','durable','push']:assert d[k]==b[k],(n,k)
 assert d['meStatus']==200
for n in ['before-assets.json','after-assets.json']:assert read(n)=={'count':160,'matching':160,'mismatches':[]}
r=read('build.json');assert r['source']=='1805fe28588588fc8b744c73ba0c0ca0f8d701da'
assert r['archiveSha256']=='0ff94a6688fcdfce101672a276f3035e2e8c4e275fa87c8bfe6b001ddc31ce19'
assert r['certificateSha256']=='f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4'
count=0
for name in ['cards-initial.json','cards-library.json','cards-owned.json']:
 d=read(name)
 for c in d['cards']:
  assert abs(c['card']['bottom']-c['row']['bottom']-1)<.01,(name,c['id'])
  assert any(t['text'] in ['Enter','Preview'] for t in c['buttons'])
  if c['id']=='1':assert c['font'].startswith('Playwrite IS') and c['title']=='Aesthetic'
 count+=len(d['cards'])
a=read('comments-before.json');c=read('comments-keyboard.json')
assert a['sheets'][0]['rect']==c['sheets'][0]['rect']
assert c['sheets'][0]['rect']['bottom']==896 and c['viewport']['vv']==508
assert c['fields'][0]['valueLength']==0 and abs(c['fields'][0]['rect']['bottom']-500)<1
assert read('preview-nonedge-after.json')['path']=='/main/aesthetics/preview'
assert read('preview-edge-after.json')['path']=='/main/verses'
a=read('saved-share-ui.json');c=read('share-keyboard.json')
select=lambda d:[x for x in d['sheets'] if x['class'].startswith('main-share-sheet-card')][0]
assert select(a)['rect']==select(c)['rect'] and select(c)['rect']['bottom']==896
assert c['fields'][0]['valueLength']==0 and c['fields'][0]['rect']['bottom']<c['viewport']['vv']
assert read('share-child-closed.json')['parent']==1 and read('share-child-closed.json')['share']==0
assert read('saved-outside.json')['dialogs']==0 and read('saved-outside.json')['parent']==0
assert read('saved-reader-open.json')['post'][0]['class']=='main-feed-post-overlay-shell is-reader-preview'
f=read('final-preservation.json');assert f['path']=='/main/feed' and f['dialogs']==0 and f['focus']=='BODY'
manifest=read('manifest.json')
for x in manifest['files']:
 assert hashlib.sha256((p/x['path']).read_bytes()).hexdigest()==x['sha256'],x['path']
print(f'PASS: exact R, original certificate, 160 assets; account28/all33 rows, durable and push unchanged at four snapshots; {count} anchored cards, C1 font, native keyboard/edge outcomes, final Feed; {len(manifest["files"])} evidence hashes.')
