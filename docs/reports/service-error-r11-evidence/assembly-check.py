import hashlib, json, os, subprocess
from pathlib import Path
from datetime import datetime, timezone

repo=Path('/home/iamnaym0ri/projects/rora-feed-batch2')
directory=Path('/tmp/rora-service-error-c711')
base='dd664ec27a4dd486da5d1f35e659c9f4c3657225'
server_parent='7e4d7a28c679ec5f8380f912e852310efca22b0d'
client='711d83d3468af38cde853708e17850172d9eaeef'
review_sha='389ea4654f30b348e6ce46d64cc6cbda55cdcc02'
review=json.loads((directory/'review-verification.json').read_text())
assert review['source']==client and review['disposition']=='PASS'
assert all(review['findings'][key]=='PASS' for key in ['IR-SVC-01','IR-SVC-02','IR-SVC-03'])
env={**os.environ,'GIT_INDEX_FILE':str(directory/'cleared-combined.index')}
def git(*args,input=None):
    return subprocess.check_output(['git',*args],cwd=repo,env=env,input=input)

# Fresh R10 server tree; neither rejected preparation nor historical client backend is imported.
git('read-tree',base)
for row in json.loads((directory/'complete-frontend-delta.json').read_text()):
    raw=git('cat-file','blob',row['blob'])
    assert hashlib.sha256(raw).hexdigest()==row['sha256'],row['path']
    git('update-index','--add','--cacheinfo','100644',row['blob'],row['path'])

# Preserve the current server records while excluding its separate undeployed admin executable bytes.
doc_rows=git('diff','--name-status','-z',base,server_parent,'--','docs').decode().split('\0')
for i in range(0,len(doc_rows)-1,2):
    status,path=doc_rows[i:i+2]
    assert path.startswith('docs/') and status in ['A','M','D'],(status,path)
    if status=='D':git('update-index','--force-remove',path)
    else:
        entry=git('ls-tree',server_parent,'--',path).decode().split()
        assert entry[1]=='blob'
        git('update-index','--add','--cacheinfo',entry[0],entry[2],path)
for name in ['review-report.md','review-handoff.md','review-verification.json']:
    raw=(directory/name).read_bytes()
    sha=git('hash-object','-t','blob','-w','--stdin',input=raw).decode().strip()
    git('update-index','--add','--cacheinfo','100644',sha,'docs/reports/service-error-r11-evidence/'+name)

manifest=json.loads((directory/'merged-release.json').read_text())
prior=json.loads(git('show',base+':shared/legal/release.json'))
assert len(manifest['sourceBindings'])==306 and manifest['activationAllowed'] is False
changed=[path for path in prior['sourceBindings'] if prior['sourceBindings'][path]!=manifest['sourceBindings'][path]]
assert set(changed)==set(json.loads((directory/'source-integrity.json').read_text())['frontendBindingPaths'])
for path,digest in manifest['sourceBindings'].items():
    assert hashlib.sha256(git('show',':'+path)).hexdigest()==digest,path
for key in prior:
    if key!='sourceBindings':assert manifest[key]==prior[key],key
raw=(directory/'merged-release.json').read_bytes()
legal_blob=git('hash-object','-t','blob','-w','--stdin',input=raw).decode().strip()
git('update-index','--cacheinfo','100644',legal_blob,'shared/legal/release.json')
tree=git('write-tree').decode().strip()
at=lambda ref,path:git('rev-parse',ref+':'+path).decode().strip()
assert at(tree,'rora-frontend')==review['frontend']=='38442242462792024c7bb8e670c8ff9c7df1c4f0'
assert at(tree,'backend-logic')=='9c70636bf7c0d085f64228a4f7fd88644d1546a1'
assert at(tree,'rora-admin-portal')==at(base,'rora-admin-portal')=='f80fcfd4092df847dc4043d3b407140672392b72'
assert tree!='163bb0610bbd12af96ba352ac6cc2ddb9db323b8'
root_names=git('ls-tree','--name-only',base).decode().splitlines()
for path in root_names:
    if path not in ['docs','rora-frontend','shared']:assert at(tree,path)==at(base,path),path
assert set(git('diff','--name-only',base,tree,'--','shared').decode().splitlines())=={'shared/legal/release.json'}
protected=['package.json','package-lock.json','vercel.json','capacitor.config.ts']
for path in protected:assert at(tree,'rora-frontend/'+path)==at(base,'rora-frontend/'+path)
count=len(git('ls-tree','-r','--name-only',tree).decode().splitlines())
out={
 'state':'ASSEMBLED_MATCHING_REVIEW_PASS_PENDING_COMMIT_AND_PLATFORM_HANDOFF',
 'recordedAt':datetime.now(timezone.utc).isoformat(), 'revision':11,
 'client':client,'clientReview':review_sha,'clientReviewDisposition':'PASS',
 'clientPublication':'e4df51ad346f7fc8a560296c3713952d90e2ee35',
 'clientRoot':review['root'],'serverTreeBase':base,'sourceParents':[server_parent,client],
 'root':tree,'frontend':at(tree,'rora-frontend'),'backend':at(tree,'backend-logic'),
 'shared':at(tree,'shared'),'docs':at(tree,'docs'),'admin':at(tree,'rora-admin-portal'),
 'backendSource':'d075861bf4a0d3281db2665fad7e68f73e6e1e84',
 'backendReview':'82cd6e07a3cfe49e119de239a13a9dd19546cc76',
 'legalBlob':legal_blob,'legalBindingsVerified':306,'activationAllowed':False,
 'frontendBindingPaths':changed,'backendBindingsPreserved':True,
 'nativeExactToReviewedClient':True,'protectedRootPathsUnchanged':True,
 'frontendDependenciesAndDeploymentSettingsUnchanged':True,
 'completeTrackedFileCount':count,'rejectedPreparedTreeUsed':False,
 'clientOlderBackendExcluded':True,'adminRepairExcluded':True,
 'apiRolloutNeeded':False,'providerCalls':False,'productionMutation':False,
 'runtimeSuitesRepeated':False,'automaticDeploymentSettingsChanged':False,
 'websiteChanged':False,'installedBothDevices':False,
 'evidence':'Exact client/source/native review and targeted tests carried; this run checks combined bytes and bindings only'
}
(directory/'assembly.json').write_text(json.dumps(out,indent=2)+'\n')
(directory/'assembly-publication.json').write_text(json.dumps({'baseTree':git('rev-parse',base+'^{tree}').decode().strip(),'expectedTree':tree,'parent':server_parent,'clientParent':client,'entries':[{'path':'rora-frontend','mode':'040000','type':'tree','sha':out['frontend']},{'path':'docs','mode':'040000','type':'tree','sha':at(server_parent,'docs')},{'path':'shared/legal/release.json','mode':'100644','type':'blob','content':raw.decode()}]+[{'path':'docs/reports/service-error-r11-evidence/'+name,'mode':'100644','type':'blob','content':(directory/name).read_text()} for name in ['review-report.md','review-handoff.md','review-verification.json']]}))
print(json.dumps(out,indent=2))
