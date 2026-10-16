// Bounded metadata-only production evidence. No session reads, writes or social actions.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { evaluateSelfVersePostVisibility } from '../../../../../backend-logic/verseArch/shared/selfVerseVisibilityPolicy.js';

const credentialRoot = '/home/iamnaym0ri/projects/rora/backend-logic';
const require = createRequire(`${credentialRoot}/package.json`);
const env = require('dotenv').parse(fs.readFileSync(`${credentialRoot}/.env`));
const db = new (require('pg').Client)({
  connectionString: env.DATABASE_URL, statement_timeout: 10000, connectionTimeoutMillis: 10000,
});
const out = { atUtc: new Date().toISOString(), source: '79b56524cfd64e52d574a683a9f42fef4a7175e9',
  readOnly: true, evidenceKind: 'admin metadata plus pure visibility policy; not authenticated HTTP',
  socialWrites: 0, sessionsReadOrCreated: 0 };
try {
  await db.connect();
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  out.verses = (await db.query(`
    SELECT v.verse_id, v.compiled_payload->>'name' AS name, v.slug, v.owner_user_id,
      v.visibility, v.status, v.is_predefined, i.id AS recipe_instance_id, i.recipe_key,
      i.archetype_key, i.status AS recipe_status
    FROM verses v JOIN verse_recipe_instances i ON i.verse_id=v.verse_id
    WHERE i.recipe_key='reader' AND v.verse_id=ANY($1::int[])
    ORDER BY v.verse_id, i.id LIMIT 100`, [[218, 219, 222, 228, 303]])).rows;
  const ids = [...new Set(out.verses.map(v => v.verse_id))];
  out.memberships = (await db.query(`
    SELECT m.id, m.verse_id, m.user_id, m.role, m.status, m.subaccount_id,
      m.joined_at, s.verse_id AS persona_verse_id, s.user_id AS persona_user_id,
      s.deactivated_at, s.purged_at,
      CASE WHEN jsonb_typeof(s.profiledata->'pfp')='string' THEN 'string'
        WHEN s.profiledata->'pfp' ? 'resourceId' THEN 'resource_descriptor'
        WHEN s.profiledata->'pfp' IS NULL THEN 'absent' ELSE 'other' END AS avatar_kind
    FROM verse_memberships m LEFT JOIN verse_sub_accounts s ON s.id=m.subaccount_id
    WHERE m.verse_id=ANY($1::int[]) AND m.user_id=ANY($2::int[])
    ORDER BY m.verse_id,m.user_id,m.id LIMIT 200`, [ids, [28, 30]])).rows;
  out.works = (await db.query(`
    SELECT id, user_id, verse_id, verse_subaccount_id, visibility,
      metadata->'reader'->>'kind' AS kind, metadata->'reader'->>'title' AS title,
      metadata->'reader'->>'archivedAt' AS archived_at,
      metadata->'reader'->>'discussionEnabled' AS discussion_enabled,
      metadata->>'allowComments' AS allow_comments, recipe_instance_id
    FROM rora_posts WHERE verse_id=ANY($1::text[]) AND metadata->'reader'->>'kind'='work'
    ORDER BY verse_id,id LIMIT 500`, [ids.map(String)])).rows;
  const workIds = out.works.map(w => String(w.id));
  out.moderation = (await db.query(`
    SELECT subject_type,subject_id,visibility_state,decision_state
    FROM moderation_subject_state WHERE subject_type='post' AND subject_id=ANY($1::text[])
    ORDER BY subject_id LIMIT 500`, [workIds])).rows;
  out.commentAuthors = (await db.query(`
    SELECT DISTINCT c.post_id,c.verse_subaccount_id,s.user_id,s.verse_id,s.deactivated_at,s.purged_at,
      CASE WHEN jsonb_typeof(s.profiledata->'pfp')='string' THEN 'string'
        WHEN s.profiledata->'pfp' ? 'resourceId' THEN 'resource_descriptor'
        WHEN s.profiledata->'pfp' IS NULL THEN 'absent' ELSE 'other' END AS avatar_kind,
      CASE WHEN (s.profiledata->>'pfp') LIKE 'https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/%'
          THEN 'historical_rora_storage'
        WHEN (s.profiledata->>'pfp') LIKE '/media/%'
          OR (s.profiledata->>'pfp') LIKE 'https://api.rorasocial.com/media/%' THEN 'rora_media_gate'
        WHEN s.profiledata->'pfp' ? 'resourceId' THEN 'resource_descriptor'
        WHEN coalesce(s.profiledata->>'pfp','')='' THEN 'absent'
        ELSE 'other_present' END AS avatar_location_class
    FROM rora_comments c LEFT JOIN verse_sub_accounts s ON s.id=c.verse_subaccount_id
    WHERE c.post_id=ANY($1::bigint[]) ORDER BY c.post_id,c.verse_subaccount_id LIMIT 300`, [workIds])).rows;
  out.visibilityDecisions = out.works.flatMap(work => [28, 30].map(userId => {
    const verse = out.verses.find(v => String(v.verse_id) === work.verse_id);
    const membership = out.memberships.find(m => String(m.verse_id) === String(verse.verse_id)
      && Number(m.user_id) === userId && m.status === 'active');
    const decision = evaluateSelfVersePostVisibility({ ...work, metadata: { reader: { archivedAt: work.archived_at } } }, {
      userId, ownerUserId: verse.owner_user_id, isActiveMember: Boolean(membership),
    });
    return { verseId: verse.verse_id, workId: String(work.id), userId, activeMembership: Boolean(membership),
      nativeDiscussionBeforeModeration: membership ? decision : { canView: false, reason: 'NO_ACTIVE_MEMBERSHIP' } };
  }));
  await db.query('ROLLBACK');
  const health = await fetch('https://api.rorasocial.com/health', { signal: AbortSignal.timeout(15000) });
  const body = await health.json();
  out.health = { httpStatus: health.status, status: body.status, deployedSha: body.deployedSha };
  out.finishedAtUtc = new Date().toISOString();
  fs.writeFileSync(new URL('./reader-inventory.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
  process.stdout.write(JSON.stringify({ verses: out.verses.length, works: out.works.length,
    memberships: out.memberships.length, health: out.health, readOnly: true }) + '\n');
} finally {
  await db.end();
}
