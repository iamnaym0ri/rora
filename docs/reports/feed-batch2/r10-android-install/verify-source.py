from pathlib import Path
import subprocess, json, datetime

here = Path(__file__).resolve().parent
source = 'C:/rw/feedr10'
publication = 'dd664ec27a4dd486da5d1f35e659c9f4c3657225'
R = '661e7e18fcdbefe510989743f874a9d2d2e8748c'
C = 'b0db2dc52b442981a767d97688109616a813fa5e'
S = 'd075861bf4a0d3281db2665fad7e68f73e6e1e84'
def git(*args): return subprocess.check_output(['git', '-C', source, *args])
def rev(ref): return git('rev-parse', ref).decode().strip()
expected = {'root': '521f4376af95be583c1e2dc52dd0d7980434b998',
            'frontend': '32c858bf4f11fb4092e96a252f2874f365a018aa',
            'backend': '9c70636bf7c0d085f64228a4f7fd88644d1546a1',
            'shared': '66af93b893bbe03dac6f686cb2b55fd5b2ada792'}
actual = {name:rev('HEAD'+suffix) for name,suffix in [('root','^{tree}'),('frontend',':rora-frontend'),('backend',':backend-logic'),('shared',':shared')]}
assert rev('HEAD') == R and actual == expected
assert actual['frontend'] == rev(C+':rora-frontend')
assert actual['backend'] == rev(S+':backend-logic')
assert len(git('ls-files','-z').split(b'\0'))-1 == 13542
control = json.loads(git('show', publication+':docs/mobile/product-readiness/c7-2026-10-08/coordinator-device-handoff.json'))
assert control['R'] == R and control['production_dependency_satisfied'] and not control['device_installation_hold']
for target,name in [('docs/reports/feed-batch2-r10-handoff.md','server-platform-handoff.md'),('docs/reports/feed-batch2-release-evidence/assembly.json','server-assembly.json'),('docs/reports/feed-batch2-release-evidence/rollout-receipt.json','server-rollout-receipt.json')]:
    (here/name).write_bytes(git('show',publication+':'+target))
out = dict(status='PASS', atUtc=datetime.datetime.now(datetime.timezone.utc).isoformat(), sourceRoot=source, R=R, C=C, S3=S, publication=publication, trees=actual, trackedFiles=13542, frontendExactReviewedC=True, backendExactReviewedS3=True, operativeControlAtPublication=True, deploymentDependencySatisfied=True)
(here/'source-verification.json').write_text(json.dumps(out,indent=2)+'\n',encoding='utf-8')
print(json.dumps(out))
