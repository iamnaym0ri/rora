from pathlib import Path
import subprocess,json,hashlib
r=Path(__file__).resolve().parents[6];e=Path(__file__).resolve().parent;s=r/'.b6-builds/server review e0854ff5'
def blob(c,p):return subprocess.check_output(['git','show',c+':'+p],cwd=r)
def walk(a,b,p=''):
 if a==b:return []
 if isinstance(a,dict) and isinstance(b,dict):
  return sum([walk(a.get(k),b.get(k),p+'/'+k) for k in sorted(set(a)|set(b))],[])
 if isinstance(a,list) and isinstance(b,list) and len(a)==len(b) and all(isinstance(x,dict) for x in a+b):
  return sum([walk(x,y,p+'/'+str(i)) for i,(x,y) in enumerate(zip(a,b))],[])
 return [{'path':p,'before':a,'after':b}]
legal='shared/legal/release.json';la=json.loads(blob('000327ca',legal));lb=json.loads(blob('e0854ff5',legal));ld=walk(la,lb)
assert len(ld)==3 and all(x['path'].startswith('/sourceBindings/backend-logic/verseArch/resources/') for x in ld)
for x in ld:assert hashlib.sha256(blob('e0854ff5',x['path'].removeprefix('/sourceBindings/'))).hexdigest()==x['after']
assert lb['activationAllowed'] is False
freeze={}
for p in ['backend-logic/tests/commandPanelFreeze/frozen/command-inventory.json','backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json']:
 freeze[p]=walk(json.loads(blob('000327ca',p)),json.loads(blob('e0854ff5',p)))
 assert not any('Line' in x['path'] or 'line'==x['path'].split('/')[-1] for x in freeze[p])
# Verify all archived originals still match their exact source, not only edited files.
checked=0;mismatches=[];archiveTransforms=[]
for c,prefix in [('e0854ff5','backend-logic'),('e0854ff5','shared'),('6992502c','rora-frontend')]:
 for line in subprocess.check_output(['git','ls-tree','-r',c,'--',prefix],cwd=r,text=True).splitlines():
  meta,p=line.split('\t'); mode,typ,oid=meta.split();f=s/p
  if typ!='blob':continue
  data=(str(f.readlink()).encode() if mode=='120000' else f.read_bytes());actual=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest();checked+=1
  if actual!=oid:
   if p=='rora-frontend/android/gradlew.bat' and data.replace(b'\r\n',b'\n')==blob(c,p).replace(b'\r\n',b'\n'): archiveTransforms.append({'path':p,'reason':'git archive EOL conversion; LF-normalized bytes equal'})
   else:mismatches.append(p)
print('archive mismatches',mismatches); assert not mismatches
out={'source':'e0854ff535a69717833ab50153142b5e11b187fe','base':'000327ca7723fc848729078531b5e8db14fc0867','legalDiff':ld,'activationAllowed':False,'frozenDelta':freeze,'snapshotOriginalFilesChecked':checked,'snapshotMismatches':mismatches,'archiveTransforms':archiveTransforms}
(e/'boundary-checks.json').write_text(json.dumps(out,indent=2)+'\n')
print('legal bindings 3 exact; activation false; archive originals',checked,'match; freeze path counts',[(p,len(v)) for p,v in freeze.items()])
