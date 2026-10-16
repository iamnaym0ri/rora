// Exact-persona, read-only provenance and gateway bytes. No sessions or writes.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { projectMediaUrl } from '../../../../../backend-logic/mediaArch/mediaProjection.js';
import { resetMediaReferenceKeys, resolveOwnMediaUrl, resolveTrustedStorageUrl } from '../../../../../backend-logic/mediaArch/mediaReference.js';

const require = createRequire(new URL('../../../../../backend-logic/package.json', import.meta.url));
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
// Local diagnostic process only. Never persist or alter operator configuration.
for (const key of ['SUPABASE_URL', 'RORA_PUBLIC_MEDIA_ORIGIN', 'PUBLIC_API_URL', 'BASE_URL',
  'SESSION_SECRET', 'RORA_MEDIA_REFERENCE_SECRET', 'RORA_MEDIA_REFERENCE_SECRET_PREVIOUS']) {
  if (env[key]) process.env[key] = env[key];
}
resetMediaReferenceKeys();
// The existing approved public gateway, used only for this process's output.
process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const db = new (require('pg').Client)({ connectionString: env.DATABASE_URL, statement_timeout: 10000, connectionTimeoutMillis: 10000 });
const out = { atUtc: new Date().toISOString(), readOnly: true, sessionsReadOrCreated: 0, socialWrites: 0,
  method: 'READ ONLY admin metadata/authorization-function evaluation, followed only by approved anonymous gateway GET where permitted; not authenticated phone HTTP', avatars: [] };
try {
  await db.connect();
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const { rows: personas } = await db.query(`SELECT id,user_id,verse_id,deactivated_at,purged_at,profiledata->>'pfp' avatar
    FROM verse_sub_accounts WHERE id=ANY($1::bigint[]) ORDER BY id`, [[315, 392]]);
  for (const persona of personas) {
    const original = persona.avatar || '';
    const identity = resolveOwnMediaUrl(original) || resolveTrustedStorageUrl(original);
    const record = { personaId: String(persona.id), userId: String(persona.user_id), verseId: String(persona.verse_id),
      inactive: !!(persona.deactivated_at || persona.purged_at), sourceHash: hash(original), recognized: !!identity };
    out.avatars.push(record);
    if (!identity) continue;
    const params = [identity.bucket, identity.objectKey];
    record.bucket = identity.bucket; record.objectKeyHash = hash(identity.objectKey);
    record.owned = (await db.query(`SELECT id,owner_user_id,audience,deleted_at,provenance
      FROM owned_media_objects WHERE bucket=$1 AND object_key=$2 LIMIT 10`, params)).rows;
    record.references = (await db.query(`SELECT source_table,source_id,owner_user_id,scope_id,active
      FROM media_storage_references WHERE bucket=$1 AND object_key=$2 AND
        ((source_table='verse_sub_accounts' AND source_id=$3) OR (source_table='user_profiles' AND source_id=$4))
      ORDER BY source_table,source_id LIMIT 3`, [...params, String(persona.id), String(persona.user_id)])).rows;
    record.storage = (await db.query(`SELECT id,metadata->>'size' bytes,metadata->>'mimetype' mime,archived_at,is_delete_marker
      FROM storage.objects WHERE bucket_id=$1 AND name=$2 LIMIT 10`, params)).rows;
    record.permissions = [];
    for (const object of record.owned) {
      for (const viewerId of [null, 28, 30]) {
        const allowed = (await db.query('SELECT id FROM authorize_owned_media($1,$2)', [object.id, viewerId])).rowCount > 0;
        record.permissions.push({ objectId: object.id, viewerId, allowed });
      }
    }
    const projected = projectMediaUrl(original);
    const url = new URL(projected, 'https://api.rorasocial.com');
    const nextIdentity = resolveOwnMediaUrl(projected);
    record.projection = { changed: projected !== original, approvedOrigin: url.origin === 'https://api.rorasocial.com', pathKind: url.pathname.startsWith('/media/v1/o/') ? '/media/v1/o/:signedReference' : 'other',
      sameIdentity: nextIdentity?.bucket === identity.bucket && nextIdentity?.objectKey === identity.objectKey };
    if (!record.permissions.some(p => p.viewerId === null && p.allowed)) { record.bytesCheck = { skipped: 'No anonymous authorization; preserved-user-session phone observation still needed' }; continue; }
    if (!record.projection.approvedOrigin || record.projection.pathKind !== '/media/v1/o/:signedReference') {
      record.bytesCheck = { skipped: 'Unexpected media origin or route; no fetch attempted' }; continue;
    }
    const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
    const chunks = []; let count = 0;
    for await (const chunk of response.body) {
      count += chunk.length;
      if (count > 5 * 1024 * 1024) throw new Error('Avatar exceeds diagnostic bound');
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks);
    record.bytesCheck = { status: response.status, contentType: response.headers.get('content-type'), bytes: bytes.length,
      sha256: hash(bytes), cacheControl: response.headers.get('cache-control') };
    if (response.ok) {
      const sharp = require('sharp');
      const { info } = await sharp(bytes, { limitInputPixels: 16 * 1024 * 1024 }).raw().toBuffer({ resolveWithObject: true });
      record.bytesCheck.decoded = { width: info.width, height: info.height, channels: info.channels, bytes: info.size };
    }
  }
  await db.query('ROLLBACK');
  const health = await fetch('https://api.rorasocial.com/health', { signal: AbortSignal.timeout(15000) });
  const body = await health.json();
  out.health = { httpStatus: health.status, status: body.status, deployedSha: body.deployedSha };
  out.finishedAtUtc = new Date().toISOString();
  fs.writeFileSync(new URL('./reader-avatar-media.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
  process.stdout.write(JSON.stringify({ avatars: out.avatars.map(a => ({ personaId: a.personaId, recognized: a.recognized, projection: a.projection, bytesCheck: a.bytesCheck })), health: out.health }) + '\n');
} finally { await db.end(); }
