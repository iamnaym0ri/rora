import os,json,subprocess,hashlib,tempfile,shutil,plistlib,datetime
from pathlib import Path
root=Path('/home/iamnaym0ri/projects/rora-c7-r6');os.chdir(root)
ev=root/'docs/reports/codex-c7-server-r6-candidate-2026-10-12-evidence'
prep=json.loads((root/'docs/reports/codex-c7-server-consolidated-preparation-2026-10-12-evidence/source-comparison.json').read_text())
def git(*args,env=None):return subprocess.check_output(['git',*args],text=True,env=env).strip()
def digest(data):return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
def write(name,x):(ev/name).write_text(json.dumps(x,indent=2)+'\n')
paths=[x['path'] for x in prep['changed_source_and_test_files']]
for row in prep['changed_source_and_test_files']:assert digest((root/row['path']).read_bytes())==row['blob'],row['path']
subprocess.run(['git','add','--',*paths],check=True)
assert git('diff','--cached','--name-only').splitlines()==sorted(paths)
subprocess.run(['git','diff','--cached','--check'],check=True)
tree=git('write-tree');front=git('rev-parse',tree+':rora-frontend')
test='rora-frontend/src/main/contracts/savedSubmissionsLive.test.mjs'
assert git('rev-parse',tree+':'+test)=='f146897039067e6922b3f70bd3dd3a6c90968a70'
# Compute the client frontend independently by replacing just the preserved server test in an isolated index.
idx=Path(git('rev-parse','--git-path','index')).resolve()
with tempfile.TemporaryDirectory(prefix='c7-r6-index-') as td:
 alt=Path(td)/'index';shutil.copyfile(idx,alt);env=dict(os.environ,GIT_INDEX_FILE=str(alt))
 old=git('rev-parse','afe687f6a2f644bf8d8d277c134998f3ec97de11:'+test)
 subprocess.run(['git','update-index','--cacheinfo','100644',old,test],env=env,check=True)
 ct=git('write-tree',env=env);cf=git('rev-parse',ct+':rora-frontend',env=env)
 assert cf=='fe5bcab129f3caa32db150e827924ae405bc930f',cf
 diff=git('diff','--name-only',cf,front).splitlines();assert diff==['src/main/contracts/savedSubmissionsLive.test.mjs'],diff
def top(t):return {x.split('\t')[1]:x.split()[2] for x in git('ls-tree',t).splitlines()}
base=top('HEAD');final=top(tree)
assert set(base)==set(final)
assert [k for k in base if base[k]!=final[k]]==['rora-frontend']
native=git('diff','--name-only','HEAD',tree,'--','rora-frontend/android','rora-frontend/ios').splitlines()
assert native==['rora-frontend/ios/App/App/Info.plist']
oldplist=plistlib.loads(subprocess.check_output(['git','show','HEAD:rora-frontend/ios/App/App/Info.plist']))
newplist=plistlib.loads((root/native[0]).read_bytes());assert newplist.pop('UISupportedInterfaceOrientations~iphone')==['UIInterfaceOrientationPortrait']
assert oldplist==newplist
# Verify every file/symlink in the actual combined index, not only its Git tree metadata.
entries=subprocess.check_output(['git','ls-files','--stage','-z']).split(b'\0');count=0;total=0;normalized=[]
for entry in entries:
 if not entry:continue
 header,rawpath=entry.split(b'\t',1);mode,expected,stage=header.decode().split();assert stage=='0'
 path=root/os.fsdecode(rawpath)
 if mode=='120000':data=os.fsencode(os.readlink(path));actual=digest(data);total+=len(data)
 else:
  assert path.is_file(),str(path)
  size=path.stat().st_size;h=hashlib.sha1(b'blob '+str(size).encode()+b'\0')
  with path.open('rb') as f:
   for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
  actual=h.hexdigest();total+=size
 if actual!=expected:
  # Honor the repository's checkout EOL attributes (notably gradlew.bat).
  canonical=git('hash-object','--path='+os.fsdecode(rawpath),os.fsdecode(rawpath))
  assert canonical==expected,os.fsdecode(rawpath)
  normalized.append(os.fsdecode(rawpath))
 count+=1
review=json.loads((ev/'ios-review.json').read_text());manifest=json.loads((ev/'ios-review-manifest.json').read_text())
assert review['C']==prep['C'] and review['frontend_tree']==cf and review['status']=='PASS_SOURCE_REVIEW'
assert not review['verification']['sourceBlockersFound']
copies={'ios-report.md':review['report'],'ios-review.json':'docs/mobile/product-readiness/c7-2026-10-08/ios-consolidated-repair-review.json','ios-review-checkout-limits.json':review['evidence']+'/source-verification-local.json'}
for name in ['webkit-fullscreen.json','webkit-affected.txt','webkit-lookinto-integration.json','independent-observer.json','android-portrait-independent-review.json','retained-repairs.json']:copies['ios-'+name]=review['evidence']+'/'+name
for local,remote in copies.items():assert hashlib.sha256((ev/local).read_bytes()).hexdigest()==manifest[remote],local
guards={}
for path in ['rora-frontend/vercel.json','rora-landing/vercel.json','rora-waitlist/vercel.json']:
 data=json.loads((root/path).read_text());assert data['git']['deploymentEnabled'] is False;guards[path]=False
write('source-comparison.json',{'status':'PASS','checked_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source_parent':git('rev-parse','HEAD'),'C':prep['C'],'client_root_tree':prep['client_root_tree'],'client_frontend_tree':cf,'combined_root_tree':tree,'combined_frontend_tree':front,'actual_R':None,'changed_from_server_parent':prep['changed_source_and_test_files'],'frontend_difference_from_C':[test],'frontend_runtime_exact_C':True,'non_frontend_top_level_trees_equal_parent':True,'preserved_trees':{k:v for k,v in final.items() if k!='rora-frontend'},'native_changes':native,'plist_only_new_iphone_portrait_key':True,'generic_iPad_and_other_plist_settings_equal':True,'all_other_native_signing_entitlement_origin_keys_unchanged':True,'guards':guards,'automatic_provider_guards':'Carried unchanged verified record; no provider query or change','legal_shared_tree':final['shared'],'Fable_excluded':True,'tracked_checkout_files_hash_verified':count,'tracked_bytes_verified':total,'omitted_tracked_files':[],'complete_combined_checkout':True,'review_files_manifest_verified':len(copies),'review_checkout_not_reused':True})
write('host-assessment.json',{'bounded_single_assessment':True,'mem_available_mb':3947,'load':[0.31689453125,0.150390625,0.11962890625],'disk_free_gb':827.95,'affinity_cpus':8,'adequate_for_serial_2_cpu_3072mb_builds':True})
record=json.loads((ev/'source-comparison.json').read_text());record['checkout_attribute_normalized_files']=normalized;record['verification_note']='Initial raw-byte-only verifier encountered tracked gradlew.bat CRLF checkout; corrected to apply repository clean/EOL attributes. No source change or missing file.';write('source-comparison.json',record)
print(json.dumps({'root':tree,'frontend':front,'exact_client_frontend_reconstructed':cf,'complete_tracked_files':count,'tracked_bytes':total,'review_hashes_verified':len(copies),'attribute_normalized':normalized},indent=2))
