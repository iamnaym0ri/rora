// Proof for release 2.2.18 grant step P15 (verse-profile-rerun.sql), on a disposable copy of the LIVE schema: the
// schema-only dump of public+storage taken read-only on 12 Nov (release 2.2.17 kit, diag/schema-public-storage.sql;
// not committed), restored into the data plane's own image, so the real media-safety triggers decide (write guard,
// supersede, job queue, slot target check). Fixture rows are inserted with triggers off; the re-run itself runs with
// them on, exactly as in production. Never touches production.
//   node docs/reports/release-2218-2026-11-13/sql/verse-profile-rerun.pgproof.mjs <schema-dump.sql>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const backend = path.join(root, 'backend-logic');
const pg = createRequire(path.join(backend, 'package.json'))('pg');
const { startDisposablePostgres } = await import(pathToFileURL(path.join(backend, 'tests/helpers/disposablePostgres.mjs')).href);
const dump = process.argv[2];
if (!dump || !fs.existsSync(dump)) throw new Error('usage: verse-profile-rerun.pgproof.mjs <schema-dump.sql>');
const RERUN = path.join(here, 'verse-profile-rerun.sql');

const box = await startDisposablePostgres('p15-rerun', { dataTmpfsMb: 768 });
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${String(e.message).split('\n').slice(0, 4).join('\n     ')}\n`); }
}
const must = (cond, msg) => { if (!cond) throw new Error(msg); };
// The file goes in on stdin (the container's /tmp is a tmpfs `docker cp` cannot write into).
const psqlFile = (file, vars = {}) => {
  const args = ['exec', '-i', box.name, 'psql', '-U', 'postgres', '-d', 'postgres', '-X', '-q'];
  for (const [k, v] of Object.entries(vars)) args.push('-v', `${k}=${v}`);
  args.push('-f', '-');
  // NOTICEs (the step's own receipt) arrive on stderr: both streams are kept.
  const run = spawnSync('docker', args, { input: fs.readFileSync(file), maxBuffer: 64 * 1024 * 1024 });
  return { ok: run.status === 0, out: `${run.stdout || ''}${run.stderr || ''}` };
};
async function q(text, params = []) { return (await box.query(text, params)).rows; }
async function exec(text) {
  const client = new pg.Client({ connectionString: box.connectionString });
  await client.connect();
  try { await client.query(text); } finally { await client.end(); }
}

const OWNER = 501, PERSONA = 9001;
const SHA = { pfp: 'a'.repeat(64), banner: 'b'.repeat(64), decoy: 'c'.repeat(64) };
const OBJ = { pfp: '00000000-0000-4000-8000-000000000001', banner: '00000000-0000-4000-8000-000000000002', decoy: '00000000-0000-4000-8000-000000000003' };
const missingAssessment = (codes = ['screening_unavailable']) => JSON.stringify({
  decision: { action: 'hold_review', complete: false, reasonCodes: codes },
  objects: [{ capabilities: { 'suitability.image': { error: { code: 'object_reference_missing', kind: 'permanent' }, status: 'failed' } } }],
});
const object = (slot) => JSON.stringify([{ objectId: OBJ[slot], sha256: SHA[slot], mime: 'image/jpeg', class: 'image', bytes: 1000 }]);
const target = (slot) => JSON.stringify({ table: 'verse_sub_accounts', key: { id: PERSONA }, path: [slot], value: `https://api.rorasocial.com/media/v1/o/ref-${slot}` });

try {
  await step('the live schema restores into the data plane image (media-safety objects present)', async () => {
    await exec(`
      DO $$ DECLARE r text; BEGIN
        FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','rora_media_worker','rora_audit_ro','supabase_storage_admin'] LOOP
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('CREATE ROLE %I NOLOGIN', r); END IF;
        END LOOP;
      END $$;`);
    await exec(`CREATE SCHEMA IF NOT EXISTS extensions; CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions;
      CREATE EXTENSION IF NOT EXISTS vector SCHEMA public; CREATE SCHEMA IF NOT EXISTS auth;
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'select null::uuid';
      CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql AS 'select null::text';
      CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS 'select null::jsonb';
      DROP SCHEMA public CASCADE;`);
    const restored = psqlFile(dump);
    must(restored.out.length >= 0, 'restore ran');
    const present = await q(`SELECT
        to_regclass('public.media_admissions') IS NOT NULL a, to_regclass('public.owned_media_objects') IS NOT NULL o,
        to_regclass('public.media_upload_stages') IS NOT NULL s, to_regclass('public.moderation_media_jobs') IS NOT NULL j,
        (SELECT count(*)::int FROM pg_trigger WHERE tgrelid = 'public.media_admissions'::regclass AND NOT tgisinternal
          AND tgname IN ('media_safety_write_guard','media_safety_admission_supersede','media_safety_admission_job')) t,
        to_regprocedure('public.media_safety_slot_target_check_v1(text,text,jsonb,bigint)') IS NOT NULL f`);
    must(present[0].a && present[0].o && present[0].s && present[0].j && present[0].t === 3 && present[0].f, JSON.stringify(present[0]));
  });

  await step('fixtures: one persona, three staged objects, the two held slots and two decoys (triggers off)', async () => {
    await exec(`SET session_replication_role = replica;
      INSERT INTO public.verse_sub_accounts (id, user_id, versetype, profiledata) VALUES (${PERSONA}, ${OWNER}, 'aesthetics', '{"pfp":"old"}');
      INSERT INTO public.owned_media_objects (id, bucket, object_key, owner_user_id, audience) VALUES
        ('${OBJ.pfp}', 'rora-media', 'verse/aesthetics/profile/${PERSONA}/pfp/one.jpg', ${OWNER}, 'owner'),
        ('${OBJ.banner}', 'rora-media', 'verse/aesthetics/profile/${PERSONA}/banner/two.jpg', ${OWNER}, 'owner'),
        ('${OBJ.decoy}', 'rora-media', 'verse/aesthetics/profile/${PERSONA}/pfp/three.jpg', ${OWNER}, 'owner');
      INSERT INTO public.media_upload_stages (request_key, object_id, bucket, object_key, owner_user_id, authority, intended_use, intended_audience, sha256, size_bytes, mime_type, status)
      SELECT 'k-' || slot, oid::uuid, 'rora-media', key, ${OWNER}, 'owned', 'verse/aesthetics/profile', 'owner', sha, 1000, 'image/jpeg', 'stored'
        FROM (VALUES ('pfp', '${OBJ.pfp}', 'verse/aesthetics/profile/${PERSONA}/pfp/one.jpg', '${SHA.pfp}'),
                     ('banner', '${OBJ.banner}', 'verse/aesthetics/profile/${PERSONA}/banner/two.jpg', '${SHA.banner}'),
                     ('decoy', '${OBJ.decoy}', 'verse/aesthetics/profile/${PERSONA}/pfp/three.jpg', '${SHA.decoy}')) v(slot, oid, key, sha);
      INSERT INTO public.media_admissions (subject_type, subject_id, revision, owner_user_id, state, origin, required_capabilities, objects, assessment, hold_reason, pending_target, admitted_at, decided_at)
      VALUES
        ('verse_profile', '${PERSONA}:pfp', repeat('1', 64), ${OWNER}, 'awaiting_review', 'api', '{suitability.image}', '${object('pfp')}', '${missingAssessment()}', 'screening_unavailable', '${target('pfp')}', now() - interval '1 hour', now() - interval '1 hour'),
        ('verse_profile', '${PERSONA}:banner', repeat('2', 64), ${OWNER}, 'awaiting_review', 'api', '{suitability.image}', '${object('banner')}', '${missingAssessment()}', 'screening_unavailable', '${target('banner')}', now() - interval '1 hour', now() - interval '1 hour'),
        -- decoy 1: same shape, but a child-safety code beside screening_unavailable: never selected
        ('verse_profile', '9002:pfp', repeat('3', 64), ${OWNER}, 'awaiting_review', 'api', '{suitability.image}', '${object('decoy')}', '${missingAssessment(['screening_unavailable', 'csam_uncertain'])}', 'screening_unavailable', '${target('pfp').replace(String(PERSONA), '9002')}', now() - interval '1 hour', now() - interval '1 hour'),
        -- decoy 2: Main's profile subject, same failure: not this step's
        ('user_profile', '${OWNER}:profile_picture', repeat('4', 64), ${OWNER}, 'awaiting_review', 'api', '{suitability.image}', '${object('decoy')}', '${missingAssessment()}', 'screening_unavailable', '{"table":"user_profiles","key":{"user_id":${OWNER}},"column":"profile_picture","value":"x"}', now() - interval '1 hour', now() - interval '1 hour');
      SET session_replication_role = origin;`);
    must((await q(`SELECT count(*)::int n FROM public.media_admissions WHERE state = 'awaiting_review'`))[0].n === 4, 'fixtures');
  });

  await step('a wrong expected count fails closed and changes nothing', async () => {
    const run = psqlFile(RERUN, { expected: 3 });
    must(!run.ok && /p15_unexpected_candidates: 2 \(expected 3\)/.test(run.out), run.out);
    must((await q(`SELECT count(*)::int n FROM public.media_admissions`))[0].n === 4, 'rows changed');
  });

  await step('the re-run: two new checking admissions naming bucket and key, the held two superseded, two jobs queued', async () => {
    const run = psqlFile(RERUN, { expected: 2 });
    must(run.ok && /p15_ok: 2 slot\(s\) re-admitted, 2 held admission\(s\) superseded, 2 job\(s\) queued/.test(run.out), run.out);
    const fresh = await q(`SELECT subject_id, state, origin, hold_reason, objects->0->>'bucket' b, objects->0->>'objectKey' k, objects->0->>'sha256' sha,
        required_capabilities::text caps, pending_target->>'value' v FROM public.media_admissions WHERE state = 'checking' ORDER BY subject_id`);
    must(fresh.length === 2, JSON.stringify(fresh));
    must(fresh.every((r) => r.origin === 'api' && r.hold_reason === null && r.b === 'rora-media' && r.k && r.caps === '{suitability.image}'), JSON.stringify(fresh));
    must(fresh[0].subject_id === `${PERSONA}:banner` && fresh[0].sha === SHA.banner && fresh[0].v.endsWith('ref-banner'), JSON.stringify(fresh[0]));
    must(fresh[1].subject_id === `${PERSONA}:pfp` && fresh[1].sha === SHA.pfp && fresh[1].v.endsWith('ref-pfp'), JSON.stringify(fresh[1]));
    const old = await q(`SELECT subject_id, state FROM public.media_admissions WHERE revision IN (repeat('1',64), repeat('2',64)) ORDER BY 1`);
    must(old.every((r) => r.state === 'superseded'), JSON.stringify(old));
    const jobs = await q(`SELECT j.subject_type, j.status, j.media_url LIKE 'admission:%' a FROM public.moderation_media_jobs j JOIN public.media_admissions m ON m.id = j.admission_id WHERE m.state = 'checking'`);
    must(jobs.length === 2 && jobs.every((j) => j.subject_type === 'verse_profile' && j.status === 'pending' && j.a), JSON.stringify(jobs));
  });

  await step('the decoys (a child-safety code; Main\'s profile subject) are untouched', async () => {
    const decoys = await q(`SELECT subject_type, subject_id, state FROM public.media_admissions WHERE revision IN (repeat('3',64), repeat('4',64)) ORDER BY 1`);
    must(decoys.length === 2 && decoys.every((r) => r.state === 'awaiting_review'), JSON.stringify(decoys));
  });

  await step('the persona is untouched until the worker decides (the live picture stays)', async () => {
    must((await q(`SELECT profiledata->>'pfp' p FROM public.verse_sub_accounts WHERE id = ${PERSONA}`))[0].p === 'old', 'persona changed');
  });

  await step('running it again selects nothing and fails closed (no second admission)', async () => {
    const again = psqlFile(RERUN, { expected: 2 });
    must(!again.ok && /p15_unexpected_candidates: 0 \(expected 2\)/.test(again.out), again.out);
    must((await q(`SELECT count(*)::int n FROM public.media_admissions WHERE state = 'checking'`))[0].n === 2, 'duplicate admission');
  });
} finally {
  box.stop();
}
process.stdout.write(`\n${failures ? 'FAILED' : 'OK'} P15 re-run proof\n`);
process.exit(failures ? 1 : 0);
