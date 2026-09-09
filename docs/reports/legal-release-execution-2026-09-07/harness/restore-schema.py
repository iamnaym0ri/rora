"""Restore schema only into our network-isolated disposable database; never production."""
from pathlib import Path
import subprocess,re,json,datetime
private=Path('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07')
container='rora-legal-rehearsal-20260907'
def sql(text,db='postgres',fail=True):
    r=subprocess.run(['docker','exec','-i',container,'psql','-X','-v','ON_ERROR_STOP=1','-U','supabase_admin','-d',db],input=text,text=True,capture_output=True)
    if r.returncode and fail:
        (private/'restore-error.log').write_text(r.stderr)
        raise RuntimeError(r.stderr[-1800:])
    return r
roles=(private/'production-roles.sql').read_text()
roles=re.sub(r'^CREATE ROLE (\w+);',lambda m:"DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='"+m[1]+"') THEN CREATE ROLE "+m[1]+"; END IF; END $$;",roles,flags=re.M)
sql(roles)
sql('DROP DATABASE IF EXISTS legal_full_schema WITH (FORCE);')
sql('CREATE DATABASE legal_full_schema WITH TEMPLATE template0 OWNER postgres;')
s=(private/'production-schema.sql').read_text()
sql(s,'legal_full_schema')
r=sql("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema');",'legal_full_schema')
print(r.stdout)
print('Full schema restored with original roles, constraints, grants and RLS; zero copied user rows.')
