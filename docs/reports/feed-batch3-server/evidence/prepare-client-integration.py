import hashlib,json,os,subprocess
from pathlib import Path
from datetime import datetime,timezone
repo=Path('/home/iamnaym0ri/projects/rora-service-error-r11')
out=Path('/tmp/rora-feed-batch3')
base='718d27d625d889d4d29ff77396d7c0a43f892605'
server='79b56524cfd64e52d574a683a9f42fef4a7175e9'
client='73837907e68003afde8a35f847257f97f5404071'
env={**os.environ,'GIT_INDEX_FILE':str(out/'client-integration-preparation.index')}
def git(*args,input=None):return subprocess.check_output(['git',*args],cwd=repo,env=env,input=input)
def at(ref,path):return git('rev-parse',ref+':'+path).decode().strip()
git('read-tree','f785aaa411848208710c93eebf24367713875d3b')
rows=json.loads((out/'client-runtime-delta.json').read_text())
for row in rows:
    assert row['status'] in ['added','modified']
    assert row['path'].startswith('rora-frontend/src/') or row['path']=='shared/legal/release.json'
    if row['path'].startswith('rora-frontend/'):
        git('update-index','--add','--cacheinfo','100644',row['sha'],row['path'])
client_manifest=json.loads(git('cat-file','blob','8e58886656950573ef0042f70ef4862406f6657e'))
baseline=json.loads(git('show',base+':shared/legal/release.json'))
merged=json.loads(git('show',server+':shared/legal/release.json'))
for manifest in [client_manifest,merged]:
    assert manifest.keys()==baseline.keys()
    for k in baseline:
        if k!='sourceBindings':assert manifest[k]==baseline[k],k
    assert manifest['sourceBindings'].keys()==baseline['sourceBindings'].keys()
client_changes=[p for p,h in client_manifest['sourceBindings'].items() if baseline['sourceBindings'][p]!=h]
server_changes=[p for p,h in merged['sourceBindings'].items() if baseline['sourceBindings'][p]!=h]
assert set(client_changes)=={'rora-frontend/src/main/MainShell.jsx','rora-frontend/src/main/sections/FeedSection.jsx'}
assert set(server_changes)=={'backend-logic/roraArch/mainController.js','backend-logic/roraArch/services/mainContentService.js','backend-logic/roraArch/services/messagingService.js'}
assert not(set(client_changes)&set(server_changes))
for p in client_changes:merged['sourceBindings'][p]=client_manifest['sourceBindings'][p]
for p,h in merged['sourceBindings'].items():assert hashlib.sha256(git('show',':'+p)).hexdigest()==h,p
raw=(json.dumps(merged,indent=2)+'\n').encode()
blob=git('hash-object','-w','--stdin',input=raw).decode().strip()
git('update-index','--cacheinfo','100644',blob,'shared/legal/release.json')
tree=git('write-tree').decode().strip()
assert at(tree,'rora-frontend')=='d17f254abfe61d895e896922c04c428c1fe43361'
assert at(tree,'backend-logic')=='42a5b36b0708e8428afd36fa468943a7db7401fe'
for p in git('ls-tree','--name-only',base).decode().splitlines():
    if p not in ['backend-logic','rora-frontend','shared','docs']:assert at(tree,p)==at(base,p),p
assert git('diff','--name-only',base,tree,'--','shared').decode().splitlines()==['shared/legal/release.json']
for p in ['package.json','package-lock.json','vercel.json','capacitor.config.ts','android','ios']:
    assert at(tree,'rora-frontend/'+p)==at(base,'rora-frontend/'+p),p
report={'state':'PREPARATION_ONLY_NOT_CLEARED_OR_INSTALLABLE','preparedAt':datetime.now(timezone.utc).isoformat(),'client':client,'clientPublication':'234118611aa52e105af49c6eec7fa1fe1ce14a61','server':server,'frontend':at(tree,'rora-frontend'),'backend':at(tree,'backend-logic'),'preparedLocalTree':tree,'preparedLegalBlob':blob,'clientBindingPaths':client_changes,'serverBindingPaths':server_changes,'bindingsVerified':len(merged['sourceBindings']),'activationAllowed':False,'olderClientBackendExcluded':True,'nativeDependenciesGuardsAdminWebsitePreserved':True,'matchingReviews':'pending','sqlApplied':False,'productionAuthorization':'not granted','runtimeSuitesRepeated':False,'newCombinedRPublished':False,'phoneOperations':False,'installedBoth':'R11','note':'Isolated index; no shared client implementation edits. Final assembly must consume exact matching reviews and authoritative reports, then verify again only if sources change.'}
(out/'client-integration-preparation.json').write_text(json.dumps(report,indent=2)+'\n')
(out/'merged-client-release.json').write_bytes(raw)
print(json.dumps(report,indent=2))
