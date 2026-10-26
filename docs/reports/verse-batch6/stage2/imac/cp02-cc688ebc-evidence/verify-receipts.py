import json,hashlib
from pathlib import Path
E=Path(__file__).resolve().parent
load=lambda n:json.loads((E/n).read_text())
checks={}
def check(name,value):
 checks[name]=bool(value)
 assert value,name
v=load('role-200-first-focus-bundled.json');check('firstFocus200BeforeTyping',v['active']['rect']['bottom']<=v['viewport']['vv']-7 and v['outer']==0 and v['viewport']['offset']==0)
check('cleanEdgeReturnsOverview','Overview' in load('role-200-clean-edge-back-bundled.json')['body'])
check('dirtyEdgeGuards','Keep editing?' in load('role-200-dirty-guard-bundled.json')['body'])
check('keepEditingPreservesValue',any(x.get('value')=='HelperX' for x in load('role-200-draft-kept-bundled.json')['controls']))
check('dirtyDiscardReturnsOverview','Overview' in load('role-200-dirty-exit-bundled.json')['body'])
check('nestedEdgeReturnsHealth','Newest check' in load('health-nested-edge-back.json')['body'])
p=load('production-room-pending-requests.json');r=load('production-room-reentry-requests.json');f=load('production-room-final-requests.json')
check('pendingIdentityAndPayloadExact',p['operations']==r['operations'])
check('roomOneWriteOneReadNoResend',[x['method'] for x in f['requests']if x['url']=='/verses/71/rooms']==['post','get'] and not f['operations'] and not f['blocked'])
f=load('production-leftover-final-requests.json');check('leftoverHasReadOnlyExit',[x['method']for x in f['requests']if x['url']=='/verses/71/rooms']==['get'] and not f['operations'])
for i,x in enumerate(load('attribution-results.json')):
 check('attribution'+str(i),x['expected'] in load('attribution-'+str(i)+'.json')['body'] and not x['operations'] and all(r['method']=='get' for r in x['requests']))
f=load('attribution-final-requests.json');check('nineExactReportReadsNoWrites',sum(x['url']=='/verses/71/moderation/reports/1'for x in f['requests'])==9 and not f['operations'] and all(x['method']=='get'for x in f['requests']))
f=load('report-conflict-final-requests.json');v=load('report-conflict-reentry.json');check('reportContextAndNoteRetained','Member persona' in v['body'] and 'Their note: Spoke to them.' in v['body'] and sum(x['method']=='patch'for x in f['requests'])==1)
f=load('access-production-final-requests.json');check('accessExactFailedThenSuccessfulRead',[x['method']for x in f['requests']if x['url'].endswith('/grants/11')]==['delete','get','get'] and not f['operations'])
f=load('role-scoped-receipt-requests.json');check('namedRoleReceipt','Saved. HelperX can manage shared resources.' in load('role-scoped-receipt.json')['body'] and [x['method']for x in f['requests']if x['url']=='/__cp02/role']==['patch','get'])
v=load('ordinary-r2.json');check('ordinarySingleFocusRing',v['field']['outlineWidth']=='2px' and v['field']['shadow']=='none' and v['field']['empty']);check('ordinaryKeyboardFrame',v['outer']==0 and v['viewport']['offset']==0 and v['field']['rect']['bottom']<v['viewport']['vv'])
v=load('preservation-final-receipt.json');check('ordinaryPreservationExact',v['pass'] and all(v['checks'].values()) and v['account']==28 and v['counts']=={'drafts':3,'actions':3,'mutations':0})
v=load('ordinary-installed-assets.json');check('ordinary152AssetsExact',v['count']==v['matching']==152 and not v['fixture'])
v=load('fixture-installed-assets.json');check('fixture97ExactPlusClassifiedRoute',v['count']==98 and v['matching']==97 and [x['path']for x in v['results']if not x['ok']]==['.well-known/apple-app-site-association'])
v=load('install-receipt.json');check('threeGatedInPlaceInstalls',len(v['installs'])==3 and all(x['outcome']=='success' and x['inPlace'] for x in v['installs'].values()));check('cleanup',v['wdaStopped'] and v['ownedForwardsStopped'] and v['lockReleased'])
check('pairedAndroidSourceAnd13Hashes',load('paired-android.json')['sharedClientTree']==v['sharedClientTree'] and len(load('paired-android.json')['screenshotHashesVerified'])==13)
r={'kind':'offline evidence consistency assertions, not a rerun of product tests','passed':sum(checks.values()),'total':len(checks),'checks':checks};(E/'receipt-checks.json').write_text(json.dumps(r,indent=2));print(json.dumps(r,indent=2))
