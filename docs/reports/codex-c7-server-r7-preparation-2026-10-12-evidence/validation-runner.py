import os,pathlib,json,subprocess,datetime,time,signal,hashlib,re
root=pathlib.Path('/home/iamnaym0ri/projects/rora-c7-r7'); front=root/'rora-frontend'
ev=root/'docs/reports/codex-c7-server-r7-preparation-2026-10-12-evidence'; ev.mkdir(exist_ok=True)
node='/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node'
env={'PATH':str(pathlib.Path(node).parent)+':/usr/local/bin:/usr/bin:/bin','HOME':os.environ['HOME'],'LANG':'C.UTF-8','CI':'1','NO_COLOR':'1','NODE_OPTIONS':'--max-old-space-size=3072','GOMAXPROCS':'2','UV_THREADPOOL_SIZE':'2'}
env.update({'RORA_RELEASE_CHANNEL':'release','RORA_APP_ID':'com.rorasocial.app','RORA_APP_NAME':'Rora','RORA_APP_VERSION':'1.0.0','RORA_APP_BUILD':'2','RORA_LINK_HOST':'app.rorasocial.com','VITE_BACKEND_URL':'https://api.rorasocial.com','VITE_API_BASE_URL':'https://api.rorasocial.com','VITE_MOBILE_SITE_ORIGIN':'https://rorasocial.com'})
def git(*args):return subprocess.check_output(['git',*args],cwd=root,text=True).strip()
def write(name,data):(ev/name).write_text(json.dumps(data,indent=2)+'\n')
def utc():return datetime.datetime.now(datetime.timezone.utc).isoformat()
cpus=sorted(os.sched_getaffinity(0))[:2];os.sched_setaffinity(0,cpus)
assert not [p for folder in [root,front] for p in folder.glob('.env*') if not p.name.endswith(('.example','.sample'))]
link=front/'node_modules'
if not link.exists():link.symlink_to('/home/iamnaym0ri/projects/rora-c6-integration/rora-frontend/node_modules')
tree=git('write-tree'); f_tree=git('rev-parse',tree+':rora-frontend')
state={'started_at_utc':utc(),'status':'RUNNING','tested_root_tree':tree,'tested_frontend_tree':f_tree,'source_C':'b4ebb0e42bbcc9f11955b65dedf21989d805a4e6','node':subprocess.check_output([node,'--version'],text=True).strip(),'limits':{'serial':True,'max_process_groups':1,'cpus':cpus,'heap_mb':3072,'GOMAXPROCS':2,'UV_THREADPOOL_SIZE':2},'environment':{'allowlisted':True,'env_files_loaded':False,'private_credentials_loaded':False,'public_build_profile':{k:v for k,v in env.items() if k.startswith(('RORA_','VITE_'))},'native_artifact_created':False,'profile_build_number_is_bundle_check_only':True},'checks':[]}
write('execution.json',state)
def run(name,args,timeout,cwd=front):
 start=utc();t=time.monotonic();log=ev/(name+'.log')
 print('START '+name,flush=True)
 with log.open('w') as out:
  proc=subprocess.Popen(args,cwd=cwd,env=env,stdout=out,stderr=subprocess.STDOUT,start_new_session=True)
  try:rc=proc.wait(timeout=timeout);timed=False
  except subprocess.TimeoutExpired:
   os.killpg(proc.pid,signal.SIGTERM)
   try:proc.wait(timeout=5)
   except subprocess.TimeoutExpired:os.killpg(proc.pid,signal.SIGKILL);proc.wait()
   rc=proc.returncode;timed=True
 row={'name':name,'command':args,'cwd':str(cwd),'started_at_utc':start,'finished_at_utc':utc(),'elapsed_seconds':round(time.monotonic()-t,3),'timeout_seconds':timeout,'exit_code':rc,'timed_out':timed,'status':'PASS' if rc==0 and not timed else 'INCOMPLETE_TIMEOUT' if timed else 'FAIL','log':str(log.relative_to(root))}
 state['checks'].append(row);write('execution.json',state);print('END '+name+' '+row['status'],flush=True)
 if rc or timed:state['status']=row['status'];write('execution.json',state);raise SystemExit(1)
run('return-integration-contracts',[node,'--test','--test-concurrency=1','src/main/contracts/conversationReturn.test.mjs','src/main/contracts/lookIntoReturnRefresh.test.mjs'],60)
run('focused-lint',[node,'node_modules/eslint/bin/eslint.js','src/main/messages/MessagesSection.jsx','src/main/messages/lib/conversationMemory.js','src/main/contracts/conversationReturn.test.mjs','src/main/contracts/lookIntoReturnRefresh.test.mjs'],60)
run('legal-artifact',[node,'--input-type=module','-e',"import {assertLegalArtifactIntegrity} from '../shared/legal/releaseGuard.mjs'; const r=assertLegalArtifactIntegrity(); process.stdout.write(JSON.stringify({bindings:Object.keys(r.sourceBindings).length,activationAllowed:r.activationAllowed})+'\\n');"],30)
run('web-build',[node,'node_modules/vite/bin/vite.js','build'],420)
run('web-private-data-guard',[node,'scripts/assertPrivateDataPlaneBundle.mjs'],30)
run('mobile-build',[node,'node_modules/vite/bin/vite.js','build','--config','vite.mobile.config.mjs','--mode','native-trial'],420)
run('mobile-start-screen',[node,'--input-type=module','-e',"import {readFile,writeFile} from 'node:fs/promises'; import {withStartScreen} from './scripts/mobile/startScreen.mjs'; const p='dist-mobile/index.html'; await writeFile(p,withStartScreen(await readFile(p,'utf8')));"],30)
guard=front/'.cache/mobile-bundle-guard';guard.mkdir(parents=True,exist_ok=True)
(guard/'dist').symlink_to(front/'dist-mobile')
run('mobile-private-data-guard',[node,str(front/'scripts/assertPrivateDataPlaneBundle.mjs')],30,cwd=guard)
web=(front/'dist/index.html').read_text();mobile=(front/'dist-mobile/index.html').read_text()
def viewport(s):return re.search(r'<meta[^>]+name="viewport"[^>]+>',s).group(0)
assert 'user-scalable=no' not in viewport(web)
for p in ['minimum-scale=1.0','maximum-scale=1.0','user-scalable=no','viewport-fit=cover']:assert p in viewport(mobile),p
bundles={}
for folder in ['dist','dist-mobile']:
 files=[]
 for p in sorted((front/folder).rglob('*')):
  if p.is_file():
   data=p.read_bytes();files.append({'path':p.relative_to(front/folder).as_posix(),'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
 write(folder+'-manifest.json',{'files':files,'count':len(files),'total_bytes':sum(x['bytes'] for x in files),'scope':'Server validation bundle only; platform agents must build and verify their own artifacts from exact R.'})
 bundles[folder]={'count':len(files),'bytes':sum(x['bytes'] for x in files),'manifest':str((ev/(folder+'-manifest.json')).relative_to(root))}
write('bundle-inspection.json',{'status':'PASS','web_viewport':viewport(web),'mobile_viewport':viewport(mobile),'only_mobile_fixed_zoom_viewport':True,'mobile_start_screen_applied':True,'artifacts':bundles,'artifact_hashes_not_platform_install_proof':True,'native_compilation_or_device_tests_performed':False})
assert git('write-tree')==tree
state.update(status='PASS_PREPARED_SOURCE_REVIEW_PENDING',finished_at_utc=utc(),tested_tree_unchanged=True,bundle_inspection='bundle-inspection.json',prebuild_disposition='Unchanged command-panel/backend prebuild evidence carried from R5 and prior accepted scope; direct Vite + stock start-screen and private-data guard steps executed serially; no duplicate backend suite.')
write('execution.json',state);print('VALIDATION PASS',flush=True)
