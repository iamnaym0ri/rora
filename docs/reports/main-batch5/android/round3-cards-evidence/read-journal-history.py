import subprocess,tarfile,io,json,hashlib
from pathlib import Path
adb='C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe'
raw=subprocess.check_output([adb,'-s','R5GL54K932P','exec-out','run-as','com.rorasocial.app','tar','-cf','-','app_webview/Default/IndexedDB/https_localhost_0.indexeddb.leveldb'])
Path('output/main-b5-r3-cards/journal-readonly.tar').write_bytes(raw)
found=[]
with tarfile.open(fileobj=io.BytesIO(raw)) as t:
 for f in t.getmembers():
  if not f.isfile():continue
  data=t.extractfile(f).read()
  for encoding in ['utf-8','utf-16-le']:
   marker='{"v":1,"rows":['.encode(encoding); offset=0
   while (at:=data.find(marker,offset))>=0:
    offset=at+1
    try:
     text=data[at:].decode(encoding,errors='ignore');obj,end=json.JSONDecoder().raw_decode(text)
     journalHash=hashlib.sha256(text[:end].encode()).hexdigest()
     found.append({'file':Path(f.name).name,'hash':journalHash,'count':len(obj['rows']),'rows':[{'key':r['key'],'at':r['at'],'type':r['type'],'valueHash':hashlib.sha256(json.dumps(r.get('value'),separators=(',',':'),ensure_ascii=False).encode()).hexdigest()} for r in obj['rows']]})
    except (ValueError,KeyError):pass
Path('docs/reports/main-batch5/android/round3-cards-evidence/journal-history-metadata.json').write_text(json.dumps(found,indent=2)+'\n',encoding='utf-8')
print(json.dumps([{'file':r['file'],'hash':r['hash'],'count':r['count'],'lostRows':[x for x in r['rows'] if x['key'] in ['draft:message:main:209','draft:comment:/rora/main/feed/posts/3444/interaction','draft:comment:/rora/main/feed/posts/3444/interaction:reply']]} for r in found],indent=2))
