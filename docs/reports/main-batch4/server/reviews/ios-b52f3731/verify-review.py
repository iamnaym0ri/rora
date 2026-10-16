"""Independent, offline review of immutable iOS units 7 and carried unit 6.

No private raw receipt/pixel access, device, production request, build or checkout.
The separate exact-contracts.mjs runner tests Git-pinned source in this process's
child only. Reports are written solely beside this verifier.
"""
from pathlib import Path
from collections import Counter
from datetime import datetime, timezone
import ast
import hashlib
import json
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = next(p for p in HERE.parents if (p / '.git').exists())
SOURCE = 'b52f373197f1717c21525c644f62a67ce4f393b8'
PRIOR = '0f5dcf68bdade33fd6af723b69c52f285e0a6342'
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
SERVER = '2739c3428e54a94cfb33c2b6cf9633c10a312d5f'
P7 = 'docs/reports/main-batch4/ios/unit-7-avatars/'
P6 = 'docs/reports/main-batch4/ios/unit-6-native-media/'
def run(args, data=None): return subprocess.check_output(args, cwd=ROOT, input=data)
def git(*args): return run(['git', *args])
def blob(path, commit=SOURCE): return git('show', commit + ':' + path)
def txt(path, commit=SOURCE): return blob(path, commit).decode()
def obj(path, commit=SOURCE): return json.loads(blob(path, commit))
def sha(b): return hashlib.sha256(b).hexdigest()
def date(s): return datetime.fromisoformat(s.replace('Z', '+00:00'))
def hexhash(s): return len(s) == 64 and int(s, 16) >= 0

pins = {
    'docs/reports/main-batch4/ios/unit-7-avatars.md': 'b5e59e3f532b5730dbfa6ff28b412e37bcccc4602db9e289e6d4c72a134748f6',
    P7 + 'evidence.json': 'e2be7b71f4ddadcfdd4ca725b665e70e241208d30c56f2b55e71b0331744557a',
    P7 + 'verification.json': '4d742b33d1e8b7ddd9c945b5ca80f900e68cb91b84a5c654df2c35bfd795bf98',
    'docs/reports/main-batch4/index.md': '952b70d11be078e393f833f2e0fe94d1f817bf24abe3e5421e06a09eda40be99',
}
for p, h in pins.items(): assert sha(blob(p)) == h, p
e7, e6 = obj(P7 + 'evidence.json'), obj(P6 + 'evidence.json')
out = dict(reviewedSource=SOURCE, priorReviewedSource=PRIOR, baseline=R12,
           serverSourcePreserved=SERVER, atUtc=datetime.now(timezone.utc).isoformat(), artifactHashes=pins,
           method='Immutable Git/source review and sanitized native receipt reconciliation; no private byte/pixel reinspection or fresh device state.')
for ancestor in [R12, PRIOR, e7['sourceBase'], e7['inputSource']]: git('merge-base', '--is-ancestor', ancestor, SOURCE)
all_paths = git('diff', '--name-only', R12, SOURCE).decode().splitlines()
delta = git('diff', '--name-only', e7['sourceBase'], SOURCE).decode().splitlines()
since_review = git('diff', '--name-only', PRIOR, SOURCE).decode().splitlines()
assert len(all_paths) == 114 and len(delta) == 13 and len(since_review) == 36
assert all(p.startswith('docs/reports/main-batch4/ios/') or p == 'docs/reports/main-batch4/index.md' for p in all_paths)
out.update(unit7DeltaPaths=delta, pathsSincePriorReview=since_review, allChangedPathCount=len(all_paths))
out['trees'], out['preservedServerTrees'] = {}, {}
for p in ['rora-frontend', 'rora-frontend/ios', 'backend-logic', 'shared', 'infra', 'embed-worker']:
    value = git('rev-parse', SOURCE + ':' + p).decode().strip()
    assert value == git('rev-parse', R12 + ':' + p).decode().strip()
    out['trees'][p] = value
    server_tree = git('rev-parse', SERVER + ':' + p).decode().strip()
    assert server_tree == git('rev-parse', 'HEAD:' + p).decode().strip()
    out['preservedServerTrees'][p] = server_tree

def common(prefix, e, count, counts, captures):
    assert e['installedR'] == R12
    a = [json.loads(l) for l in txt(prefix + 'actions.jsonl').splitlines()]
    assert a == e['actions'] and len(a) == count
    by = {x['name']: x for x in a}; assert len(by) == count
    assert Counter(x['operation'] for x in a) == counts
    for i, row in enumerate(a):
        assert row['exit'] == 0 and hexhash(row['result_sha256'])
        if i: assert date(row['at']) > date(a[i-1]['at'])
        if row['operation'] == 'inspect': assert row['method'] == 'JavaScript inspection only'
        elif row['operation'] == 'screenshot': assert row['method'] == 'native capture'
        elif row['operation'] == 'source': assert row['method'] == 'native accessibility tree'
        else: assert row['method'] == 'native WebDriverAgent command'
    for p, h in e['inputArtifactHashes'].items(): assert sha(blob(p, e['inputSource'])) == h
    for p, h in e['runtimeSourceHashes'].items(): assert sha(blob(p)) == sha(blob(p, R12)) == h
    for p, h in e['runtimeTrees'].items(): assert out['trees'][p] == h
    assert len(e['captures']) == captures
    for c in e['captures']:
        assert not c['published'] and hexhash(c['sha256'])
        assert c['localFile'] == 'private/' + c['name'] + '.png'
        assert by[c['name']]['operation'] == 'screenshot'
    paths = git('ls-tree', '-r', '--name-only', SOURCE, prefix).decode().splitlines()
    assert not any('/private/' in p or p.endswith('.png') or p.endswith('-result.json') for p in paths)
    for phase in ['before', 'after']:
        p = e['preservation'][phase]
        assert p['raw_sha256'] == by[phase + '-preservation']['result_sha256']
        assert p['account'] == 28 and p['meStatus'] == 200 and p['byType'] == {'draft': 24}
        assert p['actions'] == p['mutations'] == 0 and not p['unknownTypes'] and p['durableMatchesWorking']
        assert len(p['rowValueHashes']) == 24 and len(p['hashes']) == 5
        assert p['rowValueHashes'] == e['preservation']['before']['rowValueHashes']
        assert p['hashes'] == e['preservation']['before']['hashes']
        assert p['entries'] == ['capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js']
    c = e['cleanup']; assert c['raw_sha256'] == by['settled-cleanup']['result_sha256']
    assert c['path'] == '/main/feed' and not c['activeEditable'] and not c['dialogs'] and not c['settledDiagnostics']
    assert c['scrollY'] == c['offsetTop'] == c['inertCount'] == 0 and c['visualHeight'] == 896
    assert e['lockRelease'] == obj(prefix + 'lock-release.json') == {'ok': True, 'holder': None}
    published = obj(prefix + 'verification.json')
    for mode in ['local', 'published']:
        receipt = published[mode]
        if 'result' in receipt:
            assert receipt['exit'] == 0 and not receipt['stderr']
            receipt = receipt['result']
        assert receipt['pass']
    ast.parse(txt(prefix + 'verify-evidence.py'))
    return a, by

a7, by7 = common(P7, e7, 68, {'app-state': 1, 'screenshot': 16, 'inspect': 24, 'tap': 18, 'swipe': 8, 'tap-element': 1}, 16)
a6, by6 = common(P6, e6, 40, {'app-state': 1, 'screenshot': 11, 'inspect': 15, 'tap': 9, 'swipe': 1, 'tap-element': 2, 'source': 1}, 11)
def link(sample, name, by): assert sample['raw_sha256'] == by[name]['result_sha256']
for n, s in {**e7['surfaces'], **e7['feedPositions']}.items(): link(s, n, by7)
for k, n in [('previewRead', 'library-preview-read'), ('readerRead', 'reader2920-read'), ('nativeDiscussion', 'reader2920-state')]: link(e7[k], n, by7)
assert len(e7['surfaces']) == 5 and len(e7['feedPositions']) == 6
p, r, d = e7['previewRead'], e7['readerRead'], e7['nativeDiscussion']
assert (p['status'], p['path'], p['verse'], p['creatorUserId']) == (200, '/verses/preview/my-liblary', {'id': 303, 'slug': 'my-liblary'}, 28)
assert p['viewer'] == {'authenticated': True, 'isOwner': True, 'isMember': True, 'cta': 'enter'}
assert r['status'] == 200 and r['path'] == '/verses/219/reader/works/2920/discussion?limit=20' and r['nextCursor'] is None
thread, = r['threads']; assert (thread['id'], thread['subaccountId'], thread['replyCount']) == ('151', '315', 0)
target = d['target']; assert (target['verseId'], target['instanceKey'], target['recipeKey'], target['workId'], target['surfaceKind']) == (219, 'v:219', 'reader', '2920', 'work_discussion')
assert d['selfSubaccountId'] == 315 and d['messageCount'] == 1 and not target['capabilities']['canMarkRead']
author, = d['authors']; assert (author['id'], author['senderSubaccountId']) == ('151', 315)
expected = 'd6ad7ae69b030e60c6aff23ea5f586850b26e53e16e8a7f5110acdaf6545408e'
for avatar in [p['avatar'], thread['avatar'], author['avatar']]: assert avatar['sha256'] == expected
for n, size in [('library-author-state', 76), ('reader2920-images', 44), ('feed2920-comments-state', 40)]:
    im, = e7['surfaces'][n]['images']
    assert im['complete'] and not im['decoded'] and im['naturalWidth'] == im['naturalHeight'] == 0
    assert im['rect']['width'] == im['rect']['height'] == size and im['source']['sha256'] == expected
f = e7['surfaces']['feed2920-comments-state']
assert f['resource']['key'] == '219:reader:2920' and f['resource']['native'] and f['resource']['endpoint'] == '/verses/219/reader/works/2920/discussion'
assert (f['packet']['verse']['verseId'], f['packet']['contentId']) == (219, 2920)
assert f['images'][0]['mediaState'] == 'ready'
c = e7['surfaces']['feed3452-comments-state']; assert c['resource']['key'] == '303:reader:3452'
assert len(c['images']) == 6 and all(i['decoded'] and i['naturalWidth'] == i['naturalHeight'] == 736 and i['source']['scheme'] == 'blob' for i in c['images'])
assert len({i['source']['sha256'] for i in c['images']}) == 1
assert sum(i['rect']['width'] == 0 for i in c['images']) == 2
inventory = e7['feedPositions']['feed-controls']['comments']
assert sorted(x['workId'] for x in inventory if x['verseId'] == 219) == [2919, 2920, 2921, 2922]
assert sorted(x['workId'] for x in inventory if x['verseId'] == 228) == [2932, 2933, 2934]
for command, sample, work in [('open-feed-work2920-comments', 'feed-reader-position-4', 2920), ('open-feed-library-control', 'feed-control-position', 3452)]:
    control, = [x for x in e7['feedPositions'][sample]['comments'] if x['workId'] == work]
    x, y = map(float, by7[command]['args']); bounds = control['rect']
    assert bounds['x'] < x < bounds['x'] + bounds['width'] and bounds['y'] < y < bounds['y'] + bounds['height']
for trigger, result in [('library-open-book', 'library-author-state'), ('select-reader-work2920', 'reader2920-images'), ('open-feed-work2920-comments', 'feed2920-comments-state'), ('open-feed-library-control', 'feed3452-comments-state')]:
    start, end = a7.index(by7[trigger]), a7.index(by7[result]); assert start < end
    assert all(x['operation'] in ['inspect', 'screenshot'] for x in a7[start+1:end])

peer_reader = '2fb0be782b152b83553d5304c053738dc10a3dad'
peer_preview = '99b30458b3574cf52412f2976a231bba22259b4c'
rp = 'docs/reports/main-batch4/server/evidence/reader-avatar-media.json'
pp = 'docs/reports/main-batch4/server/evidence/preview-avatar-media.json'
persona = next(x for x in obj(rp, peer_reader)['avatars'] if x['personaId'] == '315')
creator = next(x for x in obj(pp, peer_preview)['creators'] if x['userId'] == 28)
assert (persona['userId'], persona['verseId']) == ('28', '219') and creator['verseIds'] == [303]
for item in [persona, creator]:
    assert item['sourceHash'] == expected and item['projection']['sameIdentity']
    assert item['owned'][0]['id'] == '0f525528-38e1-43f4-964e-196c8173af16'
    assert item['bytesCheck']['bytes'] == 60474 and item['bytesCheck']['decoded']['width'] == item['bytesCheck']['decoded']['height'] == 736
out['avatarCorrelation'] = dict(descriptorSha256=expected, persona=dict(id=315, verse=219, account=28),
    creator=dict(id=28, verse=303), earlierServerSources=[peer_reader, peer_preview],
    peerArtifactHashes={rp: sha(blob(rp, peer_reader)), pp: sha(blob(pp, peer_preview))}, freshByteFetch=False)

# Unit 6 is new since the previous review but carried by this exact publication.
for n, s in e6['states'].items(): link(s, n, by6)
for k, n in [('workRead', 'makimaa-authorized-work-read'), ('workSurface', 'makimaa-work-surface'), ('afterWorkRead', 'after-work-read')]: link(e6[k], n, by6)
assert len(e6['states']) == 8
for t in [e6['states']['look-into-inventory']['fixtureGroup']['rows'][0], e6['states']['makimaa-discussion-state']['target'], e6['states']['returned-from-verse']['target']]:
    assert (t['verseId'], t['workId'], t['recipeKey'], t['surfaceKind']) == (195, '1943', 'showcase_wall', 'work_discussion')
    assert not t['capabilities']['canMarkRead'] and t['nativeKeys'] == ['recipeFamily', 'statement', 'medium', 'year', 'series']
discussion = e6['states']['makimaa-discussion-state']; header, = discussion['header']
assert header['imageCount'] == 0 and header['svgCount'] == 1 and header['rect']['height'] == 92.5625
assert discussion['messageCount'] == 4 and all(x['senderSubaccountId'] == 270 for x in discussion['authors'])
w = e6['workRead']; assert (w['status'], w['workId'], w['imageKind'], w['coverResourceId']) == (200, '1943', 'legacy_public', None)
assert w['media']['status'] == 404 and w['media']['bytes'] == 80 and w['media']['mime'].startswith('application/json')
assert len(w['resourceIds']) == 1
failed, = [i for i in e6['workSurface']['images'] if i['alt'] == 'Makimaa']
assert not failed['decoded'] and failed['naturalWidth'] == failed['naturalHeight'] == 0 and failed['mediaState'] == 'ready'
assert failed['source'] == w['imageSource'] == e6['afterWorkRead']['workImageSource']
assert e6['workSurface']['path'] == '/verse/caser/feed' and e6['workSurface']['search'] == '?work=1943'
assert w['viewCount'] == e6['afterWorkRead']['viewCount'] == 1
assert e6['navigationSideEffects']['viewTrackingSourcePresent'] and not e6['navigationSideEffects']['networkWriteAbsenceProven']
for p, h in e6['contractReceiptHashes'].items(): assert sha(blob(P6 + p)) == h
assert sha(blob(P7 + 'reader-contract.txt')) == e7['readerContractHash']

probes = [P7 + p for p in ['surface.js', 'comments-state.js', 'reader-read.js', 'preview-read.js']]
probes += [P6 + p for p in ['surface-snapshot.js', 'work-surface.js', 'work-read.js', 'after-work-read.js']]
run(['node', '--input-type=module', '-e', "import fs from 'node:fs';const A=Object.getPrototypeOf(async function(){}).constructor;JSON.parse(fs.readFileSync(0,'utf8')).forEach(s=>new A(s));"], json.dumps([txt(p) for p in probes]).encode())
for p in ['drive.py', 'preservation.js']:
    p = 'docs/reports/main-batch4/ios/unit-1-native/' + p
    assert blob(p) == blob(p, PRIOR)

carried = ['docs/reports/main-batch4/ios/unit-2-create.md', 'docs/reports/main-batch4/ios/unit-2-create/evidence.json',
           'docs/reports/main-batch4/ios/unit-2-create/captures/create-description-multiline-settled.png']
for p in carried: assert blob(p) == blob(p, PRIOR) == blob(p, '2e6d1d4646036e1a7e240c33176f8623a385a93c')
assert 'Settled header compensates' in txt('docs/reports/main-batch4/index.md')
out['carriedFinding'] = dict(id='B4-IOS-R1', status='open; original Create report/evidence/PNG unchanged', fileHashes={p: sha(blob(p)) for p in carried})

tests = run(['node', str(HERE / 'exact-contracts.mjs')])
assert b'Reader canonical runtime contract \xe2\x80\x94 16/16 passed' in tests
assert b'Showcase discussion adapter contract \xe2\x80\x94 14/14 passed' in tests
assert b'look-into communication contract: ok' in tests
(HERE / 'contract-tests.txt').write_bytes(tests)
contract_hashes = json.loads((HERE / 'contract-source-hashes.json').read_text())
assert contract_hashes['source'] == SOURCE and contract_hashes['passed'] and len(contract_hashes['sourceHashes']) == 39
out['independentContracts'] = dict(reader=16, showcaseDiscussion=14, lookInto='PASS', inputGitBlobs=39,
    method=contract_hashes['method'], testsReceiptSha256=sha(tests), hashesReceiptSha256=sha((HERE / 'contract-source-hashes.json').read_bytes()))
out['units'] = {
    '7': dict(commands=68, operations=dict(Counter(x['operation'] for x in a7)), surfaces=5, feedPositions=6,
              publicDigestLinks=17, privatePngDeclarations=16, sourceHashes=11, inputPins=4,
              actualImageFailures=3, decodedControlNodes=6, zeroSizedControlNodes=2, coordinatesChecked=2),
    '6': dict(commands=40, operations=dict(Counter(x['operation'] for x in a6)), states=8,
              publicDigestLinks=14, privatePngDeclarations=11, sourceHashes=11, inputPins=4,
              headerMediaAbsent=True, workImageDecodeFailed=True, viewWriteAbsenceProven=False),
}
out['preservation'] = dict(account=28, draftsPerUnit=24, wholeStorageHashesPerUnit=5,
    samplesPerUnit=2, pendingActions=0, pendingMutations=0, durableMatchesWorking=True,
    scope='Published summary/ledger consistency only; no server phone or raw storage reinspection.')
out['syntaxChecks'] = dict(javascriptProbes=8, pythonVerifiers=2, deviceProbesExecuted=False)
out['limits'] = ['No private raw response/command/PNG bytes inspected; reported decode state is not an independent server pixel check.',
    'No fresh installed artifact rehash, device action, media GET, live access probe or production mutation.',
    'Other-person Reader, friend31 authenticated decode, denied/unavailable fixtures and corrected installed delivery remain open.',
    'Unit6 Enter Verse reached native work and may invoke entry/view writes; unchanged viewCount and empty pending journal do not disprove requests.',
    'Intervening iMac backend reviews are retained without recertifying them here; no complete native contribution or owner acceptance.']
out['mechanicalChecksPassed'] = True
out['disposition'] = 'changes-required solely for carried B4-IOS-R1; units7/6 findings supported within stated limits'
(HERE / 'verification.json').write_text(json.dumps(out, indent=2) + '\n')
print(json.dumps(dict(source=SOURCE, artifacts=4, unit7Commands=68, unit6Commands=40, publicDigestLinks=31,
    privatePixelsRechecked=0, exactSourceTests='Reader16/16; Showcase14/14; Look Into PASS',
    mechanicalChecksPassed=True, disposition=out['disposition'])))
