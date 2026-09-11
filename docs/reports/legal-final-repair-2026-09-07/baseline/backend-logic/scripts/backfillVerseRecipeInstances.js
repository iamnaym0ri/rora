// Verse Recipe Instance Backfill — 2026-05-22
//
// One-time backfill that walks every recipe-built Verse, materializes an
// active row in `verse_recipe_instances`, and stamps existing
// `verse_chat_rooms` / `verse_chat_channels` with recipe-origin metadata.
//
// Idempotent: a Verse that already has an active instance row is skipped.
// Existing room/channel stamps are preserved (only NULL stamps are filled
// in), so the script is safe to re-run.
//
// Usage (from backend-logic/):
//   node scripts/backfillVerseRecipeInstances.js --dryRun=1
//   node scripts/backfillVerseRecipeInstances.js
//   node scripts/backfillVerseRecipeInstances.js --verseId=42
//
// Brief: docs/reports/verse-recipe-instance-persistence-architecture-brief-2026-05-22.md

import "dotenv/config";
import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import {
  extractRecipeIdentity,
  insertRecipeInstance,
  getActiveRecipeInstanceForVerse,
  stampVerseChatRoomOrigin,
  stampVerseChatChannelOrigin,
  buildStarterIndex,
  RECIPE_ORIGIN_KIND,
} from "../verseArch/services/recipeInstanceService.js";

function parseArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (const arg of argv) {
    const match = arg.match(/^--([^=]+)=(.*)$/);
    if (match) out[match[1]] = match[2];
  }
  return out;
}

async function listCandidateVerses({ verseIdFilter }) {
  let query = supabase
    .from("verses")
    .select("verse_id, owner_user_id, template_key, builder_config, compiled_payload")
    .order("verse_id", { ascending: true });
  if (verseIdFilter != null) query = query.eq("verse_id", verseIdFilter);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).filter((v) => {
    const recipeFromBuilder = v?.builder_config?.recipe;
    const recipeFromCompiled = v?.compiled_payload?.manifest?.recipe?.key;
    return Boolean(recipeFromBuilder || recipeFromCompiled);
  });
}

async function backfillVerse({ verse, dryRun }) {
  const verseId = Number(verse.verse_id);
  const existing = await getActiveRecipeInstanceForVerse(verseId);
  const summary = {
    verseId,
    recipe_instance_id: existing?.id || null,
    skipped_reason: null,
    rooms_stamped: 0,
    channels_stamped: 0,
    ambiguous: 0,
  };

  const identity = extractRecipeIdentity({
    builderConfig: verse.builder_config,
    compiledPayload: verse.compiled_payload,
  });
  if (!identity.hasRecipe) {
    summary.skipped_reason = "no_recipe_identity";
    return summary;
  }

  let instance = existing;
  if (!instance) {
    if (dryRun) {
      summary.skipped_reason = "dryRun_would_create_instance";
      summary.identity = identity;
      return summary;
    }
    try {
      instance = await insertRecipeInstance({
        verseId,
        identity,
        builderConfig:   verse.builder_config,
        compiledPayload: verse.compiled_payload,
        createdBy:       verse.owner_user_id,
        eligibilityContext: "existing_instance_backfill",
      });
    } catch (err) {
      logger.error({ err, verseId }, "Backfill insertRecipeInstance failed");
      summary.skipped_reason = "insert_failed";
      return summary;
    }
    if (!instance) {
      summary.skipped_reason = "insert_returned_null";
      return summary;
    }
    summary.recipe_instance_id = instance.id;
  }

  const starterIndex = buildStarterIndex(verse.compiled_payload);

  const { data: rooms = [] } = await supabase
    .from("verse_chat_rooms")
    .select("id, name, recipe_instance_id, recipe_origin_key, recipe_origin_kind")
    .eq("verse_id", verseId)
    .eq("status", "active");
  const { data: channels = [] } = await supabase
    .from("verse_chat_channels")
    .select("id, room_id, slug, recipe_instance_id, recipe_origin_key, recipe_origin_kind")
    .eq("verse_id", verseId)
    .eq("status", "active");

  for (const room of rooms) {
    if (room.recipe_instance_id) continue;
    const key = String(room.name || "").trim().toLowerCase();
    const starterRoom = starterIndex ? starterIndex.get(key) : null;
    let originKind = starterRoom ? RECIPE_ORIGIN_KIND.STARTER_SEED : RECIPE_ORIGIN_KIND.BACKFILL_UNKNOWN;
    if (!starterRoom && key === "main") {
      // The compiler always emits a 'main' room; even on a recipe with no
      // starter chatrooms, the 'main' row is recipe-owned.
      originKind = RECIPE_ORIGIN_KIND.STARTER_SEED;
    }
    if (originKind === RECIPE_ORIGIN_KIND.BACKFILL_UNKNOWN) summary.ambiguous += 1;
    if (dryRun) {
      summary.rooms_stamped += 1;
      continue;
    }
    try {
      await stampVerseChatRoomOrigin({
        roomId: room.id,
        recipeInstanceId: instance.id,
        originKey: key,
        originKind,
      });
      summary.rooms_stamped += 1;
    } catch (err) {
      logger.warn({ err, roomId: room.id, verseId }, "Backfill stampVerseChatRoomOrigin failed");
    }
  }

  for (const ch of channels) {
    if (ch.recipe_instance_id) continue;
    const roomKey = (() => {
      const room = rooms.find((r) => Number(r.id) === Number(ch.room_id));
      return room ? String(room.name || "").trim().toLowerCase() : null;
    })();
    const slug = String(ch.slug || "").trim().toLowerCase();
    const starterRoom = roomKey && starterIndex ? starterIndex.get(roomKey) : null;
    const isStarter = !!(starterRoom && starterRoom.channels && starterRoom.channels.get(slug));
    const originKind = isStarter
      ? RECIPE_ORIGIN_KIND.STARTER_SEED
      : RECIPE_ORIGIN_KIND.BACKFILL_UNKNOWN;
    if (!isStarter) summary.ambiguous += 1;
    if (dryRun) {
      summary.channels_stamped += 1;
      continue;
    }
    try {
      await stampVerseChatChannelOrigin({
        channelId: ch.id,
        recipeInstanceId: instance.id,
        originKey: slug || null,
        originKind,
      });
      summary.channels_stamped += 1;
    } catch (err) {
      logger.warn({ err, channelId: ch.id, verseId }, "Backfill stampVerseChatChannelOrigin failed");
    }
  }

  return summary;
}

async function main() {
  const args = parseArgs();
  const dryRun = args.dryRun === "1" || args.dryRun === "true";
  const verseIdFilter = args.verseId ? Number(args.verseId) : null;

  logger.info({ dryRun, verseIdFilter }, "Recipe instance backfill starting");

  let candidates;
  try {
    candidates = await listCandidateVerses({ verseIdFilter });
  } catch (err) {
    logger.error({ err }, "Failed to list candidate verses");
    process.exit(1);
  }

  logger.info({ count: candidates.length }, "Candidate recipe-built verses");

  const totals = {
    processed: 0,
    inserted_or_existing: 0,
    skipped: 0,
    rooms_stamped: 0,
    channels_stamped: 0,
    ambiguous: 0,
  };

  for (const verse of candidates) {
    try {
      const result = await backfillVerse({ verse, dryRun });
      totals.processed += 1;
      if (result.recipe_instance_id) totals.inserted_or_existing += 1;
      if (result.skipped_reason) totals.skipped += 1;
      totals.rooms_stamped += result.rooms_stamped;
      totals.channels_stamped += result.channels_stamped;
      totals.ambiguous += result.ambiguous;
      logger.info(result, "Verse processed");
    } catch (err) {
      logger.error({ err, verseId: verse.verse_id }, "Verse backfill threw");
    }
  }

  logger.info(totals, "Recipe instance backfill complete");
}

main().catch((err) => {
  logger.error({ err }, "Backfill main() failed");
  process.exit(1);
});
