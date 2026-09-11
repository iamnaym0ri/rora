"""Prepare immutable reader bytes. Activation requires completed release facts."""
import hashlib,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[3]
archive=json.loads((ROOT/'rora-frontend/src/pages/legal/archive/notices.json').read_text())
catalog_path=ROOT/'shared/legal/catalog.json'
catalog=json.loads(catalog_path.read_text()) if catalog_path.exists() else {'schemaVersion':1,'documents':{},'current':{}}
for key,date in [('terms','2026-03-12'),('privacy','2026-09-05')]:
 source=next(x for x in archive if x['id']==f'{key}-{date}-source')
 content={'title':source['title'],'sections':source['sections']}
 text=json.dumps(content,ensure_ascii=False,separators=(',',':'))
 digest=hashlib.sha256(text.encode()).hexdigest()
 doc={'id':f'{key}:{date}:{digest[:16]}','kind':key,'version':date,'sha256':digest,'contentText':text,'content':content}
 if doc['id'] in catalog['documents']: assert catalog['documents'][doc['id']]==doc, 'Immutable historical record changed'
 else: catalog['documents'][doc['id']]=doc
 catalog['current'].setdefault(key,doc['id'])
(ROOT/'shared/legal/catalog.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n')
lines=['-- Immutable captured reader text; no fabricated historical acceptance.','BEGIN;']
for d in catalog['documents'].values():
 quote=lambda x:"'"+x.replace("'","''")+"'"
 lines.append('INSERT INTO public.legal_documents(id,kind,version,sha256,content_text) VALUES('+','.join(quote(d[k]) for k in ['id','kind','version','sha256','contentText'])+') ON CONFLICT DO NOTHING;')
lines.append("INSERT INTO public.legal_current_documents(singleton,terms_id,privacy_id) VALUES(true,"+','.join(quote(catalog['current'][k]) for k in ['terms','privacy'])+") ON CONFLICT DO NOTHING;")
lines.append('COMMIT;')
(ROOT/'backend-logic/scripts/sql/2026-09-06_legal_catalog_seed.sql').write_text('\n'.join(lines)+'\n')
print('Preserved immutable history and current selection; no candidate activated.')
