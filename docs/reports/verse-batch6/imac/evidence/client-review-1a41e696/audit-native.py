from pathlib import Path
import json
E=Path(__file__).resolve().parent;P=E/'phone';checks=[]
def ck(file,kind,yes):checks.append({'file':file.name,'kind':kind,'pass':bool(yes)})
for f in P.glob('F-*.json'):
 d=json.loads(f.read_text())
 if f.name.endswith('-check.json'):
  for k in ['contained','retained','dismissed']:ck(f,k,d[k])
 if f.name.endswith('-return.json'):ck(f,'exact Main return',d['pass'])
 if 'targets' in f.name and isinstance(d,list):
  ck(f,'44pt targets',bool(d) and all(x['rect']['width']>=44 and x['rect']['height']>=44 for x in d))
  utilities=[x for x in d if x.get('utility')]
  if utilities:ck(f,'named icon utilities',all(x['text']=='' and x['label'] and x['label'].startswith(('Open ','Refresh ')) for x in utilities))
 if 'contrast' in f.name and isinstance(d,dict) and 'rows' in d:ck(f,'contrast',len(d['rows'])>0 and all(x['ratio']>=4.5 for x in d['rows'] if not x.get('disabled')))
 if 'profile' in f.name and 'contrast' in f.name:ck(f,'name remains on canvas',d['nameTop']>=d['canvasTop'])
 if 'eleven-placeholders' in f.name:ck(f,'11 placeholders >=4.5',len([x for x in d['rows'] if x['placeholder']])==11 and all(x['ratio']>=4.5 for x in d['rows'] if x['placeholder']))
 if 'held-' in f.name and 'unbound' in f.name:ck(f,'pending admission', 'waiting for review' in d['text'].lower())
 if '-home-' in f.name and 'unbound' in f.name:ck(f,'own unbound palette', d['background']==('rgb(234, 238, 242)' if 'whiteCube' in f.name else 'rgb(12, 24, 17)'))
res={'client':'1a41e69613a1d44c3db769445d5ff09d554f3991','composition':'b55c637f34361cdcfb3f6f3101cd379568d8f44e','method':'native iPhone touch/keyboard captures + read-only geometry; isolated data; CSS100/200 not OS text scale','counts':{k:sum(x['kind']==k for x in checks) for k in set(x['kind'] for x in checks)},'checks':checks,'failures':[x for x in checks if not x['pass']],'pngCount':len(list(P.glob('F-*.png')))}
(E/'native-verification.json').write_text(json.dumps(res,indent=2));print(json.dumps({k:res[k] for k in ['counts','failures','pngCount']}));assert not res['failures']
