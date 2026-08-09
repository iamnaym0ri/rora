#!/usr/bin/env node
// Showcase Wall — legacy Work media backfill (OPERATOR SCRIPT).
//
// Moves historical main Work images out of the world-readable media bucket and
// into Resource Core, so a Members or Private Work stops depending on a
// permanent public URL. It is deliberately a separate operator tool rather than
// an automatic migration, because it moves bytes.
//
// ─── Safety contract ─────────────────────────────────────────────────────────
//
//   · DRY RUN BY DEFAULT. `--apply` is required to write anything.
//   · RESUMABLE. A Work that already carries `coverResourceId` is skipped, so an
//     interrupted run is re-runnable with no special recovery.
//   · IDEMPOTENT. The intake key is derived deterministically from
//     (verseId, workId, legacy object path), so a re-run reuses the SAME
//     Resource row and never uploads a second copy of the bytes.
//   · NON-DESTRUCTIVE. The legacy object is never deleted and `rora_posts.media`
//     is never cleared. Rollback is: clear `metadata.showcase.coverResourceId`
//     on the affected Works; the original media is still exactly where it was.
//   · ORDERED. Bytes are uploaded and the Resource row is durably accepted
//     BEFORE the Work is pointed at it. A failure between the two leaves a
//     staged Resource and an unchanged Work — never a Work pointing at nothing.
//   · AUDITED. Every applied Work writes a `showcase.work.media_backfill`
//     verse_audit_events row.
//
// ─── Usage ───────────────────────────────────────────────────────────────────
//
//   node backend-logic/scripts/showcaseLegacyMediaBackfill.mjs --verse=195
//   node backend-logic/scripts/showcaseLegacyMediaBackfill.mjs --verse=195 --apply
//
// Options:
//   --verse=<id>     REQUIRED. One Verse per run; there is no "all Verses" mode.
//   --apply          Perform the migration. Without it, nothing is written.
//   --limit=<n>      Process at most n Works (default 25). Keeps a run bounded.
//   --only=<id,id>   Restrict to specific Work ids.

import crypto from "node:crypto";

import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import { uploadResourceObject } from "../shared/resourceStorage.js";
import * as verseResourceModel from "../verseArch/resources/verseResourceModel.js";
import { readImageIntrinsics } from "../verseArch/resources/imageIntrinsics.js";
import { getActiveRecipeInstanceForVerse } from "../verseArch/services/recipeInstanceService.js";
import { isShowcaseRecipeInstance } from "../verseArch/recipes/showcaseMetadata.js";
import {
  SHOWCASE_WORK_IMAGE_AUTHORITY,
  SHOWCASE_WORK_IMAGE_RENDITION,
} from "../verseArch/recipes/showcaseRuntimeService.js";

const args = new Map(
  process.argv.slice(2).map((raw) => {
    const [key, value = "true"] = raw.replace(/^--/, "").split("=");
    return [key, value];
  }),
);

const verseId = Number(args.get("verse"));
const apply = args.get("apply") === "true";
const limit = Math.max(1, Math.min(500, Number(args.get("limit")) || 25));
const only = new Set(String(args.get("only") || "").split(",").map((s) => s.trim()).filter(Boolean));

if (!Number.isSafeInteger(verseId) || verseId <= 0) {
  console.error("A --verse=<id> is required. Refusing to run against an unspecified Verse.");
  process.exit(2);
}

function legacyUrl(row) {
  const media = Array.isArray(row?.media) ? row.media : [];
  for (const entry of media) {
    const url = String(entry?.url || entry?.src || "").trim();
    if (url) return url;
  }
  return "";
}

// Deterministic, namespaced per Work AND per source object, so re-running is a
// replay rather than a second upload, and re-pointing a Work at a different
// legacy object still gets its own Resource.
function intakeKey(workId, sourceUrl) {
  return crypto.createHash("sha256")
    .update(`showcase.media.backfill\0${verseId}\0${workId}\0${sourceUrl}`, "utf8")
    .digest("hex")
    .slice(0, 40);
}

function deterministicResourceId(key) {
  const hex = crypto.createHash("sha256")
    .update(`${SHOWCASE_WORK_IMAGE_AUTHORITY}.backfill\0${verseId}\0${key}`, "utf8")
    .digest("hex").slice(0, 32).split("");
  hex[12] = "5";
  hex[16] = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

async function main() {
  const instance = await getActiveRecipeInstanceForVerse(verseId);
  if (!instance || instance.status !== "active" || !isShowcaseRecipeInstance(instance)) {
    console.error(`Verse ${verseId} is not an active gallery_showcase.showcase_wall Verse. Refusing.`);
    process.exit(2);
  }
  const { data: verse, error: verseError } = await supabase
    .from("verses").select("verse_id, owner_user_id").eq("verse_id", verseId).maybeSingle();
  if (verseError) throw verseError;
  if (!verse) { console.error(`Verse ${verseId} not found.`); process.exit(2); }

  const { data: rows, error } = await supabase
    .from("rora_posts")
    .select("id, user_id, verse_id, verse_subaccount_id, media, visibility, metadata, updated_at")
    .eq("verse_id", String(verseId))
    .contains("metadata", { showcase: { kind: "work" } })
    .order("id", { ascending: true })
    .limit(500);
  if (error) throw error;

  const candidates = (rows || []).filter((row) => {
    if (only.size && !only.has(String(row.id))) return false;
    const showcase = row?.metadata?.showcase;
    if (!showcase || typeof showcase !== "object") return false;
    // Already canonical — resumability lives here.
    if (String(showcase.coverResourceId || "").trim()) return false;
    return Boolean(legacyUrl(row));
  }).slice(0, limit);

  const protectedCount = candidates.filter((row) => String(row.visibility).toLowerCase() !== "public").length;
  console.log(`\nShowcase legacy media backfill — Verse ${verseId}`);
  console.log(`  mode                 : ${apply ? "APPLY" : "DRY RUN (nothing will be written)"}`);
  console.log(`  Showcase Works found : ${(rows || []).length}`);
  console.log(`  needing migration    : ${candidates.length} (${protectedCount} Members/Private — currently failing closed in the UI)`);
  if (!candidates.length) { console.log("\nNothing to do.\n"); return; }

  let migrated = 0;
  let skipped = 0;
  for (const row of candidates) {
    const sourceUrl = legacyUrl(row);
    const key = intakeKey(row.id, sourceUrl);
    const resourceId = deterministicResourceId(key);
    const label = `work ${row.id} (${row.visibility})`;

    if (!apply) {
      console.log(`  · ${label} → would stage Resource ${resourceId} from ${sourceUrl.slice(0, 80)}`);
      continue;
    }

    try {
      // A previous run may already have staged these exact bytes.
      const existing = await verseResourceModel.getResourceById({ resourceId, verseId });
      let stored = existing;

      if (!stored) {
        const response = await fetch(sourceUrl);
        if (!response.ok) throw new Error(`source fetch failed: ${response.status}`);
        const buffer = Buffer.from(await response.arrayBuffer());
        const mimetype = response.headers.get("content-type") || "image/jpeg";
        if (!mimetype.startsWith("image/")) throw new Error(`source is not an image (${mimetype})`);
        const file = { buffer, mimetype, size: buffer.length, originalname: `work-${row.id}` };
        const intrinsics = readImageIntrinsics(buffer);

        const storage = await uploadResourceObject({
          file, accessMode: "private", verseId,
          folder: `verse/${verseId}/resources/showcase`,
        });
        const created = await verseResourceModel.createResource({
          id: resourceId,
          verse_id: verseId,
          recipe_instance_id: instance.id,
          resource_type: "image",
          title: "Showcase work image",
          description: null,
          url: null,
          visibility: "members",
          status: "active",
          moderation_status: "clean",
          checksum: crypto.createHash("sha256").update(buffer).digest("hex"),
          created_by_user_id: row.user_id,
          created_by_subaccount_id: row.verse_subaccount_id,
          storage_bucket: storage.storage_bucket,
          storage_object_key: storage.storage_object_key,
          storage_public_url: null,
          storage_access_mode: "private",
          mime_type: mimetype,
          size_bytes: buffer.length,
          original_filename: null,
          metadata: {
            authority: SHOWCASE_WORK_IMAGE_AUTHORITY,
            showcaseSlot: "main",
            bindingStatus: "staged",
            backfilledFrom: sourceUrl,
            ...(intrinsics ? { width: intrinsics.width, height: intrinsics.height } : {}),
          },
        });
        if (!created?.ok) throw new Error(`resource insert failed: ${created?.code || "unknown"}`);
        stored = created.resource;
      }

      // Only NOW is the Work pointed at durable bytes. The conditional update
      // means a concurrent canonical save always wins over this backfill.
      const nextShowcase = { ...row.metadata.showcase, coverResourceId: String(stored.id) };
      const { data: updated, error: updateError } = await supabase
        .from("rora_posts")
        .update({ metadata: { ...row.metadata, showcase: nextShowcase } })
        .eq("id", row.id)
        .eq("verse_id", String(verseId))
        .is("metadata->showcase->>coverResourceId", null)
        .select("id")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) { skipped += 1; console.log(`  · ${label} — already claimed by another writer, skipped`); continue; }

      await verseResourceModel.updateResourceRow({
        resourceId: String(stored.id), verseId,
        patch: { metadata: { ...(stored.metadata || {}), bindingStatus: "bound", boundSlots: ["main"] } },
      });
      await supabase.from("verse_audit_events").insert({
        verse_id: verseId,
        actor_user_id: verse.owner_user_id,
        event_type: "showcase.work.media_backfill",
        entity_type: "showcase_work",
        entity_id: String(row.id),
        summary: "Showcase work media migrated into Resource Core",
        metadata: { resourceId: String(stored.id), renditionKey: SHOWCASE_WORK_IMAGE_RENDITION, sourceRetained: true },
      });
      migrated += 1;
      console.log(`  ✓ ${label} → Resource ${stored.id}`);
    } catch (err) {
      // The legacy object is untouched and the Work still renders exactly as it
      // did, so a failure here is always safe to retry.
      logger.warn({ err, verseId, workId: row.id }, "Showcase media backfill failed for one work");
      console.log(`  ✗ ${label} — ${err?.message || err} (left unchanged, safe to retry)`);
    }
  }

  console.log(`\n${apply ? `Migrated ${migrated}, skipped ${skipped}.` : "Dry run complete — nothing was written."}`);
  console.log("Legacy objects were NOT deleted. Delete them only after an independent");
  console.log("check confirms every referencing Work resolves through the Resource gate.\n");
}

main().catch((err) => {
  logger.error({ err }, "Showcase media backfill aborted");
  console.error(err);
  process.exit(1);
});
