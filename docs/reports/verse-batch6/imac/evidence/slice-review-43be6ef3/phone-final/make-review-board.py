"""Publish unmodified native captures side-by-side, never simulated geometry."""
from pathlib import Path
import hashlib, json, shutil, html
E = Path(__file__).resolve().parent
S = Path('/Users/josh/Projects/rora-main-b4/.b6-builds/unit-e-43be6/docs/reports/verse-batch6/android/evidence/unit-de-final')
out = E / 'android-selected'; out.mkdir(exist_ok=True)
copied = {}
def android(name):
    for suffix in ['.png', '.json']:
        source = S / (name + suffix)
        if not source.exists():
            continue
        target = out / source.name
        shutil.copyfile(source, target)
        digest = hashlib.sha256(target.read_bytes()).hexdigest()
        assert digest == hashlib.sha256(source.read_bytes()).hexdigest()
        copied[source.name] = digest
    return 'android-selected/' + name + '.png'

def figure(path, caption):
    assert (E / path).exists(), path
    return '<figure><a href="' + path + '"><img loading="lazy" src="' + path + '" alt="' + html.escape(caption) + '"></a><figcaption>' + html.escape(caption) + '</figcaption></figure>'

body = '''<h1>Showcase: three layouts, two configured Verses, two physical phones</h1>
<p>Client43be6ef3; iPhone compositionbd27d66e with native1a00. These are unmodified native captures of isolated fixtures, not prototypes. Android captures belong to Android's exact-source receipt; the iMac reviewed them independently. All identity names and content here are synthetic. Click an image for its original resolution.</p>
<p>Home Rail uses a featured work, collection rails and destination bar. Promenade uses an exhibition rail and a “Now showing” destination. Cabinet uses a dense collection cabinet. White Cube and Moss Atelier retain their own scheme and fonts. This board supports D1–D5/D9; the report separately records the D8 contrast failures and the scope of D6/D7.</p>
<p>Android's original layout-matrix captures intentionally have unavailable images; its later authorized-media captures are included below. They are separate observations and are not substituted silently.</p>'''
for layout in ['homeRail', 'promenade', 'cabinet']:
    body += '<h2>' + layout + '</h2><div class="grid">'
    for palette in ['whiteCube', 'mossAtelier']:
        body += figure('E-' + layout + '-' + palette + '-home-100.png', 'iPhone · ' + layout + ' · ' + palette)
        body += figure(android('E-' + layout + '-' + palette + '-V2-home-100'), 'Galaxy A16 · ' + layout + ' · ' + palette)
    body += '</div>'
body += '<h2>Authorized media through the native loader</h2><div class="grid">'
for palette in ['whiteCube', 'mossAtelier']:
    body += figure('E-media-' + palette + '-portrait-100.png', 'iPhone portrait work · ' + palette)
    body += figure(android('E-media-homeRail-' + palette + '-portrait-100'), 'Galaxy A16 portrait work · ' + palette)
body += '</div><h2>Acceptance defects: readable foregrounds</h2><div class="grid">'
for path, caption in [
    ('I6-D-PROFILE-01-remaining-100.png', 'I6-D-PROFILE-01 · Porcelain profile read view, bio1.036:1'),
    ('E-homeRail-whiteCube-sw-compose-title-200-keyboard.png', 'I6-E-TEXT-01 · White Cube title placeholder1.725:1'),
    ('E-promenade-whiteCube-discussion-200-keyboard.png', 'I6-E-TEXT-01 · White Cube discussion placeholder'),
    ('E-homeRail-mossAtelier-sw-compose-title-200-keyboard.png', 'Moss Atelier comparison: scheme and native keyboard preserved')]:
    body += figure(path, caption)
body += '</div><h2>Menu controls: paired acceptance finding</h2><div class="grid">'
body += figure('E-tasks-whiteCube-insights-100.png', 'iPhone · Refresh31pt and Retry37pt')
body += figure(android('E-tasks-whiteCube-insights-100'), 'Galaxy A16 · same shared task controls')
body += figure('E-tasks-whiteCube-members-100.png', 'iPhone · Members40pt controls')
body += figure(android('E-tasks-whiteCube-members-100'), 'Galaxy A16 · Members40dp controls')
body += '</div><h2>Corrected legacy fixture: iPhone supplement</h2><p>Current admission.state contract and existing unbound surfaces, no Studio binding. Android correction remains F6-E-FIXTURE-01.</p><div class="grid">'
for palette in ['whiteCube','mossAtelier']:
    body += figure('E-legacy-pending-' + palette + '-100.png', 'iPhone legacy pending · ' + palette)
body += '</div><p>CSS100/200 scaling is not an OS Dynamic Type claim. No live writes. See the adjacent capture JSON, capture-audit.json, android-selection.json and final review report for evidence limits.</p>'
(E / 'review-board.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Exact43be6 native review board</title><style>body{font:16px/1.5 system-ui;margin:32px;background:#f5f3ed;color:#232323}h1{max-width:1100px}p{max-width:1000px}.grid{display:grid;grid-template-columns:repeat(4,minmax(180px,1fr));gap:20px}figure{margin:0}img{width:100%;height:auto;border:1px solid #bbb}figcaption{padding:8px 0;font-size:14px}@media(max-width:850px){.grid{grid-template-columns:repeat(2,minmax(140px,1fr))}}</style>' + body + '</html>')
(E / 'android-selection.json').write_text(json.dumps({'source':'43be6ef3c6d98ee10ac11123b3d631e0105ab8c1','sourceDirectory':'docs/reports/verse-batch6/android/evidence/unit-de-final','unmodifiedCopies':copied}, indent=2))
print('Unmodified Android files:', len(copied))
