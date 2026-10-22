from pathlib import Path
import subprocess,json,hashlib,shutil
r=next(p for p in Path(__file__).resolve().parents if (p/'.git').exists());e=Path(__file__).resolve().parent
head='0381fde8db8534ce417b7d6440653c08803c6242';base='ad661a16398d68ed4161e6e840d2ce7a45274da5';client='1a41e69613a1d44c3db769445d5ff09d554f3991'
snapshot=r/'.b6-builds/server-review-0381fde8'
def git(*args):return subprocess.check_output(['git',*args],cwd=r)
def data(p,ref=head):return git('show',f'{ref}:{p}')
sha=lambda b:hashlib.sha256(b).hexdigest()
counts={}
for ref,paths in [(head,['backend-logic','shared','scripts','package.json','package-lock.json']), (client,['rora-frontend/src','rora-frontend/scripts','rora-frontend/package.json','rora-frontend/package-lock.json'])]:
 n=0
 for rec in git('ls-tree','-r','-z',ref,*paths).split(b'\0'):
  if not rec:continue
  meta,p=rec.split(b'\t',1);mode,kind,oid=meta.decode().split();assert kind=='blob' and mode!='120000'
  raw=(snapshot/p.decode()).read_bytes();assert hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()==oid,p;n+=1
 counts[ref]=n
old=json.loads(data('shared/legal/release.json',base));new=json.loads(data('shared/legal/release.json'))
assert new['activationAllowed'] is False
assert all(new[k]==old[k] for k in old if k!='sourceBindings')
bindings=[p for p in new['sourceBindings'] if old['sourceBindings'].get(p)!=new['sourceBindings'][p]]
paths=list(new['sourceBindings']);raw=subprocess.run(['git','cat-file','--batch'],cwd=r,input=''.join(f'{head}:{p}\n' for p in paths).encode(),stdout=subprocess.PIPE,check=True).stdout
pos=0
for p in paths:
 end=raw.index(b'\n',pos);oid,kind,n=raw[pos:end].decode().split();assert kind=='blob';pos=end+1
 content=raw[pos:pos+int(n)];pos+=int(n)+1;assert sha(content)==new['sourceBindings'][p],p
unchanged={}
for p in ['rora-frontend','rora-admin-portal','backend-logic/scripts/sql','backend-logic/middlewares','backend-logic/roraArch/reliability','backend-logic/verseArch/audience','backend-logic/shared/stagedMediaUpload.js','backend-logic/package-lock.json','backend-logic/tests/fixtures/verseB6LiveChannelAuthority.json']:
 a=git('rev-parse',f'{base}:{p}').decode().strip();b=git('rev-parse',f'{head}:{p}').decode().strip();assert a==b,p;unchanged[p]=b
receipt=json.loads(data('docs/reports/verse-batch6/server/evidence/set21-track-a-deletion-pgproof.json'));assert len(receipt['cells'])==7
(e/'received-pgproof.json').write_text(json.dumps(receipt,indent=2)+'\n')
p='backend-logic/scripts/sql/'+receipt['migrationRunVerbatim']['file'];assert sha(data(p))==receipt['migrationRunVerbatim']['sha256']
live=json.loads(data('backend-logic/tests/fixtures/verseB6LiveChannelAuthority.json'))['functions'][receipt['livePurge']['signature']]
definition=live['definition'];assert hashlib.md5(definition.encode()).hexdigest()==live['md5']==receipt['livePurge']['md5']
a=definition.index(' FOR e IN SELECT value FROM jsonb_array_elements(p_manifest)');b=definition.index(' END LOOP;',a)+len(' END LOOP;');loop=definition[a:b]
assert sha(loop.encode())==receipt['livePurge']['loopSha256']
(e/'purge-manifest-loop.sql.txt').write_text(loop+'\n')
proof=data('backend-logic/tests/verseB6TrackADeletion.pgproof.mjs').decode()
for required in ['await db.query(migration)','await c.query("ROLLBACK")','db.stop()','SET ROLE service_role','assert.deepEqual(await effective(), live0)','assert.deepEqual(await grantRows(), untouched)']:assert required in proof,required
index=data('docs/reports/verse-batch6/index.md').decode();release={}
for filename in ['VERSE_B6_2026-10-21_channel_access_grants.sql','VERSE_B6_2026-10-21_channel_access_grants.rollback.sql','VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql','VERSE_B6_2026-10-21_verse_report_open_uniqueness.rollback.sql']:
 p='backend-logic/scripts/sql/'+filename;h=sha(data(p));assert h in index;release[p]=h
assert '9772ff20bb95261259ab035613c2f616' in index
result={'reviewed':head,'base':base,'snapshotBlobsVerified':counts,'legalBindingsVerified':len(paths),'legalBindingsChanged':bindings,'activationAllowed':False,'unchangedObjects':unchanged,'releaseSqlSha256':release,'pgProof':{'serverReceiptCells':7,'capturedPurgeMd5':live['md5'],'loopSha256':sha(loop.encode()),'scope':'captured manifest loop + synthetic account/Verse cascade; not entire live purge lifecycle','executionAttribution':'server disposable PostgreSQL17.11; source, hashes and classifications independently inspected on iMac, not re-executed','dockerAvailable':bool(shutil.which('docker')),'postgresAvailable':bool(shutil.which('postgres'))},'productionAccess':False}
(e/'integrity-and-release.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2))
