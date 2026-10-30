// PLATFORM-SWEEP §1.3 (owner, 28 Oct): read-only catalog client (method from O16). Credentials are parsed into a
// local object from the backend's existing .env and handed to pg; nothing from
// it is printed, logged or written. Every session is one READ ONLY transaction
// that is rolled back; it refuses to run a query unless transaction_read_only=on.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json");
const dotenv = require("dotenv");
const pg = require("pg");

// PS-OPS-INFRA-048 (migration 14): the dedicated read-only role rora_audit_ro is used whenever its login file exists
// (~/.config/rora-sweep/audit-db.env, AUDIT_DATABASE_URL, mode 600, written by the owner after setting its password).
// Until release 2 creates the role, the privileged backend copy is the fallback, and every result says which identity
// read it. The owner removes the privileged copy after release 2; from then on only the audit role can be used.
const AUDIT_FILE = `${process.env.HOME}/.config/rora-sweep/audit-db.env`;
const PRIVILEGED_FILE = "/home/iamnaym0ri/projects/rora/backend-logic/.env";
function connectionSetting() {
  if (fs.existsSync(AUDIT_FILE)) {
    const mode = fs.statSync(AUDIT_FILE).mode & 0o077;
    if (mode) throw new Error("audit login file is readable by others; refusing (chmod 600)");
    const env = dotenv.parse(fs.readFileSync(AUDIT_FILE));
    if (!env.AUDIT_DATABASE_URL) throw new Error("audit login file has no AUDIT_DATABASE_URL");
    return { connectionString: env.AUDIT_DATABASE_URL, identity: "audit" };
  }
  if (process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE === "1") throw new Error("audit login file absent; refusing the privileged fallback");
  const env = dotenv.parse(fs.readFileSync(PRIVILEGED_FILE));
  return { connectionString: env.DATABASE_URL, identity: "privileged-fallback" };
}

export async function withReadOnly(fn) {
  const { connectionString, identity } = connectionSetting();
  if (!connectionString) throw new Error("no connection setting");
  const client = new pg.Client({ connectionString, application_name: "rora-sweep-readonly", statement_timeout: 30000 });
  try {
    await client.connect();
  } catch (err) {
    throw new Error(`connect failed (${err.code || err.name})`);
  }
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const ro = (await client.query("SHOW transaction_read_only")).rows[0].transaction_read_only;
    if (ro !== "on") throw new Error("transaction is not read-only; refusing");
    await client.query("SET LOCAL statement_timeout = '30s'");
    const startedAt = (await client.query("SELECT clock_timestamp() t")).rows[0].t;
    const sessionRole = (await client.query("SELECT current_user AS r")).rows[0].r;
    const q = async (label, sql, params = []) => {
      await client.query("SAVEPOINT q");
      try {
        const r = await client.query(sql, params);
        await client.query("RELEASE SAVEPOINT q");
        return { label, ok: true, rows: r.rows, rowCount: r.rowCount };
      } catch (err) {
        await client.query("ROLLBACK TO SAVEPOINT q");
        return { label, ok: false, code: err.code, message: String(err.message).slice(0, 160) };
      }
    };
    return { startedAt, readOnly: ro, identity, sessionRole, result: await fn(q) };
  } finally {
    await client.query("ROLLBACK").catch(() => {});
    await client.end().catch(() => {});
  }
}
