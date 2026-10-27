"""Delta review only. Isolated environment; never reads production credentials."""
import json, os, subprocess, sys
from pathlib import Path

E = Path(__file__).resolve().parent
R = E.parents[5]
S = R / '.b6-builds/server review 5f938b1e'
N = '/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node'
env = {k: os.environ[k] for k in ['HOME', 'PATH', 'TMPDIR', 'USER', 'LOGNAME'] if k in os.environ}
env.update(NODE_ENV='test', DOTENV_CONFIG_PATH='/nonexistent/imac-delta-review.env',
           SUPABASE_URL='http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY='imac-disposable-not-real',
           TZ='America/Chicago', PROOF_SESSION_TZ='America/Chicago', UPDATE_CONTRACT_FIXTURES='0',
           LANG='en_US.UTF-8', LC_ALL='en_US.UTF-8')
groups = {
    'published': ['--loader', './tests/helpers/imac-pg-loader.mjs', 'tests/verseB6S2CommandPanelWritesPgProof.mjs'],
    'negative': ['--loader', './tests/helpers/imac-negative-loader.mjs', 'tests/verseB6S2CommandPanelWritesPgProof.mjs'],
    'independent': ['--loader', './tests/helpers/imac-pg-loader.mjs', 'tests/imacFinalChannelConstrainedPgProof.mjs'],
    'legal': ['../scripts/checkLegalRelease.mjs'],
    'freeze': ['tests/commandPanelFreeze.contract.mjs'],
    'operations': ['tests/commandPanelOperationsContract.mjs'],
}
label = sys.argv[1]
args = groups[label]
with (E / (label + '.txt')).open('w') as out:
    result = subprocess.run([N, *args], cwd=S / 'backend-logic', env=env, stdout=out, stderr=subprocess.STDOUT)
receipt = {'label': label, 'exit': result.returncode, 'args': args}
(E / (label + '-run.json')).write_text(json.dumps(receipt, indent=2) + '\n')
print(json.dumps(receipt), flush=True)
