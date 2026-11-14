// Proof for release 2.2.18a migration 54 (connector_avatar) on a disposable copy of the LIVE schema (the 12 Nov
// schema-only dump, the data plane's image, the real media-safety functions and triggers). Never touches production.
//   node docs/reports/release-2218a-2026-11-14/sql/migration-54.pgproof.mjs . <schema-dump.sql>   (the dump is not committed)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const [wt, dump] = process.argv.slice(2);
const backend = path.join(wt, 'backend-logic');
const pg = createRequire(path.join(backend, 'package.json'))('pg');
const { startDisposablePostgres } = await import(pathToFileURL(path.join(backend, 'tests/helpers/disposablePostgres.mjs')).href);
const sql = (n) => fs.readFileSync(path.join(backend, 'scripts/sql', n), 'utf8');
const BASE = 'PLATFORM_SWEEP_2026-11-14_54_connector_avatar_admission';
const box = await startDisposablePostgres('m54', { dataTmpfsMb: 768 });
const psql = (text, vars = {}) => { const a = ['exec', '-i', box.name, 'psql', '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-v', 'ON_ERROR_STOP=1']; for (const [k, v] of Object.entries(vars)) a.push('-v', `${k}=${v}`); a.push('-f', '-'); const r = spawnSync('docker', a, { input: text, maxBuffer: 1 << 26 }); return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` }; };
const q = async (text) => { const c = new pg.Client({ connectionString: box.connectionString }); await c.connect(); try { return (await c.query(text)).rows; } finally { await c.end(); } };
let failures = 0;
async function step(name, fn) { try { await fn(); console.log(`PASS ${name}`); } catch (e) { failures += 1; console.log(`FAIL ${name}\n     ${String(e.message).slice(0, 600)}`); } }
const must = (c, m) => { if (!c) throw new Error(m); };
try {
  await step('the live schema restores', async () => {
    must(psql(`DO $$ DECLARE r text; BEGIN FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','rora_media_worker','rora_audit_ro','supabase_storage_admin'] LOOP IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('CREATE ROLE %I NOLOGIN', r); END IF; END LOOP; ALTER ROLE service_role BYPASSRLS; END $$;
      CREATE SCHEMA IF NOT EXISTS extensions; CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions; CREATE EXTENSION IF NOT EXISTS vector SCHEMA public; CREATE SCHEMA IF NOT EXISTS auth;
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'select null::uuid'; CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql AS 'select null::text'; CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS 'select null::jsonb';
      DROP SCHEMA public CASCADE;`).ok, 'prelude');
    spawnSync('docker', ['exec', '-i', box.name, 'psql', '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-f', '-'], { input: fs.readFileSync(dump), maxBuffer: 1 << 26 });
    must((await q(`SELECT to_regclass('public.user_connectors') IS NOT NULL a, to_regprocedure('public.media_safety_install_slot_v1(media_admissions)') IS NOT NULL b`))[0].a, 'schema');
  });
  await step('fixtures: an account with a Discord connector row, another with a Spotify one (triggers off)', async () => {
    must(psql(`SET session_replication_role = replica;
      INSERT INTO public.rora (id, username, name, password, email) VALUES (501, 'p501', 'P', 'x', 'p501@example.test'), (502, 'p502', 'P', 'x', 'p502@example.test');
      INSERT INTO public.user_connectors (id, user_id, connector_type, connector_key, status, metadata) VALUES
        (71, 501, 'social', 'discord', 'linked', '{"identity":{"externalId":"1","avatarHash":"${'a'.repeat(32)}"}}'),
        (72, 502, 'spotify', 'spotify', 'linked', '{}');`).ok, 'fixtures');
  });
  await step('forward applies (the live-definition fingerprints match)', async () => {
    const r = psql(sql(`${BASE}.sql`)); must(r.ok, r.out);
  });
  await step('verify passes', async () => {
    const r = psql(sql(`${BASE}.verify.sql`)); must(r.ok && /migration_54_verify_ok/.test(r.out), r.out);
  });
  await step('a connector_avatar admission is a slot subject: a target is required, and only the owner\'s own Discord row', async () => {
    const ins = (subject, owner, target) => psql(`INSERT INTO public.media_admissions (subject_type, subject_id, revision, owner_user_id, state, required_capabilities, objects, pending_target)
      VALUES ('connector_avatar', '${subject}', md5(random()::text) || md5(random()::text), ${owner}, 'checking', '{suitability.image}',
      '[{"objectId":"00000000-0000-4000-8000-000000000001","bucket":"rora-media","objectKey":"users/501/connectors/discord/a.png","sha256":"${'b'.repeat(64)}","mime":"image/png","class":"image","bytes":100}]', ${target});`);
    const good = `'{"table":"user_connectors","key":{"id":71},"path":["identity","avatarMedia"],"value":{"url":"/media/owned/00000000-0000-4000-8000-000000000001","avatarHash":"${'a'.repeat(32)}"}}'`;
    must(!ins('71:avatarMedia', 501, 'NULL').ok, 'no target accepted');
    must(!ins('71:avatarMedia', 502, good).ok, 'another owner accepted');
    must(!ins('72:avatarMedia', 502, good.replace('"id":71', '"id":72')).ok, 'a non-Discord connector accepted');
    must(!ins('71:displayName', 501, good.replace('"avatarMedia"]', '"displayName"]')).ok, 'another path accepted');
    const ok = ins('71:avatarMedia', 501, good); must(ok.ok, ok.out);
    const rows = await q(`SELECT state, origin FROM public.media_admissions WHERE subject_type = 'connector_avatar'`);
    must(rows.length === 1 && rows[0].state === 'checking', JSON.stringify(rows));
    const jobs = await q(`SELECT count(*)::int n FROM public.moderation_media_jobs WHERE subject_type = 'connector_avatar' AND status = 'pending'`);
    must(jobs[0].n === 1, 'job not queued');
  });
  await step('the installer writes metadata.identity.avatarMedia on that row and keeps the rest', async () => {
    const r = psql(`SET rora.media_safety_writer = 'release'; SELECT public.media_safety_install_slot_v1(a) FROM public.media_admissions a WHERE subject_type = 'connector_avatar';`);
    must(r.ok, r.out);
    const row = (await q(`SELECT metadata FROM public.user_connectors WHERE id = 71`))[0].metadata;
    must(row.identity.externalId === '1' && row.identity.avatarMedia.url === '/media/owned/00000000-0000-4000-8000-000000000001' && row.identity.avatarMedia.avatarHash === 'a'.repeat(32), JSON.stringify(row));
  });
  await step('the installed picture is served by the Linked accounts setting: owner always; others only when it allows', async () => {
    must(psql(`SET session_replication_role = replica;
      INSERT INTO public.owned_media_objects (id, bucket, object_key, owner_user_id, audience, provenance)
        VALUES ('00000000-0000-4000-8000-000000000001', 'rora-media', 'users/501/connectors/discord/a.png', 501, 'profile', 'upload');
      UPDATE public.owned_media_objects SET created_at = now() - interval '2 hours' WHERE id = '00000000-0000-4000-8000-000000000001';
      INSERT INTO public.user_profiles (user_id) VALUES (501) ON CONFLICT DO NOTHING;
      INSERT INTO public.rora_main_settings (user_id, settings) VALUES (501, '{"privacy":{"linkedAccountsVisibility":"self","profileVisibility":"public"}}')
        ON CONFLICT (user_id) DO UPDATE SET settings = excluded.settings;`).ok, 'serving fixtures');
    const served = async (viewer) => (await q(`SELECT count(*)::int n FROM public.authorize_owned_media_v4('00000000-0000-4000-8000-000000000001', ${viewer})`))[0].n;
    must(await served(501) === 1, 'owner refused');
    must(await served(502) === 0, 'served to another person while Linked accounts is only me');
    must(await served('NULL') === 0, 'served anonymously while Linked accounts is only me');
    must(psql(`SET session_replication_role = replica; UPDATE public.rora_main_settings SET settings = '{"privacy":{"linkedAccountsVisibility":"public","profileVisibility":"public"}}' WHERE user_id = 501;`).ok, 'set public');
    must(await served(502) === 1 && await served('NULL') === 1, 'not served under public');
    must(psql(`SET session_replication_role = replica; UPDATE public.user_connectors SET status = 'revoked' WHERE id = 71;`).ok, 'revoke');
    must(await served(502) === 0, 'served after the connector was revoked');
    must(psql(`SET session_replication_role = replica; UPDATE public.user_connectors SET status = 'linked' WHERE id = 71;`).ok, 'relink');
  });
  await step('every other subject still behaves as before (a Verse profile target is still checked as one)', async () => {
    must((await q(`SELECT public.media_safety_slot_target_check_v1('verse_profile', '9:pfp', '{"table":"verse_sub_accounts","key":{"id":9},"path":["pfp"],"value":"x"}', 501) AS r`))[0].r === 'slot_target_invalid', 'verse_profile check changed');
    must((await q(`SELECT public.media_safety_slot_target_check_v1('user_profile', '501:avatarMedia', '{"table":"user_connectors","key":{"id":71},"path":["identity","avatarMedia"],"value":{"url":"x"}}', 501) AS r`))[0].r === 'slot_target_invalid', 'user_profile may target connectors');
  });
  await step('rollback restores the live definitions byte for byte; the recorded admission stays as history', async () => {
    const r = psql(sql(`${BASE}.rollback.sql`)); must(r.ok, r.out);
    const fp = await q(`SELECT p.proname, md5(pg_get_functiondef(p.oid)) h FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'
      AND p.proname IN ('media_safety_slot_target_check_v1','media_safety_install_slot_v1','media_safety_admission_write_guard_v1','authorize_owned_media_v4') ORDER BY 1`);
    must(JSON.stringify(fp.map((x) => x.h)) === JSON.stringify(['0f1a1d8cc0bf1190472b7b4988d2e0ab', '48e02fa463eacf1b54258b3112ddc2e7', '1c3accc8f0f3e7e1c887bf2ad38d676b', 'bcc3b53275dd4b2348bbb5e4c7f4836c']), JSON.stringify(fp));
    must((await q(`SELECT count(*)::int n FROM public.media_admissions WHERE subject_type = 'connector_avatar'`))[0].n === 1, 'history lost');
  });
  await step('re-apply after rollback, and verify again', async () => {
    const r = psql(sql(`${BASE}.sql`)); must(r.ok, r.out);
    must(/migration_54_verify_ok/.test(psql(sql(`${BASE}.verify.sql`)).out), 'verify');
  });
} finally { box.stop(); }
console.log(`\n${failures ? 'FAILED' : 'OK'} migration 54 proof`);
process.exit(failures ? 1 : 0);
