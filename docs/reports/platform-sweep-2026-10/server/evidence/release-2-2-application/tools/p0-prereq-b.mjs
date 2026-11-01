// PLATFORM-SWEEP release 2.2 §3.1: the two prerequisite reads that p0-prereq.mjs could not answer as the audit role
// (42501 on schema storage; information_schema hides columns without a privilege), asked through pg_catalog instead.
// Audit role only, one READ ONLY transaction, rolled back. Names, booleans, counts.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-ps-release22/src/backend-logic/package.json");
const pg = require("pg"); const dotenv = require("dotenv");
const env = dotenv.parse(fs.readFileSync(`${process.env.HOME}/.config/rora-sweep/audit-db.env`));
const c = new pg.Client({ connectionString: env.AUDIT_DATABASE_URL, application_name: "rora-release22-p0-prereq-b" });
await c.connect(); const out = { at: new Date().toISOString(), queries: [] };
try {
  await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  out.readOnly = (await c.query("SHOW transaction_read_only")).rows[0].transaction_read_only; if (out.readOnly !== "on") throw Error("not read-only");
  out.role = (await c.query("SELECT current_user u")).rows[0].u; if (out.role !== "rora_audit_ro") throw Error("not the audit role");
  const run = async (label, sql) => { const rows = (await c.query(sql)).rows; out.queries.push({ label, sql, rows }); console.log(label, JSON.stringify(rows)); };
  await run("[24] tables present (pg_class by schema and name)", `SELECT n.nspname||'.'||c.relname AS rel, c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE (n.nspname, c.relname) IN (('storage','objects'),('public','owned_media_objects'),('public','media_storage_references'),('public','media_storage_fences'),('public','child_safety_preserved_media')) ORDER BY 1`);
  await run("[24] columns the tick and fence read exist (pg_attribute)", `SELECT n.nspname||'.'||c.relname AS rel, array_agg(a.attname ORDER BY a.attname) cols FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE NOT a.attisdropped AND a.attnum > 0 AND ((n.nspname = 'storage' AND c.relname = 'objects' AND a.attname IN ('bucket_id','name','created_at','metadata'))
        OR (n.nspname = 'public' AND c.relname = 'owned_media_objects' AND a.attname IN ('bucket','object_key','owner_user_id','deleted_at'))
        OR (n.nspname = 'public' AND c.relname = 'media_storage_references' AND a.attname IN ('bucket','object_key','active','source_table','owner_user_id'))
        OR (n.nspname = 'public' AND c.relname = 'media_storage_fences' AND a.attname IN ('bucket','object_key','state'))
        OR (n.nspname = 'public' AND c.relname = 'child_safety_preserved_media' AND a.attname IN ('bucket','object_key','preserve_until'))) GROUP BY 1 ORDER BY 1`);
  await run("[25] account_deletion_requests columns cleanup_user_id, status (pg_attribute)", `SELECT array_agg(attname ORDER BY attname) cols FROM pg_attribute WHERE attrelid = 'public.account_deletion_requests'::regclass AND NOT attisdropped AND attname IN ('cleanup_user_id','status')`);
  await run("[25] channel_hub_send_receipts columns the triggers read (pg_attribute)", `SELECT array_agg(attname ORDER BY attname) cols FROM pg_attribute WHERE attrelid = 'public.channel_hub_send_receipts'::regclass AND NOT attisdropped AND attname IN ('actor_user_id','verse_id','action_id','room_id','channel_id','sender_subaccount_id','created_at')`);
} finally { await c.query("ROLLBACK").catch(() => {}); await c.end(); }
fs.writeFileSync("/home/iamnaym0ri/rora-ps-release22/p0/prereq-b.json", JSON.stringify(out, null, 1) + "\n");
