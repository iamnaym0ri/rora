// CROSS-VERSE RESOURCE PACKS — XR-R1 Service (backend, orchestration)
// Owner: the import layer that turns an OFFICIAL static pack into normal LOCAL
// Resource Core rows in a target Verse. It NEVER creates cross-Verse runtime
// references, never depends on a source Verse, and never weakens the Resource
// Core security boundary — every resource/link it creates is a normal local row
// authored through the certified verseResourceService (parking2 §2/§12/§19).
//
// Responsibilities:
//   * list official packs relevant to a Verse (compatibility + already-imported)
//   * preview a pack (resolve placement intents, surface warnings, duplicate)
//   * import a pack: create local resources + links, stamp provenance, track the
//     run, block duplicate completed imports, compensate on failure
//   * list import history
//
// Manager-only (owner/cohost/mod/admin) — same role logic as Resource Core.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import {
  getVerseRow,
  getActiveMembership,
} from "../resources/verseResourceModel.js";
import {
  normalizeContext,
  canManageResource,
} from "../resources/verseResourcePermissions.js";
import * as resourceService from "../resources/verseResourceService.js";
import { requiresStorage } from "../resources/resourceTypeRegistry.js";
import { deleteResourceObject } from "../../shared/resourceStorage.js";
import { getActiveRecipeInstanceForVerse, extractRecipeIdentity } from "../services/recipeInstanceService.js";
import { listPacks, getPack, getPackAnyStatus, packItemCount } from "./resourcePackRegistry.js";
import {
  evaluatePackCompatibility,
  resolveItemPlacements,
} from "./resourcePackPlacementResolver.js";
import * as model from "./resourcePackModel.js";
import { readPackAsset, describeAsset } from "./resourcePackAssetService.js";
import {
  validateImportRequest,
  validatePreviewQuery,
} from "./resourcePackSchemas.js";

// File-backed pack item? (file/image/pdf source bytes from a repo asset.)
function isFileBacked(resourceType) {
  return requiresStorage(resourceType);
}

// Storage deletion seam (parking2 §11/§15). Production deletes copied target
// objects through the certified Resource Core storage helper; the contract test
// overrides it to assert rollback cleanup with zero network.
export const __storage = { deleteResourceObject };

function fail(code, error, httpStatus = 400) {
  return { ok: false, code, error, httpStatus };
}

function coerceId(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Overridable dependency seam (mirrors verseResourceService.__deps). Production
// resolves the recipe identity from the active recipe instance, falling back to
// the verse's compiled manifest; the contract test overrides it so a Verse's
// recipe/archetype can be set deterministically with no network.
export const __deps = {
  resolveRecipeIdentity: async (verseId, verseRow) => {
    const instance = await getActiveRecipeInstanceForVerse(verseId).catch(() => null);
    if (instance && (instance.archetype_key || instance.recipe_key)) {
      return { archetypeKey: instance.archetype_key || null, recipeKey: instance.recipe_key || null };
    }
    const identity = extractRecipeIdentity({ builderConfig: null, compiledPayload: verseRow?.compiled_payload });
    return identity.hasRecipe
      ? { archetypeKey: identity.archetypeKey, recipeKey: identity.recipeKey }
      : { archetypeKey: null, recipeKey: null };
  },
};

// ─── Context loading ─────────────────────────────────────────────────────────

async function loadContext({ verseId, userId = null, db = supabase }) {
  const verseRow = await getVerseRow(verseId, db);
  if (!verseRow) return { ok: false, ...fail("VERSE_NOT_FOUND", "verse not found", 404) };
  // VERSE-B6S2: the same lifecycle refusal as Resource Core's loadContext; an
  // archived Verse can't be entered, so nothing is imported into it either.
  if (["archived", "dormant", "discarded", "deleted", "removed"].includes(verseRow.status)) {
    return { ok: false, ...fail("VERSE_NOT_FOUND", "verse not found", 404) };
  }

  const membership = userId ? await getActiveMembership({ verseId, userId }, db).catch(() => null) : null;
  const identity = await Promise.resolve()
    .then(() => __deps.resolveRecipeIdentity(verseId, verseRow))
    .catch(() => ({ archetypeKey: null, recipeKey: null }));

  // VERSE-B6S2 (CP-04 named limit): as Resource Core does, the owner id (so a
  // membership row that merely claims `owner` is disproved) and the Verse's
  // custom-role definitions (so a role holding `verse.resources.manage` may
  // import packs, and one without it may not).
  const context = normalizeContext({
    membership,
    userId,
    ownerUserId: verseRow.owner_user_id ?? null,
    verseAccessAllows: String(verseRow.visibility || "").toLowerCase() === "public",
    customRoles: verseRow.governance?.roles ?? null,
  });

  return {
    ok: true,
    verseId: coerceId(verseId),
    verseRow,
    membership,
    context,
    archetypeKey: identity?.archetypeKey || null,
    recipeKey: identity?.recipeKey || null,
  };
}

function requireManager(loaded) {
  if (!canManageResource(loaded.context)) {
    return fail("FORBIDDEN", "owner, cohost, or mod role required to manage resource packs", 403);
  }
  return null;
}

// Builds the live placement context the resolver needs. Only reads what the pack
// actually references (active cadence for open_hours.active_cadence; channels for
// any channel placement) so a generic / library-only import touches no extra DB.
async function buildPlacementContext({ pack, loaded, db }) {
  const intents = new Set();
  for (const item of pack.items || []) {
    for (const placement of item.placements || []) {
      if (placement?.intent) intents.add(String(placement.intent).trim());
    }
  }
  const needsCadence = intents.has("open_hours.active_cadence");
  const needsChannels = [...intents].some((i) => i === "channel.default" || i.startsWith("channel.named:"));

  let activeCadenceId = null;
  if (needsCadence) {
    const cadence = await model.getActiveCadenceForVerse({ verseId: loaded.verseId }, db).catch(() => null);
    activeCadenceId = cadence?.id != null ? String(cadence.id) : null;
  }

  let channels = [];
  let defaultChannel = null;
  if (needsChannels) {
    const rows = await model.listChannelsForVerse({ verseId: loaded.verseId }, db).catch(() => []);
    channels = rows.map((c) => ({ id: c.id, slug: c.slug, name: c.name }));
    defaultChannel = channels[0] || null;
  }

  return {
    recipeKey: loaded.recipeKey,
    archetypeKey: loaded.archetypeKey,
    activeCadenceId,
    defaultChannel,
    channels,
  };
}

// ─── Shaping ─────────────────────────────────────────────────────────────────

function shapePackSummary(pack, { compatible, compatibilityReason, alreadyImported }) {
  return {
    slug: pack.slug,
    version: pack.version,
    title: pack.title,
    description: pack.description,
    tags: Array.isArray(pack.tags) ? pack.tags : [],
    sourceType: "official",
    status: pack.status,
    compatibleArchetypes: pack.compatibleArchetypes,
    compatibleRecipeKeys: pack.compatibleRecipeKeys,
    itemCount: packItemCount(pack),
    sortIndex: Number.isFinite(pack.sortIndex) ? pack.sortIndex : 100,
    createdByLabel: pack.createdByLabel || "Rora",
    compatible,
    compatibilityReason,
    alreadyImported,
  };
}

// `assetDesc` is the SAFE-TO-EXPOSE descriptor (filename/mime/size/exists) from
// resourcePackAssetService.describeAsset for file-backed items — NEVER the on-disk
// path. A missing source asset sets willImport=false and surfaces a warning.
function shapePreviewItem(item, resolution, assetDesc = null) {
  const fileBacked = isFileBacked(item.resourceType);
  const assetMissing = fileBacked && !(assetDesc && assetDesc.exists);
  const itemWarnings = [...resolution.warnings];
  if (assetMissing && assetDesc?.warning) itemWarnings.push(assetDesc.warning);

  return {
    key: item.key,
    resourceType: item.resourceType,
    title: item.title,
    description: item.description || null,
    visibility: item.visibility,
    fileBacked,
    assetPreview: fileBacked
      ? {
          filename: assetDesc?.filename || item.asset?.filename || null,
          mimeType: assetDesc?.mimeType || item.asset?.mimeType || null,
          sizeBytes: Number.isFinite(assetDesc?.sizeBytes) ? assetDesc.sizeBytes : null,
          available: !assetMissing,
          warning: assetMissing ? (assetDesc?.warning || "Source asset is unavailable.") : null,
        }
      : null,
    placements: (item.placements || []).map((p) => p.intent),
    resolvedPlacements: resolution.resolvedScopes.map((s) => ({ scopeType: s.scopeType, scopeId: s.scopeId, intent: s.intent })),
    unresolvedPlacements: resolution.unresolvedIntents.map((u) => ({ intent: u.intent, warning: u.warning })),
    warnings: itemWarnings,
    // A file-backed item with a missing source cannot import (the whole import
    // fails safely, parking2 §10) — reflect that in willImport.
    willImport: resolution.importable && !assetMissing,
  };
}

function shapeImportRun(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    targetVerseId: coerceId(row.target_verse_id),
    sourceType: row.source_type || "official_resource_pack",
    sourcePackSlug: row.source_pack_slug || null,
    sourcePackVersion: row.source_pack_version || null,
    status: row.status || null,
    importedByUserId: coerceId(row.imported_by_user_id),
    summary: row.summary && typeof row.summary === "object" ? row.summary : {},
    error: row.error && typeof row.error === "object" ? row.error : null,
    createdAt: row.created_at || null,
    completedAt: row.completed_at || null,
  };
}

// ─── List ────────────────────────────────────────────────────────────────────

export async function listResourcePacks(ctxInput, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  const denied = requireManager(loaded);
  if (denied) return denied;

  const completedRuns = await model.listCompletedImportRuns({ targetVerseId: loaded.verseId }, db).catch(() => []);
  const importedSet = new Set(completedRuns.map((r) => `${r.source_pack_slug}@${r.source_pack_version}`));

  // VERSE-B6S2 owner O10 (compatible packs only; LG-ALL-res-10, S27): a Verse
  // is offered only the packs made for its recipe (or recipe-neutral ones). The
  // count of the others is reported so the panel never implies there are none.
  let withheldIncompatible = 0;
  const packs = listPacks()
    .filter((pack) => pack.status === "active")
    .map((pack) => ({ pack, compat: evaluatePackCompatibility(pack, { archetypeKey: loaded.archetypeKey, recipeKey: loaded.recipeKey }) }))
    .filter(({ compat }) => {
      if (compat.compatible) return true;
      withheldIncompatible += 1;
      return false;
    })
    .map(({ pack, compat }) => shapePackSummary(pack, {
      compatible: compat.compatible,
      compatibilityReason: compat.reason,
      alreadyImported: importedSet.has(`${pack.slug}@${pack.version}`),
    }))
    .sort((a, b) => (a.sortIndex - b.sortIndex) || a.title.localeCompare(b.title));

  return {
    ok: true,
    verseId: loaded.verseId,
    recipeKey: loaded.recipeKey,
    archetypeKey: loaded.archetypeKey,
    packs,
    withheldIncompatible,
  };
}

// ─── Preview ─────────────────────────────────────────────────────────────────

export async function previewResourcePack(ctxInput, packSlug, rawQuery = {}, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  const denied = requireManager(loaded);
  if (denied) return denied;

  const parsed = validatePreviewQuery(rawQuery);
  if (!parsed.ok) return fail(parsed.code, parsed.error, 422);
  const mode = parsed.value.mode || "default";
  const version = parsed.value.version || null;

  const packLookup = resolvePackOrError(packSlug, version);
  if (!packLookup.ok) return packLookup;
  const pack = packLookup.pack;

  const compat = evaluatePackCompatibility(pack, { archetypeKey: loaded.archetypeKey, recipeKey: loaded.recipeKey });
  const placementContext = await buildPlacementContext({ pack, loaded, db });

  const items = [];
  const aggregatedWarnings = [];
  const resolvedPlacements = [];
  const unresolvedPlacements = [];
  let fileBackedCount = 0;
  let missingAssetCount = 0;
  for (const item of pack.items) {
    const resolution = resolveItemPlacements(item, placementContext, { mode });
    const assetDesc = isFileBacked(item.resourceType) ? describeAsset(item) : null;
    if (assetDesc) {
      fileBackedCount += 1;
      if (!assetDesc.exists) missingAssetCount += 1;
    }
    const shaped = shapePreviewItem(item, resolution, assetDesc);
    items.push(shaped);
    for (const scope of resolution.resolvedScopes) {
      resolvedPlacements.push({ itemKey: item.key, scopeType: scope.scopeType, scopeId: scope.scopeId, intent: scope.intent });
    }
    for (const u of resolution.unresolvedIntents) {
      unresolvedPlacements.push({ itemKey: item.key, intent: u.intent, warning: u.warning });
    }
    aggregatedWarnings.push(...shaped.warnings);
  }

  const existing = await model.getCompletedImportRun(
    { targetVerseId: loaded.verseId, sourcePackSlug: pack.slug, sourcePackVersion: pack.version },
    db
  ).catch(() => null);
  const alreadyImported = !!existing;

  // O10: an incompatible pack is not importable in any mode (library_only used
  // to be an escape that imported other recipes' kits).
  const blockedByCompat = !compat.compatible;
  // A missing official source asset blocks import (the import would fail safely
  // mid-flight, parking2 §10) — surface it before the manager attempts it.
  const blockedByAsset = missingAssetCount > 0;
  const canImport = pack.status === "active" && !alreadyImported && !blockedByCompat && !blockedByAsset;

  return {
    ok: true,
    mode,
    pack: shapePackSummary(pack, { compatible: compat.compatible, compatibilityReason: compat.reason, alreadyImported }),
    compatible: compat.compatible,
    compatibilityReason: compat.reason,
    items,
    resolvedPlacements,
    unresolvedPlacements,
    warnings: dedupe(aggregatedWarnings),
    fileBackedCount,
    missingAssetCount,
    alreadyImported,
    canImport,
    blockedReason: alreadyImported
      ? "This pack version is already imported into this Verse."
      : blockedByCompat
        ? compat.reason
        : blockedByAsset
          ? "One or more file-backed items are missing their source asset and cannot be imported."
          : null,
  };
}

// ─── Import ──────────────────────────────────────────────────────────────────

export async function importResourcePack(ctxInput, packSlug, rawBody = {}, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  const denied = requireManager(loaded);
  if (denied) return denied;

  const parsed = validateImportRequest(rawBody);
  if (!parsed.ok) return fail(parsed.code, parsed.error, 422);
  const mode = parsed.value.mode || "default";
  const version = parsed.value.version || null;

  const packLookup = resolvePackOrError(packSlug, version);
  if (!packLookup.ok) return packLookup;
  const pack = packLookup.pack;

  // Compatibility gate (owner O10: compatible packs only). An incompatible pack
  // is refused in every mode, before any write; `library_only` still imports a
  // compatible pack into the Verse Library without recipe placements.
  const compat = evaluatePackCompatibility(pack, { archetypeKey: loaded.archetypeKey, recipeKey: loaded.recipeKey });
  if (!compat.compatible) {
    return fail("PACK_INCOMPATIBLE", compat.reason, 422);
  }

  // Duplicate gate — one completed import per Verse + slug + version.
  const existing = await model.getCompletedImportRun(
    { targetVerseId: loaded.verseId, sourcePackSlug: pack.slug, sourcePackVersion: pack.version },
    db
  ).catch(() => null);
  if (existing) {
    return {
      ok: true,
      alreadyImported: true,
      importRun: shapeImportRun(existing),
      createdResources: [],
      createdLinks: [],
      warnings: [],
      summary: existing.summary && typeof existing.summary === "object" ? existing.summary : {},
    };
  }

  const placementContext = await buildPlacementContext({ pack, loaded, db });

  // Open the run (pending) FIRST so a crash mid-import leaves an auditable row.
  const runCreate = await model.createImportRun(
    {
      targetVerseId: loaded.verseId,
      sourcePackSlug: pack.slug,
      sourcePackVersion: pack.version,
      importedByUserId: loaded.context.userId ?? null,
      summary: { mode, status: "pending", itemCount: pack.items.length },
    },
    db
  );
  if (!runCreate.ok) {
    if (runCreate.code === model.IMPORT_RUNS_TABLE_ABSENT) {
      return fail("IMPORT_RUNS_TABLE_ABSENT", "resource pack import ledger is not applied yet", 503);
    }
    return fail("IMPORT_RUN_FAILED", "could not open an import run", 400);
  }
  const run = runCreate.run;
  const runId = String(run.id);

  const ctx = { verseId: loaded.verseId, userId: loaded.context.userId ?? null };
  const createdResources = [];
  const createdLinks = [];
  const createdResourceIds = [];
  const createdLinkRefs = []; // { resourceId, linkId }
  const createdStorageObjects = []; // { bucket, objectKey } — copied target bytes
  const warnings = [];
  let fileBackedCount = 0;

  try {
    for (const item of pack.items) {
      const resolution = resolveItemPlacements(item, placementContext, { mode });
      warnings.push(...resolution.warnings);

      // File-backed items source their bytes from the repo asset BEFORE the row
      // is created, so a missing/invalid asset fails the run cleanly (no partial
      // resource), parking2 §7/§10.
      let file = null;
      let assetInfo = null;
      if (isFileBacked(item.resourceType)) {
        assetInfo = readPackAsset(item);
        if (!assetInfo.ok) {
          throw Object.assign(new Error(assetInfo.error || "asset read failed"), { stage: "asset", itemKey: item.key, code: assetInfo.code });
        }
        file = assetInfo.file;
        fileBackedCount += 1;
      }

      const payload = buildResourcePayload({ item, pack, runId, userId: loaded.context.userId ?? null, assetInfo });
      // Reuse the CERTIFIED Resource Core create path — it owns upload (bucket per
      // visibility), storage metadata, the content CHECK, and the row write. Pack
      // code never invents storage (parking2 §6).
      // Repository bytes, digest-verified by createResource, are operator
      // content and are not held for media admission (they never were a
      // member's upload).
      const created = await resourceService.createResource(ctx, payload, file, db,
        file && assetInfo?.checksumSha256 ? { trustedRepoAsset: { checksumSha256: assetInfo.checksumSha256 } } : undefined);
      if (!created.ok) {
        throw Object.assign(new Error(created.error || "resource create failed"), { stage: "create", itemKey: item.key, code: created.code });
      }
      const resource = created.resource;
      createdResources.push(resource);
      createdResourceIds.push(String(resource.id));
      // Track the copied target storage object so a later failure can delete the
      // bytes (rollback) — the row soft-delete alone never removes bytes.
      if (resource.storage && resource.storage.objectKey && resource.storage.bucket) {
        createdStorageObjects.push({ bucket: resource.storage.bucket, objectKey: resource.storage.objectKey });
      }

      for (const scope of resolution.resolvedScopes) {
        const attach = await attachScope({ ctx, resourceId: resource.id, scope, db });
        if (!attach.ok) {
          throw Object.assign(new Error(attach.error || "attach failed"), { stage: "attach", itemKey: item.key, code: attach.code });
        }
        createdLinks.push(attach.link);
        createdLinkRefs.push({ resourceId: String(resource.id), linkId: String(attach.link.id) });
      }
    }
  } catch (err) {
    // Compensating cleanup — best-effort removal of everything this run created
    // (links → resource rows → COPIED STORAGE BYTES), then mark the run
    // rolled_back (clean) or failed (residue) with the ids/object keys.
    const cleanup = await rollbackImport({ ctx, createdLinkRefs, createdResourceIds, createdStorageObjects, db });
    await model.failImportRun(
      {
        runId,
        targetVerseId: loaded.verseId,
        status: cleanup.fullyRemoved ? "rolled_back" : "failed",
        error: {
          message: "resource pack import failed",
          stage: err?.stage || null,
          itemKey: err?.itemKey || null,
          code: err?.code || null,
          insertedResourceIds: createdResourceIds,
          insertedLinkIds: createdLinkRefs.map((r) => r.linkId),
          insertedStorageObjects: createdStorageObjects,
          cleanup,
        },
        summary: { mode, status: cleanup.fullyRemoved ? "rolled_back" : "failed", resourceCount: 0, linkCount: 0, fileBackedCount: 0 },
      },
      db
    ).catch((failErr) => logger.warn({ err: failErr, runId }, "failImportRun write failed (non-fatal)"));

    logger.warn({ err, runId, verseId: loaded.verseId, packSlug: pack.slug }, "resource pack import failed — compensated");
    return fail("IMPORT_FAILED", "the pack could not be fully imported; no partial resources were kept", 502);
  }

  const summary = {
    mode,
    status: "completed",
    resourceCount: createdResources.length,
    linkCount: createdLinks.length,
    fileBackedCount,
    storageObjectCount: createdStorageObjects.length,
    itemKeys: pack.items.map((i) => i.key),
    resourceIds: createdResourceIds,
    linkIds: createdLinkRefs.map((r) => r.linkId),
    warnings: dedupe(warnings),
  };
  const completed = await model.completeImportRun({ runId, targetVerseId: loaded.verseId, summary }, db).catch(() => null);

  return {
    ok: true,
    alreadyImported: false,
    importRun: shapeImportRun(completed || { ...run, status: "completed", summary }),
    createdResources,
    createdLinks,
    // VERSE-B6S2 (LG-ALL-res-10): the shelves this import placed resources on.
    changedScopes: resourceService.changedScopesOf(createdLinks),
    warnings: dedupe(warnings),
    summary,
  };
}

// ─── Import history ──────────────────────────────────────────────────────────

export async function listResourceImports(ctxInput, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  const denied = requireManager(loaded);
  if (denied) return denied;

  const rows = await model.listImportRunsForVerse({ targetVerseId: loaded.verseId }, db).catch(() => []);
  return { ok: true, verseId: loaded.verseId, imports: rows.map(shapeImportRun) };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function resolvePackOrError(packSlug, version) {
  const slug = String(packSlug || "").trim();
  const pack = getPack(slug, version);
  if (pack) return { ok: true, pack };
  const any = getPackAnyStatus(slug);
  if (!any) return fail("UNKNOWN_PACK", `no official pack with slug "${slug}"`, 404);
  if (version && version !== any.version) {
    return fail("PACK_VERSION_MISMATCH", `pack "${slug}" is at version ${any.version}, not ${version}`, 409);
  }
  if (any.status !== "active") return fail("PACK_INACTIVE", `pack "${slug}" is not active`, 409);
  return fail("UNKNOWN_PACK", `no official pack with slug "${slug}"`, 404);
}

function buildResourcePayload({ item, pack, runId, userId, assetInfo = null }) {
  const provenance = {
    source_type: "resource_pack",
    source_pack_slug: pack.slug,
    source_pack_version: pack.version,
    source_pack_item_key: item.key,
    import_run_id: runId,
    imported_at: new Date().toISOString(),
    imported_by_user_id: userId ?? null,
  };
  const metadata = { ...(item.metadata && typeof item.metadata === "object" ? item.metadata : {}), provenance };
  if (item.description) metadata.summary = String(item.description).slice(0, 2000);

  if (item.resourceType === "text") {
    metadata.body = item.body;
    return {
      resource_type: "text",
      title: item.title,
      // Text bodies render from `description` in the Resource Library; keep a
      // copy in metadata.body too (the Resource Core text content convention).
      description: String(item.body || "").slice(0, 5000),
      visibility: item.visibility,
      metadata,
    };
  }

  if (isFileBacked(item.resourceType)) {
    // File-backed provenance + a non-sensitive asset descriptor (no path, no
    // bucket/object key, no signed URL) — parking2 §8 privacy.
    provenance.source_asset_type = "repo_asset";
    metadata.asset = {
      filename: assetInfo?.file?.originalname || item.asset?.filename || null,
      mimeType: assetInfo?.file?.mimetype || item.asset?.mimeType || null,
      sizeBytes: Number.isFinite(assetInfo?.sizeBytes) ? assetInfo.sizeBytes : null,
      checksumSha256: assetInfo?.checksumSha256 || null,
    };
    return {
      resource_type: item.resourceType,
      title: item.title,
      description: item.description ? String(item.description).slice(0, 5000) : null,
      visibility: item.visibility,
      // The bytes ride as the `file` arg to createResource; storage columns are
      // derived there. No url/body for a file-backed resource.
      metadata,
    };
  }

  return {
    resource_type: "link",
    title: item.title,
    description: item.description ? String(item.description).slice(0, 5000) : null,
    url: item.url,
    visibility: item.visibility,
    metadata,
  };
}

function attachScope({ ctx, resourceId, scope, db }) {
  if (scope.scopeType === "open_hours_cadence") {
    return resourceService.attachOpenHoursCadenceResource(ctx, resourceId, String(scope.scopeId), {}, db);
  }
  const payload = scope.scopeType === "verse"
    ? { scope_type: "verse" }
    : { scope_type: scope.scopeType, scope_id: String(scope.scopeId) };
  return resourceService.attachResource(ctx, resourceId, payload, db);
}

// Best-effort reversal of a failed import: detach created links, soft-delete
// created resource rows, THEN delete the copied target storage bytes (the row
// soft-delete never removes bytes, so an imported file would otherwise leak,
// parking2 §7/§11). Reports whether the working set + bytes were fully removed so
// the run is marked rolled_back vs failed.
async function rollbackImport({ ctx, createdLinkRefs, createdResourceIds, createdStorageObjects = [], db }) {
  let removedLinks = 0;
  let removedResources = 0;
  let removedStorageObjects = 0;
  let fullyRemoved = true;

  for (const ref of createdLinkRefs) {
    try {
      const res = await resourceService.detachResource(ctx, ref.resourceId, ref.linkId, db);
      if (res?.ok) removedLinks += 1;
      else fullyRemoved = false;
    } catch {
      fullyRemoved = false;
    }
  }
  for (const id of createdResourceIds) {
    try {
      const res = await resourceService.deleteResource(ctx, id, db);
      if (res?.ok) removedResources += 1;
      else fullyRemoved = false;
    } catch {
      fullyRemoved = false;
    }
  }
  for (const obj of createdStorageObjects) {
    try {
      const res = await __storage.deleteResourceObject({ bucket: obj.bucket, objectKey: obj.objectKey });
      if (res?.ok) removedStorageObjects += 1;
      else fullyRemoved = false;
    } catch {
      fullyRemoved = false;
    }
  }
  return { fullyRemoved, removedLinks, removedResources, removedStorageObjects };
}

function dedupe(list) {
  return Array.from(new Set((Array.isArray(list) ? list : []).filter(Boolean)));
}
