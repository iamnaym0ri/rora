"""Read copied WebKit SQLite files only. Never prints draft/session contents.
Device copy is read-only; private database snapshot stays outside git.
"""
from pathlib import Path
import sqlite3,json,hashlib,datetime,sys
E=Path(__file__).resolve().parent
D=Path(sys.argv[1] if len(sys.argv)>1 else '/Users/josh/Projects/rora-main-b4/.b6-builds/cp02-successor-artifacts/private/webkit-before-restore')
pre=json.loads(Path('/Users/josh/Projects/rora-main-b4/.b6-builds/cp02-successor-artifacts/private/preservation-preinstall.json').read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
found=[]
for p in D.rglob('localstorage.sqlite3'):
 with sqlite3.connect(p.resolve().as_uri()+'?mode=ro',uri=True) as db:
  row=db.execute('select value from ItemTable where key=?',['rora.recovery.v1']).fetchone()
  if not row:continue
  raw=row[0].decode('utf-16-le');journal=json.loads(raw)
  if sha(raw.encode())!=pre['journalHash']:continue
  push={k:sha(v.decode('utf-16-le').encode()) for k,v in db.execute('select key,value from ItemTable where key like "rora.push.%"')}
  assert push==pre['push']
  accounts=sorted(set(r['account'] for r in journal['rows']));assert accounts==[28]
  counts={k:sum(r['type']==typ for r in journal['rows']) for k,typ in [('drafts','draft'),('actions','action'),('mutations','mutation')]};assert counts==pre['counts']
  durable=[]
  for q in p.parent.parent.rglob('IndexedDB.sqlite3'):
   with sqlite3.connect(q.resolve().as_uri()+'?mode=ro',uri=True) as con:
    stores=con.execute('select id from ObjectStoreInfo where name=?',['journal']).fetchall()
    for store in stores:
     blobs=con.execute('select value from Records where objectStoreID=?',store).fetchall()
     for (blob,) in blobs:
      formats=[enc for enc in ['utf-8','utf-16-le'] if raw.encode(enc) in bytes(blob)]
      durable.append({'recordSha256':sha(bytes(blob)),'containsExactWorkingJournal':bool(formats),'matchingEncodings':formats})
  assert any(d['containsExactWorkingJournal'] for d in durable)
  found.append({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'method':'read-only devicectl copy; SQLite mode=ro; hash-only publication','accounts':accounts,'counts':counts,'rows':len(journal['rows']),'journalHash':sha(raw.encode()),'allRowsUnchangedByExactWholeJournal':True,'pushHashes':push,'pushUnchanged':True,'durableRecords':durable,'privateSnapshot':str(D)})
assert len(found)==1
print(json.dumps(found[0],indent=2))
