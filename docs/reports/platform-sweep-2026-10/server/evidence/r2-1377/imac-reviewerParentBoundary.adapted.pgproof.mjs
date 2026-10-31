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
    -- server adaptation (prerequisites only): migration 13 now requires these live objects.
    CREATE TABLE public.privacy_choices (user_id bigint, path text, value jsonb NOT NULL, chosen_at timestamptz NOT NULL DEFAULT clock_timestamp(), source text NOT NULL, PRIMARY KEY (user_id, path));
    CREATE FUNCTION public.account_child_safety_hold_v1(p_user_id bigint) RETURNS timestamptz LANGUAGE sql STABLE AS $f$ SELECT NULL::timestamptz $f$;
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


  // Reviewer-only schedules injected at the production service's existing IO seams.
  async function end(id) {return link.endLink(req(1,{key:op(),body:{confirm:true},params:{linkId:id}}),opts);}
  async function fresh() {
    // server adaptation: close a link a previous (now non-reproducing) step left open, so each step stands alone.
    await admin.query(`UPDATE parent_links SET state='ended', closed_at=now(), closed_by='teen', close_reason='teen_ended', revision=revision+1 WHERE teen_user_id=1 AND state='active'`);
    await admin.query(`UPDATE parent_links SET state='cancelled', closed_at=now(), closed_by='teen', close_reason='teen_cancelled', revision=revision+1 WHERE teen_user_id=1 AND state='invited'`);
    await admin.query(`UPDATE rora_main_settings SET settings='{}' WHERE user_id=1`);
    const i=await link.invite(req(1,{key:op(),body:{parentUsername:'sweep_parent',confirm:true}}),opts);
    const a=await link.acceptInvitation(req(2,{key:op(),body:{confirm:true},params:{invitationId:i.body.invitation.invitationId}}),opts);
    return a.body.link.linkId;
  }
  const write=(id,revision,controls,apply=applyLocks,key=op())=>ctl.writeControls(req(2,{key,params:{linkId:id},body:{revision,confirm:true,controls}}),{db,applyLocks:apply,notify});
  const privacy=async()=>(await admin.query('SELECT settings FROM rora_main_settings WHERE user_id=1')).rows[0].settings.privacy;
  await step('R1a REPRO: removing a loosened profile lock discards its restoration; public profile survives link end',async()=>{
    await write(linkId,0,{'privacy.profileVisibility':'public'});
    await write(linkId,1,{'privacy.profileVisibility':null});
    await end(linkId);
    assert.equal((await privacy()).profileVisibility,'public');
  });
  await step('R1b REPRO: end between controls commit and setting apply leaves ended link, no controls, public profile',async()=>{
    const id=await fresh();
    const out=await write(id,0,{'privacy.profileVisibility':'public'},async(teen,locks)=>{await end(id);await applyLocks(teen,locks);});
    assert.equal(out.status,200);
    assert.equal((await admin.query('SELECT state FROM parent_links WHERE id=$1',[id])).rows[0].state,'ended');
    assert.equal((await admin.query('SELECT count(*)::int n FROM parent_link_controls WHERE link_id=$1',[id])).rows[0].n,0);
    assert.equal((await privacy()).profileVisibility,'public');
  });
  await step('R1c REPRO: older apply overwrites newer private control; control row says private, stored profile public',async()=>{
    const id=await fresh();
    await write(id,0,{'privacy.profileVisibility':'public'},async(teen,locks)=>{await write(id,1,{'privacy.profileVisibility':'private'});await applyLocks(teen,locks);});
    const locked=(await admin.query('SELECT settings_locks FROM parent_link_controls WHERE link_id=$1',[id])).rows[0].settings_locks;
    assert.equal(locked['privacy.profileVisibility'],'private');
    assert.equal((await privacy()).profileVisibility,'public');
    await end(id);
  });
  await step('R2a REPRO: record failure follows data deletion; status lookup absent despite committed profile erasure',async()=>{
    const id=await fresh(),key=op();
    await admin.query("UPDATE rora SET name='Synthetic display' WHERE id=1; UPDATE user_profiles SET bio='[sweep-test] synthetic bio' WHERE user_id=1");
    const faulty={...db,rpc:(name,args)=>name==='parent_link_record_v1'?Promise.resolve({data:null,error:{code:'fixture_outage'}}):db.rpc(name,args)};
    await rejects(ctl.deleteData(req(2,{key,params:{linkId:id},body:{scopes:['profile_text'],confirm:true}}),{db:faulty,notify}),'parent_link_unavailable',503);
    assert.equal((await admin.query('SELECT name FROM rora WHERE id=1')).rows[0].name,'sweep_teen');
    assert.equal((await admin.query('SELECT bio FROM user_profiles WHERE user_id=1')).rows[0].bio,null);
    assert.equal(await link.readOperation({userId:2,operationId:key},{db}),null);
    await end(id);
  });
  await step('R2b REPRO: link ends after authority read, then former parent erases profile before rejected record',async()=>{
    const id=await fresh(),key=op();
    await admin.query("UPDATE rora SET name='Synthetic private name' WHERE id=1; UPDATE user_profiles SET bio='[sweep-test] retained bio' WHERE user_id=1");
    let ended=false;
    const racing={...db,from(table){const q=db.from(table);if(table==='rora'){
      const update=q.update,then=q.then;let writing=false;
      q.update=(...a)=>{writing=true;return update(...a);};
      q.then=async(resolve,reject)=>{if(writing&&!ended){ended=true;await end(id);}return then(resolve,reject);};
    }return q;}};
    await rejects(ctl.deleteData(req(2,{key,params:{linkId:id},body:{scopes:['profile_text'],confirm:true}}),{db:racing,notify}),'parent_link_not_active',409);
    assert.equal(ended,true);
    assert.equal((await admin.query('SELECT bio FROM user_profiles WHERE user_id=1')).rows[0].bio,null);
    assert.equal(await link.readOperation({userId:2,operationId:key},{db}),null);
  });
  await step('R4 REPRO: a known reached limit becomes unrestricted when usage refresh fails',async()=>{
    const id=await fresh();
    await ctl.writeControls(req(2,{key:op(),params:{linkId:id},body:{revision:0,confirm:true,dailyLimitMinutes:15}}),{db,applyLocks,notify});
    await admin.query(`INSERT INTO account_usage_days(user_id,usage_day,time_zone,seconds,gap,last_beat_at) VALUES (1,(now() AT TIME ZONE 'America/Chicago')::date,'America/Chicago',1000,false,now())`);
    gate.resetTimeLimitCache();const now=new Date();
    const first=await gate.timeLimitRefusal(req(1,{route:'/feed',method:'GET'}),1,{db,now});
    assert.equal(first.code,'parent_time_limit_reached');
    const faulty={...db,from(table){if(table==='account_usage_days'){const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>Promise.resolve({data:null,error:{code:'fixture_outage'}})};return q;}return db.from(table);}};
    const second=await gate.timeLimitRefusal(req(1,{route:'/feed',method:'GET'}),1,{db:faulty,now:new Date(+now+16000)});
    assert.equal(second,null);
    await end(id);
  });
  await step('R1d REPRO: parent account purge cascades link/controls away without restoring loosened profile',async()=>{
    const id=await fresh();
    await write(id,0,{'privacy.profileVisibility':'public'});
    await admin.query('DELETE FROM rora WHERE id=2');
    assert.equal((await admin.query('SELECT count(*)::int n FROM parent_links WHERE id=$1',[id])).rows[0].n,0);
    assert.equal((await admin.query('SELECT count(*)::int n FROM parent_link_controls WHERE link_id=$1',[id])).rows[0].n,0);
    assert.equal((await privacy()).profileVisibility,'public');
  });
} finally {
  for (const c of [admin,runtime]) await c.end().catch(()=>{});
  box.stop();
}
process.stdout.write(`${checks.filter(c=>c.ok).length} checks passed, ${failures} failed (REPRO means the defect is present)\n`);
process.exitCode=failures?1:0;
