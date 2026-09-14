#!/usr/bin/env node
// PROTECTED CONVERSATIONS — seal, retire and (for a rollback) restore message
// bodies and their copies in bounded, checkpointed batches.
//
//   node --env-file=/abs/.env scripts/protectedConversationsBackfill.mjs status
//   node --env-file=/abs/.env scripts/protectedConversationsBackfill.mjs run     --confirm-deployment-key=k1 [--batch=200] [--max-batches=100] [--table=<name>]
//   node --env-file=/abs/.env scripts/protectedConversationsBackfill.mjs retire  --confirm-deployment-key=k1 --confirm-sealed-reads-live [--table=<name>]
//   node --env-file=/abs/.env scripts/protectedConversationsBackfill.mjs restore --confirm-deployment-key=k1 --confirm-rollback [--table=<name>]
//
// `run` adds an envelope beside each readable body and leaves the readable
// copy (dual). `retire` empties a readable copy only after its envelope has
// been OPENED and found equal to it; a corrupted or stale envelope is reported
// and left alone. `restore` is the rollback: readable copies are written back
// from their envelopes. Markers (`[attachment]`, `[media]`) are not content.
//
// Every write is a compare-and-set on the exact text it was computed from, so
// an edit that lands between the read and the write (by the new code or by an
// older instance during a rolling deploy) makes the write miss; it is counted
// as `raced` and sealed by the next run. The database treats these writes as
// representation-only (protected_representation_only_v1), so block, deletion
// and media guards neither refuse them nor fire their side effects. No value
// is printed.

import pg from "pg";
import { keyringStatus, protectedDataReady, FAMILIES } from "../shared/protectedData.js";
import { CONTENT_MARKERS, isContentMarker, openActivityRow, openMessage, sealActivityPreview, sealMessage } from "../roraArch/contracts/protectedConversations.js";

const command = process.argv[2];
const args = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, ...v] = a.replace(/^--/, "").split("="); return [k, v.join("=") || true]; }));
const batchSize = Math.min(1000, Math.max(1, Number.parseInt(args.batch, 10) || 200));
const maxBatches = Math.max(1, Number.parseInt(args["max-batches"], 10) || 100);
const markers = CONTENT_MARKERS.map((m) => `'${m}'`).join(", ");
const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

const readable = (text) => text !== null && text !== undefined && String(text).trim() !== "" && !isContentMarker(text);

/** One entry per table: the key, how to find rows, and the column pair. */
export const TABLES = {
  dm_messages: { key: "id", start: ZERO_UUID, cast: "uuid", plain: "content", sealed: "content_enc", empty: null },
  verse_chat_messages: { key: "id", start: ZERO_UUID, cast: "uuid", plain: "content", sealed: "content_enc", empty: "" },
  main_messages: { key: "id", start: 0, cast: "bigint", plain: "body", sealed: "body_enc", empty: "" },
  dm_threads: { key: "id", start: ZERO_UUID, cast: "uuid", plain: "last_message_text", sealed: "last_message_text_enc", empty: null },
  verse_activity_events: { key: "id", start: 0, cast: "bigint", activity: true },
};

function failureCode(error) {
  const code = error?.code || error?.message || "error";
  return /^[a-zA-Z0-9_]{1,80}$/.test(code) ? code : "error";
}

async function forEachRow(db, spec, sql, limitBatches, batch, visit) {
  let checkpoint = spec.start; let batches = 0;
  for (; batches < limitBatches; batches += 1) {
    const { rows } = await db.query(sql, [checkpoint, batch]);
    if (!rows.length) break;
    for (const row of rows) { checkpoint = row[spec.key]; await visit(row); }
  }
  return batches;
}

// ─── Sealing ─────────────────────────────────────────────────────────────────

export async function backfillTable(db, name, { batch = batchSize, limitBatches = maxBatches, beforeUpdate = null } = {}) {
  const spec = TABLES[name];
  if (!spec) throw new Error(`unknown table ${name}`);
  const stats = { table: name, batches: 0, sealed: 0, skipped: 0, raced: 0, failed: 0, failures: [] };
  const fail = (row, error) => { stats.failed += 1; if (stats.failures.length < 20) stats.failures.push({ key: String(row[spec.key]), code: failureCode(error) }); };
  if (spec.activity) {
    const sql = `SELECT id, recipient_sub_acc_id, object_type, object_id, payload ->> 'messagePreview' AS preview FROM verse_activity_events
      WHERE id > $1::bigint AND NOT (payload ? 'messagePreviewEnc') AND (payload ->> 'messagePreview') IS NOT NULL
        AND btrim(payload ->> 'messagePreview') NOT IN ('', ${markers}) ORDER BY id LIMIT $2`;
    stats.batches = await forEachRow(db, spec, sql, limitBatches, batch, async (row) => {
      try {
        const envelope = sealActivityPreview({ recipientSubAccId: row.recipient_sub_acc_id, objectType: row.object_type, objectId: row.object_id, text: row.preview });
        if (!envelope) { stats.skipped += 1; return; }
        if (beforeUpdate) await beforeUpdate(row);
        const { rowCount } = await db.query(
          `UPDATE verse_activity_events SET payload = payload || jsonb_build_object('messagePreviewEnc', $2::text)
            WHERE id = $1 AND NOT (payload ? 'messagePreviewEnc') AND (payload ->> 'messagePreview') IS NOT DISTINCT FROM $3`,
          [row.id, envelope, row.preview]);
        if (rowCount) stats.sealed += 1; else stats.raced += 1;
      } catch (error) { fail(row, error); }
    });
    return stats;
  }
  const sql = `SELECT ${spec.key}, ${spec.plain} AS plain FROM ${name}
    WHERE ${spec.key} > $1::${spec.cast} AND ${spec.sealed} IS NULL AND ${spec.plain} IS NOT NULL AND btrim(${spec.plain}) NOT IN ('', ${markers})
    ORDER BY ${spec.key} LIMIT $2`;
  stats.batches = await forEachRow(db, spec, sql, limitBatches, batch, async (row) => {
    try {
      const envelope = sealMessage({ table: name, id: row[spec.key], text: row.plain });
      if (!envelope) { stats.skipped += 1; return; }
      if (beforeUpdate) await beforeUpdate(row);
      const { rowCount } = await db.query(
        `UPDATE ${name} SET ${spec.sealed} = $2 WHERE ${spec.key} = $1 AND ${spec.sealed} IS NULL AND ${spec.plain} IS NOT DISTINCT FROM $3`,
        [row[spec.key], envelope, row.plain]);
      if (rowCount) stats.sealed += 1; else stats.raced += 1;
    } catch (error) { fail(row, error); }
  });
  return stats;
}

// ─── Retirement ──────────────────────────────────────────────────────────────

export async function retireTable(db, name, { batch = batchSize, limitBatches = maxBatches, beforeUpdate = null } = {}) {
  const spec = TABLES[name];
  if (!spec) throw new Error(`unknown table ${name}`);
  const stats = { retirement: name, batches: 0, retired: 0, raced: 0, refused: 0, failed: 0, reasons: {}, failures: [] };
  const refuse = (reason) => { stats.refused += 1; stats.reasons[reason] = (stats.reasons[reason] || 0) + 1; };
  const fail = (row, error) => { stats.failed += 1; const code = failureCode(error); stats.reasons[code] = (stats.reasons[code] || 0) + 1; if (stats.failures.length < 20) stats.failures.push({ key: String(row[spec.key]), code }); };
  if (spec.activity) {
    const sql = `SELECT id, recipient_sub_acc_id, object_type, object_id, payload FROM verse_activity_events
      WHERE id > $1::bigint AND (payload ->> 'messagePreview') IS NOT NULL AND btrim(payload ->> 'messagePreview') NOT IN ('', ${markers}) ORDER BY id LIMIT $2`;
    stats.batches = await forEachRow(db, spec, sql, limitBatches, batch, async (row) => {
      try {
        const readableText = row.payload.messagePreview;
        const envelope = row.payload.messagePreviewEnc;
        if (!envelope) { refuse("unsealed"); return; }
        if (openActivityRow({ row }).payload.messagePreview !== readableText) { refuse("envelope_mismatch"); return; }
        if (beforeUpdate) await beforeUpdate(row);
        const { rowCount } = await db.query(
          `UPDATE verse_activity_events SET payload = jsonb_set(payload, '{messagePreview}', 'null'::jsonb)
            WHERE id = $1 AND (payload ->> 'messagePreview') IS NOT DISTINCT FROM $2 AND (payload ->> 'messagePreviewEnc') IS NOT DISTINCT FROM $3`,
          [row.id, readableText, envelope]);
        if (rowCount) stats.retired += 1; else stats.raced += 1;
      } catch (error) { fail(row, error); }
    });
    return stats;
  }
  const sql = `SELECT ${spec.key}, ${spec.plain} AS plain, ${spec.sealed} AS enc FROM ${name}
    WHERE ${spec.key} > $1::${spec.cast} AND ${spec.plain} IS NOT NULL AND btrim(${spec.plain}) NOT IN ('', ${markers})
    ORDER BY ${spec.key} LIMIT $2`;
  stats.batches = await forEachRow(db, spec, sql, limitBatches, batch, async (row) => {
    try {
      if (!row.enc) { refuse("unsealed"); return; }
      if (openMessage({ table: name, id: row[spec.key], sealed: row.enc }) !== row.plain) { refuse("envelope_mismatch"); return; }
      if (beforeUpdate) await beforeUpdate(row);
      const { rowCount } = await db.query(
        `UPDATE ${name} SET ${spec.plain} = $2 WHERE ${spec.key} = $1 AND ${spec.plain} IS NOT DISTINCT FROM $3 AND ${spec.sealed} IS NOT DISTINCT FROM $4`,
        [row[spec.key], spec.empty, row.plain, row.enc]);
      if (rowCount) stats.retired += 1; else stats.raced += 1;
    } catch (error) { fail(row, error); }
  });
  return stats;
}

// ─── Restoration (rollback) ─────────────────────────────────────────────────

export async function restoreTable(db, name, { batch = batchSize, limitBatches = maxBatches } = {}) {
  const spec = TABLES[name];
  if (!spec) throw new Error(`unknown table ${name}`);
  const stats = { restoration: name, batches: 0, restored: 0, raced: 0, failed: 0, failures: [] };
  const fail = (row, error) => { stats.failed += 1; if (stats.failures.length < 20) stats.failures.push({ key: String(row[spec.key]), code: failureCode(error) }); };
  if (spec.activity) {
    const sql = `SELECT id, recipient_sub_acc_id, object_type, object_id, payload FROM verse_activity_events
      WHERE id > $1::bigint AND (payload ? 'messagePreviewEnc') AND coalesce(btrim(payload ->> 'messagePreview'), '') = '' ORDER BY id LIMIT $2`;
    stats.batches = await forEachRow(db, spec, sql, limitBatches, batch, async (row) => {
      try {
        const text = openActivityRow({ row }).payload.messagePreview;
        const { rowCount } = await db.query(
          `UPDATE verse_activity_events SET payload = jsonb_set(payload, '{messagePreview}', to_jsonb($2::text))
            WHERE id = $1 AND coalesce(btrim(payload ->> 'messagePreview'), '') = '' AND (payload ->> 'messagePreviewEnc') IS NOT DISTINCT FROM $3`,
          [row.id, text, row.payload.messagePreviewEnc]);
        if (rowCount) stats.restored += 1; else stats.raced += 1;
      } catch (error) { fail(row, error); }
    });
    return stats;
  }
  const sql = `SELECT ${spec.key}, ${spec.sealed} AS enc FROM ${name}
    WHERE ${spec.key} > $1::${spec.cast} AND ${spec.sealed} IS NOT NULL AND coalesce(btrim(${spec.plain}), '') = '' ORDER BY ${spec.key} LIMIT $2`;
  stats.batches = await forEachRow(db, spec, sql, limitBatches, batch, async (row) => {
    try {
      const text = openMessage({ table: name, id: row[spec.key], sealed: row.enc });
      if (!readable(text)) { stats.failed += 1; return; }
      const { rowCount } = await db.query(
        `UPDATE ${name} SET ${spec.plain} = $2 WHERE ${spec.key} = $1 AND coalesce(btrim(${spec.plain}), '') = '' AND ${spec.sealed} IS NOT DISTINCT FROM $3`,
        [row[spec.key], text, row.enc]);
      if (rowCount) stats.restored += 1; else stats.raced += 1;
    } catch (error) { fail(row, error); }
  });
  return stats;
}

function connect() {
  const url = String(process.env.DATABASE_URL || "").trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  return new pg.Client({ connectionString: url, application_name: "rora_protected_conversations_backfill", statement_timeout: 60_000 });
}

async function main() {
  if (!["status", "run", "retire", "restore"].includes(command)) { console.error("usage: protectedConversationsBackfill.mjs status|run|retire|restore"); process.exit(2); }
  const db = connect();
  await db.connect();
  try {
    const before = (await db.query("SELECT protected_conversations_progress_v1() AS p")).rows[0].p;
    if (command === "status") { console.log(JSON.stringify({ keys: { data: keyringStatus().data }, progress: before }, null, 2)); return; }
    if (!protectedDataReady([FAMILIES.DATA])) throw new Error("RORA_DATA_KEY_ACTIVE must be configured");
    const expected = keyringStatus().data.active;
    if (args["confirm-deployment-key"] !== expected) throw new Error(`refusing: pass --confirm-deployment-key=${expected} to confirm this is the id the deployment reads`);
    const names = args.table ? [String(args.table)] : Object.keys(TABLES);
    const outcome = [];
    if (command === "retire") {
      if (args["confirm-sealed-reads-live"] !== true) throw new Error("refusing: pass --confirm-sealed-reads-live once every serving instance runs RORA_PROTECTED_CONVERSATIONS=sealed");
      for (const name of names) { const r = await retireTable(db, name); outcome.push(r); console.log(JSON.stringify(r)); }
    } else if (command === "restore") {
      if (args["confirm-rollback"] !== true) throw new Error("refusing: pass --confirm-rollback to write readable copies back from their envelopes");
      for (const name of names) { const r = await restoreTable(db, name); outcome.push(r); console.log(JSON.stringify(r)); }
    } else {
      for (const name of names) { const r = await backfillTable(db, name); outcome.push(r); console.log(JSON.stringify(r)); }
    }
    const incomplete = outcome.some((r) => r.failed > 0 || r.raced > 0 || r.refused > 0);
    console.log(JSON.stringify({ done: true, command, incomplete, before, after: (await db.query("SELECT protected_conversations_progress_v1() AS p")).rows[0].p }, null, 2));
    if (incomplete) process.exitCode = 3;
  } finally {
    await db.end();
  }
}

if (process.argv[1] && new URL(import.meta.url).pathname === (await import("node:path")).resolve(process.argv[1])) {
  main().catch((err) => { console.error(JSON.stringify({ error: failureCode(err) })); process.exit(1); });
}
