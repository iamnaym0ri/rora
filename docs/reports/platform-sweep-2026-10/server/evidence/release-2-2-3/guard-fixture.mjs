// PLATFORM-SWEEP release 2.2.3 (exec server-mvyw2q0i-htwhd): capture the LIVE media_admissions write guard
// (pg_get_functiondef, catalog only) as backend-logic/tests/fixtures/mediaAdmissionWriteGuardLive-2026-11-02.sql
// for tests/resourceDeletionCompletes.pgproof.mjs. Function source only; no rows.
import fs from "node:fs";
import crypto from "node:crypto";
import { withReadOnly } from "../catalog/ro-client.mjs";
const out = await withReadOnly(async (q) => (await q("g", "SELECT pg_get_functiondef('public.media_safety_admission_write_guard_v1()'::regprocedure) d")).rows[0].d);
const def = out.result;
const md5 = crypto.createHash("md5").update(def).digest("hex");
const file = new URL("../../../../../../backend-logic/tests/fixtures/mediaAdmissionWriteGuardLive-2026-11-02.sql", import.meta.url);
fs.writeFileSync(file, `-- PLATFORM-SWEEP 29 proof fixture: the LIVE media_admissions write guard, captured read-only on 2026-11-02\n-- (pg_get_functiondef inside a READ ONLY transaction as rora_audit_ro; docs/.../evidence/release-2-2-3/guard-fixture.mjs).\n--   media_safety_admission_write_guard_v1() md5 ${md5}\n${def};\n`);
console.log(md5, out.sessionRole, out.readOnly);
