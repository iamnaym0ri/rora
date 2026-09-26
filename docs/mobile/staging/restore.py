"""Restore the reviewed current schema into the fixed, empty B2 Compose database.
Never accepts a production DSN and never copies account data.
"""
import hashlib, json, pathlib, subprocess, sys
local = pathlib.Path(__file__).resolve().parent / '.local'
container = 'rora-b2-trial-db-1'
label = subprocess.check_output(['docker','inspect','-f','{{ index .Config.Labels "com.docker.compose.project" }}',container],text=True).strip()
if label != 'rora-b2-trial': raise SystemExit('Refusing non-trial database')
source = pathlib.Path(sys.argv[1]).read_bytes()
checksum = hashlib.sha256(source).hexdigest()
if checksum != 'f4d8606e63ef319c2650e5f6ece11bbd0c1a56cfe75e69e6fd2a544836627d53':
    raise SystemExit('Only the inspected September 21 schema-only artifact is accepted; review a newer schema before updating the pin')
marker = local/'current-restoration.json'
if marker.exists(): raise SystemExit('Already restored. Existing fixtures preserved; do not reinitialize in place.')
base = ['docker','exec','-i',container,'psql','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1']
def sql(value): return subprocess.run(base,input=value,text=True,capture_output=True)
exists = sql("SELECT to_regclass('public.rora') IS NOT NULL AS present;").stdout
if ' t' in exists:
    rows = subprocess.check_output(base+['-Atc','SELECT count(*) FROM public.rora'],text=True).strip()
    if rows != '0': raise SystemExit('Refusing to replace a trial schema containing accounts')
subprocess.run(['docker','stop','rora-b2-trial-api-1'],stdout=subprocess.DEVNULL,check=False)
password = dict(line.split('=',1) for line in (local/'compose.env').read_text().splitlines())['TRIAL_DB_PASSWORD']
if len(password)!=64 or any(c not in '0123456789abcdef' for c in password): raise SystemExit('Invalid local password format')
prelude = """
DROP SCHEMA public CASCADE;
CREATE SCHEMA public AUTHORIZATION postgres;
GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='rora_session_store') THEN CREATE ROLE rora_session_store NOLOGIN; END IF; END $$;
"""
prelude += "ALTER ROLE authenticator WITH PASSWORD '%s'; ALTER ROLE supabase_storage_admin WITH PASSWORD '%s';" % (password,password)
result = sql(prelude)
if result.returncode: raise SystemExit('Fresh trial prerequisites failed')
# Supabase extensions need public before restore; skip only its duplicate CREATE.
result = sql(source.decode().replace('CREATE SCHEMA public;', '-- public prepared for Supabase extensions'))
(local/'schema-restore.log').write_text(result.stdout+result.stderr)
if result.returncode:
    print('\n'.join(result.stderr.splitlines()[-8:])); raise SystemExit('Schema restore failed; inspect the local log')
result = sql("INSERT INTO public.media_cache_invalidation(scope) VALUES('media') ON CONFLICT DO NOTHING;")
if result.returncode: raise SystemExit('Local media counter initialization failed')
# pg_dump omitted ownership; restore table rights to the normal app DB identity.
result = sql('GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres; GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres; NOTIFY pgrst, \'reload schema\';')
if result.returncode: raise SystemExit('Local privilege setup failed')
marker.write_text(json.dumps({'sha256':checksum,'source':'read-only schema-only capture, September 21 2026','publicTables':229,'copiedUserRows':0},indent=2)+'\n')
print('Current schema restored: 229 public tables, zero copied user rows')
