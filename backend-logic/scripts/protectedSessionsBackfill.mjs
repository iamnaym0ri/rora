#!/usr/bin/env node
// PROTECTED SESSIONS — seal the legacy rows without waiting for expiry.
//
//   node --env-file=/abs/path/.env scripts/protectedSessionsBackfill.mjs status
//   node --env-file=/abs/path/.env scripts/protectedSessionsBackfill.mjs run [--batch=100] [--max-batches=50]
//
// The store upgrades a legacy row the first time it is read, so this job is
// optional: a legacy row that is never read again expires within 30 days.
// Running it shortens the transition so `RORA_SESSION_LEGACY_READS=false` can
// be set sooner. It is restartable and idempotent: each batch takes the next
// legacy rows by key, seals each one under its hashed key in the same
// transaction that deletes the raw row, and a re-run simply finds fewer rows.
//
// Requires the SAME data key the deployment uses (RORA_DATA_KEY_ACTIVE +
// material) — read from the env file in-process. If the key differs from the
// deployment's, the sealed rows would be unreadable in production, which is
// why the job refuses to run unless `--confirm-deployment-key=<active id>`
// names the id it finds. No session content is printed.

import pg from "pg";
import { keyringStatus, protectedDataReady, FAMILIES } from "../shared/protectedData.js";
import { encodeSessionRow, decodeSessionRow, sessionRowKey } from "../roraArch/services/protectedSessionStore.js";

const args = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, ...v] = a.replace(/^--/, "").split("="); return [k, v.join("=") || true]; }));
const command = process.argv[2];
const batchSize = Math.min(500, Math.max(10, Number.parseInt(args.batch, 10) || 100));
const maxBatches = Math.max(1, Number.parseInt(args["max-batches"], 10) || 50);

function connect() {
  const url = String(process.env.SESSION_DATABASE_URL || process.env.DATABASE_URL || "").trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  return new pg.Client({ connectionString: url, application_name: "rora_protected_sessions_backfill", statement_timeout: 30_000 });
}

async function status(db) {
  const { rows } = await db.query(
    "SELECT count(*) FILTER (WHERE (sess->>'enc') IS NULL)::int AS legacy, count(*) FILTER (WHERE (sess->>'enc') IS NOT NULL)::int AS sealed, count(*) FILTER (WHERE expire <= now())::int AS expired FROM public.session",
  );
  return rows[0];
}

async function main() {
  if (!["status", "run"].includes(command)) { console.error("usage: protectedSessionsBackfill.mjs status|run"); process.exit(2); }
  const db = connect();
  await db.connect();
  try {
    const before = await status(db);
    if (command === "status") { console.log(JSON.stringify({ keys: keyringStatus().data, rows: before }, null, 2)); return; }

    if (!protectedDataReady([FAMILIES.DATA])) throw new Error("RORA_DATA_KEY_ACTIVE is not configured in this environment");
    const active = keyringStatus().data.active;
    if (args["confirm-deployment-key"] !== active) {
      throw new Error(`refusing: pass --confirm-deployment-key=${active} to confirm this is the key the deployment reads`);
    }

    let sealed = 0; let skipped = 0; let batches = 0;
    for (; batches < maxBatches; batches += 1) {
      const { rows } = await db.query(
        "SELECT sid, sess, expire FROM public.session WHERE (sess->>'enc') IS NULL AND expire > now() ORDER BY sid LIMIT $1",
        [batchSize],
      );
      if (!rows.length) break;
      for (const row of rows) {
        let decoded;
        try { decoded = decodeSessionRow(row.sess, row.sid, { legacyReads: true }); } catch { skipped += 1; continue; }
        const key = sessionRowKey(row.sid);
        const envelope = encodeSessionRow(decoded.sess, key);
        await db.query("BEGIN");
        try {
          await db.query(
            "INSERT INTO public.session (sid, sess, expire) VALUES ($1, $2::json, $3) ON CONFLICT (sid) DO UPDATE SET sess = EXCLUDED.sess, expire = EXCLUDED.expire",
            [key, JSON.stringify(envelope), row.expire],
          );
          await db.query("DELETE FROM public.session WHERE sid = $1 AND (sess->>'enc') IS NULL", [row.sid]);
          await db.query("COMMIT");
          sealed += 1;
        } catch (err) {
          await db.query("ROLLBACK").catch(() => {});
          throw err;
        }
      }
      console.log(JSON.stringify({ batch: batches + 1, sealed, skipped }));
    }
    const after = await status(db);
    console.log(JSON.stringify({ done: true, batches, sealed, skipped, before, after }, null, 2));
  } finally {
    await db.end();
  }
}

main().catch((err) => { console.error(JSON.stringify({ error: err.code || err.message })); process.exit(1); });
