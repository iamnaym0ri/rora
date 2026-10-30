-- Rollback of PLATFORM-SWEEP migration 14 (PS-OPS-INFRA-048). Drops only the
-- migration's own schema (count functions and the column list) and the audit
-- role. No application data is touched. Refuses if the role owns anything or
-- holds a privilege outside sweep_audit, so a later grant is never dropped
-- silently.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rora_audit_ro') THEN
    RAISE EXCEPTION 'rollback 14: role rora_audit_ro does not exist';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class WHERE relowner = 'rora_audit_ro'::regrole)
     OR EXISTS (SELECT 1 FROM pg_proc WHERE proowner = 'rora_audit_ro'::regrole)
     OR EXISTS (SELECT 1 FROM pg_namespace WHERE nspowner = 'rora_audit_ro'::regrole) THEN
    RAISE EXCEPTION 'rollback 14: rora_audit_ro owns objects; review them first';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace, aclexplode(c.relacl) x
     WHERE x.grantee = 'rora_audit_ro'::regrole AND n.nspname <> 'sweep_audit'
  ) OR EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace, aclexplode(p.proacl) x
     WHERE x.grantee = 'rora_audit_ro'::regrole AND n.nspname <> 'sweep_audit'
  ) THEN
    RAISE EXCEPTION 'rollback 14: rora_audit_ro holds privileges outside sweep_audit; review them first';
  END IF;
END $$;

DROP SCHEMA sweep_audit CASCADE;
DROP ROLE rora_audit_ro;

COMMIT;
