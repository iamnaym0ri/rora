import json,subprocess,pathlib,hashlib,datetime,itertools
repo='/Users/josh/Projects/rora-ios-p8b';j=json.load(open('/tmp/rora-r5-tree.json'));m=json.load(open('/tmp/rora-r5-commit.json'))
def git(*a,**kw):return subprocess.check_output(['git','-C',repo,*a],**kw)
objects={e['sha'] for e in j['tree'] if e['type']=='blob'}
check=git('cat-file','--batch-check=%(objectname) %(objecttype)',input='\n'.join(objects)+'\n',text=True)
assert ' missing' not in check
dirs={'':[]}
for e in j['tree']:
 parent,_,name=e['path'].rpartition('/');dirs.setdefault(parent,[]).append(dict(e,name=name))
 if e['type']=='tree':dirs.setdefault(e['path'],[])
expected={e['path']:e['sha'] for e in j['tree'] if e['type']=='tree'};expected['']=m['tree']['sha']
import zlib,os
common=pathlib.Path(git('rev-parse','--git-common-dir',text=True).strip());common=(pathlib.Path(repo)/common).resolve()
for p,entries in dirs.items():
 entries=sorted(entries,key=lambda e:e['name'].encode()+(b'/' if e['type']=='tree' else b''))
 raw=b''.join((e['mode'].lstrip('0')+' '+e['name']).encode()+b'\0'+bytes.fromhex(e['sha']) for e in entries)
 body=b'tree '+str(len(raw)).encode()+b'\0'+raw;actual=hashlib.sha1(body).hexdigest();assert actual==expected[p],(p,actual,expected[p])
 dest=common/'objects'/actual[:2]/actual[2:]
 if not dest.exists():
  dest.parent.mkdir(exist_ok=True);dest.write_bytes(zlib.compress(body))
zs=['+0000','-0000']+[f'{s}{h:02}{mi:02}' for s in ['+','-'] for h in range(15) for mi in [0,15,30,45]]
for az,cz,nl in itertools.product(zs,zs,['','\n']):
 def ident(k,z):
  p=m[k];ts=int(datetime.datetime.fromisoformat(p['date'].replace('Z','+00:00')).timestamp());return f"{k} {p['name']} <{p['email']}> {ts} {z}\n"
 raw=(f"tree {m['tree']['sha']}\n"+''.join(f"parent {p['sha']}\n" for p in m['parents'])+ident('author',az)+ident('committer',cz)+'\n'+m['message']+nl).encode()
 if hashlib.sha1(b'commit '+str(len(raw)).encode()+b'\0'+raw).hexdigest()==m['sha']:break
else:raise RuntimeError('Commit metadata hash mismatch')
assert git('hash-object','-t','commit','-w','--stdin',input=raw).decode().strip()==m['sha']
print('All blobs and trees verified; exact commit reconstructed:',m['sha'])
git('worktree','add','--detach','/Users/josh/Projects/rora-ios-c7-r5',m['sha'])
print('Isolated exact R checkout complete')
