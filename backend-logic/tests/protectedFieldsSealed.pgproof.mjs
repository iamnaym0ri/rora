// PROTECTED FIELDS, SEALED PHASE — the age rules survive plaintext retirement.
//
//   node --test tests/protectedFieldsSealed.pgproof.mjs
//
// Applies step 1, the compatible copies/guards migration and then the sealed
// step to a disposable PostgreSQL 17.6 with the minimum of the production
// schema those functions touch — with production's NOT NULL address columns,
// which the sealed step cannot satisfy on its own — and proves: a sealed-only row is admitted only with derivatives that say 16+;
// save_user_v2 validates the date, refuses mismatched derivatives and stores no
// plaintext; sealing an existing account never wipes a teen's recorded
// choices, while an actual correction to a younger age still does; the review
// correction writes sealed columns; re-sealing the same date (key rotation, the
// daily transition recheck) is not a correction; the signup-rejection cleanup
// finds codes through the index; the CHECK constraint covers both
// representations.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";

process.env.RORA_DATA_KEY_ACTIVE = "k1"; process.env.RORA_DATA_KEY_K1 = generateKeyMaterial();
process.env.RORA_INDEX_KEY_ACTIVE = "k1"; process.env.RORA_INDEX_KEY_K1 = generateKeyMaterial();
resetKeyringCache();
const { ageDerivatives, emailIndex, sealBirthday, sealEmail } = await import("../roraArch/contracts/protectedFields.js");

const step1 = readFileSync(new URL("../scripts/sql/2026-09-13_protected_fields.sql", import.meta.url), "utf8");
const copies = readFileSync(new URL("../scripts/sql/2026-09-13_protected_fields_copies.sql", import.meta.url), "utf8");
const step2 = readFileSync(new URL("../scripts/sql/2026-09-13_protected_fields_sealed.sql", import.meta.url), "utf8");

function sealedAccount(id, email, birthDate) {
  const d = ageDerivatives(birthDate);
  return { email_enc: sealEmail({ id, email }), email_bidx: emailIndex(email), birth_date_enc: sealBirthday({ id, birthDate }), age_band: d.ageBand, is_minor: d.isMinor };
}
const adultDob = "1990-05-05";
const teenDob = new Date(Date.now() - 17 * 365.25 * 86_400_000).toISOString().slice(0, 10);
const childDob = new Date(Date.now() - 15 * 365.25 * 86_400_000).toISOString().slice(0, 10);

test("prepared sealed cutover against PostgreSQL 17.6", async (t) => {
  const db = await startDisposablePostgres("protected-sealed");
  t.after(() => db.stop());
  await db.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;
    CREATE ROLE service_role NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE TABLE public.rora (id serial PRIMARY KEY, username varchar, name varchar, email varchar NOT NULL, password text, birth_date date,
      eligibility_review_required boolean NOT NULL DEFAULT false, eligibility_review_reason text, eligibility_review_started_at timestamptz, eligibility_review_reference uuid,
      created_at timestamptz DEFAULT now(),
      CONSTRAINT rora_birth_date_eligible CHECK (birth_date IS NULL OR (birth_date >= '1900-01-01'::date AND birth_date <= (CURRENT_DATE - interval '16 years')::date)));
    CREATE UNIQUE INDEX rora_email_lower_uniq ON public.rora (lower(email));
    CREATE TABLE public.user_profiles (user_id int PRIMARY KEY);
    CREATE TABLE public.privacy_choices (user_id int, path text, value jsonb);
    CREATE TABLE public.rora_main_settings (user_id int PRIMARY KEY, settings jsonb NOT NULL DEFAULT '{}', updated_at timestamptz);
    CREATE TABLE public.account_deletion_requests (id serial PRIMARY KEY, cleanup_user_id bigint, status text);
    CREATE TABLE public.pending_signups (id serial PRIMARY KEY, token uuid DEFAULT gen_random_uuid(), email text NOT NULL, created_at timestamptz DEFAULT now());
    CREATE TABLE public.email_verification_codes (id serial PRIMARY KEY, email text NOT NULL, purpose text, code_hash text, created_at timestamptz DEFAULT now());
    CREATE TABLE public.oauth_identities (id serial PRIMARY KEY, user_id int, provider text, provider_user_id text, email text);
    CREATE TABLE public.waitlist_signups (id serial PRIMARY KEY, email text NOT NULL UNIQUE, name text);
    CREATE TABLE public.username_reservations (id serial PRIMARY KEY, reserved_for_email text NOT NULL);
    CREATE TABLE public.username_reservation_requests (id serial PRIMARY KEY, kickstarter_email text NOT NULL);
    CREATE TABLE public.signup_eligibility_decisions (session_key text PRIMARY KEY, state text, birth_hash text, expires_at timestamptz, pending_token uuid);
    -- The production helpers these functions call, in their pre-existing shape.
    CREATE OR REPLACE FUNCTION public.protective_age_v1(b date) RETURNS boolean LANGUAGE sql STABLE AS $$
      SELECT b IS NULL OR b < date '1900-01-01' OR b > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date OR
      extract(year FROM (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')) - extract(year FROM b)
      - CASE WHEN to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','MM-DD') < to_char(b,'MM-DD') THEN 1 ELSE 0 END < 18 $$;
    CREATE OR REPLACE FUNCTION public.protective_settings_v1(s jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$ SELECT coalesce(s, '{}'::jsonb) || '{"privacy":{"profileVisibility":"friends"}}'::jsonb $$;
    CREATE OR REPLACE FUNCTION public.require_registration_birthday_v1() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.birth_date IS NULL THEN RAISE EXCEPTION 'invalid_birth_date'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER registration_birthday_required BEFORE INSERT ON public.rora FOR EACH ROW EXECUTE FUNCTION public.require_registration_birthday_v1();
    CREATE OR REPLACE FUNCTION public.reapply_age_privacy_v1() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
    CREATE TRIGGER corrected_age_privacy AFTER UPDATE OF birth_date ON public.rora FOR EACH ROW EXECUTE FUNCTION public.reapply_age_privacy_v1();
    CREATE OR REPLACE FUNCTION public.admin_json_mentions_subject_v1(value jsonb, p_user bigint, p_handle text, p_email text, p_name text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT false $$;
  `);
  await db.query(step1);
  // Without the compatible relaxation the sealed representation cannot be stored at all.
  await assert.rejects(db.query("INSERT INTO rora (username, email, birth_date) VALUES ('no_address', NULL, '1990-01-01')"), /not-null|null value/);
  await db.query(copies);
  await db.query(step2);
  const c = new pg.Client({ connectionString: db.connectionString });
  await c.connect();
  t.after(() => c.end());

  await t.test("a sealed-only row is admitted with 16+ derivatives and refused without them or under 16", async () => {
    const ok = sealedAccount("x", "adult@example.com", adultDob);
    await c.query("INSERT INTO rora (username, email, birth_date, email_enc, email_bidx, birth_date_enc, age_band, is_minor) VALUES ('sealed_adult', NULL, NULL, $1, $2, $3, $4, $5)", [ok.email_enc, ok.email_bidx, ok.birth_date_enc, ok.age_band, ok.is_minor]);
    await assert.rejects(c.query("INSERT INTO rora (username) VALUES ('nothing')"), /invalid_birth_date/);
    const child = sealedAccount("y", "child@example.com", childDob);
    await assert.rejects(c.query("INSERT INTO rora (username, email_enc, email_bidx, birth_date_enc, age_band, is_minor) VALUES ('sealed_child', $1, $2, $3, $4, $5)", [child.email_enc, child.email_bidx, child.birth_date_enc, child.age_band, child.is_minor]), /age_requirement_not_met/);
    await assert.rejects(c.query("INSERT INTO rora (username, email_enc, email_bidx, birth_date_enc) VALUES ('sealed_no_derivatives', $1, $2, $3)", [child.email_enc, child.email_bidx, child.birth_date_enc]), /invalid_birth_date/);
    // Plaintext registration still validates by date.
    await assert.rejects(c.query("INSERT INTO rora (username, email, birth_date) VALUES ('plain_child', 'pc@example.com', $1)", [childDob]), /age_requirement_not_met|rora_birth_date_eligible/);
  });

  await t.test("save_user_v2 validates the date against the derivatives and stores no plaintext", async () => {
    const a = sealedAccount("new", "v2@example.com", adultDob);
    const { rows } = await c.query("SELECT * FROM save_user_v2('v2user', 'hash', 'V2', $1, $2, $3, $4, $5, $6)", [a.email_enc, a.email_bidx, adultDob, a.birth_date_enc, a.age_band, a.is_minor]);
    assert.deepEqual(Object.keys(rows[0]).sort(), ["id", "name", "username"]);
    const row = (await c.query("SELECT email, birth_date, age_band, is_minor FROM rora WHERE id = $1", [rows[0].id])).rows[0];
    assert.equal(row.email, null); assert.equal(row.birth_date, null); assert.equal(row.age_band, "35_44"); assert.equal(row.is_minor, false);
    assert.equal((await c.query("SELECT count(*)::int AS n FROM user_profiles WHERE user_id = $1", [rows[0].id])).rows[0].n, 1);
    // Lying derivatives (adult date, minor flag) are refused; a child is refused; a bad date is refused.
    await assert.rejects(c.query("SELECT * FROM save_user_v2('liar', 'h', 'L', $1, $2, $3, $4, 'under_16', true)", [a.email_enc, "bidx-liar", adultDob, a.birth_date_enc]), /age_derivatives_mismatch/);
    const child = sealedAccount("new", "c@example.com", childDob);
    await assert.rejects(c.query("SELECT * FROM save_user_v2('kid', 'h', 'K', $1, $2, $3, $4, $5, $6)", [child.email_enc, child.email_bidx, childDob, child.birth_date_enc, child.age_band, child.is_minor]), /age_requirement_not_met/);
    await assert.rejects(c.query("SELECT * FROM save_user_v2('future', 'h', 'F', $1, $2, '2999-01-01', $3, '18_24', false)", [a.email_enc, "bidx-future", a.birth_date_enc]), /invalid_birth_date/);
  });

  await t.test("sealing a teen's existing date does not wipe recorded choices; a correction to a younger age does", async () => {
    const { rows } = await c.query("INSERT INTO rora (username, email, birth_date) VALUES ('teen', 'teen@example.com', $1) RETURNING id", [teenDob]);
    const id = rows[0].id;
    await c.query("INSERT INTO privacy_choices VALUES ($1, 'privacy.profileVisibility', '\"public\"'::jsonb)", [id]);
    await c.query("INSERT INTO rora_main_settings (user_id, settings) VALUES ($1, '{\"privacy\":{\"profileVisibility\":\"public\"}}')", [id]);
    // The dual-mode seal: same birthday, derivatives added.
    const d = ageDerivatives(teenDob);
    await c.query("UPDATE rora SET birth_date_enc = $2, age_band = $3, is_minor = $4 WHERE id = $1", [id, sealBirthday({ id, birthDate: teenDob }), d.ageBand, d.isMinor]);
    assert.equal((await c.query("SELECT count(*)::int AS n FROM privacy_choices WHERE user_id = $1", [id])).rows[0].n, 1, "choices survive sealing");
    // The sealed cutover: plaintext retired, still the same birthday.
    await c.query("UPDATE rora SET birth_date = NULL WHERE id = $1", [id]);
    assert.equal((await c.query("SELECT count(*)::int AS n FROM privacy_choices WHERE user_id = $1", [id])).rows[0].n, 1, "choices survive plaintext retirement");
    // Re-sealing the SAME date (key rotation, the daily recheck) is not a correction.
    await c.query("UPDATE rora SET birth_date_enc = $2 WHERE id = $1", [id, sealBirthday({ id, birthDate: teenDob })]);
    assert.equal((await c.query("SELECT count(*)::int AS n FROM privacy_choices WHERE user_id = $1", [id])).rows[0].n, 1, "choices survive a re-seal");
    // An actual correction to a younger (still protected) age, marked as the correction functions mark it, reapplies protection.
    const younger = new Date(Date.now() - 16.2 * 365.25 * 86_400_000).toISOString().slice(0, 10);
    const dy = ageDerivatives(younger);
    await c.query("BEGIN");
    await c.query("SELECT set_config('rora.birthday_correction', 'on', true)");
    await c.query("UPDATE rora SET birth_date_enc = $2, age_band = $3, is_minor = $4 WHERE id = $1", [id, sealBirthday({ id, birthDate: younger }), dy.ageBand, dy.isMinor]);
    await c.query("COMMIT");
    assert.equal((await c.query("SELECT count(*)::int AS n FROM privacy_choices WHERE user_id = $1", [id])).rows[0].n, 0, "a correction wipes choices");
    const settings = (await c.query("SELECT settings FROM rora_main_settings WHERE user_id = $1", [id])).rows[0].settings;
    assert.equal(settings.privacy.profileVisibility, "friends");
  });

  await t.test("protective_age_v2 reads the flag first and stays protective for an unknown row", async () => {
    const { rows } = await c.query("SELECT protective_age_v2(false, NULL) AS adult_flag, protective_age_v2(true, NULL) AS minor_flag, protective_age_v2(NULL, $1) AS adult_date, protective_age_v2(NULL, NULL) AS unknown", [adultDob]);
    assert.deepEqual(rows[0], { adult_flag: false, minor_flag: true, adult_date: false, unknown: true });
  });

  await t.test("the review correction writes sealed columns and validates the date", async () => {
    const ref = "11111111-1111-4111-8111-111111111111";
    const { rows } = await c.query("INSERT INTO rora (username, email, birth_date, eligibility_review_required, eligibility_review_reference) VALUES ('review', 'r@example.com', $1, true, $2) RETURNING id", [adultDob, ref]);
    const id = rows[0].id;
    const corrected = "1995-03-03"; const d = ageDerivatives(corrected);
    const ok = (await c.query("SELECT review_account_birthday_v2($1, $2, $3, $4, $5, $6) AS ok", [id, corrected, sealBirthday({ id, birthDate: corrected }), d.ageBand, d.isMinor, ref])).rows[0].ok;
    assert.equal(ok, true);
    const row = (await c.query("SELECT birth_date, birth_date_enc, age_band, eligibility_review_required FROM rora WHERE id = $1", [id])).rows[0];
    assert.equal(row.birth_date, null); assert.ok(row.birth_date_enc); assert.equal(row.age_band, "25_34"); assert.equal(row.eligibility_review_required, false);
    await assert.rejects(c.query("SELECT review_account_birthday_v2($1, $2, 'enc', 'under_16', true, $3)", [id, childDob, ref]), /age_requirement_not_met/);
  });

  await t.test("signup rejection cleans verification codes through the index", async () => {
    // As the sealed-mode application writes it: no readable address, the envelope and the index.
    const token = (await c.query("INSERT INTO pending_signups (email, email_enc, email_bidx) VALUES (NULL, $1, $2) RETURNING token", [sealEmail({ table: "pending_signups", id: "flow", email: "p@example.com" }), emailIndex("p@example.com")])).rows[0].token;
    await c.query("INSERT INTO email_verification_codes (email, email_bidx, purpose, code_hash) VALUES (NULL, $1, 'signup', 'x')", [emailIndex("p@example.com")]);
    await c.query("INSERT INTO signup_eligibility_decisions (session_key, state, expires_at, pending_token) VALUES ('k', 'eligible', now() + interval '1 hour', $1)", [token]);
    await c.query("SELECT * FROM record_signup_eligibility_v1('k', NULL, true)");
    assert.equal((await c.query("SELECT count(*)::int AS n FROM email_verification_codes")).rows[0].n, 0);
    assert.equal((await c.query("SELECT count(*)::int AS n FROM pending_signups")).rows[0].n, 0);
  });

  await t.test("the CHECK constraint covers the sealed representation", async () => {
    const a = sealedAccount("z", "z@example.com", adultDob);
    // A derivative-only write is refused before any CHECK is reached.
    await assert.rejects(c.query("UPDATE rora SET age_band = 'under_16' WHERE username = 'sealed_adult'"), /age_derivatives_immutable/);
    await assert.rejects(c.query("UPDATE rora SET age_band = 'under_16', is_minor = true, birth_date_enc = $1 WHERE username = 'sealed_adult'", [a.birth_date_enc]), /rora_birth_date_eligible/);
    await assert.rejects(c.query("UPDATE rora SET age_band = '16_17', is_minor = false, birth_date_enc = $1 WHERE username = 'sealed_adult'", [a.birth_date_enc]), /rora_age_derivatives_consistent/);
    await assert.rejects(c.query("INSERT INTO rora (username, birth_date_enc) VALUES ('half', $1)", [a.birth_date_enc]), /invalid_birth_date|rora_birth_date_eligible/);
  });
});
