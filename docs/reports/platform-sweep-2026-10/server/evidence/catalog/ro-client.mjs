// PLATFORM-SWEEP §1.3 (owner, 28 Oct): read-only catalog client (method from O16). Credentials are parsed into a
// local object from the backend's existing .env and handed to pg; nothing from
// it is printed, logged or written. Every session is one READ ONLY transaction
// that is rolled back; it refuses to run a query unless transaction_read_only=on.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json");
const dotenv = require("dotenv");
const pg = require("pg");

export async function withReadOnly(fn) {
  const env = dotenv.parse(fs.readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env"));
  const connectionString = env.DATABASE_URL;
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
    return { startedAt, readOnly: ro, result: await fn(q) };
  } finally {
    await client.query("ROLLBACK").catch(() => {});
    await client.end().catch(() => {});
  }
}
