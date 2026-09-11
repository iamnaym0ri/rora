import "dotenv/config";
import pg from "pg";
import { supabaseAdmin } from "../shared/supabaseAdmin.js";

const apply = process.argv.includes("--apply");
const connectionString = String(process.env.DATABASE_URL || "").trim();
const supabaseUrl = String(process.env.SUPABASE_URL || "").trim();
const bucket = String(process.env.SUPABASE_MEDIA_BUCKET || "rora-media").trim();

if (!connectionString || !supabaseUrl || !bucket) {
  throw new Error("DATABASE_URL, SUPABASE_URL, and SUPABASE_MEDIA_BUCKET are required");
}

const supabaseOrigin = new URL(supabaseUrl).origin;
const publicPathPrefix = `/storage/v1/object/public/${bucket}/`;

function sanitizePathChunk(value, fallback = "asset") {
  const clean = String(value || "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return clean || fallback;
}

function parseOwnedObjectKey(rawUrl, expectedPrefix) {
  const text = String(rawUrl || "").trim();
  if (!text) return null;
  try {
    const parsed = new URL(text);
    if (parsed.origin !== supabaseOrigin || !parsed.pathname.startsWith(publicPathPrefix)) return null;
    const encodedKey = parsed.pathname.slice(publicPathPrefix.length);
    const objectKey = decodeURIComponent(encodedKey).replace(/^\/+/, "");
    if (!objectKey || objectKey.includes("\0") || objectKey.split("/").includes("..")) return null;
    return objectKey.startsWith(expectedPrefix) ? objectKey : null;
  } catch {
    return null;
  }
}

async function objectExists(objectKey) {
  const slash = objectKey.lastIndexOf("/");
  if (slash <= 0 || slash === objectKey.length - 1) return false;
  const folder = objectKey.slice(0, slash);
  const filename = objectKey.slice(slash + 1);
  const { data, error } = await supabaseAdmin.storage
    .from(bucket)
    .list(folder, { limit: 2, search: filename });
  if (error) throw error;
  return (data || []).some((entry) => entry?.name === filename);
}

function attachmentRows(row) {
  if (Array.isArray(row?.attachments)) return row.attachments;
  return Array.isArray(row?.meta?.attachments) ? row.meta.attachments : [];
}

function mediaUrls(media) {
  const rows = Array.isArray(media?.visualMedia)
    ? media.visualMedia
    : (Array.isArray(media) ? media : []);
  return rows.map((entry) => (
    typeof entry === "string" ? entry : entry?.url || entry?.src || null
  )).filter(Boolean);
}

const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
});

await client.connect();

const report = {
  mode: apply ? "apply" : "audit",
  mainMessages: { scannedRows: 0, eligibleRows: 0, eligibleObjects: 0, missingObjects: 0, updatedRows: 0 },
  mainPosts: { scannedRows: 0, eligibleRows: 0, eligibleObjects: 0, missingObjects: 0, updatedRows: 0 },
};

try {
  const { rows: messages } = await client.query(`
    SELECT id, thread_id, sender_id, meta, attachments
      FROM main_messages
     WHERE jsonb_typeof(COALESCE(attachments, meta->'attachments')) = 'array'
  `);
  report.mainMessages.scannedRows = messages.length;

  const messageUpdates = [];
  for (const row of messages) {
    const expectedPrefix = `main/messages/${sanitizePathChunk(row.thread_id, "thread")}/${sanitizePathChunk(row.sender_id, "user")}/`;
    const attachments = attachmentRows(row);
    let rowChanged = false;
    const nextAttachments = [];
    for (const attachment of attachments) {
      if (!attachment || typeof attachment !== "object" || Array.isArray(attachment)) {
        nextAttachments.push(attachment);
        continue;
      }
      if (attachment.storageProvider || attachment.storageObjectKey) {
        nextAttachments.push(attachment);
        continue;
      }
      const objectKey = parseOwnedObjectKey(attachment.url, expectedPrefix);
      if (!objectKey) {
        nextAttachments.push(attachment);
        continue;
      }
      if (!(await objectExists(objectKey))) {
        report.mainMessages.missingObjects += 1;
        nextAttachments.push(attachment);
        continue;
      }
      report.mainMessages.eligibleObjects += 1;
      rowChanged = true;
      nextAttachments.push({
        ...attachment,
        storageProvider: "supabase",
        storageBucket: bucket,
        storageObjectKey: objectKey,
      });
    }
    if (!rowChanged) continue;
    report.mainMessages.eligibleRows += 1;
    messageUpdates.push({
      id: row.id,
      attachments: nextAttachments,
      meta: { ...(row.meta && typeof row.meta === "object" ? row.meta : {}), attachments: nextAttachments },
    });
  }

  const { rows: posts } = await client.query(`
    SELECT id, user_id, media, metadata
      FROM rora_posts
     WHERE verse_type IS NULL AND media IS NOT NULL
  `);
  report.mainPosts.scannedRows = posts.length;

  const postUpdates = [];
  for (const row of posts) {
    const expectedPrefix = `shell/posts/${String(row.user_id)}/`;
    const metadata = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
    const existing = Array.isArray(metadata.storageObjects) ? metadata.storageObjects : [];
    const known = new Set(existing.map((entry) => `${entry?.bucket || ""}:${entry?.objectKey || ""}`));
    const additions = [];
    for (const url of mediaUrls(row.media)) {
      const objectKey = parseOwnedObjectKey(url, expectedPrefix);
      if (!objectKey || known.has(`${bucket}:${objectKey}`)) continue;
      if (!(await objectExists(objectKey))) {
        report.mainPosts.missingObjects += 1;
        continue;
      }
      known.add(`${bucket}:${objectKey}`);
      additions.push({ bucket, objectKey });
      report.mainPosts.eligibleObjects += 1;
    }
    if (additions.length === 0) continue;
    report.mainPosts.eligibleRows += 1;
    postUpdates.push({
      id: row.id,
      metadata: { ...metadata, storageObjects: [...existing, ...additions] },
    });
  }

  if (apply) {
    await client.query("BEGIN");
    try {
      for (const row of messageUpdates) {
        const result = await client.query(`
          UPDATE main_messages
             SET attachments = $1::jsonb,
                 meta = $2::jsonb
           WHERE id = $3
        `, [JSON.stringify(row.attachments), JSON.stringify(row.meta), row.id]);
        report.mainMessages.updatedRows += result.rowCount;
      }
      for (const row of postUpdates) {
        const result = await client.query(`
          UPDATE rora_posts
             SET metadata = $1::jsonb
           WHERE id = $2
        `, [JSON.stringify(row.metadata), row.id]);
        report.mainPosts.updatedRows += result.rowCount;
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  await client.end();
}
