"""Exact Git staging plus only this worktree's native overlay; no phone action."""
import pathlib,subprocess,json,hashlib,tarfile,io
root=pathlib.Path(__file__).resolve().parents[6]; dest=root/'.b6-builds/platform-sweep-native226/source'; dest.mkdir(exist_ok=True,parents=True)
ref='4f7304b8084ba61b65ca4c234a328036cd9e31c6'
manifest=json.loads(subprocess.check_output(['git','show',ref+':shared/legal/release.json'],cwd=root))
paths=['rora-frontend','shared','scripts','backend-logic/package.json','backend-logic/tests/commandPanelFreeze','backend-logic/tests/commandPanelFreeze.contract.mjs','backend-logic/tests/commandPanelOperationsIsolation.mjs','backend-logic/tests/commandPanelOperationsContract.mjs','backend-logic/verseArch']+list(manifest['sourceBindings'])
assert not any(n.startswith('docs/parking') or '..' in pathlib.PurePosixPath(n).parts for n in paths)
archive=subprocess.check_output(['git','archive',ref,'--',*paths],cwd=root)
with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
    for item in tar.getmembers():
        assert not item.name.startswith('/') and '..' not in pathlib.PurePosixPath(item.name).parts
        assert not item.issym() and not item.islnk()
    tar.extractall(dest)
with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
    files=[{'path':item.name,'sha256':hashlib.sha256(tar.extractfile(item).read()).hexdigest()} for item in tar.getmembers() if item.isfile()]
native=[]
tracked=subprocess.check_output(['git','ls-files','rora-frontend/ios'],cwd=root,text=True).splitlines()
new=['rora-frontend/ios/App/App/'+n+'.swift' for n in ['RoraCallPolicy','RoraCallDevice','RoraMediaCaptureDelegate']]+['rora-frontend/ios/App/Tests/CallDeviceFixtures/main.swift']
for n in sorted(set(tracked+new)):
    p=root/n; data=p.read_bytes(); target=dest/n; target.parent.mkdir(parents=True,exist_ok=True); target.write_bytes(data)
    if n.endswith('.sh'):target.chmod(0o755)
    native.append({'path':n,'sha256':hashlib.sha256(data).hexdigest()})
evidence=pathlib.Path(__file__).resolve().parent
(evidence/'build-inputs.json').write_text(json.dumps({'client':ref,'nativeBase':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'clientFileCount':len(files),'clientManifestSha256':hashlib.sha256(json.dumps(sorted(files,key=lambda x:x['path'])).encode()).hexdigest(),'nativeOverlay':native},indent=2)+'\n')
print('Staged',len(files),'client/support files and',len(native),'native files; no client edits')
