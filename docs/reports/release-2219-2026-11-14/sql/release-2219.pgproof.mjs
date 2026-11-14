// Proof for release 2.2.19 on a disposable copy of the LIVE schema (schema-only dump taken read-only on 14 Nov 2026,
// after migrations 53 and 54; the data plane's image; the real functions and triggers). Never touches production.
//   migration 55 (learning for every account), the U1 tracker write it unblocks, and item 16's picture serving.
//   node docs/reports/release-2219-2026-11-14/sql/release-2219.pgproof.mjs <worktree> <schema-dump.sql>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const [wt, dump] = process.argv.slice(2);
if (!wt || !dump || !fs.existsSync(dump)) throw new Error('usage: release-2219.pgproof.mjs <worktree> <schema-dump.sql>');
const backend = path.join(wt, 'backend-logic');
const pg = createRequire(path.join(backend, 'package.json'))('pg');
const { startDisposablePostgres } = await import(pathToFileURL(path.join(backend, 'tests/helpers/disposablePostgres.mjs')).href);
const sql = (n) => fs.readFileSync(path.join(backend, 'scripts/sql', n), 'utf8');
const M55 = 'PLATFORM_SWEEP_2026-11-14_55_learning_for_every_account';
const M56 = 'PLATFORM_SWEEP_2026-11-14_56_learning_off_keeps_cooccurrence_on';
const LIVE_MD5 = { guard_age_settings_v1: '1a77f1917af0141e5371d2247b1ee41c', guard_optional_learning_v1: 'c9b0917244c2f79259b84770265560b1', protective_settings_v1: 'dd8fa36355d80afa76eda6081d2b0207' };
const box = await startDisposablePostgres('r2219', { dataTmpfsMb: 768 });
const psql = (text, vars = {}) => {
  const a = ['exec', '-i', box.name, 'psql', '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-v', 'ON_ERROR_STOP=1'];
  for (const [k, v] of Object.entries(vars)) a.push('-v', `${k}=${v}`);
  a.push('-f', '-');
  const r = spawnSync('docker', a, { input: text, maxBuffer: 1 << 26 });
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
};
const q = async (text) => { const c = new pg.Client({ connectionString: box.connectionString }); await c.connect(); try { return (await c.query(text)).rows; } finally { await c.end(); } };
let failures = 0;
async function step(name, fn) { try { await fn(); console.log(`PASS ${name}`); } catch (e) { failures += 1; console.log(`FAIL ${name}\n     ${String(e.message).slice(0, 900)}`); } }
const must = (c, m) => { if (!c) throw new Error(m); };
const OFF = `{"privacy":{"profileVisibility":"friends","linkedAccountsVisibility":"self","directMessagePolicy":"friends","friendRequestPolicy":"friends_of_friends"},"verseSystem":{"data":{"allowPersonalization":false,"allowTasteLearning":false,"allowCooccurrenceLearning":false}}}`;
const learning = async (id) => (await q(`SELECT settings #> '{verseSystem,data}' d FROM public.rora_main_settings WHERE user_id = ${id}`))[0]?.d ?? null;
const fps = async () => Object.fromEntries((await q(`SELECT p.proname, md5(pg_get_functiondef(p.oid)) h FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname IN ('guard_age_settings_v1','guard_optional_learning_v1','protective_settings_v1')`)).map((r) => [r.proname, r.h]));
const put = async (persona) => (await q(`SELECT count(*)::int n FROM public.verse_tracker_snapshot_put(${persona}, 'aesthetics', 3, 'test.r5', 'forming', '{"status":"forming"}'::jsonb, NULL, NULL)`))[0].n;

try {
  await step('the live schema restores into the data plane image', async () => {
    must(psql(`DO $$ DECLARE r text; BEGIN FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','rora_media_worker','rora_audit_ro','supabase_storage_admin'] LOOP IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('CREATE ROLE %I NOLOGIN', r); END IF; END LOOP; ALTER ROLE service_role BYPASSRLS; END $$;
      CREATE SCHEMA IF NOT EXISTS extensions; CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions; CREATE EXTENSION IF NOT EXISTS vector SCHEMA public; CREATE SCHEMA IF NOT EXISTS auth;
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'select null::uuid'; CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql AS 'select null::text'; CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS 'select null::jsonb';
      DROP SCHEMA public CASCADE;`).ok, 'prelude');
    spawnSync('docker', ['exec', '-i', box.name, 'psql', '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-f', '-'], { input: fs.readFileSync(dump), maxBuffer: 1 << 26 });
    must((await q(`SELECT to_regprocedure('public.guard_age_settings_v1()') IS NOT NULL a, to_regclass('public.verse_persona_presence') IS NOT NULL b`))[0].a, 'schema');
    const live = await fps();
    must(JSON.stringify(live) === JSON.stringify(Object.fromEntries(Object.keys(live).sort().map((k) => [k, live[k]]))) && Object.entries(LIVE_MD5).every(([k, v]) => live[k] === v), `the restored definitions are not the live ones: ${JSON.stringify(live)}`);
  });

  await step('fixtures: guard-written offs (13 Sep), a chosen off, a parent link, a later cleanup, adults (triggers off)', async () => {
    const fx = psql(`SET session_replication_role = replica;
      INSERT INTO public.rora (id, username, name, password, email, is_minor, age_band) VALUES
        (601,'p601','P','x','p601@example.test', true, '16_17'), (602,'p602','P','x','p602@example.test', NULL, NULL), (603,'p603','P','x','p603@example.test', false, '25_34'),
        (604,'p604','P','x','p604@example.test', true, '16_17'), (605,'p605','P','x','p605@example.test', false, '25_34'), (606,'p606','P','x','p606@example.test', true, '16_17'),
        (607,'p607','P','x','p607@example.test', true, '16_17'), (608,'p608','P','x','p608@example.test', true, '16_17'), (609,'p609','P','x','p609@example.test', false, '25_34');
      INSERT INTO public.rora_main_settings (user_id, settings, updated_at) VALUES
        (601,'${OFF}',now()), (602,'${OFF}',now()), (603,'${OFF}',now()), (604,'${OFF}',now()), (606,'${OFF}',now()), (607,'${OFF}',now()),
        (605,'{"privacy":{"linkedAccountsVisibility":"self"}}',now());
      INSERT INTO public.learning_cleanup_state (user_id, erased_before, pending, requested_at, completed_at) VALUES
        (601,'2026-09-13 00:42:00+00',false,'2026-09-13 00:42:00+00','2026-09-13 00:42:30+00'),
        (602,'2026-09-13 00:43:00+00',false,'2026-09-13 00:43:00+00','2026-09-13 00:43:30+00'),
        (603,'2026-09-13 00:44:00+00',false,'2026-09-13 00:44:00+00','2026-09-13 00:44:30+00'),
        (604,'2026-09-13 00:45:00+00',false,'2026-09-13 00:45:00+00','2026-09-13 00:45:30+00'),
        (606,'2026-09-13 00:46:00+00',false,'2026-09-13 00:46:00+00','2026-09-13 00:46:30+00'),
        (607,'2026-10-01 10:00:00+00',false,'2026-10-01 10:00:00+00','2026-10-01 10:00:30+00');
      INSERT INTO public.privacy_choices (user_id, path, value, source) VALUES (604, 'verseSystem.data.allowTasteLearning', 'false', 'settings_explicit_v1');
      INSERT INTO public.parent_link_controls (link_id, teen_user_id, settings_locks, restore_on_end, revision, updated_at) VALUES (gen_random_uuid(), 606, '{}', '[]', 1, now());
      INSERT INTO public.verse_sub_accounts (id, user_id, versetype) VALUES (6010, 601, 'aesthetics'), (6090, 609, 'aesthetics');`);
    must(fx.ok, fx.out);
  });

  await step('U1 reproduced: the learning guard drops a minor-mode persona\'s first tracker write without an error', async () => {
    must(await put(6010) === 0, 'the write was not dropped before migration 55');
    must((await q(`SELECT count(*)::int n FROM public.verse_tracker_snapshots WHERE subaccount_id = 6010`))[0].n === 0, 'a row exists');
    must(await put(6090) === 1, 'an adult persona with no settings row could not write');
  });

  await step('a wrong expected count fails closed and changes nothing', async () => {
    const r = psql(sql(`${M55}.sql`), { expected: 2 });
    must(!r.ok && /m55_unexpected_rows: 3 \(expected 2\)/.test(r.out), r.out);
    must(JSON.stringify(await fps()) === JSON.stringify(await fps()) && (await fps()).guard_age_settings_v1 === LIVE_MD5.guard_age_settings_v1, 'a definition changed');
    must((await learning(601)).allowTasteLearning === false, 'a row changed');
  });

  await step('forward: exactly the three guard-written offs go to the default; the chosen, parent and later offs stay', async () => {
    const r = psql(sql(`${M55}.sql`), { expected: 3 });
    must(r.ok && /m55: 3 account\(s\) to the default, 3 account\(s\) keep an off/.test(r.out) && /m55_ok: 3 account/.test(r.out), r.out);
    for (const id of [601, 602, 603]) must(JSON.stringify(await learning(id)) === '{}', `${id}: ${JSON.stringify(await learning(id))}`);
    for (const id of [604, 606, 607]) must((await learning(id)).allowTasteLearning === false, `${id} changed`);
    const allowed = await q(`SELECT id, public.account_learning_allowed(id, NULL) a FROM public.rora WHERE id IN (601,602,603,604) ORDER BY id`);
    must(allowed.map((x) => x.a).join() === 'true,true,true,false', JSON.stringify(allowed));
    must((await q(`SELECT count(*)::int n FROM public.learning_cleanup_state WHERE pending`))[0].n === 0, 'a cleanup was queued');
  });

  await step('verify passes', async () => {
    const r = psql(sql(`${M55}.verify.sql`)); must(r.ok && /migration_55_verify_ok/.test(r.out), r.out);
  });

  await step('U1 fixed at the database: the same persona\'s tracker write now lands', async () => {
    must(await put(6010) === 1, 'still dropped');
  });

  await step('the guard: learning saves at every age without a recorded choice; minor mode keeps its privacy defaults', async () => {
    must(psql(`UPDATE public.rora_main_settings SET settings = jsonb_set(settings, '{verseSystem}', '{"data":{"allowPersonalization":true,"allowTasteLearning":true,"allowCooccurrenceLearning":true}}') WHERE user_id = 601;`).ok, 'a minor-mode save of learning on was refused');
    must((await learning(601)).allowTasteLearning === true, 'written back');
    must(psql(`INSERT INTO public.rora_main_settings (user_id, settings, updated_at) VALUES (608, '{"privacy":{"profileVisibility":"public"},"verseSystem":{"data":{"allowTasteLearning":true}}}', now());`).ok, 'insert');
    const doc = (await q(`SELECT settings FROM public.rora_main_settings WHERE user_id = 608`))[0].settings;
    must(doc.privacy.profileVisibility === 'friends' && doc.privacy.linkedAccountsVisibility === 'self' && doc.verseSystem.data.allowTasteLearning === true
      && doc.verseSystem.data.allowPersonalization === undefined, JSON.stringify(doc));
    must(!psql(`UPDATE public.rora_main_settings SET settings = jsonb_set(settings, '{privacy,profileVisibility}', '"public"') WHERE user_id = 608;`).ok, 'a wider profile without a choice was accepted');
  });

  await step('no settings row means the defaults (learning on) for the optional-learning guard too; a stored off still refuses', async () => {
    must(psql(`CREATE TABLE public.zz_learning_probe (user_id bigint, created_at timestamptz DEFAULT now());
      CREATE TRIGGER g BEFORE INSERT ON public.zz_learning_probe FOR EACH ROW EXECUTE FUNCTION public.guard_optional_learning_v1();
      INSERT INTO public.zz_learning_probe (user_id) VALUES (609);`).ok, 'no settings row refused');
    must(!psql(`INSERT INTO public.zz_learning_probe (user_id) VALUES (604);`).ok, 'an account whose taste learning is off was accepted');
    must(psql(`DROP TABLE public.zz_learning_probe;`).ok, 'cleanup');
  });

  await step('rollback restores the live definitions byte for byte and the 13 Sep regime for minor mode', async () => {
    const r = psql(sql(`${M55}.rollback.sql`)); must(r.ok && /m55_rollback_ok/.test(r.out), r.out);
    const live = await fps();
    must(Object.entries(LIVE_MD5).every(([k, v]) => live[k] === v), JSON.stringify(live));
    for (const id of [601, 602, 606, 607, 608]) must((await learning(id)).allowTasteLearning === false, `${id} not back to off`);
    must(JSON.stringify(await learning(603)) === '{}', 'an adult was changed');
    must((await q(`SELECT count(*)::int n FROM public.learning_cleanup_state WHERE pending AND user_id IN (601,602,608)`))[0].n === 3, 'the old rules\' cleanup was not queued');
  });

  // ── Migration 56: learning off keeps what was learned; co-occurrence for everyone ───────────────────────────────
  const pending = async (id) => (await q(`SELECT count(*)::int n FROM public.learning_cleanup_state WHERE user_id = ${id} AND pending`))[0].n;
  await step('m56 fixtures: four adults with Verse Hub activity: learning on, on, co-occurrence off, taste learning off', async () => {
    const fx = psql(`SET session_replication_role = replica;
      INSERT INTO public.rora (id, username, name, password, email, is_minor, age_band) VALUES
        (610,'p610','P','x','p610@example.test', false, '25_34'), (611,'p611','P','x','p611@example.test', false, '25_34'),
        (612,'p612','P','x','p612@example.test', false, '25_34'), (613,'p613','P','x','p613@example.test', false, '25_34');
      INSERT INTO public.rora_main_settings (user_id, settings, updated_at) VALUES
        (610,'{"privacy":{"linkedAccountsVisibility":"self"}}',now()), (611,'{"privacy":{"linkedAccountsVisibility":"self"}}',now()),
        (612,'{"privacy":{"linkedAccountsVisibility":"self"},"verseSystem":{"data":{"allowCooccurrenceLearning":false}}}',now()),
        (613,'{"privacy":{"linkedAccountsVisibility":"self"},"verseSystem":{"data":{"allowTasteLearning":false}}}',now());
      INSERT INTO public.verse_hub_events (user_id, verse_key, event_type, surface, context, created_at) VALUES
        (610,'aesthetics','enter','hub','{}',now()-interval '2 days'), (610,'tech','enter','hub','{}',now()-interval '2 days'),
        (610,'aesthetics','like','hub','{}',now()-interval '2 days'), (610,'tech','like','hub','{}',now()-interval '2 days'),
        (611,'aesthetics','enter','hub','{}',now()-interval '1 day'), (611,'tech','enter','hub','{}',now()-interval '1 day'),
        (611,'aesthetics','like','hub','{}',now()-interval '1 day'), (611,'tech','like','hub','{}',now()-interval '1 day'), (611,'tech','unlike','hub','{}',now()-interval '1 hour'),
        (612,'aesthetics','enter','hub','{}',now()-interval '1 day'), (612,'tech','enter','hub','{}',now()-interval '1 day'),
        (613,'aesthetics','enter','hub','{}',now()-interval '1 day'), (613,'tech','enter','hub','{}',now()-interval '1 day'),
        (610,'anime','enter','hub','{}',now()-interval '40 days');`);
    must(fx.ok, fx.out);
  });

  await step('before m56: a switch turned off queues the Verse Hub cleanup (the data would be deleted)', async () => {
    must(psql(`UPDATE public.rora_main_settings SET settings = jsonb_set(settings, '{verseSystem}', '{"data":{"allowPersonalization":false}}') WHERE user_id = 610;`).ok, 'update');
    must(await pending(610) === 1, 'not queued');
    must(psql(`SET session_replication_role = replica; DELETE FROM public.learning_cleanup_state WHERE user_id = 610;
      UPDATE public.rora_main_settings SET settings = '{"privacy":{"linkedAccountsVisibility":"self"}}' WHERE user_id = 610;`).ok, 'reset fixture');
  });

  await step('m56 forward and verify apply', async () => {
    const r = psql(sql(`${M56}.sql`)); must(r.ok && /m56_ok/.test(r.out), r.out);
    const v = psql(sql(`${M56}.verify.sql`)); must(v.ok && /migration_56_verify_ok/.test(v.out), v.out);
  });

  await step('m56: a switch turned off queues nothing: the data stays (unused, as the learning guards already stop new writes)', async () => {
    must(psql(`UPDATE public.rora_main_settings SET settings = jsonb_set(settings, '{verseSystem}', '{"data":{"allowPersonalization":false}}') WHERE user_id = 610;`).ok, 'update');
    must(await pending(610) === 0, 'queued');
    must((await q(`SELECT public.account_learning_allowed(610, NULL) a`))[0].a === false, 'learning still allowed while off');
    must(psql(`SET session_replication_role = replica; UPDATE public.rora_main_settings SET settings = '{"privacy":{"linkedAccountsVisibility":"self"}}' WHERE user_id = 610;`).ok, 'back on');
  });

  await step('m56: co-occurrence counts only people whose learning and co-occurrence are on; an unlike ends a like; old events fall out', async () => {
    const rows = await q(`SELECT verse_key_a, verse_key_b, co_enter, co_join, co_like FROM public.verse_pair_stats_window_v1(30) ORDER BY 1, 2`);
    must(JSON.stringify(rows) === JSON.stringify([{ verse_key_a: 'aesthetics', verse_key_b: 'tech', co_enter: 2, co_join: 0, co_like: 1 }]), JSON.stringify(rows));
    must((await q(`SELECT has_function_privilege('anon', 'public.verse_pair_stats_window_v1(integer)', 'EXECUTE') a, has_function_privilege('service_role', 'public.verse_pair_stats_window_v1(integer)', 'EXECUTE') s`))
      .every((r) => r.a === false && r.s === true), 'grants');
  });

  await step('m56 rollback restores the live trigger function byte for byte and removes the co-occurrence function', async () => {
    const r = psql(sql(`${M56}.rollback.sql`)); must(r.ok && /m56_rollback_ok/.test(r.out), r.out);
    must((await q(`SELECT md5(pg_get_functiondef('public.queue_learning_cleanup_v1'::regproc)) h`))[0].h === 'f526422ac15d2e9fa54185cc493d124b', 'not live');
    must((await q(`SELECT to_regprocedure('public.verse_pair_stats_window_v1(integer)') IS NULL g`))[0].g, 'function left');
    must(psql(`UPDATE public.rora_main_settings SET settings = jsonb_set(settings, '{verseSystem}', '{"data":{"allowPersonalization":false}}') WHERE user_id = 611;`).ok, 'update');
    must(await pending(611) === 1, 'the old rule did not queue');
  });

  // ── Item 16: the Discord picture on another person's view ──────────────────────────────────────────────────────────
  const PIC = '00000000-0000-4000-8000-000000000081';
  const INTERNAL = 'http://rora-tail-gateway.railway.internal:8080/storage/v1/object/public/rora-media/users/701/connectors/discord/a.png';
  const ALIAS = 'https://api.rorasocial.com/media/v1/o/ref81';
  const served = async (viewer) => (await q(`SELECT count(*)::int n FROM public.authorize_owned_media_v4('${PIC}', ${viewer})`))[0].n;
  const setPicture = (url) => psql(`SET session_replication_role = replica; UPDATE public.user_connectors SET metadata = jsonb_set(metadata, '{identity,avatarMedia,url}', to_jsonb('${url}'::text)) WHERE id = 81;`);
  const setPrivacy = (linked, profile = 'public') => psql(`SET session_replication_role = replica; UPDATE public.rora_main_settings SET settings = '{"privacy":{"linkedAccountsVisibility":"${linked}","profileVisibility":"${profile}"}}' WHERE user_id = 701;`);

  await step('item 16 fixtures: an owner with a public Discord, a friend, a stranger; the picture staged as the upload stages it', async () => {
    const fx = psql(`SET session_replication_role = replica;
      INSERT INTO public.rora (id, username, name, password, email, is_minor, age_band) VALUES
        (701,'p701','P','x','p701@example.test', false, '25_34'), (702,'p702','P','x','p702@example.test', false, '25_34'), (703,'p703','P','x','p703@example.test', false, '25_34');
      INSERT INTO public.friends (id, user_id, friend_id) VALUES (9001, 701, 702), (9002, 702, 701);
      INSERT INTO public.user_profiles (user_id) VALUES (701) ON CONFLICT DO NOTHING;
      INSERT INTO public.rora_main_settings (user_id, settings, updated_at) VALUES (701, '{"privacy":{"linkedAccountsVisibility":"public","profileVisibility":"public"}}', now());
      INSERT INTO public.media_trusted_origins (origin, api_origin, storage_origin) VALUES ('https://api.rorasocial.com', true, false);
      INSERT INTO public.owned_media_objects (id, bucket, object_key, owner_user_id, audience, provenance, legacy_urls, created_at)
        VALUES ('${PIC}', 'rora-media', 'users/701/connectors/discord/a.png', 701, 'profile', 'upload', ARRAY['${ALIAS}'], now() - interval '2 hours');
      INSERT INTO public.media_upload_stages (request_key, object_id, bucket, object_key, owner_user_id, authority, intended_use, intended_audience, sha256, size_bytes, mime_type, status)
        VALUES ('rk81', '${PIC}', 'rora-media', 'users/701/connectors/discord/a.png', 701, 'owned', 'profile', 'profile', repeat('c', 64), 100, 'image/png', 'stored');
      INSERT INTO public.user_connectors (id, user_id, connector_type, connector_key, status, metadata) VALUES (81, 701, 'social', 'discord', 'linked',
        jsonb_build_object('identity', jsonb_build_object('externalId', '1', 'avatarHash', repeat('a', 32), 'avatarMedia', jsonb_build_object('url', '${INTERNAL}', 'avatarHash', repeat('a', 32)))));`);
    must(fx.ok, fx.out);
  });

  await step('item 16 reproduced: the value 2.2.18a stored (an internal storage URL) binds to nothing, so nobody is served, the owner included', async () => {
    must((await q(`SELECT public.media_value_references_v1(metadata #> '{identity,avatarMedia}', o) r FROM public.user_connectors c, public.owned_media_objects o WHERE c.id = 81 AND o.id = '${PIC}'`))[0].r === false, 'the internal URL was bound');
    must(await served(702) === 0 && await served(703) === 0 && await served(701) === 0, 'served');
  });

  await step('item 16 fixed: the upload\'s own gateway alias binds; Public, Friends and Only me each serve exactly their audience', async () => {
    must(setPicture(ALIAS).ok, 'set alias');
    must((await q(`SELECT public.media_value_references_v1(metadata #> '{identity,avatarMedia}', o) r FROM public.user_connectors c, public.owned_media_objects o WHERE c.id = 81 AND o.id = '${PIC}'`))[0].r === true, 'the alias was not bound');
    const matrix = async () => [await served(701), await served(702), await served(703), await served('NULL')].join();
    must(await matrix() === '1,1,1,1', `public: ${await matrix()}`);
    must(setPrivacy('friends').ok, 'friends'); must(await matrix() === '1,1,0,0', `friends: ${await matrix()}`);
    must(setPrivacy('self').ok, 'self'); must(await matrix() === '1,0,0,0', `only me: ${await matrix()}`);
    must(setPrivacy('public', 'friends').ok, 'friends profile'); must(await matrix() === '1,1,0,0', `public links on a friends-only profile: ${await matrix()}`);
  });
} finally { box.stop(); }
console.log(`\n${failures ? 'FAILED' : 'OK'} release 2.2.19 database proof`);
process.exit(failures ? 1 : 0);
