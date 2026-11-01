from pathlib import Path
import subprocess,os,json,sys
root=Path.cwd();out=root/'output/release222';work=out/'source';tool=root/'output/ps-release-ci-a1/toolchain/node_modules';node=tool/'node-win-x64/bin/node.exe';npm=tool/'npm/bin/npm-cli.js'
env=dict(os.environ);env['PATH']=str(node.parent)+os.pathsep+env['PATH'];env['npm_config_script_shell']='C:/Program Files/Git/bin/bash.exe'
results=[]
def run(name,args,cwd=work,extra=None):
 taskenv={**env,**(extra or {})}
 with (out/(name+'.log')).open('w',encoding='utf-8') as log:result=subprocess.run([str(node),*map(str,args)],cwd=cwd,env=taskenv,stdout=log,stderr=subprocess.STDOUT)
 results.append({'name':name,'exitCode':result.returncode});(out/'checks.json').write_text(json.dumps(results,indent=2)+'\n');print(json.dumps(results[-1]),flush=True)
 return result.returncode
for folder in ['backend-logic','rora-frontend']:
 if run('ci-'+folder,[npm,'ci','--no-audit','--no-fund'],work/folder):sys.exit(1)
files=['tests/contracts/postReviewResponse.test.mjs','tests/contracts/aestheticPostDelete.test.mjs','tests/contracts/cs6NativePostProjection.test.mjs','src/main/contracts/postAdmission.test.mjs','src/main/contracts/editOutcome.test.mjs','src/main/profileLibrary/readLinkedMainPost.test.mjs']
run('focused',['--test',*files],work/'rora-frontend')
run('negative',['--test',*files[:2]],work/'rora-frontend',{'CP_TEST_SOURCE_REF':'9b6e919c8eaa68512aacb5051bcf8b9d3d942e00'})
run('pipeline',['backend-logic/tests/pipelineReconstructionPhase4.contract.mjs'])
run('cp05',['--test','rora-frontend/tests/contracts/verseCommandPanel.cp05-recovery.test.mjs'])
run('phase6',['backend-logic/tests/commandPanelPhase6.contract.mjs'])
run('lint',[npm,'run','-s','lint'],work/'rora-frontend')
run('build',[npm,'run','build'],work/'rora-frontend')
