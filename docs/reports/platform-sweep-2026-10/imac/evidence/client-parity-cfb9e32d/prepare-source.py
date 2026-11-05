import subprocess,pathlib,json,hashlib
R=pathlib.Path('/Users/josh/Projects/rora-main-b4')
C='cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab'; N='2f5ea072a27f21cf2c1786af13b683bcd01112d2'
A=R/'.b6-builds/platform-sweep-client-parity-cfb9e32d'; S=A/'source';S.mkdir(exist_ok=True)
def git(*args):return subprocess.check_output(['git',*args],cwd=R)
def rows(commit):
 return [x.split(b'\t',1) for x in git('ls-tree','-rz',commit).split(b'\0') if x]
selected=[]
for commit in [C,N]:
 for meta,name in rows(commit):
  p=name.decode(); mode,kind,oid=meta.decode().split()
  if commit==N:
   keep=p.startswith('rora-frontend/ios/')
  else:
   keep=p.startswith(('rora-frontend/','backend-logic/','shared/','scripts/')) and not p.startswith(('rora-frontend/ios/','rora-frontend/android/'))
  if not keep or '/test-codes' in p or '/.env' in p and not p.endswith(('.example','.sample')):continue
  assert kind=='blob' and mode!='120000',p
  selected.append((p,mode,oid))
proc=subprocess.Popen(['git','cat-file','--batch'],cwd=R,stdin=subprocess.PIPE,stdout=subprocess.PIPE)
for p,mode,oid in selected:
 proc.stdin.write((oid+'\n').encode());proc.stdin.flush();header=proc.stdout.readline().split();b=proc.stdout.read(int(header[2]));assert proc.stdout.read(1)==b'\n'
 dest=S/p;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(b)
 if mode=='100755':dest.chmod(0o755)
proc.stdin.close();assert proc.wait()==0
legal=json.loads(git('show',C+':shared/legal/release.json'))
for p,h in legal['sourceBindings'].items():
 b=git('show',C+':'+p);assert hashlib.sha256(b).hexdigest()==h,p
 if not (S/p).exists():
  assert 'parking' not in p.lower()
  (S/p).parent.mkdir(parents=True,exist_ok=True);(S/p).write_bytes(b)
assert legal['activationAllowed'] is False
native=[p for p,_,_ in selected if p.startswith('rora-frontend/ios/')]
assert len(native)==42
for p in native:assert (S/p).read_bytes()==git('show',N+':'+p)
prev=R/'.b6-builds/platform-sweep-client-parity-53483b81/source'
assert (prev/'backend-logic/package-lock.json').read_bytes()==(S/'backend-logic/package-lock.json').read_bytes()
(S/'backend-logic/node_modules').symlink_to((prev/'backend-logic/node_modules').resolve(),target_is_directory=True)
receipt={'client':C,'native':N,'sourceBindings':len(legal['sourceBindings']),'allMatch':True,'activationAllowed':False,'nativeFiles':len(native),'nativeExact':True,'snapshotFiles':len(selected),'frontendLockSha256':hashlib.sha256((S/'rora-frontend/package-lock.json').read_bytes()).hexdigest()}
(R/'docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-cfb9e32d/composition-identity.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps(receipt))
