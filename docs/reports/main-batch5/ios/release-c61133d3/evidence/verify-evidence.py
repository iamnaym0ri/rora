from pathlib import Path
import json, hashlib

p = Path(__file__).resolve().parent
read = lambda name: json.loads((p / name).read_text())
before = read('before-build.json')
checkpoints = ['before-build.json','preinstall.json','postinstall.json','final-preservation.json']
for name in checkpoints:
    row = read(name)
    assert row['account'] == 28 and row['meStatus'] == 200
    assert row['counts'] == {'drafts':31,'actions':3,'mutations':0} and len(row['rows']) == 34
    assert all(r['state'] == 'failed' for r in row['rows'] if r['type'] == 'action')
    for key in ['rows','journalHash','durable','push']:
        assert row[key] == before[key], (name,key)
prior = json.loads((p.parent.parent/'review-client-04d828ef/evidence/final-preservation.json').read_text())
for key in ['rows','journalHash','durable','push']:
    assert before[key] == prior[key]
final = read('final-preservation.json')
assert final['path'] == '/main/feed' and final['dialogs'] == 0 and final['focus'] == 'BODY'
assert final['viewport']['scale'] == 1 and final['viewport']['vvHeight'] == 896
assert final['entry'] == ['capacitor://app.rorasocial.com/assets/index-BbGsNwb8.js']
assert read('cleanup.json')['probes'] == [] and read('keyboard-cleared.json')['temporaryValue'] == ''
assert read('installed-assets.json') == {'count':160,'matching':160,'mismatches':[]}
assert read('saved-menu.json') == {'menus':['Report\nUnsave'],'centreCount':0}
opened = read('reader-open.json')
c = opened['close']; r,s = c['rect'],c['svg']
assert r['width'] == r['height'] == 40 and c['border'] == '1px solid rgb(255, 255, 255)' and c['radius'] == '50%'
assert r['x']+20 == s['x']+s['width']/2 and r['y']+20 == s['y']+s['height']/2
heights = sorted(set(round(f['height'],3) for f in opened['frames'] if 'height' in f))
assert len(heights)>3 and heights[0]<heights[-1]
closed=read('reader-closed.json'); assert closed['centreCount']==0
assert any(0<float(f['opacity'])<1 for f in closed['frames'] if 'opacity' in f)
assert any(f.get('absent') for f in closed['frames'])
for name in ['reader-share.json','aesthetic-share.json']:
    v=read(name);assert v['z']=='3200' and all(v[k] for k in ['topmost','centreInert','focusInSheet'])
assert read('reader-restored.json') == {'sheetCount':0,'centreInert':False,'focusInCentre':True}
kb,sc=read('keyboard-before.json'),read('keyboard-scroll.json')
assert kb['viewport']==sc['viewport']=={'height':508,'offset':0,'scale':1}
assert kb['boxes'][1]['client']==168 and all(r['height']==56 for r in kb['rows']) and len(kb['rows'])>3
assert kb['boxes'][2]['rect']['bottom']<508
assert kb['boxes'][1]['top']==0 and sc['boxes'][1]['top']>0
assert kb['boxes'][0]['top']==sc['boxes'][0]['top']==304 and kb['card']['rect']==sc['card']['rect']
targets={'post':('/profile/iamnaym0ri','?post=72'),'verse':('/main/my-liblary/preview',''),'profile':('/profile/rora',''),'custom':('/profile/rora','')}
links=[]
for mode in ['warm','cold']:
    for name,(path,query) in targets.items():
        suffix='-confirm' if (mode,name)==('warm','custom') else ''
        v=read(f'link-{mode}-{name}{suffix}.json')
        assert (v['path'],v['search'])==(path,query), (mode,name,v)
        assert v['visibility']=='visible' and not v['nativeOpening'] and v['alerts']==[] and v['dialogs']==[]
        if name=='post':assert v['focusedPosts']==1
        if mode=='cold':assert read(f'link-cold-{name}-stopped.json')['state']==1
        links.append({'mode':mode,'target':name,'path':v['path'],'query':v['search'],'timeOrigin':v['timeOrigin'],'pass':True})
assert len(set(v['timeOrigin'] for v in links if v['mode']=='cold'))==4
assert read('link-warm-custom-origin.json')['path']=='/main/feed'
warm_origins=[v['timeOrigin'] for v in links if v['mode']=='warm']
assert max(warm_origins)-min(warm_origins)<=2  # WebKit timestamp rounding, no process termination
assert read('notes-cleanup.json')['temporaryNoteRemoved'] and read('notes-cleanup.json')['originalNoteUnchanged']
health=read('health.json'); assert health['deployedSha']=='52412cee98a93b871658fb7da05a26f795028267' and health['status']=='ok'
assert len(health['workers'])==14 and all(w['status']=='ok' for w in health['workers'].values())
build=read('build.json'); assert build['source']=='c61133d3176fd063ba97c455ebded0f5de874ad4'
archive=p.parents[5]/'.b5-builds/release-c61133d3-evidence/Rora-B5-R3-c61133d3.app.zip'
assert hashlib.sha256(archive.read_bytes()).hexdigest()==build['archiveSha256']
(p/'links-verification.json').write_text(json.dumps(links,indent=2)+'\n')
result={'passed':True,'source':build['source'],'finalAt':final['at'],'account':28,'drafts':31,'failedActions':3,'rows':34,
        'journalHash':before['journalHash'],'allFullRowsDurablePushEqual':True,'matchesPriorCandidate':True,'checkpoints':checkpoints,
        'installedAssetsMatch':160,'linkCasesPassed':8,'nativeFamilies':['Reader','Aesthetic'],
        'keyboard':{'visibleRows':3,'rowHeight':56,'client':168,'sendBottom':kb['boxes'][2]['rect']['bottom'],'viewportBottom':508,'innerScroll':[0,sc['boxes'][1]['top']],'outerScroll':[304,304]},
        'contentLoadHeights':heights,'finalPath':final['path'],'probesRemoved':True,'temporaryTextCleared':True,'temporaryNoteRemoved':True}
(p/'final-verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({k:v for k,v in result.items() if k!='contentLoadHeights'},indent=2))
