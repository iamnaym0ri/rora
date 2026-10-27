"""Review-only runner; archived source, local dependencies, no production env."""
import json
import os
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[6]
evidence = Path(__file__).resolve().parent
snapshot = root / '.b6-builds/server review 000327ca'
node = '/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node'
env = os.environ.copy()
env.update(NODE_ENV='test', DOTENV_CONFIG_PATH='/nonexistent/imac-000327ca.env',
           SUPABASE_URL='http://127.0.0.1:9',
           SUPABASE_SERVICE_ROLE_KEY='imac-disposable-not-a-real-key',
           TZ='America/Chicago', PROOF_SESSION_TZ='America/Chicago',
           UPDATE_CONTRACT_FIXTURES='0')
groups = {
    'contracts': [
        ('scanner-space', ['tests/commandPanelFreezeScanner.contract.mjs']),
        ('packs', ['tests/resourcePacksContract.mjs']),
        ('readiness-fixtures', ['node_modules/vitest/vitest.mjs', 'run',
            'tests/verseB6S2Cp05Readiness.test.mjs', 'tests/verseB6S2ContractFixtures.test.mjs']),
        ('cp04-declarations', ['tests/verseB6S2Cp04Declarations.contract.mjs']),
        ('operations-isolation', ['tests/commandPanelOperationsIsolation.mjs']),
        ('operations', ['tests/commandPanelOperationsContract.mjs']),
        ('freeze', ['tests/commandPanelFreeze.contract.mjs']),
        ('phase6', ['tests/commandPanelPhase6.contract.mjs']),
    ],
    'pg': [
        ('panel-writes-pg', ['--loader', './tests/helpers/imac-pg-loader.mjs',
            'tests/verseB6S2CommandPanelWritesPgProof.mjs']),
        ('resources-pg', ['--loader', './tests/helpers/imac-pg-loader.mjs',
            'tests/verseB6S2ResourceIntegrityPgProof.mjs']),
        ('design-visual-pg', ['tests/verseB6S2DesignVisualUploadPgProof.mjs']),
    ],
}
results = []
for label, args in groups[sys.argv[1]]:
    with (evidence / (label + '.txt')).open('w') as out:
        result = subprocess.run([node, *args], cwd=snapshot / 'backend-logic',
            env=env, stdout=out, stderr=subprocess.STDOUT)
    record = dict(label=label, exit=result.returncode, args=args)
    results.append(record)
    (evidence / (sys.argv[1] + '-runs.json')).write_text(json.dumps(results, indent=2) + '\n')
    print(json.dumps(record), flush=True)
