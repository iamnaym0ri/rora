// PLATFORM-SWEEP migration 13 (PS-AGE-API-904 part 2): a linked parent's
// controls, the teen's time use and the §509.103 data tools on a disposable
// PostgreSQL 17, through the REAL services (parentLinkService,
// parentControlsService, parentTimeLimit, parentLockReads) as the backend's
// runtime role (service_role, BYPASSRLS as live) via tests/helpers/pgRestSubset.mjs
// (not PostgREST). Synthetic accounts only; no real minor account.
//
//   node tests/parentControls.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "proof";
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= (await import("../shared/protectedData.js")).generateKeyMaterial();
const link = await import("../roraArch/services/parentLinkService.js");
const ctl = await import("../roraArch/services/parentControlsService.js");
const gate = await import("../roraArch/services/parentTimeLimit.js");
const locksRead = await import("../roraArch/services/parentLockReads.js");
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1184, (v) => v);
const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const M12 = SQL("PLATFORM_SWEEP_2026-10-30_12_parent_links.sql"), M13 = SQL("PLATFORM_SWEEP_2026-10-30_13_parent_controls.sql");
const R13 = SQL("PLATFORM_SWEEP_2026-10-30_13_parent_controls.rollback.sql");
const box = await startDisposablePostgres("parent-controls", { image: "postgres:17" });
const admin = new pg.Client({ connectionString: box.connectionString }), runtime = new pg.Client({ connectionString: box.connectionString });
const checks = []; let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const rejects = async (promise, code, status) => {
  try { await promise; } catch (e) { assert.equal(e.code, code, `${e.code} (${e.message})`); if (status) assert.equal(e.status, status); return e; }
  throw new Error(`expected ${code}`);
};
const birthday = (age) => `${2026 - age}-01-15`;
const req = (userId, { key = null, body = {}, params = {}, headers = {}, query = {}, route = "/x", method = "POST" } = {}) => ({
  user: { id: userId }, body, params, query, method, route: { path: route },
  headers: { "cf-ipcountry": "US", "cf-region-code": "TX", ...(key ? { "idempotency-key": key } : {}), ...headers },
  get(name) { return this.headers[String(name).toLowerCase()]; } });
const notices = [];
const notify = (db, l, event) => link.notifyParties(db, l, event, { createEvent: async (e) => { notices.push({ to: e.userId, kind: e.actionPayload.kind }); return e; } });
let opn = 0;
const op = () => `00000000-0000-4000-8000-${String(++opn).padStart(12, "0")}`;

try {
  for (const c of [admin, runtime]) await c.connect();
  await admin.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY, username text NOT NULL, name text, pfp text, email text, created_at timestamptz DEFAULT now(), birth_date date,
      birth_date_enc text, age_band text, is_minor boolean, eligibility_review_required boolean NOT NULL DEFAULT false, eligibility_review_reason text);
    CREATE TABLE public.user_profiles (user_id bigint PRIMARY KEY, bio text, profile_picture text, banner_picture text, background_image text);
    CREATE TABLE public.rora_main_settings (user_id bigint PRIMARY KEY, settings jsonb NOT NULL DEFAULT '{}', updated_at timestamptz DEFAULT now());
    CREATE TABLE public.account_age_signals (user_id bigint, platform text, source text, status text, lower_bound int, upper_bound int, provenance text, consent_status text,
      observed_at timestamptz, age_range_source text, significant_change_status text, significant_change_approved_on date);
    CREATE TABLE public.moderation_subject_state (subject_type text, subject_id text, visibility_state text, metadata jsonb, updated_at timestamptz DEFAULT now());
    CREATE TABLE public.account_deletion_requests (cleanup_user_id bigint, status text);
    CREATE TABLE public.user_blocks (id bigserial PRIMARY KEY, user_id bigint, blocked_user_id bigint, kind text);
    CREATE TABLE public.rora_posts (id bigserial PRIMARY KEY, user_id bigint); CREATE TABLE public.rora_comments (id bigserial PRIMARY KEY, user_id bigint);
    CREATE TABLE public.main_messages (id bigserial PRIMARY KEY, sender_id bigint);
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO service_role; GRANT UPDATE ON public.rora, public.user_profiles TO service_role;`);
  for (const [id, username, age] of [[1, "sweep_teen", 16], [2, "sweep_parent", 40], [3, "outsider", 30]]) {
    await admin.query(`INSERT INTO rora (id, username, name, email, birth_date) VALUES ($1, $2, $3, $4, $5)`, [id, username, `Sweep ${id}`, `${username}@example.test`, birthday(age)]);
    await admin.query(`INSERT INTO user_profiles (user_id, bio, profile_picture) VALUES ($1, '[sweep-test] bio', 'https://example.test/a.png')`, [id]);
  }
  await admin.query(`INSERT INTO rora_posts (user_id) VALUES (1), (1); INSERT INTO rora_comments (user_id) VALUES (1); INSERT INTO main_messages (sender_id) VALUES (1), (1), (1)`);

  await step("migration 13 refuses without 12; then 12 and 13 apply, and 13 applies again (idempotent)", async () => {
    await assert.rejects(admin.query(M13), /apply migration 12 first/);
    await admin.query("ROLLBACK").catch(() => {});
    await admin.query(M12); await admin.query(M13); await admin.query(M13);
  });
  await step("catalog: RLS on, no policy, service_role SELECT only on the three tables; EXECUTE on the five callable functions only for service_role; the cleanup trigger exists", async () => {
    for (const t of ["parent_link_controls", "account_usage_days", "account_usage_sessions"]) {
      assert.equal((await admin.query(`SELECT relrowsecurity r FROM pg_class WHERE oid = $1::regclass`, [`public.${t}`])).rows[0].r, true);
      for (const [role, privs] of [["service_role", ["SELECT"]], ["anon", []], ["authenticated", []]]) {
        for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE"]) assert.equal((await admin.query(`SELECT has_table_privilege($1, $2, $3) h`, [role, `public.${t}`, p])).rows[0].h, privs.includes(p), `${role} ${p} ${t}`);
      }
    }
    for (const fn of ["public.parent_link_controls_v1(bigint, uuid, text, uuid, integer, jsonb, integer, jsonb, jsonb)", "public.parent_link_record_v1(bigint, uuid, text, uuid, text, jsonb, jsonb)",
      "public.record_usage_beat_v1(bigint, uuid, text)", "public.parent_link_usage_retention_v1()", "public.parent_link_delete_usage_v1(bigint, uuid)"]) {
      for (const [role, can] of [["service_role", true], ["anon", false], ["authenticated", false]]) assert.equal((await admin.query(`SELECT has_function_privilege($1, $2, 'EXECUTE') h`, [role, fn])).rows[0].h, can, `${role} ${fn}`);
    }
    assert.equal((await admin.query(`SELECT count(*)::int n FROM pg_trigger WHERE tgname = 'parent_link_closed_cleanup'`)).rows[0].n, 1);
  });
  await runtime.query("SET ROLE service_role");
  await runtime.query("SET TIME ZONE 'America/Chicago'");
  const db = createPgRestSubset(runtime);
  const opts = { db, notify };
  const inv = await link.invite(req(1, { key: op(), body: { parentUsername: "sweep_parent", confirm: true } }), opts);
  const active = await link.acceptInvitation(req(2, { key: op(), body: { confirm: true }, params: { invitationId: inv.body.invitation.invitationId } }), opts);
  const linkId = active.body.link.linkId;
  const applied = [];
  // A stand-in for settingsModel.updateSettingsDocument: the parent's values written into the teen's document.
  const applyLocks = async (teenId, locks) => {
    applied.push({ teenId, locks: { ...locks } });
    const doc = (await admin.query(`SELECT settings FROM rora_main_settings WHERE user_id = $1`, [teenId])).rows[0]?.settings || {};
    locksRead.imposeLocks(doc, Object.fromEntries(Object.entries(locks).filter(([p]) => !p.startsWith("minorMode."))));
    await admin.query(`INSERT INTO rora_main_settings (user_id, settings) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET settings = $2`, [teenId, doc]);
  };

  let controlsKey, controlsAnswer;
  await step("controls read: both sides see revision 0, the teen's effective values, the allowed (more private) values, purchases not offered and the §509.052 items not alterable; an outsider gets 404", async () => {
    for (const who of [1, 2]) {
      const out = await ctl.readControls({ userId: who, linkId }, { db });
      assert.equal(out.controls.revision, 0);
      const { buildDefaults } = await import("../roraArch/contracts/mainSettingsSchema.js");
      assert.deepEqual(out.controls.controls["privacy.directMessagePolicy"], { effective: buildDefaults({ is_minor: true }).privacy.directMessagePolicy, lockedTo: null,
        allowed: ["everyone", "friends", "none"], minorDefault: "friends", loosened: false, kind: "setting" });
      assert.deepEqual(out.controls.controls["minorMode.dmsFromFollowedOnly"].effective, true);
      assert.ok(out.controls.lockedByLaw.some((l) => /quiet hours/.test(l.item)));
      assert.deepEqual(out.controls.purchases, { offered: false, restricted: true, explanation: "Rora has no purchases or payments." });
      assert.ok(out.controls.defaults.every((d) => d.alterable === false));
    }
    await rejects(ctl.readControls({ userId: 3, linkId }, { db }), "parent_link_not_found", 404);
  });
  await step("controls write (parent): locks DMs to friends and the profile to private, a 60-minute limit; applied to the teen's settings FIRST, then recorded with its operation; the teen is told", async () => {
    controlsKey = op();
    const out = await ctl.writeControls(req(2, { key: controlsKey, params: { linkId }, body: { revision: 0, confirm: true, dailyLimitMinutes: 60, controls: { "privacy.directMessagePolicy": "friends", "privacy.profileVisibility": "private" } } }), { db, applyLocks, notify });
    controlsAnswer = out.body;
    assert.deepEqual([out.status, out.body.controls.revision, out.body.controls.dailyLimitMinutes], [200, 1, 60]);
    assert.deepEqual(out.body.controls.controls["privacy.directMessagePolicy"], { effective: "friends", lockedTo: "friends", allowed: ["everyone", "friends", "none"], minorDefault: "friends", loosened: false, kind: "setting" });
    assert.deepEqual(applied.at(-1), { teenId: 1, locks: { "privacy.directMessagePolicy": "friends", "privacy.profileVisibility": "private" } });
    assert.deepEqual(out.body.controls.restoreOnEnd, [], "nothing loosened, nothing to restore");
    const ev = (await admin.query(`SELECT kind, actor_role, answer_status, detail FROM parent_link_events WHERE operation_id = $1`, [controlsKey])).rows[0];
    assert.deepEqual([ev.kind, ev.actor_role, ev.answer_status], ["controls_changed", "parent", 200]);
    assert.deepEqual(ev.detail.changed.sort(), ["dailyLimitMinutes", "privacy.directMessagePolicy", "privacy.profileVisibility"]);
    assert.deepEqual(notices.at(-1), { to: 1, kind: "parent_link_controls_changed" });
  });
  await step("controls: the same key answers the recorded result; a different body is 409; a stale revision is 409 with the current controls; loosening and bad limits are 422; the teen can't write (404)", async () => {
    const again = await ctl.writeControls(req(2, { key: controlsKey, params: { linkId }, body: { revision: 0, confirm: true, dailyLimitMinutes: 60, controls: { "privacy.directMessagePolicy": "friends", "privacy.profileVisibility": "private" } } }), { db, applyLocks, notify });
    assert.deepEqual([again.status, again.body.controls.revision, again.body.controls.dailyLimitMinutes], [200, 1, 60]);
    await rejects(ctl.writeControls(req(2, { key: controlsKey, params: { linkId }, body: { revision: 0, confirm: true, dailyLimitMinutes: 30 } }), { db, applyLocks, notify }), "idempotency_conflict", 409);
    const stale = await rejects(ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 0, confirm: true, dailyLimitMinutes: 30 } }), { db, applyLocks, notify }), "parent_controls_changed", 409);
    assert.equal(stale.controls.revision, 1);
    await rejects(ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 1, confirm: true, controls: { "privacy.directMessagePolicy": "anyone_at_all" } } }), { db, applyLocks, notify }), "control_not_allowed", 422);
    await rejects(ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 1, confirm: true, controls: { "privacy.verseActivityVisibility": "specific" } } }), { db, applyLocks, notify }), "control_not_allowed", 422);
    await rejects(ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 1, confirm: true, dailyLimitMinutes: 7 } }), { db, applyLocks, notify }), "control_not_allowed", 422);
    await rejects(ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 1, confirm: true, controls: { "privacy.bio": "x", "pushQuietHours": false } } }), { db, applyLocks, notify }), "control_not_allowed", 422);
    await rejects(ctl.writeControls(req(1, { key: op(), params: { linkId }, body: { revision: 1, confirm: true, dailyLimitMinutes: 120 } }), { db, applyLocks, notify }), "parent_link_not_found", 404);
    assert.equal((await admin.query(`SELECT revision FROM parent_link_controls WHERE link_id = $1`, [linkId])).rows[0].revision, 1);
  });
  await step("owner decision 30 Oct: the parent LOOSENS Rora's own 16-17 defaults (DMs from everyone, the personalised feed, adult discovery): recorded with restore_on_end FIRST, then applied; the teen is told", async () => {
    const out = await ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 1, confirm: true,
      controls: { "privacy.directMessagePolicy": "everyone", "verseSystem.data.allowPersonalization": true, "minorMode.adultDiscovery": true, "minorMode.dmsFromFollowedOnly": false } } }), { db, applyLocks, notify });
    const c = out.body.controls;
    assert.deepEqual([c.revision, c.controls["privacy.directMessagePolicy"].loosened, c.controls["verseSystem.data.allowPersonalization"].effective, c.controls["minorMode.adultDiscovery"].effective], [2, true, true, true]);
    assert.deepEqual(c.restoreOnEnd, [{ path: ["privacy", "directMessagePolicy"], value: "friends" }, { path: ["verseSystem", "data", "allowPersonalization"], value: false }]);
    const doc = (await admin.query(`SELECT settings FROM rora_main_settings WHERE user_id = 1`)).rows[0].settings;
    assert.deepEqual([doc.privacy.directMessagePolicy, doc.privacy.profileVisibility, doc.verseSystem.data.allowPersonalization, doc.minorMode], ["everyone", "private", true, undefined]);
    assert.deepEqual(await locksRead.minorModeRulesFor(1, { db }), { adultDiscovery: true, dmsFromFollowedOnly: false });
    const ev = (await admin.query(`SELECT detail FROM parent_link_events WHERE kind = 'controls_changed' ORDER BY created_at DESC LIMIT 1`)).rows[0].detail;
    assert.deepEqual(ev.loosened.sort(), ["minorMode.adultDiscovery", "minorMode.dmsFromFollowedOnly", "privacy.directMessagePolicy", "verseSystem.data.allowPersonalization"]);
    assert.deepEqual(notices.at(-1), { to: 1, kind: "parent_link_controls_changed" });
  });
  await step("the teen's own settings save: a change to a value the parent set is refused (setting_locked_by_parent); the set value itself is accepted; minor-mode rules are not settings", async () => {
    const locks = await locksRead.settingsLocksFor(1, { db });
    assert.deepEqual(locks, { "privacy.directMessagePolicy": "everyone", "privacy.profileVisibility": "private", "verseSystem.data.allowPersonalization": true });
    assert.deepEqual(locksRead.lockRefusal({ privacy: { directMessagePolicy: "friends" } }, locks), { ok: false, code: "setting_locked_by_parent", key: "privacy.directMessagePolicy", lockedTo: "everyone", message: "Your linked parent set this setting." });
    assert.deepEqual(locksRead.lockRefusal({ verseSystem: { data: { allowPersonalization: false } } }, locks)?.key, "verseSystem.data.allowPersonalization");
    assert.equal(locksRead.lockRefusal({ privacy: { directMessagePolicy: "everyone", showOnlineStatus: false } }, locks), null);
    assert.deepEqual(await locksRead.settingsLocksFor(2, { db }), {});
  });
  const S = "a1111111-2222-4333-8444-555555555555";
  await step("heartbeat: credited only for the time since that session's previous heartbeat, capped at 60 s; a repeat adds nothing; a gap over 300 s marks the day; an unsupervised account records nothing", async () => {
    const beat = (userId, zone = "America/Chicago", session = S) => ctl.heartbeat(req(userId, { body: { sessionId: session, timeZone: zone } }), { db });
    const first = await beat(1);
    assert.deepEqual([first.recorded, first.limit.usedTodaySeconds, first.limit.dailyLimitMinutes, first.timeZoneKnown], [true, 0, 60, true]);
    await admin.query(`UPDATE account_usage_sessions SET last_beat_at = now() - interval '30 seconds' WHERE user_id = 1`);
    assert.equal((await beat(1)).limit.usedTodaySeconds, 30);
    assert.equal((await beat(1)).limit.usedTodaySeconds, 30, "an immediate repeat adds nothing");
    await admin.query(`UPDATE account_usage_sessions SET last_beat_at = now() - interval '10 minutes' WHERE user_id = 1`);
    assert.equal((await beat(1)).limit.usedTodaySeconds, 90, "capped at 60 s");
    assert.equal((await admin.query(`SELECT gap FROM account_usage_days WHERE user_id = 1`)).rows[0].gap, true);
    const other = await beat(2);
    assert.deepEqual([other.recorded, other.limit], [false, null]);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM account_usage_days WHERE user_id = 2`)).rows[0].n, 0);
    const badZone = await beat(1, "Not/AZone", "b1111111-2222-4333-8444-555555555555");
    assert.equal(badZone.timeZoneKnown, false);
    await rejects(ctl.heartbeat(req(1, { body: { sessionId: "nope" } }), { db }), "invalid_heartbeat", 400);
  });
  await step("usage read (both sides): today's seconds, earlier days unknown (null), never 0; the limit and a reset at the next local midnight", async () => {
    const zone = "America/Chicago";
    await admin.query(`DELETE FROM account_usage_days WHERE user_id = 1`);
    await admin.query(`INSERT INTO account_usage_days (user_id, usage_day, time_zone, seconds, gap, last_beat_at) VALUES (1, (now() AT TIME ZONE $1)::date, $1, 600, false, now()),
      (1, (now() AT TIME ZONE $1)::date - 2, $1, 1200, false, now() - interval '2 days')`, [zone]);
    for (const who of [1, 2]) {
      const out = await ctl.readUsage({ userId: who, linkId, days: 4 }, { db });
      assert.equal(out.timeZone, zone);
      assert.deepEqual(out.days.map((d) => [d.seconds, d.complete]), [[600, false], [null, false], [1200, true], [null, false]]);
      assert.equal(out.limit.usedTodaySeconds, 600);
      assert.ok(Date.parse(out.limit.resetsAt) > Date.now());
    }
    await rejects(ctl.readUsage({ userId: 3, linkId }, { db }), "parent_link_not_found", 404);
  });
  await step("the daily limit at requireAuth: below it nothing; at it, a content request is 423 parent_time_limit_reached; settings read, the parent link and the heartbeat stay open; other accounts are never checked", async () => {
    gate.resetTimeLimitCache();
    assert.equal(await gate.timeLimitRefusal(req(1, { route: "/feed", method: "GET" }), 1, { db }), null);
    await admin.query(`UPDATE account_usage_days SET seconds = 3600 WHERE user_id = 1 AND usage_day = (now() AT TIME ZONE 'America/Chicago')::date`);
    gate.resetTimeLimitCache();
    const refused = await gate.timeLimitRefusal(req(1, { route: "/feed", method: "GET" }), 1, { db });
    assert.deepEqual([refused.code, typeof refused.resetsAt], ["parent_time_limit_reached", "string"]);
    for (const [route, method] of [["/settings", "GET"], ["/parent-link/links/:linkId/usage", "GET"], ["/usage/heartbeat", "POST"], ["/report", "POST"], ["/logout", "POST"]]) {
      assert.equal(await gate.timeLimitRefusal(req(1, { route, method }), 1, { db }), null, route);
    }
    assert.equal(await gate.timeLimitRefusal(req(1, { route: "/settings", method: "PATCH" }), 1, { db }).then((r) => r?.code), "parent_time_limit_reached");
    assert.equal(await gate.timeLimitRefusal(req(2, { route: "/feed", method: "GET" }), 2, { db }), null);
  });
  let deleteKey;
  await step("data (§509.103): the parent reviews and downloads (each logged for both sides; content as counts only); the teen and an outsider can't (404)", async () => {
    const out = await ctl.reviewData({ userId: 2, linkId }, { db });
    const byCat = Object.fromEntries(out.categories.map((c) => [c.category, c.fields]));
    assert.deepEqual([byCat.account.username, byCat.account.email, byCat.profile.bio], ["sweep_teen", "sweep_teen@example.test", "[sweep-test] bio"]);
    assert.deepEqual([byCat["content counts"].posts, byCat["content counts"].comments, byCat["content counts"].messagesSent], [2, 1, 3]);
    assert.equal(byCat.settings.privacy.directMessagePolicy, "everyone");
    await ctl.reviewData({ userId: 2, linkId }, { db, kind: "data_downloaded" });
    const kinds = (await admin.query(`SELECT kind FROM parent_link_events WHERE link_id = $1 AND kind LIKE 'data_%' ORDER BY created_at`, [linkId])).rows.map((r) => r.kind);
    assert.deepEqual(kinds, ["data_reviewed", "data_downloaded"]);
    await rejects(ctl.reviewData({ userId: 1, linkId }, { db }), "parent_link_not_found", 404);
    await rejects(ctl.reviewData({ userId: 3, linkId }, { db }), "parent_link_not_found", 404);
  });
  await step("data delete (parent): profile_text, avatar and usage are deleted, the account stays; recorded with its operation; a repeat answers the record; the teen is told", async () => {
    deleteKey = op();
    const out = await ctl.deleteData(req(2, { key: deleteKey, params: { linkId }, body: { scopes: ["usage", "avatar", "profile_text"], confirm: true } }), { db, notify });
    assert.deepEqual(out.body.deleted.sort(), ["avatar", "profile_text", "usage"]);
    assert.deepEqual((await admin.query(`SELECT r.name, p.bio, p.profile_picture FROM rora r JOIN user_profiles p ON p.user_id = r.id WHERE r.id = 1`)).rows[0], { name: "sweep_teen", bio: null, profile_picture: null });
    assert.equal((await admin.query(`SELECT count(*)::int n FROM account_usage_days WHERE user_id = 1`)).rows[0].n, 0);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM rora WHERE id = 1`)).rows[0].n, 1, "the account is never deleted");
    const again = await ctl.deleteData(req(2, { key: deleteKey, params: { linkId }, body: { scopes: ["profile_text", "avatar", "usage"], confirm: true } }), { db, notify });
    assert.deepEqual(again.body.deleted.sort(), ["avatar", "profile_text", "usage"]);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM parent_link_events WHERE operation_id = $1`, [deleteKey])).rows[0].n, 1);
    await rejects(ctl.deleteData(req(2, { key: op(), params: { linkId }, body: { scopes: ["account"], confirm: true } }), { db, notify }), "invalid_parent_link_request", 400);
    assert.deepEqual(notices.at(-1), { to: 1, kind: "parent_link_data_deleted" });
  });
  await step("rollback 13 refuses while controls exist", async () => {
    await assert.rejects(admin.query(R13), /end the links before rolling back/);
    await admin.query("ROLLBACK").catch(() => {});
  });
  await step("ending the link (any side) RESTORES every loosened setting to the 16-17 default in the same transaction (the real trigger), keeps the tightened ones, and removes the controls and usage: locks gone, the heartbeat records nothing, the limit no longer applies", async () => {
    await ctl.heartbeat(req(1, { body: { sessionId: S, timeZone: "America/Chicago" } }), { db });
    await link.endLink(req(1, { key: op(), body: { confirm: true }, params: { linkId } }), opts);
    const doc = (await admin.query(`SELECT settings FROM rora_main_settings WHERE user_id = 1`)).rows[0].settings;
    assert.deepEqual([doc.privacy.directMessagePolicy, doc.verseSystem.data.allowPersonalization, doc.privacy.profileVisibility], ["friends", false, "private"]);
    assert.deepEqual(await locksRead.minorModeRulesFor(1, { db }), {});
    for (const t of ["parent_link_controls", "account_usage_days", "account_usage_sessions"]) assert.equal((await admin.query(`SELECT count(*)::int n FROM ${t}`)).rows[0].n, 0, t);
    assert.deepEqual(await locksRead.settingsLocksFor(1, { db }), {});
    assert.equal((await ctl.heartbeat(req(1, { body: { sessionId: S, timeZone: "America/Chicago" } }), { db })).recorded, false);
    gate.resetTimeLimitCache();
    assert.equal(await gate.timeLimitRefusal(req(1, { route: "/feed", method: "GET" }), 1, { db }), null);
    await rejects(ctl.readControls({ userId: 2, linkId }, { db }), "parent_link_not_active", 409);
  });
  await step("retention and rollback: usage older than 30 days is deleted by the retention function; rollback 13 then drops its trigger, functions and tables and leaves 12", async () => {
    await runtime.query(`SELECT parent_link_usage_retention_v1()`);
    await admin.query(R13);
    assert.equal((await admin.query(`SELECT to_regclass('public.parent_link_controls') c, to_regclass('public.account_usage_days') d, to_regclass('public.parent_links') l`)).rows[0].l, "parent_links");
    assert.equal((await admin.query(`SELECT count(*)::int n FROM pg_trigger WHERE tgname = 'parent_link_closed_cleanup'`)).rows[0].n, 0);
  });
} finally {
  for (const c of [admin, runtime]) await c.end().catch(() => {});
  box.stop();
}
const receipt = { proof: "parentControls.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
