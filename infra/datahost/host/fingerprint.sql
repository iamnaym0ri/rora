-- Rora data-host catalog fingerprint (installer v2, #2968). Read-only. One row per category:
-- category|count|md5. Run on the old and the new host; every row must match. Values never leave
-- the database: role password verifiers and setting values enter only the md5.
-- Grants are compared as EFFECTIVE privileges: a NULL ACL is the type's default for its owner
-- (acldefault), items sorted. pg_dump leaves an owner-only ACL implicit, so a restore spells it
-- NULL where the source spelled it out; both grant exactly the same.
-- realtime.messages_* are date partitions Realtime creates on its own schedule; they are counted
-- apart (relations_realtime_partitions) and left out of the relation and grant rows.
\set QUIET on
SET default_transaction_read_only = on;
\set QUIET off
WITH sys AS (SELECT oid FROM pg_namespace WHERE nspname IN ('pg_catalog','information_schema','pg_toast') OR nspname LIKE 'pg_temp%' OR nspname LIKE 'pg_toast_temp%'),
rel AS (SELECT c.*, n.nspname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE c.relnamespace NOT IN (SELECT oid FROM sys) AND NOT (n.nspname='realtime' AND c.relname ~ '^messages_[0-9]')),
f AS (
 SELECT 'roles' k, format('%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s', rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolreplication, rolbypassrls, rolconnlimit, rolvaliduntil, rolconfig) v FROM pg_roles WHERE rolname !~ '^pg_'
 UNION ALL SELECT 'role_memberships', format('%s|%s|%s|%s|%s|%s', r.rolname, m.rolname, g.rolname, a.admin_option, a.inherit_option, a.set_option) FROM pg_auth_members a JOIN pg_roles r ON r.oid=a.roleid JOIN pg_roles m ON m.oid=a.member JOIN pg_roles g ON g.oid=a.grantor
 UNION ALL SELECT 'role_password_verifiers', rolname || '|' || md5(rolpassword) FROM pg_authid WHERE rolpassword IS NOT NULL
 UNION ALL SELECT 'schemas', format('%s|%s|%s', nspname, nspowner::regrole, (SELECT string_agg(x::text, ',' ORDER BY x::text) FROM unnest(coalesce(nspacl, acldefault('n', nspowner))) x)) FROM pg_namespace WHERE oid NOT IN (SELECT oid FROM sys)
 UNION ALL SELECT 'relations', format('%s.%s|%s|%s', nspname, relname, relkind, relowner::regrole) FROM rel WHERE relkind IN ('r','p','v','m','S','f')
 UNION ALL SELECT 'relation_grants', format('%s.%s|%s', nspname, relname, (SELECT string_agg(x::text, ',' ORDER BY x::text) FROM unnest(coalesce(relacl, acldefault(CASE WHEN relkind='S' THEN 's'::"char" ELSE 'r'::"char" END, relowner))) x)) FROM rel WHERE relkind IN ('r','p','v','m','S','f')
 UNION ALL SELECT 'column_grants', format('%s.%s.%s|%s', r.nspname, r.relname, a.attname, (SELECT string_agg(x::text, ',' ORDER BY x::text) FROM unnest(a.attacl) x)) FROM pg_attribute a JOIN rel r ON r.oid=a.attrelid WHERE a.attacl IS NOT NULL AND NOT a.attisdropped
 UNION ALL SELECT 'rls', format('%s.%s|%s|%s', nspname, relname, relrowsecurity, relforcerowsecurity) FROM rel WHERE relkind IN ('r','p') AND (relrowsecurity OR relforcerowsecurity)
 UNION ALL SELECT 'policies', format('%s.%s|%s|%s|%s|%s|%s|%s', schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check) FROM pg_policies
 UNION ALL SELECT 'functions', format('%s.%s(%s)|%s|%s|%s|%s', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid), p.proowner::regrole, (SELECT string_agg(x::text, ',' ORDER BY x::text) FROM unnest(coalesce(p.proacl, acldefault('f', p.proowner))) x), p.prosecdef, p.proconfig) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.pronamespace NOT IN (SELECT oid FROM sys)
 UNION ALL SELECT 'default_privileges', format('%s|%s|%s|%s', d.defaclrole::regrole, coalesce(n.nspname,'*'), d.defaclobjtype, (SELECT string_agg(x::text, ',' ORDER BY x::text) FROM unnest(d.defaclacl) x)) FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
 UNION ALL SELECT 'triggers', format('%s.%s|%s|%s|%s', r.nspname, r.relname, t.tgname, t.tgenabled, t.tgfoid::regproc) FROM pg_trigger t JOIN rel r ON r.oid=t.tgrelid WHERE NOT t.tgisinternal
 UNION ALL SELECT 'event_triggers', format('%s|%s|%s|%s', evtname, evtevent, evtenabled, evtfoid::regproc) FROM pg_event_trigger
 UNION ALL SELECT 'extensions', format('%s|%s|%s|%s', extname, extversion, extowner::regrole, extnamespace::regnamespace) FROM pg_extension
 UNION ALL SELECT 'publications', format('%s|%s|%s', p.pubname, p.puballtables, (SELECT string_agg(schemaname||'.'||tablename, ',' ORDER BY schemaname, tablename) FROM pg_publication_tables t WHERE t.pubname=p.pubname)) FROM pg_publication p
 UNION ALL SELECT 'database', format('%s|%s|%s', datname, datdba::regrole, (SELECT string_agg(x::text, ',' ORDER BY x::text) FROM unnest(coalesce(datacl, acldefault('d', datdba))) x)) FROM pg_database WHERE datname='postgres'
 UNION ALL SELECT 'settings', format('%s|%s|%s', coalesce(d.datname,'*'), coalesce(r.rolname,'*'), md5(array_to_string(s.setconfig, ','))) FROM pg_db_role_setting s LEFT JOIN pg_database d ON d.oid=s.setdatabase LEFT JOIN pg_roles r ON r.oid=s.setrole
 UNION ALL SELECT 'relations_realtime_partitions', c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='realtime' AND c.relname ~ '^messages_[0-9]' AND c.relkind IN ('r','p')
)
SELECT k || '|' || count(*) || '|' || md5(coalesce(string_agg(v, E'\n' ORDER BY v), '')) FROM f GROUP BY k ORDER BY k;
