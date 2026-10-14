"""Read the parked app's existing on-disk journal; never launch or mutate phone storage.
Private copies live only in a uniquely created temporary directory and are removed.
Parser returns historical records too: select manifest-current files and highest
sequence per key including tombstones before deciding whether a row exists.
"""
import datetime, hashlib, json, pathlib, subprocess, sys, tempfile
sys.path.insert(0, 'C:/rw/c7-tools/ccl-chromium-reader')
sys.path.insert(0, 'C:/rw/c7-tools/pythondeps')
from ccl_chromium_reader import ccl_chromium_indexeddb as idb
from ccl_chromium_reader import ccl_chromium_localstorage as ls
from ccl_chromium_reader.storage_formats import ccl_leveldb as level
ADB='C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe'
PKG='com.rorasocial.app'
outpath=pathlib.Path(sys.argv[1]); assert not outpath.exists()
def adb(*args, required=True):
    p=subprocess.run([ADB,'-s','R5GL54K932P',*args],capture_output=True,timeout=20)
    if required and p.returncode: raise RuntimeError('ADB read failed')
    return p.stdout
def parked():
    focus=adb('shell','dumpsys','window').decode()
    return any('mCurrentFocus=' in line and 'com.sec.android.app.launcher' in line for line in focus.splitlines())
def sha(x): return hashlib.sha256(x if isinstance(x,bytes) else x.encode()).hexdigest()
def compact(x): return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def summarize(raw):
    data=json.loads(raw); rows=data['rows']
    return dict(format=data['v'],rows=len(rows),draftRows=sum(r['type']=='draft' for r in rows),actionRows=sum(r['type']!='draft' for r in rows),rawSha256=sha(raw),rowMetadata=[dict(account=r['account'],type=r['type'],keySha256=sha(r['key']),valueSha256=sha(compact(r['value']))) for r in rows])
out=dict(atUtc=datetime.datetime.now(datetime.timezone.utc).isoformat(),method='parked background app, read-only native file copies; whole-copy reread; manifest-current LevelDB files; highest sequence including deletions; live inspection still required',parserSource='https://github.com/cclgroupltd/ccl_chromium_reader',parserSha=subprocess.check_output(['git','-C','C:/rw/c7-tools/ccl-chromium-reader','rev-parse','HEAD'],text=True).strip(),files={})
try:
    assert parked(), 'App must remain parked on Home'
    original_pid=adb('shell','pidof',PKG).strip()
    with tempfile.TemporaryDirectory(prefix='rora-r10-private-') as temporary:
        root=pathlib.Path(temporary).resolve(); assert root.parent==pathlib.Path(tempfile.gettempdir()).resolve()
        def copydb(remote,name):
            target=root/name; target.mkdir()
            names=adb('shell',f"run-as {PKG} ls '{remote}'").decode().splitlines()
            for filename in names:
                assert '/' not in filename and '\\' not in filename
                data=adb('exec-out',f"run-as {PKG} cat '{remote}/{filename}'")
                (target/filename).write_bytes(data)
                # Per-file repeat plus whole-copy reread detect concurrent file changes.
                assert data==adb('exec-out',f"run-as {PKG} cat '{remote}/{filename}'")
                out['files'][name+'/'+filename]=dict(bytes=len(data),sha256=sha(data))
            assert names==adb('shell',f"run-as {PKG} ls '{remote}'").decode().splitlines(), 'Database file set changed'
            for filename in names:
                assert (target/filename).read_bytes()==adb('exec-out',f"run-as {PKG} cat '{remote}/{filename}'"), 'Database changed during whole copy'
            current=(target/'CURRENT').read_text().strip()
            manifest=level.ManifestFile(target/current); tables=set(); log=0; previous=0
            for edit in manifest:
                for deleted in edit.deleted_files: tables.discard(deleted.file_no)
                for new in edit.new_files: tables.add(new.file_no)
                if edit.log_number is not None: log=edit.log_number
                if edit.prev_log_number is not None: previous=edit.prev_log_number
            manifest.close()
            chosen=root/(name+'-current'); chosen.mkdir()
            for f in target.iterdir():
                take=f.name in ['CURRENT',current]
                if f.suffix in ['.ldb','.sst']: take=int(f.stem) in tables
                if f.suffix=='.log': take=int(f.stem)>=log or int(f.stem)==previous
                if take: (chosen/f.name).write_bytes(f.read_bytes())
            return chosen
        ipath=copydb('app_webview/Default/IndexedDB/https_localhost_0.indexeddb.leveldb','indexeddb')
        lpath=copydb('app_webview/Default/Local Storage/leveldb','localstorage')
        with idb.WrappedIndexDB(ipath) as db:
            store=db['rora.recovery.durable.v1']['journal']
            records=list(store.iterate_records(live_only=False)); latest={}
            for row in records:
                key=row.key.raw_key
                if key not in latest or row.ldb_seq_no>latest[key].ldb_seq_no: latest[key]=row
            live=[row for row in latest.values() if row.is_live]
            assert len(live)==1 and live[0].key.value=='current'
            row=live[0]; out['durable']=dict(sequence=row.ldb_seq_no,currentRecordPresent=True,data=summarize(row.value['raw']))
        local=ls.LocalStoreDb(lpath)
        records=list(local.iter_records_for_script_key('https://localhost','rora.recovery.v1',include_deletions=True))
        row=max(records,key=lambda r:r.leveldb_seq_number); assert row.is_live
        out['working']=dict(sequence=row.leveldb_seq_number,data=summarize(row.value)); local.close()
        assert parked(), 'App left Home during inspection'
        assert original_pid==adb('shell','pidof',PKG).strip(), 'App process changed'
        out['processId']=original_pid.decode()
        assert out['durable']['data']['actionRows']==out['working']['data']['actionRows']==0
        assert out['durable']['data']['rawSha256']==out['working']['data']['rawSha256']
        assert all(r['account']==30 for r in out['durable']['data']['rowMetadata'])
        out['instrumentation']='Live instrumentation state not yet inspected; required before replacement.'
        out['status']='PASS_STORED_STATE_LIVE_CHECK_REQUIRED'
    out['privateCopiesRemoved']=True
except Exception as error:
    out['status']='BLOCKED';out['errorType']=type(error).__name__;out['error']=str(error) if isinstance(error,AssertionError) else 'Native copy or parser failed; no safe zero-action inference';sys.exitcode=1
finally:
    out['finishedAtUtc']=datetime.datetime.now(datetime.timezone.utc).isoformat();outpath.write_bytes((json.dumps(out,indent=2)+'\n').encode('utf-8'));print(json.dumps(out,indent=2))
if out['status']=='BLOCKED': sys.exit(1)
