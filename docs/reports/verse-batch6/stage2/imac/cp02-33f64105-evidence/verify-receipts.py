"""Offline checks of retained native fixture receipts; no phone or API access."""
from pathlib import Path
import json
E=Path(__file__).resolve().parent
read=lambda n:json.loads((E/n).read_text())
checks={}
for name,method,url,reads in [('role','patch','/__cp02/role',1),('report','patch','/verses/71/moderation/reports/1',0),('grant','delete','/verses/71/channels/1004/grants/11',2)]:
 d=read(name+'-final-requests.json');r=d['requests']
 checks[name+'OneWrite']=sum(x['method']==method and x['url']==url for x in r)==1
 checks[name+'ExactStatusReads']=sum(x['method']=='get' and x['url']==url for x in r)==reads
 checks[name+'NoPendingOrExternal']=not d['operations'] and not d['blocked']
checks['editRevertStillDisabled']=any(c['text']=='Save' and c['disabled'] for c in read('role-edit-revert.json')['controls'])
checks['reentryStillDisabled']=any(c['text']=='Save' and c['disabled'] for c in read('role-reentry.json')['controls'])
checks['reportFinishedOnReentry']='Already resolved by another moderator.' in read('report-conflict-reentry.json')['body']
checks['failedGrantReadUnknown']='Withdrawal not confirmed.' in read('grant-read-unavailable.json')['body']
checks['finalGrantWithdrawn']='Channel access is withdrawn.' in read('grant-confirmed.json')['body']
for n in ['verse-role-keyboard','role-130-keyboard']:
 d=read(n+'.json');checks[n+'Visible']=d['outer']==0 and d['viewport']['offset']==0 and d['active']['rect']['bottom']<d['viewport']['vv']
d=read('role-200-focus-settled.json');checks['CP02_IOS_02_Reproduced']=d['outer']==0 and d['active']['rect']['top']>d['viewport']['vv']
d=read('ordinary-r2.json');checks['ordinaryR2DoubleOutlineReproduced']=d['outer']==0 and 'solid' in d['active']['outline'] and '4px' in d['active']['boxShadow']
checks['preservationAllExact']=all(read('preservation-restored.json')['checks'].values())
checks['finalPreservationExact']=read('preservation-final-receipt.json')['pass']
checks['ordinary152AssetsExact']=read('ordinary-installed-assets.json')['matching']==read('ordinary-installed-assets.json')['count']==152
d=read('ordinary-index-bottom.json');exitrow=next(c for c in d['controls'] if c['label']=='Exit Verse');checks['R4TwelvePointClearance']=d['panel']['panel']['bottom']-exitrow['rect']['bottom']==12
checks['edgeStopsAtIndex']=read('ordinary-index-edge-held.json')['panel']['hasIndex']
r={'checks':checks,'checksPassed':sum(checks.values()),'checksTotal':len(checks),'scope':'receipt assertions, including expected defect reproduction; not a clean app verdict'}
(E/'receipt-checks.json').write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(r,indent=2));assert all(checks.values())
