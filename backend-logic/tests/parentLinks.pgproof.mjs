// PLATFORM-SWEEP migration 12 (PS-AGE-API-904, owner option A): the parent
// link on a disposable PostgreSQL 17, through the REAL service
// (roraArch/services/parentLinkService.js) and the REAL effective age status
// (birthdays + store signals, lowest age wins) as the backend's runtime role
// (service_role, BYPASSRLS as live) via tests/helpers/pgRestSubset.mjs (not
// PostgREST). Synthetic accounts; no real minor account exists anywhere.
//
//   node tests/parentLinks.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "proof";
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= (await import("../shared/protectedData.js")).generateKeyMaterial();
const svc = await import("../roraArch/services/parentLinkService.js");
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1184, (v) => v);
const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-10-30_12_parent_links.sql"), ROLLBACK = SQL("PLATFORM_SWEEP_2026-10-30_12_parent_links.rollback.sql");
// Migration 13 (part 2) is applied with 12, as the release applies both (the maintenance job calls its retention function).
const M13 = SQL("PLATFORM_SWEEP_2026-10-30_13_parent_controls.sql"), R13 = SQL("PLATFORM_SWEEP_2026-10-30_13_parent_controls.rollback.sql");
const box = await startDisposablePostgres("parent-links", { image: "postgres:17" });
const admin = new pg.Client({ connectionString: box.connectionString }), runtime = new pg.Client({ connectionString: box.connectionString });
const second = new pg.Client({ connectionString: box.connectionString });
const checks = []; let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const denied = async (client, sql, params = []) => { try { await client.query(sql, params); return false; } catch (e) { return e.code; } };
const rejects = async (promise, code, status) => {
  try { await promise; } catch (e) { assert.equal(e.code, code, `${e.code} (${e.message})`); if (status) assert.equal(e.status, status); return e; }
  throw new Error(`expected ${code}`);
};
// Accounts: 1 teen (TX), 2 adult parent, 3 adult with an under-18 store signal, 4 banned adult, 5 teen 2, 6 adult blocked by 1,
// 7 pending-deletion adult, 10-15 teens for the capacity case, 20 adult (capacity parent).
const birthday = (age) => `${2026 - age}-01-15`;
const ACCOUNTS = [[1, "sweep_teen", 16], [2, "sweep_parent", 40], [3, "signal_minor", 30], [4, "banned_adult", 35], [5, "sweep_teen2", 17],
  [6, "blocked_adult", 45], [7, "leaving_adult", 50], ...[10, 11, 12, 13, 14, 15].map((id) => [id, `cap_teen_${id}`, 16]), [20, "cap_parent", 38]];
const req = (userId, { key = null, body = {}, params = {}, headers = {}, query = {} } = {}) => ({
  user: { id: userId }, body, params, query, headers: { "cf-ipcountry": "US", "cf-region-code": "TX", ...(key ? { "idempotency-key": key } : {}), ...headers },
  get(name) { return this.headers[String(name).toLowerCase()]; } });
const notices = [];
const notify = (db, link, event) => svc.notifyParties(db, link, event, { createEvent: async (e) => { notices.push({ to: e.userId, kind: e.actionPayload.kind, reason: e.actionPayload.reason, key: e.idempotencyKey }); return e; } });
let opn = 0;
const op = () => `00000000-0000-4000-8000-${String(++opn).padStart(12, "0")}`;

try {
  for (const c of [admin, runtime, second]) await c.connect();
  await admin.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY, username text NOT NULL, name text, pfp text, birth_date date, birth_date_enc text, age_band text, is_minor boolean,
      eligibility_review_required boolean NOT NULL DEFAULT false, eligibility_review_reason text);
    CREATE TABLE public.account_age_signals (user_id bigint, platform text, source text, status text, lower_bound int, upper_bound int, provenance text, consent_status text,
      observed_at timestamptz, age_range_source text, significant_change_status text, significant_change_approved_on date);
    CREATE TABLE public.moderation_subject_state (subject_type text, subject_id text, visibility_state text, metadata jsonb, updated_at timestamptz DEFAULT now());
    CREATE TABLE public.account_deletion_requests (cleanup_user_id bigint, status text);
    CREATE TABLE public.user_blocks (id bigserial PRIMARY KEY, user_id bigint, blocked_user_id bigint, kind text);
    CREATE TABLE public.rora_main_settings (user_id bigint PRIMARY KEY, settings jsonb NOT NULL DEFAULT '{}', updated_at timestamptz DEFAULT now());
    -- Migration 13's prerequisites (live since earlier releases): the profile and privacy-choice tables and CHILD-SAFETY-L1's hold function.
    CREATE TABLE public.user_profiles (user_id bigint PRIMARY KEY, bio text, profile_picture text);
    CREATE TABLE public.privacy_choices (user_id bigint, path text, value jsonb NOT NULL, chosen_at timestamptz NOT NULL DEFAULT clock_timestamp(), source text NOT NULL, PRIMARY KEY (user_id, path));
    CREATE FUNCTION public.account_child_safety_hold_v1(p_user_id bigint) RETURNS timestamptz LANGUAGE sql STABLE AS $f$ SELECT NULL::timestamptz $f$;
    GRANT SELECT ON public.rora, public.account_age_signals, public.moderation_subject_state, public.account_deletion_requests, public.user_blocks TO service_role;`);
  // Migration 13 amends the live settings save (#1387 R1): install its reviewed live text first.
  { const live = JSON.parse(readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/evidence/catalog/r904-settings-guard-prereq-results.json", import.meta.url), "utf8"));
    await admin.query(live.result.filter((r) => /^guard_functions/.test(r.label)).flatMap((r) => r.rows).find((r) => r.proname === "save_main_settings_choices_v1").def.replace(/\r/g, "")); }
  for (const [id, username, age] of ACCOUNTS) await admin.query(`INSERT INTO rora (id, username, name, birth_date) VALUES ($1, $2, $3, $4)`, [id, username, `Sweep ${id}`, birthday(age)]);
  // Account 3: an adult birthday but a store signal of 13-15... under 18 → not an adult (lowest age wins).
  await admin.query(`INSERT INTO account_age_signals (user_id, platform, source, status, lower_bound, upper_bound, provenance, observed_at) VALUES (3, 'ios', 'apple_declared_age_range', 'shared', 16, 17, 'self_declared', now())`);
  await admin.query(`INSERT INTO moderation_subject_state (subject_type, subject_id, visibility_state, metadata) VALUES ('user_profile', '4', 'removed', '{"ban_type":"permanent"}')`);
  await admin.query(`INSERT INTO user_blocks (user_id, blocked_user_id, kind) VALUES (1, 6, 'block')`);
  await admin.query(`INSERT INTO account_deletion_requests (cleanup_user_id, status) VALUES (7, 'pending')`);

  await step("migration 12 applies, and applies again (idempotent); 13 applies on top", async () => { await admin.query(MIGRATION); await admin.query(MIGRATION); await admin.query(M13); });
  await step("catalog: RLS on, no policy; service_role may only SELECT (every change goes through parent_link_apply_v1); anon/authenticated nothing; EXECUTE only service_role", async () => {
    for (const t of ["parent_links", "parent_link_events"]) {
      assert.equal((await admin.query(`SELECT relrowsecurity r FROM pg_class WHERE oid = $1::regclass`, [`public.${t}`])).rows[0].r, true);
      assert.equal((await admin.query(`SELECT count(*)::int n FROM pg_policies WHERE tablename = $1`, [t])).rows[0].n, 0);
      for (const [role, privs] of [["service_role", ["SELECT"]], ["anon", []], ["authenticated", []]]) {
        for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE"]) {
          assert.equal((await admin.query(`SELECT has_table_privilege($1, $2, $3) h`, [role, `public.${t}`, p])).rows[0].h, privs.includes(p), `${role} ${p} ${t}`);
        }
      }
    }
    const fn = "public.parent_link_apply_v1(bigint, uuid, text, text, uuid, jsonb, jsonb, integer)";
    for (const [role, can] of [["service_role", true], ["anon", false], ["authenticated", false]]) assert.equal((await admin.query(`SELECT has_function_privilege($1, $2, 'EXECUTE') h`, [role, fn])).rows[0].h, can, role);
    assert.ok(!/(^|[{,])=X/.test((await admin.query(`SELECT proacl::text a FROM pg_proc WHERE oid = $1::regprocedure`, [fn])).rows[0].a));
  });
  await runtime.query("SET ROLE service_role");
  await second.query("SET ROLE service_role");
  await runtime.query("SET TIME ZONE 'America/Chicago'");
  const db = createPgRestSubset(runtime);
  const opts = { db, notify };

  let inv1, invKey;
  await step("D-066 + confirmation 1: a 16-17 account in US-TX invites an adult by exact username through the real service as service_role", async () => {
    invKey = op();
    const out = await svc.invite(req(1, { key: invKey, body: { parentUsername: "Sweep_Parent", confirm: true } }), opts);
    assert.equal(out.status, 201);
    inv1 = out.body.invitation;
    assert.deepEqual([inv1.state, inv1.role, inv1.teen.username, inv1.parent.username], ["invited", "teen", "sweep_teen", "Sweep_Parent"]);
    assert.equal(inv1.parent.userId, undefined, "no parent identity before acceptance");
    const r = (await admin.query(`SELECT state, parent_user_id, invite_region, invite_expires_at - teen_confirmed_at = interval '168 hours' AS week FROM parent_links WHERE id = $1`, [inv1.invitationId])).rows[0];
    assert.deepEqual(r, { state: "invited", parent_user_id: "2", invite_region: "US-TX", week: true });
    assert.deepEqual(notices.map((n) => [n.to, n.kind]), [[2, "parent_link_invited"]]);
  });
  await step("status-first: the same key and body answer the recorded 201 (one row); a different body under the key is 409; GET operation reads it; an unknown id is nothing", async () => {
    const again = await svc.invite(req(1, { key: invKey, body: { parentUsername: "Sweep_Parent", confirm: true } }), opts);
    assert.deepEqual([again.status, again.body.invitation.invitationId], [201, inv1.invitationId]);
    await rejects(svc.invite(req(1, { key: invKey, body: { parentUsername: "someone_else", confirm: true } }), opts), "idempotency_conflict", 409);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM parent_links WHERE teen_user_id = 1`)).rows[0].n, 1);
    const read = await svc.readOperation({ userId: 1, operationId: invKey }, { db });
    assert.deepEqual([read.kind, read.status, read.result.invitation.invitationId], ["invite", 201, inv1.invitationId]);
    // #1366: result is the original answer body, exactly as the same-key retry answers it.
    assert.deepEqual(read.result, again.body);
    assert.deepEqual([read.result.ok, read.result.operationId], [true, invKey]);
    assert.equal(await svc.readOperation({ userId: 2, operationId: invKey }, { db }), null, "another account never reads it");
    assert.equal(await svc.readOperation({ userId: 1, operationId: op() }, { db }), null);
  });
  await step("one open link per teen: a second invitation (new key) is 409 invitation_open with the open one", async () => {
    const e = await rejects(svc.invite(req(1, { key: op(), body: { parentUsername: "cap_parent", confirm: true } }), opts), "invitation_open", 409);
    assert.equal(e.invitation.invitationId, inv1.invitationId);
  });
  await step("eligibility: an adult is not a teen (403); outside parentLinkRegions 422; no state 422 region_required; the declared region is the fallback", async () => {
    await rejects(svc.invite(req(2, { key: op(), body: { parentUsername: "sweep_teen", confirm: true } }), opts), "not_known_minor", 403);
    await rejects(svc.invite(req(5, { key: op(), body: { parentUsername: "sweep_parent", confirm: true }, headers: { "cf-region-code": "CA" } }), opts), "region_not_supported", 422);
    await rejects(svc.invite(req(5, { key: op(), body: { parentUsername: "sweep_parent", confirm: true }, headers: { "cf-ipcountry": "JP", "cf-region-code": "" } }), opts), "region_not_supported", 422);
    await rejects(svc.invite(req(5, { key: op(), body: { parentUsername: "sweep_parent", confirm: true }, headers: { "cf-region-code": "" } }), opts), "region_required", 422);
    await rejects(svc.invite(req(5, { key: op(), body: { parentUsername: "sweep_parent" }, headers: {} }), opts), "confirmation_required", 400);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM parent_links WHERE teen_user_id = 5`)).rows[0].n, 0);
  });
  await step("privacy: an unknown name, an under-18 store signal, a ban, a block and a pending deletion all answer the SAME 422 parent_unavailable", async () => {
    const bodies = [];
    for (const name of ["no_such_account", "signal_minor", "banned_adult", "leaving_adult", "sweep_teen2"]) {
      const e = await rejects(svc.invite(req(5, { key: op(), body: { parentUsername: name, region: "tx", confirm: true }, headers: { "cf-region-code": "" } }), opts), "parent_unavailable", 422);
      bodies.push(e.message);
    }
    // A block either way: the teen blocked the adult (1 → 6), and the adult blocked a teen (6 → 10). Both answer the same.
    const blocked = await svc.invite(req(1, { key: op(), body: { parentUsername: "blocked_adult", confirm: true } }), opts).catch((e) => e);
    assert.equal(blocked.code, "parent_unavailable");
    bodies.push(blocked.message);
    await admin.query(`INSERT INTO user_blocks (user_id, blocked_user_id, kind) VALUES (6, 10, 'block')`);
    await rejects(svc.invite(req(10, { key: op(), body: { parentUsername: "blocked_adult", confirm: true } }), opts), "parent_unavailable", 422);
    assert.equal(new Set(bodies).size, 1);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM parent_links WHERE teen_user_id IN (5, 10)`)).rows[0].n, 0);
  });
  let link1;
  await step("authority: a wrong account can't accept (404, learns nothing); the teen can't accept their own; the parent accepts (confirmation 2) and the teen is told", async () => {
    await rejects(svc.acceptInvitation(req(20, { key: op(), body: { confirm: true }, params: { invitationId: inv1.invitationId } }), opts), "parent_link_not_found", 404);
    await rejects(svc.acceptInvitation(req(1, { key: op(), body: { confirm: true }, params: { invitationId: inv1.invitationId } }), opts), "parent_link_not_found", 404);
    const out = await svc.acceptInvitation(req(2, { key: op(), body: { confirm: true }, params: { invitationId: inv1.invitationId } }), opts);
    link1 = out.body.link;
    assert.deepEqual([out.status, link1.state, link1.role, link1.parent.username, link1.teen.userId], [200, "active", "parent", "sweep_parent", 1]);
    assert.ok(link1.teenConfirmedAt && link1.parentConfirmedAt);
    assert.deepEqual(notices.at(-1).kind, "parent_link_accepted");
    const read = await svc.readParentLink(req(1), { db });
    assert.equal(read.asTeen.link.linkId, link1.linkId);
    assert.deepEqual(read.asTeen.eligibility.reasons, ["link_open"]);
    assert.equal(read.asParent, null, "a 16-17 account is never a parent");
    const parentView = await svc.readParentLink(req(2), { db });
    assert.deepEqual([parentView.asTeen, parentView.asParent.links.length, parentView.asParent.capacity.active], [null, 1, 1]);
  });
  await step("the event log: both sides read it while active (codes only); an outsider gets 404", async () => {
    for (const who of [1, 2]) {
      const page = await svc.readEvents({ userId: who, linkId: link1.linkId }, { db });
      assert.deepEqual(page.events.map((e) => [e.kind, e.by]), [["accepted", "parent"], ["invited", "teen"]]);
    }
    await rejects(svc.readEvents({ userId: 20, linkId: link1.linkId }, { db }), "parent_link_not_found", 404);
  });
  await step("#238 tie boundary in real SQL: 9 events written in ONE transaction share now(); pages of 4, plain and under a 2-row cap, give both sides every event once in (created_at desc, id desc) order", async () => {
    await admin.query("BEGIN");
    const ids = (await admin.query(`INSERT INTO parent_link_events (link_id, actor_role, kind, detail) SELECT $1, 'system', 'controls_changed', jsonb_build_object('n', g)
      FROM generate_series(1, 9) g RETURNING id`, [link1.linkId])).rows.map((r) => r.id);
    await admin.query("COMMIT");
    try {
      assert.equal((await admin.query(`SELECT count(DISTINCT created_at)::int n FROM parent_link_events WHERE id = ANY($1::uuid[])`, [ids])).rows[0].n, 1, "one instant");
      const expected = (await admin.query(`SELECT id FROM parent_link_events WHERE link_id = $1 ORDER BY created_at DESC, id DESC`, [link1.linkId])).rows.map((r) => r.id);
      assert.equal(expected.length, 11);
      for (const [client, cap] of [[db, "none"], [createPgRestSubset(runtime, { maxRows: 2 }), "2 rows"]]) {
        for (const who of [1, 2]) {
          const seen = []; let cursor = null, pages = 0;
          do {
            const page = await svc.readEvents({ userId: who, linkId: link1.linkId, cursor, limit: 4 }, { db: client });
            seen.push(...page.events.map((e) => e.id)); cursor = page.nextCursor; pages += 1;
          } while (cursor);
          assert.deepEqual([pages, seen], [3, expected], `side ${who}, cap ${cap}`);
        }
      }
    } finally {
      await admin.query(`DELETE FROM parent_link_events WHERE id = ANY($1::uuid[])`, [ids]);
    }
  });
  await step("concurrency in real SQL: two invitations from one teen on two connections at once leave exactly one open row", async () => {
    const db2 = createPgRestSubset(second);
    const both = await Promise.allSettled([
      svc.invite(req(5, { key: op(), body: { parentUsername: "sweep_parent", region: "TX", confirm: true }, headers: { "cf-region-code": "" } }), opts),
      svc.invite(req(5, { key: op(), body: { parentUsername: "cap_parent", region: "TX", confirm: true }, headers: { "cf-region-code": "" } }), { db: db2, notify }),
    ]);
    assert.deepEqual(both.map((r) => r.status).sort(), ["fulfilled", "rejected"]);
    assert.equal(both.find((r) => r.status === "rejected").reason.code, "invitation_open");
    assert.equal((await admin.query(`SELECT count(*)::int n FROM parent_links WHERE teen_user_id = 5 AND state IN ('invited','active')`)).rows[0].n, 1);
  });
  await step("decline and cancel: the parent declines (the teen is told), the teen cancels (the parent is told); a final state never moves", async () => {
    const open5 = (await admin.query(`SELECT id, parent_user_id FROM parent_links WHERE teen_user_id = 5 AND state = 'invited'`)).rows[0];
    const parentOf5 = Number(open5.parent_user_id);
    const declined = await svc.declineInvitation(req(parentOf5, { key: op(), body: { confirm: true }, params: { invitationId: open5.id } }), opts);
    assert.equal(declined.body.invitation.state, "declined");
    assert.equal(notices.at(-1).kind, "parent_link_declined");
    await rejects(svc.acceptInvitation(req(parentOf5, { key: op(), body: { confirm: true }, params: { invitationId: open5.id } }), opts), "invitation_unavailable", 409);
    const again = await svc.invite(req(5, { key: op(), body: { parentUsername: "sweep_parent", region: "TX", confirm: true }, headers: { "cf-region-code": "" } }), opts);
    const cancelled = await svc.cancelInvitation(req(5, { key: op(), body: { confirm: true }, params: { invitationId: again.body.invitation.invitationId } }), opts);
    assert.equal(cancelled.body.invitation.state, "cancelled");
    assert.equal(notices.at(-1).kind, "parent_link_cancelled");
  });
  await step("expiry: after 7 days acceptance is 409 and the invitation is closed expired (not_accepted); eligibility lost before acceptance closes it eligibility_changed; the teen is told", async () => {
    const a = await svc.invite(req(5, { key: op(), body: { parentUsername: "sweep_parent", region: "TX", confirm: true }, headers: { "cf-region-code": "" } }), opts);
    await admin.query(`UPDATE parent_links SET invite_expires_at = now() - interval '1 minute', teen_confirmed_at = now() - interval '8 days' WHERE id = $1`, [a.body.invitation.invitationId]);
    const e = await rejects(svc.acceptInvitation(req(2, { key: op(), body: { confirm: true }, params: { invitationId: a.body.invitation.invitationId } }), opts), "invitation_unavailable", 409);
    assert.deepEqual([e.invitation.state, e.invitation.closeReason], ["expired", "not_accepted"]);
    const b = await svc.invite(req(5, { key: op(), body: { parentUsername: "sweep_parent", region: "TX", confirm: true }, headers: { "cf-region-code": "" } }), opts);
    await admin.query(`UPDATE rora SET birth_date = $1 WHERE id = 5`, [birthday(19)]);
    const f = await rejects(svc.acceptInvitation(req(2, { key: op(), body: { confirm: true }, params: { invitationId: b.body.invitation.invitationId } }), opts), "invitation_unavailable", 409);
    assert.deepEqual([f.invitation.state, f.invitation.closeReason], ["expired", "eligibility_changed"]);
    assert.equal(notices.at(-1).kind, "parent_link_expired");
    await admin.query(`UPDATE rora SET birth_date = $1 WHERE id = 5`, [birthday(17)]);
  });
  await step("capacity: a parent with 5 active links can't accept a 6th (409 parent_link_capacity); the invitation stays open", async () => {
    const ids = [];
    for (const teen of [10, 11, 12, 13, 14, 15]) {
      const out = await svc.invite(req(teen, { key: op(), body: { parentUsername: "cap_parent", confirm: true } }), opts);
      ids.push(out.body.invitation.invitationId);
    }
    for (const id of ids.slice(0, 5)) assert.equal((await svc.acceptInvitation(req(20, { key: op(), body: { confirm: true }, params: { invitationId: id } }), opts)).body.link.state, "active");
    await rejects(svc.acceptInvitation(req(20, { key: op(), body: { confirm: true }, params: { invitationId: ids[5] } }), opts), "parent_link_capacity", 409);
    assert.equal((await admin.query(`SELECT state FROM parent_links WHERE id = $1`, [ids[5]])).rows[0].state, "invited");
  });
  await step("end: either side ends it (the other side is told); ending again is 409 parent_link_not_active; the log is closed to both", async () => {
    const ended = await svc.endLink(req(1, { key: op(), body: { confirm: true }, params: { linkId: link1.linkId } }), opts);
    assert.deepEqual([ended.body.link.state, ended.body.link.endedBy, ended.body.link.endReason], ["ended", "teen", "teen_ended"]);
    assert.deepEqual([notices.at(-1).to, notices.at(-1).kind], [2, "parent_link_ended"]);
    await rejects(svc.endLink(req(2, { key: op(), body: { confirm: true }, params: { linkId: link1.linkId } }), opts), "parent_link_not_active", 409);
    await rejects(svc.readEvents({ userId: 2, linkId: link1.linkId }, { db }), "parent_link_not_found", 404);
  });
  await step("maintenance (essential.parent_links): an invitation past 7 days expires; a link whose teen turned 18 ends (system, teen_adult) and both are told", async () => {
    const linkRow = (await admin.query(`SELECT id FROM parent_links WHERE teen_user_id = 10 AND state = 'active'`)).rows[0];
    await admin.query(`UPDATE rora SET birth_date = $1 WHERE id = 10`, [birthday(18)]);
    await admin.query(`UPDATE parent_links SET invite_expires_at = now() - interval '1 minute', teen_confirmed_at = now() - interval '8 days' WHERE teen_user_id = 15 AND state = 'invited'`);
    const before = notices.length;
    assert.deepEqual(await svc.runParentLinkMaintenance({}, { db, notify }), {});
    assert.deepEqual((await admin.query(`SELECT state, closed_by, close_reason FROM parent_links WHERE id = $1`, [linkRow.id])).rows[0], { state: "ended", closed_by: "system", close_reason: "teen_adult" });
    assert.equal((await admin.query(`SELECT state FROM parent_links WHERE teen_user_id = 15 ORDER BY teen_confirmed_at DESC LIMIT 1`)).rows[0].state, "expired");
    const fresh = notices.slice(before).map((n) => [n.to, n.kind]).sort();
    assert.deepEqual(fresh, [[10, "parent_link_ended"], [15, "parent_link_expired"], [20, "parent_link_ended"]].sort());
  });
  await step("CHECKs and direct writes: shapes refused (self-link, active without confirmation 2, closed without a reason, a system event with an actor); service_role cannot write the tables directly (42501)", async () => {
    const base = `teen_user_id, parent_user_id, parent_username_typed, invite_region`;
    assert.equal(await denied(admin, `INSERT INTO parent_links (${base}) VALUES (11, 11, 'x', 'US-TX')`), "23514");
    assert.equal(await denied(admin, `INSERT INTO parent_links (${base}, state) VALUES (11, 2, 'x', 'US-TX', 'active')`), "23514");
    assert.equal(await denied(admin, `INSERT INTO parent_links (${base}, state, closed_at) VALUES (11, 2, 'x', 'US-TX', 'declined', now())`), "23514");
    assert.equal(await denied(admin, `INSERT INTO parent_links (${base}) VALUES (11, 2, 'x', 'TX')`), "23514");
    const anyLink = (await admin.query(`SELECT id FROM parent_links LIMIT 1`)).rows[0].id;
    assert.equal(await denied(admin, `INSERT INTO parent_link_events (link_id, actor_user_id, actor_role, kind) VALUES ($1, 1, 'system', 'ended')`, [anyLink]), "23514");
    assert.equal(await denied(admin, `INSERT INTO parent_link_events (link_id, actor_user_id, actor_role, kind, operation_id) VALUES ($1, 1, 'teen', 'ended', gen_random_uuid())`, [anyLink]), "23514");
    assert.equal(await denied(runtime, `UPDATE parent_links SET state = 'active'`), "42501");
    assert.equal(await denied(runtime, `INSERT INTO parent_link_events (link_id, actor_role, kind) VALUES ('${anyLink}', 'system', 'ended')`), "42501");
  });
  await step("account deletion cascades: deleting an account removes its links and their logs", async () => {
    await admin.query(`DELETE FROM rora WHERE id = 20`);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM parent_links WHERE parent_user_id = 20`)).rows[0].n, 0);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM parent_link_events e LEFT JOIN parent_links l ON l.id = e.link_id WHERE l.id IS NULL`)).rows[0].n, 0);
  });
  await step("rollback refuses while any row exists, then drops the function and both tables when empty", async () => {
    await assert.rejects(admin.query(ROLLBACK), /parent_links has rows/);
    await admin.query("ROLLBACK").catch(() => {});
    await admin.query(`DELETE FROM parent_links`);
    // 13 first (its tables reference parent_links), then 12.
    await assert.rejects(admin.query(ROLLBACK), /depend/);
    await admin.query("ROLLBACK").catch(() => {});
    await admin.query(R13);
    await admin.query(ROLLBACK);
    assert.equal((await admin.query(`SELECT to_regclass('public.parent_links') a, to_regclass('public.parent_link_events') b, to_regprocedure('public.parent_link_apply_v1(bigint, uuid, text, text, uuid, jsonb, jsonb, integer)') f`)).rows[0].a, null);
  });
} finally {
  for (const c of [admin, runtime, second]) await c.end().catch(() => {});
  box.stop();
}
const receipt = { proof: "parentLinks.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
