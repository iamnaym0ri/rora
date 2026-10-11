"""Read-only source/retained-evidence audit. Never connects to a device."""
import copy
import hashlib
import json
import pathlib
import subprocess
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

OUT = pathlib.Path(__file__).resolve().parent
ROOT = OUT.parents[3]
SOURCE = pathlib.Path(sys.argv[1])
BASE = '41d97a3a574d97d79fa651478e250cd389ee4be3'
PRIOR = '233e00c47cd90f2b9936176c47b56907a5d6ef57'
PUBLISHED = 'c4e5f7f9449c4047f5807908ce6f20097bc91d03'
EVIDENCE = 'docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/'
MANIFEST = 'rora-frontend/android/app/src/main/AndroidManifest.xml'
refs = {}

def git(*args, cwd=ROOT):
    return subprocess.check_output(['git', *args], cwd=cwd)

def existing(path):
    data = git('show', PUBLISHED + ':' + path)
    refs[path] = {'commit': PUBLISHED, 'git_blob': git('rev-parse', PUBLISHED + ':' + path).decode().strip(), 'sha256_git_bytes': hashlib.sha256(data).hexdigest()}
    return json.loads(data) if path.endswith('.json') else data

def evidence(path):
    return existing(EVIDENCE + path)

old_bytes = git('show', PRIOR + ':' + MANIFEST)
new_bytes = (SOURCE / MANIFEST).read_bytes()
old, new = ET.fromstring(old_bytes), ET.fromstring(new_bytes)
android = '{http://schemas.android.com/apk/res/android}'
def activity(tree):
    return next(x for x in tree.findall('./application/activity') if x.get(android + 'name') == '.MainActivity')
assert activity(old).get(android + 'screenOrientation') is None
assert activity(new).get(android + 'screenOrientation') == 'portrait'
restored = copy.deepcopy(new)
del activity(restored).attrib[android + 'screenOrientation']
assert ET.tostring(restored) == ET.tostring(old), 'Unexpected manifest change'
assert list((SOURCE / 'rora-frontend/android/app/src').rglob('AndroidManifest.xml')) == [SOURCE / MANIFEST]
# No runtime override is present; grep exit 1 means no match.
scan = subprocess.run(['git', 'grep', '-n', '-E', 'setRequestedOrientation|ScreenOrientation', PRIOR, '--', 'rora-frontend/android', 'rora-frontend/src'], cwd=SOURCE, capture_output=True)
assert scan.returncode == 1, scan.stdout.decode()
head = git('rev-parse', 'HEAD', cwd=SOURCE).decode().strip()
assert git('status', '--porcelain', '--', 'rora-frontend', cwd=SOURCE).strip() == b'', 'Source must be committed and clean'
assert git('diff', '--name-only', PRIOR, head, cwd=SOURCE).decode().splitlines() == [MANIFEST]
guards = {}
for path in ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']:
    guards[path] = json.loads(git('show', head + ':' + path))['git']['deploymentEnabled']
    assert guards[path] is False
unchanged = {}
for path in ['rora-frontend/src/main/main.css', 'rora-frontend/capacitor.config.ts', 'rora-frontend/vite.mobile.config.mjs', 'rora-frontend/src/main/messages/hooks/useMessageScroll.js', 'rora-frontend/src/platform/nativeKeyboard.js', 'rora-frontend/src/platform/durableRecoveryStorage.js', 'rora-frontend/src/platform/reliableActions.js']:
    original = git('show', PRIOR + ':' + path)
    assert original.replace(b'\r\n', b'\n') == (SOURCE / path).read_bytes().replace(b'\r\n', b'\n'), path
    unchanged[path] = hashlib.sha256(original).hexdigest()

install = evidence('install-r4/after-install.json')
entry = evidence('r4-pass1-20261010/entry-preflight.json')
look = evidence('r4-pass1-20261010/lookinto-edit-controller.json')
helper = evidence('r4-pass1-20261010/lookinto-edit.mjs')
end = evidence('r4-pass1-20261010/end-journal.json')
cleanup = evidence('r4-pass1-20261010/cleanup.json')
hands = evidence('r4-pass1-hands-on-20261011/final-cleanup.json')
core = evidence('r4-core-finish-20261011/cleanup-complete.json')
def tuples(rows):
    return sorted((x['account'], x['keySha256'], x['valueSha256']) for x in rows if x.get('type', 'draft') == 'draft')
installed_rows = tuples(install['final']['durable']['data']['rowMetadata'])
assert len(installed_rows) == 2
assert installed_rows == tuples(entry['final']['durable']['data']['rowMetadata']) == tuples(look['before']['drafts'])
three = tuples(look['after']['drafts'])
assert len(three) == 3 and set(installed_rows) < set(three)
assert three == tuples(end['initial']['durable']['data']['rowMetadata']) == tuples(cleanup['state']['drafts']) == tuples(hands['state']['drafts']) == tuples(core['state']['drafts'])
assert end['initial']['legacy']['rawSha256'] == end['initial']['durable']['data']['rawSha256']
assert all(x['actions'] == 0 for x in [look['before'], look['after'], cleanup['state'], hands['state'], core['state']])
assert install['final']['durable']['data']['actionRows'] == entry['final']['durable']['data']['actionRows'] == end['initial']['durable']['data']['actionRows'] == 0
extra = list(set(three) - set(installed_rows))[0]
assert extra[1] == cleanup['additionalEmptyLocalDraft']['keySha256']

for path in [
    'docs/mobile/product-readiness/c7-2026-10-08/android-ui-polish-source.json',
    'docs/mobile/product-readiness/c7-2026-10-08/android-physical-pass1.json',
    'docs/mobile/product-readiness/c7-2026-10-08/android-core-status.json',
    'docs/mobile/product-readiness/c7-2026-10-08/android-install.json',
    'docs/reports/codex-c7-android-r4-pass1-and-header-polish-2026-10-11.md',
    'docs/reports/codex-c7-android-core-status-and-zoom-2026-10-11.md',
    'docs/reports/codex-c7-android-core-finish-2026-10-11.md',
    'docs/reports/codex-c7-android-inbox-row-layout-2026-10-10.md',
]: existing(path)
for path in [
    'header-polish-local-20261011/initial-run.json',
    'header-polish-local-20261011/look-into-final.json',
    'header-polish-local-20261011/old-css-negative.json',
    'zoom-policy-20261011/verification.json',
    'zoom-policy-20261011/source-verification.json',
    'r4-pass1-hands-on-20261011/owner-observations.jsonl',
    'r4-pass1-hands-on-20261011/main-cancel-draft-order-disposition.json',
    'r4-pass1-hands-on-20261011/owner-main-edit-entry.json',
    'r4-pass1-hands-on-20261011/owner-main-cancel.json',
    'r4-pass1-hands-on-20261011/owner-main-keyboard-open-entry.json',
    'r4-pass1-hands-on-20261011/owner-main-keyboard-open-cancel.json',
    'r4-pass1-hands-on-20261011/owner-lookinto-closed-entry.json',
    'r4-pass1-hands-on-20261011/owner-lookinto-closed-cancel.json',
    'r4-pass1-hands-on-20261011/owner-lookinto-keyboard-open-entry-settled.json',
    'r4-pass1-hands-on-20261011/owner-lookinto-keyboard-open-cancel.json',
]: evidence(path)

result = {
    'recorded_at_utc': datetime.now(timezone.utc).isoformat(),
    'method': 'read-only Git/source/XML and retained evidence audit; no device or network traffic',
    'head': head,
    'root_tree': git('rev-parse', 'HEAD^{tree}', cwd=SOURCE).decode().strip(),
    'frontend_tree_at_head': git('rev-parse', 'HEAD:rora-frontend', cwd=SOURCE).decode().strip(),
    'prior_proposal': PRIOR,
    'orientation': {'result': 'PASS_SOURCE_ONLY', 'before': 'unspecified', 'after': 'portrait', 'manifest_only_one_attribute_changed': True, 'source_overlays': 0, 'runtime_overrides': 0, 'physical_acceptance': 'PENDING', 'merged_manifest_or_apk_built': False},
    'prior_runtime_preserved_sha256': unchanged,
    'deployment_guards': guards,
    'draft_provenance': {
        'result': 'PASS_EXISTING_RECORDS', 'installation_count': 2, 'current_recorded_count': 3,
        'installed_rows': installed_rows, 'additional_row': extra, 'all_original_rows_unchanged': True,
        'before_transition': look['atUtc'], 'after_transition': look['finishedAtUtc'],
        'open_composer_case_started': look['cases'][1]['atUtc'],
        'mechanism': cleanup['additionalEmptyLocalDraft']['reason'],
        'working_durable_agree_after_transition': True,
        'hands_on_cleanup_at': hands.get('finishedAtUtc', hands.get('atUtc')),
        'core_cleanup_at': core.get('finishedAtUtc', core.get('atUtc')),
        'all_three_preserved_through_core_cleanup': True, 'actions': 0,
        'limit': 'Bounded by retained controller snapshots; exact storage commit timestamp was not instrumented. This is provenance reconciliation, not migration retesting.'
    },
    'fetched_refs': {ref: git('rev-parse', ref).decode().strip() for ref in ['origin/ios/phase-8b-device-testing', 'origin/server/c7-main-media-closure', 'origin/android/c7-inbox-header-row']},
    'references': refs,
}
(OUT / 'verification.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8', newline='\n')
(OUT / 'portrait-additional.patch').write_bytes(git('diff', PRIOR, '--', MANIFEST, cwd=SOURCE))
(OUT / 'complete-runtime.patch').write_bytes(git('diff', BASE, '--', MANIFEST, 'rora-frontend/src/main/main.css', 'rora-frontend/capacitor.config.ts', 'rora-frontend/vite.mobile.config.mjs', cwd=SOURCE))
print(json.dumps({'source': head, 'references_verified': len(refs), 'portrait_source': 'PASS', 'draft_provenance': 'PASS', 'device_access': False}))
