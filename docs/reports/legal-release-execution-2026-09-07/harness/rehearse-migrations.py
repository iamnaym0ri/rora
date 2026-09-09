from pathlib import Path
import subprocess,json,hashlib,datetime
root=Path(__file__).resolve().parents[4]
names=['2026-09-06_legal_'+x+'.sql' for x in ['account_lifecycle','content_boundaries','media_authority','purge_authority','learning_controls','assent_authority','catalog_seed','retention']]+['2026-09-07_legal_eligibility.sql']
results=[]
for name in names:
    p=root/'backend-logic/scripts/sql'/name
    source=p.read_text()
    source=source.replace('BEGIN;',"BEGIN; SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='60s';",1)
    r=subprocess.run(['docker','exec','-i','rora-legal-rehearsal-20260907','psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d','legal_full_schema'],input=source,text=True,capture_output=True)
    row={'name':name,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'exit':r.returncode,'result':r.stderr[-2500:] if r.returncode else 'committed in isolated full schema'}
    results.append(row);print(json.dumps(row))
    if r.returncode:break
(root/'docs/reports/legal-release-execution-2026-09-07/full-schema-migrations.json').write_text(json.dumps({'time':datetime.datetime.now(datetime.timezone.utc).isoformat(),'rows':results},indent=2)+'\n')
raise SystemExit(any(r['exit'] for r in results))
