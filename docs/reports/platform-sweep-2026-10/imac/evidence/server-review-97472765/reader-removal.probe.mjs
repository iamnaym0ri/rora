// Reviewer-only disposable WASM SQL fixture. No network or production credentials/data.
// Exact existing Reader parent function from the reviewed tree, minimal schema fixture.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const { PGlite } = await import(pathToFileURL(path.resolve('.b6-builds/c00-sql-probe/node_modules/@electric-sql/pglite/dist/index.js')));
const source = '9747276585adbb842cf1686929c8d9f1abced5aa';
const file = 'backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.sql';
const sql = execFileSync('git', ['show', `${source}:${file}`], { encoding: 'utf8' });
const parent = sql.match(/CREATE FUNCTION public\.reader_work_file_parent_v1\(p_post_id bigint\)[\s\S]*?END \$\$;/)?.[0];
assert.ok(parent);
const db = new PGlite();
await db.waitReady;
try {
  const engine = (await db.query('SELECT version() v')).rows[0].v;
  await db.exec(`
    CREATE TABLE rora_posts(id bigint PRIMARY KEY, metadata jsonb);
    CREATE TABLE verse_resources(id uuid PRIMARY KEY, moderation_status text);
    CREATE TABLE media_admissions(subject_type text, subject_id text, state text, admitted_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
    CREATE TABLE moderation_subject_state(id bigint PRIMARY KEY, subject_type text, subject_id text, visibility_state text, decision_state text, actioned_by uuid, reason_codes jsonb, metadata jsonb, updated_at timestamptz);
    CREATE TABLE moderation_events(subject_type text, subject_id text, event_type text, actor_type text, actor_id uuid, previous_state jsonb, new_state jsonb, reason_codes jsonb, created_at timestamptz);
    CREATE TABLE verse_owner_audit_events(id bigint, action_type text);
  `);
  await db.exec(parent);
  const fileId = '00000000-0000-4000-8000-000000000001';
  await db.query('INSERT INTO rora_posts VALUES (501, $1)', [JSON.stringify({ reader: { stageClaims: [fileId], resourceIds: [fileId] } })]);
  await db.query('INSERT INTO verse_resources VALUES ($1, $2)', [fileId, 'removed']);
  await db.query('INSERT INTO media_admissions(subject_type, subject_id, state) VALUES ($1,$2,$3)', ['verse_resource', fileId, 'checking']);
  await db.exec(`INSERT INTO moderation_subject_state VALUES (1,'post','501','soft_hidden','pending_review',NULL,'[]','{}',now())`);
  const before = (await db.query('SELECT reader_work_file_parent_v1(501) outcome')).rows[0].outcome;
  assert.equal(before, 'held');
  await db.exec("UPDATE media_admissions SET state='refused'");
  const after = (await db.query('SELECT reader_work_file_parent_v1(501) outcome')).rows[0].outcome;
  assert.equal(after, 'removed');
  const state = (await db.query('SELECT visibility_state FROM moderation_subject_state')).rows[0].visibility_state;
  const moderation = (await db.query('SELECT event_type FROM moderation_events')).rows;
  const auditCount = (await db.query('SELECT count(*)::int n FROM verse_owner_audit_events')).rows[0].n;
  assert.equal(state, 'removed');
  assert.deepEqual(moderation, [{ event_type: 'auto_removed' }]);
  assert.equal(auditCount, 0); // Defect assertion: contract requires one generic Verse Logs row.
  process.stdout.write(JSON.stringify({source, proof:'fixture/WASM, minimal schema + exact function; not live or native PG17',engine,functionSource:file,before,after,state,moderation,auditCount,assertions:5,defect:'768: SQL removal bypasses new JS hook'},null,2)+'\n');
} finally { await db.close(); }
