#!/usr/bin/env node
// PROTECTED FIELDS — seal existing rows in bounded, checkpointed batches.
//
//   node --env-file=/abs/.env scripts/protectedFieldsBackfill.mjs status
//   node --env-file=/abs/.env scripts/protectedFieldsBackfill.mjs run [--batch=200] [--max-batches=100] [--table=rora|pending_signups|email_verification_codes|oauth_identities|waitlist_signups]
//
// Fills `*_enc`, `*_bidx`, `age_band`, `is_minor` for rows that still lack
// them. Plaintext is NOT removed here — that is the sealed cutover, after the
// code that reads sealed values is deployed. Each batch is ordered by primary
// key from the last checkpoint, each row is one UPDATE guarded on the sealed
// column still being NULL (a concurrent write by the application wins), and
// a re-run simply finds fewer rows. Refuses to run without the deployment's
// active key ids being confirmed on the command line. No value is printed.

import pg from "pg";
import { keyringStatus, protectedDataReady, FAMILIES } from "../shared/protectedData.js";
import { ageDerivatives, emailIndex, normalizeEmail, sealBirthday, sealEmail } from "../roraArch/contracts/protectedFields.js";

const command = process.argv[2];
const args = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, ...v] = a.replace(/^--/, "").split("="); return [k, v.join("=") || true]; }));
const batchSize = Math.min(1000, Math.max(10, Number.parseInt(args.batch, 10) || 200));
const maxBatches = Math.max(1, Number.parseInt(args["max-batches"], 10) || 100);

/** One entry per table: which rows are pending, and how to seal one. */
export const TABLES = {
  rora: {
    key: "id",
    // Every account is visited, not only unsealed ones: while plaintext is
    // still authoritative (dual), an address changed by code that predates the
    // sealed columns would leave a STALE index behind, and a stale index is a
    // lookup that answers the wrong account. The seal step compares and
    // rewrites only when the index no longer matches the plaintext.
    pending: "SELECT id, email, birth_date, email_bidx, birth_date_enc FROM rora WHERE id > $1 ORDER BY id LIMIT $2",
    seal(row) {
      const patch = {};
      const address = normalizeEmail(row.email);
      if (address && row.email_bidx !== emailIndex(address)) { patch.email_enc = sealEmail({ id: row.id, email: address }); patch.email_bidx = emailIndex(address); }
      const birthday = row.birth_date ? new Date(row.birth_date).toISOString().slice(0, 10) : null;
      if (birthday && !row.birth_date_enc) {
        const derived = ageDerivatives(birthday);
        patch.birth_date_enc = sealBirthday({ id: row.id, birthDate: birthday });
        patch.age_band = derived.ageBand; patch.is_minor = derived.isMinor;
      }
      return patch;
    },
    guard: "true",
  },
  pending_signups: {
    key: "id",
    pending: "SELECT id, email FROM pending_signups WHERE id > $1 AND email IS NOT NULL AND email_bidx IS NULL ORDER BY id LIMIT $2",
    seal(row) { const a = normalizeEmail(row.email); return a ? { email_enc: sealEmail({ table: "pending_signups", id: "flow", email: a }), email_bidx: emailIndex(a) } : {}; },
    guard: "email_bidx IS NULL",
  },
  email_verification_codes: {
    key: "id",
    pending: "SELECT id, email FROM email_verification_codes WHERE id > $1 AND email IS NOT NULL AND email_bidx IS NULL ORDER BY id LIMIT $2",
    seal(row) { const a = normalizeEmail(row.email); return a ? { email_bidx: emailIndex(a) } : {}; },
    guard: "email_bidx IS NULL",
  },
  oauth_identities: {
    key: "id",
    pending: "SELECT id, user_id, provider, email FROM oauth_identities WHERE id > $1 AND email IS NOT NULL AND email_bidx IS NULL ORDER BY id LIMIT $2",
    seal(row) { const a = normalizeEmail(row.email); return a ? { email_enc: sealEmail({ table: "oauth_identities", id: `${row.user_id}:${row.provider}`, email: a }), email_bidx: emailIndex(a) } : {}; },
    guard: "email_bidx IS NULL",
  },
  waitlist_signups: {
    key: "id",
    pending: "SELECT id, email FROM waitlist_signups WHERE id > $1 AND email IS NOT NULL AND email_bidx IS NULL ORDER BY id LIMIT $2",
    seal(row) { const a = normalizeEmail(row.email); return a ? { email_enc: sealEmail({ table: "waitlist_signups", id: "signup", email: a }), email_bidx: emailIndex(a) } : {}; },
    guard: "email_bidx IS NULL",
  },
};

export async function backfillTable(db, name, { batch = batchSize, limitBatches = maxBatches } = {}) {
  const spec = TABLES[name];
  if (!spec) throw new Error(`unknown table ${name}`);
  let checkpoint = 0; let sealed = 0; let skipped = 0; let batches = 0;
  for (; batches < limitBatches; batches += 1) {
    const { rows } = await db.query(spec.pending, [checkpoint, batch]);
    if (!rows.length) break;
    for (const row of rows) {
      checkpoint = row[spec.key];
      const patch = spec.seal(row);
      const columns = Object.keys(patch);
      if (!columns.length) { skipped += 1; continue; }
      const sets = columns.map((c, i) => `${c} = $${i + 2}`).join(", ");
      const { rowCount } = await db.query(`UPDATE ${name} SET ${sets} WHERE ${spec.key} = $1 AND ${spec.guard}`, [row[spec.key], ...columns.map((c) => patch[c])]);
      if (rowCount) sealed += 1; else skipped += 1;
    }
  }
  return { table: name, batches, sealed, skipped, lastKey: checkpoint };
}

function connect() {
  const url = String(process.env.DATABASE_URL || "").trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  return new pg.Client({ connectionString: url, application_name: "rora_protected_fields_backfill", statement_timeout: 30_000 });
}

async function main() {
  if (!["status", "run"].includes(command)) { console.error("usage: protectedFieldsBackfill.mjs status|run"); process.exit(2); }
  const db = connect();
  await db.connect();
  try {
    const progress = (await db.query("SELECT protected_fields_progress_v1() AS p")).rows[0].p;
    if (command === "status") { console.log(JSON.stringify({ keys: { data: keyringStatus().data, index: keyringStatus().index }, progress }, null, 2)); return; }
    if (!protectedDataReady([FAMILIES.DATA, FAMILIES.INDEX])) throw new Error("RORA_DATA_KEY_ACTIVE and RORA_INDEX_KEY_ACTIVE must be configured");
    const expected = `${keyringStatus().data.active}/${keyringStatus().index.active}`;
    if (args["confirm-deployment-keys"] !== expected) throw new Error(`refusing: pass --confirm-deployment-keys=${expected} to confirm these are the ids the deployment reads`);
    const names = args.table ? [String(args.table)] : Object.keys(TABLES);
    const results = [];
    for (const name of names) {
      const result = await backfillTable(db, name);
      results.push(result);
      console.log(JSON.stringify(result));
    }
    console.log(JSON.stringify({ done: true, before: progress, after: (await db.query("SELECT protected_fields_progress_v1() AS p")).rows[0].p }, null, 2));
  } finally {
    await db.end();
  }
}

if (process.argv[1] && new URL(import.meta.url).pathname === (await import("node:path")).resolve(process.argv[1])) {
  main().catch((err) => { console.error(JSON.stringify({ error: err.code || err.message })); process.exit(1); });
}
