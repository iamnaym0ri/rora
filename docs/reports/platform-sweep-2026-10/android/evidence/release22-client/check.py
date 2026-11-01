from pathlib import Path
import os,subprocess,json
root=Path.cwd();out=root/'output/release22-client-a1';work=out/'source';tool=root/'output/ps-release-ci-a1/toolchain/node_modules';node=tool/'node-win-x64/bin/node.exe';npm=tool/'npm/bin/npm-cli.js'
env=dict(os.environ);env['PATH']=str(node.parent)+os.pathsep+env['PATH'];env['npm_config_script_shell']='C:/Program Files/Git/bin/bash.exe'
env.update(VITE_RORA_REALTIME='1',VITE_BACKEND_URL='https://api.test.rora.invalid',VITE_SUPABASE_URL='https://bundle-leak-test.supabase.co',VITE_SUPABASE_ANON_KEY='ci-bundle-anon-key-must-not-ship')
steps=[]
def run(name,args):
 with (out/(name+'.log')).open('w',encoding='utf-8') as log:r=subprocess.run([str(node),*args],cwd=work,env=env,stdout=log,stderr=subprocess.STDOUT)
 step={'name':name,'exitCode':r.returncode,'command':'node '+' '.join(str(a) for a in args)};steps.append(step);(out/'checks.json').write_text(json.dumps(steps,indent=2)+'\n');print(json.dumps(step),flush=True)
patterns=['rora-frontend/src/platform/reliable*.test.mjs','rora-frontend/src/platform/room*.test.mjs','rora-frontend/src/platform/multipartDeadline.test.mjs','rora-frontend/src/platform/messageUploadRequest.test.mjs','rora-frontend/src/main/contracts/*Attachment*.test.mjs','rora-frontend/src/main/messages/lib/admission*.test.mjs','rora-frontend/src/main/messages/lib/nativeDmAdmissionRetry.test.mjs','rora-frontend/src/main/messages/lib/sendQueues.test.mjs','rora-frontend/src/blocks/features/channel-hub/runtime/send/__tests__/*.mjs','rora-frontend/src/pages/legal/CurrentPolicy.test.mjs','rora-frontend/src/pages/legal/UpcomingPolicy.test.mjs','rora-frontend/tests/contracts/cs6NativePostProjection.test.mjs']
files=sorted({str(p.relative_to(work)).replace('\\','/') for pattern in patterns for p in work.glob(pattern)})
run('focused',['--test',*files])
run('pipeline',['backend-logic/tests/pipelineReconstructionPhase4.contract.mjs'])
run('cp05',['--test','rora-frontend/tests/contracts/verseCommandPanel.cp05-recovery.test.mjs'])
run('phase6',['backend-logic/tests/commandPanelPhase6.contract.mjs'])
run('lint',[str(npm),'--prefix','rora-frontend','run','-s','lint'])
