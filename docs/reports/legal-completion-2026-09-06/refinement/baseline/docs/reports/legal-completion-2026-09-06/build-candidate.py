"""Prepare exact canonical reader bodies; never activate them or invent dates."""
from pathlib import Path
import hashlib,json,difflib
OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[2]
OLD=ROOT/'docs/reports/legal-update-2026-09-06'
current=json.loads((ROOT/'shared/legal/catalog.json').read_text())
candidate={'state':'Not in force; identity/T19/effective version and release prerequisites pending','documents':{}}
patch=[]
for kind in ['privacy','terms']:
 d=json.loads((OLD/f'drafts/{kind}.json').read_text())
 content={'title':d['title'],'sections':[{'id':s['id'],'title':s['title'],'paragraphs':[b['text'] for b in s['blocks']]} for s in d['sections']]}
 text=json.dumps(content,ensure_ascii=False,separators=(',',':'));digest=hashlib.sha256(text.encode()).hexdigest()
 candidate['documents'][kind]={'kind':kind,'version':None,'effectiveDate':None,'sha256':digest,'contentText':text,'content':content}
 before=current['documents'][current['current'][kind]]['content']
 patch.extend(difflib.unified_diff((json.dumps(before,ensure_ascii=False,indent=2)+'\n').splitlines(True),(json.dumps(content,ensure_ascii=False,indent=2)+'\n').splitlines(True),fromfile=f'current/{kind}-reader.json',tofile=f'candidate/{kind}-reader.json'))
(OUT/'canonical-candidate.json').write_text(json.dumps(candidate,ensure_ascii=False,indent=2)+'\n')
(OUT/'legal-text.patch').write_text(''.join(patch))
print('Prepared exact 35-section canonical replacement bodies and source comparison; no activation.')
