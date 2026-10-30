// PLATFORM-SWEEP migration 13 (PS-AGE-API-904 part 2): a linked parent's
// controls, the teen's time use and the §509.103 data tools on a disposable
// PostgreSQL 17, through the REAL services (parentLinkService,
// parentControlsService, parentTimeLimit, parentLockReads) as the backend's
// runtime role (service_role, BYPASSRLS as live) via tests/helpers/pgRestSubset.mjs
// (not PostgREST). Synthetic accounts only; no real minor account.
//
// iMac #1377 R1/R2/R4 (30 Oct): the settings table carries the LIVE age guard,
// the learning-withdrawal trigger and the settings save function, installed
// from their definitions read from production (read-only catalog evidence:
// docs/reports/platform-sweep-2026-10/server/evidence/catalog/r904-settings-guard-prereq-results.json),
// with the live foreign keys (ON DELETE CASCADE to rora). Schedules use a third
// connection holding a lock and pg_locks to know a session is waiting.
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
const runtime2 = new pg.Client({ connectionString: box.connectionString }), holder = new pg.Client({ connectionString: box.connectionString });
// The live definitions of the settings guard (read-only catalog read, 30 Oct; function text only, no row values).
const LIVE = JSON.parse(readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/evidence/catalog/r904-settings-guard-prereq-results.json", import.meta.url), "utf8"));
const liveDef = (name) => LIVE.result.filter((r) => /^guard_functions/.test(r.label)).flatMap((r) => r.rows).find((r) => r.proname === name).def.replace(/\r/g, "");
const checks = []; let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) {
    const message = `${e.message}${e.cause ? ` (cause: ${e.cause.code || ""} ${e.cause.message || ""})` : ""}`;
    failures += 1; checks.push({ name, ok: false, message }); process.stdout.write(`FAIL ${name}\n     ${message}\n`);
  }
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
  for (const c of [admin, runtime, runtime2, holder]) await c.connect();
  await admin.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY, username text NOT NULL, name text, pfp text, email text, created_at timestamptz DEFAULT now(), birth_date date,
      birth_date_enc text, age_band text, is_minor boolean, eligibility_review_required boolean NOT NULL DEFAULT false, eligibility_review_reason text);
    CREATE TABLE public.user_profiles (user_id bigint PRIMARY KEY REFERENCES public.rora(id) ON DELETE CASCADE, bio text, profile_picture text, banner_picture text, background_image text);
    CREATE TABLE public.rora_main_settings (user_id bigint PRIMARY KEY REFERENCES public.rora(id) ON DELETE CASCADE, settings jsonb NOT NULL DEFAULT '{}', updated_at timestamptz DEFAULT now());
    CREATE TABLE public.privacy_choices (user_id bigint REFERENCES public.rora(id) ON DELETE CASCADE, path text, value jsonb NOT NULL,
      chosen_at timestamptz NOT NULL DEFAULT clock_timestamp(), source text NOT NULL, PRIMARY KEY (user_id, path));
    CREATE TABLE public.learning_cleanup_state (user_id bigint PRIMARY KEY, erased_before timestamptz, requested_at timestamptz, pending boolean,
      next_attempt_at timestamptz, completed_at timestamptz, error_code text);
    -- CHILD-SAFETY-L1's hold function (release 1), over a fixture table: a hold until a time.
    CREATE TABLE public.child_safety_hold_fixture (user_id bigint PRIMARY KEY, until timestamptz NOT NULL);
    CREATE FUNCTION public.account_child_safety_hold_v1(p_user_id bigint) RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO 'pg_catalog', 'public' AS $f$ SELECT max(until) FROM public.child_safety_hold_fixture WHERE user_id = p_user_id AND until > clock_timestamp() $f$;
    CREATE TABLE public.account_age_signals (user_id bigint, platform text, source text, status text, lower_bound int, upper_bound int, provenance text, consent_status text,
      observed_at timestamptz, age_range_source text, significant_change_status text, significant_change_approved_on date);
    CREATE TABLE public.moderation_subject_state (subject_type text, subject_id text, visibility_state text, metadata jsonb, updated_at timestamptz DEFAULT now());
    CREATE TABLE public.account_deletion_requests (cleanup_user_id bigint, status text);
    CREATE TABLE public.user_blocks (id bigserial PRIMARY KEY, user_id bigint, blocked_user_id bigint, kind text);
    CREATE TABLE public.rora_posts (id bigserial PRIMARY KEY, user_id bigint); CREATE TABLE public.rora_comments (id bigserial PRIMARY KEY, user_id bigint);
    CREATE TABLE public.main_messages (id bigserial PRIMARY KEY, sender_id bigint);
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO service_role; GRANT UPDATE ON public.rora, public.user_profiles TO service_role;`);
  // The live guard, the learning-withdrawal queue and the settings save, exactly as read from production.
  for (const fn of ["protective_age_v1", "protective_age_v2", "protective_settings_v1", "guard_age_settings_v1", "queue_learning_cleanup_v1", "save_main_settings_choices_v1"]) await admin.query(liveDef(fn));
  await admin.query(`CREATE TRIGGER age_privacy_settings BEFORE INSERT OR UPDATE ON public.rora_main_settings FOR EACH ROW EXECUTE FUNCTION public.guard_age_settings_v1();
    CREATE TRIGGER durable_learning_withdrawal AFTER INSERT OR UPDATE ON public.rora_main_settings FOR EACH ROW EXECUTE FUNCTION public.queue_learning_cleanup_v1();
    REVOKE ALL ON FUNCTION public.save_main_settings_choices_v1(bigint, jsonb, timestamptz, text[]) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.save_main_settings_choices_v1(bigint, jsonb, timestamptz, text[]) TO service_role;`);  // the live grants (catalog read: service_role only)
  for (const [id, username, age] of [[1, "sweep_teen", 16], [2, "sweep_parent", 40], [3, "outsider", 30], [4, "sweep_teen_b", 17], [5, "sweep_parent_b", 45], [6, "sweep_teen_c", 16], [7, "sweep_parent_c", 50], [8, "sweep_teen_d", 17], [9, "sweep_parent_d", 41], [10, "sweep_adult_e", 33]]) {
    await admin.query(`INSERT INTO rora (id, username, name, email, birth_date) VALUES ($1, $2, $3, $4, $5)`, [id, username, `Sweep ${id}`, `${username}@example.test`, birthday(age)]);
    await admin.query(`INSERT INTO user_profiles (user_id, bio, profile_picture) VALUES ($1, '[sweep-test] bio', 'https://example.test/a.png')`, [id]);
  }
  await admin.query(`INSERT INTO rora_posts (user_id) VALUES (1), (1); INSERT INTO rora_comments (user_id) VALUES (1); INSERT INTO main_messages (sender_id) VALUES (1), (1), (1)`);

  await step("migration 13 refuses without 12; then 12 and 13 apply, and 13 applies again (idempotent)", async () => {
    await assert.rejects(admin.query(M13), /apply migration 12 first/);
    await admin.query("ROLLBACK").catch(() => {});
    await admin.query(M12); await admin.query(M13); await admin.query(M13);
  });
  await step("catalog: RLS on, no policy, service_role SELECT only on the three tables; EXECUTE on the six callable functions only for service_role, the internal settings writer and release for nobody; both cleanup triggers exist", async () => {
    for (const t of ["parent_link_controls", "account_usage_days", "account_usage_sessions"]) {
      assert.equal((await admin.query(`SELECT relrowsecurity r FROM pg_class WHERE oid = $1::regclass`, [`public.${t}`])).rows[0].r, true);
      for (const [role, privs] of [["service_role", ["SELECT"]], ["anon", []], ["authenticated", []]]) {
        for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE"]) assert.equal((await admin.query(`SELECT has_table_privilege($1, $2, $3) h`, [role, `public.${t}`, p])).rows[0].h, privs.includes(p), `${role} ${p} ${t}`);
      }
    }
    for (const fn of ["public.parent_link_controls_v1(bigint, uuid, text, uuid, integer, jsonb, integer, jsonb, jsonb)", "public.parent_link_record_v1(bigint, uuid, text, uuid, text, jsonb, jsonb)",
      "public.record_usage_beat_v1(bigint, uuid, text)", "public.parent_link_usage_retention_v1()", "public.parent_link_delete_data_v1(bigint, uuid, text, uuid, text[])", "public.parent_link_operation_v1(bigint, uuid)"]) {
      for (const [role, can] of [["service_role", true], ["anon", false], ["authenticated", false]]) assert.equal((await admin.query(`SELECT has_function_privilege($1, $2, 'EXECUTE') h`, [role, fn])).rows[0].h, can, `${role} ${fn}`);
    }
    for (const fn of ["public.parent_link_settings_write_v1(bigint, jsonb, jsonb, text[], boolean)", "public.parent_link_release_v1(uuid, bigint, boolean)"]) {
      for (const role of ["service_role", "anon", "authenticated"]) assert.equal((await admin.query(`SELECT has_function_privilege($1, $2, 'EXECUTE') h`, [role, fn])).rows[0].h, false, `${role} ${fn}`);
    }
    assert.equal((await admin.query(`SELECT to_regprocedure('public.parent_link_delete_usage_v1(bigint, uuid)') IS NULL AS gone`)).rows[0].gone, true);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM pg_trigger WHERE tgname IN ('parent_link_closed_cleanup', 'parent_link_purged_cleanup')`)).rows[0].n, 2);
  });
  for (const c of [runtime, runtime2]) { await c.query("SET ROLE service_role"); await c.query("SET TIME ZONE 'America/Chicago'"); }
  const db = createPgRestSubset(runtime), db2 = createPgRestSubset(runtime2);
  const opts = { db, notify };
  const inv = await link.invite(req(1, { key: op(), body: { parentUsername: "sweep_parent", confirm: true } }), opts);
  const active = await link.acceptInvitation(req(2, { key: op(), body: { confirm: true }, params: { invitationId: inv.body.invitation.invitationId } }), opts);
  const linkId = active.body.link.linkId;
  const settingsOf = async (id) => (await admin.query(`SELECT settings, updated_at FROM rora_main_settings WHERE user_id = $1`, [id])).rows[0] || null;
  const parentChoices = async (id) => (await admin.query(`SELECT path, value FROM privacy_choices WHERE user_id = $1 AND source = 'parent_link_v1' ORDER BY path`, [id])).rows;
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
  await step("controls write (parent): locks DMs to friends and the profile to private, a 60-minute limit; written to the teen's settings in the SAME transaction as the controls and the operation record; the teen is told", async () => {
    controlsKey = op();
    const out = await ctl.writeControls(req(2, { key: controlsKey, params: { linkId }, body: { revision: 0, confirm: true, dailyLimitMinutes: 60, controls: { "privacy.directMessagePolicy": "friends", "privacy.profileVisibility": "private" } } }), { db, notify });
    controlsAnswer = out.body;
    assert.deepEqual([out.status, out.body.controls.revision, out.body.controls.dailyLimitMinutes], [200, 1, 60]);
    assert.deepEqual(out.body.controls.controls["privacy.directMessagePolicy"], { effective: "friends", lockedTo: "friends", allowed: ["everyone", "friends", "none"], minorDefault: "friends", loosened: false, kind: "setting" });
    const stored = (await settingsOf(1)).settings;
    assert.deepEqual([stored.privacy.directMessagePolicy, stored.privacy.profileVisibility], ["friends", "private"], "persisted by the controls transaction");
    assert.deepEqual(await parentChoices(1), [], "nothing loosened, no parent choice record");
    assert.deepEqual(out.body.controls.restoreOnEnd, [], "nothing loosened, nothing to restore");
    const ev = (await admin.query(`SELECT kind, actor_role, answer_status, detail FROM parent_link_events WHERE operation_id = $1`, [controlsKey])).rows[0];
    assert.deepEqual([ev.kind, ev.actor_role, ev.answer_status], ["controls_changed", "parent", 200]);
    assert.deepEqual(ev.detail.changed.sort(), ["dailyLimitMinutes", "privacy.directMessagePolicy", "privacy.profileVisibility"]);
    assert.deepEqual(notices.at(-1), { to: 1, kind: "parent_link_controls_changed" });
  });
  await step("controls: the same key answers the recorded result; a different body is 409; a stale revision is 409 with the current controls; loosening and bad limits are 422; the teen can't write (404)", async () => {
    const again = await ctl.writeControls(req(2, { key: controlsKey, params: { linkId }, body: { revision: 0, confirm: true, dailyLimitMinutes: 60, controls: { "privacy.directMessagePolicy": "friends", "privacy.profileVisibility": "private" } } }), { db, notify });
    assert.deepEqual([again.status, again.body.controls.revision, again.body.controls.dailyLimitMinutes], [200, 1, 60]);
    await rejects(ctl.writeControls(req(2, { key: controlsKey, params: { linkId }, body: { revision: 0, confirm: true, dailyLimitMinutes: 30 } }), { db, notify }), "idempotency_conflict", 409);
    const stale = await rejects(ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 0, confirm: true, dailyLimitMinutes: 30 } }), { db, notify }), "parent_controls_changed", 409);
    assert.equal(stale.controls.revision, 1);
    await rejects(ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 1, confirm: true, controls: { "privacy.directMessagePolicy": "anyone_at_all" } } }), { db, notify }), "control_not_allowed", 422);
    await rejects(ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 1, confirm: true, controls: { "privacy.verseActivityVisibility": "specific" } } }), { db, notify }), "control_not_allowed", 422);
    await rejects(ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 1, confirm: true, dailyLimitMinutes: 7 } }), { db, notify }), "control_not_allowed", 422);
    await rejects(ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 1, confirm: true, controls: { "privacy.bio": "x", "pushQuietHours": false } } }), { db, notify }), "control_not_allowed", 422);
    await rejects(ctl.writeControls(req(1, { key: op(), params: { linkId }, body: { revision: 1, confirm: true, dailyLimitMinutes: 120 } }), { db, notify }), "parent_link_not_found", 404);
    assert.equal((await admin.query(`SELECT revision FROM parent_link_controls WHERE link_id = $1`, [linkId])).rows[0].revision, 1);
  });
  await step("owner decision 30 Oct: the parent LOOSENS Rora's own 16-17 defaults (DMs from everyone, the personalised feed, adult discovery): restore_on_end, the settings (through the live age guard, with the parent's choice record) and the operation in one transaction; the teen is told", async () => {
    const out = await ctl.writeControls(req(2, { key: op(), params: { linkId }, body: { revision: 1, confirm: true,
      controls: { "privacy.directMessagePolicy": "everyone", "verseSystem.data.allowPersonalization": true, "minorMode.adultDiscovery": true, "minorMode.dmsFromFollowedOnly": false } } }), { db, notify });
    const c = out.body.controls;
    assert.deepEqual([c.revision, c.controls["privacy.directMessagePolicy"].loosened, c.controls["verseSystem.data.allowPersonalization"].effective, c.controls["minorMode.adultDiscovery"].effective], [2, true, true, true]);
    assert.deepEqual(c.restoreOnEnd, [{ path: ["privacy", "directMessagePolicy"], value: "friends" }, { path: ["verseSystem", "data", "allowPersonalization"], value: false }]);
    const doc = (await admin.query(`SELECT settings FROM rora_main_settings WHERE user_id = 1`)).rows[0].settings;
    assert.deepEqual([doc.privacy.directMessagePolicy, doc.privacy.profileVisibility, doc.verseSystem.data.allowPersonalization, doc.minorMode], ["everyone", "private", true, undefined]);
    assert.deepEqual(await parentChoices(1), [{ path: "privacy.directMessagePolicy", value: "everyone" }, { path: "verseSystem.data.allowPersonalization", value: true }]);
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
    assert.deepEqual(await parentChoices(1), [], "the parent's choice records go with the link");
    assert.deepEqual(await locksRead.minorModeRulesFor(1, { db }), {});
    for (const t of ["parent_link_controls", "account_usage_days", "account_usage_sessions"]) assert.equal((await admin.query(`SELECT count(*)::int n FROM ${t}`)).rows[0].n, 0, t);
    assert.deepEqual(await locksRead.settingsLocksFor(1, { db }), {});
    assert.equal((await ctl.heartbeat(req(1, { body: { sessionId: S, timeZone: "America/Chicago" } }), { db })).recorded, false);
    gate.resetTimeLimitCache();
    assert.equal(await gate.timeLimitRefusal(req(1, { route: "/feed", method: "GET" }), 1, { db }), null);
    await rejects(ctl.readControls({ userId: 2, linkId }, { db }), "parent_link_not_active", 409);
  });
  // ── iMac #1377 R1, R2, R4: the corrected boundaries (each schedule from the review, now refused) ──
  async function fresh(teen, parentName, parent) {
    const i = await link.invite(req(teen, { key: op(), body: { parentUsername: parentName, confirm: true } }), opts);
    const a = await link.acceptInvitation(req(parent, { key: op(), body: { confirm: true }, params: { invitationId: i.body.invitation.invitationId } }), opts);
    return a.body.link.linkId;
  }
  const write = (parent, id, revision, controls, key = op(), dbx = db) => ctl.writeControls(req(parent, { key, params: { linkId: id }, body: { revision, confirm: true, controls } }), { db: dbx, notify });
  const endAs = (who, id) => link.endLink(req(who, { key: op(), body: { confirm: true }, params: { linkId: id } }), opts);
  const settle = (p) => p.then((r) => ({ r }), (e) => ({ e }));
  // A schedule, not a sleep: wait until some session waits on a lock.
  async function waitBlocked(min = 1) {
    for (let i = 0; i < 400; i += 1) {
      if ((await admin.query(`SELECT count(*)::int n FROM pg_locks WHERE NOT granted`)).rows[0].n >= min) return;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error("no session waited on a lock");
  }
  const holdLink = async (id) => { await holder.query("BEGIN"); await holder.query(`SELECT id FROM parent_links WHERE id = $1 FOR UPDATE`, [id]); };
  const endInHolder = (id) => holder.query(`UPDATE parent_links SET state = 'ended', closed_at = now(), closed_by = 'teen', close_reason = 'teen_ended', revision = revision + 1 WHERE id = $1`, [id]);
  const eventsFor = async (key) => (await admin.query(`SELECT count(*)::int n FROM parent_link_events WHERE operation_id = $1`, [key])).rows[0].n;

  await step("R1 guard: the live age guard refuses a minor's looser value without a choice record (42501), so the parent's value persists only through the parent's own choice record", async () => {
    await assert.rejects(admin.query(`UPDATE rora_main_settings SET settings = jsonb_set(settings, '{privacy,profileVisibility}', '"public"') WHERE user_id = 1`), /privacy_choice_required/);
    const id = await fresh(1, "sweep_parent", 2);
    await write(2, id, 0, { "privacy.profileVisibility": "public" });
    assert.equal((await settingsOf(1)).settings.privacy.profileVisibility, "public");
    assert.deepEqual(await parentChoices(1), [{ path: "privacy.profileVisibility", value: "public" }]);
    await endAs(1, id);
    assert.equal((await settingsOf(1)).settings.privacy.profileVisibility, "friends");
  });
  await step("R1a (iMac schedule 1): the parent sets the profile public, then removes that lock (null), then the teen ends the link: the profile is friends from the unlock on, with no parent choice left", async () => {
    const id = await fresh(1, "sweep_parent", 2);
    await write(2, id, 0, { "privacy.profileVisibility": "public" });
    const unlocked = await write(2, id, 1, { "privacy.profileVisibility": null });
    assert.equal((await settingsOf(1)).settings.privacy.profileVisibility, "friends", "restored at the unlock, in the controls transaction");
    assert.deepEqual([unlocked.body.controls.restoreOnEnd, await parentChoices(1)], [[], []]);
    const ev = (await admin.query(`SELECT detail FROM parent_link_events WHERE link_id = $1 AND kind = 'controls_changed' ORDER BY created_at DESC LIMIT 1`, [id])).rows[0].detail;
    assert.deepEqual(ev.restored, ["privacy.profileVisibility"]);
    await endAs(1, id);
    assert.equal((await settingsOf(1)).settings.privacy.profileVisibility, "friends");
    // A stricter value the parent stops setting stays as the teen's own (never loosened by an unlock).
    const id2 = await fresh(1, "sweep_parent", 2);
    await write(2, id2, 0, { "privacy.profileVisibility": "private" });
    await write(2, id2, 1, { "privacy.profileVisibility": null });
    assert.equal((await settingsOf(1)).settings.privacy.profileVisibility, "private");
    await endAs(1, id2);
    await admin.query(`UPDATE rora_main_settings SET settings = jsonb_set(settings, '{privacy,profileVisibility}', '"friends"') WHERE user_id = 1`);
  });
  await step("R1b (iMac schedule 2): the link ends while the controls write waits on the link's lock: the write answers 409 parent_link_not_active and writes nothing (no controls, settings unchanged, no record, the operation reads absent)", async () => {
    const id = await fresh(1, "sweep_parent", 2);
    const before = await settingsOf(1);
    await holdLink(id);
    const key = op();
    const pending = settle(write(2, id, 0, { "privacy.profileVisibility": "public" }, key));
    await waitBlocked();
    await endInHolder(id);
    await holder.query("COMMIT");
    const { e } = await pending;
    assert.deepEqual([e?.code, e?.status], ["parent_link_not_active", 409]);
    const after = await settingsOf(1);
    assert.deepEqual([after.settings.privacy.profileVisibility, after.updated_at], [before.settings.privacy.profileVisibility, before.updated_at]);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM parent_link_controls WHERE link_id = $1`, [id])).rows[0].n, 0);
    assert.deepEqual([await eventsFor(key), await link.readOperation({ userId: 2, operationId: key }, { db })], [0, null]);
  });
  await step("R1c (iMac schedule 3): two revisions race (each read revision 0): the database applies one and refuses the other (409 parent_controls_changed); the stored profile is the winner's value, never the loser's", async () => {
    const id = await fresh(1, "sweep_parent", 2);
    await holdLink(id);
    const a = settle(write(2, id, 0, { "privacy.profileVisibility": "public" }, op(), db));
    const b = settle(write(2, id, 0, { "privacy.profileVisibility": "private" }, op(), db2));
    await waitBlocked(2);
    await holder.query("COMMIT");
    const [ra, rb] = [await a, await b];
    const won = ra.r ? ra : rb, lost = ra.r ? rb : ra;
    assert.ok(won.r && lost.e, "exactly one applies");
    assert.deepEqual([lost.e.code, lost.e.status], ["parent_controls_changed", 409]);
    const locked = (await admin.query(`SELECT settings_locks, revision FROM parent_link_controls WHERE link_id = $1`, [id])).rows[0];
    assert.equal(locked.revision, 1);
    assert.equal((await settingsOf(1)).settings.privacy.profileVisibility, locked.settings_locks["privacy.profileVisibility"]);
    // Superseding in order: a stricter revision 2 replaces a looser revision 1 in the stored settings, and its choice record goes.
    const now = locked.settings_locks["privacy.profileVisibility"];
    await write(2, id, 1, { "privacy.profileVisibility": now === "public" ? "private" : "public" });
    await write(2, id, 2, { "privacy.profileVisibility": "private" });
    assert.deepEqual([(await settingsOf(1)).settings.privacy.profileVisibility, await parentChoices(1)], ["private", []]);
    await endAs(1, id);
    await admin.query(`UPDATE rora_main_settings SET settings = jsonb_set(settings, '{privacy,profileVisibility}', '"friends"') WHERE user_id = 1`);
  });
  await step("R1 teen writer: a teen settings save that read the document before a parent change is refused as stale (40001) by the settings save function, so it can't re-impose old locks; after a re-read it saves with the new locks", async () => {
    const id = await fresh(1, "sweep_parent", 2);
    const read = await settingsOf(1);
    await write(2, id, 0, { "privacy.directMessagePolicy": "none" });
    const doc = { ...read.settings, privacy: { ...read.settings.privacy, directMessagePolicy: "friends", showOnlineStatus: false } };
    await assert.rejects(runtime.query(`SELECT * FROM save_main_settings_choices_v1(1, $1::jsonb, $2::timestamptz, '{}')`, [doc, read.updated_at]), (e) => e.code === "40001");
    const reread = await settingsOf(1);
    const fixed = locksRead.imposeLocks({ ...reread.settings, privacy: { ...reread.settings.privacy, showOnlineStatus: false } }, await locksRead.settingsLocksFor(1, { db }));
    await runtime.query(`SELECT * FROM save_main_settings_choices_v1(1, $1::jsonb, $2::timestamptz, '{}')`, [fixed, reread.updated_at]);
    assert.deepEqual([(await settingsOf(1)).settings.privacy.directMessagePolicy, (await settingsOf(1)).settings.privacy.showOnlineStatus], ["none", false]);
    // Removing the only setting lock still moves updated_at (a fence for a save that read the old locks).
    const t0 = (await settingsOf(1)).updated_at;
    await write(2, id, 1, { "privacy.directMessagePolicy": null });
    assert.notEqual((await settingsOf(1)).updated_at, t0);
    await endAs(1, id);
  });
  await step("R1d (iMac schedule 4): the PARENT's account purge cascades the active link away: the loosened settings are restored first (the purge trigger), the parent's choice records and the controls go; the teen's own purge deletes everything without restoring and without error", async () => {
    const id = await fresh(4, "sweep_parent_b", 5);
    await write(5, id, 0, { "privacy.profileVisibility": "public", "privacy.directMessagePolicy": "everyone", "verseSystem.data.allowPersonalization": true });
    assert.equal((await settingsOf(4)).settings.privacy.profileVisibility, "public");
    await admin.query(`DELETE FROM rora WHERE id = 5`);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM parent_links WHERE id = $1`, [id])).rows[0].n, 0);
    const doc = (await settingsOf(4)).settings;
    assert.deepEqual([doc.privacy.profileVisibility, doc.privacy.directMessagePolicy, doc.verseSystem.data.allowPersonalization], ["friends", "friends", false]);
    assert.deepEqual([await parentChoices(4), (await admin.query(`SELECT count(*)::int n FROM parent_link_controls WHERE teen_user_id = 4`)).rows[0].n], [[], 0]);
    const id2 = await fresh(6, "sweep_parent_c", 7);
    await write(7, id2, 0, { "privacy.profileVisibility": "public" });
    await admin.query(`DELETE FROM rora WHERE id = 6`);
    for (const t of ["parent_links", "parent_link_controls", "rora_main_settings", "privacy_choices"]) {
      const col = t === "parent_links" || t === "parent_link_controls" ? "teen_user_id" : "user_id";
      assert.equal((await admin.query(`SELECT count(*)::int n FROM ${t} WHERE ${col} = 6`)).rows[0].n, 0, t);
    }
  });
  await step("R2a (iMac schedule 1): a failure inside the deletion transaction (after the erasure statements) erases nothing: 503, the profile intact, the operation reads absent (true: nothing changed)", async () => {
    const id = await fresh(1, "sweep_parent", 2);
    await admin.query(`UPDATE rora SET name = 'Synthetic display' WHERE id = 1; UPDATE user_profiles SET bio = '[sweep-test] synthetic bio' WHERE user_id = 1`);
    await admin.query(`CREATE FUNCTION proof_fail_record() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN
      IF NEW.kind = 'data_deleted' AND current_setting('proof.fail_record', true) = 'on' THEN RAISE EXCEPTION 'fixture_outage'; END IF; RETURN NEW; END $f$;
      CREATE TRIGGER proof_fail_record BEFORE INSERT ON parent_link_events FOR EACH ROW EXECUTE FUNCTION proof_fail_record();`);
    await runtime.query(`SET proof.fail_record = 'on'`);
    const key = op();
    await rejects(ctl.deleteData(req(2, { key, params: { linkId: id }, body: { scopes: ["profile_text", "avatar"], confirm: true } }), { db, notify }), "parent_link_unavailable", 503);
    await runtime.query(`RESET proof.fail_record`);
    await admin.query(`DROP TRIGGER proof_fail_record ON parent_link_events; DROP FUNCTION proof_fail_record()`);
    assert.deepEqual((await admin.query(`SELECT r.name, p.bio FROM rora r JOIN user_profiles p ON p.user_id = r.id WHERE r.id = 1`)).rows[0], { name: "Synthetic display", bio: "[sweep-test] synthetic bio" });
    assert.equal(await link.readOperation({ userId: 2, operationId: key }, { db }), null);
    // The same key then completes once.
    const done = await ctl.deleteData(req(2, { key, params: { linkId: id }, body: { scopes: ["profile_text", "avatar"], confirm: true } }), { db, notify });
    assert.deepEqual(done.body.deleted, ["avatar", "profile_text"]);
    assert.equal((await link.readOperation({ userId: 2, operationId: key }, { db })).result.deleted.length, 2);
    await endAs(1, id);
  });
  await step("R2b (iMac schedule 2): the link ends while the deletion waits on the link's lock: 409 parent_link_not_active, nothing erased, no record", async () => {
    const id = await fresh(1, "sweep_parent", 2);
    await admin.query(`UPDATE user_profiles SET bio = '[sweep-test] retained bio' WHERE user_id = 1`);
    await holdLink(id);
    const key = op();
    const pending = settle(ctl.deleteData(req(2, { key, params: { linkId: id }, body: { scopes: ["profile_text"], confirm: true } }), { db, notify }));
    await waitBlocked();
    await endInHolder(id);
    await holder.query("COMMIT");
    const { e } = await pending;
    assert.deepEqual([e?.code, e?.status], ["parent_link_not_active", 409]);
    assert.equal((await admin.query(`SELECT bio FROM user_profiles WHERE user_id = 1`)).rows[0].bio, "[sweep-test] retained bio");
    assert.deepEqual([await eventsFor(key), await link.readOperation({ userId: 2, operationId: key }, { db })], [0, null]);
  });
  await step("R2c: the same key with two different payloads at once: one erases its scope and records, the other is 409 idempotency_conflict and erases nothing", async () => {
    const id = await fresh(1, "sweep_parent", 2);
    await admin.query(`UPDATE user_profiles SET bio = '[sweep-test] bio c', profile_picture = 'https://example.test/c.png' WHERE user_id = 1`);
    await holdLink(id);
    const key = op();
    const a = settle(ctl.deleteData(req(2, { key, params: { linkId: id }, body: { scopes: ["profile_text"], confirm: true } }), { db, notify }));
    const b = settle(ctl.deleteData(req(2, { key, params: { linkId: id }, body: { scopes: ["avatar"], confirm: true } }), { db: db2, notify }));
    await waitBlocked(2);
    await holder.query("COMMIT");
    const [ra, rb] = [await a, await b];
    const won = ra.r ? ra : rb, lost = ra.r ? rb : ra;
    assert.ok(won.r && lost.e);
    assert.equal(lost.e.code, "idempotency_conflict");
    const row = (await admin.query(`SELECT bio, profile_picture FROM user_profiles WHERE user_id = 1`)).rows[0];
    const erased = won.r.body.deleted[0];
    assert.deepEqual(row, erased === "profile_text" ? { bio: null, profile_picture: "https://example.test/c.png" } : { bio: "[sweep-test] bio c", profile_picture: null });
    assert.equal(await eventsFor(key), 1);
    await endAs(1, id);
  });
  await step("R2d: after a completed deletion the teen writes new data; the same-key retry answers the record and never erases the new data", async () => {
    const id = await fresh(1, "sweep_parent", 2);
    const key = op();
    await ctl.deleteData(req(2, { key, params: { linkId: id }, body: { scopes: ["profile_text"], confirm: true } }), { db, notify });
    await admin.query(`UPDATE user_profiles SET bio = '[sweep-test] written after' WHERE user_id = 1`);
    const again = await ctl.deleteData(req(2, { key, params: { linkId: id }, body: { scopes: ["profile_text"], confirm: true } }), { db, notify });
    assert.deepEqual(again.body.deleted, ["profile_text"]);
    assert.equal((await admin.query(`SELECT bio FROM user_profiles WHERE user_id = 1`)).rows[0].bio, "[sweep-test] written after");
    assert.equal(await eventsFor(key), 1);
    await endAs(1, id);
  });
  await step("R2e: while a change under an id holds its operation lock, the status read answers 409 parent_link_operation_in_progress (never absent); after, absent", async () => {
    const key = op();
    await holder.query("BEGIN");
    await holder.query(`SELECT pg_advisory_xact_lock(hashtextextended('parent-link-op:' || $1::text || ':' || $2::text, 0))`, ["2", key]);
    await rejects(link.readOperation({ userId: 2, operationId: key }, { db }), "parent_link_operation_in_progress", 409);
    await holder.query("COMMIT");
    assert.equal(await link.readOperation({ userId: 2, operationId: key }, { db }), null);
  });
  await step("R2 legal hold: while the teen's account is under a child-safety hold, the deletion is 409 data_deletion_unavailable, erases nothing and records nothing; the reason is not disclosed", async () => {
    const id = await fresh(1, "sweep_parent", 2);
    await admin.query(`UPDATE user_profiles SET bio = '[sweep-test] held' WHERE user_id = 1; INSERT INTO child_safety_hold_fixture (user_id, until) VALUES (1, now() + interval '1 day')`);
    const key = op();
    const e = await rejects(ctl.deleteData(req(2, { key, params: { linkId: id }, body: { scopes: ["profile_text"], confirm: true } }), { db, notify }), "data_deletion_unavailable", 409);
    assert.doesNotMatch(JSON.stringify({ ...e, message: e.message }), /child|safety|hold|csam/i);
    assert.deepEqual([(await admin.query(`SELECT bio FROM user_profiles WHERE user_id = 1`)).rows[0].bio, await eventsFor(key)], ["[sweep-test] held", 0]);
    await admin.query(`DELETE FROM child_safety_hold_fixture`);
    await endAs(1, id);
  });
  await step("R4 on the real tables (iMac's case): a reached limit stays reached when the usage refresh fails; without a known reached state the request is refused 503, never let through", async () => {
    const id = await fresh(1, "sweep_parent", 2);
    await ctl.writeControls(req(2, { key: op(), params: { linkId: id }, body: { revision: 0, confirm: true, dailyLimitMinutes: 15 } }), { db, notify });
    await admin.query(`INSERT INTO account_usage_days (user_id, usage_day, time_zone, seconds, gap, last_beat_at) VALUES (1, (now() AT TIME ZONE 'America/Chicago')::date, 'America/Chicago', 1000, false, now())`);
    gate.resetTimeLimitCache();
    const now = new Date();
    const teenReq = { route: { path: "/feed" }, method: "GET", viewerEligibility: { isAdult: false } };
    assert.equal((await gate.timeLimitRefusal(teenReq, 1, { db, now })).code, "parent_time_limit_reached");
    const faulty = { ...db, from(table) { if (table === "account_usage_days") { const q = { select: () => q, eq: () => q, order: () => q, limit: () => Promise.resolve({ data: null, error: { code: "fixture_outage" } }) }; return q; } return db.from(table); } };
    assert.equal((await gate.timeLimitRefusal(teenReq, 1, { db: faulty, now: new Date(+now + 16000) })).code, "parent_time_limit_reached");
    gate.resetTimeLimitCache();
    const cold = await gate.timeLimitRefusal(teenReq, 1, { db: faulty, now: new Date(+now + 17000) });
    assert.deepEqual([cold.code, gate.timeLimitStatus(cold)], ["parent_time_limit_unavailable", 503]);
    assert.equal(await gate.timeLimitRefusal({ ...teenReq, route: { path: "/parent-link/links/:linkId/end" }, method: "POST" }, 1, { db: faulty, now }), null);
    await endAs(1, id);
    gate.resetTimeLimitCache();
  });
  await step("R1 first save (iMac #1387): a teen with NO settings row reads nothing; the parent's controls then create it (private); the teen's delayed first save with its null expectation is refused 40001 by the amended save function; after a re-read it saves the parent's value; a genuine first save still inserts; a second null-expectation save is refused", async () => {
    assert.equal(await settingsOf(8), null, "fixture: no settings row");
    const id = await fresh(8, "sweep_parent_d", 9);
    const teenRead = await settingsOf(8); // the teen's save reads: no row
    assert.equal(teenRead, null);
    await write(9, id, 0, { "privacy.profileVisibility": "private" });
    assert.equal((await settingsOf(8)).settings.privacy.profileVisibility, "private");
    const stale = { privacy: { profileVisibility: "friends", showOnlineStatus: false } };
    await assert.rejects(runtime.query(`SELECT * FROM save_main_settings_choices_v1(8, $1::jsonb, NULL, '{}')`, [stale]), (e) => e.code === "40001");
    assert.equal((await settingsOf(8)).settings.privacy.profileVisibility, "private", "the parent's value stands");
    const reread = await settingsOf(8);
    const fixed = locksRead.imposeLocks({ ...reread.settings, privacy: { ...reread.settings.privacy, showOnlineStatus: false } }, await locksRead.settingsLocksFor(8, { db }));
    await runtime.query(`SELECT * FROM save_main_settings_choices_v1(8, $1::jsonb, $2::timestamptz, '{}')`, [fixed, reread.updated_at]);
    assert.deepEqual([(await settingsOf(8)).settings.privacy.profileVisibility, (await settingsOf(8)).settings.privacy.showOnlineStatus], ["private", false]);
    // An adult's genuine first save inserts; a second save that also read no row is stale.
    await runtime.query(`SELECT * FROM save_main_settings_choices_v1(10, '{"privacy": {"showOnlineStatus": false}}'::jsonb, NULL, '{}')`);
    await assert.rejects(runtime.query(`SELECT * FROM save_main_settings_choices_v1(10, '{"privacy": {"showOnlineStatus": true}}'::jsonb, NULL, '{}')`), (e) => e.code === "40001");
    assert.equal((await settingsOf(10)).settings.privacy.showOnlineStatus, false);
    assert.match((await admin.query(`SELECT pg_get_functiondef('public.save_main_settings_choices_v1(bigint, jsonb, timestamptz, text[])'::regprocedure) d`)).rows[0].d, /#1387 R1/);
    for (const [role, can] of [["service_role", true], ["anon", false], ["authenticated", false]]) {
      assert.equal((await admin.query(`SELECT has_function_privilege($1, 'public.save_main_settings_choices_v1(bigint, jsonb, timestamptz, text[])', 'EXECUTE') h`, [role])).rows[0].h, can, role);
    }
    await endAs(8, id);
  });
  await step("R2 outcome (iMac #1387): a failure AFTER the controls transaction committed (the response's settings read) answers 503, yet the change and its record are committed: the status read answers the recorded 200, and a same-key retry answers it without a second change", async () => {
    const id = await fresh(1, "sweep_parent", 2);
    const key = op();
    let reads = 0;
    const lateFail = { ...db, from(table) { if (table === "rora_main_settings" && ++reads === 1) { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: { code: "08006", message: "fixture outage" } }) }; return q; } return db.from(table); } };
    await rejects(ctl.writeControls(req(2, { key, params: { linkId: id }, body: { revision: 0, confirm: true, controls: { "privacy.profileVisibility": "private" } } }), { db: lateFail, notify }), "parent_link_unavailable", 503);
    assert.equal((await settingsOf(1)).settings.privacy.profileVisibility, "private", "committed despite the 503");
    const status = await link.readOperation({ userId: 2, operationId: key }, { db });
    assert.deepEqual([status.status, status.result.controls.revision], [200, 1]);
    const again = await ctl.writeControls(req(2, { key, params: { linkId: id }, body: { revision: 0, confirm: true, controls: { "privacy.profileVisibility": "private" } } }), { db, notify });
    assert.deepEqual([again.status, again.body.controls.revision, await eventsFor(key)], [200, 1, 1]);
    await endAs(1, id);
    await admin.query(`UPDATE rora_main_settings SET settings = jsonb_set(settings, '{privacy,profileVisibility}', '"friends"') WHERE user_id = 1`);
  });
  await step("retention and rollback: usage older than 30 days is deleted by the retention function; rollback 13 then drops its trigger, functions and tables and leaves 12", async () => {
    await runtime.query(`SELECT parent_link_usage_retention_v1()`);
    await admin.query(R13);
    assert.equal((await admin.query(`SELECT to_regclass('public.parent_link_controls') c, to_regclass('public.account_usage_days') d, to_regclass('public.parent_links') l`)).rows[0].l, "parent_links");
    assert.equal((await admin.query(`SELECT count(*)::int n FROM pg_trigger WHERE tgname IN ('parent_link_closed_cleanup', 'parent_link_purged_cleanup')`)).rows[0].n, 0);
    // The settings save returns to its reviewed live text (#1387 R1 rollback); grants kept.
    assert.equal((await admin.query(`SELECT md5(replace(pg_get_functiondef('public.save_main_settings_choices_v1(bigint, jsonb, timestamptz, text[])'::regprocedure), chr(13), '')) m`)).rows[0].m, "f4f6a57fe07e9f20b8e0bfd521b455f0");
    assert.equal((await admin.query(`SELECT has_function_privilege('service_role', 'public.save_main_settings_choices_v1(bigint, jsonb, timestamptz, text[])', 'EXECUTE') h`)).rows[0].h, true);
  });
} finally {
  for (const c of [admin, runtime, runtime2, holder]) await c.end().catch(() => {});
  box.stop();
}
const receipt = { proof: "parentControls.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
