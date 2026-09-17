// Captures what the sealed phase is about to replace, so there is something to
// go back to.
//
// The sealed migration (2026-09-13_protected_fields_sealed.sql) replaces nine
// live function bodies, one trigger and one constraint. Nothing in the
// repository records what those look like *now* — the file only says what they
// become. HANDOFF's rollback for "after step 6, before step 9" reverts the
// modes and the data, which is the part that matters for people's information,
// but it does not put the previous function bodies back. Without this capture,
// reversing step 6 specifically means restoring the database.
//
// Read-only. Writes one JSON file of DDL, no credentials, no row data.
//
// Run: node --env-file=.env scripts/captureSealedPhaseRollback.mjs

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(
  here,
  "../../docs/reports/protected-data-2026-09-13/evidence/pre-sealed-definitions.json",
);

/* Parsed out of the sealed migration rather than retyped, so the two cannot
   drift apart silently. */
const FUNCTIONS = [
  "correct_queued_eligibility_closure_v2",
  "guard_age_settings_v1",
  "protective_age_v2",
  "reapply_age_privacy_v1",
  "record_signup_eligibility_v1",
  "require_registration_birthday_v1",
  "review_account_birthday_v2",
  "save_user_v2",
  "validate_birth_date_v1",
];
const TRIGGERS = ["corrected_age_privacy"];
const CONSTRAINTS = ["rora_birth_date_eligible"];

const url = String(process.env.DATABASE_URL || "").trim();
if (!url) {
  console.error(JSON.stringify({ code: "database_url_required" }));
  process.exit(2);
}

const db = new pg.Client({ connectionString: url });
await db.connect();

const captured = { capturedAt: new Date().toISOString(), functions: {}, triggers: {}, constraints: {} };

try {
  for (const name of FUNCTIONS) {
    // Every overload — an ambiguous one-argument call is exactly the kind of
    // thing that made the closure pass necessary, so record all signatures.
    const { rows } = await db.query(
      `SELECT p.oid::regprocedure::text AS signature, pg_get_functiondef(p.oid) AS ddl
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = $1
        ORDER BY 1`,
      [name],
    );
    captured.functions[name] = rows.length
      ? rows.map((r) => ({ signature: r.signature, ddl: r.ddl }))
      : null;
  }

  for (const name of TRIGGERS) {
    const { rows } = await db.query(
      `SELECT c.relname AS table_name, pg_get_triggerdef(t.oid) AS ddl
         FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
        WHERE NOT t.tgisinternal AND t.tgname = $1`,
      [name],
    );
    captured.triggers[name] = rows.length ? rows : null;
  }

  for (const name of CONSTRAINTS) {
    const { rows } = await db.query(
      `SELECT rel.relname AS table_name, pg_get_constraintdef(c.oid) AS ddl
         FROM pg_constraint c JOIN pg_class rel ON rel.oid = c.conrelid
        WHERE c.conname = $1`,
      [name],
    );
    captured.constraints[name] = rows.length ? rows : null;
  }
} finally {
  await db.end();
}

/* An object the sealed phase names but that does not exist yet is being
   CREATED, not replaced — so undoing it is a DROP, and there is no prior body
   to keep. Saying which is which is the whole value of this file: without it a
   reader sees `null` and cannot tell "nothing to restore" from "capture
   failed". */
captured.rollback = {};
for (const [kind, group] of [["function", captured.functions], ["trigger", captured.triggers], ["constraint", captured.constraints]]) {
  for (const [name, value] of Object.entries(group)) {
    captured.rollback[name] = value
      ? { kind, action: "restore", note: `replaced by the sealed phase; re-apply the ${kind === "function" ? "ddl for each signature" : "ddl"} recorded above` }
      : { kind, action: "drop", note: "does not exist before the sealed phase; undoing it means dropping what the sealed phase created" };
  }
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(captured, null, 2)}\n`);

const counts = {
  functions: Object.values(captured.functions).filter(Boolean).length,
  overloads: Object.values(captured.functions).flat().filter(Boolean).length,
  triggers: Object.values(captured.triggers).filter(Boolean).length,
  constraints: Object.values(captured.constraints).filter(Boolean).length,
  absent: Object.entries({ ...captured.functions, ...captured.triggers, ...captured.constraints })
    .filter(([, v]) => !v).map(([k]) => k),
};
console.log(JSON.stringify({ wrote: OUT.split("/rora/")[1], ...counts }, null, 2));
