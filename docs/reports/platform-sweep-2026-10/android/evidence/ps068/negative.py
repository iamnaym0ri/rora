from pathlib import Path
import subprocess,json
root=Path.cwd();work=root/'output/release222-reader/source';out=root/'output/ps068';node=root/'output/ps-release-ci-a1/toolchain/node_modules/node-win-x64/bin/node.exe'
a=work/'rora-frontend/src/platform/composerStages.js';b=work/'rora-frontend/src/platform/useComposerStages.js'; originals={a:a.read_text(),b:b.read_text()};results=[]
def run(name,pattern):
 r=subprocess.run([str(node),'--test','--test-name-pattern='+pattern,'tests/contracts/composerStageRecovery.test.mjs'],cwd=work/'rora-frontend',stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
 (out/(name+'.log')).write_bytes(r.stdout);result={'name':name,'exitCode':r.returncode,'caught':r.returncode!=0};results.append(result);print(json.dumps(result),flush=True)
 try:assert r.returncode!=0
 finally:
  for p,s in originals.items():p.write_text(s,encoding='utf-8',newline='\n')
try:
 for p in [a,b]:p.write_bytes(subprocess.check_output(['git','show','7dfa382b:'+p.relative_to(work).as_posix()]))
 run('negative-old-head','published frozen|stored frozen|Create then|mixed:|absent:|expired:')
 mutations=[
  ('negative-published',b,'if (stagedMedia.recovered) return await recovered(stagedMedia);','if (stagedMedia.recovered) throw composerRecoveryError();','published frozen'),
  ('negative-stored-new-operation',a,"if (result.state === 'expired') {","if (result.state === 'expired' || result.state === 'stored') {",'stored frozen'),
  ('negative-raced-new-slot',b,"const result = await composerStages.reconcile(account, scope, target).catch(() => ({ state: 'unknown' }));","const result = await composerStages.reconcile(account, scope, target).catch(() => ({ state: 'unknown' })); await composerStages.consumed(account, scope, target, stagedMedia.operationId); await composerStages.select(account, scope, target, selected);",'409 Create then|503 Create then'),
  ('negative-mixed-published',a,"states.length && states.every(value => value === states[0]) ? states[0] : 'unknown'","states.includes('published') ? 'published' : states[0]",'mixed:'),
  ('negative-unknown-expired',a,"if (result.state === 'expired') {","if (result.state === 'expired' || result.state === 'unknown') {",'503:|bare410:|reserved:'),
  ('negative-expired-kept',b,"if (result.state === 'expired') await composerStages.consumed(account, scope, target, result.operationId);","if (result.state === 'expired') setRecovery('expired');",'absent:|expired:'),
  ('negative-source-mismatch',a,'sameAttachmentSource(result.media?.source, item.source)','true','wrong-source:'),
  ('negative-text-only',b,"if (!selected.length) return axios.post(endpoint, form, config);","if (!selected.length) throw composerRecoveryError();",'text-only'),
 ]
 for name,p,old,new,pattern in mutations:
  assert old in originals[p],name;p.write_text(originals[p].replace(old,new,1),encoding='utf-8',newline='\n');run(name,pattern)
finally:
 for p,s in originals.items():p.write_text(s,encoding='utf-8',newline='\n')
 (out/'negative-controls.json').write_text(json.dumps(results,indent=2)+'\n')
