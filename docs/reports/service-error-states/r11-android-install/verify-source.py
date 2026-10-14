from pathlib import Path
import subprocess, json, datetime, hashlib

here = Path(__file__).resolve().parent
source = 'C:/rw/feedr11'
publication = '06d40d204eee7a8da43b72fb6a9976cd112bb2e0'
R = '718d27d625d889d4d29ff77396d7c0a43f892605'
C = '711d83d3468af38cde853708e17850172d9eaeef'
S = 'd075861bf4a0d3281db2665fad7e68f73e6e1e84'
review = '389ea4654f30b348e6ce46d64cc6cbda55cdcc02'
def git(*args): return subprocess.check_output(['git', '-C', source, *args])
def rev(ref): return git('rev-parse', ref).decode().strip()
expected = {'root': '9776b49d601dad86cf4a377b0c19993bdeebbe06',
            'frontend': '38442242462792024c7bb8e670c8ff9c7df1c4f0',
            'backend': '9c70636bf7c0d085f64228a4f7fd88644d1546a1',
            'shared': '312f7289de256b96a81c5c973a8823ede32a132b'}
actual = {name:rev('HEAD'+suffix) for name,suffix in [('root','^{tree}'),('frontend',':rora-frontend'),('backend',':backend-logic'),('shared',':shared')]}
assert rev('HEAD') == R and actual == expected
assert actual['frontend'] == rev(C+':rora-frontend')
assert actual['backend'] == rev(S+':backend-logic')
assert len(git('ls-files','-z').split(b'\0'))-1 == 13628
assert rev('HEAD:shared/legal/release.json') == '37ec1b03854fbdf95c7d576ce910de23cf0195e7'
control = json.loads(git('show', publication+':docs/mobile/product-readiness/c7-2026-10-08/coordinator-device-handoff.json'))
assert control['R'] == R and control['production_dependency_satisfied']
assert control['matching_review'] == review and control['new_api_rollout_required'] is False
for target,name in [('docs/reports/service-error-r11-handoff.md','server-platform-handoff.md'),('docs/reports/service-error-r11-evidence/assembly.json','server-assembly.json'),('docs/mobile/product-readiness/c7-2026-10-08/coordinator-device-handoff.json','operative-control.json')]:
    (here/name).write_bytes(git('show',publication+':'+target))
(here/'matching-review.md').write_bytes(git('show',review+':docs/reports/codex-ios-service-client-recheck-2026-10-14.md'))
out = dict(status='PASS', atUtc=datetime.datetime.now(datetime.timezone.utc).isoformat(), sourceRoot=source, R=R, C=C, S3=S, publication=publication, review=review, trees=actual, trackedFiles=13628, frontendExactReviewedC=True, backendExactReviewedS3=True, operativeControlAtPublication=True, newApiRolloutRequired=False, legalIntegrity='Exact combined manifest and server 306-binding proof carried; mobile build also verifies bound source files')
(here/'source-verification.json').write_text(json.dumps(out,indent=2)+'\n',encoding='utf-8')
print(json.dumps(out))
