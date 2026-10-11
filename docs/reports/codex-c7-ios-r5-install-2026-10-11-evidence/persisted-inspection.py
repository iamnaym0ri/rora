from pathlib import Path
import sqlite3,json,hashlib,sys,datetime
root=Path(sys.argv[1]);out=Path(sys.argv[2]);locals=list(root.rglob('localstorage.sqlite3'));matches=[]
for p in locals:
 c=sqlite3.connect('file:'+str(p)+'?mode=ro',uri=True);rows=c.execute('SELECT key,value FROM ItemTable').fetchall();c.close()
 d={k:(v.decode('utf-16-le') if isinstance(v,bytes) else v) for k,v in rows}
 if 'rora.recovery.v1' in d:matches.append(d)
assert len(matches)==1,'Expected one recovery origin, cannot infer safe state'
d=matches[0];raw=d['rora.recovery.v1'];j=json.loads(raw);assert isinstance(j.get('rows'),list)
ids=[]
for p in root.rglob('IndexedDB.sqlite3'):
 c=sqlite3.connect('file:'+str(p)+'?mode=ro',uri=True);values=c.execute('SELECT value FROM Records').fetchall();c.close()
 ids += [v[0] for v in values]
assert len(ids)==1,'Unexpected durable record count; inspect before launch'
assert isinstance(ids[0],bytes) and raw.encode() in ids[0],'Durable serialized record does not contain exact working journal'
summary={'recordedAtUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'copiedFiles':len([p for p in root.rglob('*') if p.is_file()]),'recoveryOrigins':len(matches),'durableRecords':len(ids),'durableSerializedRecordContainsExactWorkingJournal':True,'hashes':{k:hashlib.sha256(d.get(k,'').encode()).hexdigest() for k in ['rora.recovery.v1','rora.push.binding.v1','rora.push.taps.v1','rora.push.installation.v1','rora.push.notificationOwner.v1']},'rows':[{'key':r.get('key'),'account':r.get('account'),'type':r.get('type'),'state':r.get('value',{}).get('state'),'textChars':len(r.get('value',{}).get('text','')),'files':len(r.get('value',{}).get('files',[]))} for r in j['rows']],'pendingActions':sum(r.get('type')=='action' for r in j['rows']),'limit':'Copied SQLite evidence; runtime readonly transaction still needed for live hydration. Raw cookie/storage data stays private.'}
out.write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps({'report':str(out),'pendingActions':summary['pendingActions'],'draftRows':sum(r['type']=='draft' for r in summary['rows'])}))
