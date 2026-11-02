// PLATFORM-SWEEP release 2.2 smoke reads (§3.8). Every read is ONE REPEATABLE READ READ ONLY transaction, rolled back;
// it prints counts, states and booleans only (never content, never a key).
//   * audit(): as rora_audit_ro (sweep_audit.row_count totals; the audit role cannot filter rows by owner or digest);
//   * priv(): the privileged backend connection, READ ONLY, for the (owner, sha256)-scoped counts the audit role cannot
//     make (release 2 / 2.1 precedent: "the count ran on the privileged READ ONLY connection ... counts only");
//   * svc(): the same, as SET LOCAL ROLE service_role (D-066: the backend's runtime identity).
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-ps-release222/src/backend-logic/package.json");
const pg = require("pg"); const dotenv = require("dotenv");
const readUrl = (file, name) => dotenv.parse(fs.readFileSync(file))[name];
async function ro(connectionString, role, fn) {
  const c = new pg.Client({ connectionString, application_name: "rora-release22-smoke-ro", statement_timeout: 30000 });
  await c.connect();
  try {
    await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    if ((await c.query("SHOW transaction_read_only")).rows[0].transaction_read_only !== "on") throw new Error("not read-only");
    if (role) await c.query(`SET LOCAL ROLE ${role}`);
    const who = (await c.query("SELECT current_user u")).rows[0].u;
    return { as: who, ...(await fn(async (s, p = []) => (await c.query(s, p)).rows)) };
  } finally { await c.query("ROLLBACK").catch(() => {}); await c.end().catch(() => {}); }
}
export const audit = (fn) => ro(readUrl(`${process.env.HOME}/.config/rora-sweep/audit-db.env`, "AUDIT_DATABASE_URL"), null, fn);
export const priv = (fn) => ro(readUrl("/home/iamnaym0ri/projects/rora/backend-logic/.env", "DATABASE_URL"), null, fn);
export const svc = (fn) => ro(readUrl("/home/iamnaym0ri/projects/rora/backend-logic/.env", "DATABASE_URL"), "service_role", fn);
