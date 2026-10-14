import hashlib, json, os, subprocess
from pathlib import Path
from datetime import datetime, timezone

repo = Path('/home/iamnaym0ri/projects/rora-feed-batch2')
directory = Path('/tmp/rora-service-error-c711')
source = json.loads((directory/'source.json').read_text())
prior_source = json.loads((repo/'docs/reports/service-error-integration-2026-10-14/evidence/client-source.json').read_text())
base = 'dd664ec27a4dd486da5d1f35e659c9f4c3657225'
env = {**os.environ, 'GIT_INDEX_FILE': str(directory/'frontend-only.index')}
def git(*args, input=None):
    return subprocess.check_output(['git', *args], cwd=repo, env=env, input=input)
def blob(sha):
    return git('cat-file', 'blob', sha)
def digest(raw):
    return hashlib.sha256(raw).hexdigest()

# Reconstruct only the exact client frontend, independently of the rejected prepared root.
git('read-tree', base+':rora-frontend')
rows = {row['path']:row for row in prior_source['changedFrontendFilesFromR10']}
for row in source['deltaFromReviewedC']:
    assert digest(blob(row['blob'])) == row['sha256'], row['path']
    if row['path'].startswith('rora-frontend/'):
        rows[row['path']] = row
for path, row in rows.items():
    assert digest(blob(row['blob'])) == row['sha256'], path
    git('update-index','--add','--cacheinfo','100644',row['blob'],path.removeprefix('rora-frontend/'))
frontend = git('write-tree').decode().strip()
assert frontend == source['trees']['frontend'] == '38442242462792024c7bb8e670c8ff9c7df1c4f0'
assert git('rev-parse',base+':backend-logic').decode().strip() == '9c70636bf7c0d085f64228a4f7fd88644d1546a1'

client_legal = next(row for row in source['deltaFromReviewedC'] if row['path']=='shared/legal/release.json')
client_manifest = json.loads(blob(client_legal['blob']))
server_manifest = json.loads(git('show',base+':shared/legal/release.json'))
merged = json.loads(json.dumps(server_manifest))
expected_paths = {'rora-frontend/src/Auth.jsx','rora-frontend/src/axios.jsx','rora-frontend/src/main/sections/FeedSection.jsx','rora-frontend/src/pages/Login.jsx','rora-frontend/src/verseNav.jsx'}
actual_paths = {path for path, value in client_manifest['sourceBindings'].items() if path.startswith('rora-frontend/') and value != server_manifest['sourceBindings'][path]}
assert actual_paths == expected_paths
for path in sorted(actual_paths):
    merged['sourceBindings'][path] = client_manifest['sourceBindings'][path]
for key in server_manifest:
    if key != 'sourceBindings':
        assert merged[key] == server_manifest[key] == client_manifest[key], key
assert len(merged['sourceBindings']) == 306 and merged['activationAllowed'] is False
for path, value in merged['sourceBindings'].items():
    raw = git('show',frontend+':'+path.removeprefix('rora-frontend/')) if path.startswith('rora-frontend/') else git('show',base+':'+path)
    assert digest(raw) == value, path
backend_bindings = [path for path in server_manifest['sourceBindings'] if path.startswith('backend-logic/')]
assert all(merged['sourceBindings'][path] == server_manifest['sourceBindings'][path] for path in backend_bindings)
protected_frontend = ['package.json','package-lock.json','vercel.json','capacitor.config.ts']
for path in protected_frontend:
    assert git('rev-parse',frontend+':'+path) == git('rev-parse',base+':rora-frontend/'+path), path
native_paths = [row['path'] for row in prior_source['changedFrontendFilesFromR10'] if row['path'].startswith('rora-frontend/ios/') or row['path']=='rora-frontend/scripts/mobile/networkPath.test.mjs']
assert len(native_paths) == 5
assert not any(row['path'] in native_paths for row in source['deltaFromReviewedC'])
for path in native_paths:
    assert git('rev-parse',frontend+':'+path.removeprefix('rora-frontend/')).decode().strip() == rows[path]['blob']

out = {
 'recordedAt':datetime.now(timezone.utc).isoformat(),
 'state':'SOURCE_INTAKE_VERIFIED_AWAITING_MATCHING_REVIEW_NOT_INSTALLABLE',
 'client':source['client'], 'clientPublication':'e4df51ad346f7fc8a560296c3713952d90e2ee35',
 'clientRoot':source['trees']['root'], 'frontend':frontend,
 'serverBase':base, 'backendSource':'d075861bf4a0d3281db2665fad7e68f73e6e1e84',
 'backend':'9c70636bf7c0d085f64228a4f7fd88644d1546a1',
 'verifiedCorrectionBlobs':len(source['deltaFromReviewedC']), 'frontendDeltaFromR10Count':len(rows),
 'frontendBindingPaths':sorted(actual_paths), 'legalBindingsVerified':306, 'activationAllowed':False,
 'backendBindingsPreserved':True, 'nativeFiveFilesExact':True,
 'protectedFrontendUnchanged':protected_frontend,
 'rejectedPreparedTreeUsed':False, 'combinedRoot':None, 'combinedRelease':None,
 'matchingSharedReview':None, 'installationEligible':False, 'apiRolloutNeeded':False,
 'separateAdminReleaseDependency':False, 'runtimeSuitesRepeated':False,
 'nextInput':'iMac matching disposition for exact C711d83d3; assemble only on PASS'
}
(directory/'source-integrity.json').write_text(json.dumps(out,indent=2)+'\n')
(directory/'merged-release.json').write_text(json.dumps(merged,indent=2)+'\n')
(directory/'complete-frontend-delta.json').write_text(json.dumps(list(rows.values()),indent=2)+'\n')
print(json.dumps(out,indent=2))
