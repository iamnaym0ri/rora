"""Run the bounded source/isolated contract suite against base and review head.
Usage: python3 run-contract-comparison.py MANAGED_ROOT
No production credentials, server start, build, deployment or mutation scripts.
"""
from pathlib import Path
import os, subprocess, json, sys, re
root = Path(sys.argv[1]).resolve()
evidence = Path(__file__).resolve().parent
node = '/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node'
env = os.environ.copy()
env.update(DOTENV_CONFIG_PATH='/nonexistent/b6-review.env', SUPABASE_URL='https://b6-review.invalid',
           SUPABASE_SERVICE_ROLE_KEY='b6-review-not-real', GOOGLE_VISION_API_KEY='b6-review-fake')
scripts = [
 'commandPanelOperationsIsolation.mjs', 'commandPanelOperationsContract.mjs',
 'commandPanelFreeze.contract.mjs', 'commandPanelPhase6.contract.mjs',
 'healthProbes.contract.mjs', 'commandPanelExecution.contract.mjs',
 'readerLayoutSelectionContract.mjs', 'channelHubLayoutSelectionContract.mjs',
 'showcaseLayoutSelectionContract.mjs', 'showcaseCanonicalRuntimeContract.mjs',
 'moderationPlaneHardeningContract.mjs', 'readerShapeContract.mjs',
 'readerShapeContractV2.mjs', 'showcaseShapeContractV2.mjs',
 'designStudioDefaultBindingPolicy.mjs', 'designStudioRegistryAuthorities.mjs',
 'designStudioBindingLifecycle.mjs', 'designStudioApplyConvergence.mjs',
 'designStudioR4HttpContract.mjs', 'designStudioR5Closure.mjs',
 'designStudioR5RuntimeProjection.mjs', 'designStudioPresentationResolver.mjs',
 'designStudioCreativeFreedom.mjs', 'designStudioR4AuthorityApply.mjs',
 'designStudioRegistryIsolation.mjs', 'designStudioProductionIsolation.mjs',
]
results = []
for label, folder in [('base', 'server-review-dec33f21'), ('head', 'server-review-a8c3ee5a')]:
    checkout = root / '.b6-builds' / folder
    for name in scripts:
        log = evidence / f'{label}-{name}.txt'
        with log.open('w') as out:
            run = subprocess.run([node, f'tests/{name}'], cwd=checkout / 'backend-logic', env=env,
                                 stdout=out, stderr=subprocess.STDOUT, timeout=120)
        lines = log.read_text().splitlines()
        summary = [s for s in lines if re.search(r'passed|failed|PASS|FAIL|\b[0-9]+/[0-9]+\b', s, re.I)]
        results.append(dict(tree=label, test=name, exit=run.returncode, summary=summary[-3:]))
        print(label, name, run.returncode, flush=True)
    with (evidence / f'{label}-legal.txt').open('w') as out:
        run = subprocess.run([node, 'scripts/checkLegalRelease.mjs'], cwd=checkout, env=env,
                             stdout=out, stderr=subprocess.STDOUT, timeout=60)
    results.append(dict(tree=label, test='checkLegalRelease', exit=run.returncode))
(evidence / 'contract-comparison.json').write_text(json.dumps(results, indent=2) + '\n')
