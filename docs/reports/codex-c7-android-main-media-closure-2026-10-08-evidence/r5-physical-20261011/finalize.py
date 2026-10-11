"""Publish evidence interpretation and the bounded R5 physical receipt; no device work."""
import datetime, hashlib, json, subprocess
from pathlib import Path

E = Path(__file__).resolve().parent
ROOT = Path.cwd()
PREFIX = E.relative_to(ROOT).as_posix()
CONTROL = ROOT / 'docs/mobile/product-readiness/c7-2026-10-08'
now = datetime.datetime.now(datetime.timezone.utc).isoformat()
def read(name):
    return json.loads((E / name).read_text(encoding='utf-8-sig'))
def write(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)

install = json.loads((CONTROL / 'android-install.json').read_text(encoding='utf-8-sig'))
R, C = install['R'], install['C']
assert R == '73e1f01db954f3ff482d79ee545d76d8c688e412'
assert C == 'afe687f6a2f644bf8d8d277c134998f3ec97de11'
cleanup = read('cleanup.json')
assert cleanup['result'] == 'PASS_DATA_PRESERVED_SETTINGS_RESTORED_HOME'
assert cleanup['after']['actions'] == 0 and len(cleanup['after']['drafts']) == 3
assert cleanup['forwardList'] == ''

ref = 'origin/server/c7-main-media-closure'
control_check = {'atUtc': now, 'serverPublication': git('rev-parse', ref).decode().strip(),
                 'iosPublication': git('rev-parse', 'origin/ios/phase-8b-device-testing').decode().strip(), 'receipts': []}
for name in ['server-candidate.json', 'server-candidate-control.json', 'coordinator-device-handoff.json']:
    raw = git('show', f'{ref}:docs/mobile/product-readiness/c7-2026-10-08/{name}')
    j = json.loads(raw)
    control_check['receipts'].append({'file': name, 'sha256GitBlobBytes': hashlib.sha256(raw).hexdigest(),
        'pins': {k: j[k] for k in ['R','C','candidate_revision','revision','status','candidate_status','superseded','frontend_tree','root_tree'] if k in j}})
    if name == 'server-candidate.json':
        assert j['R'] == R and j['C'] == C and j['candidate_revision'] == 5
        assert j['candidate_status'] == 'current' and j.get('superseded', False) is False
        assert j['frontend_tree'] == install['frontend_tree'] and j['root_tree'] == install['root_tree']
control_check['result'] = 'PASS_CURRENT_R5_IDENTITIES_UNCHANGED'
write(E / 'handoff-control-check.json', control_check)

owners = read('owner-observations.json')
for case, observation, evidence in [
    ('NATIVE_CANCEL_RETURN', 'Yes, clean and usable', 'native-presentations.json; share-cancel.json'),
    ('INBOX_HEADER_FILTERS', 'Yes, aligned and all six visible', 'inbox-initial-clean.json'),
    ('PINCH', 'Yes, stayed the same size', 'zoom.json'),
    ('MAIN_EDIT_CLOSED_START', 'Yes, both fully visible', 'main-edit-closed-native.json'),
    ('LEGACY_LOOK_INTO_EDIT_CLOSED_START', 'Yes, both fully visible', 'lookinto-edit-closed.json'),
]:
    if not any(x['case'] == case for x in owners['observations']):
        owners['observations'].append({'case': case, 'observation': observation, 'evidence': evidence,
            'recordedAtUtc': now, 'timingLimit': 'Transcribed at finalization from owner reply; not an independently timestamped instant of observation.'})
write(E / 'owner-observations.json', owners)

paths = ['rora-frontend/src/platform/NativePlatformBridge.jsx',
         'rora-frontend/src/main/messages/MessagesSection.jsx',
         'rora-frontend/src/verseNav.jsx',
         'rora-frontend/src/verses/aestheticPhone/AestheticPhoneMessages.jsx']
comparison=[]
for path in paths:
    r4 = git('rev-parse', f'f68cfcbfa0cc1cd392928c4f02184bbca8de5451:{path}').decode().strip()
    r5 = git('rev-parse', f'{R}:{path}').decode().strip()
    comparison.append({'path':path,'R4blob':r4,'R5blob':r5,'unchanged':r4==r5})
write(E / 'finding-source-comparison.json', {'atUtc':now,'R':R,'comparison':comparison,
    'limit':'Unchanged files support scope attribution; no retrospective R4 physical rerun or complete cause proof.'})

write(E / 'finding-interpretation.json', {
    'atUtc':now, 'R':R, 'installedUnchanged':True,
    'fullscreen': {'id':'ANDROID-R5-FULLSCREEN-BACK','status':'FAIL',
        'evidence':['fullscreen-confirm.json','fullscreen-confirm-entered.png','fullscreen-confirm-first-back.png'],
        'observed':'Actual fullscreen presentation expands video323 to384x832 portrait. First Android Back changes thread to list while document.fullscreenElement remains VIDEO and its rect becomes0x0. A second Back leaves Messages and clears fullscreen.',
        'scope':'Android hardware/system Back precedence. Portrait itself passes. No claim that the fullscreen exit button fails or inline playback regressed.',
        'sourceLead':'NativePlatformBridge backButton checks registered layers/modals/history but not fullscreenElement. Relevant file identical R4/R5; not demonstrated to be an R5 regression.'},
    'lookIntoReturn': {'id':'C7-R5-LOOKINTO-VERSE-RETURN','status':'FAIL',
        'evidence':['lookinto-header.json','after-verse-back.json','verse-return-confirm.json','verse-return-exit.json','verse-return-canonical.png','verse-return-after-back.png'],
        'observed':'Settled Verse detail uses an additional history entry. First Back closes its detail to Verse inbox; next Back returns /main/messages with phoneView=list and rail=dms, losing original Look Into thread. No messageThreadReturn was recorded.',
        'evidenceLabelCorrection':'verse-return-confirm.json result says RETURNS_LIST but its own afterBack still shows Verse route. verse-return-exit.json records the subsequent Back reaching Main list. The two stages are not one Back.',
        'sourceLead':'MessagesSection enterVerseMessaging does not call its existing rememberConversationReturn helper. Exact file identical R4/R5. Shared handler potentially affects browser/iOS; those platforms not reproduced here.',
        'titleDifference':'Look Into shows iamnaym0ri; Verse detail shows missMakim4. Destination thread identity was not separately captured, so this is an unresolved label/target consistency observation, not a proved wrong-thread claim.'},
    'setupFailures': {'files':['main-edit-closed.json','main-edit-closed-ready.json','lookinto-header-screen.json','inbox-initial.json'],
        'disposition':'Hidden selected thread/setup positioning, screenshot buffer, or fullscreen cleanup state. Preserved failures are not separate product defects; positive captures/ordinary entry evidence are linked in report.'}
})

observed_mutations = {}
for path in sorted(E.glob('*.json')):
    try: value=json.loads(path.read_text(encoding='utf-8-sig'))
    except Exception: continue
    if not isinstance(value,dict): continue
    for row in value.get('mutations',[]) + value.get('network',[]):
        if not isinstance(row,dict) or row.get('method') not in ['POST','PUT','PATCH','DELETE']: continue
        key = row.get('method','')+' '+row.get('path','')
        observed_mutations.setdefault(key,set()).add(path.name)
write(E / 'bounded-network-summary.json', {'atUtc':now,
    'observed':[{ 'request':key,'evidence':sorted(files)} for key,files in sorted(observed_mutations.items())],
    'limit':'Metadata from bounded per-case CDP observations, not a continuous server collector or proof of zero network traffic. Existing conversation read and ordinary enter/presence/subscription/push-binding traffic occurred. No send/upload/Edit Save/live inbox record control was exercised.'})

cases=[]
def case(id,status,detail,*files):
    for file in files: assert (E/file).exists(),file
    cases.append({'id':id,'status':status,'detail':detail,'evidence':[f'{PREFIX}/{f}' for f in files]})
case('PORTRAIT_COLD_BOTH_DIRECTIONS_RESUME','PASS','Actual auto-rotate1; owner top-left cold launch/top-right lifecycle;384x832 portrait.', 'sideways-cold-launch.json','sideways-left.json','sideways-right-resume.json','owner-observations.json')
case('NATIVE_CAMERA_PICKER_SHARE_CANCEL','PASS','External presentations cancelled, clean portrait return; owner confirmed usable. No capture/upload/destination repeat.', 'native-presentations.json','share-cancel.json','owner-observations.json')
case('VIDEO_FULLSCREEN_PORTRAIT','PASS','Existing video323 expands to portrait384x832.', 'fullscreen-confirm.json','fullscreen-confirm-entered.png')
case('ANDROID_FULLSCREEN_BACK','FAIL','Back closes thread under still-active fullscreen instead of consuming fullscreen first.', 'fullscreen-confirm.json','finding-interpretation.json')
case('INBOX_INITIAL_HEADER_SIX_FILTERS','PASS','Actual normal font1.0; six visible in one row; owner confirmed alignment.', 'inbox-initial-clean.json','inbox-initial-screen.png','owner-observations.json')
case('INBOX_SAFE_FILTER_ACTIVATION','PASS','ADB coordinate taps verify all six selected panels; no live record controls.',*[f'inbox-tab-{s}.json' for s in ['all','unread','requests','content','mentions','social']])
case('INBOX_LIST_SWIPE_DISMISS_REOPEN','PASS','Last row reachable; All/Unread swipes, sheet dismissal/reopen.', 'inbox-last-row.json','inbox-swipe-next.json','inbox-swipe-previous.json','inbox-swipe-dismiss.json','inbox-reopened.json')
case('INBOX_EXISTING_ROW_LAYOUT','PASS','Inspected existing conversation/activity/friend-request rows only; no mutations.', 'inbox-tab-all.json','inbox-last-row.json')
case('INBOX_INVITATION_AND_LIVE_NESTED_ACTIONS','NOT_RUN','No representative invitation fixture; live read/dismiss/accept/decline excluded.')
case('LOOKINTO_EXISTING_NAME_INFO','PASS','Existing iamnaym0ri fits with32px Info and32px-high Enter Verse; Info opens/closes.', 'lookinto-header.json','lookinto-header-screen-complete.png')
case('LOOKINTO_EXTREME_LONG_NAME','NOT_RUN','Current name fits; no extreme-long-name fixture used.')
case('LOOKINTO_ENTER_VERSE_RETURN','FAIL','Return loses original Look Into conversation context; distinguish first and subsequent Back.', 'verse-return-confirm.json','verse-return-exit.json','finding-interpretation.json')
case('LOOKINTO_COMPOSER_FOCUS','PASS','Real ADB focus opens keyboard; Back dismisses without typing.', 'verse-return-confirm.json')
case('MAIN_EDIT_CANCEL','PASS','Owned read message320; ordinary autofocus visible to owner; Cancel preserved text. Keyboard-open-start menu closes IME before Edit.', 'main-edit-closed-native.json','main-edit-open.json','main-cancel-closed.json','main-cancel-open.json','owner-observations.json')
case('LEGACY_LOOKINTO_EDIT_CANCEL','PASS','Owned read message6db3a320; owner visibility and controller Cancel/hash verification. Open-start menu closes IME.', 'lookinto-edit-closed.json','lookinto-edit-open.json','lookinto-cancel-closed.json','lookinto-cancel-open.json','owner-observations.json')
case('NATIVE_LOOKINTO_EDITOR_CONTINUOUS_IME_TIGHT_SCROLLER','NOT_RUN','No native renderer fixture; normal menu closes IME, so continuous-IME/tighter-scroller path not certified.')
case('APP_PINCH_DOUBLETAP_ORDINARY_GESTURES','PASS','Owner actual pinch; ADB double-tap; scale1 retained with ordinary taps/swipes/keyboard focus.', 'zoom.json','owner-observations.json')
case('COLD_OFFLINE_ICON_RETRY_RECONNECT','PASS','Fresh durable zero before disconnect and reconnect. Offline Retry stays truthful; restored network/Retry returns account30 and same three drafts.', 'offline-retry.json','offline-screen.png')
case('PRODUCTION_503_RATELIMIT','NOT_RUN','Authorized source/mock evidence carried; no outage or rate-limit manufactured.')
case('BROADER_ACCESSIBILITY_ENLARGED_TEXT','NOT_RUN','Deferred by owner; not passed or silently waived.')
case('FRESH_ARRIVAL_RECOVERY_FAULT_CALL_EDIT_SAVE_LIVE_INBOX','NOT_RUN','Requires separately coordinated scope and fixtures; no collector or new traffic window.')
case('CLEANUP_DATA_SETTINGS','PASS','Account30/session/three draft hashes preserved,0 actions,0 attachments/editors/hooks,network restored,Home.', 'cleanup.json')

receipt={'schema':'rora-c7-android-physical/1','batch':'RORA-C7-20261008',
    'status':'COMPLETED_WITH_FINDINGS_SAFE_HANDOFF','candidate_revision':5,'R':R,'C':C,
    'frontend_tree':install['frontend_tree'],'root_tree':install['root_tree'],'build_identifier':'pr-15',
    'apk_sha256':install['installation']['apk_sha256'],'signer_sha256':install['installation']['signer_sha256'],
    'installed_entry':cleanup['integrity']['entry'],'account':30,'drafts':cleanup['after']['drafts'],'pending_actions':0,
    'started_at_utc':read('resume-boundary.json')['atUtc'],'finished_device_at_utc':cleanup['finishedAtUtc'],'reported_at_utc':now,
    'source_changed':False,'installed_changed':False,'deployment':False,'collector':False,
    'installation_receipt':'docs/mobile/product-readiness/c7-2026-10-08/android-install.json',
    'report':'docs/reports/codex-c7-android-r5-results-and-handoff-2026-10-11.md','evidence_directory':PREFIX,
    'cases':cases,'cleanup':{'result':cleanup['result'],'settings':cleanup['settings'],'forward_list':cleanup['forwardList'],'parked_activity':cleanup['parkedActivity']},
    'owner_handoff':'Android phone actions finished safely. iPhone may take its authorized turn through owner. No new Android phone action requested.',
    'remaining_coordinator_actions':['Triage fullscreen Back and Look Into return findings; agree any source repair/review/candidate cycle.','Arrange separately scoped remaining measured scrolling/recovery/calls/live inbox cases and missing fixtures.'],
    'carried_closed':['Photo312/event1917','Video323/event1928','Scoped R2 recovery/cardinality/cancellation/reconnect evidence','R4 camera/picker and actual export/opening proof; exact earlier scope retained'],
    'never_replay':['0947aa67','20dcb1ce']}
write(CONTROL/'android-r5-physical.json',receipt)
write(E/'window-state.json',{'status':receipt['status'],'revision':5,'R':R,'C':C,'build':'pr-15','account':30,'draft_rows':3,'pending_actions':0,'atUtc':now,'device_finished_at_utc':cleanup['finishedAtUtc'],'safe_handoff':True,'phone_state':'Home, Rora last on Main Feed; no editor/attachment/hooks; forwards empty','settings':'Match resumed-window baseline including auto-rotate1; Wi-Fi/data restored1','collectors':False,'next':'Owner/coordinator reviews findings; iPhone may take authorized turn','receipt':'docs/mobile/product-readiness/c7-2026-10-08/android-r5-physical.json'})
print(json.dumps({'cases':len(cases),'counts':{s:sum(c['status']==s for c in cases) for s in ['PASS','FAIL','NOT_RUN']},'receipt':str(CONTROL/'android-r5-physical.json'),'network_paths':list(observed_mutations)}))
