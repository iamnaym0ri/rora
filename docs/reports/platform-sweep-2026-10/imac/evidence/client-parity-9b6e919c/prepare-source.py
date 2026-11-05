import subprocess,pathlib,json,hashlib
R=pathlib.Path('/Users/josh/Projects/rora-main-b4');C='9b6e919c8eaa68512aacb5051bcf8b9d3d942e00';N='35b27392b4df3f7147fbccf2111988492968991c'
A=R/'.b6-builds/platform-sweep-client-parity-9b6e919c';S=A/'source';S.mkdir(exist_ok=True);E=pathlib.Path(__file__).resolve().parent
def git(*args):return subprocess.check_output(['git',*args],cwd=R)
selected=[]
for row in git('ls-tree','-rz',C).split(b'\0'):
 if not row:continue
 meta,name=row.split(b'\t',1);p=name.decode();mode,kind,oid=meta.decode().split()
 if not p.startswith(('rora-frontend/','backend-logic/','shared/','scripts/')) or p.startswith('rora-frontend/android/'):continue
 if '/test-codes' in p or '/.env' in p and not p.endswith(('.example','.sample')):continue
 assert kind=='blob' and mode!='120000' and not p.startswith('docs/parking'),p
 selected.append((p,mode,oid))
proc=subprocess.Popen(['git','cat-file','--batch'],cwd=R,stdin=subprocess.PIPE,stdout=subprocess.PIPE)
for p,mode,oid in selected:
 proc.stdin.write((oid+'\n').encode());proc.stdin.flush();head=proc.stdout.readline().split();b=proc.stdout.read(int(head[2]));assert proc.stdout.read(1)==b'\n'
 dest=S/p;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(b)
 if mode=='100755':dest.chmod(0o755)
proc.stdin.close();assert proc.wait()==0
legal=json.loads(git('show',C+':shared/legal/release.json'))
for p,h in legal['sourceBindings'].items():
 assert not p.startswith('docs/parking');b=git('show',C+':'+p);assert hashlib.sha256(b).hexdigest()==h,p
 if not (S/p).exists():(S/p).parent.mkdir(parents=True,exist_ok=True);(S/p).write_bytes(b)
assert legal['activationAllowed'] is False
native=[p for p,_,_ in selected if p.startswith('rora-frontend/ios/')];assert len(native)==42
for p in native:assert (S/p).read_bytes()==git('show',N+':'+p)
prev=R/'.b6-builds/platform-sweep-client-parity-cfb9e32d/source'
assert (prev/'backend-logic/package-lock.json').read_bytes()==(S/'backend-logic/package-lock.json').read_bytes()
(S/'backend-logic/node_modules').symlink_to((prev/'backend-logic/node_modules').resolve(),target_is_directory=True)
receipt={'client':C,'native':N,'sourceBindings':len(legal['sourceBindings']),'allMatch':True,'activationAllowed':False,'nativeFiles':len(native),'nativeExact':True,'snapshotFiles':len(selected),'frontendLockSha256':hashlib.sha256((S/'rora-frontend/package-lock.json').read_bytes()).hexdigest(),'releaseFrontendTree':git('rev-parse',C+':rora-frontend').decode().strip(),'releaseNativeTree':git('rev-parse',C+':rora-frontend/ios').decode().strip()}
(E/'source-identity.json').write_text(json.dumps(receipt,indent=2)+'\n');print(json.dumps(receipt))
