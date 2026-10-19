from pathlib import Path
import json
p=Path(__file__).parent
out={}
for path in p.glob('*-trace.json'):
 s=json.loads(path.read_text());f=s.get('frames',[])
 if not f: continue
 out[path.stem]={'samples':len(f),'first':f[0],'last':f[-1],'maxWidth':max(x['media']['width'] for x in f if x.get('media')),'scales':sorted(set(x['scale'] for x in f)),'outer':sorted(set(x['scrollY'] for x in f)),'feed':sorted(set(x['feedScroll'] for x in f)),'events':s['events']}
(p/'gestures.json').write_text(json.dumps(out,indent=2)+'\n')
for k,v in out.items():print(k,{n:v[n]for n in ['samples','maxWidth','scales','outer','feed']},'last',v['last'])
