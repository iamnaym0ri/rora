/* eslint-disable no-console */
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import mime from "mime-types";
import { createClient } from "@supabase/supabase-js";

// ---------- env ----------
const {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_MEDIA_BUCKET = "rora-media",

  UPLOADS_DIR,               // path to legacy uploads folder (recommended)
  LEGACY_UPLOADS_BASE_URL,   // optional: old server base url to fetch /uploads/... if you don't have local backups

  DRY_RUN = "true",
  LIMIT = "0",               // 0 = no limit
  BATCH_SIZE = "250",        // how many DB rows to pull per page
} = process.env;

if (!SUPABASE_URL) throw new Error("Missing SUPABASE_URL");
if (!SUPABASE_SERVICE_ROLE_KEY) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

const dryRun = DRY_RUN.toLowerCase() === "true";
const limit = Number(LIMIT || 0);
const batchSize = Math.max(1, Number(BATCH_SIZE || 250));

// ---------- supabase admin ----------
const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// ---------- helpers ----------
function isLegacyUploadsUrl(u) {
  return typeof u === "string" && u.startsWith("/uploads/");
}

function legacyFilename(u) {
  return u.replace("/uploads/", "").split("?")[0];
}

function guessMime(filename) {
  const mt = mime.lookup(filename);
  return mt || "application/octet-stream";
}

async function readLocalFile(filename) {
  if (!UPLOADS_DIR) return null;
  const p = path.join(UPLOADS_DIR, filename);
  try {
    return await fs.readFile(p);
  } catch {
    return null;
  }
}

async function fetchRemoteFile(filename) {
  if (!LEGACY_UPLOADS_BASE_URL) return null;
  const url = `${LEGACY_UPLOADS_BASE_URL.replace(/\/$/, "")}/uploads/${filename}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return Buffer.from(arr);
  } catch {
    return null;
  }
}

async function getFileBuffer(filename) {
  const local = await readLocalFile(filename);
  if (local) return local;

  const remote = await fetchRemoteFile(filename);
  if (remote) return remote;

  return null;
}

async function uploadToBucket({ buffer, filename, folder }) {
  const contentType = guessMime(filename);
  const objectKey = `${folder}/${Date.now()}-${crypto.randomUUID()}-${filename}`;

  if (dryRun) {
    return {
      publicUrl: `DRY_RUN:///${SUPABASE_MEDIA_BUCKET}/${objectKey}`,
      objectKey,
    };
  }

  const { error } = await sb.storage
    .from(SUPABASE_MEDIA_BUCKET)
    .upload(objectKey, buffer, { contentType, upsert: false });

  if (error) throw error;

  const { data } = sb.storage.from(SUPABASE_MEDIA_BUCKET).getPublicUrl(objectKey);
  return {
    publicUrl: data.publicUrl,
    objectKey,
  };
}

async function ensureUploaded(url, { folder }, cache) {
  if (!isLegacyUploadsUrl(url)) return { url, objectKey: null };

  const filename = legacyFilename(url);
  if (cache.has(filename)) {
    const hit = cache.get(filename);
    return { url: hit.publicUrl, objectKey: hit.objectKey };
  }

  const buf = await getFileBuffer(filename);
  if (!buf) {
    console.warn("⚠️ Missing legacy file, skipping:", filename);
    return { url, objectKey: null };
  }

  const uploaded = await uploadToBucket({ buffer: buf, filename, folder });
  cache.set(filename, uploaded);
  console.log("✅ Uploaded:", filename, "→", uploaded.publicUrl);

  return { url: uploaded.publicUrl, objectKey: uploaded.objectKey };
}

// Scan a JSON-ish "media" value for legacy urls and rewrite them
async function migrateMediaJson(media, { folder }, cache) {
  if (!media) return { next: media, changed: false };

  const arr = Array.isArray(media) ? media : [media];
  let changed = false;

  const out = [];
  for (const item of arr) {
    // If item isn't an object, just keep it
    if (!item || typeof item !== "object") {
      out.push(item);
      continue;
    }

    const url = item.url;

    // Only rewrite if url is a legacy /uploads/ url
    if (isLegacyUploadsUrl(url)) {
      const up = await ensureUploaded(url, { folder }, cache);

      // Only treat as changed if url actually changed
      const didRewrite = up.url !== url;

      out.push({
        ...item,
        url: up.url,
        storagePath: item.storagePath || up.objectKey || null,
      });

      if (didRewrite) changed = true;
    } else {
      out.push(item);
    }
  }

  return { next: Array.isArray(media) ? out : out[0], changed };
}

async function migrateUrlString(u, { folder }, cache) {
  if (!isLegacyUploadsUrl(u)) return { next: u, changed: false };
  const up = await ensureUploaded(u, { folder }, cache);
  return { next: up.url, changed: up.url !== u };
}

async function migrateShellMediaJson(media, { folder }, cache) {
  if (!media || typeof media !== "object" || Array.isArray(media)) {
    return { next: media, changed: false };
  }

  const vm = Array.isArray(media.visualMedia) ? media.visualMedia : null;
  if (!vm) return { next: media, changed: false };

  let changed = false;
  const nextVm = [];

  for (const entry of vm) {
    // visualMedia can be ["string"] or sometimes [{url:""}] depending on old code. Support both.
    if (typeof entry === "string") {
      const r = await migrateUrlString(entry, { folder }, cache);
      nextVm.push(r.next);
      if (r.changed) changed = true;
    } else if (entry && typeof entry === "object" && typeof entry.url === "string") {
      const r = await migrateUrlString(entry.url, { folder }, cache);
      nextVm.push({ ...entry, url: r.next, storagePath: entry.storagePath || null });
      if (r.changed) changed = true;
    } else {
      nextVm.push(entry);
    }
  }

  if (!changed) return { next: media, changed: false };
  return { next: { ...media, visualMedia: nextVm }, changed: true };
}

// ---------- paginated fetch helper ----------
async function fetchInPages({ table, select, whereFn }) {
  let from = 0;
  let all = [];
  while (true) {
    const to = from + batchSize - 1;

    let q = sb.from(table).select(select).range(from, to);
    if (whereFn) q = whereFn(q);

    const { data, error } = await q;
    if (error) throw error;

    if (!data?.length) break;

    all = all.concat(data);

    if (limit && all.length >= limit) {
      all = all.slice(0, limit);
      break;
    }

    if (data.length < batchSize) break;
    from += batchSize;
  }
  return all;
}

// ---------- per-table migrations ----------
async function migrateUserProfiles(cache) {
  console.log("\n== Migrating user_profiles ==");

  const rows = await fetchInPages({
    table: "user_profiles",
    select: "id, profile_picture, banner_picture",
    whereFn: (q) =>
      q.or("profile_picture.like./uploads/%,banner_picture.like./uploads/%"),
  });

  console.log("Found rows:", rows.length);

  for (const r of rows) {
    let nextPfp = r.profile_picture;
    let nextBanner = r.banner_picture;

    if (isLegacyUploadsUrl(r.profile_picture)) {
      const up = await ensureUploaded(r.profile_picture, { folder: `legacy/users/${r.id}/pfp` }, cache);
      nextPfp = up.url;
    }
    if (isLegacyUploadsUrl(r.banner_picture)) {
      const up = await ensureUploaded(r.banner_picture, { folder: `legacy/users/${r.id}/banner` }, cache);
      nextBanner = up.url;
    }

    if (nextPfp === r.profile_picture && nextBanner === r.banner_picture) continue;

    console.log("→ Updating user_profiles:", r.id);
    if (!dryRun) {
      const { error } = await sb
        .from("user_profiles")
        .update({ profile_picture: nextPfp, banner_picture: nextBanner })
        .eq("id", r.id);

      if (error) throw error;
    }
  }
}

async function migrateRoraPostsMedia(cache) {
  console.log("\n== Migrating rora_posts.media (jsonb) ==");

  const rows = await fetchInPages({
    table: "rora_posts",
    select: "id, media",
    whereFn: (q) => q.not("media", "is", null),
  });

  const candidates = rows.filter((r) => JSON.stringify(r.media || "").includes("/uploads/"));
  console.log("Found candidates:", candidates.length);

  for (const r of candidates) {
    const media = r.media;

    // detect "shell-style" media payload: { visualMedia: [...] }
    const isShellShape =
      media &&
      typeof media === "object" &&
      !Array.isArray(media) &&
      Array.isArray(media.visualMedia);

    const folder = isShellShape
      ? `legacy/shell/posts/${r.id}`
      : `legacy/verse/posts/${r.id}`;

    let next = media;
    let changed = false;

    if (isShellShape) {
      ({ next, changed } = await migrateShellMediaJson(media, { folder }, cache));
    } else {
      // verse-style (array/object of {url:"..."}) or any legacy url in item.url
      ({ next, changed } = await migrateMediaJson(media, { folder }, cache));
    }

    if (!changed) continue;

    console.log("→ Updating rora_posts.media:", r.id);
    if (!dryRun) {
      const { error } = await sb
        .from("rora_posts")
        .update({ media: next })
        .eq("id", r.id);

      if (error) throw error;
    }
  }
}

async function migrateVerseSubAccountsProfileData(cache) {
  console.log("\n== Migrating verse_sub_accounts.profiledata (jsonb) ==");

  const COL = "profiledata"; // <- your column name

  const rows = await fetchInPages({
    table: "verse_sub_accounts",
    select: `id, ${COL}`,
    whereFn: (q) => q.not(COL, "is", null),
  });

  const candidates = rows.filter((r) => {
    const v = r[COL];
    return JSON.stringify(v || "").includes("/uploads/");
  });

  console.log("Found candidates:", candidates.length);

  for (const r of candidates) {
    let pd = r[COL];
    if (!pd) continue;

    // If it somehow comes back as a string instead of an object, handle it
    if (typeof pd === "string") {
      try {
        pd = JSON.parse(pd);
      } catch {
        continue;
      }
    }

    if (typeof pd !== "object" || Array.isArray(pd)) continue;

    let changed = false;
    const next = { ...pd };

    // migrate pfp
    if (typeof next.pfp === "string") {
      const m = await migrateUrlString(next.pfp, { folder: `legacy/verse_sub_accounts/${r.id}/pfp` }, cache);
      if (m.changed) {
        next.pfp = m.next;
        changed = true;
      }
    }

    // migrate banner
    if (typeof next.banner === "string") {
      const m = await migrateUrlString(next.banner, { folder: `legacy/verse_sub_accounts/${r.id}/banner` }, cache);
      if (m.changed) {
        next.banner = m.next;
        changed = true;
      }
    }

    if (!changed) continue;

    console.log("→ Updating verse_sub_accounts:", r.id);

    if (!dryRun) {
      const { error } = await sb
        .from("verse_sub_accounts")
        .update({ [COL]: next })
        .eq("id", r.id);

      if (error) throw error;
    }
  }
}

// ---------- main ----------
async function main() {
  const cache = new Map(); // filename -> { publicUrl, objectKey }

  console.log("DRY_RUN =", dryRun);
  console.log("UPLOADS_DIR =", UPLOADS_DIR || "(none)");
  console.log("LEGACY_UPLOADS_BASE_URL =", LEGACY_UPLOADS_BASE_URL || "(none)");
  console.log("BUCKET =", SUPABASE_MEDIA_BUCKET);
  console.log("BATCH_SIZE =", batchSize);
  console.log("LIMIT =", limit || "(none)");

  await migrateUserProfiles(cache);
  await migrateRoraPostsMedia(cache);
  await migrateVerseSubAccountsProfileData(cache);

  console.log("\n✅ Migration complete.");
  if (dryRun) console.log("NOTE: DRY_RUN was true, so no DB writes or uploads occurred.");
}

main().catch((e) => {
  console.error("❌ Migration failed:", e);
  process.exit(1);
});
