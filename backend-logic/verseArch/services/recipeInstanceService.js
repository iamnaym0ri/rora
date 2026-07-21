// Verse Recipe Instance Persistence — 2026-05-22
//
// Service layer that turns the compiler's manifest snapshot into a durable
// `verse_recipe_instances` row, stamps recipe-origin metadata on generated
// rooms/channels, and answers the read questions the frontend needs:
//   * which recipe instance powers this verse?
//   * which live rooms/channels were seeded by it?
//   * is the live state drifting from the starter manifest?
//
// This module is the single writer of recipe instances. The verse-create
// handler calls `createRecipeInstanceForNewVerse`; the operational presentation
// seam updates only its bounded runtime flag; the recipeState handler and the
// backfill script call the read helpers. No other code path should write
// verse_recipe_instances rows.
//
// Audit:
//   Every mutation emits a `verse_owner_audit_events` row via the existing
//   ownerAuditService, using the new RECIPE_* action constants. Read paths
//   never audit.
//
// Source brief:
//   docs/reports/verse-recipe-instance-persistence-architecture-brief-2026-05-22.md

import crypto from "crypto";
import { createRequire } from "module";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { recordOwnerAuditEvent } from "../controlPlane/ownerAuditService.js";
import {
  CHANNEL_HUB_PERSISTED_PRESENTATION,
  CHANNEL_HUB_PRESENTATION,
  CHANNEL_HUB_PRESENTATION_OPERATOR,
  CHANNEL_HUB_RECIPE_KEY,
  nextChannelHubPresentationRuntimeFlags,
} from "../channelHub/presentationSelection.js";

const requireCjs = createRequire(import.meta.url);
const templateCompiler = requireCjs("../templateCompiler/index.cjs");
const CATALOG_VERSION = templateCompiler.CATALOG_VERSION || null;

const RECIPE_ORIGIN_KIND = Object.freeze({
  STARTER_SEED:      "starter_seed",
  OWNER_CREATED:     "owner_created",
  SUGGESTION_ACCEPT: "suggestion_accept",
  MIGRATION:         "migration",
  BACKFILL_UNKNOWN:  "backfill_unknown",
});

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);

function isMissingTableError(err) {
  if (!err) return false;
  const code = String(err.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("verse_recipe_instances") && msg.includes("does not exist");
}

function safeObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

// Suggestion #4 — manifest hash for O(1) drift comparison. We hash the
// recipe block from the compiled manifest (key, variant, mode, starter,
// starterStructure) so any structural change to what the recipe declared
// shows up as a new hash. Owner-created live rows do NOT affect this hash
// because they're not part of the manifest. Returned as hex sha-256.
export function computeCompiledRecipeHash(compiledPayload) {
  const recipe = safeObject(compiledPayload?.manifest?.recipe);
  if (!recipe) return null;
  const canonical = {
    key:     recipe.key || null,
    variant: recipe.variant?.key || null,
    mode:    recipe.mode?.key    || null,
    starter: recipe.starter      || null,
    structure: recipe.starterStructure || null,
  };
  const serialized = stableStringify(canonical);
  return crypto.createHash("sha256").update(serialized).digest("hex");
}

// Order-independent JSON stringifier. Avoids reordering-induced hash drift
// when the JS object literal happens to put keys in a different order.
function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(value[k])).join(",") + "}";
}

// ─── Identity extraction ──────────────────────────────────────────────────
//
// The recipe identity that the verse-create handler stores in the new row
// can come from two places:
//   1. `builder_config` — what the owner picked
//   2. `compiled_payload.manifest.recipe` — what the compiler emitted after
//      resolving variant/mode/starter defaults
// The compiled manifest is authoritative; builder_config is the fallback
// because backfilled rows may have only the builder_config to read from.

export function extractRecipeIdentity({ builderConfig, compiledPayload }) {
  const bc = safeObject(builderConfig) || {};
  const manifest = safeObject(compiledPayload?.manifest) || {};
  const manifestRecipe = safeObject(manifest.recipe) || {};
  const runtime = safeObject(manifest.runtime) || {};

  const archetypeKey =
    String(bc.archetype || runtime.archetype || "").trim() || null;
  const recipeKey =
    String(bc.recipe || manifestRecipe.key || "").trim() || null;
  const variantKey =
    String(bc.variant || manifestRecipe.variant?.key || "").trim() || null;
  const modeKey =
    String(bc.mode || manifestRecipe.mode?.key || "").trim() || null;
  const starterKey =
    String(bc.recipeStarter || manifestRecipe.starter || "").trim() || null;

  if (!recipeKey || !archetypeKey) {
    return { hasRecipe: false };
  }

  return {
    hasRecipe: true,
    archetypeKey,
    recipeKey,
    variantKey,
    modeKey,
    starterKey,
    designProfile: safeObject(bc.designProfile) || {},
  };
}

// `starterStructure.chatrooms` is the immutable description of what
// createVerseInstance seeded. We count chatrooms and channels separately so
// the drift summary can show both.
export function computeStarterExpected(compiledPayload) {
  const starter = safeObject(
    compiledPayload?.manifest?.recipe?.starterStructure
  );
  if (!starter) return { rooms: 0, channels: 0, roomKeys: [], channelKeys: [] };
  const rooms = Array.isArray(starter.chatrooms) ? starter.chatrooms : [];
  let channelCount = 0;
  const roomKeys = [];
  const channelKeys = [];
  for (const r of rooms) {
    if (!r) continue;
    const roomKey = String(r.slug || r.name || "").trim().toLowerCase();
    if (roomKey) roomKeys.push(roomKey);
    const channels = Array.isArray(r.channels) ? r.channels : [];
    for (const c of channels) {
      if (!c) continue;
      const chKey = String(c.slug || "").trim().toLowerCase();
      if (chKey) channelKeys.push(`${roomKey}/${chKey}`);
      channelCount += 1;
    }
  }
  return {
    rooms: rooms.length,
    channels: channelCount,
    roomKeys,
    channelKeys,
  };
}

// ─── Insert ───────────────────────────────────────────────────────────────

const RECIPE_INSTANCE_SELECT_COLS =
  "id, verse_id, archetype_key, recipe_key, variant_key, mode_key, starter_key, " +
  "recipe_version, catalog_version, compiled_recipe_hash, status, created_by, " +
  "created_at, updated_at, source_builder_config, compiled_recipe_snapshot, " +
  "design_profile, runtime_flags, drift_state";

export async function insertRecipeInstance({
  verseId,
  identity,
  builderConfig,
  compiledPayload,
  createdBy,
  recipeVersion = "1",
  catalogVersion = CATALOG_VERSION,
  runtimeFlags = {},
}) {
  const row = {
    verse_id:                 Number(verseId),
    archetype_key:            identity.archetypeKey,
    recipe_key:               identity.recipeKey,
    variant_key:              identity.variantKey || null,
    mode_key:                 identity.modeKey || null,
    starter_key:              identity.starterKey || null,
    recipe_version:           String(recipeVersion || "1"),
    catalog_version:          catalogVersion != null ? String(catalogVersion) : null,
    // Suggestion #4 — stamp the manifest hash at insert so drift checks
    // can compare a current compile against the frozen snapshot in O(1).
    compiled_recipe_hash:     computeCompiledRecipeHash(compiledPayload),
    status:                   "active",
    created_by:               createdBy != null ? Number(createdBy) : null,
    source_builder_config:    safeObject(builderConfig) || {},
    compiled_recipe_snapshot: safeObject(compiledPayload?.manifest?.recipe) || {},
    design_profile:           safeObject(identity.designProfile) || {},
    runtime_flags:            safeObject(runtimeFlags) || {},
    drift_state:              {},
  };

  const { data, error } = await supabase
    .from("verse_recipe_instances")
    .insert([row])
    .select(RECIPE_INSTANCE_SELECT_COLS)
    .single();
  if (error) {
    if (isMissingTableError(error)) {
      logger.warn(
        { verseId, recipeKey: identity.recipeKey },
        "verse_recipe_instances table missing — recipe instance not persisted"
      );
      return null;
    }
    throw error;
  }
  return data;
}

export async function getActiveRecipeInstanceForVerse(verseId) {
  const { data, error } = await supabase
    .from("verse_recipe_instances")
    .select(RECIPE_INSTANCE_SELECT_COLS)
    .eq("verse_id", Number(verseId))
    .eq("status", "active")
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

// Exact JSONB compare-and-swap for operational runtime flags. The equality
// predicate is evaluated by PostgreSQL against the jsonb column, so a concurrent
// runtime_flags writer wins or loses as a whole; callers retry from fresh state
// instead of overwriting unrelated keys with a stale read/merge/write.
export function makeRecipeInstancePresentationModel(client = supabase) {
  async function compareAndSwapRuntimeFlags({
    instanceId,
    verseId,
    expectedRuntimeFlags,
    nextRuntimeFlags,
  }) {
    const { data, error } = await client
      .from("verse_recipe_instances")
      .update({ runtime_flags: nextRuntimeFlags })
      .eq("id", instanceId)
      .eq("verse_id", Number(verseId))
      .eq("recipe_key", CHANNEL_HUB_RECIPE_KEY)
      .eq("status", "active")
      .filter("runtime_flags", "eq", JSON.stringify(expectedRuntimeFlags))
      .select(RECIPE_INSTANCE_SELECT_COLS)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  return { compareAndSwapRuntimeFlags };
}

export class RecipeInstancePresentationError extends Error {
  constructor(code, message, { httpStatus = 409, detail = null } = {}) {
    super(message || code);
    this.name = "RecipeInstancePresentationError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

function requirePresentationOperator(operator) {
  if (
    operator?.type !== CHANNEL_HUB_PRESENTATION_OPERATOR.type
    || operator?.purpose !== CHANNEL_HUB_PRESENTATION_OPERATOR.purpose
  ) {
    throw new RecipeInstancePresentationError(
      "presentation_operator_forbidden",
      "Channel Hub presentation selection is restricted to the operational writer.",
      { httpStatus: 403 }
    );
  }
}

function publicPresentationForPersistedValue(value) {
  return value === CHANNEL_HUB_PERSISTED_PRESENTATION.SWITCHBOARD_V2
    ? CHANNEL_HUB_PRESENTATION.SWITCHBOARD_V2
    : CHANNEL_HUB_PRESENTATION.LEGACY;
}

export function makeRecipeInstancePresentationWriter({
  readActiveInstance = getActiveRecipeInstanceForVerse,
  model = makeRecipeInstancePresentationModel(),
  audit = recordRecipeAuditEvent,
  log = logger,
  maxAttempts = 4,
} = {}) {
  async function mutate({
    verseId,
    operation,
    value = null,
    operator,
    confirm = false,
    traceId = null,
  } = {}) {
    requirePresentationOperator(operator);
    if (confirm !== true) {
      throw new RecipeInstancePresentationError(
        "presentation_confirmation_required",
        "Presentation rollout changes require confirm:true."
      );
    }

    const numericVerseId = Number(verseId);
    if (!Number.isSafeInteger(numericVerseId) || numericVerseId <= 0) {
      throw new RecipeInstancePresentationError(
        "presentation_verse_invalid",
        "verseId must be a positive safe integer.",
        { httpStatus: 400 }
      );
    }
    if (operation === "set" && value !== CHANNEL_HUB_PERSISTED_PRESENTATION.SWITCHBOARD_V2) {
      throw new RecipeInstancePresentationError(
        "presentation_value_invalid",
        "Unsupported Channel Hub presentation value.",
        { httpStatus: 400 }
      );
    }
    if (operation !== "set" && operation !== "clear") {
      throw new RecipeInstancePresentationError(
        "presentation_operation_invalid",
        "Operation must be set or clear.",
        { httpStatus: 400 }
      );
    }

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const instance = await readActiveInstance(numericVerseId);
      if (!instance) {
        throw new RecipeInstancePresentationError(
          "presentation_instance_not_found",
          "No active recipe instance exists for this Verse.",
          { httpStatus: 404 }
        );
      }
      if (
        String(instance.status || "") !== "active"
        || String(instance.recipe_key || "") !== CHANNEL_HUB_RECIPE_KEY
      ) {
        throw new RecipeInstancePresentationError(
          "presentation_recipe_mismatch",
          "The active recipe instance is not Channel Hub."
        );
      }
      if (!safeObject(instance.runtime_flags)) {
        throw new RecipeInstancePresentationError(
          "runtime_flags_malformed",
          "The active recipe instance has malformed runtime_flags."
        );
      }

      let nextRuntimeFlags;
      try {
        nextRuntimeFlags = nextChannelHubPresentationRuntimeFlags({
          runtimeFlags: instance.runtime_flags,
          operation,
          value,
        });
      } catch (error) {
        throw new RecipeInstancePresentationError(
          error?.code || "presentation_operation_invalid",
          error?.message || "Invalid presentation operation.",
          { httpStatus: 400 }
        );
      }

      if (stableStringify(nextRuntimeFlags) === stableStringify(instance.runtime_flags)) {
        return {
          changed: false,
          operation,
          instanceId: instance.id,
          verseId: numericVerseId,
          presentationKey: publicPresentationForPersistedValue(
            operation === "set" ? value : null
          ),
        };
      }

      const updated = await model.compareAndSwapRuntimeFlags({
        instanceId: instance.id,
        verseId: numericVerseId,
        expectedRuntimeFlags: instance.runtime_flags,
        nextRuntimeFlags,
      });
      if (!updated) continue;

      const presentationKey = publicPresentationForPersistedValue(
        operation === "set" ? value : null
      );
      log.info(
        {
          verseId: numericVerseId,
          recipeInstanceId: instance.id,
          operation,
          presentationKey,
        },
        "Channel Hub presentation selection updated"
      );
      await audit({
        verseId: numericVerseId,
        actorUserId: null,
        actionType: RECIPE_AUDIT_ACTIONS.RECIPE_PRESENTATION_CHANGED,
        summary: operation === "set"
          ? "Channel Hub Switchboard presentation selected"
          : "Channel Hub presentation reset to legacy",
        beforeState: {
          presentation_key: publicPresentationForPersistedValue(
            instance.runtime_flags?.presentation?.channel_hub
          ),
        },
        afterState: { presentation_key: presentationKey },
        metadata: {
          recipe_instance_id: instance.id,
          operation,
        },
        traceId,
      });

      return {
        changed: true,
        operation,
        instanceId: updated.id || instance.id,
        verseId: numericVerseId,
        presentationKey,
      };
    }

    throw new RecipeInstancePresentationError(
      "presentation_concurrent_update",
      "The recipe instance changed concurrently; retry the operation.",
      { httpStatus: 409 }
    );
  }

  return {
    set(input = {}) {
      return mutate({ ...input, operation: "set" });
    },
    clear(input = {}) {
      return mutate({ ...input, operation: "clear", value: null });
    },
  };
}

const recipeInstancePresentationWriter = makeRecipeInstancePresentationWriter();

export function setChannelHubPresentationForVerse(input) {
  return recipeInstancePresentationWriter.set(input);
}

export function clearChannelHubPresentationForVerse(input) {
  return recipeInstancePresentationWriter.clear(input);
}

export async function listRecipeInstancesForVerse(verseId) {
  const { data, error } = await supabase
    .from("verse_recipe_instances")
    .select(RECIPE_INSTANCE_SELECT_COLS)
    .eq("verse_id", Number(verseId))
    .order("created_at", { ascending: true });
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return data || [];
}

// Suggestion #2 — archive the active recipe instance so a new one can be
// minted. Sets status='archived' and clears the partial-unique guard
// (`status='active'`) so the new instance can take the active slot.
export async function archiveRecipeInstance(instanceId) {
  if (!instanceId) return null;
  const { data, error } = await supabase
    .from("verse_recipe_instances")
    .update({ status: "archived" })
    .eq("id", instanceId)
    .select(RECIPE_INSTANCE_SELECT_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function patchRecipeInstanceDriftState(instanceId, driftState) {
  if (!instanceId) return null;
  const { data, error } = await supabase
    .from("verse_recipe_instances")
    .update({ drift_state: safeObject(driftState) || {} })
    .eq("id", instanceId)
    .select(RECIPE_INSTANCE_SELECT_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  return data || null;
}

// ─── Stamp room/channel origin ────────────────────────────────────────────

export async function stampVerseChatRoomOrigin({
  roomId,
  recipeInstanceId,
  originKey,
  originKind,
}) {
  if (!roomId) return null;
  const patch = {};
  if (recipeInstanceId != null) patch.recipe_instance_id = recipeInstanceId;
  if (originKey != null)        patch.recipe_origin_key  = String(originKey);
  if (originKind != null)       patch.recipe_origin_kind = String(originKind);
  if (Object.keys(patch).length === 0) return null;
  const { data, error } = await supabase
    .from("verse_chat_rooms")
    .update(patch)
    .eq("id", roomId)
    .select("id, recipe_instance_id, recipe_origin_key, recipe_origin_kind")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function stampVerseChatChannelOrigin({
  channelId,
  recipeInstanceId,
  originKey,
  originKind,
}) {
  if (!channelId) return null;
  const patch = {};
  if (recipeInstanceId != null) patch.recipe_instance_id = recipeInstanceId;
  if (originKey != null)        patch.recipe_origin_key  = String(originKey);
  if (originKind != null)       patch.recipe_origin_kind = String(originKind);
  if (Object.keys(patch).length === 0) return null;
  const { data, error } = await supabase
    .from("verse_chat_channels")
    .update(patch)
    .eq("id", channelId)
    .select("id, recipe_instance_id, recipe_origin_key, recipe_origin_kind")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

// ─── Drift summary ────────────────────────────────────────────────────────
//
// Live state can diverge from the starter manifest in three meaningful ways:
//   * starter rows the manifest declared but the live tables don't have
//     (someone deleted them; recompile must not re-seed)
//   * extra rows the live tables have but the starter didn't declare
//     (owner-created, suggestion-accept, migration)
//   * starter rows that have been renamed or repurposed (recipe_origin_key
//     no longer matches a manifest entry)

export function computeDriftSummary({
  compiledPayload,
  liveRooms = [],
  liveChannels = [],
  storedRecipeHash = null,
}) {
  const expected = computeStarterExpected(compiledPayload);
  const expectedRoomKeys = new Set(expected.roomKeys);
  const expectedChannelKeys = new Set(expected.channelKeys);

  const liveStarterRoomKeys = new Set();
  const liveStarterChannelKeys = new Set();
  let ownerCreatedRooms = 0;
  let ownerCreatedChannels = 0;

  for (const r of liveRooms) {
    if (!r) continue;
    const originKind = String(r.recipe_origin_kind || "").trim();
    const originKey = String(r.recipe_origin_key || "").trim().toLowerCase();
    if (originKind === RECIPE_ORIGIN_KIND.STARTER_SEED && originKey) {
      liveStarterRoomKeys.add(originKey);
    } else if (
      originKind === RECIPE_ORIGIN_KIND.OWNER_CREATED ||
      originKind === RECIPE_ORIGIN_KIND.SUGGESTION_ACCEPT ||
      originKind === RECIPE_ORIGIN_KIND.MIGRATION
    ) {
      ownerCreatedRooms += 1;
    }
  }

  for (const c of liveChannels) {
    if (!c) continue;
    const originKind = String(c.recipe_origin_kind || "").trim();
    const originKey = String(c.recipe_origin_key || "").trim().toLowerCase();
    if (originKind === RECIPE_ORIGIN_KIND.STARTER_SEED && originKey) {
      liveStarterChannelKeys.add(originKey);
    } else if (
      originKind === RECIPE_ORIGIN_KIND.OWNER_CREATED ||
      originKind === RECIPE_ORIGIN_KIND.SUGGESTION_ACCEPT ||
      originKind === RECIPE_ORIGIN_KIND.MIGRATION
    ) {
      ownerCreatedChannels += 1;
    }
  }

  const missingRooms    = [...expectedRoomKeys].filter((k) => !liveStarterRoomKeys.has(k));
  const missingChannels = [...expectedChannelKeys].filter((k) => !liveStarterChannelKeys.has(k));

  // Suggestion #4 — manifest-hash comparison. If the stored hash on the
  // instance row differs from a fresh hash of the current compiled_payload
  // we surface that as `recipe_definition_changed`. This catches the case
  // where the recipe's STARTER STRUCTURE was edited in the catalog after
  // the verse was created — there may be no live-row drift yet, but the
  // recipe definition itself is no longer the one the instance was minted
  // against.
  const liveHash = computeCompiledRecipeHash(compiledPayload);
  const recipeDefinitionChanged =
    !!(storedRecipeHash && liveHash && storedRecipeHash !== liveHash);

  return {
    starter_expected: {
      rooms:    expected.rooms,
      channels: expected.channels,
    },
    live_starter_present: {
      rooms:    liveStarterRoomKeys.size,
      channels: liveStarterChannelKeys.size,
    },
    live_owner_added: {
      rooms:    ownerCreatedRooms,
      channels: ownerCreatedChannels,
    },
    missing_starter: {
      rooms:    missingRooms,
      channels: missingChannels,
    },
    recipe_definition_changed: recipeDefinitionChanged,
    stored_recipe_hash:        storedRecipeHash || null,
    live_recipe_hash:          liveHash || null,
    has_drift:
      missingRooms.length > 0 ||
      missingChannels.length > 0 ||
      recipeDefinitionChanged,
  };
}

// ─── Audit helpers ────────────────────────────────────────────────────────

export const RECIPE_AUDIT_ACTIONS = Object.freeze({
  RECIPE_INSTANCE_CREATED:    "owner.recipe.instance.created",
  STARTER_SEEDED:             "owner.recipe.starter.seeded",
  RECIPE_INSTANCE_MIGRATED:   "owner.recipe.instance.migrated",
  RECIPE_DRIFT_DETECTED:      "owner.recipe.drift.detected",
  GENERATED_CHANNEL_ACCEPTED: "owner.recipe.suggested_channel.accepted",
  RECIPE_OWNED_ARCHIVED:      "owner.recipe.resource.archived",
  RECIPE_PRESENTATION_CHANGED: "system.recipe.presentation.changed",
});

export async function recordRecipeAuditEvent({
  verseId,
  actorUserId = null,
  actionType,
  summary,
  beforeState = null,
  afterState = null,
  metadata = {},
  traceId = null,
}) {
  if (!verseId || !actionType) return null;
  try {
    return await recordOwnerAuditEvent({
      verseId,
      actorUserId,
      actionType,
      targetType: "verse_recipe_instance",
      targetId:   metadata?.recipe_instance_id ? String(metadata.recipe_instance_id) : String(verseId),
      summary:    summary || actionType,
      beforeState,
      afterState,
      metadata,
      traceId,
    });
  } catch (err) {
    logger.warn(
      { err, verseId, actionType },
      "recordRecipeAuditEvent failed (non-fatal)"
    );
    return null;
  }
}

// ─── Orchestrator used by createVerseInstance ─────────────────────────────
//
// Single entry the verse-create handler calls after it has inserted the
// verse row and (re)stamped the compiled_payload. We return:
//   * the recipe instance row (or null if no recipe)
//   * `starterIndex` — a Map keyed by `roomKey -> channelKey` that the
//     starter seeder uses to look up origin metadata as it inserts rows
//
// Failure mode: if the table doesn't exist (un-migrated env), or if the
// insert fails for any reason, we log and return `{ instance: null, ... }`.
// Verse creation must NEVER block on this.

export async function createRecipeInstanceForNewVerse({
  verseId,
  builderConfig,
  compiledPayload,
  createdBy,
  traceId = null,
}) {
  const identity = extractRecipeIdentity({ builderConfig, compiledPayload });
  if (!identity.hasRecipe) {
    return { instance: null, identity, starterIndex: null };
  }

  let instance = null;
  try {
    instance = await insertRecipeInstance({
      verseId,
      identity,
      builderConfig,
      compiledPayload,
      createdBy,
    });
  } catch (err) {
    logger.warn(
      { err, verseId, recipeKey: identity.recipeKey, traceId },
      "createRecipeInstanceForNewVerse insert failed — verse will be created without a recipe instance row"
    );
  }

  if (instance) {
    await recordRecipeAuditEvent({
      verseId,
      actorUserId: createdBy,
      actionType:  RECIPE_AUDIT_ACTIONS.RECIPE_INSTANCE_CREATED,
      summary:     `Recipe instance created (${identity.archetypeKey}/${identity.recipeKey})`,
      afterState:  {
        recipe_instance_id: instance.id,
        archetype_key:      identity.archetypeKey,
        recipe_key:         identity.recipeKey,
        variant_key:        identity.variantKey,
        mode_key:           identity.modeKey,
        starter_key:        identity.starterKey,
      },
      metadata: { recipe_instance_id: instance.id },
      traceId,
    });
  }

  return {
    instance,
    identity,
    starterIndex: buildStarterIndex(compiledPayload),
  };
}

// `buildStarterIndex` returns a Map keyed by lowercased room slug/name to
// the manifest's chatroom block. The verse-create handler looks the matched
// chatroom up while iterating declaredRooms; if found, the stamping uses
// origin_kind=starter_seed + origin_key=<room slug or name>.
export function buildStarterIndex(compiledPayload) {
  const starter = safeObject(
    compiledPayload?.manifest?.recipe?.starterStructure
  );
  if (!starter) return null;
  const idx = new Map();
  const rooms = Array.isArray(starter.chatrooms) ? starter.chatrooms : [];
  for (const r of rooms) {
    if (!r) continue;
    const key = String(r.slug || r.name || "").trim().toLowerCase();
    if (!key) continue;
    const channels = new Map();
    for (const c of Array.isArray(r.channels) ? r.channels : []) {
      const ck = String(c?.slug || "").trim().toLowerCase();
      if (ck) channels.set(ck, c);
    }
    idx.set(key, { room: r, channels });
  }
  return idx;
}

export { RECIPE_ORIGIN_KIND };
