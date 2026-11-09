#!/usr/bin/env bash
# Release 2.2.8 step 8 (retarget of release-2-2-7-application/tools/pin227.sh 54a5a161…): owner-approved conditional
# fast-forward of prod-pin to R2.2.8. No force and no other remote ref. Every gate is read from this session's
# evidence (steps 1-6 passed and nothing was rolled back); then the grant's exact step 8 check prints
# "fast-forward ok" before the one push.
set -euo pipefail
cd /home/iamnaym0ri/rora-ps-release22/wt
R=dd94c0f1dc834523c0decbea4075178ecac20318
python3 - <<'PY'
import json,subprocess,os
from pathlib import Path
b=Path('docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-8-application')
J=lambda f: json.loads((b/f).read_text())
L=lambda f: [json.loads(x) for x in (b/f).read_text().splitlines() if x.strip()]
R='dd94c0f1dc834523c0decbea4075178ecac20318'
assert J('p0/ci.json')['ci']['ok'] and J('p0/ci.json')['ci']['sha']==R
for f in ['p0/source-integrity.json','p0/catalog.json','p0/restore-point.json','p0/restore-point-pre48.json','p0/transport-before.json','p0/envnames.json',
          'apply/verify-48.json','apply/verify-50.json','apply/verify-49.json','deploy/transport-after-api.json','deploy/health-after-api.json',
          'deploy/worker-unchanged.json','web/verification.json','smoke/transport-final.json','smoke/residue.json','smoke/summary.json']:
    assert J(f)['pass'],f
for s in ['48','48v','50','50v','49','49v']: assert J(f'apply/apply-{s}.json')['ok'],s
for s in ['48v','50v','49','49v']: assert J(f'apply/apply-{s}.json')['notice']['present'] and J(f'apply/apply-{s}.json')['notice']['isLast'],s
d=L('deploy/api-deploy.jsonl'); assert d[-1]['step']=='PASS' and d[-1]['health']['deployedSha']==R and d[-1]['deployment']['sha']==R, 'API deploy'
assert J('deploy/api-prior-after.json')['deployment']['canRollback'] is True, 'API rollback target'
fx=J('smoke/fixtures.json'); assert fx['reads'] and fx['like']['verified'] and fx['comment']['verified'] and fx['board']['verified'], 'smoke'
assert not (b/'deploy/rollback.json').exists(), 'a rollback was recorded'
assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==R
# The push sends commit R, not the tree; the only tracked local change allowed is docs (the smoke's social-ledger.md lines).
assert all(p.startswith('docs/reports/platform-sweep-2026-10/server/') for p in subprocess.check_output(['git','diff','HEAD','--name-only'],text=True).split())
r=subprocess.run(['ssh-add','-l'],env={**os.environ,'SSH_AUTH_SOCK':'/home/iamnaym0ri/.ssh/rora-agent.sock'},capture_output=True,text=True)
assert r.returncode==0 and 'ED25519' in r.stdout
print('All P0, migration (48, 50, 49), API, web, worker-unchanged, smoke and SSH gates passed')
PY
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git fetch origin prod-pin server/platform-sweep-228-r
test "$(git rev-parse origin/server/platform-sweep-228-r)" = "$R"
# The grant's step 8 check, exactly:
test "$(git rev-parse origin/prod-pin)" = 1813399ec330a78223034c69073ac228effcea32 \
  && git merge-base --is-ancestor origin/prod-pin dd94c0f1dc834523c0decbea4075178ecac20318 \
  && echo "fast-forward ok" || { echo "STOP: not the expected fast-forward"; exit 1; }
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git push origin dd94c0f1dc834523c0decbea4075178ecac20318:refs/heads/prod-pin
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git ls-remote origin refs/heads/prod-pin
