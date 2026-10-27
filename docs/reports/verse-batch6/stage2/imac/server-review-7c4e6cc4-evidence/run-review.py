"""Read-only source review and isolated disposable proofs. No production env."""
import json,os,subprocess,sys
from pathlib import Path
E=Path(__file__).resolve().parent
R=E.parents[5]
S=R/'.b6-builds/server review 7c4e6cc4'
N='/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node'
env={k:os.environ[k] for k in ['HOME','PATH','TMPDIR','USER','LOGNAME'] if k in os.environ}
env.update(NODE_ENV='test',DOTENV_CONFIG_PATH='/nonexistent/imac-final-review.env',SUPABASE_URL='http://127.0.0.1:9',SUPABASE_SERVICE_ROLE_KEY='imac-disposable-not-real',TZ='America/Chicago',PROOF_SESSION_TZ='America/Chicago',UPDATE_CONTRACT_FIXTURES='0',LANG='en_US.UTF-8',LC_ALL='en_US.UTF-8')
groups={
 'source': [('increment4',['node_modules/vitest/vitest.mjs','run','tests/verseB6S2Increment4.test.mjs','tests/verseB6S2ResourcesAndHealth.test.mjs']),('declarations',['tests/verseB6S2DeclarationDeltaCheck.mjs']),('legal',['../scripts/checkLegalRelease.mjs'])],
 'legal':[('legal',['../scripts/checkLegalRelease.mjs'])],
 'consumer':[('setup',['tests/commandPanelSetupSummary.contract.mjs']),('isolation',['tests/commandPanelOperationsIsolation.mjs']),('operations',['tests/commandPanelOperationsContract.mjs']),('freeze',['tests/commandPanelFreeze.contract.mjs']),('execution',['tests/commandPanelExecution.contract.mjs']),('phase4',['tests/commandPanelPhase4.contract.mjs']),('interpretation',['tests/interpretationLayerContract.mjs'])],
 'pg':[('panel-pg',['--loader','./tests/helpers/imac-pg-loader.mjs','tests/verseB6S2CommandPanelWritesPgProof.mjs']),('resources-pg',['--loader','./tests/helpers/imac-pg-loader.mjs','tests/verseB6S2ResourceIntegrityPgProof.mjs'])],
 'item14':[('item14',['tests/verseB6S2Item14RefreshPgProof.mjs'])],
 'independent-constrained':[('independent-constrained',['--loader','./tests/helpers/imac-pg-loader.mjs','tests/imacFinalChannelConstrainedPgProof.mjs'])],
 'independent':[('independent-pg',['--loader','./tests/helpers/imac-pg-loader.mjs','tests/imacFinalChannelFieldsPgProof.mjs'])],
}
results=[]
for label,args in groups[sys.argv[1]]:
 if label=='item14': env.update(GIT_DIR=str(R/'.git'),GIT_WORK_TREE=str(S))
 with (E/(label+'.txt')).open('w') as out: result=subprocess.run([N,*args],cwd=S/'backend-logic',env=env,stdout=out,stderr=subprocess.STDOUT)
 item={'label':label,'exit':result.returncode,'args':args};results.append(item)
 (E/(sys.argv[1]+'-runs.json')).write_text(json.dumps(results,indent=2)+'\n')
 print(json.dumps(item),flush=True)
