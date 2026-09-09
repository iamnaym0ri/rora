from pathlib import Path
import subprocess,json,hashlib
root=Path(__file__).resolve().parents[4];e=root/'docs/reports/legal-release-execution-2026-09-07';p=e/'migration-phases.json';plan=json.loads(p.read_text());name='2026-09-08_legal_essential_retention.sql';plan['controlsHashes'][name]=hashlib.sha256((root/'backend-logic/scripts/sql'/name).read_bytes()).hexdigest();p.write_text(json.dumps(plan,indent=2)+'\n')
r=subprocess.run(['python3',str(e/'harness/restore-schema.py')],capture_output=True,text=True);(e/'followup-schema-restore.log').write_text(r.stdout+r.stderr)
if r.returncode:raise SystemExit(r.returncode)
files=['2026-09-07_legal_release_prepare.sql']+list(plan['controlsHashes'])+list(plan['transitionHashes']);result=[]
for name in files:
 file=root/'backend-logic/scripts/sql'/name
 r=subprocess.run(['docker','exec','-i','rora-legal-rehearsal-20260907','psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d','legal_full_schema'],input=file.read_text(),text=True,capture_output=True)
 result.append({'file':name,'sha256':hashlib.sha256(file.read_bytes()).hexdigest(),'exit':r.returncode,'error':r.stderr[-700:] if r.returncode else None})
 if r.returncode:break
(e/'followup-migration-rehearsal.json').write_text(json.dumps(result,indent=2)+'\n')
if any(x['exit'] for x in result):print(result[-1]);raise SystemExit(1)
subprocess.run(['docker','exec','rora-legal-rehearsal-20260907','psql','-X','-U','supabase_admin','-d','legal_full_schema','-c',"ALTER ROLE postgres PASSWORD 'synthetic-local-rehearsal'; ALTER ROLE authenticator PASSWORD 'synthetic-rest-rehearsal';"],capture_output=True,check=True)
print(f'{len(result)} migrations rehearsed in release order on restored full schema')
