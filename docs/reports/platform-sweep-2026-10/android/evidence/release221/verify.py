from pathlib import Path
import json, hashlib, datetime

root = Path('C:/rw/main-b4')
base = Path(__file__).resolve().parent
out = root / 'output/release221'
read = lambda name: json.loads((base / name).read_text(encoding='utf-8-sig'))
sha = lambda data: hashlib.sha256(data).hexdigest()
iso = lambda ms: datetime.datetime.fromtimestamp(ms / 1000, datetime.timezone.utc).isoformat()
before, installed, final = [read('preservation-' + n + '.json') for n in ['before', 'afterinstall', 'final']]
assert before['accounts'] == installed['accounts'] == final['accounts'] == [30]
assert before['rows'] == installed['rows']
assert before['journalHash'] == installed['journalHash']
for p in [before, installed, final]:
    assert p['drafts'] == 5 and p['actions'] == p['mutations'] == 0
    assert p['journalHash'] == p['workingHash']
old = {r['key']: r for r in before['rows']}
new = {r['key']: r for r in final['rows']}
assert old.keys() == new.keys()
assert all(old[k] == new[k] for k in old if k != 'draft:message:main:2')
assert final['dmEnvelope']['textEmpty'] and final['dmEnvelope']['replyEmpty'] and final['dmEnvelope']['files'] == 0
cookies = lambda p: {c['name']: c['valueHash'] for c in p['cookies']}
for name in ['connect.sid', 'rora_push_install']:
    assert cookies(before)[name] == cookies(installed)[name] == cookies(final)[name]
assert cookies(installed)['XSRF-TOKEN'] == cookies(final)['XSRF-TOKEN']
push = lambda p: {r['key']: r['hash'] for r in p['storage'] if r['key'].startswith('rora.push')}
assert all(push(installed)[k] == v for k, v in push(before).items())
assert set(push(installed)) - set(push(before)) == {'rora.push.installation.v1'}
assert push(installed) == push(final)

artifact = read('artifact.json')
build_source = read('build-source.json')
for directory, expected_hash in build_source['locks'].items():
    assert sha((out / 'source' / directory / 'package-lock.json').read_bytes()) == expected_hash
legal = json.loads((out / 'source/shared/legal/release.json').read_text(encoding='utf-8'))
assert legal['activationAllowed'] is False and len(legal['sourceBindings']) == 349
for filename, expected_hash in legal['sourceBindings'].items():
    assert sha((out / 'source' / filename).read_bytes()) == expected_hash, filename
assert artifact['sha256'] == sha((out / 'installed.apk').read_bytes()) == sha((out / 'rora-e298456f-debug.apk').read_bytes())
assert artifact['webAssets']['packaged'] == 154 and not artifact['issues'] and not artifact['forbidden'] and artifact['sourceMaps'] == 0
assert artifact['config']['appId'] == 'com.rorasocial.app'
assert '2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556' in (out / 'signature.txt').read_text(encoding='utf-8-sig')
assert 'BUILD SUCCESSFUL' in (out / 'gradle.log').read_text(encoding='utf-8-sig')

receipts = {n: read(n + '.json') for n in ['dm-pick', 'dm-send', 'dm-unsend', 'post-pick', 'post-send', 'post-remove']}
mut = lambda n: [r for r in receipts[n]['requests'] if r['method'] in ['POST', 'DELETE', 'PATCH']]
pick, send, unsend, post, remove = [mut(n) for n in ['dm-pick', 'dm-send', 'dm-unsend', 'post-send', 'post-remove']]
assert len(pick) == 2 and pick[0]['response']['state'] == 'absent'
assert pick[1]['httpStatus'] == 201 and pick[1]['response']['state'] == 'stored'
assert pick[1]['responseAt'] < receipts['dm-send']['intentAt']
assert len(send) == 2 and send[0]['response']['state'] == 'stored'
assert send[1]['path'].endswith('send-staged') and send[1]['httpStatus'] == 201
assert send[1]['response']['payload']['id'] == 345 and send[1]['response']['payload']['senderId'] == 30
assert len(unsend) == 1 and unsend[0]['method'] == 'DELETE' and unsend[0]['response']['messageId'] == 345 and unsend[0]['httpStatus'] == 200
reopened = read('dm-reopened.json')['value']
assert reopened['test'][0]['moderation']['admission']['state'] == 'released'
assert reopened['test'][0]['moderation']['viewerVisibility'] == 'full'
assert not reopened['rows'][0]['scanLabel'] and not reopened['rows'][0]['failed']
absent = read('dm-absent.json')['value']
assert absent['rows'] == absent['test'] == [] and absent['composerEmpty'] and absent['attachments'] == 0
assert mut('post-pick') == []
assert len(post) == 1 and post[0]['httpStatus'] == 200 and post[0]['response']['postId'] == 3495
assert post[0]['response']['post']['visibility'] == 'private'
assert len(remove) == 1 and remove[0]['method'] == 'DELETE' and remove[0]['httpStatus'] == 200 and remove[0]['response']['postId'] == 3495
actions = [json.loads(l) for l in (base / 'phone-actions.jsonl').read_text(encoding='utf-8').splitlines()]
values = [a.get('result', {}).get('value') for a in actions]
assert any(isinstance(v, dict) and v.get('post3495Present') is False and v.get('feedCount') == 24 for v in values)
review_notice = next(v for v in values if isinstance(v, dict) and 'composerText' in v)
assert 'Your post is in review' in review_notice['composerText']
notice = next(v for v in values if isinstance(v, dict) and v.get('paragraphHash'))
catalog = json.loads((out / 'source/shared/legal/catalog.json').read_text(encoding='utf-8'))
expected = next(v for v in catalog['interimNotices'].values() if v['id'] == 'backups-interim')
assert notice['paragraphs'] == expected['paragraphs']
assert notice['hash'] == '#backups-interim' and notice['active'] == 'backups-interim-title'
assert notice['otherInterim'] == 0  # safety interim does not apply to the upcoming version
assert any(isinstance(v, dict) and any('Verse one-to-one direct messages' in t for t in v.get('text', []) if isinstance(t, str)) for v in values)
cleanup = read('generated-file-cleanup.json')
assert len(cleanup) == 2 and all(r['absence'] == 'absent' and r['sha256'] == r['deviceHash'] for r in cleanup)
end = actions[-1]['result']
assert end['lock'] is None and end['forwards'] is None and not end['screen']['keyboardShown'] and not end['rora']['foreground']

timings = {}
for name, r in receipts.items():
    timings[name] = {'intentUTC': iso(r['intentAt']), 'nativeCompletedUTC': iso(r['actionFinishedAt']),
                     'responses': [{'path': q['path'], 'httpStatus': q.get('httpStatus'), 'requestUTC': iso(q['at']), 'responseUTC': iso(q['responseAt']), 'requestToResponseMs': q['responseAt'] - q['at']} for q in mut(name)]}
proof = {
    'release': artifact['release'], 'apkSha256': artifact['sha256'], 'installedMatchesArtifact': True,
    'allFiveRowsExactAfterInstall': True, 'allFourSubstantiveRowsExactAfterSocial': True,
    'finalDraftKeys': list(new), 'sessionAndExistingPushStatePreserved': True, 'newStartupStorageKey': 'rora.push.installation.v1', 'csrfRefreshedOnlyAtStartup': cookies(before)['XSRF-TOKEN'] != cookies(installed)['XSRF-TOKEN'],
    'finalJournal': final['journalHash'], 'timings': timings,
    'dmPickCompletedToStoredMs': pick[1]['responseAt'] - receipts['dm-pick']['actionFinishedAt'],
    'dmSendIntentToResponseMs': send[1]['responseAt'] - receipts['dm-send']['intentAt'],
    'dmServerReleaseUTC': reopened['test'][0]['moderation']['admission']['since'],
    'postPickCompletedToCreateResponseMs': post[0]['responseAt'] - receipts['post-pick']['actionFinishedAt'],
    'postSubmitIntentToResponseMs': post[0]['responseAt'] - receipts['post-send']['intentAt'],
    'postMediaId': post[0]['response']['post']['media'][0]['id'],
    'observations': ['Post composer displayed review notice; server classification/reconciliation required.', 'Deleted post focus retained stale local preview until ordinary Close.'],
    'recipientObserved': False, 'postAutomaticReleaseProved': False, 'postRemovedAndFreshFeedAbsent': True,
    'settingsCopyObserved': True, 'upcomingNoticeParagraphsMatchCatalog': True,
    'phoneEnd': end, 'screenshots': [{'path': str(p), 'sha256': sha(p.read_bytes())} for p in out.glob('*.png')],
}
(base / 'verification.json').write_text(json.dumps(proof, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(json.dumps({'pass': True, 'apkSha256': artifact['sha256'], 'preservation': True, 'dmReversed': True, 'postReversed': True, 'openObservations': proof['observations'], 'timings': timings}, ensure_ascii=False))
