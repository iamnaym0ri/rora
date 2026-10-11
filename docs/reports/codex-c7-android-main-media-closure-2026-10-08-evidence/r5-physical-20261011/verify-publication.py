"""Validate reports/evidence and hash exactly the Git-staged publication bytes."""
import hashlib, json, re, subprocess
from pathlib import Path
E=Path(__file__).resolve().parent
root=Path.cwd()
prefix=E.relative_to(root).as_posix()
report='docs/reports/codex-c7-android-r5-results-and-handoff-2026-10-11.md'
progress='docs/reports/codex-c7-android-r5-physical-2026-10-11.md'
receipt='docs/mobile/product-readiness/c7-2026-10-08/android-r5-physical.json'
def git(*args):return subprocess.check_output(['git',*args],cwd=root)
assert git('branch','--show-current').decode().strip()=='android/phase8b-device-testing'
staged=git('diff','--cached','--name-only').decode().splitlines()
assert staged
assert all(p.startswith(prefix+'/') or p in [report,progress,receipt] for p in staged),staged
json_count=0
for p in E.glob('*.json'):
    json.loads(p.read_text(encoding='utf-8-sig'));json_count+=1
r=json.loads((root/receipt).read_text(encoding='utf-8-sig'))
assert len(r['cases'])==22 and r['pending_actions']==0 and len(r['drafts'])==3
assert r['report']==report and r['source_changed'] is False
for c in r['cases']:
    assert c['status'] in ['PASS','FAIL','NOT_RUN']
    for p in c['evidence']:assert (root/p).exists(),p
for rel in re.findall(r'\]\(([^)]+)\)',(root/report).read_text(encoding='utf-8')):
    assert (root/report).parent.joinpath(rel).exists(),rel
scripts=[]
for p in E.glob('*.mjs'):
    subprocess.run(['node','--check',str(p)],check=True,capture_output=True);scripts.append(p.name)
tracked=git('ls-files',prefix,report,progress,receipt).decode().splitlines()
rows=[]
for p in tracked:
    if p==prefix+'/publication-manifest.json':continue
    data=git('show',':'+p)
    rows.append({'path':p,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
result={'format':'sha256-of-git-staged-blob-bytes','workingTreeCRLFIsNotTheHashBasis':True,
    'report':report,'receipt':receipt,'jsonDocumentsParsed':json_count,'scriptsSyntaxChecked':scripts,
    'allCaseEvidenceAndReportLinksExist':True,'onlyAuthorizedDocumentationAndEvidenceStaged':True,
    'caseCounts':{s:sum(c['status']==s for c in r['cases']) for s in ['PASS','FAIL','NOT_RUN']},
    'files':rows}
(E/'publication-manifest.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'files':len(rows),'json':json_count,'scripts':len(scripts),'caseCounts':result['caseCounts']}))
