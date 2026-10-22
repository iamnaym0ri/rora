from pathlib import Path
import json,hashlib,collections
root=Path(__file__).parent
load=lambda p:json.loads(p.read_text())
checks=[]
def check(name,kind,passed):checks.append(dict(name=name,kind=kind,pass_=bool(passed)))
for p in root.glob('F-*-keyboard.json'):
 v=load(p);dismissed=load(p.with_name(p.name.replace('-keyboard.json','-dismissed.json')));check(p.name,'value retained across Back',v['field'].get('value')==dismissed['field'].get('value'));check(p.name,'native keyboard containment',v['cover']>100 and v['outer']==0 and v['scale']==1 and v['field']['rect']['top']>=0 and v['field']['rect']['bottom']<=v['visible']+2)
for p in root.glob('F-*-status.json'):
 v=load(p);check(p.name,'native immediate Back',not v['screen']['keyboardShown'])
for p in root.glob('F-*-retained.json'):
 check(p.name,'input retained',load(p)['retained'])
for p in root.glob('F-*-return.json'):
 v=load(p);check(p.name,'exact Main origin',v['origin']['route']==v['finish']['route'] and abs(v['origin']['scroll']-v['finish']['scroll'])<=1 and v['finish']['outer']==0)
minima={}
for p in root.glob('F-*-contrast.json'):
 v=load(p)
 if p.name.startswith('F-profile'):
  check(p.name,'canvas foreground and name containment',v['scrim']==[12,12,13,.72] and v['nameTop']>=v['canvasTop'] and all(r['ratio']>=4.5 for r in v['rows']))
 else:check(p.name,'contrast',not [r for r in v['failures'] if not r.get('disabled')])
 minima[p.name]=min((r['ratio'] for r in v['rows'] if 'ratio'in r and not r.get('disabled')),default=None)
 if '-editor-' in p.name:check(p.name,'eleven work placeholders',sum(bool(r.get('placeholder')) for r in v['rows'])==11)
for p in root.glob('F-*-targets.json'):
 v=load(p);check(p.name,'44px targets',bool(v['rows']) and all(r['rect']['width']>=43.99 and r['rect']['height']>=43.99 for r in v['rows']))
 if p.name.startswith(('F-menu','F-setup')):
  named=[r for r in v['rows'] if (r.get('label') or '').startswith(('Refresh ','Open '))]
  if named:check(p.name,'named icon utility',all(not r['text'].strip() for r in named))
for size in [100,200]:
 a=load(root/f'F-legacy-whiteCube-palette-{size}.json');b=load(root/f'F-legacy-mossAtelier-palette-{size}.json')
 check(f'legacy-palettes-{size}','distinct existing unbound appearances',a['wall']!=b['wall'])
 for palette in ['whiteCube','mossAtelier']:
  v=load(root/f'F-legacy-{palette}-held-{size}.json');check(f'held-{palette}-{size}','pending admission badge','waiting for review' in v['text'].lower())
p=load(root/'preservation.json');check('preservation','surviving owner state and exact expiry accounting',p['accountAfter']==['30'] and p['documentedExpiry'] and p['survivingRowsUnchanged'] and p['localStorageChanged']==['rora.recovery.v1'] and p['retainedCookiesEqual'])
check('installation','installed APK equality',p['ordinarySha256']==p['installedSha256'])
a=load(root/'final-artifact.json');check('artifact','no fixture in ordinary',not a['forbiddenFixtureMarkers'] and a['config']['server']['hostname']=='localhost')
c=load(root/'cleanup-status.json');check('cleanup','launcher no keyboard/lock/forwards',c['topActivity'].startswith('com.sec.android.app.launcher/') and not c['screen']['keyboardShown'] and not c['lock'] and not c['forwards'])
assert len(list(root.glob('F-*-keyboard.json')))==60 and len(list(root.glob('F-*-return.json')))==10
assert len(list(root.glob('F-setup-*-setup-*-targets.json')))==4
counts=dict(collections.Counter(c['kind'] for c in checks))
result={'candidateProduct':'6416aa4e47820ed51d6bfc86aa70f6529ca07bd0','evidence':'Android native input plus read-only geometry; CSS100/200, not OS font scale. Final iPhone candidate review pending.','scope':'top-level F files only; first-source excluded; Setup final supplement bound separately; source equality in source-verification.json','counts':counts,'checks':checks,'failed':[c for c in checks if not c['pass_']],'contrastMinima':minima}
(root/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
manifest={}
for f in sorted(root.rglob('*')):
 if f.is_file() and f.name not in ['evidence-manifest.json']:
  data=f.read_bytes()
  if f.suffix in ['.md','.json','.jsonl','.mjs','.py','.ts','.html','.txt','.ps1']:data=data.replace(b'\r\n',b'\n')
  manifest[f.relative_to(root).as_posix()]=hashlib.sha256(data).hexdigest()
(root/'evidence-manifest.json').write_text(json.dumps({'hashRule':'UTF-8 text normalized to committed LF; binary unchanged','files':manifest},indent=2)+'\n')
print(json.dumps({'counts':counts,'failed':result['failed'],'files':len(manifest)}))
assert not result['failed']
