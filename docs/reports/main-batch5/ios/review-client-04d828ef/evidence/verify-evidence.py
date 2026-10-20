import hashlib
import json
from pathlib import Path

p = Path(__file__).resolve().parent
read = lambda name: json.loads((p / name).read_text())
before = read('before-build.json')
checkpoints = ['before-build.json', 'preinstall.json', 'postinstall.json', 'final-preservation.json']
for name in checkpoints:
    row = read(name)
    assert row['account'] == 28 and row['meStatus'] == 200
    assert row['counts'] == {'drafts': 31, 'actions': 3, 'mutations': 0}
    assert len(row['rows']) == 34
    assert all(x.get('state') == 'failed' for x in row['rows'] if x['type'] == 'action')
    for key in ['rows', 'journalHash', 'durable', 'push']:
        assert row[key] == before[key], (name, key)
prior = json.loads((p.parent.parent / 'release-52412cee/evidence/final-preservation.json').read_text())
for key in ['rows', 'journalHash', 'durable', 'push']:
    assert prior[key] == before[key], key
final = read('final-preservation.json')
assert final['path'] == '/main/feed' and final['dialogs'] == 0 and final['focus'] == 'BODY'
assert final['entry'] == ['capacitor://app.rorasocial.com/assets/index-BbGsNwb8.js']
assert final['viewport']['scale'] == 1 and final['viewport']['vvHeight'] == 896
assert read('cleanup.json')['probes'] == []
assert read('keyboard-cleared.json')['temporaryValue'] == ''
assets = read('installed-assets.json')
assert assets['count'] == assets['matching'] == 160 and assets['mismatches'] == []
for name in ['reader-share.json', 'aesthetic-share.json']:
    sheet = read(name)
    assert sheet['z'] == '3200' and sheet['topmost'] and sheet['centreInert'] and sheet['focusInSheet']
restored = read('reader-share-restored.json')
assert restored == {'sheetCount': 0, 'centreCount': 1, 'centreInert': False, 'focusInCentre': True}
close = read('reader-expanded.json')['close']
assert close['rect']['height'] == close['rect']['width'] == 40 and close['radius'] == '50%'
assert close['border'] == '1px solid rgb(255, 255, 255)'
assert close['svg']['x'] + close['svg']['width']/2 == close['rect']['x'] + 20
assert close['svg']['y'] + close['svg']['height']/2 == close['rect']['y'] + 20
opened = read('reader-open.json')['frames']
closed = read('reader-closed.json')
heights = sorted(set(round(x['height'], 3) for x in opened if 'height' in x))
assert len(heights) > 3 and heights[0] < heights[-1]
assert closed['centreCount'] == 0 and any(x.get('absent') for x in closed['frames'])
assert any(0 < float(x['opacity']) < 1 for x in closed['frames'] if 'opacity' in x)
kb, after = read('keyboard-before.json'), read('keyboard-scroll.json')
assert kb['viewport'] == after['viewport'] == {'height': 508, 'offset': 0, 'scale': 1}
assert kb['boxes'][1]['client'] == after['boxes'][1]['client'] == 168
assert all(row['height'] == 56 for row in kb['rows']) and len(kb['rows']) > 3
assert kb['boxes'][2]['rect']['bottom'] < 508
assert kb['boxes'][1]['top'] == 0 and after['boxes'][1]['top'] > 0
assert kb['boxes'][0]['top'] == after['boxes'][0]['top'] == 304
assert kb['card']['rect'] == after['card']['rect']
assert read('keyboard-dismissed.json')['viewport']['height'] == 896
tests = read('browser-results.json')
assert [tests[k]['passed'] for k in ['releaseFix', 'ownerExtras', 'independent']] == [25, 21, 10]
build = read('build.json')
root = p.parents[5]
archive = root / '.b5-builds/client-04d828ef-evidence/Rora-B5-client-04d828ef.app.zip'
assert hashlib.sha256(archive.read_bytes()).hexdigest() == build['archiveSha256']
result = {
    'passed': True, 'source': build['source'], 'finalAt': final['at'],
    'account': 28, 'drafts': 31, 'failedActions': 3, 'rows': 34,
    'journalHash': before['journalHash'], 'checkpointEquality': checkpoints,
    'matchesPriorR524Preservation': True, 'fullRowsDurableAndPushEqual': True,
    'nativeNestedShareFamilies': ['Reader', 'Aesthetic'], 'installedAssetsMatch': 160,
    'browserAssertions': 56, 'nativeXGeometry': close, 'observedLoadHeights': heights,
    'keyboard': {'rowsVisible': 3, 'rowHeight': 56, 'listClient': 168,
                 'innerScroll': [0, after['boxes'][1]['top']], 'outerScroll': [304,304],
                 'sendBottom': kb['boxes'][2]['rect']['bottom'], 'viewportBottom': 508},
    'finalPath': final['path'], 'probesRemoved': True, 'temporaryTextCleared': True
}
(p / 'final-verification.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps({k: v for k, v in result.items() if k not in ['nativeXGeometry','observedLoadHeights']}, indent=2))
