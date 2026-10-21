#!/usr/bin/env python3
"""Read-only independent audit of the received packet; no device or build access.

Run from any directory. Prints JSON; does not overwrite received evidence.
Passing data checks do not certify screenshot layout: see I6-SLICE-04.
"""
import hashlib
import json
import re
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = next(p for p in HERE.parents if (p / '.git').exists())
PACKET = HERE / 'android-received/evidence/a16-large-text'
SOURCE = '15ed3a31aa06bc039cf40b9653e7e8c34a19ccce'
BASE = 'de6ddf4ac4fc68603678289a747a4f399f29a4e8'
BUILD = '9e024f68bca1e37ec993038e94343d72c63cd94e'
checks = []


def check(name, condition):
    if not condition:
        raise AssertionError(name)
    checks.append(name)


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def read(name):
    return json.loads((PACKET / name).read_text())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def luminance(rgb):
    linear = [v / 255 / 12.92 if v / 255 <= 0.04045 else
              ((v / 255 + 0.055) / 1.055) ** 2.4 for v in rgb]
    return sum(a * b for a, b in zip(linear, [0.2126, 0.7152, 0.0722]))


def contrast(role):
    rgb = [float(n) for n in re.findall(r'[\d.]+', role['color'])]
    assert len(rgb) == 3, 'Expected already-composited RGB text'
    values = sorted([luminance(rgb), luminance(role['background'])])
    return (values[1] + 0.05) / (values[0] + 0.05)


changed = git('diff', '--name-only', BASE, SOURCE).decode().splitlines()
check('50 changes, all under docs/', len(changed) == 50 and all(p.startswith('docs/') for p in changed))
trees = {}
for path in ['rora-frontend', 'rora-frontend/src', 'rora-frontend/android',
             'rora-frontend/ios', 'backend-logic', 'shared', 'rora-admin-portal']:
    values = {ref: git('rev-parse', f'{ref}:{path}').decode().strip() for ref in [BASE, SOURCE, BUILD]}
    check(f'{path}: exact base/publication/build equality', len(set(values.values())) == 1)
    trees[path] = next(iter(values.values()))

provenance = json.loads((HERE / 'provenance.json').read_text())
for item in provenance['received']:
    data = (ROOT / item['localPath']).read_bytes()
    check(f'received equals git and recorded hash: {Path(item["sourcePath"]).name}',
          data == git('show', f'{SOURCE}:{item["sourcePath"]}') and sha(data) == item['sha256'])
check('report matches dispatch hash', sha((HERE / 'android-received/a16-large-text-2026-10-21.md').read_bytes()) == 'c34d97753c4e6a0c11fed7413eb9ac31b25189b8f304e9eb16cc02bdcf0ddf76')
check('verification matches dispatch hash', sha((PACKET / 'verification.json').read_bytes()) == '04280f9f7b6cb26f82ca3f7f0b093c3a4634ffa1a27c4ee94f4c77f83b0c214a')
received = read('verification.json')
check('46 supporting hashes', len(received['files']) == 46)
for item in received['files']:
    check(f'peer evidence hash: {item["name"]}', sha((PACKET / item['name']).read_bytes()) == item['sha256'])

before, after = read('before.json'), read('after.json')
check('account 30; 12 drafts; zero actions both snapshots', all(
    s['accountIds'] == ['30'] and len(s['rows']) == 12 and
    all(r['type'] == 'draft' for r in s['rows']) for s in [before, after]))
check('all row hashes, journal and durable storage identical', all(
    before[k] == after[k] for k in ['rows', 'journalHash', 'localStorage']))
prior = json.loads(git('show', f'{BASE}:docs/reports/verse-batch6/android/evidence/long-visit/verification.json'))
check('ordinary/fixture APK receipts equal previous receipts', all(
    received['artifacts'][k]['sha256'] == prior['artifacts'][k] for k in ['ordinary', 'fixture']))
check('pulled APK receipt equals ordinary', received['artifacts']['installed']['sha256'] == received['artifacts']['ordinary']['sha256'])
check('signer and absence scan carried exactly', received['carriedSignerSha256'] == prior['signerSha256'] and received['carriedOrdinaryArtifactScan'] == prior['artifactScan'])

results = []
for palette in ['daylight', 'night']:
    for scale in [100, 200]:
        setup = read(f'{palette}-scale-{scale}.json')
        check(f'{palette} {scale}: measured CSS scaling, no zoom/system setting',
              setup['measuredPx'] == 16 * scale / 100 and setup['viewport'] ==
              {'width': 384, 'height': 832, 'scale': 1} and setup['systemSettingsChanged'] is False)
        child = read(f'{palette}-content-{scale}.json')
        editor = read(f'{palette}-editor-{scale}-keyboard.json')
        minima = {}
        for name, metric in [('child', child), ('editor', editor)]:
            ratios = [contrast(role) for role in metric['roles']]
            check(f'{palette} {scale} {name}: independently recomputed sampled contrast',
                  min(ratios) >= 4.5 and abs(min(ratios) - metric['minContrast']) < 0.001)
            check(f'{palette} {scale} {name}: scale marker, outer origin, viewport',
                  metric['adjust'] == f'{scale}%' and float(metric['scale'] or 1) == scale / 100 and
                  metric['outer'] == 0 and metric['viewportTop'] == 0 and metric['viewportScale'] == 1)
            minima[name] = min(ratios)
        check(f'{palette} {scale}: focused input inside 474px keyboard region',
              editor['active'] == 'INPUT' and 0 <= editor['activeRect']['top'] <
              editor['activeRect']['bottom'] <= editor['rootRect']['bottom'] == 474)
        results.append({'palette': palette, 'scale': scale, 'sampledContrast': minima,
                        'focusedBottom': editor['activeRect']['bottom'], 'visibleHeight': 474})
    normal, large = read(f'{palette}-content-100.json'), read(f'{palette}-content-200.json')
    enlarged = {r['text']: r for r in large['roles']}
    check(f'{palette}: sampled fonts double', all(
        abs(float(enlarged[r['text']]['fontSize'][:-2]) - 2 * float(r['fontSize'][:-2])) < 0.01
        for r in normal['roles']))
    notice = read(f'{palette}-editor-200-notice-top.json')
    check(f'{palette}: final full-notice capture scroller at top', any(
        s['class'] == 'rd-note-body' and s['top'] == 0 for s in notice['scrolls']))
    check(f'{palette}: group subheading absent from sampled roles (coverage limitation)',
          not any(r['text'] == 'Publishing controls' for r in large['roles']))

frame = json.loads(read('daylight-editor-200-frame.json')['value'])
check('cream inset supplement 358/474', frame['visible'] == '474px' and frame['keyboard'] == '358px' and frame['dialog']['bottom'] == 474)
ordinary = json.loads(read('ordinary-readback.json')['value'])
check('ordinary origin, no fixture/scale/dialog', ordinary['origin'] == 'https://localhost' and ordinary['fixture'] is False and ordinary['adjust'] == '' and ordinary['scale'] is None and ordinary['viewport'] == 1 and ordinary['dialogs'] == 0)
final = read('final-status.json')
check('final launcher, hidden keyboard, released lock/forward', 'launcher' in final['topActivity'] and not final['screen']['keyboardShown'] and final['lock'] is None and final['forwards'] is None)
captures = sorted(p.name for p in PACKET.glob('*.png'))
check('16 original PNG captures', len(captures) == 16 and all((PACKET / p).read_bytes().startswith(b'\x89PNG\r\n\x1a\n') for p in captures))
events = [json.loads(line) for line in (PACKET / 'phone-events.jsonl').read_text().splitlines()]
check('native events accompany inspection', len(events) == 110 and any(e['evidence'] == 'native-js-located' for e in events) and any(e['evidence'] == 'native' for e in events))
print(json.dumps({'reviewedSource': SOURCE, 'base': BASE, 'executable': BUILD,
                  'checksPassed': len(checks), 'checks': checks, 'trees': trees,
                  'changedFiles': len(changed), 'receivedFiles': len(provenance['received']),
                  'peerEvidenceHashes': len(received['files']), 'captures': captures,
                  'results': results, 'journalHash': before['journalHash'],
                  'limitations': ['No device operated or artifact built in this review.',
                    'APK equality is independently cross-checked receipt evidence, not a fresh pull.',
                    'Contrast covers recorded roles; Publishing controls is absent from those roles.',
                    'Data checks pass; visual card-inset overflow I6-SLICE-04 still requires repair.']}, indent=2))
