from pathlib import Path
import hashlib,json,subprocess
root=Path('C:/rw/main-b4');out=root/'output/release2-a1';work=out/'source'
spec=json.loads((out/'source.json').read_text());R=spec['release']
tree=subprocess.check_output(['git','ls-tree','-rz',R,'--',*spec['pathRoots']],cwd=root)
rows=[];mismatch=[]
for raw in tree.split(b'\0'):
 if not raw:continue
 head,name=raw.split(b'\t',1);mode,typ,oid=head.decode().split();name=name.decode()
 if typ!='blob':continue
 data=(work/name).read_bytes();actual=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
 rows.append({'path':name,'blob':oid,'match':actual==oid})
 if actual!=oid:mismatch.append(name)
(out/'source-verification.json').write_text(json.dumps({'release':R,'count':len(rows),'mismatches':mismatch,'files':rows},indent=2)+'\n')
print(json.dumps({'release':R,'count':len(rows),'mismatches':mismatch}))
assert not mismatch
