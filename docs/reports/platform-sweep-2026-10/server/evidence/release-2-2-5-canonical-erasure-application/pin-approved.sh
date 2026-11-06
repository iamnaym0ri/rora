#!/usr/bin/env bash
# Owner-approved conditional fast-forward; no force and no other remote ref.
set -euo pipefail
cd /home/iamnaym0ri/rora-ps-release22/wt
python3 - <<'PY'
import json,subprocess,os
from pathlib import Path
b=Path('docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-canonical-erasure-application')
for f in ['source-provider-gate.json','catalog-after.json','d066.json','sweep-pass.json','transport-after.json']:
    assert json.loads((b/f).read_text())['pass'],f
assert json.loads((b/'apply42.json').read_text())['committed']
deploy=[json.loads(x) for x in (b/'api-deploy.jsonl').read_text().splitlines()]
assert deploy[-1]['step']=='PASS'
assert deploy[-1]['health']['deployedSha']=='868614a3c9e0fd38f6a840324501eeb134aa8393'
assert deploy[-1]['deploymentId']=='e0edeccd-8900-422e-9cb6-0977bb8891ad'
sweep=json.loads((b/'sweep-pass.json').read_text())
assert all(v=='ok' for v in sweep['health']['workerStates'].values())
assert sweep['database']['due'][0]['count']==0
assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()=='868614a3c9e0fd38f6a840324501eeb134aa8393'
assert not subprocess.check_output(['git','diff','HEAD','--name-only'],text=True).strip()
r=subprocess.run(['ssh-add','-l'],env={**os.environ,'SSH_AUTH_SOCK':'/home/iamnaym0ri/.ssh/rora-agent.sock'},capture_output=True,text=True)
assert r.returncode==0 and 'ED25519' in r.stdout
print('All application, scheduled-sweep and SSH gates passed')
PY
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git fetch origin prod-pin server/platform-sweep-225-del-r
test "$(git rev-parse origin/prod-pin)" = de00002de2cf7cd10b653de21d23417a1d5a6f54
test "$(git rev-parse origin/server/platform-sweep-225-del-r)" = 868614a3c9e0fd38f6a840324501eeb134aa8393
git merge-base --is-ancestor origin/prod-pin 868614a3c9e0fd38f6a840324501eeb134aa8393
git merge-base --is-ancestor ddfbe34e8a03efd6bb8284e139cfc19375f7c678 868614a3c9e0fd38f6a840324501eeb134aa8393
git merge-base --is-ancestor 9f9cb21075d0e6c768a476b542d782cb301e5328 868614a3c9e0fd38f6a840324501eeb134aa8393
echo 'fast-forward ok'
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git push origin 868614a3c9e0fd38f6a840324501eeb134aa8393:refs/heads/prod-pin
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git ls-remote origin refs/heads/prod-pin
