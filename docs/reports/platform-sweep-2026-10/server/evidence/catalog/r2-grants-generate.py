#!/usr/bin/env python3
"""PLATFORM-SWEEP migration 10 generator (PS-SEC-DB-004/016/017).

Reads the live read-only plan (r2-grants-plan-results.json) and writes the
migration and its rollback with an explicit, sorted statement list:
  revoke = every direct anon/authenticated grant of TRUNCATE, REFERENCES or
           TRIGGER on a public table, and every INSERT/UPDATE/DELETE grant that
           no permissive policy for that role (or public) and command (or ALL)
           backs. With RLS on (every granted table), such a write is already
           refused, so the revoke changes no allowed operation.
  keep   = policy-backed INSERT/UPDATE/DELETE (identity-bound policies, plus the
           intended anon waitlist insert).
Functions: EXECUTE revoked from anon on the five id-taking SECURITY DEFINER
membership helpers (PS-SEC-DB-016); authenticated and service_role keep it.
"""
import collections, json, pathlib, sys

here = pathlib.Path(__file__).resolve().parent
plan = json.loads((here / "r2-grants-plan-results.json").read_text())["result"]
sql_dir = pathlib.Path(sys.argv[1])
name = "PLATFORM_SWEEP_2026-10-30_10_least_privilege_grants"

cover = collections.defaultdict(set)
for p in plan["policies"]["rows"]:
    if p["permissive"] != "PERMISSIVE":
        continue
    for r in p["roles"]:
        for role in (["anon", "authenticated"] if r == "public" else [r]):
            cover[(p["tablename"], role)].add(p["cmd"])
revoke = collections.defaultdict(set)
for g in plan["grants"]["rows"]:
    t, r, pv = g["relname"], g["grantee"], g["priv"]
    if pv in ("INSERT", "UPDATE", "DELETE") and (pv in cover[(t, r)] or "ALL" in cover[(t, r)]):
        continue
    revoke[(t, r)].add(pv)
ORDER = ["INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"]
pairs = sorted(revoke)
writes = sorted((t, r, pv) for (t, r), s in revoke.items() for pv in s if pv in ("INSERT", "UPDATE", "DELETE"))
helpers = [(h["proname"], h["args"]) for h in plan["helpers"]["rows"] if h["proname"] != "get_app_user_id" and "anon" in h["execute_grantees"]]
sig = lambda name, args: f"public.{name}({', '.join(a.split(' ', 1)[1] for a in args.split(', '))})"
total = sum(len(s) for s in revoke.values())

head = f"""-- PLATFORM-SWEEP 10 — least-privilege grants (PS-SEC-DB-004, PS-SEC-DB-016,
-- PS-SEC-DB-017; owner Part 4: "revoke anon/authenticated writes and the anon
-- EXECUTE no client path needs, in one reviewed grant migration"). Pre-approved
-- (A3). SENSITIVE (grants on existing tables; listed separately).
--
-- WHAT ({total} table privileges on {len(set(t for t, _ in pairs))} tables, plus EXECUTE on {len(helpers)} functions):
--   - from anon and authenticated: every direct TRUNCATE, REFERENCES and TRIGGER
--     grant on a public table (TRUNCATE is not subject to RLS);
--   - every INSERT/UPDATE/DELETE grant that no permissive policy for that role
--     (or public) and command (or ALL) backs. Every such table has RLS on, so
--     these writes are already refused: no allowed operation changes;
--   - EXECUTE from anon on the five id-taking SECURITY DEFINER membership
--     helpers (a membership oracle); authenticated and service_role keep it.
-- KEPT: policy-backed writes (identity-bound policies, and the intended anon
-- waitlist insert). service_role (BYPASSRLS; the backend's only runtime role)
-- and PUBLIC (no write grants) are not touched. No row is read or written.
-- Generated from the live read-only plan of 30 Oct
-- (docs/reports/platform-sweep-2026-10/server/evidence/catalog/r2-grants-plan*.
-- and r2-grants-generate.py).
--
-- DRIFT GUARD: refuses if a listed table is missing, or if a permissive policy
-- now backs one of the listed writes (re-plan instead).
-- Rollback (data-preserving): {name}.rollback.sql re-grants exactly this list.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
DECLARE
  w record;
BEGIN
  FOR w IN SELECT * FROM (VALUES
"""
vals = ",\n".join(f"    ('{t}', '{r}', '{pv}')" for t, r, pv in writes)
guard = f"""{vals}
  ) AS v(tbl, role, cmd) LOOP
    IF to_regclass('public.' || quote_ident(w.tbl)) IS NULL THEN
      RAISE EXCEPTION 'migration 10 drift: table % is missing', w.tbl;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = w.tbl
                AND p.permissive = 'PERMISSIVE' AND p.cmd IN (w.cmd, 'ALL')
                AND (p.roles @> ARRAY[w.role]::name[] OR p.roles @> ARRAY['public']::name[])) THEN
      RAISE EXCEPTION 'migration 10 drift: a policy now backs % % on %', w.role, w.cmd, w.tbl;
    END IF;
  END LOOP;
END $$;
"""
body = "".join(f"REVOKE {', '.join(p for p in ORDER if p in revoke[(t, r)])} ON public.{t} FROM {r};\n" for t, r in pairs)
fn = "".join(f"REVOKE EXECUTE ON FUNCTION {sig(n, a)} FROM anon;\n" for n, a in helpers)
(sql_dir / f"{name}.sql").write_text(head + guard + body + fn + "COMMIT;\n")
rb = f"""-- Rollback of PLATFORM-SWEEP 10 (data-preserving): re-grants exactly the
-- privileges migration 10 revoked. No row is read or written.
BEGIN;
SET LOCAL lock_timeout = '5s';
""" + "".join(f"GRANT {', '.join(p for p in ORDER if p in revoke[(t, r)])} ON public.{t} TO {r};\n" for t, r in pairs) + "".join(f"GRANT EXECUTE ON FUNCTION {sig(n, a)} TO anon;\n" for n, a in helpers) + "COMMIT;\n"
(sql_dir / f"{name}.rollback.sql").write_text(rb)
print(json.dumps({"tablePrivileges": total, "tables": len(set(t for t, _ in pairs)), "guardedWrites": len(writes), "functions": [n for n, _ in helpers]}))
