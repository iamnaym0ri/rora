// Minimal synthetic rows for the media-safety rehearsals: people, a Main
// conversation, a Verse DM, a Verse chat channel, owned media objects with
// their upload stages and storage rows. No person's data; ids are high and
// fixed per proof so a failure is easy to read.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const sha = (text) => createHash("sha256").update(String(text)).digest("hex");
export const MIGRATIONS = [
  "01_media_admissions", "02_delivery_order", "03_delivery_order_backfill", "04_admission_holds",
  "05_unread_visibility", "06_release_outbox", "07_release", "08_automated_decision", "09_human_decisions",
  "10_operation_cancellation", "11_screening_results", "12_storage_quicktime", "13_child_safety", "14_media_worker_role",
  "15_stage_lifetime",
];
export const sqlFile = (name, { rollback = false } = {}) =>
  readFileSync(new URL(`../../scripts/sql/MEDIA_SAFETY_2026-10-06_${name}${rollback ? ".rollback" : ""}.sql`, import.meta.url), "utf8");
export const sqlPath = (name, { rollback = false } = {}) =>
  new URL(`../../scripts/sql/MEDIA_SAFETY_2026-10-06_${name}${rollback ? ".rollback" : ""}.sql`, import.meta.url).pathname;

/** Apply migrations by short name (in the order given) through psql as `postgres`. */
export function applyMigrations(env, database, names, { rollback = false } = {}) {
  for (const name of names) env.psql(database, sqlFile(name, { rollback }));
}

export async function seedPeople(c, ids) {
  for (const id of ids) {
    await c.query(`INSERT INTO public.rora (id, username, name, email, password, birth_date) OVERRIDING SYSTEM VALUE
      VALUES ($1::int, 'ms_user_' || $1::text, 'MS user ' || $1::text, 'ms' || $1::text || '@rehearsal.invalid', 'synthetic', '1990-01-01')
      ON CONFLICT (id) DO NOTHING`, [id]);
  }
}

export async function seedMainThread(c, { threadId, userIds, lastReadAt = "2026-01-01T00:00:00Z", kind = "dm" }) {
  await c.query(`INSERT INTO public.main_message_threads (id, kind, meta) OVERRIDING SYSTEM VALUE VALUES ($1, $2, '{}') ON CONFLICT (id) DO NOTHING`, [threadId, kind]);
  for (const userId of userIds) {
    await c.query(`INSERT INTO public.main_message_participants (thread_id, user_id, joined_at, last_read_at)
      VALUES ($1, $2, '2025-12-01T00:00:00Z', $3) ON CONFLICT DO NOTHING`, [threadId, userId, lastReadAt]);
  }
}

/** The storage bucket production serves message media from (row only; no bytes). */
export async function seedBucket(c, { allowed = ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/webm"] } = {}) {
  await c.query(`INSERT INTO storage.buckets (id, name, public, allowed_mime_types) VALUES ('rora-media', 'rora-media', false, $1)
    ON CONFLICT (id) DO NOTHING`, [allowed]);
}

/**
 * An owned object as the upload path leaves it: owned_media_objects +
 * media_upload_stages (stored) + storage.objects metadata.
 */
export async function seedObject(c, { ownerId, key, mime = "image/jpeg", bytes = 1234, content = key, status = "stored" }) {
  const digest = sha(content);
  const object = (await c.query(`INSERT INTO public.owned_media_objects (bucket, object_key, owner_user_id, audience)
    VALUES ('rora-media', $1, $2, 'owner') RETURNING id`, [key, ownerId])).rows[0];
  await c.query(`INSERT INTO public.media_upload_stages (request_key, object_id, bucket, object_key, owner_user_id, authority,
      intended_use, intended_audience, sha256, size_bytes, mime_type, status)
    VALUES ($1, $2, 'rora-media', $3, $4, 'owned', 'message', 'owner', $5, $6, $7, $8)`,
  [`ms-${key}`, object.id, key, ownerId, digest, bytes, mime, status]);
  await c.query(`INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ('rora-media', $1, $2)`,
    [key, { size: bytes, mimetype: mime }]);
  return { id: object.id, key, sha256: digest, mime, bytes, url: `/media/owned/${object.id}` };
}

/** Insert exactly as the deployed (pre-admission) API's addMessageInDb does: no admission metadata. */
export async function insertOldApiMainMessage(c, { threadId, senderId, body = "[attachment]", attachments = null, extraMeta = {}, operation = null }) {
  const meta = { ...extraMeta, ...(attachments ? { attachments } : {}) };
  const r = await c.query(`INSERT INTO public.main_messages (thread_id, sender_id, body, meta, attachments, created_at, client_operation_id, client_request_hash)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
  [threadId, senderId, body, meta, attachments ? JSON.stringify(attachments) : null, new Date().toISOString(),
    operation?.id || null, operation ? sha(`req:${operation.id}`) : null]);
  return r.rows[0];
}

export async function seedVerse(c, { userIds, verseType = "ms_rehearsal", subaccountBase = 7_700_000 }) {
  const subs = {};
  for (const [i, userId] of userIds.entries()) {
    const id = subaccountBase + i;
    await c.query(`INSERT INTO public.verse_sub_accounts (id, user_id, versetype, profiledata) OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, '{}')
      ON CONFLICT (id) DO NOTHING`, [id, userId, verseType]);
    subs[userId] = id;
  }
  return { verseType, subs };
}

export async function seedDmThread(c, { threadId, verseType, subaccountIds, lastReadAt = "2026-01-01T00:00:00Z" }) {
  await c.query(`INSERT INTO public.dm_threads (id, verse_type, is_group) VALUES ($1, $2, false) ON CONFLICT (id) DO NOTHING`, [threadId, verseType]);
  for (const sub of subaccountIds) {
    await c.query(`INSERT INTO public.dm_members (thread_id, subaccount_id, last_read_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [threadId, sub, lastReadAt]);
  }
}
