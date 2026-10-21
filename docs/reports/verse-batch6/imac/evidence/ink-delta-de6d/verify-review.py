from pathlib import Path
import json,re,hashlib
E=Path(__file__).resolve().parent
read=lambda n:json.loads((E/n).read_text());checks=[]
def check(n,v):
 assert v,n
 checks.append(n)
pre=read('before-preservation.json');check('account28/31rows',pre['account']==28 and pre['counts']=={'drafts':28,'actions':3,'mutations':0} and len(pre['rows'])==31)
for n in ['preinstall-preservation.json','after-ordinary-preservation.json','final-preservation.json']:
 d=read(n)
 for k in ['account','counts','rows','journalHash','durable','push']:check(n+' '+k,d[k]==pre[k])
fresh=read('fresh-real-preservation.json');check('copied real store before restore',fresh['journalHash']==pre['journalHash'] and fresh['allRowsUnchangedByExactWholeJournal'] and fresh['pushUnchanged']);check('copied durable journal',any(x['containsExactWorkingJournal'] for x in fresh['durableRecords']))
for kind,count in [('fixture',153),('ordinary',152)]:
 d=read(kind+'-installed-assets.json');check(kind+' installed files',d['count']==d['matching']==count and all(x['ok'] for x in d['results']));check(kind+' installed origin',d['origin']=='capacitor://'+('b6-reader-fixture.local' if kind=='fixture' else 'app.rorasocial.com'))
for n in ['08-cream-content','09-cream-content-200','10-cream-editor-200','11-cream-editor','16-dark-content','17-dark-content-200','18-dark-editor-200','19-dark-editor']:
 d=read(n+'-inspect.json');g=read(n+'-geometry.json');check(n+' contrast',len(d['roles'])>3 and min(x['contrast'] for x in d['roles'])>=4.5);check(n+' outer origin',g['outer']['y']==0 and g['viewport']['top']==0)
 if 'editor' in n:
  field=next(x for x in g['elements'] if x['selector']=='input' and not x['inert']);check(n+' field in viewport',field['rect']['bottom']<=g['viewport']['visibleHeight']==508)
 if '200' in n:check(n+' scale',d['textScale']=='200%')
for n in ['05-root-return','22-menu-return']:
 d=read(n+'-inspect.json');check(n+' Main position220',d['path']=='/main/verses' and d['mainScroll']==220 and d['pending'] is None)
for n in ['04-clock','14-clock']:
 d=read(n+'-inspect.json');check(n+' expired original handoff',d['clock']['advancedMs']>=1680000 and d['now']-d['pending']['createdAt']>600000 and d['pending']['accountId']=='1001')
g=read('21-search-keyboard-geometry.json');check('Menu keyboard no outer pan',g['viewport']['visibleHeight']==508 and g['viewport']['top']==g['outer']['y']==0)
a=read('artifacts.json');check('ordinary fixture-free',a['ordinary']['fixtureMarkers']==[]);check('signing unchanged',a['ordinary']['certificateSha256']==a['fixture']['certificateSha256']=='f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4');check('entitlements equal',a['ordinary']['entitlements']==a['fixture']['entitlements'])
f=read('final-preservation.json');check('final safe MainFeed',f['path']=='/main/feed' and f['dialogs']==0 and f['viewport']['vvHeight']==896 and f['viewport']['offsetTop']==0)
s=read('final-device-status.json');check('WDA/forwards stopped',s['runner_pid'] is None and all(v is None for v in s['forwards'].values()))
report=E.parent.parent/'slice-review-de6ddf4a.md'
for link in re.findall(r'\]\(([^)#]+)(?:#[^)]*)?\)',report.read_text()):
 if not link.startswith('https:'):check('report link '+link,(report.parent/link).exists())
check('Android200 gap named','I6-SLICE-03' in report.read_text() and 'CHANGES-REQUIRED' in report.read_text())
print(json.dumps({'passed':len(checks),'checks':checks},indent=2))
