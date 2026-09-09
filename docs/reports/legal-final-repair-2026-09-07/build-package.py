"""Local readable documents, targeted redlines and auditable final-repair index."""
import difflib, hashlib, html, json, re
from pathlib import Path
OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[2]
BASE=OUT/'baseline'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
write=lambda name,value:(OUT/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
release=ROOT/'docs/reports/legal-completion-2026-09-06/refinement/release'
catalog=json.loads((release/'catalog.next.json').read_text())
def readable(doc):
 return '# '+doc['content']['title']+'\n\nPrepared wording for the coordinated release. See the exact owner-approval record; publication and effectiveness are separate.\n\n'+'\n\n'.join(f'<a id="section-{i}"></a>\n\n## {i}. {s["title"]}\n\n'+ '\n\n'.join(s['paragraphs']) for i,s in enumerate(doc['content']['sections'],1))+'\n'
patch=[]
for kind,id in catalog['current'].items():
 current=readable(catalog['documents'][id]);(OUT/f'{kind}.md').write_text(current)
 old=json.loads((BASE/'docs/reports/legal-completion-2026-09-06/canonical-candidate.json').read_text())['documents'][kind]
 patch.extend(difflib.unified_diff(readable(old).splitlines(True),current.splitlines(True),fromfile=f'before-final-repair/{kind}.md',tofile=f'final/{kind}.md'))
def contact_reader(source):
 sections=[]
 for block in re.split(r'\n  \{\n',source)[1:]:
  title=re.search(r'title: "([^"]+)"',block)
  if not title:continue
  paras=[re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]*>','',p))).replace('{email}','rora-contact@rorasocial.com').strip() for p in re.findall(r'<(?:p|li)>(.*?)</(?:p|li)>',block,re.S)]
  sections.append(f'## {title.group(1)}\n\n'+'\n\n'.join(paras))
 assert len(sections)==5
 return '# Contact us\n\nPrepared source for the coordinated release; not a claim of publication or inbox verification.\n\n'+'\n\n'.join(sections)+'\n'
(OUT/'contact.md').write_text(contact_reader((ROOT/'rora-frontend/src/pages/Contact.jsx').read_text()))
if (OUT/'contact.md').exists():
 source=(BASE/'rora-frontend/src/pages/Contact.jsx').read_text();sections=[]
 for block in re.split(r'\n  \{\n',source)[1:]:
  title=re.search(r'title: "([^"]+)"',block)
  if not title:continue
  paras=[re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]*>','',p))).replace('{email}','rora-contact@rorasocial.com').strip() for p in re.findall(r'<(?:p|li)>(.*?)</(?:p|li)>',block,re.S)]
  sections.append(f'## {title.group(1)}\n\n'+'\n\n'.join(paras))
 assert len(sections)==5
 before='# Contact us\n\nPrepared source for the coordinated release; not a claim of publication or inbox verification.\n\n'+'\n\n'.join(sections)+'\n'
 patch.extend(difflib.unified_diff(before.splitlines(True),(OUT/'contact.md').read_text().splitlines(True),fromfile='before-final-repair/contact.md',tofile='final/contact.md'))
(OUT/'targeted-legal.patch').write_text(''.join(patch))
readiness=json.loads((OUT/'readiness.json').read_text())
lines=['# Exact remaining release actions','','Status and evidence are recorded per gate in readiness.json. Engineering rehearsal uses the captured full schema with synthetic data; external delivery and operational facts require their own evidence. The release remains blocked.','','| Check | Responsible | Exact action | Release consequence |','|---|---|---|---|']
for g in readiness['gates']:lines.append('| '+ ' | '.join(g[k].replace('|','/') for k in ['id','responsible','action','releaseConsequence'])+' |')
(OUT/'release-actions.md').write_text('\n'.join(lines)+'\n')
original=json.loads((OUT/'task-start.json').read_text())['files']
new=['shared/legal/releaseGuard.mjs','shared/legal/release.json','scripts/checkLegalRelease.mjs',
 'backend-logic/middlewares/legalReleaseBoundary.js','backend-logic/tests/legalRelease.test.mjs',
 'rora-frontend/tests/visual/legal-final-repair.spec.ts']
changes=[];source_patch=[]
for file in sorted(set(original)|set(new)):
 path=ROOT/file;before=original.get(file);after=sha(path) if path.is_file() else None
 if before==after:continue
 changes.append({'path':file,'beforeSha256':before,'afterSha256':after})
 # Generated packages get a hash index; source edits get a compact review patch.
 if file.startswith('docs/') or (path.suffix=='.json' and file not in ['shared/legal/release.json']):continue
 old=(BASE/file).read_text() if before else ''
 now=path.read_text() if after else ''
 source_patch.extend(difflib.unified_diff(old.splitlines(True),now.splitlines(True),fromfile=f'a/{file}',tofile=f'b/{file}'))
write('source-changes.json',changes);(OUT/'source.patch').write_text(''.join(source_patch))
evidence={}
for id,file,sections,strength in [
 ('FR-AGE','backend-logic/scripts/sql/2026-09-07_legal_eligibility.sql',['P2','P10','P13','T2'],'Local authority source; deployment and real operator review not established'),
 ('FR-AGE-PROOF','docs/reports/legal-final-repair-2026-09-07/completion-pg.log',['P10','P13','T2','T16'],'Disposable PostgreSQL with synthetic rows, not full deployed schema or byte adapters'),
 ('FR-RELEASE','shared/legal/releaseGuard.mjs',['P2','P14','T1','T21'],'Local build/runtime release guard; source selection and prerequisites, not publication'),
 ('FR-CASE','backend-logic/shared/legalCaseWorkflow.js',['P2','P10','P11','P13','T10','T11','T13'],'Owner-run references and review logic; not a real mailbox or removal completion'),
 ('FR-PROVIDER','backend-logic/intelligenceArch/contract/legalInputBoundary.mjs',['P7','P8','T14'],'Dispatch containment and text recipient boundary; actual deployed provider contract/settings still require review'),
 ('FR-LIABILITY','docs/reports/legal-final-repair-2026-09-07/liability-recommendation.md',['T19','T20'],'Exact recommendation and targeted primary research, not owner approval or enforceability assurance'),
 ('FR-OPERATIONS','docs/reports/legal-final-repair-2026-09-07/release-actions.md',['P1','P6','P8','P10','P11','P12','P13','T1','T13','T16'],'Specific unresolved operational actions and release consequences; not completion evidence'),
]:
 evidence[id]={'id':id,'path':file,'current_sha256':sha(ROOT/file),'recon_sha256':None,'environment':'local final repair; not production','evidence_strength':strength,'sections':sections}
write('evidence.json',evidence)
print(json.dumps({'indexedChanges':len(changes),'terms':catalog['current']['terms'],'privacy':catalog['current']['privacy'],'openPrerequisites':sum(g['status']!='verified' for g in readiness['gates'])},indent=2))
