import subprocess,hashlib,json,sys
from pathlib import Path
adb=['C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe','-s','R5GL54K932P']
base='app_webview/Default/IndexedDB/https_localhost_0.indexeddb.leveldb'
files=subprocess.check_output(adb+['shell','run-as','com.rorasocial.app','ls',base],text=True).splitlines()
rows={name:hashlib.sha256(subprocess.check_output(adb+['exec-out','run-as','com.rorasocial.app','cat',base+'/'+name])).hexdigest() for name in files}
Path(sys.argv[1]).write_text(json.dumps({'scope':'ordinary localhost IndexedDB; read-only bytes while isolated origin is running','files':rows},indent=2)+'\n')
print(json.dumps({'files':len(rows)}))
