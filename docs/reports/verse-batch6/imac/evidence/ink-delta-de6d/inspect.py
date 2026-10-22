from pathlib import Path
import subprocess,json,sys
E=Path(__file__).resolve().parent
o=subprocess.check_output(['/Users/josh/.cache/rora-ios-tooling/wi',(E/'inspect.js').read_text()],text=True,timeout=60)
(E/(sys.argv[1]+'-inspect.json')).write_text(o);d=json.loads(o)
print(json.dumps({'path':d['path'],'mainScroll':d.get('mainScroll'),'clock':d.get('clock'),'pending':d['pending'],'textScale':d['textScale'],'minContrast':min([x['contrast'] for x in d['roles']],default=None)}))
