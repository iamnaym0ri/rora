"""Independent offline audit of exact iOS unit 9 evidence; no device execution.

Reads Git blobs and decodes four original PNGs sequentially with existing sharp.
Writes only this review's verification.json. Run from the managed repository.
"""
from collections import Counter
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
import ast
import base64
import hashlib
import json
import posixpath
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = next(p for p in HERE.parents if (p / '.git').exists())
SOURCE = 'd98701fe06de43f4d56baabf79e9126cd99de809'
BASE = 'cb7483146b90c515217aba1e3c196439d26387b5'
PRIOR = 'd3a0d724f4cd57ed95fe189487e43922aed11acb'
SERVER = '6e4473cf7479849635d1fb70916191b49c46709a'
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
PREFIX = 'docs/reports/main-batch4/ios/unit-9-selection-isolation-resume/'
PINS = {
    PREFIX[:-1] + '.md': '5e57f6e489d265c4210d301f868974b7c3b04b58a767989edeffdc60f7fc5abb',
    PREFIX + 'evidence.json': 'eaf3de5f0014668810a72a484180624d8714bb947bf26dc5e5887d7bf856e8e9',
    PREFIX + 'verification.json': '3f0296bd6d6398c36797a2ebc26d7fca19eca71ab92b34f40aec1b383c324857',
    'docs/reports/main-batch4/index.md': '2c3903502ba7e5fc23ed6be0b1b3a99e7a9a9c42c94ce5b27b362c62e4fe6659',
}

def run(args, data=None):
    return subprocess.check_output(args, cwd=ROOT, input=data)

@lru_cache(maxsize=None)
def git(*args): return run(['git', *args])
def blob(path, commit=SOURCE): return git('show', commit + ':' + posixpath.normpath(path))
def obj(path, commit=SOURCE): return json.loads(blob(path, commit))
def sha(raw): return hashlib.sha256(raw).hexdigest()
def date(value): return datetime.fromisoformat(value.replace('Z', '+00:00'))
def valid_hash(value): return len(value) == 64 and int(value, 16) >= 0
def tree(commit, path): return git('rev-parse', commit + ':' + path).decode().strip()

for path, digest in PINS.items(): assert sha(blob(path)) == digest, path
assert git('rev-parse', SOURCE + '^').decode().strip() == BASE
for ancestor in [PRIOR, R12]: git('merge-base', '--is-ancestor', ancestor, SOURCE)
delta = git('diff', '--name-only', BASE, SOURCE).decode().splitlines()
all_paths = git('diff', '--name-only', R12, SOURCE).decode().splitlines()
assert len(delta) == 15
assert all(p.startswith('docs/reports/main-batch4/ios/') or p == 'docs/reports/main-batch4/index.md' for p in all_paths)
index_before = blob('docs/reports/main-batch4/index.md', BASE).decode()
index_after = blob('docs/reports/main-batch4/index.md').decode()
assert index_before.split('## iMac')[0] == index_after.split('## iMac')[0]

e = obj(PREFIX + 'evidence.json')
assert e['sourceBase'] == BASE and e['input']['source'] == PRIOR
assert len(e['input']['pins']) == 5
for path, digest in e['input']['pins'].items():
    assert sha(blob('docs/reports/main-batch4/' + path, PRIOR)) == digest
assert e['installedBinding']['acceptedR'] == R12 and not e['installedBinding']['freshBinaryRehash']
trees, preserved_server = {}, {}
for path, digest in e['runtimeTrees'].items():
    trees[path] = tree(SOURCE, path)
    assert trees[path] == tree(R12, path) == digest
    preserved_server[path] = tree(SERVER, path)
    assert tree('HEAD', path) == preserved_server[path]
assert len(trees) == 6
for path, digest in e['runtimeSourceSha256'].items():
    assert sha(blob(path)) == sha(blob(path, R12)) == digest

actions = [json.loads(line) for line in blob(PREFIX + 'actions.jsonl').decode().splitlines()]
assert actions == e['actions']
by = {a['name']: a for a in actions}
assert len(actions) == len(by) == 59
counts = Counter(a['operation'] for a in actions)
assert counts == {'status': 1, 'app-state': 1, 'screenshot': 14, 'activate': 1, 'inspect': 18,
                  'tap': 9, 'source': 8, 'type': 3, 'swipe': 3, 'dismiss-keyboard': 1}
methods = {'inspect': 'JavaScript inspection only', 'screenshot': 'native capture', 'source': 'native accessibility tree'}
for i, action in enumerate(actions):
    assert action['exit'] == 0 and valid_hash(action['result_sha256'])
    assert action['method'] == methods.get(action['operation'], 'native WebDriverAgent command')
    if i: assert date(action['at']) > date(actions[i - 1]['at'])
assert [a['args'] for a in actions if a['operation'] == 'type'] == [['alpha beta'], ['z'], ['\b' * 11]]

# All 18 complete public inspection JSON objects reconstruct the recorded stdout
# digest. This is stronger than comparing duplicated summaries; it does not
# independently observe the phone or reconstruct omitted raw AX trees.
states = e['states']; before = e['preservation']['before']; after = e['preservation']['after']
inspections = {**states, 'before-preservation': before, 'after-preservation': after, 'settled-cleanup': e['cleanup']}
assert len(states) == 15 and len(inspections) == 18
clock_deltas = {}
for name, value in inspections.items():
    assert sha((json.dumps(value) + '\n').encode()) == by[name]['result_sha256'], name
    # The native host and the WebView have different clocks. Do not assert
    # cross-clock ordering or treat this difference as operation duration.
    clock_deltas[name] = round((date(by[name]['at']) - date(value['at'])).total_seconds() * 1000, 3)
probe_times = [date(inspections[a['name']]['at']) for a in actions if a['operation'] == 'inspect']
assert probe_times == sorted(probe_times) and len(set(probe_times)) == 18

open_names = ['identity-before-typing', 'focused-empty', 'temporary-text-state', 'native-repositioned-caret',
              'middle-insertion-state', 'end-before-clear', 'cleared-empty-state', 'keyboard-dismissed-state',
              'body-scrolled-state', 'full-reopened-state', 'full-detent-state']
for name in open_names:
    s = states[name]
    assert s['path'] == '/main/feed' and s['resource'] == {'key': '303:reader:3452', 'verseId': 303, 'workId': '3452'}
    assert s['inertCount'] == 33 and all(n['inert'] for n in s['background'])
    assert len(s['backgroundControls']) == 9 and all(n['underInert'] for n in s['backgroundControls'])
    assert not s['sheet']['underInert'] and not s['input']['underInert']
selections = []
for name, length, caret in [('identity-before-typing', 0, 0), ('focused-empty', 0, 0), ('temporary-text-state', 10, 10),
                            ('native-repositioned-caret', 10, 4), ('middle-insertion-state', 11, 5),
                            ('end-before-clear', 11, 11), ('cleared-empty-state', 0, 0)]:
    inp = states[name]['input']
    assert (inp['length'], inp['selectionStart'], inp['selectionEnd']) == (length, caret, caret)
    selections.append({'state': name, 'length': length, 'caret': caret})
f = states['focused-empty']
assert f['scrollY'] == f['htmlScrollTop'] == f['offsetTop'] == 388
assert f['visualHeight'] == f['layoutHeight'] == 508 and f['sheet']['rect']['height'] == 460
assert states['identity-before-typing']['sheet']['rect']['height'] == 424
d = states['keyboard-dismissed-state']
assert d['scrollY'] == d['offsetTop'] == 0 and d['sheet']['rect']['height'] == 424 and d['active']['tag'] == 'BODY'
body_scroll = lambda s: next(n['scrollTop'] for n in s['scrollers'] if n['class'] == 'main-mobile-sheet-body')
assert body_scroll(d) == 0 and body_scroll(states['body-scrolled-state']) == 152
assert states['body-scrolled-state']['scrollY'] == 0
assert states['full-reopened-state']['sheet']['rect']['height'] == 424
assert states['full-detent-state']['sheet']['rect']['height'] == 848
assert 'is-expanded' in states['full-detent-state']['sheet']['class']
for name in ['after-scrim-dismissal', 'after-full-close-state']:
    s = states[name]
    assert s['sheet'] is None and s['path'] == '/main/feed' and s['inertCount'] == s['scrollY'] == 0 and s['dialogs'] == []
    assert s['active']['class'] == 'main-feed-packet-shell'
search = next(n['rect'] for n in states['body-scrolled-state']['backgroundControls'] if n['label'] == 'Open Search users')
x, y = map(float, by['tap-search-through-scrim']['args'])
assert search['x'] < x < search['x'] + search['width'] and search['y'] < y < search['bottom']
assert y < states['body-scrolled-state']['sheet']['rect']['y']

ax = e['nativeAx']
assert len(ax) == 8
for name in ['feed-ax-before', 'after-scrim-dismissal-ax']:
    assert len(ax[name]['summary']['backgroundLabels']) == 9
for name in set(ax) - {'feed-ax-before', 'after-scrim-dismissal-ax'}:
    assert ax[name]['summary']['backgroundLabels'] == []
for value in ax.values(): assert valid_hash(value['sha256'])
for name in ['selection-menu-ax', 'caret-context-ax']:
    assert all(c['label'] not in ['Select', 'Select All', 'Copy', 'Cut', 'Paste'] for c in ax[name]['summary']['controls'])

def rows(d): return {(r['account'], r['type'], r['key']): r['valueHash'] for r in d['working']['rowValueHashes']}
def bindings(d): return {k: v for k, v in d['hashes'].items() if k != 'rora.recovery.v1'}
for value in [before, after]:
    assert value['account'] == 28 and value['meStatus'] == 200
    assert value['durable']['matchesWorking'] and value['durable']['hash'] == value['working']['hash']
    assert value['working']['journal']['byType'] == {'draft': 24}
    assert value['working']['journal']['actions'] == value['working']['journal']['mutations'] == 0
    assert value['working']['journal']['unknownTypes'] == []
    assert len(rows(value)) == len(value['working']['rowValueHashes']) == 24 and len(bindings(value)) == 4
    assert e['installedBinding']['observedEntry'] in value['entries']
    target, = [r for r in value['working']['journal']['rows'] if r['key'] == 'draft:comment:303:reader:3452']
    assert target['textChars'] == 0 and target['valueType'] == 'string'
assert rows(before) == rows(after) and bindings(before) == bindings(after)
assert before['working']['hash'] != after['working']['hash'] and not e['preservation']['journalEqual']
cleanup = e['cleanup']
assert cleanup['path'] == '/main/feed' and not cleanup['activeEditable']
assert cleanup['scrollY'] == cleanup['offsetTop'] == cleanup['inertCount'] == 0 and cleanup['visualHeight'] == 896
assert cleanup['dialogs'] == cleanup['settledDiagnostics'] == []
assert e['lockRelease'] == obj(PREFIX + 'lock-release.json') == {'ok': True, 'holder': None}

probes = {}
for path, digest in e['probeSha256'].items():
    normalized = posixpath.normpath(PREFIX + path); data = blob(normalized)
    assert sha(data) == digest; probes[normalized] = digest
    if normalized.endswith('.py'): ast.parse(data)
ast.parse(blob(PREFIX + 'verify-evidence.py'))
js = [blob(p).decode() for p in probes if p.endswith('.js')]
run(['node', '--input-type=module', '-e', "import fs from 'node:fs';const A=Object.getPrototypeOf(async function(){}).constructor;JSON.parse(fs.readFileSync(0,'utf8')).forEach(s=>new A(s));"], json.dumps(js).encode())

declared = {c['name']: c for c in e['captures']}
assert len(declared) == 14 and all(valid_hash(c['sha256']) for c in declared.values())
images = []
for path, digest in e['publishedCaptures'].items():
    data = blob(PREFIX + path); name = Path(path).stem
    assert sha(data) == digest == declared[name]['sha256']
    images.append({'path': PREFIX + path, 'sha256': digest, 'base64': base64.b64encode(data).decode()})
decoder = """
import fs from 'node:fs';
import {createRequire} from 'node:module';
const sharp=createRequire(process.cwd()+'/backend-logic/package.json')('sharp');
sharp.concurrency(1);sharp.cache(false);
const images=JSON.parse(fs.readFileSync(0,'utf8')),out=[];
for(const img of images){
 const {data,info}=await sharp(Buffer.from(img.base64,'base64'),{failOn:'warning'}).removeAlpha().raw().toBuffer({resolveWithObject:true});
 if(info.channels!==3)throw Error('Unexpected image channels');
 const row={path:img.path,sha256:img.sha256,width:info.width,height:info.height,channels:info.channels};
 if(/focused-empty|selection-menu/.test(img.path)){
  let count=0,minX=Infinity,minY=Infinity,maxX=-1,maxY=-1;
  for(let y=830;y<990;y++)for(let x=0;x<250;x++){
   const i=(y*info.width+x)*3,r=data[i],g=data[i+1],b=data[i+2];
   if(b>130&&b>r*1.4&&b>g*1.2){count++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  }
  row.blueCaretRoi={roi:[0,830,250,990],count,bounds:[minX,minY,maxX,maxY]};
 }
 out.push(row);
}
process.stdout.write(JSON.stringify({sharp:sharp.versions.sharp,images:out}));
"""
pixels = json.loads(run(['node', '--input-type=module', '-e', decoder], json.dumps(images).encode()))
assert len(pixels['images']) == 4 and all(p['width'] == 828 and p['height'] == 1792 for p in pixels['images'])
empty, typed = pixels['images'][:2]
assert empty['blueCaretRoi']['count'] > 100 and empty['blueCaretRoi']['bounds'][3] < 2 * f['input']['rect']['y']
assert typed['blueCaretRoi']['count'] > 100 and 2 * f['input']['rect']['y'] < typed['blueCaretRoi']['bounds'][1] < typed['blueCaretRoi']['bounds'][3] < 2 * f['input']['rect']['bottom']

carried = ['ios/unit-2-create.md', 'ios/unit-2-create/evidence.json', 'ios/review-corrections/b4-ios-r1.md']
for path in carried:
    assert blob('docs/reports/main-batch4/' + path) == blob('docs/reports/main-batch4/' + path, PRIOR)
assert not git('diff', '--name-only', PRIOR, SOURCE, '--', 'docs/reports/main-batch4/ios/unit-8-caret')

result = {
    'passed': True, 'reviewedSource': SOURCE, 'atUtc': datetime.now(timezone.utc).isoformat(),
    'base': BASE, 'priorReviewedSource': PRIOR, 'baseline': R12, 'serverHeadAtDispatch': SERVER,
    'inputPins': PINS, 'unitDeltaPaths': delta, 'runtimeTrees': trees, 'preservedServerTrees': preserved_server,
    'method': 'Offline immutable Git, receipt digest reconstruction, source review, sequential image decode; no device/production execution.',
    'counts': {'commands': 59, 'inspections': 18, 'completeInspectionDigestMatches': 18, 'stateSamples': 15,
               'nativeAxSummaries': 8, 'privateCaptureHashDeclarations': 14, 'decodedPublishedOriginals': 4,
               'runtimeSourceHashes': 4, 'probeHashes': 5, 'inputPins': 4, 'priorInputPins': 5},
    'commandOperations': dict(counts), 'caretSequence': selections, 'pixels': pixels,
    'hostReceiptMinusProbeTimestampMs': clock_deltas,
    'initialAuditFailure': 'An initial reviewer assertion incorrectly ordered WebView timestamps against host receipts. All 18 reconstructed digests matched; separate clocks are now recorded without a synchronization or latency claim.',
    'preservation': {'draftValues': 24, 'bindingHashes': 4, 'wholeJournalEqual': False,
                     'actions': 0, 'mutations': 0, 'durableMatchesWorking': True, 'freshServerDeviceCheck': False},
    'probeHashes': probes, 'probesExecuted': False, 'pythonSyntaxChecks': 2, 'javascriptSyntaxChecks': len(js),
    'carriedReportingCorrectionUnchanged': carried, 'unit8Unchanged': True,
    'limits': ['No independent access to omitted private AX/captures or full command result files.',
               'Digest links verify published record consistency, not a second physical observation.',
               'No selected-range, IME, VoiceOver, child-overlay or original lower-left gesture acceptance.',
               'R12 baseline only; no candidate fix, release, installation or owner-acceptance certification.'],
    'verdict': 'scoped review-pass',
}
(HERE / 'verification.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps({'passed': True, 'reviewedSource': SOURCE, 'counts': result['counts'], 'pixels': pixels}))
