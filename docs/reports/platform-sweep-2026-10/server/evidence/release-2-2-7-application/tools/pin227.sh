#!/usr/bin/env bash
# Release 2.2.7 step 8 (retarget of release-2-2-6-application/tools/pin226.sh 6506eb2e…): owner-approved conditional
# fast-forward of prod-pin to R2.2.7. No force and no other remote ref. Every gate is read from this session's
# evidence (steps 1-7 passed and nothing was rolled back); then the grant's exact step 8 check prints
# "fast-forward ok" before the one push.
set -euo pipefail
cd /home/iamnaym0ri/rora-ps-release22/wt
R=1813399ec330a78223034c69073ac228effcea32
python3 - <<'PY'
import json,subprocess,os
from pathlib import Path
b=Path('docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-7-application')
J=lambda f: json.loads((b/f).read_text())
L=lambda f: [json.loads(x) for x in (b/f).read_text().splitlines() if x.strip()]
R='1813399ec330a78223034c69073ac228effcea32'
assert J('p0/ci.json')['ci']['ok'] and J('p0/ci.json')['ci']['sha']==R
for f in ['p0/source-integrity.json','p0/catalog.json','p0/restore-point.json','p0/restore-point-pre46.json','p0/transport-before.json','p0/envnames.json',
          'apply/verify-46.json','apply/verify-47.json','deploy/worker-capabilities-after.json','deploy/transport-after-api.json',
          'web/verification.json','smoke/m2-counts.json','smoke/transport-final.json']:
    assert J(f)['pass'],f
for s in ['46','46v','47','47v']: assert J(f'apply/apply-{s}.json')['ok'],s
assert all(n['present'] for n in J('apply/apply-46v.json')['notices']) and all(n['present'] for n in J('apply/apply-47v.json')['notices'])
w=L('deploy/worker.jsonl'); assert w[-1]['step']=='PASS' and w[-1]['deployment']['sha']==R, 'worker deploy'
c=J('deploy/worker-capabilities-after.json'); assert c['mappingVersion']=='sfw-2026-11-08.2' and c['policy']['mappingVersion']=='sfw-2026-11-08.2'
m1=J('deploy/m1.json'); assert m1['pass'], 'M-1'
d=L('deploy/api-deploy.jsonl'); assert d[-1]['step']=='PASS' and d[-1]['health']['deployedSha']==R, 'API deploy'
assert J('deploy/api-prior-after.json')['deployment']['canRollback'] is True, 'API rollback target'
fx=J('smoke/fixtures.json'); assert fx['reads'] and fx['post']['reversalVerified'], 'smoke'
sm=J('smoke/summary.json'); assert sm['pass'], 'smoke summary'
assert not (b/'deploy/rollback.json').exists(), 'a rollback was recorded'
assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==R
# The push sends commit R, not the tree; the only tracked local change allowed is docs (the smoke's social-ledger.md lines).
assert all(p.startswith('docs/reports/platform-sweep-2026-10/server/') for p in subprocess.check_output(['git','diff','HEAD','--name-only'],text=True).split())
r=subprocess.run(['ssh-add','-l'],env={**os.environ,'SSH_AUTH_SOCK':'/home/iamnaym0ri/.ssh/rora-agent.sock'},capture_output=True,text=True)
assert r.returncode==0 and 'ED25519' in r.stdout
print('All P0, migration, worker, M-1, API, web, M-2, smoke and SSH gates passed')
PY
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git fetch origin prod-pin server/platform-sweep-227-r
test "$(git rev-parse origin/server/platform-sweep-227-r)" = "$R"
# The grant's step 8 check, exactly:
test "$(git rev-parse origin/prod-pin)" = f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9 \
  && git merge-base --is-ancestor origin/prod-pin 1813399ec330a78223034c69073ac228effcea32 \
  && echo "fast-forward ok" || { echo "STOP: not the expected fast-forward"; exit 1; }
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git push origin 1813399ec330a78223034c69073ac228effcea32:refs/heads/prod-pin
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git ls-remote origin refs/heads/prod-pin
