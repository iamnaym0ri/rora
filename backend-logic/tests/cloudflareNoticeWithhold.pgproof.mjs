// Migration 45 (round 2.2.6 S-04, corrected for iMac #2152 R1 / PS-SAFE-API-756) on a disposable PostgreSQL 17: the
// resumable Cloudflare notice intake. The tables it writes are migration 24's shapes (the object fence and its
// append-only events), the durable CDN invalidation counter, and migrations 01/04's evidence and fallback tables (the
// columns the attempt check reads). Synthetic rows only; two connections prove the concurrent first submissions.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const migration = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.sql");
const rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.rollback.sql");
const box = await startDisposablePostgres("cloudflare-notice-intake", { image: "postgres:17" });
const connect = async (database = null) => {
  const c = new pg.Client({ connectionString: database ? box.connectionString.replace(/\/[^/?]+(\?|$)/, `/${database}$1`) : box.connectionString });
  await c.connect(); return c;
};
let checks = 0;
const check = async (name, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${name}\n`); };
const ACTOR = "cloudflare_notice:11111111-1111-4111-8111-111111111111";
const BASE = `
  DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $$;
  CREATE TABLE public.media_object_withholds (bucket text NOT NULL, object_key text NOT NULL,
    reason text NOT NULL DEFAULT 'known_content_match' CHECK (reason IN ('known_content_match')),
    content_sha256 text CHECK (content_sha256 IS NULL OR content_sha256 ~ '^[a-f0-9]{64}$'),
    withheld_at timestamptz NOT NULL DEFAULT clock_timestamp(), released_at timestamptz, released_by text, release_note text,
    PRIMARY KEY (bucket, object_key),
    CONSTRAINT media_object_withholds_release_shape CHECK ((released_at IS NULL) = (released_by IS NULL) AND (released_at IS NULL) = (release_note IS NULL)));
  CREATE TABLE public.media_object_withhold_events (id bigserial PRIMARY KEY, bucket text NOT NULL, object_key text NOT NULL,
    event text NOT NULL CHECK (event IN ('withheld','released')), content_sha256 text CHECK (content_sha256 IS NULL OR content_sha256 ~ '^[a-f0-9]{64}$'),
    actor text NOT NULL CHECK (length(btrim(actor)) BETWEEN 1 AND 120), note text CHECK (note IS NULL OR length(btrim(note)) BETWEEN 8 AND 300),
    at timestamptz NOT NULL DEFAULT clock_timestamp(), CONSTRAINT media_object_withhold_events_shape CHECK ((event = 'released') = (note IS NOT NULL)));
  CREATE FUNCTION public.media_object_withhold_events_append_only_v1() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'media_object_withhold_events is append-only' USING ERRCODE = '42501'; END $$;
  CREATE TRIGGER media_object_withhold_events_append_only BEFORE UPDATE OR DELETE ON public.media_object_withhold_events FOR EACH ROW EXECUTE FUNCTION public.media_object_withhold_events_append_only_v1();
  CREATE TABLE public.media_cache_invalidation (scope text PRIMARY KEY, generation bigint NOT NULL DEFAULT 0, updated_at timestamptz);
  INSERT INTO public.media_cache_invalidation (scope) VALUES ('media');
  CREATE FUNCTION public.enqueue_media_invalidation_v1() RETURNS bigint LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=public AS $$
    UPDATE media_cache_invalidation SET generation=generation+1, updated_at=clock_timestamp() WHERE scope='media' RETURNING generation $$;
  CREATE FUNCTION public.release_media_withhold_v1(p_bucket text, p_key text, p_note text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
  DECLARE n integer; BEGIN
    UPDATE public.media_object_withholds SET released_at = clock_timestamp(), released_by = current_user, release_note = btrim(p_note)
     WHERE bucket = p_bucket AND object_key = p_key AND released_at IS NULL;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n = 1 THEN INSERT INTO public.media_object_withhold_events (bucket, object_key, event, actor, note) VALUES (p_bucket, p_key, 'released', current_user, btrim(p_note)); END IF;
    RETURN CASE WHEN n = 1 THEN 'released' ELSE 'not_withheld' END; END $$;
  ALTER TABLE public.media_object_withholds ENABLE ROW LEVEL SECURITY; ALTER TABLE public.media_object_withhold_events ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON public.media_object_withholds, public.media_object_withhold_events FROM PUBLIC, anon, authenticated, service_role;
  CREATE TABLE public.child_safety_known_content_evidence (evidence_id uuid PRIMARY KEY, case_reference text);
  CREATE TABLE public.child_safety_known_content_pending (evidence_id uuid PRIMARY KEY, operation jsonb NOT NULL DEFAULT '{}'::jsonb);`;

async function fresh(name) {
  const admin = await connect(); await admin.query(`CREATE DATABASE ${name}`); await admin.end();
  const c = await connect(name); await c.query(BASE); return c;
}
const refused = async (c, sql, args, pattern) => {
  let error; try { await c.query(sql, args); } catch (e) { error = e; }
  await c.query("ROLLBACK").catch(() => {}); assert.match(String(error?.message || ""), pattern);
};
const one = async (c, sql, args = []) => (await c.query(sql, args)).rows[0];
const begin = async (c, key, bucket = "rora-media") => (await one(c, "SELECT begin_cloudflare_notice_v1($1,$2,$3,120) v", [bucket, key, ACTOR])).v;
const advance = (c, id, token, state, extra = {}) => c.query("SELECT advance_cloudflare_notice_v1($1,$2,$3,$4,$5,$6,$7,600) v",
  [id, token, state, extra.evidence ?? null, extra.owner ?? null, extra.caseRef ?? null, extra.failure ?? null]).then((r) => r.rows[0].v);
const counts = async (c, key) => one(c, `SELECT (SELECT count(*)::int FROM cloudflare_notice_intakes WHERE object_key=$1) intakes,
  (SELECT count(*)::int FROM media_object_withhold_events WHERE object_key=$1 AND event='withheld') withheld,
  (SELECT generation::int FROM media_cache_invalidation) generation`, [key]);
const expire = (c, id) => c.query("UPDATE cloudflare_notice_intakes SET lease_until = clock_timestamp() - interval '1 second' WHERE intake_id=$1 AND claim_token IS NOT NULL", [id]);
const E1 = "00000000-0000-4000-8000-0000000000e1", E2 = "00000000-0000-4000-8000-0000000000e2";

let db;
try {
  db = await fresh("main_proof");
  await check("negative controls: without migration 24's events or migrations 01/04's tables the migration refuses", async () => {
    await db.query("ALTER TABLE media_object_withhold_events RENAME TO events_away");
    await refused(db, migration, [], /migration_45_requires_migration_24/);
    await db.query("ALTER TABLE events_away RENAME TO media_object_withhold_events");
    await db.query("ALTER TABLE child_safety_known_content_pending RENAME TO pending_away");
    await refused(db, migration, [], /migration_45_requires_migrations_01_04/);
    await db.query("ALTER TABLE pending_away RENAME TO child_safety_known_content_pending");
  });
  await check("applies; a first notice withholds the object, records its event and invalidation, and opens ONE intake with a claim", async () => {
    await db.query(migration);
    const before = (await counts(db, "posts/77/a.png")).generation;
    const r = await begin(db, "posts/77/a.png");
    assert.equal(r.withhold, "withheld"); assert.equal(r.created, true); assert.equal(r.state, "open"); assert.equal(r.busy, false); assert.match(r.token, /^[0-9a-f-]{36}$/);
    assert.deepEqual(await counts(db, "posts/77/a.png"), { intakes: 1, withheld: 1, generation: before + 1 });
  });
  await check("two concurrent FIRST submissions on a new object (two connections): one intake, one withhold event, one claim; the other answers busy", async () => {
    const a = await connect("main_proof"), b = await connect("main_proof");
    try {
      await a.query("BEGIN"); await b.query("BEGIN");
      const first = await begin(a, "posts/78/race.png");
      const secondP = begin(b, "posts/78/race.png");
      await new Promise((r) => setTimeout(r, 300));
      await a.query("COMMIT");
      const second = await secondP; await b.query("COMMIT");
      assert.equal(first.created, true); assert.equal(first.withhold, "withheld"); assert.ok(first.token);
      assert.equal(second.created, false); assert.equal(second.withhold, "already_withheld"); assert.equal(second.busy, true); assert.equal(second.token, undefined);
      assert.equal(second.intakeId, first.intakeId);
      const n = await counts(db, "posts/78/race.png"); assert.equal(n.intakes, 1); assert.equal(n.withheld, 1);
    } finally { await a.end(); await b.end(); }
  });
  await check("a failed read is noted and released: a re-paste resumes the SAME intake (attempts counted), never a second one", async () => {
    const r1 = await begin(db, "posts/79/b.png");
    assert.equal((await begin(db, "posts/79/b.png")).busy, true, "a live claim answers busy");
    assert.equal(await advance(db, r1.intakeId, r1.token, "open", { failure: "bytes_unavailable" }), "open");
    const r2 = await begin(db, "posts/79/b.png");
    assert.equal(r2.intakeId, r1.intakeId); assert.equal(r2.created, false); assert.equal(r2.attempts, 1); assert.ok(r2.token);
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'open',NULL,NULL,NULL,'x_y',600)", [r1.intakeId, r1.token], /cloudflare_notice_claim_lost/);
    assert.equal(await advance(db, r2.intakeId, r2.token, "handling", { evidence: E1, owner: "known" }), "handling");
    assert.equal(await advance(db, r2.intakeId, r2.token, "handled", { caseRef: "RORA-CASE-1" }), "handled");
    const done = await begin(db, "posts/79/b.png");
    assert.deepEqual([done.state, done.caseReference, done.evidenceId, done.busy, done.token], ["handled", "RORA-CASE-1", E1, false, undefined]);
    assert.deepEqual(await counts(db, "posts/79/b.png"), { intakes: 1, withheld: 1, generation: (await counts(db, "x")).generation });
  });
  await check("resumed handling (two connections): a later paste's claim fences the delayed worker; its heartbeat and completion are refused; no attempt replacement", async () => {
    const worker = await connect("main_proof"), later = await connect("main_proof");
    try {
      const r = await begin(worker, "posts/80/c.png");
      assert.equal(await advance(worker, r.intakeId, r.token, "handling", { evidence: E1, owner: "absent" }), "handling");
      assert.equal(await advance(worker, r.intakeId, r.token, "heartbeat"), "handling", "the live worker extends its claim");
      await expire(db, r.intakeId);
      const again = await begin(later, "posts/80/c.png");
      assert.deepEqual([again.state, again.evidenceId, again.busy], ["handling", E1, false]); assert.ok(again.token); assert.ok(again.lastActivityAt);
      for (const [state, extra] of [["heartbeat", {}], ["handled", {}], ["open", { failure: "match_not_durable" }]]) {
        await refused(worker, "SELECT advance_cloudflare_notice_v1($1,$2,$3,NULL,NULL,NULL,$4,600)", [r.intakeId, r.token, state, extra.failure ?? null], /cloudflare_notice_claim_lost/);
      }
      await refused(later, "SELECT advance_cloudflare_notice_v1($1,$2,'handling',$3,'known',NULL,NULL,600)", [r.intakeId, again.token, E2], /cloudflare_notice_transition_invalid/);
      assert.equal(await advance(later, r.intakeId, again.token, "manual", { failure: "attempt_unfinished" }), "manual");
      await refused(worker, "SELECT advance_cloudflare_notice_v1($1,$2,'heartbeat',NULL,NULL,NULL,NULL,600)", [r.intakeId, r.token], /cloudflare_notice_claim_lost/);
      assert.deepEqual(await one(db, "SELECT state, evidence_id, claim_token FROM cloudflare_notice_intakes WHERE intake_id=$1", [r.intakeId]), { state: "manual", evidence_id: E1, claim_token: null });
    } finally { await worker.end(); await later.end(); }
  });
  await check("an UNRESOLVED attempt keeps its evidence id; a committed write whose reply was lost refuses any replacement (evidence or fallback row), then reconciles to handled", async () => {
    const E5 = "00000000-0000-4000-8000-0000000000e5";
    const r = await begin(db, "posts/83/f.png");
    await advance(db, r.intakeId, r.token, "handling", { evidence: E5, owner: "known" });
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'unresolved',NULL,NULL,NULL,NULL,600)", [r.intakeId, r.token], /cloudflare_notice_failure_required/);
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'open',NULL,NULL,NULL,'x_y',600)", [r.intakeId, r.token], /cloudflare_notice_transition_invalid/);
    assert.equal(await advance(db, r.intakeId, r.token, "unresolved", { failure: "match_outcome_unknown" }), "unresolved");
    assert.deepEqual(await one(db, "SELECT state, evidence_id, claim_token, attempts FROM cloudflare_notice_intakes WHERE intake_id=$1", [r.intakeId]),
      { state: "unresolved", evidence_id: E5, claim_token: null, attempts: 1 });
    // The write the worker could not confirm DID commit (a lost reply): the fallback row, then the recorded row.
    await db.query("INSERT INTO child_safety_known_content_pending (evidence_id) VALUES ($1) ON CONFLICT DO NOTHING", [E5]);
    await db.query("UPDATE cloudflare_notice_intakes SET updated_at = clock_timestamp() - interval '10 minutes' WHERE intake_id=$1", [r.intakeId]);
    const again = await begin(db, "posts/83/f.png");
    assert.deepEqual([again.state, again.evidenceId], ["unresolved", E5]);
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'handling',$3,'known',NULL,NULL,600)", [r.intakeId, again.token, E2], /cloudflare_notice_attempt_recorded/);
    await db.query("DELETE FROM child_safety_known_content_pending WHERE evidence_id=$1", [E5]);
    await db.query("INSERT INTO child_safety_known_content_evidence (evidence_id, case_reference) VALUES ($1,'RORA-CASE-83') ON CONFLICT DO NOTHING", [E5]);
    assert.equal((await begin(db, "posts/83/f.png")).busy, true, "the reconciling paste's claim (600 s) is still live");
    await expire(db, r.intakeId);
    const third = await begin(db, "posts/83/f.png");
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'handling',$3,'known',NULL,NULL,600)", [r.intakeId, third.token, E2], /cloudflare_notice_attempt_recorded/);
    assert.equal(await advance(db, r.intakeId, third.token, "handled", { caseRef: "RORA-CASE-83" }), "handled");
    assert.equal((await one(db, "SELECT count(*)::int n FROM child_safety_known_content_evidence WHERE evidence_id IN ($1,$2)", [E5, E2])).n, 1, "one case, never two");
  });
  await check("a PROVEN-absent unresolved attempt is replaced (new id only) after the 120 s settle, measured from the unresolved moment; re-pastes never restart it; claims default to 600 s", async () => {
    const E3 = "00000000-0000-4000-8000-0000000000e3", E4 = "00000000-0000-4000-8000-0000000000e4";
    const r = (await one(db, "SELECT begin_cloudflare_notice_v1('rora-media','posts/84/g.png',$1) v", [ACTOR])).v;
    const lease = (await one(db, "SELECT extract(epoch FROM lease_until - clock_timestamp())::int s FROM cloudflare_notice_intakes WHERE intake_id=$1", [r.intakeId])).s;
    assert.ok(lease > 590 && lease <= 600, `default begin claim ${lease}`);
    await db.query("SELECT advance_cloudflare_notice_v1($1,$2,'handling',$3,'known')", [r.intakeId, r.token, E3]);
    const hb = (await one(db, "SELECT extract(epoch FROM lease_until - clock_timestamp())::int s FROM cloudflare_notice_intakes WHERE intake_id=$1", [r.intakeId])).s;
    assert.ok(hb > 590 && hb <= 600, `default handling claim ${hb}`);
    await advance(db, r.intakeId, r.token, "unresolved", { failure: "match_outcome_unknown" });
    const at = (await one(db, "SELECT updated_at FROM cloudflare_notice_intakes WHERE intake_id=$1", [r.intakeId])).updated_at;
    const again = await begin(db, "posts/84/g.png");
    assert.equal((await one(db, "SELECT updated_at FROM cloudflare_notice_intakes WHERE intake_id=$1", [r.intakeId])).updated_at.getTime(), at.getTime(), "issuing a claim is not activity");
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'handling',$3,'known',NULL,NULL,600)", [r.intakeId, again.token, E4], /cloudflare_notice_attempt_settling/);
    await db.query("UPDATE cloudflare_notice_intakes SET updated_at = clock_timestamp() - interval '121 seconds' WHERE intake_id=$1", [r.intakeId]);
    const later = await begin(db, "posts/84/g.png");
    assert.equal(later.busy, true, "the earlier claim (600 s) is still live");
    await db.query("UPDATE cloudflare_notice_intakes SET lease_until = clock_timestamp() - interval '1 second' WHERE intake_id=$1", [r.intakeId]);
    const fresh = await begin(db, "posts/84/g.png");
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'handling',$3,'known',NULL,NULL,600)", [r.intakeId, fresh.token, E3], /cloudflare_notice_handling_invalid/);
    assert.equal(await advance(db, r.intakeId, fresh.token, "handling", { evidence: E4, owner: "known" }), "handling");
    assert.equal(await advance(db, r.intakeId, fresh.token, "handled", {}), "handled");
  });
  await check("reconciling an unresolved attempt: a failed owner/byte read is a failure note that KEEPS the state and evidence id, counts the attempt and releases the claim; manual still reachable", async () => {
    const E6 = "00000000-0000-4000-8000-0000000000e6", E7 = "00000000-0000-4000-8000-0000000000e7";
    const r = await begin(db, "posts/85/h.png");
    await advance(db, r.intakeId, r.token, "handling", { evidence: E6, owner: "known" });
    await advance(db, r.intakeId, r.token, "unresolved", { failure: "match_outcome_unknown" });
    await db.query("UPDATE cloudflare_notice_intakes SET updated_at = clock_timestamp() - interval '10 minutes' WHERE intake_id=$1", [r.intakeId]);
    const again = await begin(db, "posts/85/h.png");
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'unresolved',NULL,NULL,NULL,NULL,600)", [r.intakeId, again.token], /cloudflare_notice_failure_required/);
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'open',NULL,NULL,NULL,'owner_unavailable',600)", [r.intakeId, again.token], /cloudflare_notice_transition_invalid/);
    assert.equal(await advance(db, r.intakeId, again.token, "unresolved", { failure: "owner_unavailable" }), "unresolved");
    assert.deepEqual(await one(db, "SELECT state, evidence_id, attempts, last_failure, claim_token FROM cloudflare_notice_intakes WHERE intake_id=$1", [r.intakeId]),
      { state: "unresolved", evidence_id: E6, attempts: 2, last_failure: "owner_unavailable", claim_token: null });
    // The note is activity: the replacement waits for the settle window again; every other safeguard stays.
    const third = await begin(db, "posts/85/h.png");
    assert.equal(third.attempts, 2);
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'handling',$3,'known',NULL,NULL,600)", [r.intakeId, third.token, E7], /cloudflare_notice_attempt_settling/);
    assert.equal(await advance(db, r.intakeId, third.token, "manual", { failure: "bytes_unavailable" }), "manual");
    assert.deepEqual(await one(db, "SELECT state, evidence_id, attempts FROM cloudflare_notice_intakes WHERE intake_id=$1", [r.intakeId]), { state: "manual", evidence_id: E6, attempts: 3 });
  });
  await check("transitions: manual needs a failure and ends the intake; nothing leaves a terminal state; no skip from open to handled", async () => {
    const r = await begin(db, "posts/81/d.png");
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'handled',NULL,NULL,NULL,NULL,600)", [r.intakeId, r.token], /cloudflare_notice_transition_invalid/);
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'manual',NULL,NULL,NULL,NULL,600)", [r.intakeId, r.token], /cloudflare_notice_failure_required/);
    await refused(db, "SELECT advance_cloudflare_notice_v1($1,$2,'handling',$3,'maybe',NULL,NULL,600)", [r.intakeId, r.token, E1], /cloudflare_notice_handling_invalid/);
    assert.equal(await advance(db, r.intakeId, r.token, "manual", { failure: "bytes_absent" }), "manual");
    const row = await one(db, "SELECT state, last_failure, completed_at IS NOT NULL done, claim_token FROM cloudflare_notice_intakes WHERE intake_id=$1", [r.intakeId]);
    assert.deepEqual(row, { state: "manual", last_failure: "bytes_absent", done: true, claim_token: null });
    assert.equal((await begin(db, "posts/81/d.png")).state, "manual");
  });
  await check("a new notice after the operator released the object is a NEW intake (a new withhold episode)", async () => {
    assert.equal((await one(db, "SELECT release_media_withhold_v1('rora-media','posts/79/b.png','fixture review released') v")).v, "released");
    const r = await begin(db, "posts/79/b.png");
    assert.equal(r.withhold, "withheld"); assert.equal(r.created, true); assert.equal(r.state, "open");
    assert.equal((await counts(db, "posts/79/b.png")).intakes, 2);
  });
  await check("the attempt check: none, the migration 04 fallback, a recorded match with its case", async () => {
    const st = async (id) => (await one(db, "SELECT known_content_attempt_recorded_v1($1) v", [id])).v;
    assert.deepEqual(await st(E1), { state: "none", caseReference: null });
    await db.query("INSERT INTO child_safety_known_content_pending (evidence_id) VALUES ($1)", [E1]);
    assert.deepEqual(await st(E1), { state: "pending", caseReference: null });
    await db.query("INSERT INTO child_safety_known_content_evidence (evidence_id, case_reference) VALUES ($1, 'RORA-CASE-9')", [E1]);
    assert.deepEqual(await st(E1), { state: "recorded", caseReference: "RORA-CASE-9" });
  });
  await check("refusals: the evidence bucket, an empty key, a malformed actor, a bad lease; nothing written", async () => {
    const before = (await one(db, "SELECT (SELECT count(*)::int FROM media_object_withhold_events) e, (SELECT count(*)::int FROM cloudflare_notice_intakes) i"));
    await refused(db, "SELECT begin_cloudflare_notice_v1('child-safety-evidence','x.seal',$1,120)", [ACTOR], /media_withhold_target_invalid/);
    await refused(db, "SELECT begin_cloudflare_notice_v1('rora-media','',$1,120)", [ACTOR], /media_withhold_target_invalid/);
    await refused(db, "SELECT begin_cloudflare_notice_v1('rora-media','k','no actor shape',120)", [], /media_withhold_actor_invalid/);
    await refused(db, "SELECT begin_cloudflare_notice_v1('rora-media','k',$1,5)", [ACTOR], /cloudflare_notice_lease_invalid/);
    await refused(db, "SELECT withhold_media_object_v1('rora-media','k','XYZ',$1)", [ACTOR], /media_withhold_digest_invalid/);
    assert.deepEqual(await one(db, "SELECT (SELECT count(*)::int FROM media_object_withhold_events) e, (SELECT count(*)::int FROM cloudflare_notice_intakes) i"), before);
  });
  await check("D-066-style runtime: service_role runs the intake and reads the table; anon and authenticated can do neither", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const fn of ["begin_cloudflare_notice_v1(text,text,text,integer)", "advance_cloudflare_notice_v1(uuid,uuid,text,uuid,text,text,text,integer)", "known_content_attempt_recorded_v1(uuid)", "withhold_media_object_v1(text,text,text,text)"]) {
        assert.equal((await one(db, "SELECT has_function_privilege($1,$2,'EXECUTE') ok", [role, fn])).ok, false, `${role} ${fn}`);
      }
      await db.query("BEGIN"); await db.query(`SET LOCAL ROLE ${role}`);
      let code = null; try { await db.query("SELECT 1 FROM cloudflare_notice_intakes"); } catch (e) { code = e.code; }
      await db.query("ROLLBACK"); assert.equal(code, "42501", role);
    }
    await db.query("BEGIN"); await db.query("SET LOCAL ROLE service_role");
    const r = (await one(db, "SELECT begin_cloudflare_notice_v1('rora-media','posts/82/e.png',$1,120) v", [ACTOR])).v;
    const n = (await one(db, "SELECT count(*)::int n FROM cloudflare_notice_intakes WHERE object_key='posts/82/e.png'")).n;
    let write = null; try { await db.query("UPDATE cloudflare_notice_intakes SET attempts = 5"); } catch (e) { write = e.code; }
    await db.query("ROLLBACK");
    assert.equal(r.created, true); assert.equal(n, 1); assert.equal(write, "42501", "service_role writes only through the functions");
  });
  await check("rollback with intakes: the functions go, the intake table stays (data-preserving), every withhold and event stays", async () => {
    const kept = (await db.query("SELECT bucket, object_key, released_at FROM media_object_withholds ORDER BY 2")).rows;
    const evs = (await one(db, "SELECT count(*)::int n FROM media_object_withhold_events")).n;
    const intakes = (await one(db, "SELECT count(*)::int n FROM cloudflare_notice_intakes")).n;
    await db.query(rollback);
    assert.equal((await one(db, "SELECT count(*)::int n FROM pg_proc WHERE proname IN ('begin_cloudflare_notice_v1','advance_cloudflare_notice_v1','known_content_attempt_recorded_v1','withhold_media_object_v1')")).n, 0);
    assert.deepEqual((await db.query("SELECT bucket, object_key, released_at FROM media_object_withholds ORDER BY 2")).rows, kept);
    assert.equal((await one(db, "SELECT count(*)::int n FROM media_object_withhold_events")).n, evs);
    assert.equal((await one(db, "SELECT count(*)::int n FROM cloudflare_notice_intakes")).n, intakes);
  });
  await check("rollback with no intake drops the empty table too", async () => {
    const e = await fresh("empty_proof");
    await e.query(migration); await e.query(rollback);
    assert.equal((await one(e, "SELECT to_regclass('public.cloudflare_notice_intakes') t")).t, null);
    await e.end();
  });
  process.stdout.write(`${JSON.stringify({ pass: true, checks })}\n`);
} finally {
  await db?.end().catch(() => {});
  await box.stop();
}
