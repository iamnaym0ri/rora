// Bounded READ ONLY provenance plus anonymous preview/media GETs. No sessions,
// social mutations, profile/Verse changes, or production configuration writes.
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../../../../backend-logic/package.json', import.meta.url));
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
for (const key of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'PUBLIC_API_URL', 'BASE_URL',
  'SESSION_SECRET', 'RORA_MEDIA_REFERENCE_SECRET', 'RORA_MEDIA_REFERENCE_SECRET_PREVIOUS']) {
  if (env[key]) process.env[key] = env[key];
}
// Diagnostic-process settings only; the operator environment is untouched.
process.env.LOG_LEVEL = 'silent';
process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
const { resolveProfilePicture } = await import('../../../../../backend-logic/roraArch/contracts/profileDefaults.js');
const { resetMediaReferenceKeys, resolveOwnMediaUrl, resolveTrustedStorageUrl } = await import('../../../../../backend-logic/mediaArch/mediaReference.js');
const { resolveProfileVisibility, canViewAtVisibility } = await import('../../../../../backend-logic/roraArch/contracts/profileVisibility.js');
resetMediaReferenceKeys();
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const db = new (require('pg').Client)({ connectionString: env.DATABASE_URL, statement_timeout: 10000, connectionTimeoutMillis: 10000 });
const out = { atUtc: new Date().toISOString(), readOnly: true, sessionsReadOrCreated: 0, socialWrites: 0,
  method: 'Repeatable-read READ ONLY; service_role fixture/profile reads. Existing SQL byte authority evaluated before approved anonymous media GET/decode. Deployed preview GETs are anonymous; candidate projection is evaluated locally, not deployed.',
  verses: [], previews: [], creators: [] };
const boundedGet = async (url, maximum) => {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  const chunks = []; let count = 0;
  for await (const chunk of response.body) {
    count += chunk.length; assert(count <= maximum, 'Diagnostic response bound exceeded'); chunks.push(chunk);
  }
  return { response, bytes: Buffer.concat(chunks) };
};
try {
  await db.connect();
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.equal((await db.query("SELECT current_setting('transaction_read_only') v")).rows[0].v, 'on');
  await db.query('SET LOCAL ROLE service_role');
  out.runtimeRole = (await db.query('SELECT current_user v')).rows[0].v;
  const verses = (await db.query(`SELECT verse_id,slug,owner_user_id,visibility,status,is_predefined
    FROM verses WHERE verse_id=ANY($1::bigint[]) ORDER BY verse_id LIMIT 4`, [[218, 219, 228, 303]])).rows;
  assert.equal(verses.length, 4);
  out.verses = verses.map(v => ({ ...v, verse_id: Number(v.verse_id), owner_user_id: Number(v.owner_user_id) }));
  const ids = [...new Set(verses.map(v => Number(v.owner_user_id)))];
  const profiles = (await db.query(`SELECT p.user_id,p.profile_picture,p.privacy_settings,s.settings
    FROM user_profiles p LEFT JOIN rora_main_settings s ON s.user_id=p.user_id
    WHERE p.user_id=ANY($1::bigint[]) ORDER BY p.user_id LIMIT 4`, [ids])).rows;
  out.runtimeProfileRead = { selectedIds: ids, returnedIds: profiles.map(p => Number(p.user_id)) };
  await db.query('RESET ROLE');
  out.authorityDefinition = (await db.query(`SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) definitionMd5
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
    AND p.proname='authorize_owned_media' ORDER BY signature`)).rows;
  for (const verse of verses) {
    const { response, bytes } = await boundedGet(`https://api.rorasocial.com/verses/preview/${encodeURIComponent(verse.slug)}`, 512 * 1024);
    const payload = JSON.parse(bytes.toString());
    const profile = profiles.find(p => Number(p.user_id) === Number(verse.owner_user_id));
    out.previews.push({ verseId: Number(verse.verse_id), httpStatus: response.status,
      cacheControl: response.headers.get('cache-control'), returnedVerseId: payload.verse?.verse_id ?? null,
      creatorUserId: payload.author?.userId ?? null, hasAuthor: !!payload.author,
      hasAvatar: !!payload.author?.avatarUrl, avatarMatchesStoredMainProfile: !!payload.author?.avatarUrl
        && payload.author.avatarUrl === profile?.profile_picture,
      avatarHash: payload.author?.avatarUrl ? hash(payload.author.avatarUrl) : null,
      hasStats: !!payload.stats });
  }
  for (const profile of profiles) {
    const original = typeof profile.profile_picture === 'string' ? profile.profile_picture.trim() : '';
    const visibility = resolveProfileVisibility({ mainSettings: profile.settings || {}, legacyPrivacy: profile.privacy_settings || {} });
    const record = { userId: Number(profile.user_id), verseIds: verses.filter(v => Number(v.owner_user_id) === Number(profile.user_id)).map(v => Number(v.verse_id)),
      configured: !!original, effectiveVisibility: visibility, anonymousPictureAllowed: canViewAtVisibility({ visibility }), sourceHash: hash(original) };
    out.creators.push(record);
    const identity = resolveOwnMediaUrl(original) || resolveTrustedStorageUrl(original);
    if (!identity || !original) { record.bytesCheck = { skipped: !original ? 'No configured picture' : 'Not an identified Rora object; no external fetch' }; continue; }
    record.bucket = identity.bucket; record.objectKeyHash = hash(identity.objectKey);
    record.owned = (await db.query(`SELECT id,owner_user_id,audience,deleted_at FROM owned_media_objects
      WHERE bucket=$1 AND object_key=$2 LIMIT 2`, [identity.bucket, identity.objectKey])).rows;
    record.references = (await db.query(`SELECT source_table,source_id,owner_user_id,scope_id,active FROM media_storage_references
      WHERE bucket=$1 AND object_key=$2 AND source_table='user_profiles' AND source_id=$3 LIMIT 2`,
    [identity.bucket, identity.objectKey, String(profile.user_id)])).rows;
    record.storage = (await db.query(`SELECT metadata->>'size' bytes,metadata->>'mimetype' mime,archived_at,is_delete_marker
      FROM storage.objects WHERE bucket_id=$1 AND name=$2 LIMIT 2`, [identity.bucket, identity.objectKey])).rows;
    record.permissions = [];
    for (const object of record.owned) for (const viewerId of [null, 28, 30]) {
      const permitted = (await db.query('SELECT id FROM authorize_owned_media($1,$2)', [object.id, viewerId])).rowCount > 0;
      record.permissions.push({ objectId: object.id, viewerId, allowed: permitted });
    }
    const projected = resolveProfilePicture(original), target = new URL(projected, 'https://api.rorasocial.com');
    const next = resolveOwnMediaUrl(projected);
    record.projection = { changed: projected !== original, approvedOrigin: target.origin === 'https://api.rorasocial.com',
      pathKind: target.pathname.startsWith('/media/v1/o/') ? '/media/v1/o/:signedReference' : 'other',
      sameIdentity: next?.bucket === identity.bucket && next?.objectKey === identity.objectKey };
    assert(record.projection.sameIdentity);
    if (!record.anonymousPictureAllowed || !record.permissions.some(p => p.viewerId === null && p.allowed)) {
      record.bytesCheck = { skipped: 'No anonymous authority; no authenticated session created or read' }; continue;
    }
    assert(record.projection.approvedOrigin && record.projection.pathKind === '/media/v1/o/:signedReference');
    const { response, bytes } = await boundedGet(target, 5 * 1024 * 1024);
    record.bytesCheck = { httpStatus: response.status, contentType: response.headers.get('content-type'), bytes: bytes.length,
      sha256: hash(bytes), cacheControl: response.headers.get('cache-control') };
    if (response.ok) {
      const { info } = await require('sharp')(bytes, { limitInputPixels: 16 * 1024 * 1024 }).raw().toBuffer({ resolveWithObject: true });
      record.bytesCheck.decoded = { width: info.width, height: info.height, channels: info.channels };
    }
  }
  await db.query('ROLLBACK');
  const { response, bytes } = await boundedGet('https://api.rorasocial.com/health', 64 * 1024);
  const health = JSON.parse(bytes.toString());
  out.health = { httpStatus: response.status, status: health.status, deployedSha: health.deployedSha };
  out.finishedAtUtc = new Date().toISOString();
  fs.writeFileSync(new URL('./preview-avatar-media.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
  process.stdout.write(JSON.stringify({ runtimeRole: out.runtimeRole, previews: out.previews,
    creators: out.creators.map(c => ({ userId: c.userId, configured: c.configured, visibility: c.effectiveVisibility,
      sameIdentity: c.projection?.sameIdentity, bytesCheck: c.bytesCheck })), health: out.health }) + '\n');
} finally { await db.end(); }
