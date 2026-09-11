"""Prepare reproducible catalog/SQL changes; no database or deployment access."""
import argparse, copy, difflib, hashlib, json
from datetime import date
from pathlib import Path
OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[3]
p=argparse.ArgumentParser()
p.add_argument('--version',default='2026-09-07.r1')
p.add_argument('--effective-date')
p.add_argument('--publication-facts-confirmed',action='store_true')
p.add_argument('--operations-confirmed',action='store_true')
p.add_argument('--liability-approved',action='store_true')
a=p.parse_args()
if a.effective_date: date.fromisoformat(a.effective_date)
ready=bool(a.effective_date and a.publication_facts_confirmed and a.operations_confirmed and a.liability_approved)
release=OUT/'release';release.mkdir(exist_ok=True)
current=json.loads((ROOT/'shared/legal/catalog.json').read_text())
candidate=json.loads((OUT.parent/'canonical-candidate.json').read_text())
next_catalog=copy.deepcopy(current)
for kind,d in candidate['documents'].items():
 assert json.loads(d['contentText'])==d['content']
 assert hashlib.sha256(d['contentText'].encode()).hexdigest()==d['sha256']
 doc={k:d[k] for k in ['kind','sha256','contentText','content']}
 doc.update(version=a.version,id=f'{kind}:{a.version}:{d["sha256"][:16]}',effectiveDate=a.effective_date)
 if doc['id'] in next_catalog['documents']: assert next_catalog['documents'][doc['id']]==doc,'Immutable version collision'
 next_catalog['documents'][doc['id']]=doc;next_catalog['current'][kind]=doc['id']
write=lambda f,d:(release/f).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
write('catalog.next.json',next_catalog)
# Rollback keeps new historical documents readable and does not erase any assent.
rollback=copy.deepcopy(next_catalog);rollback['current']=current['current'];write('catalog.rollback.json',rollback)
q=lambda s:"'"+s.replace("'","''")+"'"
def sql_pair(c):return ','.join(q(c[k]) for k in ['terms','privacy'])
def transition(before,after):
 return ["DO $release$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.legal_current_documents WHERE singleton AND (terms_id,privacy_id)=("+sql_pair(before)+")) THEN RAISE EXCEPTION 'unexpected_legal_selection'; END IF; END $release$;",
 "UPDATE public.legal_current_documents SET (terms_id,privacy_id)=("+sql_pair(after)+") WHERE singleton;"]
lines=['-- Generated proposed activation. No statement here records user agreement.','BEGIN;']
if not ready:lines += ["DO $blocked$ BEGIN RAISE EXCEPTION 'release_prerequisites_unresolved_regenerate_after_review'; END $blocked$;"]
lines += ['LOCK TABLE public.legal_current_documents IN EXCLUSIVE MODE;']
for kind,id in next_catalog['current'].items():
 d=next_catalog['documents'][id]
 lines += ['INSERT INTO public.legal_documents(id,kind,version,sha256,content_text) VALUES('+','.join(q(d[k]) for k in ['id','kind','version','sha256','contentText'])+') ON CONFLICT DO NOTHING;',
 "DO $verify$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.legal_documents WHERE id="+q(id)+" AND sha256="+q(d['sha256'])+" AND content_text="+q(d['contentText'])+") THEN RAISE EXCEPTION 'immutable_document_mismatch'; END IF; END $verify$;"]
lines += transition(current['current'],next_catalog['current'])+['COMMIT;']
(release/'activate.sql').write_text('\n'.join(lines)+'\n')
(release/'rollback.sql').write_text('\n'.join(['-- Restore selection only; retain immutable documents and acceptance events.','BEGIN;','LOCK TABLE public.legal_current_documents IN EXCLUSIVE MODE;']+transition(next_catalog['current'],current['current'])+['COMMIT;'])+'\n')
before=json.dumps(current,ensure_ascii=False,indent=2)+'\n';after=json.dumps(next_catalog,ensure_ascii=False,indent=2)+'\n'
(release/'catalog-activation.patch').write_text(''.join(difflib.unified_diff(before.splitlines(True),after.splitlines(True),fromfile='a/shared/legal/catalog.json',tofile='b/shared/legal/catalog.json')))
manifest={'state':'ready for separately controlled release' if ready else 'prepared, blocked from activation', 'selectedNow':current['current'],'intendedSelection':next_catalog['current'],'documentVersion':a.version,'effectiveDate':a.effective_date,'publicationDate':None,'requirements':{'publicationFacts':a.publication_facts_confirmed,'environmentOperations':a.operations_confirmed,'liabilityClause':a.liability_approved},'activationAllowed':ready,'files':{f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in release.iterdir() if f.is_file() and f.name!='manifest.json'}}
write('manifest.json',manifest)
print(json.dumps({k:manifest[k] for k in ['state','intendedSelection','effectiveDate','activationAllowed']},indent=2))
