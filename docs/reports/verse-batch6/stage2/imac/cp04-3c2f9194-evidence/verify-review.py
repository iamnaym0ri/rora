"""Offline receipt reconciliation, no device access or product writes."""
from pathlib import Path
import json,hashlib
E=Path(__file__).resolve().parent;root=E.parents[5]
load=lambda n:json.loads((E/(n+'.json')).read_text())
rows=[]
def check(name,value):
 rows.append({'name':name,'pass':bool(value)});assert value,name
check('ordinary152exact_noFixture',load('ordinary-installed-assets')['matching']==152 and load('ordinary-installed-assets')['count']==152 and not load('ordinary-installed-assets')['fixture'])
check('fixture97plusKnownAssociationRoute',load('fixture-installed-assets')['matching']==97 and [x['path']for x in load('fixture-installed-assets')['results']if not x['ok']]==['.well-known/apple-app-site-association'])
check('preservationAllRowsDurablePush',load('preservation-final-receipt')['pass'])
check('realJournalUntouchedDuringFixture',load('preservation-before-restore')['journalHash']==load('preservation-preinstall')['journalHash'])
check('sameSigning',load('build-artifacts')['ordinary']['entitlementsSha256']==load('build-artifacts')['fixture-bundled']['entitlementsSha256']=='1c64f49fad4e0126a1d006d2a98019434d3640a9d7e615c5e817008a71adb6e0')
check('lockReleasedAndAutomationStopped',load('phone-lock-final')['holder']is None and load('phone-stop')['ok'])
check('all67PairedOuterZero',load('physical-summary')['pairedCaptureCount']==67 and load('physical-summary')['allPairedCapturesOuterZero'])
v=load('role-200-full-save-keyboard');save=next(x for x in v['controls']if x['text']=='Save role');check('SaveEntirelyAboveKeyboard',save['rect']['bottom']<v['viewport']['vv']==508 and v['active']['tag']=='INPUT')
for n in ['role-130-keyboard','role-200-typing']:
 v=load(n);check(n+'FocusVisible',v['active']['tag']=='INPUT' and v['active']['rect']['bottom']<v['viewport']['vv'])
for n in ['role-refused-after-save','revision-conflict-after-save','role-in-use-after-save']:
 v=load(n);check('DEFECT-'+n+'NoticeOffscreen',bool(v['statuses'])and all(x['rect']['bottom']<113 for x in v['statuses']))
v=load('role-200-conflict-receipts');check('CASonePUTthenGETdraftNoPending',len([x for x in v['requests']if x.get('method')=='put'])==1 and v['requests'][-1]['method']=='get' and not v['operations'])
v=load('role-200-reapplied-receipts');check('CASexplicitReapplyKeepsGreeter',len([x for x in v['requests']if x.get('method')=='put'])==2 and any(x['label']=='Greeter'for x in v['data']['roles'])and any(x['label']=='HelperXYZ'for x in v['data']['roles']))
for name,action in [('mute','mute'),('unmute','unmute'),('ban','ban'),('unban','unban'),('kick','kick')]:
 v=load('member-'+name+'-receipts');q=v['requests'];i=max(i for i,x in enumerate(q)if x.get('method')=='post');check(name+'CommittedAndFreshReads',q[i]['body']['action']==action and [x.get('method')for x in q[i+1:i+3]]==['get','get']and not v['operations'])
v=load('reports-decisions-receipts');patch=[x['body']for x in v['requests']if x.get('method')=='patch'];check('allReportDecisionsAndActionOnly',patch==[{'status':'reviewing','resolution_note':'Fixture review note'},{'status':'escalated'},{'status':'resolved'},{'resolution_action':'remove_target'},{'resolution_action':'restore_target'}] and not v['operations'])
v=load('decided-resource-note-reentry');check('DEFECT-OfferedContentNoteCleared',any(c['label']=='Report decision note'and c['value']==''for c in v['controls'])and v['requests'][-3:])
v=load('invite-revoked-receipts');check('oneInviteDeleteThenGET',len([x for x in v['requests']if x.get('method')=='delete'])==1 and v['requests'][-1]['method']=='get')
v=load('dirty-discard-200-receipts');check('DiscardNoPUT',not any(x.get('method')=='put'for x in v['requests']))
r={'checks':rows,'passed':len(rows),'allPassed':True,'meaning':'DEFECT checks prove the negative observation; they do not pass the product.'};(E/'review-checks.json').write_text(json.dumps(r,indent=2)+'\n');print(json.dumps({'checks':len(rows),'allPassed':True,'defectsRemain':2}))
