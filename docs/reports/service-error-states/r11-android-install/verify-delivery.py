"""Reconcile retained R11 delivery evidence, without further phone access."""
from pathlib import Path
import json, hashlib, subprocess, datetime

here = Path(__file__).resolve().parent
def read(name): return json.loads((here/name).read_text(encoding='utf-8-sig'))
def write(name, value): (here/name).write_text(json.dumps(value,indent=2)+'\n',encoding='utf-8')
def git(*args): return subprocess.check_output(['git','-C','C:/rw/feed2',*args])
R='718d27d625d889d4d29ff77396d7c0a43f892605'
source,build,install=map(read,['source-verification.json','build-receipt.json','install-receipt.json'])
before,after,final=map(read,['before-install.json','after-install.json','final-preflight.json'])
disk,near,end=map(read,['initial-disk-boundary.json','install-disk-boundary.json','final-disk-boundary.json'])
modal,feed=map(read,['affected-service.json','feed-recovery.json'])
assert source['R']==build['sourceSha']==install['sourceSha']==R
assert install['installed'] and install['signerMatched'] and install['artifact']==build['artifact']
assert install['previousApkSha256']=='afc44cdb59ddbb631a68ba5b6b30538c52107e2b0098f5e012935c3e87c272bf'
assert hashlib.sha256(Path(build['artifact']['path']).read_bytes()).hexdigest()==build['artifact']['sha256']
assert build['assets']['apkMatchesSynced'] and build['assets']['apkFiles']==159
assert before['entry']['path']=='/assets/index-Cjs7YOzv.js'
entry=Path('C:/rw/feedr11/rora-frontend/dist-mobile/assets/index-C01LpIeq.js')
for check in [after,final]:
    assert check['entry']['path']=='/assets/'+entry.name
    assert check['entry']['sha256']==hashlib.sha256(entry.read_bytes()).hexdigest()
assert before['package']['firstInstallTime']==after['package']['firstInstallTime']==final['package']['firstInstallTime']
assert before['session']==after['session']==final['session']
raw=disk['durable']['data']['rawSha256']
rows=disk['durable']['data']['rowMetadata']
for check in [disk,near,end]:
    assert check['status']=='PASS_STORED_STATE_LIVE_CHECK_REQUIRED' and check['privateCopiesRemoved']
    for key in ['working','durable']:
        assert check[key]['data']['rawSha256']==raw and check[key]['data']['rowMetadata']==rows
        assert check[key]['data']['draftRows']==10 and check[key]['data']['actionRows']==0
for check in [before,after,final]:
    assert not check.get('error') and not check['errors'] and check['identity']=={'status':200,'accountId':30}
    assert check['temporaryForwardRemoved'] and not check['messageSendObserved'] and not check['operationRequestObserved']
    assert not check['safety']['instrumentation'] and not check['safety']['editorOpen'] and check['safety']['attachmentCount']==0
    assert check['safety']['fetchNative'] and check['safety']['idbTransactionNative']
    for snap in [check['initial'],check['final']]:
        assert snap['legacy']['rawSha256']==snap['durable']['data']['rawSha256']==raw
        assert snap['legacy']['rowMetadata']==snap['durable']['data']['rowMetadata']==rows
assert read('settings-before.json')['settings']==read('settings-after.json')['settings']
for check in [modal,feed]:
    assert check['result']=='PASS' and not check.get('error') and not check.get('cleanupError')
    assert check['before']['drafts']==check['after']['drafts'] and check['before']['actions']==check['after']['actions']==0
    assert not check['forwards']
    for request in check['requests']:
        if request['method'] not in ['GET','OPTIONS']:
            assert request['method']=='POST' and request['path'] in ['/rora/realtime/v1/subscriptions','/rora/main/presence/heartbeat']
assert modal['native']['value']=={'noNetworkPath':False} and modal['native']['elapsedMs']<1000
assert modal['hooksRemoved'] and modal['cleanup']['dialogs']==modal['cleanup']['inert']==0
assert modal['cleanup']['keyboard']==0 and modal['cleanup']['bodyLocked']==''
assert modal['afterClose']['active']=='r11-service' and modal['afterBack']['active']=='r11-uncertain'
assert modal['service']['xEyes'] and modal['service']['kind']=='service' and modal['uncertain']['kind']=='uncertain'
assert modal['fixtureCalls']==[{'kind':'service','method':'get'},{'kind':'uncertain','method':'get'}]
assert any(x['path']=='/health' and x['method']=='GET' and x.get('status')==200 for x in modal['requests'])
assert not any(x['path'].startswith('/__rora_isolated') for x in modal['requests'])
assert any(x['path']=='/rora/main/feed/joined-verses' and x['method']=='GET' and x.get('status')==200 for x in feed['requests'])
assert feed['ui']['articles']==33 and not feed['ui']['gate']
assert not Path('C:/Users/Joshua/AppData/Local/Temp/rora-install-verify-889ed6eea5a24f81aa3a59145a2be2d6').exists()
assert subprocess.check_output(['git','-C','C:/rw/feedr11','status','--porcelain']).strip()==b''
write('cleanup.json',dict(atUtc=datetime.datetime.now(datetime.timezone.utc).isoformat(),sourceClean=True,temporaryFixtureControlsAndHandlersRemoved=True,fixtureOwnReadSettled=True,globalAdapterNeverChanged=True,privateJournalCopiesRemoved=True,temporaryApkCopiesRemoved=2,cleanupScope='Only exact R10/R11 APK pair from this installation; hashes checked before explicit-file removal',forwardListsEmpty=True,finalDeviceState='Android Home, independently confirmed by final parked inspection',settingsPreserved=True))
ios='8817937d6edb5a31eda031679f0e39cd2af8fe70'
for filename in ['verification.json','preservation.json','coordinator-handoff.md']:
    (here/('iphone-'+filename)).write_bytes(git('show',ios+':docs/reports/codex-ios-service-r11-device-2026-10-14-evidence/'+filename))
(here/'iphone-report.md').write_bytes(git('show',ios+':docs/reports/codex-ios-service-r11-device-2026-10-14.md'))
iphone=read('iphone-verification.json')
assert iphone['R']==R and iphone['C']==source['C']
assert all(iphone[key]==source['trees'][key] for key in ['root','frontend','backend'])
assert iphone['status']=='PASS_IPHONE_R11_INSTALLATION_PRESERVATION_AND_FOCUSED_PREFLIGHT'
assert iphone['preservation']['pass'] and iphone['ownerNaturalRecheckReady']
out=dict(schema='rora-android-service-r11-delivery/1',atUtc=datetime.datetime.now(datetime.timezone.utc).isoformat(),R=R,C=source['C'],trees=source['trees'],installation='PASS',preflight='PASS',preservation='PASS',accountId=30,draftReplyRows=10,pendingActions=0,journalSha256=raw,sessionFingerprintUnchanged=True,signingUnchanged=True,firstInstallTimeUnchanged=True,apkSha256=build['artifact']['sha256'],entry=after['entry'],nativeBridge=modal['native'],affectedServiceAndFeed='PASS_WITH_RECORDED_LIMITS',physicalActions='Native ADB taps and Back; isolated per-request Axios adapters for 503/timeout, only real safe health check on retry',cleanup='PASS',returned='Android Home',iphonePublicationConsumed=ios,iphoneReceipt='Independent iPhone R11 installation/preflight PASS; not authored or re-executed by Android',serverFinalReconciliation='Ready for server to consume both independent receipts',remaining=['Confirmed-offline, denial/concurrency/keyboard/IME/large text and wider accessibility proof carried from focused source/browser review; not repeated physically','No new screenshot-based aesthetic certification; optional WebView capture produced no image','Native bridge verified current working network only; no device network settings changed','AND-R10-AVATAR-01 and AND-R10-TYPE-01 deferred to Feed Batch3','Verse notification delivery/Overview/pagination and store obligations remain outside this repair'])
write('delivery-receipt.json',out)
print(json.dumps(out))
