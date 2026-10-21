"""Verify scoped review observations, preservation receipts and publication links.
No phone operations, build, network or mutation of product source.
"""
import json,re,hashlib
from pathlib import Path
E=Path(__file__).resolve().parent
read=lambda n:json.loads((E/n).read_text())
checks=[]
def check(name,ok):
 assert ok,name
 checks.append(name)
def geom(n):return read(n+'-geometry.json')
def scroll(n,sel='.rd-scroll'):
 return next(x['scrollTop'] for x in geom(n)['elements'] if x['selector']==sel)
a=read('artifacts.json')
check('ordinary fixture-free',a['ordinary']['fixtureMarkers']==[])
check('fixture identified',bool(a['fixture']['fixtureMarkers']))
check('signing and entitlements preserved',a['ordinary']['certificateSha256']==a['fixture']['certificateSha256'] and a['ordinary']['entitlements']==a['fixture']['entitlements'])
check('real and fixture storage origins differ',a['ordinary']['host']!=a['fixture']['host'])
before=read('before-preservation.json'); pre=read('preinstall-preservation.json')
for k in ['account','counts','rows','journalHash','durable','push']:
 check('before/preinstall '+k,before[k]==pre[k])
check('fresh real state',pre['account']==28 and pre['counts']=={'drafts':28,'actions':3,'mutations':0} and len(pre['rows'])==31 and pre['durable']['matchesWorking'])
check('work first open at title',scroll('05-work-title')==0)
check('list restored',scroll('04-list-scrolled')==scroll('21-list-return')==669)
check('Main restored',scroll('02-main-scrolled','.main-verses-mobile-stage')==scroll('23-main-return','.main-verses-mobile-stage')==220)
check('enlarged fresh work at title',scroll('40-large-fresh-work')==0)
check('enlarged direct Back restores list',scroll('39-large-list')==scroll('43c-list-return')==1321)
for n in ['11-discussion-keyboard','28-daylight-keyboard','13-menu-keyboard','15-identity','32-light-editor-200']:
 g=geom(n);check(n+' zero outer pan',g['outer']['y']==0 and g['viewport']['top']==0 and g['viewport']['visibleHeight']==508)
for n in ['11-discussion-keyboard','28-daylight-keyboard']:
 g=geom(n); controls=g['controls'];textarea=next(x for x in controls if x['tag']=='TEXTAREA' and not x['inert']);send=next(x for x in controls if x['label']=='Send discussion entry' and not x['inert'])
 check(n+' field/send visible',textarea['rect']['bottom']<=508 and send['rect']['bottom']<=508)
c=read('45-content-contrast.json')
check('normal size contrast repro',not c['textScale'])
check('child text white',any(r['selector']=='.v-command-panel-control-command span' and r['color']=='rgb(255, 255, 255)' for r in c['rows']))
check('cream command surface',any(r['selector']=='.v-command-panel' and r['background']=='rgb(239, 233, 220)' for r in c['rows']))
for r in read('android-received/provenance.json')['files']:
 check('Android exact '+r['path'],hashlib.sha256((E/'android-received'/r['path']).read_bytes()).hexdigest()==r['sha256'])
report=E.parent.parent/'slice-review-31a7b2f3.md'
for link in re.findall(r'\]\(([^)#]+)(?:#[^)]*)?\)',report.read_text()):
 if not link.startswith('https:'):check('link '+link,(report.parent/link).exists())
# Do not manufacture an after-install pass while restoration is pending.
after=E/'after-ordinary-preservation.json'
if after.exists():
 d=json.loads(after.read_text())
 for k in ['account','counts','rows','journalHash','durable','push']:check('after ordinary '+k,pre[k]==d[k])
 installed=read('ordinary-installed-assets.json')
 check('ordinary installed bytes',installed['count']==installed['matching']==len(a['ordinary']['assets']) and not installed['mismatches'])
 check('installed ordinary origin and no fixture',installed['origin']=='capacitor://app.rorasocial.com' and not installed['fixture'])
 fresh=read('retry-a2/fresh-real-preservation.json')
 check('fresh copied real store before restoration',fresh['journalHash']==pre['journalHash'] and fresh['allRowsUnchangedByExactWholeJournal'] and fresh['counts']==pre['counts'] and fresh['pushUnchanged'])
 check('fresh durable record contains journal',any(x['containsExactWorkingJournal'] for x in fresh['durableRecords']))
 final=read('retry-a2/final-preservation.json')
 for k in ['account','counts','rows','journalHash','durable','push']:check('final '+k,pre[k]==final[k])
 check('safe final Feed state',final['path']=='/main/feed' and final['dialogs']==0 and final['viewport']['vvHeight']==896 and final['viewport']['offsetTop']==0)
 stopped=read('retry-a2/final-device-status.json')
 check('WDA and forwards stopped',stopped['runner_pid'] is None and all(x is None for x in stopped['forwards'].values()))
 root=geom('retry-a2/02-root-main')
 check('long visit return failure recorded',root['path']=='/main/verses' and next(x['scrollTop'] for x in root['elements'] if x['selector']=='.main-verses-mobile-stage')==0)
 expiry=read('retry-a2/origin-expiry-results.json')
 check('isolated TTL boundary confirmed',[x['retainsExpectedScroll'] for x in expiry['cases']]==[True,True,True,False,False])
else:
 check('restoration limitation honest','fixture is still installed' in report.read_text())
print(json.dumps({'checksPassed':len(checks),'checks':checks,'ordinaryRestorationVerified':after.exists()},indent=2))
