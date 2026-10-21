"""Exact Git/source bindings, bounded delta, and received SQL proof provenance."""
from pathlib import Path
import subprocess,json,hashlib,shutil
r=next(p for p in Path(__file__).resolve().parents if (p/'.git').exists())
e=Path(__file__).resolve().parent
head='c9963f5161304e60a89c52dc2b8de4c6da66cfdc';base='3ea20bb25922dc3d65add57c69979db2ea2953bb'
snapshot=r/'.b6-builds/server-review-c9963f51'
def git(*args):return subprocess.check_output(['git',*args],cwd=r)
def data(path,ref=head):return git('show',f'{ref}:{path}')
sha=lambda raw:hashlib.sha256(raw).hexdigest()
changes=git('diff','--name-only',base,head).decode().splitlines()
product=[p for p in changes if not p.startswith('docs/') and '/tests/' not in p and p!='shared/legal/release.json']
assert product==['backend-logic/roraArch/contracts/accountDeletion.js','backend-logic/shared/mediaErrors.js','backend-logic/shared/stagedMediaUpload.js']
# Mapper executable body unchanged: just its explanatory comment changed.
for marker in ['export const MEDIA_ERROR_STATUS','const INSPECTION_REFUSALS']:
 if marker=='export const MEDIA_ERROR_STATUS':
  get=lambda s:s[s.index(marker):s.index('// VERSE-B6 SR6-06:')]
 else:get=lambda s:s[s.index(marker):]
 assert get(data(product[1]).decode())==get(data(product[1],base).decode())
blobs=0
for rec in git('ls-tree','-r','-z',head,'backend-logic','shared').split(b'\0'):
 if not rec:continue
 metadata,path=rec.split(b'\t',1);mode,kind,blob=metadata.decode().split();assert kind=='blob' and mode!='120000'
 raw=(snapshot/path.decode()).read_bytes()
 assert hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()==blob,path
 blobs+=1
old=json.loads(data('shared/legal/release.json',base));new=json.loads(data('shared/legal/release.json'))
assert new['activationAllowed'] is False
assert all(old[k]==new[k] for k in old if k!='sourceBindings')
bindings=[p for p in new['sourceBindings'] if old['sourceBindings'].get(p)!=new['sourceBindings'][p]]
assert bindings==[product[0],product[2]]
paths=list(new['sourceBindings']);batch=subprocess.run(['git','cat-file','--batch'],cwd=r,input=''.join(f'{head}:{p}\n' for p in paths).encode(),stdout=subprocess.PIPE,check=True).stdout
offset=0
for p in paths:
 end=batch.index(b'\n',offset);oid,kind,length=batch[offset:end].decode().split();assert kind=='blob'
 offset=end+1;raw=batch[offset:offset+int(length)];offset+=int(length)+1
 assert sha(raw)==new['sourceBindings'][p],p
carried={}
for p in ['rora-frontend','rora-admin-portal','backend-logic/scripts/sql','backend-logic/verseArch/verseService.js','backend-logic/verseArch/verseModel.js','backend-logic/roraArch/services','backend-logic/roraArch/mainController.js','backend-logic/middlewares','backend-logic/roraArch/reliability','backend-logic/roraArch/models','backend-logic/verseArch/audience']:
 a=git('rev-parse',f'{base}:{p}').decode().strip();b=git('rev-parse',f'{head}:{p}').decode().strip();assert a==b,p;carried[p]=b
for p in ['package-lock.json','backend-logic/package-lock.json']:
 assert data(p)==data(p,base)
 assert data(p)==data(p,'a8c3ee5a7')
receipt=json.loads((e/'received-pgproof.json').read_text());assert len(receipt['cells'])==6
migration='backend-logic/scripts/sql/'+receipt['migrationRunVerbatim']['file']
assert sha(data(migration))==receipt['migrationRunVerbatim']['sha256']
live=json.loads(data('backend-logic/tests/fixtures/verseB6LiveChannelAuthority.json'))['functions'][receipt['livePurge']['signature']]
definition=live['definition'];assert hashlib.md5(definition.encode()).hexdigest()==live['md5']==receipt['livePurge']['md5']
start=definition.index(' FOR e IN SELECT value FROM jsonb_array_elements(p_manifest)');end=definition.index(' END LOOP;',start)+len(' END LOOP;')
loop=definition[start:end];assert sha(loop.encode())==receipt['livePurge']['loopSha256']
assert "'UPDATE public.%I SET %I=NULL WHERE %I=$1'" in loop
(e/'purge-manifest-loop.sql.txt').write_text(loop+'\n')
proof=data('backend-logic/tests/verseB6TrackADeletion.pgproof.mjs').decode()
assert 'await db.query(migration)' in proof and 'await c.query("ROLLBACK")' in proof and 'await db.stop()' in proof
assert 'assert.deepEqual(await effective(), live0)' in proof and 'SET ROLE service_role' in proof
assert 'const entries = flattenManifest().filter((entry) => entry.table === TABLE)' in proof
(e/'pg-proof-scope.json').write_text(json.dumps({'receiptSource':head,'receiptCells':6,'historicalTrackAMigrationSha256':sha(data(migration)),'capturedLivePurgeMd5':live['md5'],'manifestLoopSha256':sha(loop.encode()),'scope':'exact captured manifest loop + synthetic account/Verse cascade; not full live purge lifecycle','localDockerExecutable':shutil.which('docker'),'localPostgresExecutable':shutil.which('postgres'),'executionAttribution':'server disposable PostgreSQL 17.11; source and hashes inspected independently; not re-executed on iMac','newSqlFiles':[]},indent=2)+'\n')
print(json.dumps({'source':head,'base':base,'changedFiles':changes,'productFiles':product,'executableDelta':'one stage error-mapper substitution + one manifest entry; mediaErrors comments only','snapshotBlobsVerified':blobs,'legalBindingsVerified':len(paths),'legalBindingsChanged':bindings,'activationAllowed':False,'unchangedObjects':carried,'dependencyLocksEqualToPriorInstall':True,'migrationProofSha256':sha(data(migration)),'pgReceiptVerified':True},indent=2))
