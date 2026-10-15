from pathlib import Path
import subprocess,json,hashlib,datetime
root=Path('/Users/josh/Projects/rora-ios-feed3-r12')
s=json.load(open('/tmp/rora-r12-source.json'))
def git(*args,data=None):return subprocess.check_output(['git','-C',str(root),*args],input=data)
assert git('rev-parse','HEAD').decode().strip()==s['base']
assert not git('status','--porcelain','--untracked-files=no').strip()
for f in s['files']:
 p=root/f['filename']
 if f['status']=='removed':p.unlink();continue
 b=Path('/tmp/rora-r12-blobs')/(f['sha']+'.json')
 raw=json.loads(b.read_text())['content'].encode() if b.exists() else git('cat-file','blob',f['sha'])
 assert hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()==f['sha'],f
 p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(raw)
git('add','-f','--',*[f['filename'] for f in s['files']])
tree=git('write-tree').decode().strip();assert tree==s['commit']['tree']['sha'],tree
c=s['commit'];prefix='tree '+tree+'\n'+''.join('parent '+p['sha']+'\n' for p in c['parents']);found=None
for off in [f'{sign}{h:02}{m:02}' for sign in ['-','+'] for h in range(15) for m in [0,15,30,45]]:
 ids=''.join(role+' '+c[role]['name']+' <'+c[role]['email']+'> '+str(int(datetime.datetime.fromisoformat(c[role]['date'].replace('Z','+00:00')).timestamp()))+' '+off+'\n' for role in ['author','committer'])
 for tail in ['', '\n']:
  raw=(prefix+ids+'\n'+c['message']+tail).encode()
  if hashlib.sha1(b'commit '+str(len(raw)).encode()+b'\0'+raw).hexdigest()==s['source']:
   found=raw;git('hash-object','-t','commit','-w','--stdin',data=raw);git('update-ref','HEAD',s['source']);break
 if found:break
assert found
assert not git('status','--porcelain','--untracked-files=no').strip()
result={'R':s['source'],'root':tree,'backend':git('rev-parse','HEAD:backend-logic').decode().strip(),'frontend':git('rev-parse','HEAD:rora-frontend').decode().strip(),'shared':git('rev-parse','HEAD:shared').decode().strip(),'exactCommitBytesVerified':True,'changedFiles':len(s['files']),'worktree':str(root),'trackedFileCount':len(git('ls-files').decode().splitlines())}
Path('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-batch3-r12-install-2026-10-14-evidence/exact-source.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result))
