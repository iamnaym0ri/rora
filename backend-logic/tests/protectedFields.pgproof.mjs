// PROTECTED FIELDS — the additive migration and the backfill, against a
// disposable PostgreSQL 17.6 with synthetic rows.
//
//   node --test tests/protectedFields.pgproof.mjs
//
// Proves: the migration applies twice without error; the backfill seals every
// synthetic account, pending signup, code, OAuth identity and waitlist row;
// sealed values open to the right plaintext for the right row only; equal
// addresses share an index token and the unique index refuses a duplicate;
// a re-run changes nothing; a plaintext address changed under the backfill's
// feet is re-indexed rather than left stale; plaintext columns are untouched.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";

process.env.RORA_DATA_KEY_ACTIVE = "k1"; process.env.RORA_DATA_KEY_K1 = generateKeyMaterial();
process.env.RORA_INDEX_KEY_ACTIVE = "k1"; process.env.RORA_INDEX_KEY_K1 = generateKeyMaterial();
process.env.RORA_PROTECTED_FIELDS = "dual";
resetKeyringCache();

const { backfillTable } = await import("../scripts/protectedFieldsBackfill.mjs");
const { emailIndex, openBirthday, openEmail } = await import("../roraArch/contracts/protectedFields.js");
const migration = readFileSync(new URL("../scripts/sql/2026-09-13_protected_fields.sql", import.meta.url), "utf8");

test("protected fields migration + backfill against PostgreSQL 17.6", async (t) => {
  const db = await startDisposablePostgres("protected-fields");
  t.after(() => db.stop());
  await db.query(`
    CREATE ROLE service_role NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE TABLE public.rora (id serial PRIMARY KEY, username text, email varchar NOT NULL, birth_date date, created_at timestamptz DEFAULT now());
    CREATE UNIQUE INDEX rora_email_lower_uniq ON public.rora (lower(email));
    CREATE TABLE public.pending_signups (id serial PRIMARY KEY, token uuid DEFAULT gen_random_uuid(), email text NOT NULL, created_at timestamptz DEFAULT now());
    CREATE TABLE public.email_verification_codes (id serial PRIMARY KEY, email text NOT NULL, purpose text NOT NULL, code_hash text NOT NULL, created_at timestamptz DEFAULT now());
    CREATE TABLE public.oauth_identities (id serial PRIMARY KEY, user_id int NOT NULL, provider text NOT NULL, provider_user_id text NOT NULL, email text);
    CREATE TABLE public.waitlist_signups (id serial PRIMARY KEY, email text NOT NULL UNIQUE, name text);
    INSERT INTO public.rora (username, email, birth_date) VALUES ('adult', 'Adult@Example.com', '1990-05-05'), ('teen', 'teen@example.com', '2009-01-15'), ('nobirthday', 'nb@example.com', NULL);
    INSERT INTO public.pending_signups (email) VALUES ('pending@example.com');
    INSERT INTO public.email_verification_codes (email, purpose, code_hash) VALUES ('adult@example.com', 'password_reset', 'x');
    INSERT INTO public.oauth_identities (user_id, provider, provider_user_id, email) VALUES (1, 'google', 'g1', 'adult@example.com'), (2, 'discord', 'd2', NULL);
    INSERT INTO public.waitlist_signups (email, name) VALUES ('wait@example.com', 'W');
  `);
  await db.query(migration);
  await db.query(migration); // idempotent

  const client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();
  t.after(() => client.end());

  await t.test("the backfill seals every table and opens to the right plaintext", async () => {
    const results = {};
    for (const table of ["rora", "pending_signups", "email_verification_codes", "oauth_identities", "waitlist_signups"]) {
      results[table] = await backfillTable(client, table, { batch: 2, limitBatches: 10 });
    }
    assert.equal(results.rora.sealed, 3);
    assert.equal(results.pending_signups.sealed, 1);
    assert.equal(results.email_verification_codes.sealed, 1);
    assert.equal(results.oauth_identities.sealed, 1, "the identity without an address is skipped");
    assert.equal(results.waitlist_signups.sealed, 1);

    const { rows } = await client.query("SELECT id, email, email_enc, email_bidx, birth_date, birth_date_enc, age_band, is_minor FROM rora ORDER BY id");
    assert.equal(openEmail({ id: rows[0].id, sealed: rows[0].email_enc }), "adult@example.com");
    assert.equal(rows[0].email, "Adult@Example.com", "plaintext is untouched in dual");
    assert.equal(rows[0].email_bidx, emailIndex("adult@example.com"));
    assert.equal(openBirthday({ id: rows[0].id, sealed: rows[0].birth_date_enc }), "1990-05-05");
    assert.equal(rows[0].is_minor, false);
    assert.equal(rows[1].age_band, "16_17"); assert.equal(rows[1].is_minor, true);
    assert.equal(rows[2].birth_date_enc, null); assert.equal(rows[2].age_band, null); assert.equal(rows[2].is_minor, null);
    assert.throws(() => openEmail({ id: rows[1].id, sealed: rows[0].email_enc }), { code: "protected_data_auth_failed" });

    const codes = (await client.query("SELECT email_bidx FROM email_verification_codes")).rows[0];
    assert.equal(codes.email_bidx, rows[0].email_bidx, "the code row shares the account's index token");
    const progress = (await client.query("SELECT protected_fields_progress_v1() AS p")).rows[0].p;
    assert.equal(progress.rora.emailSealed, 3);
    assert.equal(progress.rora.birthdaySealed, 2);
    assert.equal(progress.rora.birthdayAbsent, 1);
  });

  await t.test("a re-run changes nothing", async () => {
    const again = await backfillTable(client, "rora");
    assert.equal(again.sealed, 0);
  });

  await t.test("a plaintext address changed by older code is re-indexed, never left stale", async () => {
    await client.query("UPDATE rora SET email = 'moved@example.com' WHERE id = 3");
    const result = await backfillTable(client, "rora");
    assert.equal(result.sealed, 1);
    const row = (await client.query("SELECT email_bidx, email_enc FROM rora WHERE id = 3")).rows[0];
    assert.equal(row.email_bidx, emailIndex("moved@example.com"));
    assert.equal(openEmail({ id: 3, sealed: row.email_enc }), "moved@example.com");
  });

  await t.test("the index token is unique per address on accounts and the waitlist", async () => {
    await assert.rejects(client.query("INSERT INTO rora (username, email, email_bidx) VALUES ('dup', 'other@example.com', $1)", [emailIndex("adult@example.com")]), /rora_email_bidx_uniq/);
    await assert.rejects(client.query("INSERT INTO waitlist_signups (email, email_bidx) VALUES ('w2@example.com', $1)", [emailIndex("wait@example.com")]), /waitlist_signups_email_bidx_uniq/);
    await client.query("INSERT INTO rora (username, email, email_bidx) VALUES ('fresh', 'fresh@example.com', $1)", [emailIndex("fresh@example.com")]);
  });

  await t.test("the age band vocabulary is enforced", async () => {
    await assert.rejects(client.query("UPDATE rora SET age_band = 'adult' WHERE id = 1"), /rora_age_band_vocabulary/);
  });
});
