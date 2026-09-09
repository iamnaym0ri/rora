"""Regenerate the bounded admin/privacy supplement; no network or activation."""
from pathlib import Path
import difflib, hashlib, json
OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[2]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
write=lambda name,value:(OUT/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
release=ROOT/'docs/reports/legal-completion-2026-09-06/refinement/release'
catalog=json.loads((release/'catalog.next.json').read_text())
previous=json.loads((OUT/'baseline/docs/reports/legal-completion-2026-09-06/refinement/release/catalog.next.json').read_text())
def readable(doc):
 return '# '+doc['content']['title']+'\n\nPrepared recommendation for the coordinated release. Not published or effective.\n\n'+'\n\n'.join(f'<a id="section-{i}"></a>\n\n## {i}. {s["title"]}\n\n'+'\n\n'.join(s['paragraphs']) for i,s in enumerate(doc['content']['sections'],1))+'\n'
patch=[]
for kind,id in catalog['current'].items():
 before=readable(previous['documents'][previous['current'][kind]])
 after=readable(catalog['documents'][id]);(OUT/f'{kind}.md').write_text(after)
 patch.extend(difflib.unified_diff(before.splitlines(True),after.splitlines(True),fromfile=f'before-admin-review/{kind}.md',tofile=f'after-admin-review/{kind}.md'))
terms_unchanged=previous['documents'][previous['current']['terms']]['sha256']==catalog['documents'][catalog['current']['terms']]['sha256']
(OUT/'privacy-changes.patch').write_text(''.join(patch))
evidence={}
for id,path,sections in [
 ('ADMIN-REPORT','docs/reports/admin-portal-data-handling-2026-09-07/DATA-HANDLING-REVIEW.md',['P3','P5','P6','P10']),
 ('ADMIN-METRICS','backend-logic/roraArch/services/audienceMetricsService.js',['P3','P5','P10','P13']),
 ('ADMIN-STORES','backend-logic/roraArch/models/audienceDailyModel.js',['P3','P5','P10','P13']),
 ('ADMIN-JOB','backend-logic/scripts/computeAudienceDaily.mjs',['P3','P5','P10','P14']),
 ('ADMIN-ROUTES','backend-logic/moderationArch/privilege/privilegeRouter.js',['P3','P6','P10','P11']),
 ('ADMIN-ROLES','backend-logic/moderationArch/privilege/privilegePolicyGate.js',['P3','P6','P11']),
 ('ADMIN-AUDIT','backend-logic/moderationArch/privilege/privilegeAuditService.js',['P3','P6','P10','P11']),
 ('ADMIN-NOTE-DELETION','backend-logic/roraArch/contracts/accountDeletion.js',['P10','P11']),
 ('ADMIN-PURGE','backend-logic/scripts/sql/2026-09-06_legal_purge_authority.sql',['P10','P11']),
 ('ADMIN-RETENTION','backend-logic/scripts/sql/2026-09-06_legal_retention.sql',['P10']),
 ('ADMIN-SCHEMA','backend-logic/scripts/sql/PREPARED_2026-09-07_platform_audience_daily.sql',['P3','P6','P10']),
 ('ADMIN-STREAM','backend-logic/moderationArch/privilege/privStreamBus.js',['P3','P8']),
 ('ADMIN-PROMPT','rora-frontend/src/pages/auth/BirthdayFields.jsx',['P2','P5','P13','P14']),
 ('ADMIN-CONTACT','rora-frontend/src/pages/Contact.jsx',['P10','P11']),
 ('ADMIN-GUARD','shared/legal/releaseGuard.mjs',['P5','P14']),
 ('ADMIN-TESTS','backend-logic/tests/audienceLegalBoundary.test.mjs',['P3','P5','P14']),
]:
 evidence[id]={'id':id,'path':path,'current_sha256':sha(ROOT/path),'recon_sha256':None,'sections':sections,
  'environment':'local source evidence; actual deployment and database verification are separately recorded in legal-release-execution-2026-09-07/report.md',
  'evidence_strength':'Local source or synthetic test, not proof of production deployment, lawful basis, anonymity, retention execution or actual access-request fulfillment'}
write('evidence.json',evidence)
original=json.loads((OUT/'task-start.json').read_text())['files']
extra=['backend-logic/tests/audienceLegalBoundary.test.mjs','rora-frontend/tests/visual/legal-final-repair.spec.ts']
changes=[];source_patch=[]
for file in sorted(set(original)|set(extra)):
 p=ROOT/file;after=sha(p) if p.is_file() else None;before=original.get(file)
 if before==after:continue
 changes.append({'path':file,'beforeSha256':before,'afterSha256':after,'baselineCaptured':file in original})
 if file not in original and file!=extra[0]:continue
 if file.startswith('docs/') and p.suffix not in ['.py']:continue
 if p.suffix=='.json' and file!='shared/legal/release.json':continue
 old=(OUT/'baseline'/file).read_text() if before else ''
 source_patch.extend(difflib.unified_diff(old.splitlines(True),(p.read_text() if after else '').splitlines(True),fromfile=f'a/{file}',tofile=f'b/{file}'))
write('source-changes.json',changes)
(OUT/'source.patch').write_text(''.join(source_patch))
print(json.dumps({'termsUnchanged':terms_unchanged,'privacy':catalog['current']['privacy'],'evidenceFiles':len(evidence),'indexedChanges':len(changes)},indent=2))
