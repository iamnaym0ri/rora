#!/usr/bin/env bash
# Release 2.2.6 step 7 (retarget of release-2-2-5-canonical-erasure-application/pin-approved.sh): owner-approved
# conditional fast-forward of prod-pin to R2.2.6. No force and no other remote ref. Every gate is read from this
# session's evidence; the grant's exact fast-forward check prints "fast-forward ok" before the one push.
set -euo pipefail
cd /home/iamnaym0ri/rora-ps-release22/wt
R=f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9
python3 - <<'PY'
import json,subprocess,os
from pathlib import Path
b=Path('docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-6-application')
J=lambda f: json.loads((b/f).read_text())
assert J('p0/ci.json')['ci']['ok']
for f in ['p0/source-integrity.json','p0/catalog.json','p0/restore-point.json','p0/transport-before.json','apply/verify-43.json','apply/verify-44.json','apply/verify-45.json','deploy/transport-after-api.json','deploy/web-verified.json','web/verification.json','web/l10-verification.json','smoke/transport-final.json','smoke/image-check-after-deploy.json']:
    assert J(f)['pass'],f
for s in ['43','43v','44','45','L10']: assert J(f'apply/apply-{s}.json')['ok'],s
assert all(n['present'] for n in J('apply/apply-43v.json')['notices'])
d=[json.loads(x) for x in (b/'deploy/api-deploy.jsonl').read_text().splitlines()]
assert d[-1]['step']=='PASS' and d[-1]['deploymentId']=='bb003461-1c4b-4507-8c35-89141bb5d0a9' and d[-1]['health']['deployedSha']=='f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9'
fx=J('smoke/fixtures.json'); assert fx['reads'] and fx['image']['reversalVerified']
o=J('smoke/owner-portal.json'); assert o['cloudflareNoticeScreenLoads'] and not o['submitted'], 'owner portal confirmation'
assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()=='f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9'
# The push sends commit R, not the tree; the only tracked local change allowed is docs (the smoke's social-ledger.md lines).
assert all(p.startswith('docs/reports/platform-sweep-2026-10/server/') for p in subprocess.check_output(['git','diff','HEAD','--name-only'],text=True).split())
r=subprocess.run(['ssh-add','-l'],env={**os.environ,'SSH_AUTH_SOCK':'/home/iamnaym0ri/.ssh/rora-agent.sock'},capture_output=True,text=True)
assert r.returncode==0 and 'ED25519' in r.stdout
print('All P0, migration, deploy, web, L10, smoke and SSH gates passed')
PY
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git fetch origin prod-pin server/platform-sweep-226-r
test "$(git rev-parse origin/server/platform-sweep-226-r)" = "$R"
test "$(git rev-parse origin/prod-pin)" = 868614a3c9e0fd38f6a840324501eeb134aa8393 \
  && git merge-base --is-ancestor origin/prod-pin "$R" \
  && echo "fast-forward ok" || { echo "STOP: not the expected fast-forward"; exit 1; }
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git push origin "$R":refs/heads/prod-pin
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git ls-remote origin refs/heads/prod-pin
