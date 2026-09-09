// Isolated database only: no .env, external services, real accounts or mail.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import EmbeddedPostgres from "embedded-postgres";
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "rora-eligibility-proof-"));
const port = 57000 + Math.floor(Math.random() * 6000);
const engine = new EmbeddedPostgres({ databaseDir: directory, user: "postgres", password: "fixture", port, persistent: false });
let db, other, count = 0;
const check = async (name, run) => { await run(); count++; process.stdout.write(`PASS ${name}\n`); };
try {
  await engine.initialise(); await engine.start(); await engine.createDatabase("eligibility_fixture");
  const config = { host: "127.0.0.1", port, user: "postgres", password: "fixture", database: "eligibility_fixture" };
  db = new pg.Client(config); other = new pg.Client(config); await db.connect(); await other.connect();
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE TABLE rora(id bigint PRIMARY KEY,birth_date date);
    CREATE TABLE pending_signups(token uuid PRIMARY KEY,email text);
    CREATE TABLE email_verification_codes(email text,purpose text);
    CREATE TABLE account_deletion_requests(id bigint,cleanup_user_id bigint,status text);
    CREATE TABLE account_erasure_ledger(user_id bigint);`);
  await db.query(fs.readFileSync(new URL("../scripts/sql/2026-09-07_legal_eligibility.sql", import.meta.url), "utf8"));
  await check("database registration rejects missing, future and underage dates at the UTC birthday boundary", async () => {
    await assert.rejects(db.query("INSERT INTO rora(id) VALUES(99)"), /invalid_birth_date/);
    await assert.rejects(db.query("INSERT INTO rora(id,birth_date) VALUES(99,(clock_timestamp() AT TIME ZONE 'UTC')::date+1)"), /invalid_birth_date/);
    await assert.rejects(db.query("INSERT INTO rora(id,birth_date) VALUES(99,((clock_timestamp() AT TIME ZONE 'UTC')::date-interval '16 years'+interval '1 day')::date)"), /age_requirement_not_met/);
    await db.query("INSERT INTO rora(id,birth_date) VALUES(99,((clock_timestamp() AT TIME ZONE 'UTC')::date-interval '16 years')::date)");
    await db.query("DELETE FROM rora WHERE id=99");
  });
  const key = "a".repeat(64), hash = "b".repeat(64), token = "11111111-1111-4111-8111-111111111111";
  const decide = "SELECT * FROM record_signup_eligibility_v1($1,$2,$3)";
  await check("only neutral minimal decisions are stored, and anonymous roles cannot read them", async () => {
    const row = (await db.query(decide, [key, hash, false])).rows[0];
    assert.equal(row.state, "eligible"); assert.equal(row.birth_hash, hash);
    assert.ok(Math.abs(row.expires_at - Date.now() - 30 * 60e3) < 5000);
    await other.query("SET ROLE anon");
    await assert.rejects(other.query("SELECT * FROM signup_eligibility_decisions"), /permission denied/);
    await assert.rejects(other.query(decide, [key, hash, false]), /permission denied/);
    await other.query("RESET ROLE");
  });
  await check("rejection removes bound pending credentials and verification records", async () => {
    await db.query("INSERT INTO pending_signups VALUES($1,'synthetic@example.test');", [token]);
    await db.query("INSERT INTO email_verification_codes VALUES('synthetic@example.test','signup')");
    assert.equal((await db.query("SELECT bind_signup_eligibility_v1($1,$2) AS ok", [key, token])).rows[0].ok, true);
    const row = (await db.query(decide, [key, null, true])).rows[0];
    assert.equal(row.state, "rejected"); assert.equal(row.birth_hash, null); assert.equal(row.pending_token, null);
    assert.equal((await db.query("SELECT count(*)::int n FROM pending_signups")).rows[0].n, 0);
    assert.equal((await db.query("SELECT count(*)::int n FROM email_verification_codes")).rows[0].n, 0);
  });
  await check("concurrent eligible retries cannot replace a rejected decision or extend its hold", async () => {
    const before = (await db.query("SELECT expires_at FROM signup_eligibility_decisions WHERE session_key=$1", [key])).rows[0];
    await Promise.all([db.query(decide, [key, hash, false]), other.query(decide, [key, hash, false])]);
    const row = (await db.query("SELECT * FROM read_signup_eligibility_v1($1)", [key])).rows[0];
    assert.equal(row.state, "rejected"); assert.equal(+row.expires_at, +before.expires_at);
    assert.equal((await db.query("SELECT bind_signup_eligibility_v1($1,$2) AS ok", [key, token])).rows[0].ok, false);
  });
  await check("expired decisions are unavailable and are actually deleted by maintenance", async () => {
    await db.query("UPDATE signup_eligibility_decisions SET expires_at=clock_timestamp()-interval '1 second'");
    assert.equal((await db.query("SELECT * FROM read_signup_eligibility_v1($1)", [key])).rowCount, 0);
    assert.equal(Number((await db.query("SELECT prune_signup_eligibility_v1() n")).rows[0].n), 1);
  });
  await check("existing account holds hide content without starting ordinary deletion", async () => {
    await db.query("INSERT INTO rora(id,birth_date) VALUES(42,'2000-02-29')");
    const ref = (await db.query("SELECT hold_account_eligibility_v1(42,'self_declared_under_13') ref")).rows[0].ref;
    assert.equal((await db.query("SELECT account_is_hidden(42) hidden")).rows[0].hidden, true);
    assert.equal((await db.query("SELECT count(*)::int n FROM account_deletion_requests")).rows[0].n, 0);
    await assert.rejects(db.query("SELECT review_account_birthday_v1(42,current_date,$1)", [ref]), /age_requirement_not_met/);
    assert.equal((await db.query("SELECT review_account_birthday_v1(42,'2000-02-29',gen_random_uuid()) ok")).rows[0].ok, false);
    assert.equal((await db.query("SELECT review_account_birthday_v1(42,'2000-02-29',$1) ok", [ref])).rows[0].ok, true);
    assert.equal((await db.query("SELECT account_is_hidden(42) hidden")).rows[0].hidden, false);
    const cleared = (await db.query('SELECT eligibility_review_reason,eligibility_review_reference,eligibility_review_started_at FROM rora WHERE id=42')).rows[0];
    assert.deepEqual(Object.values(cleared), [null, null, null]);
    const nextRef = (await db.query("SELECT hold_account_eligibility_v1(42,'invalid_stored_birthday') ref")).rows[0].ref;
    assert.notEqual(nextRef, ref);
  });
  process.stdout.write(`${count} isolated eligibility PostgreSQL proofs passed\n`);
} finally {
  await other?.end(); await db?.end(); await engine.stop().catch(() => {}); fs.rmSync(directory, { recursive: true, force: true });
}
