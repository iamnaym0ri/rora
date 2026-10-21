from pathlib import Path
import json,hashlib,subprocess
E=Path(__file__).resolve().parent;results=[]
for p in sorted(E.glob('iphone-*.json')):
 d=json.loads(p.read_text())
 if 'rows' not in d:continue
 assert d['fixture'] and d['outerY']==0 and d['viewport']['top']==0 and d['viewport']['scale']==1,p.name
 assert not d['failures'],(p.name,d['failures'])
 assert p.with_suffix('.png').exists()
 results.append({'file':p.name,'rows':len(d['rows']),'outerY':d['outerY'],'viewport':d['viewport'],'headings':[r for r in d['rows'] if r['text']=='Publishing controls'],'resourceContrastMin':min((r['contrast'] for r in d['resourceContrast']),default=None),'errors':d.get('errors',[])})
pre=json.loads((E/'before-preservation.json').read_text())
preinstall=json.loads((E/'preinstall-preservation.json').read_text())
for k in ['account','counts','rows','journalHash','durable','push']:assert preinstall[k]==pre[k],k
assert pre['account']==28 and pre['counts']=={'drafts':28,'actions':3,'mutations':0}
expiry=json.loads((E/'expiry-verification.json').read_text());assert expiry['actualSourcePredictsExactWholeJournal']
after=json.loads((E/'after-ordinary-observation.json').read_text())
assert after['account']==28 and after['counts']=={'drafts':26,'actions':3,'mutations':0}
assert len(after['rows'])==29 and len(expiry['expired'])==2
assert after['journalHash']==expiry['afterHash'] and after['push']==pre['push'] and after['durable']['matchesWorking']
for row in after['rows']:assert row==next(r for r in pre['rows'] if r['key']==row['key'])
for p in ['after-ordinary-preservation.json','final-preservation.json']:
 d=json.loads((E/p).read_text())
 for k in ['account','counts','rows','journalHash','durable','push']:assert d[k]==after[k],(p,k)
for k,count in [('ordinary',152),('fixture',153)]:
 a=json.loads((E/(k+'-installed-assets.json')).read_text());assert a['count']==a['matching']==count
assert not json.loads((E/'ordinary-installed-assets.json').read_text())['fixture']
final=json.loads((E/'final-preservation.json').read_text());assert final['path']=='/main/feed' and final['dialogs']==0 and final['viewport']['vvHeight']==896 and final['viewport']['offsetTop']==0
(E/'review-verification.json').write_text(json.dumps({'client':'33140e421e87ad3996753f6cf3daf07f6f0194b3','native':'1a00eb448dc2ff5ff0695c1a3799c8689ed527c8','captures':len(results),'phoneMetrics':results,'preservation':{'account':28,'drafts':26,'failed':3,'all29RetainedUnchanged':True,'twoEmptyRowsExpiredUnderExistingTTL':True,'durableMatchesWorking':True,'pushUnchanged':True,'journalHash':after['journalHash']},'final':{'path':final['path'],'dialogs':final['dialogs'],'viewport':final['viewport']},'androidIndependent':json.loads((E/'android-independent-verification.json').read_text())['checks']},indent=2)+'\n')
print(json.dumps({'captures':len(results),'allInsetsPass':True,'errorContrast':[(r['file'],[x['contrast'] for x in r['errors']]) for r in results if r['errors']],'preservation':'29 retained rows identical; 2 empty rows naturally expired; durable agrees; push unchanged'}))
