from pathlib import Path
import subprocess, json, hashlib, datetime

here = Path(__file__).resolve().parent
source = 'C:/rw/feedr12'
R = '8de78a8b100e91055ed02401c9864bdb53af21c2'
C = '5d8e78da4ccc2918678b1d188a42be6913d9bd04'
S = '79b56524cfd64e52d574a683a9f42fef4a7175e9'
publication = 'd6ead156eb56a165bf114b8c0f9a8e927996acb8'
def git(*args): return subprocess.check_output(['git', '-C', source, *args])
def rev(ref): return git('rev-parse', ref).decode().strip()
expected = dict(root='617da20b62e52fe179324703d13dc4a852dd1aad',frontend='21ff1fa264ff690d8ca5dbef0718e01e0a9a778f',backend='42a5b36b0708e8428afd36fa468943a7db7401fe',shared='7e3ea32d9faaa120085a27c25d8c028efedbff0e')
actual = {name:rev('HEAD'+suffix) for name,suffix in [('root','^{tree}'),('frontend',':rora-frontend'),('backend',':backend-logic'),('shared',':shared')]}
assert rev('HEAD') == R and actual == expected
assert actual['frontend'] == rev(C+':rora-frontend') and actual['backend'] == rev(S+':backend-logic')
assert not git('status','--porcelain').strip()
manifest = json.loads(git('show', R+':shared/legal/release.json'))
assert len(manifest['sourceBindings']) == 306 and not manifest['activationAllowed']
for path, digest in manifest['sourceBindings'].items():
    assert hashlib.sha256(git('show',R+':'+path)).hexdigest() == digest, path
assert rev(R+':shared/legal/release.json') == '4ee4794e795d1e3faf2fd4c29d11a68191247590'
for remote,local in [
    ('docs/reports/feed-batch3-r12-handoff.md','server-platform-handoff.md'),
    ('docs/reports/feed-batch3-release-evidence/rollout-receipt.json','server-rollout.json'),
    ('docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json','operative-control.json')]:
    (here/local).write_bytes(git('show',publication+':'+remote))
control = json.loads((here/'operative-control.json').read_bytes())
assert control['R'] == R and control['production_dependency_satisfied'] and control['device_build_handoff_ready']
out = dict(status='PASS',atUtc=datetime.datetime.now(datetime.timezone.utc).isoformat(),R=R,C=C,S=S,publication=publication,trees=actual,sourceRoot=source,trackedFiles=len(git('ls-files','-z').split(b'\0'))-1,legalBindings=306,activationAllowed=False,exactReviewedFrontend=True,exactDeployedBackend=True,authenticatedPreinstallReads='Required separately with preserved phone session')
(here/'source-verification.json').write_text(json.dumps(out,indent=2)+'\n',encoding='utf-8')
print(json.dumps(out))
