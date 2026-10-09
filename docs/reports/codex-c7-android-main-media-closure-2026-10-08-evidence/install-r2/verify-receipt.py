"""Read-only consistency check for the R2 receipts; no device/network actions."""
import hashlib
import json
import pathlib
import subprocess
import zipfile

evidence = pathlib.Path(__file__).resolve().parent
root = evidence.parents[3]
receipts = root / 'docs/mobile/product-readiness/c7-2026-10-08'
R = '1605270d40847ee95a9d9c869b7c0fa3496cd683'
C = 'caf423b2f4fd4d6ab202467500c793b26f311a9c'
TREE = '21f1ab9f43597c8418f3456e8425e307145f4cd1'
def read(path): return json.loads(path.read_text(encoding='utf-8-sig'))
def sha(data): return hashlib.sha256(data).hexdigest()
def git(*args): return subprocess.check_output(['git', '-C', str(root), *args], text=True).strip()

receipt = read(receipts / 'android-install.json')
plan = read(receipts / 'android-repair-rerun-plan.json')
before, after, build, install, proof, cleanup, candidate = [read(evidence / name) for name in [
    'before-foreground.json', 'after-install.json', 'build-receipt.json',
    'install-receipt.json', 'measurement-proof-final.json', 'cleanup.json',
    'server-candidate-at-publication.json']]
assert receipt['R'] == candidate['R'] == build['sourceSha'] == install['sourceSha'] == R
assert receipt['C'] == candidate['C'] == C
assert receipt['frontend_tree'] == candidate['frontend_tree'] == build['frontendTree'] == TREE
assert receipt['candidate_revision'] == candidate['candidate_revision'] == 2
assert candidate['candidate_status'] == 'current' and not candidate['superseded']
assert git('rev-parse', R + ':rora-frontend') == TREE
assert git('diff', '--name-only', C, R, '--', 'rora-frontend') == 'rora-frontend/src/main/contracts/savedSubmissionsLive.test.mjs'
assert receipt['build_identifier'] == build['tag'] == plan['installedBaseline']['build'] == 'pr-12'
assert install['installed'] and install['signerMatched']
assert install['artifact'] == build['artifact']
apk = pathlib.Path(build['artifact']['path'])
assert sha(apk.read_bytes()) == install['artifact']['sha256'] == receipt['installation']['apk_sha256']
with zipfile.ZipFile(apk) as archive:
    entry = archive.read('assets/public/' + after['entry']['path'].lstrip('/'))
assert sha(entry) == after['entry']['sha256'] == receipt['preflight']['loaded_entry_sha256']
assert before['identity']['accountId'] == after['identity']['accountId'] == 30
assert before['session'] == after['session']
assert before['final']['legacy'] == after['final']['legacy'] == after['final']['durable']['data']
assert before['final']['legacy']['draftRows'] == 2 and before['final']['legacy']['actionRows'] == 0
assert not before['final']['durable']['exists'] and after['final']['durable']['currentRecordPresent']
assert not after['messageSendObserved'] and not after['operationRequestObserved'] and not after['errors']
assert not any(row['kind'] == 'thread-request' for row in after['requests'])
assert before['package']['firstInstallTime'] == after['package']['firstInstallTime']
assert not cleanup['adbForwards'] and cleanup['ownLiveCollectors'] == 0 and not cleanup['checkpointObserverEnabledOnPhone']
assert proof['R'] == R and proof['result'] == 'PASS' and proof['posts'] == 0
assert proof['checkpoint']['record']['outcome'] == 'complete' and proof['checkpoint']['record']['strict']
assert proof['checkpoint']['record']['operationId'] == proof['recovered']['id']
assert proof['checkpoint']['record']['snapshotSha256'] == proof['recovered']['snapshotSha256']
assert proof['recovered']['state'] == 'pending' and proof['recovered']['attempts'] == 0
assert proof['abort']['observed']['outcome'] == 'abort' and not proof['abort']['flushed']
assert proof['deletion']['checkpoint']['outcome'] == 'complete' and proof['deletion']['checkpoint']['strict'] and proof['deletion']['absent']
assert len(plan['cases']) == 10
assert plan['cases'][0]['id'] == 'R-MIG' and plan['cases'][0]['status'] == 'PARTIAL'
assert all(case['status'] == 'NOT_RUN' for case in plan['cases'][1:])
assert receipt['migration']['pending_operation_migration'] == 'NOT_RUN_NO_EXISTING_ACTIONS'
assert not receipt['main_media_ready'] and not receipt['beta_ready']
for guard in ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']:
    assert read(root / guard)['git']['deploymentEnabled'] is False
subprocess.run(['git', '-C', str(root), 'merge-base', '--is-ancestor', '80daac4b', 'HEAD'], check=True)
print(json.dumps({'status': 'PASS', 'R': R, 'C': C, 'frontendTree': TREE, 'build': 'pr-12',
    'checks': ['current receipt snapshot identities', 'actual R frontend tree and sole test difference',
        'APK SHA and loaded entry', 'separate successful install receipt', 'unchanged signer',
        'account/session/draft hash preservation', 'committed migration contents',
        'no startup send/operation/thread request', 'cleanup', 'isolated strict/abort/deletion measurement proof',
        '10-case status and limits', 'deployment guards'],
    'deviceActions': 0, 'networkActions': 0}))
