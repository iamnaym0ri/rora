// PLATFORM-SWEEP release 2.2.2, PS-FUNC-API-066 (contract composer-stage-2026-11-01.1): quiet stage-on-attach for
// Verse posts, Main posts and native Verse room messages, on the SAME machinery as the Main DM and Look Into stages
// (cs6-presend): the file is uploaded the moment it is picked, L1 (known-content) runs on its original bytes in that
// request, the stored bytes get the per-(owner, sha256) L2 prescreen, and Send/Create then consumes the stage by
// reference instead of a multipart re-upload. Nothing here publishes, decides or delivers anything: the stage is the
// account's own private upload (audience owner), and every existing create/send check still runs at commit.
//
// A stage is (account, kind, scope, operation, slot). Its registry key derives from the ONE uploadRegistryKey, its
// folder is the folder the multipart path already uses for that surface (posts) or a private staging folder under
// the surface's prefix (rooms), and its intended_use binds the declared source identity, so a stage can only be
// consumed by the account that uploaded it, for the surface and operation it was uploaded for, with the source the
// composer declared. The server recomputes the bytes' SHA-256; a client hash is never trusted.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { supabaseAdmin } from './supabaseAdmin.js';
import { uploadToBucket } from './mediaUpload.js';
import { uploadRegistryKey } from './stagedMediaUpload.js';
import { mediaEntry, normalizeMime, surfaceAllows, storedMimeMatches } from './mediaClasses.js';
import { mediaError } from './mediaErrors.js';
import { enqueueMediaPrescreen } from '../mediaArch/prescreen/enqueuePrescreen.js';
import { projectStorageObject } from '../mediaArch/mediaProjection.js';
import { roraApiUrl } from '../mediaArch/mediaReference.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BUCKET = process.env.SUPABASE_MEDIA_BUCKET || 'rora-media';
const COLUMNS = 'id,request_key,object_id,bucket,object_key,owner_user_id,authority,intended_audience,intended_use,sha256,size_bytes,mime_type,status,expires_at';
const sha = (value) => createHash('sha256').update(value).digest('hex');
const failure = (status, code) => Object.assign(new Error(code), { status, code, attachmentBoundary: true });
const VERSE_TYPE = /^[a-z0-9][a-z0-9_-]{0,63}$/;

// One row per kind: the media surface its types come from, the byte limit (the multipart route's own multer limit),
// the slots a composer may use, and the folder its stored objects live in.
export const COMPOSER_STAGE_KINDS = Object.freeze({
  verse_post: Object.freeze({ surface: 'post', maxBytes: 8 * 1024 * 1024, maxSlots: 6,
    folder: ({ userId, scope }) => `verse/${scope.verseType}/posts/${userId}` }),
  main_post: Object.freeze({ surface: 'post', maxBytes: 8 * 1024 * 1024, maxSlots: 6,
    folder: ({ userId }) => `shell/posts/${userId}` }),
  verse_room: Object.freeze({ surface: 'chat', maxBytes: 12 * 1024 * 1024, maxSlots: 1,
    folder: ({ userId, scope }) => `verse/${scope.verseType}/chat/staged-v1/${userId}` }),
});

export const COMPOSER_STAGE_CONTRACT = 'composer-stage-2026-11-01.3';

function kindOf(kind) {
  const spec = COMPOSER_STAGE_KINDS[kind];
  if (!spec) throw failure(400, 'invalid_attachment_identity');
  return spec;
}

/** The source identity the composer declares for the file it picked (name, type, size, sha256 of the local bytes). */
export function composerSourceSchema(kind) {
  const spec = kindOf(kind);
  return z.object({
    name: z.string().min(1).max(255).refine((value) => Boolean(value.trim()) && !/[\\/\x00-\x1f\x7f]/.test(value)),
    type: z.string().refine((value) => surfaceAllows(spec.surface, value)).transform(normalizeMime),
    size: z.number().int().positive().max(spec.maxBytes),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  }).strict();
}

/** A composer's staged media list as Create/Send carries it: one operation, slots in display order. */
export function composerStagedMediaSchema(kind) {
  const spec = kindOf(kind);
  const item = z.object({
    slot: z.number().int().min(0).max(spec.maxSlots - 1),
    source: composerSourceSchema(kind),
    // Display metadata only (posts): never a storage descriptor.
    alt: z.string().max(1000).optional(),
    isCover: z.boolean().optional(),
  }).strict();
  return z.object({
    operationId: z.string().regex(UUID).transform((value) => value.toLowerCase()),
    items: z.array(item).min(1).max(spec.maxSlots).refine((items) => new Set(items.map((entry) => entry.slot)).size === items.length),
  }).strict();
}

/** Multipart fields arrive as strings; a JSON body as objects. Anything else is refused. */
export function parseComposerStagedMedia(kind, value) {
  if (value === undefined || value === null || value === '') return null;
  let raw = value;
  if (typeof raw === 'string') {
    if (raw.length > 16_384) throw failure(400, 'invalid_attachment_source');
    try { raw = JSON.parse(raw); } catch { throw failure(400, 'invalid_attachment_source'); }
  }
  const parsed = composerStagedMediaSchema(kind).safeParse(raw);
  if (!parsed.success) throw failure(400, 'invalid_attachment_source');
  return parsed.data;
}

/** The stage identity: (account, kind, scope, operation, slot). Throws 400 for anything malformed. */
export function composerStageBinding({ kind, userId, scope = {}, operationId, slot }) {
  const spec = kindOf(kind);
  const actor = Number(userId);
  if (!Number.isSafeInteger(actor) || actor <= 0) throw failure(401, 'unauthenticated');
  const id = String(operationId ?? '').toLowerCase();
  const slotNumber = Number(slot);
  if (!UUID.test(id) || !/^\d$/.test(String(slot)) || slotNumber >= spec.maxSlots) throw failure(400, 'invalid_attachment_identity');
  const cleanScope = {};
  if (kind !== 'main_post') {
    const verseType = String(scope.verseType || '').trim().toLowerCase();
    if (!VERSE_TYPE.test(verseType)) throw failure(400, 'invalid_attachment_identity');
    cleanScope.verseType = verseType;
  }
  const folder = spec.folder({ userId: actor, scope: cleanScope });
  const attempt = `composer-stage-v1:${kind}:${id}:slot:${slotNumber}`;
  return { kind, userId: actor, scope: cleanScope, id, slot: slotNumber, folder, attempt,
    key: uploadRegistryKey({ ownerId: actor, authority: 'owned', folder, requestKey: attempt }) };
}

const intentPrefix = (kind, source) => `${kind}-media-v1:${sha(JSON.stringify([source.name, source.type, source.size, source.sha256]))}:`;

function sourceIdentity(kind, value) {
  let source = value;
  if (typeof source === 'string' && source.length <= 4096) {
    try { source = JSON.parse(source); } catch { throw failure(400, 'invalid_attachment_source'); }
  }
  const parsed = composerSourceSchema(kind).safeParse(source);
  if (!parsed.success) throw failure(400, 'invalid_attachment_source');
  return parsed.data;
}

async function readStages(targets, db) {
  const { data, error } = await db.from('media_upload_stages').select(COLUMNS)
    .eq('owner_user_id', targets[0].userId).in('request_key', targets.map((target) => target.key));
  if (error || !Array.isArray(data)) throw mediaError('media_upload_transient');
  return data;
}

/** The stage's state for this exact target and source, or a typed refusal. Never trusts a client descriptor. */
export function inspectComposerStage(row, target, source, { now = Date.now() } = {}) {
  if (!row) return 'absent';
  const spec = kindOf(target.kind);
  const prefix = intentPrefix(target.kind, source);
  const mediaClass = row.intended_use?.startsWith(prefix) ? row.intended_use.slice(prefix.length) : null;
  const entry = mediaEntry(row.mime_type);
  const allowedClass = entry && (mediaClass === entry.class || (entry.mayAnimate && mediaClass === 'animated_image'));
  if (row.request_key !== target.key || Number(row.owner_user_id) !== target.userId || row.bucket !== BUCKET
    || row.authority !== 'owned' || row.intended_audience !== 'owner' || !mediaClass
    || !row.object_key?.startsWith(`${target.folder}/`) || !UUID.test(String(row.object_id))
    || !/^[a-f0-9]{64}$/.test(String(row.sha256)) || !storedMimeMatches(row.mime_type, source.type, mediaClass) || !allowedClass
    || !Number.isSafeInteger(Number(row.size_bytes)) || Number(row.size_bytes) <= 0 || Number(row.size_bytes) > spec.maxBytes) {
    throw mediaError('media_upload_key_conflict');
  }
  if (['cleanup', 'cleaned'].includes(row.status) || (row.status !== 'published' && !(Date.parse(row.expires_at) > now))) {
    throw mediaError('media_upload_expired');
  }
  if (!['reserved', 'stored', 'published'].includes(row.status)) throw mediaError('media_upload_transient');
  return row.status;
}

/**
 * Stage one picked file. The caller has already proven the account may compose on this surface (Verse membership or
 * an active Main account) BEFORE multipart bytes were buffered, and proves it again before calling this.
 */
export async function stageComposerMedia({ kind, userId, scope, operationId, slot, source: rawSource, file }, { db = supabaseAdmin, upload = uploadToBucket, prescreen = enqueueMediaPrescreen } = {}) {
  const target = composerStageBinding({ kind, userId, scope, operationId, slot });
  const source = sourceIdentity(kind, rawSource);
  if (!Buffer.isBuffer(file?.buffer) || file.buffer.length !== source.size || sha(file.buffer) !== source.sha256
    || normalizeMime(file.mimetype) !== source.type) throw mediaError('invalid_media_bytes');
  // The explicit form metadata is the display name; multipart's legacy filename encoding is not authoritative.
  file.originalname = source.name;
  // The same staging (and therefore the same L1 known-content check on the original bytes, the same safe decoder,
  // the same CS-1 scan parts, the same alias registration) as the multipart path for this surface.
  const staged = await upload({ file, folder: target.folder, ownerId: target.userId, requestKey: target.attempt,
    intendedUse: ({ mediaClass }) => `${intentPrefix(kind, source)}${mediaClass}` });
  const [row] = await readStages([target], db);
  const state = inspectComposerStage(row, target, source);
  if (state !== 'stored') throw mediaError('media_upload_transient', { reason: 'attachment_status_required' });
  // cs6-presend part B: the L2 prescreen of the stored bytes for their owner. Never fails the upload.
  await prescreen({ ownerId: target.userId, sha256: row.sha256, bucket: row.bucket, objectKey: row.object_key,
    mime: row.mime_type, mediaClass: staged?.mediaClass || row.intended_use.slice(intentPrefix(kind, source).length),
    surface: 'message_stage', stageExpiresAt: row.expires_at }, { db });
  return { state, media: { slot: target.slot, source }, expiresAt: row.expires_at };
}

// PS-FUNC-WEB-492 (android #2235 R227-492-CANONICAL-POST; composer-stage .3; migration 47): the author's exact receipt
// for a staged post whose create response was lost. A post stage names the post that consumed it (migration 26's one
// consuming parent), read through composer_stage_consumer_v1, which answers only for the caller's own stages.
// consumer.state:
//   none     the stage is stored and no post consumed it: nothing committed with it yet (Try again keeps the stages)
//   post     a post consumed it: post = { id, state } with state
//              posted       the author's own post exists (held posts too: scanning stays invisible, owner rule #286)
//              removed      moderation took it down (the author's generic removal notice)
//              unavailable  committed, but no longer there for the author (deleted). Terminal: never resend.
//   unknown  committed (published) but no consumer record (consumed before migration 26): never resend
// A post stage that is past its window or cleaned but WAS consumed answers state `consumed` with its consumer (otherwise
// 410 media_upload_expired, as before).
// A failed read answers 503 media_upload_transient (unknown is never `none`). A server without migration 47 omits
// `consumer` (the .2 answer), where migration 26 still refuses a second post from the same stages.
const POST_STAGE_KINDS = new Set(['verse_post', 'main_post']);
const CONSUMER_READ_ABSENT = new Set(['PGRST202', '42883']);

async function postStageConsumer({ db, target, state }) {
  const { data, error } = await db.rpc('composer_stage_consumer_v1', { p_owner: target.userId, p_request_keys: [target.key] });
  if (error && CONSUMER_READ_ABSENT.has(error.code)) return undefined;
  if (error || !Array.isArray(data)) throw mediaError('media_upload_transient');
  const hit = data.find((row) => row?.request_key === target.key);
  if (!hit) return state === 'published' ? { state: 'unknown' } : { state: 'none' };
  if (hit.parent_table !== 'rora_posts' || !/^[1-9][0-9]{0,17}$/.test(String(hit.parent_id))) return { state: 'unknown' };
  const id = String(hit.parent_id);
  const { data: post, error: postError } = await db.from('rora_posts').select('id, user_id').eq('id', id).maybeSingle();
  if (postError) throw mediaError('media_upload_transient');
  // Only the author's own stage reaches here; a parent row that is gone or not the author's is committed-unavailable.
  if (!post) return { state: 'post', post: { id, state: 'unavailable' } };
  if (Number(post.user_id) !== target.userId) return { state: 'post', post: { state: 'unavailable' } };
  const { data: moderation, error: moderationError } = await db.from('moderation_subject_state').select('visibility_state')
    .eq('subject_type', 'post').eq('subject_id', id).maybeSingle();
  if (moderationError) throw mediaError('media_upload_transient');
  return { state: 'post', post: { id, state: moderation?.visibility_state === 'removed' ? 'removed' : 'posted' } };
}

/** Read-only status of one stage (a lost stage response is recovered here; nothing is finished or repeated). */
export async function composerStageStatus({ kind, userId, scope, operationId, slot, source: rawSource }, { db = supabaseAdmin } = {}) {
  const target = composerStageBinding({ kind, userId, scope, operationId, slot });
  const source = sourceIdentity(kind, rawSource);
  const [row] = await readStages([target], db);
  let state;
  try {
    state = inspectComposerStage(row, target, source);
  } catch (error) {
    // A post stage past its staging window or cleaned may still have been consumed (a post held longer than the stage
    // lives, or deleted later): name that post instead of "pick the file again". No consumer: the expiry stands.
    if (error?.code !== 'media_upload_expired' || !POST_STAGE_KINDS.has(kind)) throw error;
    const consumer = await postStageConsumer({ db, target, state: 'expired' });
    if (consumer?.state === 'post') return { state: 'consumed', consumer };
    throw error;
  }
  const answer = { state, ...(state === 'stored' ? { media: { slot: target.slot, source }, expiresAt: row.expires_at } : {}),
    ...(state === 'published' ? { reconciliationRequired: true } : {}) };
  if (!POST_STAGE_KINDS.has(kind) || !['stored', 'published'].includes(state)) return answer;
  const consumer = await postStageConsumer({ db, target, state });
  return consumer === undefined ? answer : { ...answer, consumer };
}

/**
 * Called only AFTER the create/send has passed its complete authority boundary (and, for a keyed send, its receipt
 * check). Every listed stage must be this account's, for this surface and operation, with the declared source, and
 * still `stored` (a `published` stage already belongs to a committed post or message and is never reused). Returns
 * what the multipart path's upload step returns for each file, in display order.
 */
export async function resolveComposerMedia({ kind, userId, scope, stagedMedia }, { db = supabaseAdmin } = {}) {
  const parsed = composerStagedMediaSchema(kind).safeParse(stagedMedia);
  if (!parsed.success) throw failure(400, 'attachment_unavailable');
  const { data: hidden, error: hiddenError } = await db.rpc('account_is_hidden', { p_user_id: Number(userId) });
  if (hiddenError || hidden !== false) throw failure(403, 'media_owner_unavailable');
  const targets = parsed.data.items.map((item) => composerStageBinding({ kind, userId, scope, operationId: parsed.data.operationId, slot: item.slot }));
  const rows = await readStages(targets, db);
  return parsed.data.items.map((item, index) => {
    const target = targets[index];
    const row = rows.find((value) => value.request_key === target.key);
    const state = inspectComposerStage(row, target, item.source);
    if (state === 'absent') throw mediaError('media_upload_expired');
    if (state !== 'stored') throw mediaError('media_upload_transient', { reason: 'attachment_status_required' });
    const prefix = intentPrefix(kind, item.source);
    const projected = projectStorageObject({ bucket: row.bucket, objectKey: row.object_key });
    return {
      slot: item.slot, source: item.source, alt: item.alt, isCover: item.isCover,
      publicUrl: projected || roraApiUrl(`/media/owned/${row.object_id}`) || `/media/owned/${row.object_id}`,
      bucket: row.bucket, objectKey: row.object_key, mediaId: row.object_id,
      sha256: row.sha256, mime: normalizeMime(row.mime_type), bytes: Number(row.size_bytes),
      mediaClass: row.intended_use.slice(prefix.length),
    };
  });
}

/**
 * PS-FUNC-API-728 (migration 26): the database gives each composer stage exactly one consuming parent, atomically
 * with the parent insert. A create/send whose insert references a stage another post or message already consumed
 * (two creates raced on one stage) is refused by the insert itself, so nothing of it was written: answer the
 * definite typed conflict (409, stage the file again). Anything else is not this refusal.
 */
export function composerStageConsumedError(error) {
  const text = [error?.message, error?.details, error?.cause?.message].filter(Boolean).join(' ');
  return /\bmedia_upload_already_used\b/.test(text)
    ? mediaError('media_upload_key_conflict', { cause: error, reason: 'media_upload_already_used' })
    : null;
}

