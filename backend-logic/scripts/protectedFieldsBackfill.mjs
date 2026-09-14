#!/usr/bin/env node
// PROTECTED FIELDS — seal, retire and (for a rollback) restore private
// identifiers, birthdays and address copies in bounded, checkpointed batches.
//
//   node --env-file=/abs/.env scripts/protectedFieldsBackfill.mjs status
//   node --env-file=/abs/.env scripts/protectedFieldsBackfill.mjs run     --confirm-deployment-keys=k1/k1 [--batch=200] [--max-batches=100] [--table=<name>]
//   node --env-file=/abs/.env scripts/protectedFieldsBackfill.mjs retire  --confirm-deployment-keys=k1/k1 --confirm-sealed-reads-live [--table=<name>]
//   node --env-file=/abs/.env scripts/protectedFieldsBackfill.mjs restore --confirm-deployment-keys=k1/k1 --confirm-rollback [--table=<name>]
//
// `run` fills the sealed/index columns and leaves every readable value in
// place (dual). `retire` empties a readable value only after its envelope has
// been OPENED and found equal to it, and its index found to match — a
// corrupted or stale envelope is reported, never retired over. `restore` is the
// rollback: it writes readable values back from their envelopes, so an
// application that cannot read sealed columns works again without data loss.
//
// Every write is a compare-and-set on exactly the values it was computed from:
// a concurrent change by the application (or by older code during a rolling
// deploy) makes the write miss, is counted as `raced`, and is picked up by the
// next run. A batch interrupted part-way leaves every row either converted or
// untouched. No value is printed.

import pg from "pg";
import { keyringStatus, protectedDataReady, FAMILIES } from "../shared/protectedData.js";
import { ageDerivatives, emailIndex, emailIndexCandidates, normalizeEmail, openBirthday, openEmail, sealBirthday, sealEmail } from "../roraArch/contracts/protectedFields.js";
import { openReservationEmail, openReservationRequestEmail } from "../roraArch/contracts/reservationEmail.js";

const command = process.argv[2];
const args = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, ...v] = a.replace(/^--/, "").split("="); return [k, v.join("=") || true]; }));
const batchSize = Math.min(1000, Math.max(1, Number.parseInt(args.batch, 10) || 200));
const maxBatches = Math.max(1, Number.parseInt(args["max-batches"], 10) || 100);

const sealedAddress = (table, id, email) => ({ enc: sealEmail({ table, id, email }), bidx: emailIndex(email) });

// ─── Sealing ─────────────────────────────────────────────────────────────────
// `cas` lists [SQL expression, row key] pairs the UPDATE must still match.

export const TABLES = {
  rora: {
    key: "id",
    // Every account is visited, not only unsealed ones: while plaintext is
    // authoritative, an address changed by code that predates the sealed
    // columns leaves a STALE index, and a stale index answers the wrong
    // account. The seal step rewrites only what no longer matches.
    pending: "SELECT id, email, email_enc, email_bidx, birth_date::text AS birth_date, birth_date_enc FROM rora WHERE id > $1 ORDER BY id LIMIT $2",
    seal(row) {
      const patch = {};
      const address = normalizeEmail(row.email);
      if (address && (row.email_bidx !== emailIndex(address) || !row.email_enc)) {
        const s = sealedAddress("rora", row.id, address); patch.email_enc = s.enc; patch.email_bidx = s.bidx;
      }
      if (row.birth_date && !row.birth_date_enc) {
        // The database recomputes the derivatives from the readable date on this
        // write (age_derivatives_guard); they are supplied for databases without it.
        const derived = ageDerivatives(row.birth_date);
        patch.birth_date_enc = sealBirthday({ id: row.id, birthDate: row.birth_date });
        patch.age_band = derived.ageBand; patch.is_minor = derived.isMinor;
      }
      return patch;
    },
    cas: [["email", "email"], ["email_bidx", "email_bidx"], ["email_enc", "email_enc"], ["birth_date::text", "birth_date"], ["birth_date_enc", "birth_date_enc"]],
  },
  // pending_signups is keyed by its uuid token (there is no id column in production).
  pending_signups: {
    key: "token", start: "00000000-0000-0000-0000-000000000000",
    pending: "SELECT token, email FROM pending_signups WHERE token > $1::uuid AND email IS NOT NULL AND email_bidx IS NULL ORDER BY token LIMIT $2",
    seal(row) { const a = normalizeEmail(row.email); if (!a) return {}; const s = sealedAddress("pending_signups", "flow", a); return { email_enc: s.enc, email_bidx: s.bidx }; },
    cas: [["email", "email"], ["email_bidx", null]],
  },
  email_verification_codes: {
    key: "id",
    pending: "SELECT id, email FROM email_verification_codes WHERE id > $1 AND email IS NOT NULL AND email_bidx IS NULL ORDER BY id LIMIT $2",
    seal(row) { const a = normalizeEmail(row.email); return a ? { email_bidx: emailIndex(a) } : {}; },
    cas: [["email", "email"], ["email_bidx", null]],
  },
  oauth_identities: {
    key: "id",
    pending: "SELECT id, user_id, provider, email FROM oauth_identities WHERE id > $1 AND email IS NOT NULL AND email_bidx IS NULL ORDER BY id LIMIT $2",
    seal(row) { const a = normalizeEmail(row.email); if (!a) return {}; const s = sealedAddress("oauth_identities", `${row.user_id}:${row.provider}`, a); return { email_enc: s.enc, email_bidx: s.bidx }; },
    cas: [["email", "email"], ["email_bidx", null]],
  },
  waitlist_signups: {
    key: "id",
    pending: "SELECT id, email FROM waitlist_signups WHERE id > $1 AND email IS NOT NULL AND email_bidx IS NULL ORDER BY id LIMIT $2",
    seal(row) { const a = normalizeEmail(row.email); if (!a) return {}; const s = sealedAddress("waitlist_signups", "signup", a); return { email_enc: s.enc, email_bidx: s.bidx }; },
    cas: [["email", "email"], ["email_bidx", null]],
  },
  username_reservations: {
    key: "id",
    pending: "SELECT id, reserved_for_email FROM username_reservations WHERE id > $1 AND reserved_for_email IS NOT NULL AND reserved_for_email_bidx IS NULL ORDER BY id LIMIT $2",
    seal(row) { const a = normalizeEmail(row.reserved_for_email); if (!a) return {}; const s = sealedAddress("username_reservations", "reservation", a); return { reserved_for_email_enc: s.enc, reserved_for_email_bidx: s.bidx }; },
    cas: [["reserved_for_email", "reserved_for_email"], ["reserved_for_email_bidx", null]],
  },
  username_reservation_requests: {
    key: "id",
    pending: "SELECT id, kickstarter_email FROM username_reservation_requests WHERE id > $1 AND kickstarter_email IS NOT NULL AND kickstarter_email_bidx IS NULL ORDER BY id LIMIT $2",
    seal(row) { const a = normalizeEmail(row.kickstarter_email); if (!a) return {}; const s = sealedAddress("username_reservation_requests", "request", a); return { kickstarter_email_enc: s.enc, kickstarter_email_bidx: s.bidx }; },
    cas: [["kickstarter_email", "kickstarter_email"], ["kickstarter_email_bidx", null]],
  },
};

// ─── Retirement ──────────────────────────────────────────────────────────────
// `check(row)` returns null when the readable value may be emptied, or a code
// saying why not. `set` is the SQL that empties it.

const addressCheck = (table, contextId) => (row) => {
  const address = normalizeEmail(row.plain);
  if (!row.enc || !row.bidx) return "unsealed";
  if (openEmail({ table, id: contextId(row), sealed: row.enc }) !== address) return "envelope_mismatch";
  if (!emailIndexCandidates(address).includes(row.bidx)) return "index_mismatch";
  return null;
};

export const RETIRE = {
  rora_email: {
    table: "rora", key: "id",
    pending: "SELECT id, email AS plain, email_enc AS enc, email_bidx AS bidx FROM rora WHERE id > $1 AND email IS NOT NULL ORDER BY id LIMIT $2",
    check: addressCheck("rora", (row) => row.id),
    set: "email = NULL",
    cas: [["email", "plain"], ["email_enc", "enc"], ["email_bidx", "bidx"]],
  },
  rora_birth_date: {
    table: "rora", key: "id",
    pending: "SELECT id, birth_date::text AS plain, birth_date_enc AS enc, age_band, is_minor FROM rora WHERE id > $1 AND birth_date IS NOT NULL ORDER BY id LIMIT $2",
    check(row) {
      if (!row.enc) return "unsealed";
      if (openBirthday({ id: row.id, sealed: row.enc }) !== row.plain) return "envelope_mismatch";
      const derived = ageDerivatives(row.plain);
      if (derived.ageBand !== row.age_band || derived.isMinor !== row.is_minor) return "derivatives_stale";
      return null;
    },
    // Stale derivatives are refreshed while the readable date still exists:
    // any write that touches them makes the database recompute from the date.
    async refresh(db, row) { await db.query("UPDATE rora SET age_band = NULL WHERE id = $1 AND birth_date IS NOT NULL", [row.id]); },
    set: "birth_date = NULL",
    cas: [["birth_date::text", "plain"], ["birth_date_enc", "enc"]],
  },
  pending_signups: {
    table: "pending_signups", key: "token", start: "00000000-0000-0000-0000-000000000000",
    pending: "SELECT token, email AS plain, email_enc AS enc, email_bidx AS bidx FROM pending_signups WHERE token > $1::uuid AND email IS NOT NULL ORDER BY token LIMIT $2",
    check: addressCheck("pending_signups", () => "flow"),
    set: "email = NULL",
    cas: [["email", "plain"], ["email_enc", "enc"], ["email_bidx", "bidx"]],
  },
  oauth_identities: {
    table: "oauth_identities", key: "id",
    pending: "SELECT id, user_id, provider, email AS plain, email_enc AS enc, email_bidx AS bidx FROM oauth_identities WHERE id > $1 AND email IS NOT NULL ORDER BY id LIMIT $2",
    check: addressCheck("oauth_identities", (row) => `${row.user_id}:${row.provider}`),
    set: "email = NULL",
    cas: [["email", "plain"], ["email_enc", "enc"], ["email_bidx", "bidx"]],
  },
  waitlist_signups: {
    table: "waitlist_signups", key: "id",
    pending: "SELECT id, email AS plain, email_enc AS enc, email_bidx AS bidx FROM waitlist_signups WHERE id > $1 AND email IS NOT NULL ORDER BY id LIMIT $2",
    check: addressCheck("waitlist_signups", () => "signup"),
    set: "email = NULL",
    cas: [["email", "plain"], ["email_enc", "enc"], ["email_bidx", "bidx"]],
  },
  email_verification_codes: {
    table: "email_verification_codes", key: "id",
    pending: "SELECT id, email AS plain, email_bidx AS bidx FROM email_verification_codes WHERE id > $1 AND email IS NOT NULL ORDER BY id LIMIT $2",
    check(row) { if (!row.bidx) return "unsealed"; return emailIndexCandidates(normalizeEmail(row.plain)).includes(row.bidx) ? null : "index_mismatch"; },
    set: "email = NULL",
    cas: [["email", "plain"], ["email_bidx", "bidx"]],
  },
  username_reservations: {
    table: "username_reservations", key: "id",
    pending: "SELECT id, reserved_for_email AS plain, reserved_for_email_enc AS enc, reserved_for_email_bidx AS bidx FROM username_reservations WHERE id > $1 AND reserved_for_email IS NOT NULL ORDER BY id LIMIT $2",
    check(row) {
      if (!row.enc || !row.bidx) return "unsealed";
      const address = normalizeEmail(row.plain);
      if (normalizeEmail(openReservationEmail({ reserved_for_email_enc: row.enc })) !== address) return "envelope_mismatch";
      return emailIndexCandidates(address).includes(row.bidx) ? null : "index_mismatch";
    },
    set: "reserved_for_email = NULL",
    cas: [["reserved_for_email", "plain"], ["reserved_for_email_enc", "enc"], ["reserved_for_email_bidx", "bidx"]],
  },
  username_reservation_requests: {
    table: "username_reservation_requests", key: "id",
    pending: "SELECT id, kickstarter_email AS plain, kickstarter_email_enc AS enc, kickstarter_email_bidx AS bidx FROM username_reservation_requests WHERE id > $1 AND kickstarter_email IS NOT NULL ORDER BY id LIMIT $2",
    check(row) {
      if (!row.enc || !row.bidx) return "unsealed";
      const address = normalizeEmail(row.plain);
      if (normalizeEmail(openReservationRequestEmail({ kickstarter_email_enc: row.enc })) !== address) return "envelope_mismatch";
      return emailIndexCandidates(address).includes(row.bidx) ? null : "index_mismatch";
    },
    set: "kickstarter_email = NULL",
    cas: [["kickstarter_email", "plain"], ["kickstarter_email_enc", "enc"], ["kickstarter_email_bidx", "bidx"]],
  },
  // The settings snapshot is not sealed anywhere: the address lives on the
  // account and responses resolve it there, so the copy is simply removed.
  rora_main_settings: {
    table: "rora_main_settings", key: "user_id",
    pending: "SELECT user_id, settings -> 'account' ->> 'email' AS plain FROM rora_main_settings WHERE user_id > $1 AND (settings -> 'account' ->> 'email') IS NOT NULL ORDER BY user_id LIMIT $2",
    check: () => null,
    set: "settings = jsonb_set(settings, '{account,email}', 'null'::jsonb)",
    cas: [["settings -> 'account' ->> 'email'", "plain"]],
  },
};

// ─── Restoration (rollback) ─────────────────────────────────────────────────

export const RESTORE = {
  rora_email: {
    table: "rora", key: "id",
    pending: "SELECT id, email_enc AS enc FROM rora WHERE id > $1 AND email IS NULL AND email_enc IS NOT NULL ORDER BY id LIMIT $2",
    value: (row) => openEmail({ id: row.id, sealed: row.enc }), set: "email = $2", cas: [["email", null], ["email_enc", "enc"]],
  },
  rora_birth_date: {
    table: "rora", key: "id",
    pending: "SELECT id, birth_date_enc AS enc FROM rora WHERE id > $1 AND birth_date IS NULL AND birth_date_enc IS NOT NULL ORDER BY id LIMIT $2",
    value: (row) => openBirthday({ id: row.id, sealed: row.enc }), set: "birth_date = $2::date", cas: [["birth_date", null], ["birth_date_enc", "enc"]],
  },
  pending_signups: {
    table: "pending_signups", key: "token", start: "00000000-0000-0000-0000-000000000000",
    pending: "SELECT token, email_enc AS enc FROM pending_signups WHERE token > $1::uuid AND email IS NULL AND email_enc IS NOT NULL ORDER BY token LIMIT $2",
    value: (row) => openEmail({ table: "pending_signups", id: "flow", sealed: row.enc }), set: "email = $2", cas: [["email", null], ["email_enc", "enc"]],
  },
  oauth_identities: {
    table: "oauth_identities", key: "id",
    pending: "SELECT id, user_id, provider, email_enc AS enc FROM oauth_identities WHERE id > $1 AND email IS NULL AND email_enc IS NOT NULL ORDER BY id LIMIT $2",
    value: (row) => openEmail({ table: "oauth_identities", id: `${row.user_id}:${row.provider}`, sealed: row.enc }), set: "email = $2", cas: [["email", null], ["email_enc", "enc"]],
  },
  waitlist_signups: {
    table: "waitlist_signups", key: "id",
    pending: "SELECT id, email_enc AS enc FROM waitlist_signups WHERE id > $1 AND email IS NULL AND email_enc IS NOT NULL ORDER BY id LIMIT $2",
    value: (row) => openEmail({ table: "waitlist_signups", id: "signup", sealed: row.enc }), set: "email = $2", cas: [["email", null], ["email_enc", "enc"]],
  },
  username_reservations: {
    table: "username_reservations", key: "id",
    pending: "SELECT id, reserved_for_email_enc AS enc FROM username_reservations WHERE id > $1 AND reserved_for_email IS NULL AND reserved_for_email_enc IS NOT NULL ORDER BY id LIMIT $2",
    value: (row) => openReservationEmail({ reserved_for_email_enc: row.enc }), set: "reserved_for_email = $2", cas: [["reserved_for_email", null], ["reserved_for_email_enc", "enc"]],
  },
  username_reservation_requests: {
    table: "username_reservation_requests", key: "id",
    pending: "SELECT id, kickstarter_email_enc AS enc FROM username_reservation_requests WHERE id > $1 AND kickstarter_email IS NULL AND kickstarter_email_enc IS NOT NULL ORDER BY id LIMIT $2",
    value: (row) => openReservationRequestEmail({ kickstarter_email_enc: row.enc }), set: "kickstarter_email = $2", cas: [["kickstarter_email", null], ["kickstarter_email_enc", "enc"]],
  },
  // Code rows carry only an index once retired; a code expires within minutes,
  // so there is nothing to restore — a new code is issued on the next request.
};

// ─── The batch engine ────────────────────────────────────────────────────────

function casClause(cas, row, offset) {
  const params = [];
  const sql = cas.map(([expr, key]) => {
    if (key === null) return `${expr} IS NULL`;
    params.push(row[key]);
    return `${expr} IS NOT DISTINCT FROM $${offset + params.length}`;
  }).join(" AND ");
  return { sql, params };
}

function failureCode(error) {
  const code = error?.code || error?.message || "error";
  return /^[a-zA-Z0-9_]{1,80}$/.test(code) ? code : "error";
}

/** Seal one table. `beforeUpdate(row)` exists for proofs that interleave a concurrent writer. */
export async function backfillTable(db, name, { batch = batchSize, limitBatches = maxBatches, beforeUpdate = null } = {}) {
  const spec = TABLES[name];
  if (!spec) throw new Error(`unknown table ${name}`);
  let checkpoint = spec.start ?? 0; let sealed = 0; let skipped = 0; let raced = 0; let failed = 0; let batches = 0;
  const failures = [];
  for (; batches < limitBatches; batches += 1) {
    const { rows } = await db.query(spec.pending, [checkpoint, batch]);
    if (!rows.length) break;
    for (const row of rows) {
      checkpoint = row[spec.key];
      try {
        const patch = spec.seal(row);
        const columns = Object.keys(patch);
        if (!columns.length) { skipped += 1; continue; }
        if (beforeUpdate) await beforeUpdate(row);
        const cas = casClause(spec.cas, row, columns.length + 1);
        const sql = `UPDATE ${name} SET ${columns.map((c, i) => `${c} = $${i + 2}`).join(", ")} WHERE ${spec.key} = $1 AND ${cas.sql}`;
        const { rowCount } = await db.query(sql, [row[spec.key], ...columns.map((c) => patch[c]), ...cas.params]);
        if (rowCount) sealed += 1; else raced += 1;
      } catch (error) {
        failed += 1;
        if (failures.length < 20) failures.push({ key: String(row[spec.key]), code: failureCode(error) });
      }
    }
  }
  return { table: name, batches, sealed, skipped, raced, failed, failures, lastKey: checkpoint };
}

/** Empty readable values whose envelopes open to them. */
export async function retireTable(db, name, { batch = batchSize, limitBatches = maxBatches, beforeUpdate = null } = {}) {
  const spec = RETIRE[name];
  if (!spec) throw new Error(`unknown retirement ${name}`);
  let checkpoint = spec.start ?? 0; let retired = 0; let raced = 0; let refused = 0; let failed = 0; let batches = 0;
  const reasons = {}; const failures = [];
  for (; batches < limitBatches; batches += 1) {
    const { rows } = await db.query(spec.pending, [checkpoint, batch]);
    if (!rows.length) break;
    for (let row of rows) {
      checkpoint = row[spec.key];
      try {
        let reason = spec.check(row);
        if (reason === "derivatives_stale" && spec.refresh) {
          await spec.refresh(db, row);
          row = (await db.query(spec.pending, [row[spec.key] - 1, 1])).rows.find((r) => r[spec.key] === row[spec.key]) || row;
          reason = spec.check(row);
        }
        if (reason) { refused += 1; reasons[reason] = (reasons[reason] || 0) + 1; continue; }
        if (beforeUpdate) await beforeUpdate(row);
        const cas = casClause(spec.cas, row, 1);
        const { rowCount } = await db.query(`UPDATE ${spec.table} SET ${spec.set} WHERE ${spec.key} = $1 AND ${cas.sql}`, [row[spec.key], ...cas.params]);
        if (rowCount) retired += 1; else raced += 1;
      } catch (error) {
        failed += 1;
        const code = failureCode(error);
        reasons[code] = (reasons[code] || 0) + 1;
        if (failures.length < 20) failures.push({ key: String(row[spec.key]), code });
      }
    }
  }
  return { retirement: name, batches, retired, raced, refused, failed, reasons, failures };
}

/** Write readable values back from their envelopes (the rollback path). */
export async function restoreTable(db, name, { batch = batchSize, limitBatches = maxBatches } = {}) {
  const spec = RESTORE[name];
  if (!spec) throw new Error(`unknown restoration ${name}`);
  let checkpoint = spec.start ?? 0; let restored = 0; let raced = 0; let failed = 0; let batches = 0;
  const failures = [];
  for (; batches < limitBatches; batches += 1) {
    const { rows } = await db.query(spec.pending, [checkpoint, batch]);
    if (!rows.length) break;
    for (const row of rows) {
      checkpoint = row[spec.key];
      try {
        const value = spec.value(row);
        const cas = casClause(spec.cas, row, 2);
        const { rowCount } = await db.query(`UPDATE ${spec.table} SET ${spec.set} WHERE ${spec.key} = $1 AND ${cas.sql}`, [row[spec.key], value, ...cas.params]);
        if (rowCount) restored += 1; else raced += 1;
      } catch (error) {
        failed += 1;
        if (failures.length < 20) failures.push({ key: String(row[spec.key]), code: failureCode(error) });
      }
    }
  }
  return { restoration: name, batches, restored, raced, failed, failures };
}

async function progress(db) {
  const fields = (await db.query("SELECT protected_fields_progress_v1() AS p")).rows[0].p;
  const copies = await db.query("SELECT protected_fields_copies_progress_v1() AS p").then((r) => r.rows[0].p).catch(() => null);
  return { fields, copies };
}

function connect() {
  const url = String(process.env.DATABASE_URL || "").trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  return new pg.Client({ connectionString: url, application_name: "rora_protected_fields_backfill", statement_timeout: 30_000 });
}

async function main() {
  if (!["status", "run", "retire", "restore"].includes(command)) { console.error("usage: protectedFieldsBackfill.mjs status|run|retire|restore"); process.exit(2); }
  const db = connect();
  await db.connect();
  try {
    const before = await progress(db);
    if (command === "status") { console.log(JSON.stringify({ keys: { data: keyringStatus().data, index: keyringStatus().index }, progress: before }, null, 2)); return; }
    if (!protectedDataReady([FAMILIES.DATA, FAMILIES.INDEX])) throw new Error("RORA_DATA_KEY_ACTIVE and RORA_INDEX_KEY_ACTIVE must be configured");
    const expected = `${keyringStatus().data.active}/${keyringStatus().index.active}`;
    if (args["confirm-deployment-keys"] !== expected) throw new Error(`refusing: pass --confirm-deployment-keys=${expected} to confirm these are the ids the deployment reads`);
    let outcome;
    if (command === "run") {
      const names = args.table ? [String(args.table)] : Object.keys(TABLES);
      outcome = []; for (const name of names) { const r = await backfillTable(db, name); outcome.push(r); console.log(JSON.stringify(r)); }
    } else if (command === "retire") {
      if (args["confirm-sealed-reads-live"] !== true) throw new Error("refusing: pass --confirm-sealed-reads-live once every serving instance runs RORA_PROTECTED_FIELDS=sealed");
      const names = args.table ? [String(args.table)] : Object.keys(RETIRE);
      outcome = []; for (const name of names) { const r = await retireTable(db, name); outcome.push(r); console.log(JSON.stringify(r)); }
    } else {
      if (args["confirm-rollback"] !== true) throw new Error("refusing: pass --confirm-rollback to write readable values back from their envelopes");
      const names = args.table ? [String(args.table)] : Object.keys(RESTORE);
      outcome = []; for (const name of names) { const r = await restoreTable(db, name); outcome.push(r); console.log(JSON.stringify(r)); }
    }
    const incomplete = outcome.some((r) => r.failed > 0 || r.raced > 0 || r.refused > 0);
    console.log(JSON.stringify({ done: true, command, incomplete, before, after: await progress(db) }, null, 2));
    if (incomplete) process.exitCode = 3; // rerun: raced rows are picked up; refused/failed rows need attention
  } finally {
    await db.end();
  }
}

if (process.argv[1] && new URL(import.meta.url).pathname === (await import("node:path")).resolve(process.argv[1])) {
  main().catch((err) => { console.error(JSON.stringify({ error: failureCode(err) })); process.exit(1); });
}
