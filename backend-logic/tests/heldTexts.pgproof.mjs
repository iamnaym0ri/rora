// PLATFORM-SWEEP migration 11 (PS-SAFE-API-011 hold tier): public.held_texts on
// a disposable PostgreSQL 17, then the REAL held-text store
// (moderationArch/textSafety/heldTextService.js) through the backend's runtime
// role (service_role, BYPASSRLS as live) via tests/helpers/pgRestSubset.mjs
// (not PostgREST). Synthetic ids; only the nonsense canary as text.
//
//   node tests/heldTexts.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= (await import("../shared/protectedData.js")).generateKeyMaterial();
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "proof";
const held = await import("../moderationArch/textSafety/heldTextService.js");
pg.types.setTypeParser(1184, (v) => v);
const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-10-30_11_held_texts.sql"), ROLLBACK = SQL("PLATFORM_SWEEP_2026-10-30_11_held_texts.rollback.sql");
const box = await startDisposablePostgres("held-texts", { image: "postgres:17" });
const admin = new pg.Client({ connectionString: box.connectionString }), runtime = new pg.Client({ connectionString: box.connectionString });
const checks = []; let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
// Keyed verifier digests (the column CHECKs require the verifier format).
const VFY = (c) => `vfy.v1.held-text.k1.${c.repeat(43)}`;
const HASH = `vfy.v1.held-operation.k1.${"h".repeat(43)}`;
const denied = async (client, sql, params = []) => { try { await client.query(sql, params); return false; } catch (e) { return e.code; } };
const fakeReq = (over = {}) => ({ method: "POST", route: { path: "/messages/send" }, params: {}, body: { threadId: 2, text: "[sweep-test] zqxv-canary-hold" },
  headers: { "idempotency-key": "11111111-2222-4333-8444-555555555555" }, get(name) { return this.headers[String(name).toLowerCase()]; }, user: { id: 960001 }, ...over });
try {
  for (const c of [admin, runtime]) await c.connect();
  await admin.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY); INSERT INTO rora SELECT g FROM generate_series(960001, 960003) g;`);
  // The reliable layer's real write contract (contract .5 reconciles from it): the receipt table, a
  // minimal main_messages, the REAL migration 10 (tombstones, cancel_client_operation_v1, the insert
  // guard and record_client_operation_v1) and the receipt trigger as live.
  await admin.query(`CREATE TABLE public.client_operation_receipts (user_id bigint NOT NULL, kind text NOT NULL, operation_id uuid NOT NULL,
      request_hash text NOT NULL, result_id bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, kind, operation_id));
    GRANT SELECT ON public.client_operation_receipts TO service_role;
    CREATE TABLE public.main_messages (id bigserial PRIMARY KEY, sender_id bigint NOT NULL, body text, client_operation_id uuid, client_request_hash text);`);
  await admin.query(SQL("MEDIA_SAFETY_2026-10-06_10_operation_cancellation.sql"));
  await admin.query(`CREATE TRIGGER record_client_operation AFTER INSERT ON public.main_messages FOR EACH ROW EXECUTE FUNCTION public.record_client_operation_v1('main_message', 'sender_id')`);
  await step("#1301: migration 11 refuses without its prerequisites (the three receipt tables and the tombstones), changing nothing", async () => {
    await assert.rejects(admin.query(MIGRATION), /held_texts prerequisite missing/);
    await admin.query("ROLLBACK").catch(() => {});
    assert.equal((await admin.query(`SELECT to_regclass('public.held_texts') t`)).rows[0].t, null);
  });
  // The other two receipt namespaces, with the key columns of their live definitions (the fence reads only those).
  await admin.query(`CREATE TABLE public.verse_dm_operation_receipts (user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE, operation_id uuid NOT NULL,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp(), result_id uuid, PRIMARY KEY (user_id, operation_id));
    CREATE TABLE public.channel_hub_send_receipts (actor_user_id bigint NOT NULL, verse_id bigint NOT NULL, action_id uuid NOT NULL, message_id uuid,
      created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (actor_user_id, verse_id, action_id));
    GRANT SELECT ON public.verse_dm_operation_receipts, public.channel_hub_send_receipts TO service_role;`);
  await step("migration 11 applies, and applies again (idempotent)", async () => { await admin.query(MIGRATION); await admin.query(MIGRATION); });
  await step("#1301 catalog: the decision fence on held_texts and the receipt fence on all three receipt tables; neither function is executable by PUBLIC, anon or authenticated", async () => {
    const triggers = (await admin.query(`SELECT c.relname, t.tgname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE t.tgname IN ('held_text_decision_fence','held_text_receipt_fence') ORDER BY 1`)).rows;
    assert.deepEqual(triggers.map((r) => `${r.relname}.${r.tgname}`), ["channel_hub_send_receipts.held_text_receipt_fence", "client_operation_receipts.held_text_receipt_fence",
      "held_texts.held_text_decision_fence", "verse_dm_operation_receipts.held_text_receipt_fence"]);
    for (const fn of ["public.held_text_decision_fence_v1()", "public.held_text_receipt_fence_v1()"]) {
      for (const role of ["anon", "authenticated"]) assert.equal((await admin.query(`SELECT has_function_privilege($1, $2, 'EXECUTE') h`, [role, fn])).rows[0].h, false, `${role} ${fn}`);
      const acl = (await admin.query(`SELECT proacl::text a FROM pg_proc WHERE oid = $1::regprocedure`, [fn])).rows[0].a;
      assert.ok(acl && !/(^|[{,])=X/.test(acl), `PUBLIC execute on ${fn}: ${acl}`);
    }
  });
  await step("catalog: RLS on, no policy; service_role SELECT/INSERT/UPDATE/DELETE only; anon and authenticated have nothing", async () => {
    const r = (await admin.query(`SELECT relrowsecurity FROM pg_class WHERE oid='public.held_texts'::regclass`)).rows[0];
    assert.equal(r.relrowsecurity, true);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM pg_policies WHERE tablename='held_texts'`)).rows[0].n, 0);
    for (const [role, privs] of [["service_role", ["SELECT", "INSERT", "UPDATE", "DELETE"]], ["anon", []], ["authenticated", []]]) {
      for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE"]) {
        const has = (await admin.query(`SELECT has_table_privilege($1, 'public.held_texts', $2) h`, [role, p])).rows[0].h;
        assert.equal(has, privs.includes(p), `${role} ${p}`);
      }
    }
  });
  await runtime.query("SET ROLE service_role");
  // A zone with daylight saving (the iMac's cluster): 30 Oct + 14 days crosses the 1 Nov change.
  await runtime.query("SET TIME ZONE 'America/Chicago'");
  const db = createPgRestSubset(runtime);
  await step("D-066: the REAL store holds a request and reads it back through service_role", async () => {
    const out = await held.holdRequest({ req: fakeReq(), surface: "main_dm", texts: ["[sweep-test] zqxv-canary-hold"], matched: ["canary.hold"], versions: ["operator-2026-10-30.2"] }, { db });
    assert.match(out.heldId, /^[0-9a-f-]{36}$/);
    assert.deepEqual(out.target, { type: "main_thread", id: "2" });
    const items = await held.listOwnHeldTexts({ userId: 960001 }, { db });
    assert.equal(items.length, 1);
    assert.equal(items[0].text, "[sweep-test] zqxv-canary-hold");
    // One clock reading for both defaults: 14 calendar days in the inserting session's zone, exactly.
    assert.equal((await runtime.query(`SELECT expires_at = created_at + interval '14 days' AS fourteen FROM held_texts`)).rows[0].fourteen, true);
  });
  await step("receipt-first in real SQL (H1): the same request under the operation resolves to the same held id; a different request is a conflict; one row", async () => {
    const again = await held.holdRequest({ req: fakeReq(), surface: "main_dm", texts: ["[sweep-test] zqxv-canary-hold"], matched: ["canary.hold"], versions: ["v"] }, { db });
    const first = (await admin.query(`SELECT id, operation_scope FROM held_texts`)).rows;
    assert.equal(first.length, 1);
    assert.equal(again.resolved.status, 202);
    assert.equal(again.resolved.body.heldId, first[0].id);
    assert.equal(first[0].operation_scope, "route:main_dm POST /messages/send");
    const changed = await held.holdRequest({ req: fakeReq({ body: { threadId: 9, text: "[sweep-test] zqxv-canary-hold" } }), surface: "main_dm", texts: ["[sweep-test] zqxv-canary-hold"], matched: ["canary.hold"], versions: ["v"] }, { db });
    assert.equal(changed.resolved.status, 409);
    assert.equal(changed.resolved.body.code, "idempotency_conflict");
    assert.equal((await admin.query(`SELECT count(*)::int n FROM held_texts`)).rows[0].n, 1);
  });
  await step("anon and authenticated cannot read or write held text (42501)", async () => {
    for (const role of ["anon", "authenticated"]) {
      const c = new pg.Client({ connectionString: box.connectionString }); await c.connect();
      try {
        await c.query(`SET ROLE ${role}`);
        assert.equal(await denied(c, `SELECT * FROM held_texts`), "42501");
        assert.equal(await denied(c, `INSERT INTO held_texts(user_id,surface,route_method,route_path,kind,request,text_digest,term_ids,list_versions,operation_scope,request_hash) VALUES (960002,'main_dm','POST','/x','create','{}','${VFY("a")}','{}','{}','route:x','${HASH}')`), "42501");
      } finally { await c.end(); }
    }
  });
  await step("CHECKs: no text once decided; held always has text; decided rows carry decision time and retention; bad shapes refused", async () => {
    const base = `user_id,surface,route_method,route_path,kind,text_digest,term_ids,list_versions,operation_scope,request_hash`;
    const vals = `960002,'main_dm','POST','/x','create','${VFY("b")}','{}','{}','route:x','${HASH}'`;
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request) VALUES (${vals},NULL)`), "23514", "held without text");
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,state,decided_at,retain_until) VALUES (${vals},'{}','refused',now(),now()+interval '1 year')`), "23514", "decided with text");
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,state) VALUES (${vals},NULL,'refused')`), "23514", "decided without its decision time");
    assert.equal(await admin.query(`INSERT INTO held_texts(${base},request,state,decided_at,retain_until) VALUES (${vals},NULL,'refused',now(),now()+interval '1 year')`).then(() => true), true);
    assert.equal(await denied(admin, `INSERT INTO held_texts(user_id,surface,route_method,route_path,kind,request,text_digest,term_ids,list_versions,operation_scope,request_hash) VALUES (960002,'Main DM','POST','/x','create','{}','${VFY("c")}','{}','{}','route:x','${HASH}')`), "23514", "surface shape");
    assert.equal(await denied(admin, `INSERT INTO held_texts(user_id,surface,route_method,route_path,kind,request,text_digest,term_ids,list_versions,operation_scope,request_hash) VALUES (960002,'main_dm','GET','/x','create','{}','${VFY("c")}','{}','{}','route:x','${HASH}')`), "23514", "method");
    assert.equal(await denied(admin, `INSERT INTO held_texts(user_id,surface,route_method,route_path,kind,request,text_digest,term_ids,list_versions,operation_scope,request_hash) VALUES (960002,'main_dm','POST','/x','create', jsonb_build_object('text', repeat('x', 70000)),'${VFY("c")}','{}','{}','route:x','${HASH}')`), "23514", "request size");
  });
  await step("H4: a decided row needs BOTH decision timestamps; an undecided row neither (all four NULL combinations, per state class)", async () => {
    const base = `user_id,surface,route_method,route_path,kind,text_digest,term_ids,list_versions,operation_scope,request_hash`;
    const vals = `960002,'main_dm','POST','/x','create','${VFY("g")}','{}','{}','route:x','${HASH}'`;
    const combos = [["now()", "now() + interval '1 year'"], ["now()", "NULL"], ["NULL", "now() + interval '1 year'"], ["NULL", "NULL"]];
    const decided = [];
    for (const [d, r] of combos) decided.push(await denied(admin, `INSERT INTO held_texts(${base},request,state,decided_at,retain_until) VALUES (${vals},NULL,'refused',${d},${r})`));
    assert.deepEqual(decided, [false, "23514", "23514", "23514"], "decided: only both timestamps");
    const undecided = [];
    for (const [d, r] of combos) undecided.push(await denied(admin, `INSERT INTO held_texts(${base},request,decided_at,retain_until) VALUES (${vals},'{}',${d},${r})`));
    assert.deepEqual(undecided, ["23514", "23514", "23514", false], "held: neither timestamp");
    await admin.query(`DELETE FROM held_texts WHERE text_digest = '${VFY("g")}'`);
  });
  await step("the reviewer's expiry check: expires_at - (created_at + 14 days) drift is exactly 0 in a daylight-saving zone", async () => {
    const drift = (await runtime.query(`SELECT extract(epoch FROM expires_at - (created_at + interval '14 days'))::float8 AS d FROM held_texts ORDER BY created_at LIMIT 1`)).rows[0].d;
    assert.equal(drift, 0);
  });
  await step("amended 11: release claim, decision detail and notice marker shapes (every side non-NULL boolean)", async () => {
    const base = `user_id,surface,route_method,route_path,kind,text_digest,term_ids,list_versions,operation_scope,request_hash`;
    const vals = `960002,'main_dm','POST','/x','create','${VFY("d")}','{}','{}','route:x','${HASH}'`;
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,state) VALUES (${vals},'{}','releasing')`), "23514", "releasing without its claim");
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,state,release_claimed_at) VALUES (${vals},NULL,'releasing',now())`), "23514", "releasing without its text");
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,state,release_claimed_at) VALUES (${vals},'{}','held',now())`), "23514", "held with a claim");
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,notified_at) VALUES (${vals},'{}',now())`), "23514", "notified while undecided");
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,state,decided_at,retain_until,decision_detail) VALUES (${vals},NULL,'refused',now(),now()+interval '1 year','Bad Code')`), "23514", "decision detail shape");
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,state,release_claimed_at,decided_at,retain_until) VALUES (${vals},'{}','releasing',now(),now(),now())`), "23514", "releasing with a decision");
    await admin.query(`INSERT INTO held_texts(${base},request,state,release_claimed_at) VALUES (${vals},'{}','releasing',now())`);
    await admin.query(`DELETE FROM held_texts WHERE text_digest = '${VFY("d")}'`);
  });
  await step("D-066: the REAL decision path through service_role (claim, fence on the claim time, decided shapes, notice marker, takeover after the stale window)", async () => {
    const notices = [];
    const notify = (row, o) => held.notifySender(row, { ...o, createEvent: async (e) => { notices.push(e); return e; } });
    const actor = { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" };
    const hold = async (op) => (await held.holdRequest({ req: fakeReq({ user: { id: 960002 }, headers: { "idempotency-key": op } }), surface: "main_dm", texts: ["[sweep-test] zqxv-canary-hold"], matched: ["canary.hold"], versions: ["v"] }, { db })).heldId;
    const a = await hold("21111111-2222-4333-8444-555555555555");
    const released = await held.releaseHeldText({ heldId: a, actor }, { db, dispatch: async (row) => { assert.equal(row.state, "releasing"); return { kind: "released", status: 201 }; }, notify });
    assert.equal(released.state, "released");
    const ra = (await admin.query(`SELECT state, request IS NULL cleared, decided_by::text, decision_detail, retain_until - decided_at = interval '365 days' AS year, release_claimed_at IS NULL unclaimed, notified_at IS NOT NULL notified FROM held_texts WHERE id = $1`, [a])).rows[0];
    assert.deepEqual(ra, { state: "released", cleared: true, decided_by: actor.id, decision_detail: "released", year: true, unclaimed: true, notified: true });
    const b = await hold("31111111-2222-4333-8444-555555555555");
    assert.equal((await held.refuseHeldText({ heldId: b, actor }, { db, notify })).state, "refused");
    await assert.rejects(held.refuseHeldText({ heldId: b, actor }, { db, notify }), (e) => e.code === "held_text_already_decided");
    // A route-keyed (receiptless) write in doubt: never replayed, never refused (contract .5, R2).
    const c = await hold("41111111-2222-4333-8444-555555555555");
    const t0 = Date.now();
    await assert.rejects(held.releaseHeldText({ heldId: c, actor, now: t0 }, { db, dispatch: async () => ({ kind: "in_doubt", code: "release_error" }), notify }), (e) => e.code === "held_text_release_in_doubt");
    assert.deepEqual((await admin.query(`SELECT state, request IS NOT NULL kept, release_in_doubt_at IS NOT NULL doubt FROM held_texts WHERE id = $1`, [c])).rows[0], { state: "releasing", kept: true, doubt: true });
    let replayed = 0;
    await assert.rejects(held.releaseHeldText({ heldId: c, actor, now: t0 + 1000 }, { db, dispatch: async () => { replayed++; return { kind: "refused", status: 403, code: "account_banned" }; }, notify }),
      (e) => e.code === "held_text_release_in_doubt" && e.detail === "no_durable_receipt");
    assert.equal(replayed, 0);
    await assert.rejects(held.refuseHeldText({ heldId: c, actor }, { db, notify }), (e) => e.code === "held_text_release_in_progress");
    assert.deepEqual(notices.map((n) => n.actionPayload.kind), ["held_text_released", "held_text_refused"]);
  });
  await step("withdrawal in real SQL (contract .5): the real fence first, then the sender's held write becomes withdrawn (CHECK-valid, text cleared, no notice owed); the operation reads cancelled; a second withdrawal is a 409", async () => {
    const { cancelOperation } = await import("../roraArch/reliability/operationIdentity.js");
    const fence = (a) => cancelOperation(a, db);
    const req = fakeReq({ user: { id: 960002 }, headers: { "idempotency-key": "51111111-2222-4333-8444-555555555555" } });
    const { heldId } = await held.holdRequest({ req, surface: "main_dm", texts: ["[sweep-test] zqxv-canary-hold"], matched: ["canary.hold"], versions: ["v"], receiptName: "client_operation_receipts:main_message", fields: ["text"] }, { db });
    const status = await held.heldOperationStatus({ userId: 960002, kind: "main_message", operationId: "51111111-2222-4333-8444-555555555555" }, { db });
    assert.equal(status.status, 202);
    assert.deepEqual(status.body.heldFields, ["text"]);
    assert.equal((await held.withdrawHeldText({ userId: 960002, heldId }, { db, fence })).state, "cancelled");
    assert.equal((await admin.query(`SELECT reason FROM client_operation_tombstones WHERE operation_id = '51111111-2222-4333-8444-555555555555'`)).rows[0].reason, "client_cancelled");
    const r = (await admin.query(`SELECT state, request IS NULL cleared, decided_at IS NOT NULL decided, retain_until IS NOT NULL retained, notified_at IS NOT NULL notified, decision_detail FROM held_texts WHERE id = $1`, [heldId])).rows[0];
    assert.deepEqual(r, { state: "withdrawn", cleared: true, decided: true, retained: true, notified: true, decision_detail: "sender_withdrawn" });
    assert.equal((await held.heldOperationStatus({ userId: 960002, kind: "main_message", operationId: "51111111-2222-4333-8444-555555555555" }, { db })).body.code, "operation_cancelled");
    await assert.rejects(held.withdrawHeldText({ userId: 960002, heldId }, { db, fence }), (e) => e.status === 409 && e.state === "cancelled");
  });
  await step("essential.held_texts in real SQL: expiry (CHECK-valid), a stale receiptless release closed unresolved, decision records past their year deleted", async () => {
    const base = `user_id,surface,route_method,route_path,kind,text_digest,term_ids,list_versions,operation_scope,request_hash`;
    const vals = (d) => `960002,'main_dm','POST','/x','create','${VFY(d)}','{}','{}','route:x','${HASH}'`;
    const due = (await admin.query(`INSERT INTO held_texts(${base},request,expires_at) VALUES (${vals("e")},'{"text":"x"}', now() - interval '1 day') RETURNING id`)).rows[0].id;
    const doubt = (await admin.query(`INSERT INTO held_texts(${base},request,state,release_claimed_at,expires_at) VALUES (${vals("f")},'{"text":"x"}','releasing', now() - interval '1 day', now() - interval '1 day') RETURNING id`)).rows[0].id;
    const old = (await admin.query(`INSERT INTO held_texts(${base},request,state,decided_at,retain_until,notified_at) VALUES (${vals("0")},NULL,'refused', now() - interval '400 days', now() - interval '35 days', now() - interval '400 days') RETURNING id`)).rows[0].id;
    const out = await held.runHeldTextMaintenance({}, { db, notify: async (row, o) => held.notifySender(row, { ...o, createEvent: async (e) => e }) });
    assert.deepEqual(out, {});
    const states = Object.fromEntries((await admin.query(`SELECT id::text, state, request IS NULL cleared, decision_detail FROM held_texts WHERE id = ANY($1::uuid[])`, [[due, doubt, old]])).rows.map((r) => [r.id, r]));
    assert.deepEqual(states[due], { id: due, state: "expired", cleared: true, decision_detail: "expired_after_14_days" });
    // A stale release past expiry with no receipt or fence: unresolved (never refused, never replayed).
    assert.deepEqual(states[doubt], { id: doubt, state: "unresolved", cleared: true, decision_detail: "outcome_unknown" });
    assert.equal(states[old], undefined);
  });
  await step("amended 11 (contract .5): the in-doubt mark never sits on a held, refused or expired row; unresolved is a decided state; place and field receipt are bounded objects", async () => {
    const base = `user_id,surface,route_method,route_path,kind,text_digest,term_ids,list_versions,operation_scope,request_hash`;
    const vals = `960002,'main_dm','POST','/x','create','${VFY("i")}','{}','{}','route:x','${HASH}'`;
    const decided = `NULL, now(), now() + interval '1 year'`;
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,release_in_doubt_at) VALUES (${vals},'{}',now())`), "23514", "held in doubt");
    for (const state of ["refused", "expired"]) assert.equal(await denied(admin, `INSERT INTO held_texts(${base},state,request,decided_at,retain_until,release_in_doubt_at) VALUES (${vals},'${state}',${decided},now())`), "23514", `${state} in doubt`);
    for (const state of ["released", "release_failed", "unresolved", "withdrawn"]) await admin.query(`INSERT INTO held_texts(${base},state,request,decided_at,retain_until,release_in_doubt_at) VALUES (${vals},'${state}',${decided},now())`);
    await admin.query(`INSERT INTO held_texts(${base},state,request,release_claimed_at,release_in_doubt_at) VALUES (${vals},'releasing','{}',now(),now())`);
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,target_context) VALUES (${vals},'{}','[]')`), "23514", "context not an object");
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,held_fields) VALUES (${vals},'{}', jsonb_build_object('held', repeat('x', 5000)))`), "23514", "field receipt size");
    assert.equal(await denied(admin, `INSERT INTO held_texts(${base},request,target_context) VALUES (${vals},'{}',NULL)`), "23502", "context NOT NULL");
    const d = (await admin.query(`SELECT target_context, held_fields FROM held_texts WHERE text_digest = '${VFY("i")}' LIMIT 1`)).rows[0];
    assert.deepEqual(d, { target_context: {}, held_fields: {} });
    await admin.query(`DELETE FROM held_texts WHERE text_digest = '${VFY("i")}'`);
  });
  await step("R1/R2 in real SQL (the real migration 10 functions): a committed in-doubt write is reconciled from its receipt with no second write; the fence decides cancel and refusal", async () => {
    const { cancelOperation } = await import("../roraArch/reliability/operationIdentity.js");
    const fence = (a) => cancelOperation(a, db);
    const notices = [];
    const notify = (row, o) => held.notifySender(row, { ...o, createEvent: async (e) => { notices.push(e); return e; } });
    const actor = { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" };
    const holdKeyed = async (op) => (await held.holdRequest({ req: fakeReq({ user: { id: 960002 }, headers: { "idempotency-key": op } }), surface: "main_dm",
      texts: ["[sweep-test] zqxv-canary-hold"], matched: ["canary.hold"], versions: ["v"], receiptName: "client_operation_receipts:main_message", fields: ["text"] }, { db })).heldId;
    // The write and its receipt in ONE statement (the receipt trigger), as the route's insert does.
    const write = (op) => admin.query(`INSERT INTO main_messages (sender_id, body, client_operation_id, client_request_hash) VALUES (960002, 'x', $1, $2)`, [op, HASH]);
    // (a) commit, then an answer typed in doubt (503 outcome_unknown)
    const A = "61111111-2222-4333-8444-555555555555";
    const a = await holdKeyed(A);
    await assert.rejects(held.releaseHeldText({ heldId: a, actor }, { db, fence, notify, dispatch: async () => { await write(A); return { kind: "in_doubt", status: 503, code: "outcome_unknown" }; } }),
      (e) => e.code === "held_text_release_in_doubt" && e.replayable === true);
    await assert.rejects(held.refuseHeldText({ heldId: a, actor }, { db, notify }), (e) => e.code === "held_text_release_in_progress");
    const row = (await admin.query(`SELECT * FROM held_texts WHERE id = $1`, [a])).rows[0];
    assert.deepEqual((await held.cancelHeldWrite({ row: { ...row, created_at: String(row.created_at) } }, { db, fence })).outcome, "committed");
    let dispatched = 0;
    assert.equal((await held.releaseHeldText({ heldId: a, actor }, { db, fence, notify, dispatch: async () => { dispatched++; return { kind: "released", status: 201 }; } })).state, "released");
    assert.equal(dispatched, 0);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM main_messages WHERE client_operation_id = $1`, [A])).rows[0].n, 1);
    // (b) no write, in doubt; the replay is refused: release_failed through the database's write fence (#1301), which then refuses the write for good
    const B = "71111111-2222-4333-8444-555555555555";
    const b = await holdKeyed(B);
    await assert.rejects(held.releaseHeldText({ heldId: b, actor }, { db, fence, notify, dispatch: async () => ({ kind: "in_doubt", status: 500, code: "message_send_failed" }) }), (e) => e.code === "held_text_release_in_doubt");
    assert.equal((await held.releaseHeldText({ heldId: b, actor }, { db, fence, notify, dispatch: async () => ({ kind: "refused", status: 403, code: "thread_access_denied" }) })).state, "release_failed");
    assert.equal((await admin.query(`SELECT count(*)::int n FROM client_operation_tombstones WHERE operation_id = $1`, [B])).rows[0].n, 0);
    assert.equal(await denied(admin, `INSERT INTO main_messages (sender_id, body, client_operation_id, client_request_hash) VALUES (960002, 'x', '${B}', '${HASH}')`), "RMS11");
    assert.equal((await admin.query(`SELECT count(*)::int n FROM main_messages WHERE client_operation_id = $1`, [B])).rows[0].n, 0);
    // (c) the sender cancels a held write: fence first, then the held record; a later insert of the operation is refused
    const C = "81111111-2222-4333-8444-555555555555";
    const c = await holdKeyed(C);
    const crow = (await admin.query(`SELECT * FROM held_texts WHERE id = $1`, [c])).rows[0];
    assert.equal((await held.cancelHeldWrite({ row: { ...crow } }, { db, fence })).outcome, "cancelled");
    assert.equal((await admin.query(`SELECT state FROM held_texts WHERE id = $1`, [c])).rows[0].state, "withdrawn");
    assert.equal(await denied(admin, `INSERT INTO main_messages (sender_id, body, client_operation_id, client_request_hash) VALUES (960002, 'x', '${C}', '${HASH}')`), "RMS10");
    assert.deepEqual(notices.map((n) => n.actionPayload.kind), ["held_text_released", "held_text_refused"]);
  });
  await step("#1301 R2 in real SQL, one terminal-outcome class: first release, refusal, expiry and cancellation against a normal writer on ANOTHER connection that commits before, DURING (holding the lock while the decision waits) or after", async () => {
    const writer = new pg.Client({ connectionString: box.connectionString }), watcher = new pg.Client({ connectionString: box.connectionString });
    await writer.connect(); await watcher.connect();
    try {
      const notices = [];
      // The real notice path (it marks notified_at); the inbox event itself is captured.
      const notify = async (row, o) => { const sent = await held.notifySender(row, { ...o, createEvent: async (e) => e }); notices.push({ state: row.state, detail: row.decision_detail }); return sent; };
      const actor = { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" };
      const holdKeyed = async (op, over = {}) => (await held.holdRequest({ req: fakeReq({ user: { id: 960002 }, headers: { "idempotency-key": op }, ...over.req }), surface: over.surface || "main_dm",
        texts: ["[sweep-test] zqxv-canary-hold"], matched: ["canary.hold"], versions: ["v"], receiptName: over.receiptName || "client_operation_receipts:main_message", fields: ["text"] }, { db })).heldId;
      const insertMessage = (client, op) => client.query(`INSERT INTO main_messages (sender_id, body, client_operation_id, client_request_hash) VALUES (960002, '[sweep-test] normal writer', $1, $2)`, [op, HASH]);
      const messages = async (op) => (await admin.query(`SELECT count(*)::int n FROM main_messages WHERE client_operation_id = $1`, [op])).rows[0].n;
      const stateOf = async (id) => (await admin.query(`SELECT state, decision_detail, notified_at IS NOT NULL notified, request IS NULL cleared FROM held_texts WHERE id = $1`, [id])).rows[0];
      // Until some backend waits on an advisory lock (the decision behind the writer, or the writer behind the decision).
      const waitForLockWait = async () => {
        for (let i = 0; i < 200; i++) {
          if ((await watcher.query(`SELECT count(*)::int n FROM pg_locks WHERE locktype = 'advisory' AND NOT granted`)).rows[0].n > 0) return;
          await new Promise((r) => setTimeout(r, 25));
        }
        throw new Error("no backend ever waited on the operation lock");
      };
      // During: the writer's transaction holds the operation's locks (its receipt is written, not committed) while the decision runs.
      const during = async (op, decide, insert = insertMessage) => {
        await writer.query("BEGIN"); await insert(writer, op);
        const pending = decide().then((v) => ({ v }), (e) => ({ e }));
        await waitForLockWait();
        await writer.query("COMMIT");
        return pending;
      };

      // First release (the reviewer's fixture): committed BEFORE, authorization denied now → released / operation_committed, nothing dispatched, no notice.
      const F1 = "a1111111-2222-4333-8444-555555555555", f1 = await holdKeyed(F1);
      await insertMessage(writer, F1);
      let dispatched = 0;
      const deny = async () => { dispatched++; return { kind: "refused", status: 403, code: "legal_acceptance_required" }; };
      assert.deepEqual(await held.releaseHeldText({ heldId: f1, actor }, { db, notify, dispatch: deny }).then((r) => [r.state, r.detail, r.notice]), ["released", "operation_committed", "none"]);
      assert.equal(dispatched, 0);
      // First release, the writer commits DURING: the attempt is refused (403), release_failed waits for the lock, the fence finds the receipt.
      const F2 = "a2111111-2222-4333-8444-555555555555", f2 = await holdKeyed(F2);
      const r2 = await during(F2, () => held.releaseHeldText({ heldId: f2, actor }, { db, notify, dispatch: deny }));
      assert.deepEqual([r2.v?.state, r2.v?.detail, r2.v?.notice], ["released", "operation_committed", "none"]);
      assert.equal(await messages(F2), 1);

      // Refusal: BEFORE and DURING → 409 held_text_operation_committed (released / operation_committed, no notice); one message each.
      const R1 = "b1111111-2222-4333-8444-555555555555", r1 = await holdKeyed(R1);
      await insertMessage(writer, R1);
      await assert.rejects(held.refuseHeldText({ heldId: r1, actor }, { db, notify }), (e) => e.code === "held_text_operation_committed" && e.status === 409);
      const R2 = "b2111111-2222-4333-8444-555555555555", rr2 = await holdKeyed(R2);
      const out2 = await during(R2, () => held.refuseHeldText({ heldId: rr2, actor }, { db, notify }));
      assert.equal(out2.e?.code, "held_text_operation_committed");
      for (const [id, op] of [[r1, R1], [rr2, R2]]) {
        assert.deepEqual(await stateOf(id), { state: "released", decision_detail: "operation_committed", notified: true, cleared: true });
        assert.equal(await messages(op), 1);
      }
      // Refusal AFTER-then-write: the decision holds the lock in its open transaction; the writer waits, then is refused (RMS11) and rolls back.
      const R3 = "b3111111-2222-4333-8444-555555555555", r3 = await holdKeyed(R3);
      await runtime.query("BEGIN");
      const refused = await held.refuseHeldText({ heldId: r3, actor }, { db, notify });
      assert.equal(refused.state, "refused");
      const blocked = insertMessage(writer, R3).then(() => null, (e) => e.code);
      await waitForLockWait();
      await runtime.query("COMMIT");
      assert.equal(await blocked, "RMS11");
      assert.equal(await messages(R3), 0);
      assert.deepEqual(await stateOf(r3), { state: "refused", decision_detail: "moderator_refused", notified: true, cleared: true });

      // Expiry: BEFORE and DURING → released / operation_committed (no notice); nothing written → expired (notice) and a later write refused.
      const E1 = "c1111111-2222-4333-8444-555555555555", e1 = await holdKeyed(E1);
      const E2 = "c2111111-2222-4333-8444-555555555555", e2 = await holdKeyed(E2);
      const E3 = "c3111111-2222-4333-8444-555555555555", e3 = await holdKeyed(E3);
      await admin.query(`UPDATE held_texts SET expires_at = now() - interval '1 minute' WHERE id = ANY($1::uuid[])`, [[e1, e2, e3]]);
      await insertMessage(writer, E1);
      const before = notices.length;
      const maint = await during(E2, () => held.runHeldTextMaintenance({}, { db, notify }));
      assert.ok(!maint.e, maint.e?.message);
      assert.deepEqual([(await stateOf(e1)).state, (await stateOf(e2)).state, (await stateOf(e3)).state], ["released", "released", "expired"]);
      assert.deepEqual(notices.slice(before), [{ state: "expired", detail: "expired_after_14_days" }]);
      assert.equal(await denied(writer, `INSERT INTO main_messages (sender_id, body, client_operation_id, client_request_hash) VALUES (960002, 'x', '${E3}', '${HASH}')`), "RMS11");

      // Cancellation in a receipt namespace with no reliable-layer tombstone (the staged Look Into send, verse_dm_operation_receipts).
      const lookInto = (op) => ({ receiptName: "verse_dm_operation_receipts", surface: "verse_dm",
        req: { route: { path: "/messages/look-into/operations/:operationId/send" }, params: { operationId: op }, body: { threadId: "t-1", text: "[sweep-test] zqxv-canary-hold" }, headers: {} } });
      const insertDm = (client, op) => client.query(`INSERT INTO verse_dm_operation_receipts (user_id, operation_id) VALUES (960002, $1)`, [op]);
      const V1 = "d1111111-2222-4333-8444-555555555555", v1 = await holdKeyed(V1, lookInto(V1));
      assert.equal((await admin.query(`SELECT operation_scope FROM held_texts WHERE id = $1`, [v1])).rows[0].operation_scope, "verse_dm_operation");
      const c1 = await during(V1, () => held.withdrawHeldText({ userId: 960002, heldId: v1 }, { db }), insertDm);
      assert.equal(c1.v?.state, "committed");
      assert.equal((await stateOf(v1)).state, "released");
      const V2 = "d2111111-2222-4333-8444-555555555555", v2 = await holdKeyed(V2, lookInto(V2));
      assert.equal((await held.withdrawHeldText({ userId: 960002, heldId: v2 }, { db })).state, "cancelled");
      assert.equal(await denied(writer, `INSERT INTO verse_dm_operation_receipts (user_id, operation_id) VALUES (960002, '${V2}')`), "RMS11");
      // The Channel Hub namespace (per Verse; the canonical integer id): refused, then the send's receipt is refused.
      const H1 = "e1111111-2222-4333-8444-555555555555";
      const h1 = await holdKeyed(H1, { receiptName: "channel_hub_send_receipts", surface: "verse_chat",
        req: { route: { path: "/:id/channel-hub/messages/send" }, params: { id: "61" }, body: { actionKey: H1, target: { verseId: 61, channelId: "9" }, body: "[sweep-test] zqxv-canary-hold" }, headers: {} } });
      assert.equal((await admin.query(`SELECT operation_scope FROM held_texts WHERE id = $1`, [h1])).rows[0].operation_scope, "channel_hub:61");
      assert.equal((await held.refuseHeldText({ heldId: h1, actor }, { db, notify })).state, "refused");
      assert.equal(await denied(writer, `INSERT INTO channel_hub_send_receipts (actor_user_id, verse_id, action_id) VALUES (960002, 61, '${H1}')`), "RMS11");
      // An unrelated operation and another person's operation are never fenced by these decisions.
      await writer.query(`INSERT INTO channel_hub_send_receipts (actor_user_id, verse_id, action_id) VALUES (960003, 61, '${H1}')`);
      await insertMessage(writer, "f1111111-2222-4333-8444-555555555555");

      // #1301 R2/R3: a superseded copy reads COMMITTED on the exact lookup, the item, the list and the operation status.
      const exact = await held.getOwnHeldOperation({ userId: 960002, scope: "client_operation:main_message", operationId: R1 }, { db });
      assert.deepEqual([exact.state, exact.committed, exact.reason], ["released", true, "operation_committed"]);
      const status = await held.heldOperationStatus({ userId: 960002, kind: "main_message", operationId: R1 }, { db });
      assert.deepEqual([status.status, status.body.code, status.body.committed, status.body.reason], [410, "operation_committed_unavailable", true, "operation_committed"]);
      const refusedItem = await held.getOwnHeldText({ userId: 960002, heldId: r3 }, { db });
      assert.deepEqual([refusedItem.state, refusedItem.committed], ["refused", false]);
      // Notices: only the decisions recorded as not written (R3 and the Channel Hub refusal; E3's expiry above). None for a committed operation.
      assert.deepEqual(notices.filter((n) => n.state !== "expired").map((n) => n.state), ["refused", "refused"]);
    } finally {
      await writer.query("ROLLBACK").catch(() => {});
      await runtime.query("ROLLBACK").catch(() => {});
      await writer.end().catch(() => {}); await watcher.end().catch(() => {});
    }
  });
  await step("R3/R4 in real SQL: the place and field receipt survive the decision; the exact operation lookup and the context-filtered, cursor-complete list read decided rows through service_role", async () => {
    const actor = { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" };
    const D = "91111111-2222-4333-8444-555555555555";
    const req = fakeReq({ user: { id: 960003 }, method: "PATCH", route: { path: "/chat/messages/:messageId" }, params: { messageId: "77" },
      query: { verseType: "custom", verseId: "61" }, body: { content: "[sweep-test] zqxv-canary-hold", channelKey: "general" }, headers: { "idempotency-key": D } });
    const out = await held.holdRequest({ req, surface: "verse_chat", texts: ["[sweep-test] zqxv-canary-hold"], matched: ["canary.hold"], versions: ["v"], fields: ["content"] }, { db });
    const context = { verseType: "custom", verseId: "61", channelKey: "general", messageId: "77" };
    assert.deepEqual(out.context, context);
    await held.refuseHeldText({ heldId: out.heldId, actor }, { db, notify: async () => "sent" });
    const r = (await admin.query(`SELECT request IS NULL cleared, target_context, held_fields FROM held_texts WHERE id = $1`, [out.heldId])).rows[0];
    assert.deepEqual(r, { cleared: true, target_context: context, held_fields: { held: ["content"], notApplied: [] } });
    const exact = await held.getOwnHeldOperation({ userId: 960003, scope: "route:verse_chat PATCH /chat/messages/:messageId", operationId: D }, { db });
    assert.deepEqual([exact.state, exact.text, exact.context, exact.heldFields], ["refused", null, context, ["content"]]);
    for (const thread of ["5", "6", "5"]) {
      await held.holdRequest({ req: fakeReq({ user: { id: 960003 }, headers: {}, body: { threadId: Number(thread), text: "[sweep-test] zqxv-canary-hold" } }), surface: "main_dm", texts: ["x"], matched: ["canary.hold"], versions: ["v"] }, { db });
    }
    const five = await held.listOwnHeldTextPage({ userId: 960003, context: { threadId: "5" } }, { db });
    assert.equal(five.items.length, 2);
    const seen = []; let cursor = null;
    for (let i = 0; i < 10; i++) { const page = await held.listOwnHeldTextPage({ userId: 960003, states: "all", limit: 1, cursor }, { db }); seen.push(...page.items.map((x) => x.heldId)); cursor = page.nextCursor; if (!cursor) break; }
    assert.equal(new Set(seen).size, 4);
    assert.equal(seen.length, 4);
  });
  await step("account deletion cascades: deleting the person removes their held text and decision records", async () => {
    await admin.query(`DELETE FROM rora WHERE id IN (960001, 960002, 960003)`);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM held_texts`)).rows[0].n, 0);
    await admin.query(`INSERT INTO rora VALUES (960003)`);
  });
  await step("rollback refuses while any row exists (the fence stays with every decision), then drops the fence and the table when empty", async () => {
    await held.holdRequest({ req: fakeReq({ user: { id: 960003 } }), surface: "main_dm", texts: ["x"], matched: ["canary.hold"], versions: ["v"] }, { db });
    await assert.rejects(admin.query(ROLLBACK), /held_texts has rows/);
    await admin.query("ROLLBACK").catch(() => {});
    assert.equal((await admin.query(`SELECT count(*)::int n FROM pg_trigger WHERE tgname = 'held_text_receipt_fence'`)).rows[0].n, 3);
    await admin.query(`DELETE FROM held_texts`);
    await admin.query(ROLLBACK);
    assert.equal((await admin.query(`SELECT to_regclass('public.held_texts') t`)).rows[0].t, null);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM pg_trigger WHERE tgname IN ('held_text_receipt_fence','held_text_decision_fence')`)).rows[0].n, 0);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM pg_proc WHERE proname IN ('held_text_receipt_fence_v1','held_text_decision_fence_v1')`)).rows[0].n, 0);
    // The receipt tables work as before once the fence is gone.
    await admin.query(`INSERT INTO verse_dm_operation_receipts (user_id, operation_id) VALUES (960003, '99111111-2222-4333-8444-555555555555')`);
  });
} finally {
  for (const c of [admin, runtime]) await c.end().catch(() => {});
  box.stop();
}
const receipt = { proof: "heldTexts.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
