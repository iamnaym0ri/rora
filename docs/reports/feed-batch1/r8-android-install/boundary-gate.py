from pathlib import Path
import json, subprocess, datetime
here=Path(__file__).resolve().parent
root=here.parents[3]
def read(n): return json.loads((here/n).read_text(encoding='utf-8-sig'))
def git(*args): return subprocess.check_output(['git',*args],cwd=root)
control=json.loads(git('show','origin/server/feed-batch1-r8:docs/mobile/product-readiness/c7-2026-10-08/server-candidate-control.json'))
assert control['R']=='aa0044689e4a893eb059b29e0f032c54745fc98a' and not control['device_installation_hold'] and control['production_dependency_satisfied']
first=read('current-visible-boundary.json'); live=read('before-install.json'); disk=read('install-disk-boundary.json')
assert not live.get('error') and live['identity']=={'status':200,'accountId':30}
assert live['session']==first['session'] and live['session']['fingerprints']
s=live['safety']; assert not s['instrumentation'] and not s['editorOpen'] and not s['attachmentCount'] and s['fetchNative'] and s['idbTransactionNative']
assert not any(x['length'] for x in s['visibleInputs'])
assert live['final']['legacy']['rawSha256']==live['final']['durable']['data']['rawSha256']==disk['durable']['data']['rawSha256']==first['final']['durable']['data']['rawSha256']
assert live['final']['legacy']['actionRows']==live['final']['durable']['data']['actionRows']==0
assert disk['status']=='PASS_STORED_STATE_LIVE_CHECK_REQUIRED' and disk['privateCopiesRemoved']
assert all(r['method'] in ['GET','OPTIONS'] or r['kind']=='push-lifecycle' for r in live['requests'])
focus=subprocess.check_output(['C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe','-s','R5GL54K932P','shell','dumpsys','window'],text=True)
assert any('mCurrentFocus=' in line and 'com.sec.android.app.launcher' in line for line in focus.splitlines())
record={'status':'PASS','atUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'R':control['R'],'serverPublication':git('rev-parse','origin/server/feed-batch1-r8').decode().strip(),'account':30,'sessionMatched':True,'draftRows':live['final']['durable']['data']['draftRows'],'draftHashesMatchedFreshDiskAndLive':True,'pendingActions':0,'foreground':'Android Home','backgroundQueryFailure':'Paused CDP IndexedDB timeout retained; no installation occurred on failed inspection. Replaced by acknowledged foreground read and fresh parked native disk read.','initialReconciliationFailure':'GET-only traffic assertion also rejected expected OPTIONS and native push registration. Corrected to admit ordinary lifecycle traffic; no social mutation observed.','historicalResourceTimingNote':'Old page retained a message-send resource from owner use before attachment. No current send or action request occurred during our boundary.'}
(here/'installation-boundary.json').write_bytes((json.dumps(record,indent=2)+'\n').encode())
for name in ['server-candidate','server-candidate-control','coordinator-device-handoff']:
 (here/('boundary-'+name+'.json')).write_bytes(git('show',f'origin/server/feed-batch1-r8:docs/mobile/product-readiness/c7-2026-10-08/{name}.json'))
print(json.dumps(record))
