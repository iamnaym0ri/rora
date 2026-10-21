// Reader work create: keyed replay (VERSE-B6 C6-OP.1, option (a)).
//
// A Reader work is published through the generic `create_verse_post` RPC, a
// plain INSERT with no retry coordinate (read from the live catalog, B6 unit
// A). A create whose response is lost and is then retried would publish the
// same work twice. This module closes that for the realistic case — a client
// that retries the SAME operation after an ambiguous response — the same way
// the Showcase typed writer already does: the durable work row carries the
// client's operation key, and a retry finds it before anything is written.
//
// Rules:
//   · the key is OPTIONAL, so an older client keeps today's behaviour exactly;
//   · a present key must be a UUID; anything else is refused, never ignored;
//   · the key is scoped to its author and Verse (`user_id`, `verse_id`), so
//     nobody else's key can ever match;
//   · the same key with a DIFFERENT request is a conflict (409), never a replay
//     of something the client did not send;
//   · the replay check runs before media upload and before the insert, so a
//     retry writes nothing at all.
//
// Limit (recorded in contracts.md C6-OP.1): two CONCURRENT submissions of one
// key can both pass the lookup. The client sends one operation at a time; the
// full guarantee (the existing receipt trigger via `create_verse_post_v2`) is
// option (b), a separate sensitive proposal.

import crypto from "node:crypto";
import { supabase } from "../../shared/db.js";

export const READER_CREATE_INTAKE_FIELD = "readerIntake";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function stableStringify(value) {
  if (value === null || value === undefined || typeof value !== "object") return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

/**
 * The operation key a Reader create carries at `meta.idempotencyKey`.
 * @returns {{ ok: true, key: string|null } | { ok: false }}
 */
export function readReaderCreateKey(meta) {
  const raw = meta && typeof meta === "object" ? meta.idempotencyKey : undefined;
  if (raw === undefined || raw === null || raw === "") return { ok: true, key: null };
  const key = String(raw).trim().toLowerCase();
  return UUID_RE.test(key) ? { ok: true, key } : { ok: false };
}

/**
 * What "the same request" means: the Reader fields exactly as the client sent
 * them (never the normalized copy, which carries server-stamped values such as
 * `publishedAt`), the body, the visibility and the media descriptors the client
 * declared. Uploaded bytes are not hashed (they are not re-uploaded on a replay).
 */
export function readerCreateRequestHash({ caption, visibility, reader, mediaMeta }) {
  const canonical = stableStringify({
    caption: String(caption || ""),
    visibility: String(visibility || "public"),
    reader: reader || null,
    mediaMeta: Array.isArray(mediaMeta) ? mediaMeta : null,
  });
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function readerIntakeMetadata({ key, requestHash }) {
  return { [READER_CREATE_INTAKE_FIELD]: { key, requestHash } };
}

/** The work this author already created in this Verse with this key, if any. */
export async function findReaderCreateReplay({ verseId, userId, key, db = supabase }) {
  const { data, error } = await db
    .from("rora_posts")
    .select("*")
    .eq("verse_id", String(verseId))
    .eq("user_id", Number(userId))
    .contains("metadata", { [READER_CREATE_INTAKE_FIELD]: { key } })
    .limit(1);
  if (error) throw error;
  return Array.isArray(data) ? data[0] || null : null;
}

/** "replay" when the stored request matches, "mismatch" otherwise. */
export function classifyReaderCreateReplay(prior, requestHash) {
  const stored = prior?.metadata?.[READER_CREATE_INTAKE_FIELD]?.requestHash;
  return stored && stored === requestHash ? "replay" : "mismatch";
}
