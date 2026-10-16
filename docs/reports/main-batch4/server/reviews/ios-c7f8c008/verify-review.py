"""Independent exact-source, capture and preservation audit. Offline only.

Reads immutable Git blobs; does not run device probes or the iMac driver.
Uses the existing backend sharp dependency for four original image decodes.
Writes only this review's receipt.
"""
from pathlib import Path
from collections import Counter
from datetime import datetime, timezone
import ast
import base64
import hashlib
import json
import posixpath
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = next(p for p in HERE.parents if (p / '.git').exists())
SOURCE = 'c7f8c0083a92f913e429f1255f753ab01fb68b4d'
PRIOR = 'b52f373197f1717c21525c644f62a67ce4f393b8'
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
SERVER = '48a954fa56beeea21466b7e89586831b0294629d'
PREFIX = 'docs/reports/main-batch4/ios/unit-8-caret/'
PINS = {
    'docs/reports/main-batch4/ios/unit-8-caret.md': 'b5f83bf049aad986f124f815f73408f1941699eb5c2a5282e3a16060cdaadf51',
    PREFIX + 'evidence.json': 'c1a58b6f764ad9faf7e62b5e5eb2aa92017ed488a0bbc382a1b889ec47e35e1a',
    PREFIX + 'verification.json': '29406963e2eed796db8114783351623e401933716f558c9d855e3e4a151f51c5',
    'docs/reports/main-batch4/index.md': 'a62f1b9b6d696f9cf54adea9819ee7bb07cc24a792231ecc9cdbf4e751a3a778',
}
def run(args, data=None): return subprocess.check_output(args, cwd=ROOT, input=data)
def git(*args): return run(['git', *args])
def blob(p, c=SOURCE): return git('show', c + ':' + p)
def txt(p, c=SOURCE): return blob(p, c).decode()
def obj(p, c=SOURCE): return json.loads(blob(p, c))
def sha(b): return hashlib.sha256(b).hexdigest()
def date(s): return datetime.fromisoformat(s.replace('Z', '+00:00'))
def valid_hash(s): return len(s) == 64 and int(s, 16) >= 0

for p, h in PINS.items(): assert sha(blob(p)) == h, p
git('merge-base', '--is-ancestor', R12, SOURCE)
git('merge-base', '--is-ancestor', PRIOR, SOURCE)
delta = git('diff', '--name-only', PRIOR, SOURCE).decode().splitlines()
all_paths = git('diff', '--name-only', R12, SOURCE).decode().splitlines()
assert len(delta) == 15
assert all(p.startswith('docs/reports/main-batch4/ios/') or p == 'docs/reports/main-batch4/index.md' for p in all_paths)
trees = {}
for p in ['rora-frontend', 'rora-frontend/ios', 'backend-logic', 'shared', 'infra', 'embed-worker']:
    trees[p] = git('rev-parse', SOURCE + ':' + p).decode().strip()
    assert trees[p] == git('rev-parse', R12 + ':' + p).decode().strip()

e = obj(PREFIX + 'evidence.json')
assert e['inputSource'] == e['sourceBase'] == PRIOR and e['installedR'] == R12
for p, h in e['inputArtifactHashes'].items(): assert sha(blob(p, PRIOR)) == h
for p, h in e['runtimeSourceHashes'].items(): assert sha(blob(p)) == sha(blob(p, R12)) == h
for p, h in e['runtimeTrees'].items(): assert trees[p] == h
actions = [json.loads(line) for line in txt(PREFIX + 'actions.jsonl').splitlines()]
assert actions == e['actions']
by = {row['name']: row for row in actions}
assert len(actions) == len(by) == 43
assert Counter(row['operation'] for row in actions) == {'app-state': 1, 'inspect': 18, 'screenshot': 9, 'record-tap': 3, 'tap': 8, 'swipe': 2, 'type': 2}
methods = {'inspect': 'JavaScript inspection only', 'screenshot': 'native capture', 'record-tap': 'native MJPEG capture overlapping one WebDriverAgent tap'}
for i, row in enumerate(actions):
    assert row['exit'] == 0 and valid_hash(row['result_sha256'])
    assert row['method'] == methods.get(row['operation'], 'native WebDriverAgent command')
    if i: assert date(row['at']) > date(actions[i-1]['at'])
assert [row['args'] for row in actions if row['operation'] == 'type'] == [['zz'], ['\b\b']]

linked_summaries = []
def link(value, name):
    assert value['raw_sha256'] == by[name]['result_sha256']
    linked_summaries.append(name)
assert len(e['states']) == 13
for name, state in e['states'].items():
    link(state, name)
    assert state['path'] == '/main/feed'
    assert state['entry'] == ['capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js']
    for field in state['inputs']: assert field['lineCount'] == 1
focused = ['half-focused-empty', 'half-empty-restored', 'full-focused-empty', 'reopened-half-focused']
for name in focused:
    s = e['states'][name]; field, = s['inputs']
    assert s['scrollY'] == s['htmlScrollTop'] == s['offsetTop'] == 388
    assert s['layoutHeight'] == s['visualHeight'] == s['sheet']['rect']['bottom'] == 508
    assert s['sheet']['rect']['height'] == 460
    assert field['rect'] == {'x': 13, 'y': 456, 'width': 342, 'height': 44, 'bottom': 500}
    assert field['focused'] and field['valueLength'] == field['selectionStart'] == field['selectionEnd'] == 0
typed, = e['states']['half-typed']['inputs']
assert typed['valueLength'] == typed['selectionStart'] == typed['selectionEnd'] == 2
assert typed['rect'] == e['states']['half-focused-empty']['inputs'][0]['rect']
for name in ['half-before-focus', 'full-before-focus', 'reopen-confirmed-half', 'half-after-done', 'reopened-keyboard-closed']:
    s = e['states'][name]
    assert s['sheet']['rect']['height'] == 424 and 'is-expanded' not in s['sheet']['class']
    assert s['scrollY'] == s['offsetTop'] == 0
for name in ['full-confirmed-before-focus', 'reopen-half-before']:
    s = e['states'][name]
    assert s['sheet']['rect']['height'] == 848 and 'is-expanded' in s['sheet']['class']
assert 'is-expanded' in e['states']['full-focused-empty']['sheet']['class']
assert e['states']['after-full-close']['sheet']['rect'] is None

target = e['feedTarget']; link(target, 'feed-controls')
assert (target['verseId'], target['recipe'], target['workId']) == (303, 'reader', 3452)
for command in ['open-half-sheet', 'reopen-half-sheet']:
    x, y = map(float, by[command]['args']); rect = target['rect']
    assert rect['x'] < x < rect['x'] + rect['width'] and rect['y'] < y < rect['y'] + rect['height']
for command, sample in [('half-first-focus', 'half-before-focus'), ('full-first-focus', 'full-confirmed-before-focus'), ('reopened-half-focus', 'reopen-confirmed-half')]:
    x, y = map(float, by[command]['args']); rect = e['states'][sample]['inputs'][0]['rect']
    assert rect['x'] < x < rect['x'] + rect['width'] and rect['y'] < y < rect['bottom']
    start, end = actions.index(by[sample]), actions.index(by[command])
    assert start < end and all(row['operation'] in ['inspect', 'screenshot'] for row in actions[start+1:end])
layout = e['layout']; link(layout, 'reopened-layout-styles')
assert layout['resource'] == {'key': '303:reader:3452', 'verseId': 303, 'workId': '3452'}
assert all(row['transform'] == 'none' for row in layout['chain'])
section, = [row for row in layout['chain'] if row['tag'] == 'SECTION']
assert section['half'] == section['full'] == '460px' and 'height 0.26s' in section['transition']

frames, streams = {}, {}
for name, stream in e['streams'].items():
    link(stream, name)
    expected_count = 56 if name == 'half-first-focus' else 57
    assert len(stream['frames']) == expected_count and stream['recordExit'] == stream['tapExit'] == 0
    assert stream['firstFrameReadyBeforeTap']
    times = [f['receivedEpoch'] for f in stream['frames']]
    assert times == sorted(times) and len(set(times)) == expected_count
    assert stream['recordStart'] < times[0] < stream['tapStart'] < stream['tapEnd'] < times[-1]
    assert 5 < times[-1] - times[0] < 7
    for f in stream['frames']:
        assert valid_hash(f['sha256']) and f['file'] not in frames
        frames[f['file']] = f['sha256']
    visible = [(i, f['bluePixels']['bounds']) for i, f in enumerate(stream['frames']) if f['bluePixels']['count'] >= 100]
    streams[name] = {'frames': expected_count, 'reportedStrongBlueSamples': len(visible), 'firstStrongSample': visible[0], 'lastStrongSample': visible[-1], 'privateFramesRehashed': False}
assert len(frames) == 170
assert len(e['captures']) == 9
originals = dict(frames)
for capture in e['captures']:
    assert valid_hash(capture['sha256']) and by[capture['name']]['operation'] == 'screenshot'
    originals[capture['file']] = capture['sha256']

# Decode original Git bytes; no cropping, retouching, image generation or resizing.
pixel_results = []
decoder = """
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(process.cwd()+'/backend-logic/package.json');
const sharp=require('sharp');
const {base64,roi}=JSON.parse(fs.readFileSync(0,'utf8'));
const bytes=Buffer.from(base64,'base64');
const meta=await sharp(bytes,{failOn:'warning'}).metadata();
const {data,info}=await sharp(bytes,{failOn:'warning'}).removeAlpha().raw().toBuffer({resolveWithObject:true});
if(info.channels!==3)throw Error('unexpected RGB shape');
let count=0,minX=Infinity,minY=Infinity,maxX=-1,maxY=-1;
for(let y=roi[1];y<roi[3];y++)for(let x=roi[0];x<roi[2];x++){
 const i=(y*info.width+x)*3,r=data[i],g=data[i+1],b=data[i+2];
 if(b>130&&b>r*1.4&&b>g*1.2){count++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
}
process.stdout.write(JSON.stringify({format:meta.format,size:[info.width,info.height],count,bounds:[minX,minY,maxX,maxY],decoder:sharp.versions.sharp}));
"""
for capture in e['publishedCaptures']:
    raw = blob(PREFIX + capture['file'])
    assert sha(raw) == capture['sha256'] == originals[capture['originalFile']]
    measured = json.loads(run(['node', '--input-type=module', '-e', decoder], json.dumps({'base64': base64.b64encode(raw).decode(), 'roi': capture['roi']}).encode()))
    assert measured['size'] == [828, 1792]
    assert {k: measured[k] for k in ['count', 'bounds']} == capture['bluePixels']
    pixel_results.append({'path': PREFIX + capture['file'], 'sha256': sha(raw), **measured})
assert [x['bounds'] for x in pixel_results] == [[52, 863, 55, 904], [52, 934, 55, 975], [82, 934, 85, 975], [52, 862, 55, 905]]
assert len(pixel_results) == 4

def values(p): return sorted(p['rowValueHashes'], key=lambda r: (r['account'], r['type'], r['key']))
before, after = e['preservation']['before'], e['preservation']['after']
for phase, p in [('before', before), ('after', after)]:
    link(p, phase + '-preservation')
    assert p['account'] == 28 and p['meStatus'] == 200 and p['byType'] == {'draft': 24}
    assert p['actions'] == p['mutations'] == 0 and p['durableMatchesWorking'] and not p['unknownTypes']
    assert len(p['rowValueHashes']) == 24 and values(p) == values(before)
    assert len(p['hashes']) == 5
    target_row, = [r for r in p['rows'] if r['key'] == 'draft:comment:303:reader:3452']
    assert target_row['textChars'] == 0 and target_row['valueType'] == 'string'
    for key, h in p['hashes'].items():
        if key != 'rora.recovery.v1': assert h == before['hashes'][key]
assert before['hashes']['rora.recovery.v1'] != after['hashes']['rora.recovery.v1']
assert before['rowValueHashes'] != after['rowValueHashes']
cleanup = e['cleanup']; link(cleanup, 'settled-cleanup')
assert cleanup['path'] == '/main/feed' and not cleanup['activeEditable'] and not cleanup['dialogs'] and not cleanup['settledDiagnostics']
assert cleanup['scrollY'] == cleanup['offsetTop'] == cleanup['inertCount'] == 0 and cleanup['visualHeight'] == 896
assert e['lockRelease'] == obj(PREFIX + 'lock-release.json') == {'ok': True, 'holder': None}
for result in obj(PREFIX + 'verification.json')['results']:
    assert result['exit'] == 0 and not result['stderr'] and json.loads(result['stdout'])['pass']

probes = {}
for p, h in e['probeHashes'].items():
    path = posixpath.normpath(PREFIX + p); data = blob(path)
    assert sha(data) == h; probes[path] = h
    if path.endswith('.py'): ast.parse(data)
ast.parse(txt(PREFIX + 'verify-evidence.py'))
js = [txt(p) for p in probes if p.endswith('.js')]
run(['node', '--input-type=module', '-e', "import fs from 'node:fs';const A=Object.getPrototypeOf(async function(){}).constructor;JSON.parse(fs.readFileSync(0,'utf8')).forEach(s=>new A(s));"], json.dumps(js).encode())

carried_paths = ['docs/reports/main-batch4/ios/unit-2-create.md', 'docs/reports/main-batch4/ios/unit-2-create/evidence.json', 'docs/reports/main-batch4/ios/unit-2-create/captures/create-description-multiline-settled.png']
for p in carried_paths: assert blob(p) == blob(p, PRIOR) == blob(p, '2e6d1d4646036e1a7e240c33176f8623a385a93c')
assert 'Settled header compensates' in txt('docs/reports/main-batch4/index.md')

out = {
    'atUtc': datetime.now(timezone.utc).isoformat(), 'reviewedSource': SOURCE, 'priorReviewedSource': PRIOR,
    'baseline': R12, 'serverHeadAtDispatch': SERVER, 'artifactHashes': PINS,
    'unitDeltaPaths': delta, 'allChangedPathCount': len(all_paths), 'runtimeTrees': trees,
    'method': 'Immutable Git/source review, independent original capture decode/visual inspection, sanitized receipt consistency; no device or production execution.',
    'counts': {'commands': 43, 'inspections': 18, 'states': 13, 'streams': 3, 'frameHashDeclarations': 170, 'pngHashDeclarations': 9, 'independentlyDecodedPublishedCaptures': 4, 'publicSummaryDigestLinks': len(linked_summaries)},
    'nativeTapCoordinatesChecked': 5, 'streamSummaryAudit': streams, 'pixels': pixel_results,
    'runtimeSourceHashes': e['runtimeSourceHashes'], 'probeHashes': probes,
    'syntaxChecks': {'python': 2, 'javascript': len(js), 'probesExecuted': False},
    'preservation': {'account': 28, 'draftValues': 24, 'deviceBindingHashes': 4, 'wholeJournalEqual': False, 'rowOrderEqual': False, 'actions': 0, 'mutations': 0, 'durableMatchesWorking': True, 'freshServerDeviceCheck': False},
    'carriedFinding': {'id': 'B4-IOS-R1', 'status': 'open in exact reviewed commit', 'unchangedHashes': {p: sha(blob(p)) for p in carried_paths}},
    'mechanicalChecksPassed': True,
    'disposition': 'changes-required solely for carried B4-IOS-R1; unit8 caret reproduction supported',
    'limits': ['Only four published images independently decoded; other private frames/raw receipts unavailable.', 'Host frame timestamps do not establish exact first compositor frame or touch delivery time.', '36pt geometry correlation is not a proven cause or verified fix.', 'No corrected candidate, IME, selection gesture, other recipe or edit/reply caret acceptance.', '24 draft value hashes match, but changed journal hash/order precludes byte/metadata equality.', 'No runtime code, device, production, build, installation or deployment changed by this review.'],
}
(HERE / 'verification.json').write_text(json.dumps(out, indent=2) + '\n')
print(json.dumps({'source': SOURCE, 'artifactPins': 4, 'changedPaths': len(all_paths), 'publishedImagesDecoded': 4, 'commands': 43, 'frameHashDeclarations': 170, 'mechanicalChecksPassed': True, 'disposition': out['disposition']}))
