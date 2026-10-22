from pathlib import Path
import json
E=Path(__file__).resolve().parent
rows=[]
for p in sorted(E.glob('profile-*.json')):
 d=json.loads(p.read_text())
 if 'profileStyle' not in d:continue
 f=d['field']['rect'];rows.append({'capture':p.stem,'outer':d['outer'],'visible':d['visible'],'panelHeight':d['frame']['height'],'activeTag':d['field']['tag'],'activeRect':f,'keyboard':d['cover']>100,'fieldEntirelyBelowKeyboard':d['cover']>100 and d['field']['tag'] in ['INPUT','TEXTAREA'] and f['top']>=d['visible'],'fieldClipped':d['cover']>100 and d['field']['tag'] in ['INPUT','TEXTAREA'] and f['bottom']>d['visible'],'close':d['profileStyle']['close'],'profileBackground':d['profileStyle']['profileBackground'],'hostBackground':d['profileStyle']['verseBackground'],'profileFont':d['profileStyle']['profileFont'],'hostFont':d['profileStyle']['verseFont'],'backgroundInert':all(e['inert'] for e in d['profileStyle']['bodyChildren'] if e['id']=='root')})
o={'source':'445447c031fa76975965d89659258683d954075d','composition':'53a5b800fd63f66220cfc8f811ef4a253e915ca8','scope':'iPhone native inputs/screenshot with Inspector measurement; no A16 profile evidence supplied','captures':len(rows),'keyboardCaptures':sum(r['keyboard'] for r in rows),'entirelyHidden':sum(r['fieldEntirelyBelowKeyboard'] for r in rows),'clipped':sum(r['fieldClipped'] for r in rows),'outerAlwaysZero':all(r['outer']==0 for r in rows),'backgroundAlwaysInert':all(r['backgroundInert'] for r in rows),'rows':rows,'cleanup':'Unsafe status-region Close was not tapped; fixture-only route reload is not dismissal proof.'}
(E/'profile-summary.json').write_text(json.dumps(o,indent=2));print({k:v for k,v in o.items() if k!='rows'})
