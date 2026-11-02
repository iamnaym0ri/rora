from pathlib import Path
import subprocess,os,json,hashlib
root=Path.cwd(); out=root/'output/release222-reader';work=out/'source';node=root/'output/ps-release-ci-a1/toolchain/node_modules/node-win-x64/bin/node.exe'
env=dict(os.environ); env['PATH']=str(node.parent)+os.pathsep+env['PATH']
module=work/'rora-frontend/src/blocks/features/reader/readerWorkFileStage.js'
version=work/'rora-frontend/src/platform/composerStages.js'
cases=[('unknown-allows-upload',module,"['absent', 'in_flight'].includes(row.state)","['absent', 'in_flight', 'unknown'].includes(row.state)",'src/blocks/features/reader/readerWorkFileStage.test.mjs'),('changed-bytes-replay',module,'if (row.source && !sameAttachmentSource(row.source, source))','if (false)','src/blocks/features/reader/readerWorkFileStage.test.mjs'),('delete-consumed',module,"if (status.state === 'consumed') return status;","if (false) return status;",'src/blocks/features/reader/readerWorkFileStage.test.mjs'),('edit-before-clear',module,"if (status.review !== 'clear') continue;","if (false) continue;",'src/blocks/features/reader/readerWorkFileStage.test.mjs'),('old-composer-contract',version,'composer-stage-2026-11-01.2','composer-stage-2026-11-01.1','src/platform/composerStages.test.mjs')]
results=[]
for name,path,old,new,test in cases:
 original=path.read_bytes(); text=original.decode('utf-8');assert old in text
 try:
  path.write_text(text.replace(old,new,1),encoding='utf-8',newline='\n')
  with (out/(name+'.log')).open('w',encoding='utf-8') as log:r=subprocess.run([str(node),'--test',test],cwd=work/'rora-frontend',env=env,stdout=log,stderr=subprocess.STDOUT)
  log=(out/(name+'.log')).read_text(encoding='utf-8');assert r.returncode!=0 and 'AssertionError' in log and 'ReferenceError' not in log
  results.append({'name':name,'exitCode':r.returncode,'assertionCaught':True})
 finally:path.write_bytes(original)
 assert hashlib.sha256(path.read_bytes()).digest()==hashlib.sha256(original).digest()
(out/'negative-results.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf-8')
print(json.dumps(results))
