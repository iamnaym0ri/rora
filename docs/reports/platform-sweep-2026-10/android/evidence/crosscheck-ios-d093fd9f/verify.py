"""Offline review of pinned Git receipts. No phone, network, build or SQL calls."""
import collections
import functools
import hashlib
import json
import math
import plistlib
import re
import subprocess
from pathlib import Path

SOURCE = 'd093fd9f8a28faf7b696fd75aeba4947238a5a80'
CLIENT = 'ccee4b3f49c8df3767257d44e2a45bd81913d373'
NATIVE_BASE = '1023f9a1f3dbc62a0d32963a267a15183f731a7f'
SERVER = '656d99b1b9b923d75588c5225a64440763dd5fe0'
PREFIX = 'docs/reports/platform-sweep-2026-10/imac/'
OUT = Path(__file__).resolve().parent

@functools.lru_cache(None)
def blob(path, commit=SOURCE):
    return subprocess.check_output(['git', 'show', commit + ':' + path])

def read(path):
    return json.loads(blob(PREFIX + path))

def rows(path):
    return [json.loads(x) for x in blob(PREFIX + path).decode().splitlines()]

checks = []
def check(name, condition):
    assert condition, name
    checks.append(name)

expected = {
    'findings.json': '2f5e8defd2af4ad6b6d219d3ba6d9dbf01389ac9df86d90efd4848453a547707',
    'report.md': '0d0f715998d7bc66ee9112d8c332f5e8e2f91cdcf4907e613906e2a223df3077',
    'final-findings.md': 'cf291bfeacaad5bddff1192a46002bba5d5bc0517639d405809c5af7c7b96e81',
    'social-ledger.md': 'eeb34acb4db1e690f63f8f414dd16edae99206b99041ffd24fd5182430f170fe',
    'evidence/cleanup-final/verification.json': 'a8101863ad8296d625aa18b4c06e5f8e9a634c2d67f6f61a074c74eb2ddc83a3',
    'context.md': '592f6eea221a355d33f636562afbe6866c5b6524253526401f87d239ffefe254',
}
for path, digest in expected.items():
    check('input SHA256 ' + path, hashlib.sha256(blob(PREFIX + path)).hexdigest() == digest)

findings = read('findings.json')
by_id = {int(f['id'][-3:]): f for f in findings}
required = set('id workstream surface title criterion severity evidence status supersedes proposed_fix owner_decision_needed'.split())
check('18 unique records and schema', len(by_id) == len(findings) == 18 and all(required <= f.keys() and f['evidence'] and isinstance(f['owner_decision_needed'], bool) for f in findings))
check('criterion pins on every record', all(re.search(r'2026-10-28|v2\.1\.0', f['criterion']) for f in findings))
severity = dict(collections.Counter(f['severity'] for f in findings))
status = dict(collections.Counter(f['status'] for f in findings))
check('severity and status totals', severity == {'P1': 8, 'P2': 7, 'P0': 3} and status == {'open': 11, 'fixed-unverified': 6, 'duplicate': 1})
check('only open P0 is 703', [n for n,f in by_id.items() if f['status'] == 'open' and f['severity'] == 'P0'] == [703])
for number, old in {703:'R-016',705:'CP09-IOS-SEARCH-FOCUS-01',706:'CP09-IOS-LIGHT-ACTION-01',707:'CP10-IOS-READ-FAIL-01',708:'CP10-IOS-HEALTH-STATE-01',716:'PS-UX-ANDROID-413'}.items():
    check('supersedes ' + old, old in by_id[number]['supersedes'])
check('715 excluded as owner seal prerequisite', 715 not in by_id and 'not a defect' in blob(PREFIX + 'store-drafts.md').decode())
check('L1 source fixes remain unverified live', all(by_id[n]['status'] == 'fixed-unverified' for n in range(709,715)))

archive = read('evidence/security/archive-audit.json')
root_manifest = next(m for m in archive['manifests'] if m['path'] == 'PrivacyInfo.xcprivacy')
native_manifest = blob('rora-frontend/ios/App/App/PrivacyInfo.xcprivacy', CLIENT)
check('archive root manifest equals pinned source', hashlib.sha256(native_manifest).hexdigest() == root_manifest['sha256'] and plistlib.loads(native_manifest) == root_manifest['data'])
types = {t['NSPrivacyCollectedDataType'] for m in archive['manifests'] for t in m['data'].get('NSPrivacyCollectedDataTypes', [])}
check('701 four categories absent from three manifests', len(archive['manifests']) == 3 and len(types) == 9 and not {f'NSPrivacyCollectedDataType{v}' for v in ['EmailsOrTextMessages','Contacts','CustomerSupport','OtherDiagnosticData']} & types)
project = blob('rora-frontend/ios/App/App.xcodeproj/project.pbxproj', CLIENT).decode()
check('700 both targets/configurations retain iPad', project.count('TARGETED_DEVICE_FAMILY = "1,2";') == 4)
provider = read('evidence/security/installed-storage-provider-metadata.json')
check('703 installed provider configuration', provider['providerStatus'] == 200 and provider['providers'] == {'apple':{'available':False},'google':{'available':True},'discord':{'available':True}})
for name in ['14-deletion-default.json','11-deletion-largest.json']:
    d = read('evidence/flows-retry/' + name)
    check('704 zero-width close SVG ' + name, d['svg']['width'] == 0 and d['svg']['height'] == 17)
search = read('evidence/core/cp-search-cleared.json')
check('705 clear ends on heading', search['focus'] == 'H2' and search['searchChars'] == 0 and not search['searchFocused'])
check('708 checking observed', 'checking' in read('evidence/core/cp-health.json')['healthTerms'])
block = read('evidence/journeys-retry/block-walk.json')
check('716 dialog below viewport', block['dialogs'][0]['rect']['top'] > block['viewport']['h'] and by_id[716]['status'] == 'duplicate')

for f in read('evidence/final-retry/source-hashes.json')['files']:
    check('source hash ' + f['path'], hashlib.sha256(blob(f['path'], CLIENT)).hexdigest() == f['sha256'])
for f in read('evidence/l1-review-656d99b1/migrations.json'):
    check('reviewed migration hash ' + f['path'], hashlib.sha256(blob(f['path'], SERVER)).hexdigest() == f['sha256'])
for name in ['pgproof-local.txt','pgproof-null-regression.txt']:
    check('attributed L1 proof ' + name, 'childSafetyL1Evidence.pgproof: 28 checks passed' in blob(PREFIX + 'evidence/l1-review-656d99b1/' + name).decode())

initial = read('evidence/security/before-preservation.json')
before = read('evidence/cleanup-final/before-preservation.json')
after = read('evidence/cleanup-final/after-preservation.json')
old = {r['key']:r for r in before['rows']}
new = {r['key']:r for r in after['rows']}
check('account28 and session response retained', before['account'] == after['account'] == 28 and before['meStatus'] == after['meStatus'] == 200 and before['entry'] == after['entry'] and before['push'] == after['push'])
check('2 drafts 3 failed actions no mutations', before['counts'] == after['counts'] == {'drafts':2,'actions':3,'mutations':0})
check('all 5 values preserved', len(old) == len(new) == 5 and old.keys() == new.keys() and all(old[k]['valueHash'] == new[k]['valueHash'] for k in old))
check('original 3 failed rows preserved from initial security read', len(initial['rows']) == 3 and all(r == new[r['key']] for r in initial['rows']))
changed = [k for k in old if old[k] != new[k]]
check('only empty envelope timestamp changes', changed == ['draft:message:main:2'] and {k for k in old[changed[0]] if old[changed[0]][k] != new[changed[0]][k]} == {'at','rowHash'} and new[changed[0]]['textChars'] == new[changed[0]]['files'] == 0)
check('durable journal matches working', all(x['durable']['matchesWorking'] and x['durable']['hash'] == x['journalHash'] for x in [before,after]))
assets = read('evidence/cleanup-final/installed-assets.json')
check('152 installed asset comparisons recorded', assets['count'] == assets['matching'] == len(assets['files']) == 152 and all(f['ok'] for f in assets['files']) and assets['client'] == CLIENT)

target = read('evidence/cleanup-final/unsend-before.json')
reopened = read('evidence/cleanup-final/unsend-reopened.json')
check('337 exact owner target then absent in reopened thread', target['status'] == reopened['status'] == 200 and target['target']['senderId'] == 28 and target['target']['exact'] and reopened['threadId'] == 2 and reopened['counterpartId'] == 30 and not reopened['target337Present'] and not reopened['dom337Present'] and reopened['taggedOwnCount'] == reopened['composerChars'] == 0)
network = rows('evidence/cleanup-final/network.jsonl')
deletes = [r for r in network if r['path'] == '/rora/main/messages/337' and r['method'] == 'DELETE']
check('one cleanup DELETE sent and 200 received', sum(r.get('phase') == 'sent' for r in deletes) == sum(r.get('status') == 200 for r in deletes) == 1)
check('no repeated Showcase upload in cleanup', not any(r['method'] == 'POST' and r['path'].startswith('/verses/215/showcase/') for r in network))
draft = read('evidence/cleanup-final/draft-controls.json')
check('717 residue preserved and discard unavailable', draft['savedDraftPresent'] and draft['titleExact'] and draft['discardControls'] == [] and draft['stagedMedia'] is None and not draft['attemptPresent'] and old['draft:showcase:1:215:new'] == new['draft:showcase:1:215:new'])
upload = read('evidence/final-retry/media-outcome-read.json')
check('717 exact unresolved upload coordinate', upload['status'] == 200 and upload['ownTestWorks'] == [] and upload['draft']['uploadId'] == 'ca58256e-0edb-4d0f-9c3c-009accc9efe6' and upload['draft']['stagedMedia'] is None and not upload['draft']['attemptPresent'])
closure = read('evidence/final/portal-closure.json')
check('portal closure source hash', hashlib.sha256(blob(closure['serverPath'],closure['serverCommit'])).hexdigest() == closure['sha256'])
check('both reports restored and closed', len(closure['reports']) == 2 and all(r['status'] == 'resolved_no_action' and r['restoredBeforeClosure'] for r in closure['reports']))
native = rows('evidence/cleanup-final/native-events.jsonl')
check('23 native taps and 2 swipes recorded', sum('nativeTap' in r for r in native) == 23 and sum('nativeSwipe' in r for r in native) == 2)
automation = read('evidence/cleanup-final/automation.json')
check('automation stopped and lock free', automation['stop']['ok'] and automation['lockHolder'] is None and not automation['passcodeInputByAgent'])
restored = read('evidence/flows-retry/text-restore-after.json')['controls']
check('text size restored', any(r['type'] == 'Slider' and r['value'] == '50%' for r in restored) and any(r['type'] == 'Switch' and r['label'] == 'Larger Accessibility Sizes' and r['value'] == '0' for r in restored))

def lum(rgb):
    values = [v/255 for v in rgb]
    return sum(w*(v/12.92 if v <= 0.04045 else ((v+0.055)/1.055)**2.4) for w,v in zip([0.2126,0.7152,0.0722],values))
contrast=[]
for sample in read('evidence/final-retry/contrast-result.json')['samples']:
    a,b = sorted([lum(sample['foreground']),lum(sample['background'])])
    ratio=(b+0.05)/(a+0.05)
    check('contrast arithmetic ' + sample['sample'], math.isclose(ratio,sample['ratio'],abs_tol=0.0005) and ratio >= 4.5)
    contrast.append({'sample':sample['sample'],'ratio':ratio})
for name in ['rora-frontend','rora-landing','rora-waitlist']:
    check('reviewed deploy guard ' + name, json.loads(blob(name+'/vercel.json'))['git']['deploymentEnabled'] is False)
check('reviewed legal activation remains false', json.loads(blob('shared/legal/release.json'))['activationAllowed'] is False)
for path in ['rora-frontend/ios','rora-frontend/src']:
    check('iMac product unchanged from sweep base ' + path, subprocess.check_output(['git','rev-parse',SOURCE+':'+path]) == subprocess.check_output(['git','rev-parse',NATIVE_BASE+':'+path]))

result = {'reviewedSource':SOURCE,'proof':'independent offline assertions against fetched Git blobs; no physical or live rerun','inputHashes':expected,'assertionsPassed':len(checks),'checks':checks,'findings':{'total':18,'severity':severity,'status':status},'contrast':contrast,'cleanup':{'message337':'DELETE 200 and native reopen/GET absence supported','reports':'attributed restored/closed source receipt hash matches','showcaseDraft':'retained residue; no discard UI','uploadCa58256e':'UNKNOWN server/storage outcome; no cleanup claim'},'limits':['Findings review only, not product readiness or full ledger reversal','Private raw cleanup captures and archive not transferred; sanitized receipts reviewed','Historical L1 fixture/SQL passes attributed, not rerun','No owner acceptance; no new phone/build/install/production action']}
(OUT/'verification.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'source':SOURCE,'assertionsPassed':len(checks),'inputHashes':len(expected),'counts':result['findings'],'cleanup':result['cleanup']},indent=2))
