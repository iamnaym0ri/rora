// PROTECTED FIELDS — the additive migrations, the guards, and the backfill /
// retire / restore lifecycle, against a disposable PostgreSQL 17.6 with
// synthetic rows and production's NOT NULL address columns.
//
//   node --test tests/protectedFields.pgproof.mjs
//
// Proves: both migrations apply twice; the backfill seals every account,
// pending signup, code, OAuth identity, waitlist row, reservation and request,
// and each opens only for its own row; a re-run changes nothing; an address
// changed by older code drops its stale index at once and is re-indexed; a
// change landing between the backfill's read and write is not overwritten;
// a readable column can be empty only while a sealed representation exists;
// age derivatives follow a readable birthday whatever a writer supplies and
// cannot be changed alone once only the sealed birthday remains; retirement
// empties a readable value only after its envelope opens to it (stale
// derivatives are refreshed first, a corrupted envelope is refused); the
// settings snapshot copy is removed; restore writes every value back.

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

const { backfillTable, retireTable, restoreTable, TABLES, RETIRE, RESTORE } = await import("../scripts/protectedFieldsBackfill.mjs");
const { ageDerivatives, emailIndex, openBirthday, openEmail, sealBirthday, sealEmail } = await import("../roraArch/contracts/protectedFields.js");
const { openReservationEmail, openReservationRequestEmail } = await import("../roraArch/contracts/reservationEmail.js");
const step1 = readFileSync(new URL("../scripts/sql/2026-09-13_protected_fields.sql", import.meta.url), "utf8");
const copies = readFileSync(new URL("../scripts/sql/2026-09-13_protected_fields_copies.sql", import.meta.url), "utf8");

const years = (n) => new Date(Date.now() - n * 365.25 * 86_400_000).toISOString().slice(0, 10);
const teenDob = years(17.2);

test("protected fields migrations + lifecycle against PostgreSQL 17.6", async (t) => {
  const db = await startDisposablePostgres("protected-fields");
  t.after(() => db.stop());
  await db.query(`
    CREATE ROLE service_role NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE TABLE public.rora (id serial PRIMARY KEY, username text, email varchar NOT NULL, birth_date date, created_at timestamptz DEFAULT now(),
      CONSTRAINT rora_birth_date_eligible CHECK (birth_date IS NULL OR (birth_date >= '1900-01-01'::date AND birth_date <= (CURRENT_DATE - interval '16 years')::date)));
    CREATE UNIQUE INDEX rora_email_lower_uniq ON public.rora (lower(email));
    CREATE TABLE public.pending_signups (token uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, created_at timestamptz DEFAULT now());
    CREATE TABLE public.email_verification_codes (id serial PRIMARY KEY, email text NOT NULL, purpose text NOT NULL, code_hash text NOT NULL, created_at timestamptz DEFAULT now());
    CREATE TABLE public.oauth_identities (id serial PRIMARY KEY, user_id int NOT NULL, provider text NOT NULL, provider_user_id text NOT NULL, email text);
    CREATE TABLE public.waitlist_signups (id serial PRIMARY KEY, email text NOT NULL UNIQUE, name text);
    CREATE TABLE public.username_reservations (id serial PRIMARY KEY, username text, reserved_for_email text NOT NULL);
    CREATE TABLE public.username_reservation_requests (id serial PRIMARY KEY, kickstarter_email text NOT NULL);
    CREATE TABLE public.rora_main_settings (user_id int PRIMARY KEY, settings jsonb NOT NULL DEFAULT '{}');
    INSERT INTO public.rora (username, email, birth_date) VALUES ('adult', 'Adult@Example.com', '1990-05-05'), ('teen', 'teen@example.com', '${teenDob}'), ('nobirthday', 'nb@example.com', NULL);
    INSERT INTO public.pending_signups (email) VALUES ('pending@example.com');
    INSERT INTO public.email_verification_codes (email, purpose, code_hash) VALUES ('adult@example.com', 'password_reset', 'x');
    INSERT INTO public.oauth_identities (user_id, provider, provider_user_id, email) VALUES (1, 'google', 'g1', 'adult@example.com'), (2, 'discord', 'd2', NULL);
    INSERT INTO public.waitlist_signups (email, name) VALUES ('wait@example.com', 'W');
    INSERT INTO public.username_reservations (username, reserved_for_email) VALUES ('backer', 'backer@example.com');
    INSERT INTO public.username_reservation_requests (kickstarter_email) VALUES ('request@example.com');
    INSERT INTO public.rora_main_settings (user_id, settings) VALUES (1, '{"account":{"email":"adult@example.com","username":"adult"},"privacy":{}}');
  `);
  // Production's default privileges: a function created in public is executable by its owner only.
  await db.query("ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC");
  await db.query(step1); await db.query(step1);
  await db.query(copies); await db.query(copies);
  // The application writes as a non-superuser with table privileges only (service_role in production).
  await db.query("CREATE ROLE writer NOLOGIN; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO writer; GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO writer;");

  const c = new pg.Client({ connectionString: db.connectionString });
  await c.connect();
  t.after(() => c.end());
  const one = async (sql, p) => (await c.query(sql, p)).rows[0];

  await t.test("a non-superuser writer passes the new guards (they must not need EXECUTE on their helpers)", async () => {
    await c.query("SET ROLE writer");
    try {
      const inserted = await one("INSERT INTO rora (username, email, birth_date) VALUES ('as_writer', 'writer@example.com', $1) RETURNING id, age_band, is_minor", [years(40.2)]);
      assert.equal(inserted.age_band, "35_44");
      await c.query("UPDATE rora SET email = 'writer2@example.com' WHERE id = $1", [inserted.id]);
      await c.query("DELETE FROM rora WHERE id = $1", [inserted.id]);
    } finally {
      await c.query("RESET ROLE");
    }
  });

  await t.test("the backfill seals every table and each value opens only for its own row", async () => {
    const results = {};
    for (const table of Object.keys(TABLES)) results[table] = await backfillTable(c, table, { batch: 2, limitBatches: 10 });
    for (const r of Object.values(results)) assert.equal(r.failed + r.raced, 0, JSON.stringify(r));
    assert.equal(results.rora.sealed, 3);
    assert.equal(results.oauth_identities.sealed, 1, "the identity without an address is skipped");
    for (const table of ["pending_signups", "email_verification_codes", "waitlist_signups", "username_reservations", "username_reservation_requests"]) assert.equal(results[table].sealed, 1, table);

    const { rows } = await c.query("SELECT id, email, email_enc, email_bidx, birth_date::text AS birth_date, birth_date_enc, age_band, is_minor FROM rora ORDER BY id");
    assert.equal(openEmail({ id: rows[0].id, sealed: rows[0].email_enc }), "adult@example.com");
    assert.equal(rows[0].email, "Adult@Example.com", "plaintext is untouched in dual");
    assert.equal(openBirthday({ id: rows[0].id, sealed: rows[0].birth_date_enc }), "1990-05-05");
    assert.equal(rows[1].age_band, "16_17"); assert.equal(rows[1].is_minor, true);
    assert.equal(rows[2].birth_date_enc, null); assert.equal(rows[2].age_band, null);
    assert.throws(() => openEmail({ id: rows[1].id, sealed: rows[0].email_enc }), { code: "protected_data_auth_failed" });
    const reservation = await one("SELECT reserved_for_email_enc FROM username_reservations");
    assert.equal(openReservationEmail({ reserved_for_email_enc: reservation.reserved_for_email_enc }), "backer@example.com");
    const request = await one("SELECT kickstarter_email_enc FROM username_reservation_requests");
    assert.equal(openReservationRequestEmail({ kickstarter_email_enc: request.kickstarter_email_enc }), "request@example.com");
    assert.equal((await one("SELECT email_bidx FROM email_verification_codes")).email_bidx, rows[0].email_bidx, "the code row shares the account's index token");
  });

  await t.test("a re-run changes nothing", async () => {
    for (const table of Object.keys(TABLES)) assert.equal((await backfillTable(c, table)).sealed, 0, table);
  });

  await t.test("an address changed by older code drops its stale index at once and is re-indexed by the next run", async () => {
    await c.query("UPDATE rora SET email = 'moved@example.com' WHERE id = 3");
    const stale = await one("SELECT email_bidx, email_enc FROM rora WHERE id = 3");
    assert.equal(stale.email_bidx, null); assert.equal(stale.email_enc, null);
    assert.equal((await backfillTable(c, "rora")).sealed, 1);
    const row = await one("SELECT email_bidx, email_enc FROM rora WHERE id = 3");
    assert.equal(row.email_bidx, emailIndex("moved@example.com"));
    assert.equal(openEmail({ id: 3, sealed: row.email_enc }), "moved@example.com");
  });

  await t.test("a change landing between the backfill's read and write is not overwritten", async () => {
    const id = (await one("INSERT INTO rora (username, email, birth_date) VALUES ('racer', 'first@example.com', '1985-01-01') RETURNING id")).id;
    let interleaved = false;
    const r = await backfillTable(c, "rora", { beforeUpdate: async (row) => {
      if (row.id === id && !interleaved) { interleaved = true; await c.query("UPDATE rora SET email = 'second@example.com' WHERE id = $1", [id]); }
    } });
    assert.ok(interleaved); assert.equal(r.raced, 1);
    assert.equal((await one("SELECT email_bidx FROM rora WHERE id = $1", [id])).email_bidx, null, "no index for the address that was replaced");
    await backfillTable(c, "rora");
    assert.equal((await one("SELECT email_bidx FROM rora WHERE id = $1", [id])).email_bidx, emailIndex("second@example.com"));
  });

  await t.test("a readable column may be empty only while a sealed representation exists", async () => {
    await assert.rejects(c.query("INSERT INTO rora (username, email) VALUES ('nothing', NULL)"), /rora_email_present/);
    // Inserted before its id exists, then bound to that id — as the application writes it.
    const so = (await one("INSERT INTO rora (username, email, email_enc, email_bidx) VALUES ('sealed_only', NULL, $1, $2) RETURNING id", [sealEmail({ id: "new", email: "so@example.com" }), emailIndex("so@example.com")])).id;
    await c.query("UPDATE rora SET email_enc = $2 WHERE id = $1", [so, sealEmail({ id: so, email: "so@example.com" })]);
    for (const [table, column] of [["pending_signups", "email"], ["waitlist_signups", "email"], ["email_verification_codes", "email"], ["username_reservations", "reserved_for_email"], ["username_reservation_requests", "kickstarter_email"]]) {
      await assert.rejects(c.query(`INSERT INTO ${table} (${column}${table === "email_verification_codes" ? ", purpose, code_hash" : ""}) VALUES (NULL${table === "email_verification_codes" ? ", 'p', 'h'" : ""})`), /_email_present/, table);
    }
  });

  await t.test("age derivatives follow a readable birthday whatever a writer supplies", async () => {
    const teen = (await one("SELECT id FROM rora WHERE username = 'teen'")).id;
    await c.query("UPDATE rora SET age_band = '25_34', is_minor = false WHERE id = $1", [teen]);
    const row = await one("SELECT age_band, is_minor FROM rora WHERE id = $1", [teen]);
    assert.equal(row.age_band, "16_17"); assert.equal(row.is_minor, true, "a forged adult flag is replaced");
    const inserted = await one("INSERT INTO rora (username, email, birth_date, age_band, is_minor) VALUES ('forged', 'forged@example.com', $1, '55_plus', false) RETURNING age_band, is_minor", [years(16.5)]);
    assert.deepEqual(inserted, { age_band: "16_17", is_minor: true });
  });

  await t.test("with only the sealed birthday left, derivatives cannot change alone; a fresh envelope can carry a real change", async () => {
    const id = (await one("INSERT INTO rora (username, email, birth_date) VALUES ('turning', 'turning@example.com', $1) RETURNING id", [years(17.9)])).id;
    await backfillTable(c, "rora");
    await c.query("UPDATE rora SET birth_date = NULL WHERE id = $1", [id]);
    await assert.rejects(c.query("UPDATE rora SET is_minor = false, age_band = '18_24' WHERE id = $1", [id]), /age_derivatives_immutable/);
    const born = years(18.1); const d = ageDerivatives(born);
    await c.query("UPDATE rora SET birth_date_enc = $2, age_band = $3, is_minor = $4 WHERE id = $1", [id, sealBirthday({ id, birthDate: born }), d.ageBand, d.isMinor]);
    assert.deepEqual(await one("SELECT age_band, is_minor FROM rora WHERE id = $1", [id]), { age_band: "18_24", is_minor: false });
    await assert.rejects(c.query("UPDATE rora SET birth_date_enc = $2, age_band = '18_24', is_minor = true WHERE id = $1", [id, sealBirthday({ id, birthDate: born })]), /rora_age_derivatives_consistent/);
  });

  await t.test("retirement empties readable values only where the envelope opens to them", async () => {
    await backfillTable(c, "rora");
    // A stale derivative (a year-old computation) is refreshed from the date before retirement.
    const teen = (await one("SELECT id FROM rora WHERE username = 'teen'")).id;
    await c.query("ALTER TABLE rora DISABLE TRIGGER age_derivatives_guard");
    await c.query("UPDATE rora SET age_band = '18_24', is_minor = false WHERE id = $1", [teen]);
    await c.query("ALTER TABLE rora ENABLE TRIGGER age_derivatives_guard");
    // A corrupted envelope must stop its row's retirement.
    const adult = await one("SELECT id, email_enc FROM rora WHERE username = 'adult'");
    const tampered = adult.email_enc.slice(0, -4) + (adult.email_enc.endsWith("AAAA") ? "BBBB" : "AAAA");
    await c.query("UPDATE rora SET email_enc = $2 WHERE id = $1", [adult.id, tampered]);

    const results = {};
    for (const name of Object.keys(RETIRE)) results[name] = await retireTable(c, name, { batch: 2, limitBatches: 20 });
    assert.equal(results.rora_email.failed, 1); assert.equal(results.rora_email.reasons.protected_data_auth_failed, 1);
    assert.equal((await one("SELECT email FROM rora WHERE id = $1", [adult.id])).email, "Adult@Example.com", "the corrupted row keeps its readable address");
    assert.equal((await one("SELECT birth_date FROM rora WHERE id = $1", [teen])).birth_date, null, "the stale-derivative row was refreshed and retired");
    assert.deepEqual(await one("SELECT age_band, is_minor FROM rora WHERE id = $1", [teen]), { age_band: "16_17", is_minor: true });
    for (const name of ["pending_signups", "oauth_identities", "waitlist_signups", "email_verification_codes", "username_reservations", "username_reservation_requests", "rora_main_settings"]) {
      assert.equal(results[name].failed + results[name].raced + results[name].refused, 0, `${name} ${JSON.stringify(results[name])}`);
    }
    const copiesProgress = (await one("SELECT protected_fields_copies_progress_v1() AS p")).p;
    assert.equal(copiesProgress.rora_main_settings.snapshotEmailPresent, 0);
    assert.equal(copiesProgress.username_reservations.plaintext, 0);
    assert.equal((await one("SELECT count(*)::int AS n FROM rora WHERE email IS NOT NULL")).n, 1, "only the corrupted row keeps a readable address");
    await c.query("UPDATE rora SET email_enc = $2 WHERE id = $1", [adult.id, adult.email_enc]);
    assert.equal((await retireTable(c, "rora_email")).retired, 1, "once repaired it retires");
  });

  await t.test("restore writes every readable value back from its envelope and keeps the envelope", async () => {
    const results = {};
    for (const name of Object.keys(RESTORE)) results[name] = await restoreTable(c, name, { batch: 2, limitBatches: 20 });
    for (const [name, r] of Object.entries(results)) assert.equal(r.failed + r.raced, 0, `${name} ${JSON.stringify(r)}`);
    const rows = (await c.query("SELECT username, email, email_enc, birth_date::text AS birth_date, birth_date_enc, age_band, is_minor FROM rora ORDER BY id")).rows;
    for (const r of rows) { assert.ok(r.email, `${r.username} readable again`); assert.ok(r.email_enc, `${r.username} keeps its envelope`); }
    const teen = rows.find((r) => r.username === "teen");
    assert.equal(teen.birth_date, teenDob); assert.ok(teen.birth_date_enc); assert.equal(teen.is_minor, true);
    assert.equal((await one("SELECT reserved_for_email FROM username_reservations")).reserved_for_email, "backer@example.com");
    assert.equal((await one("SELECT kickstarter_email FROM username_reservation_requests")).kickstarter_email, "request@example.com");
    assert.equal((await one("SELECT email FROM waitlist_signups")).email, "wait@example.com");
  });

  await t.test("the index token is unique per address on accounts and the waitlist; the band vocabulary holds", async () => {
    await assert.rejects(c.query("INSERT INTO rora (username, email, email_bidx) VALUES ('dup', 'other@example.com', $1)", [emailIndex("adult@example.com")]), /rora_email_bidx_uniq/);
    await assert.rejects(c.query("INSERT INTO waitlist_signups (email, email_bidx) VALUES ('w2@example.com', $1)", [emailIndex("wait@example.com")]), /waitlist_signups_email_bidx_uniq/);
    const sealedOnly = (await one("SELECT id FROM rora WHERE username = 'sealed_only'")).id;
    await assert.rejects(c.query("UPDATE rora SET age_band = 'adult' WHERE id = $1", [sealedOnly]), /rora_age_band_vocabulary|age_derivatives_immutable/);
  });
});
