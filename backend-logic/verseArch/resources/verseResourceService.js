import { isListingVisualResource } from "../../mediaArch/verseListingVisuals.js";
import {
  admitResourceMedia,
  effectiveResourceModerationStatus,
  isResourcePendingAdmission,
  pendingResourceMarker,
  RESOURCE_HELD_STATUS,
  RESOURCE_SUBJECT,
  WITHDRAWN_MARKER_STATE,
} from "./resourceMediaAdmission.js";
import { latestAdmissions } from "../../roraArch/models/mediaAdmissionModel.js";
import { ownerAdmissionView } from "../../shared/mediaAdmission.js";
import { requireMediaPurgeCheckpoint, runMediaRemovalTask } from '../../mediaArch/mediaInvalidation.js';
// VERSE RESOURCES — R1 Service (backend, orchestration)
// Owner: business logic for the verse resource core — load verse context,
// resolve membership/role, validate through the type registry + schemas,
// enforce the central permission evaluator (incl. narrow-only link access and
// the cross-verse fence), perform verse-scoped model writes, and emit owner
// audit events as NON-FATAL side effects.
//
// Storage stance (R6): file storage privacy is driven by visibility. A `public`
// file lives in the world-readable rora-media bucket and keeps a permanent
// public URL; a `members`/`owner_only` file lives in the PRIVATE
// rora-resource-private bucket, stores NO public URL, and is opened only through
// a short-lived signed URL minted by the access endpoint AFTER a
// canViewResource permission check (see getResourceAccess). Legacy/pre-R6 file
// rows are all `public` and remain openable through their stored public URL.

import crypto from "node:crypto";
import { verifierDigest, parseVerifier, constantTimeEqual } from "../../shared/protectedData.js";

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import {
  uploadResourceObject,
  createResourceSignedUrl,
  deleteResourceObject,
  readResourceObject,
  resolveAccessModeForVisibility,
  normalizeAccessMode,
  RESOURCE_SIGNED_URL_TTL_SECONDS,
} from "../../shared/resourceStorage.js";
import { roraApiUrl } from "../../mediaArch/mediaReference.js";
import { projectMediaUrl, projectStorageObject } from "../../mediaArch/mediaProjection.js";
import { recordOwnerAuditEvent } from "../controlPlane/ownerAuditService.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
// PHASE 5b — content lifecycle observation. Best-effort and never awaited into
// a failure: a telemetry write must never break a resource operation.
import {
  CONTENT_CHANGE,
  CONTENT_KIND,
  observeContentChange,
} from "../operationalTelemetry/contentEventEmitter.js";
import * as model from "./verseResourceModel.js";
import { uploadRegistryKey } from "../../shared/stagedMediaUpload.js";
import { readImageIntrinsics } from "./imageIntrinsics.js";
import { RESOURCE_CLEANUP_STEPS, cleanupStepError, resourceCleanupPatch } from "./resourceCleanupPatch.js";
import {
  getResourceTypeDef,
  isKnownResourceType,
  isMimeAllowedForType,
  isPublicSafeOnly,
  validateResourceTypeContent,
  safeResourceUrl,
  RESOURCE_MAX_SIZE_BYTES,
} from "./resourceTypeRegistry.js";
import {
  normalizeContext,
  canManageResource,
  canCreateResource,
  canAttachResource,
  canDetachResource,
  canViewResource,
  computeEffectiveAccess,
  applyResourceVisibilityFilter,
} from "./verseResourcePermissions.js";
import {
  validateCreate,
  validateUpdate,
  validateLink,
  validateListFilters,
  RESOURCE_SCOPE_TYPES,
  scopeRequiresId,
} from "./verseResourceSchemas.js";
import {
  decodeResourceListCursor,
  encodeResourceListCursor,
  resourceListCursorFingerprint,
} from "./verseResourcePagination.js";

const RESOURCE_BUCKET = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";

export const RESOURCE_EVENTS = Object.freeze({
  CREATED: "resource_created",
  UPDATED: "resource_updated",
  ARCHIVED: "resource_archived",
  DELETED: "resource_deleted",
  LINKED: "resource_linked",
  UNLINKED: "resource_unlinked",
  MODERATED: "resource_moderated",
});

// Overridable dependency seam. Production uses the shared recipe-instance
// resolver + owner-audit writer (both read/write through the real supabase
// client); contract tests override them so the service stays deterministic and
// network-free, and can assert audit emission.
export const __deps = {
  resolveRecipeInstance: getActiveRecipeInstanceForVerse,
  recordAudit: recordOwnerAuditEvent,
  // PHASE 5b — the content emitter, on the same seam, so a contract test can
  // force it to throw and prove the resource operation still completes.
  observeContentChange,
  // Storage seam (R6). Production uses the real Supabase-backed helpers; the
  // contract tests override these so private upload + signed-URL minting can be
  // asserted (and the "no signed URL without a permission check" invariant
  // proven) with zero network.
  uploadResourceObject,
  createResourceSignedUrl,
  deleteResourceObject,
  // SR-RESOPS-02: read a held upload's exact stored bytes to re-queue its check.
  readResourceObject,
  // Media admission seam: contract tests observe the admission without a
  // database (resourceMediaAdmission.js).
  admitResourceMedia,
  // PS-FUNC-IOS-717: the storage stage of one upload (status and expiry only).
  readUploadStage,
};

// ─── Managed image intake adapters ──────────────────────────────────────────
//
// One staged→bound→discard lifecycle, parameterised by the recipe authority that
// owns the bytes. Channel Hub / Reader profile media was the first caller and
// keeps byte-identical behaviour (same authority string, same slot vocabulary,
// same deterministic intake id namespace). Showcase Wall reuses the SAME
// machinery for a Work's main image instead of growing a second Resource Core:
// the only per-authority differences are the slot→rendition vocabulary, the
// storage folder and the default row title.
const MANAGED_IMAGE_ADAPTERS = Object.freeze({
  "channel_hub.profile": Object.freeze({
    slots: Object.freeze({ avatar: "avatar.sq", banner: "banner.wide" }),
    folder: "profile",
    slotField: "profileSlot",
    title: (slot) => (slot === "avatar" ? "Profile avatar" : "Profile banner"),
  }),
  // gallery_showcase.showcase_wall main Work media. The Resource is created
  // PRIVATE and Verse-scoped; the Work's own visibility is what the Showcase
  // media gate enforces at read time, so changing a Work between Public and
  // Private never has to move bytes between buckets.
  "gallery_showcase.work": Object.freeze({
    slots: Object.freeze({ main: "work.main" }),
    folder: "showcase",
    slotField: "showcaseSlot",
    title: () => "Showcase work image",
  }),
});

const PROFILE_AUTHORITY = "channel_hub.profile";
export const READER_WORK_FILE_AUTHORITY = "reader.work_file";
export const SHOWCASE_WORK_IMAGE_AUTHORITY = "gallery_showcase.work";
export const SHOWCASE_WORK_IMAGE_RENDITION = "work.main";

// VERSE-B6S2 CP-03 (LG-ALL-res-13, S25): Resource rows a feature owns. Each is
// created by that feature's own intake (createProfileImageResource for member
// profiles and Showcase works, the creation visuals in translationRoutes) and
// is referenced by that feature's own state: a profile, a Work's
// coverResourceId, the Verse design's hero, background or search image. The
// generic library is not their management surface. It lists them nowhere and
// refuses to edit, archive, delete or attach them, so "Remove from library" can
// no longer purge bytes a profile, a Work or the Verse design still shows. Each
// feature keeps its own replace and discard path. Detach stays open: it only
// removes a placement and is the undo of an attach made before this guard.
// The value is the public `managedBy` name the client can show.
export const MANAGED_RESOURCE_AUTHORITIES = Object.freeze({
  "channel_hub.profile": "profile_image",
  "gallery_showcase.work": "showcase_work_image",
  "verse_creation_visual": "design_visual",
  // PLATFORM-SWEEP 2.2.2 (R222-READER-RESOURCE-STAGE): a Reader work file picked
  // in the composer and not yet published. Private until a work consumes it.
  "reader.work_file": "reader_work_file_stage",
});

const MANAGED_RESOURCE_REFUSALS = Object.freeze({
  profile_image: "This image is a member's profile picture. It can only be changed from that profile.",
  showcase_work_image: "This image belongs to a Showcase work. Change it from the work.",
  design_visual: "This image is part of the Verse design. Change it under Design.",
  reader_work_file_stage: "This file belongs to an unpublished Reader work draft. Publish or remove it from the draft.",
});

/** The managing authority of a Resource row, or null for an ordinary library row. */
export function managedResourceAuthority(row) {
  const metadata = row?.metadata && typeof row.metadata === "object" ? row.metadata : null;
  const authority = metadata ? String(metadata.authority || "") : "";
  return Object.prototype.hasOwnProperty.call(MANAGED_RESOURCE_AUTHORITIES, authority) ? authority : null;
}

function refuseManagedResource(row) {
  const managedBy = MANAGED_RESOURCE_AUTHORITIES[managedResourceAuthority(row)];
  return fail("RESOURCE_MANAGED_ELSEWHERE", MANAGED_RESOURCE_REFUSALS[managedBy], 409, { managedBy });
}

// A Showcase work image is readable only through the Work media gate
// (resolveDelegatedImage*), which decides on the WORK's visibility: a Private
// Work's image must be refused even to an active member. The Resource row is a
// members row, so the generic detail, access and byte routes (and the
// `renditions/work.main` route that delegates to them) would serve it to any
// member who had its id. They answer 404 instead, as for a missing row.
function workGatedResource(row) {
  // R222-READER-RESOURCE-STAGE: an unpublished Reader work-file stage is
  // readable by nobody, its uploader included, through any generic route.
  return managedResourceAuthority(row) === SHOWCASE_WORK_IMAGE_AUTHORITY
    || managedResourceAuthority(row) === READER_WORK_FILE_AUTHORITY;
}

// Server-owned metadata keys: the managed-image markers above, the media
// admission marker and the removal bookkeeping. A generic create or edit can
// neither set nor remove them, so a library row can't pose as a managed image
// and an edit can't strip a held file's admission marker.
export const RESERVED_RESOURCE_METADATA_KEYS = Object.freeze([
  "authority", "mediaAdmission", "bindingStatus", "profileSlot", "showcaseSlot",
  "visualSlot", "cleanupStatus", "bytesDisposition", "stage",
]);

/** The first reserved key a caller-supplied metadata value carries, or null. Accepts the multipart JSON string form. */
export function findReservedResourceMetadataKey(raw) {
  let metadata = raw;
  if (typeof metadata === "string") {
    try { metadata = JSON.parse(metadata); } catch { return null; }
  }
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  return RESERVED_RESOURCE_METADATA_KEYS.find((key) => Object.prototype.hasOwnProperty.call(metadata, key)) || null;
}

/** Every rendition key any managed-image adapter can emit. */
const MANAGED_RENDITION_KEYS = new Set(
  Object.values(MANAGED_IMAGE_ADAPTERS).flatMap((adapter) => Object.values(adapter.slots)),
);

function managedAdapter(authority) {
  return MANAGED_IMAGE_ADAPTERS[String(authority || PROFILE_AUTHORITY)] || null;
}

const PROFILE_IMAGE_SLOTS = MANAGED_IMAGE_ADAPTERS[PROFILE_AUTHORITY].slots;
const PROFILE_INTAKE_KEY = /^[A-Za-z0-9_-]{8,64}$/;

function profileIntakeResourceId({ verseId, userId, subaccountId, idempotencyKey, authority = PROFILE_AUTHORITY }) {
  const hex = crypto.createHash("sha256")
    .update(`${authority}\0${verseId}\0${userId}\0${subaccountId}\0${idempotencyKey}`, "utf8")
    .digest("hex")
    .slice(0, 32)
    .split("");
  // RFC 4122 variant + version bits. The digest is namespaced by the
  // server-derived actor coordinate, never by client-supplied ownership.
  hex[12] = "5";
  hex[16] = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function profileImageDescriptor({ verseId, resourceId, renditionKey }) {
  return {
    resourceId: String(resourceId),
    renditionKey,
    src: `/verses/${encodeURIComponent(verseId)}/resources/${encodeURIComponent(resourceId)}`
      + `/renditions/${encodeURIComponent(renditionKey)}`,
  };
}

function isMatchingProfileIntake(row, loaded, { normalizedSlot, fileFingerprint, authority = PROFILE_AUTHORITY }) {
  const adapter = managedAdapter(authority);
  const metadata = row?.metadata && typeof row.metadata === "object" ? row.metadata : {};
  return row
    && adapter
    && String(row.resource_type) === "image"
    && String(row.status) === "active"
    && String(metadata.authority || "") === String(authority)
    && String(metadata[adapter.slotField] || "") === normalizedSlot
    && String(row.checksum || "") === fileFingerprint
    && Number(row.created_by_user_id) === Number(loaded.context.userId)
    && Number(row.created_by_subaccount_id) === Number(loaded.context.subaccountId);
}

function fail(code, error, httpStatus = 400, details = null) {
  return details ? { ok: false, code, error, httpStatus, details } : { ok: false, code, error, httpStatus };
}

function coerceId(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// ─── PURE helpers (exported for contract tests) ─────────────────────────────

// Cross-verse fence used before any link/read/mutate that joins a resource to
// a scope. A resource from verse A may never be linked/managed through verse B.
export function assertSameVerse(resourceVerseId, contextVerseId) {
  const a = coerceId(resourceVerseId);
  const b = coerceId(contextVerseId);
  if (a == null || b == null || a !== b) {
    return { ok: false, code: "CROSS_VERSE_FORBIDDEN", error: "resource does not belong to this verse", httpStatus: 404 };
  }
  return { ok: true };
}

// Normalizes an `uploaded` descriptor into the DB storage columns. The access
// mode is taken from the descriptor when present (the R6 uploadResourceObject
// already returns it), otherwise inferred from whether a public URL exists
// (legacy two-arg callers). A PRIVATE block never carries a public URL.
export function buildStorageMetadataFromUpload({ file, uploaded, bucket = RESOURCE_BUCKET, accessMode = null }) {
  const mode = normalizeAccessMode(
    accessMode || uploaded?.storage_access_mode || (uploaded?.publicUrl ? "public" : "private"),
    "public"
  );
  return {
    storage_bucket: uploaded?.storage_bucket || uploaded?.bucket || bucket,
    storage_object_key: uploaded?.storage_object_key || uploaded?.objectKey || null,
    storage_public_url: mode === "private" ? null : (uploaded?.storage_public_url || uploaded?.publicUrl || null),
    storage_access_mode: mode,
    mime_type: file?.mimetype || null,
    size_bytes: Number.isFinite(file?.size) ? Number(file.size) : null,
    original_filename: file?.originalname ? String(file.originalname).slice(0, 255) : null,
  };
}

export function shapeResource(row, { context = null, link = null } = {}) {
  if (!row) return null;
  const effective = context ? computeEffectiveAccess(context, row, link) : null;
  const storageBacked = ["file", "image", "pdf"].includes(String(row.resource_type));
  const shaped = {
    id: String(row.id),
    verseId: coerceId(row.verse_id),
    recipeInstanceId: row.recipe_instance_id ? String(row.recipe_instance_id) : null,
    resourceType: String(row.resource_type),
    title: row.title || null,
    description: row.description || null,
    // PS-SEC-API-056: a legacy row with an unsafe scheme projects no link.
    url: safeResourceUrl(row.url),
    visibility: row.visibility || "members",
    status: row.status || "active",
    // A Resource still being checked reads `pending`, not `removed`.
    moderationStatus: effectiveResourceModerationStatus(row),
    metadata: row.metadata && typeof row.metadata === "object" ? row.metadata : {},
    createdByUserId: coerceId(row.created_by_user_id),
    createdBySubaccountId: coerceId(row.created_by_subaccount_id),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
    archivedAt: row.archived_at || null,
    deletedAt: row.deleted_at || null,
    // CP-03: null for a library row; otherwise the feature that manages it.
    managedBy: MANAGED_RESOURCE_AUTHORITIES[managedResourceAuthority(row)] || null,
  };
  if (storageBacked) {
    // R6 storage block. accessMode drives everything:
    //   private → publicUrl is ALWAYS null (no permanent URL ever leaves the
    //             backend); requiresSignedAccess flags the client to call the
    //             access endpoint. publicSafe is false (these bytes are NOT
    //             world-readable).
    //   public  → permanent public URL is exposed; publicSafe is true.
    // A signed URL is NEVER stored on the row and NEVER shaped here — it is
    // minted on demand by getResourceAccess only.
    const accessMode = normalizeAccessMode(row.storage_access_mode, "public");
    const isPrivate = accessMode === "private";
    shaped.storage = {
      // A PRIVATE object's bucket and key are infrastructure facts about bytes
      // this viewer must ask for by entity id, so neither leaves the backend.
      // They stay on public rows, where both are already visible inside the
      // public URL and where the shelf uses objectKey to decide openability.
      bucket: isPrivate ? null : (row.storage_bucket || null),
      objectKey: isPrivate ? null : (row.storage_object_key || null),
      // Projected: a public resource URL is Rora media like any other, and the
      // durable key is preferred over the stored URL when both exist.
      publicUrl: isPrivate
        ? null
        : (projectStorageObject({ bucket: row.storage_bucket, objectKey: row.storage_object_key })
          || projectMediaUrl(row.storage_public_url || null)),
      accessMode,
      // isPrivate drives whether the client must call the access endpoint. The
      // field name deliberately avoids the substring "signed" so a PUBLIC shape
      // never trips the "no signed/private URL claim" serialization guard.
      isPrivate,
      mimeType: row.mime_type || null,
      sizeBytes: Number.isFinite(Number(row.size_bytes)) ? Number(row.size_bytes) : null,
      originalFilename: row.original_filename || null,
      // publicSafe now reflects the ACTUAL mode (true only for public files),
      // not a blanket assertion. Private files are signed-access, not public.
      publicSafe: !isPrivate,
    };
  }
  if (effective) {
    shaped.effectiveVisibility = effective.effectiveVisibility;
    shaped.viewerCanManage = effective.isManager;
  }
  return shaped;
}

export function shapeLink(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    verseId: coerceId(row.verse_id),
    resourceId: row.resource_id ? String(row.resource_id) : null,
    scopeType: row.scope_type || null,
    scopeId: row.scope_id != null ? String(row.scope_id) : null,
    accessRestriction: row.access_restriction || null,
    label: row.label || null,
    note: row.note || null,
    sortIndex: row.sort_index != null ? Number(row.sort_index) : null,
    pinned: row.pinned === true,
    createdByUserId: coerceId(row.created_by_user_id),
    createdBySubaccountId: coerceId(row.created_by_subaccount_id),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

// ─── Context loading ────────────────────────────────────────────────────────

async function loadContext({ verseId, userId = null, db = supabase }) {
  const verseRow = await model.getVerseRow(verseId, db);
  if (!verseRow) return { ok: false, ...fail("VERSE_NOT_FOUND", "verse not found", 404) };

  if (["archived", "dormant", "discarded", "deleted", "removed"].includes(verseRow.status)) return { ok: false, ...fail("VERSE_NOT_FOUND", "verse not found", 404) };

  const [recipeInstance, membership] = await Promise.all([
    Promise.resolve().then(() => __deps.resolveRecipeInstance(verseId)).catch(() => null),
    userId ? model.getActiveMembership({ verseId, userId }, db).catch(() => null) : Promise.resolve(null),
  ]);

  const verseAccessAllows = String(verseRow.visibility || "").toLowerCase() === "public";
  // PHASE 1 — the verse row was already loaded here and its canonical owner id
  // was never handed to the permission evaluator, so this layer could not
  // DISPROVE a membership row that merely claimed `owner`. It still grants no
  // manager rights on ownership alone (that requirement is deliberate and
  // unchanged); passing the id only lets it refuse a claim the rest of the stack
  // refuses.
  const context = normalizeContext({
    membership,
    userId,
    ownerUserId: verseRow.owner_user_id ?? null,
    verseAccessAllows,
    // PHASE 6 — the Verse's custom-role definitions. The row is already loaded;
    // this is the only thing standing between a custom role holding
    // `verse.resources.manage` and this evaluator honouring it.
    customRoles: verseRow.governance?.roles ?? null,
  });

  return {
    ok: true,
    verseId: coerceId(verseId),
    verseRow,
    recipeInstanceId: recipeInstance?.id || null,
    membership,
    context,
  };
}

// PHASE 5b — the content-event seam for resources.
//
// Resource lifecycle already funnels through ONE function, so the content
// emitter attaches here rather than at four call sites. Only the four
// transitions that change what exists are observed; `linked`, `unlinked` and
// `moderated` change placement or state, not the item, and emitting them would
// make a consumer re-evaluate content that did not change.
const RESOURCE_CONTENT_CHANGE = Object.freeze({
  [RESOURCE_EVENTS.CREATED]: CONTENT_CHANGE.CREATED,
  [RESOURCE_EVENTS.UPDATED]: CONTENT_CHANGE.UPDATED,
  [RESOURCE_EVENTS.ARCHIVED]: CONTENT_CHANGE.REMOVED,
  [RESOURCE_EVENTS.DELETED]: CONTENT_CHANGE.REMOVED,
});

async function emitResourceEvent({ event, verseId, context, resource = null, link = null, extra = {} }) {
  // Fire-and-forget, before the audit write, so an audit failure cannot
  // suppress it and it cannot delay the caller. It never throws.
  // Guarded at the CALL SITE as well as inside the emitter, because unlike the
  // post and message writers this one is `await`ed by the resource service: an
  // escaping throw here would fail a resource operation that already succeeded.
  // The seam is injectable, so the guarantee cannot rest on the injected value.
  const contentChange = RESOURCE_CONTENT_CHANGE[event];
  if (contentChange && resource?.id) {
    try {
      __deps.observeContentChange({
        verseId,
        contentKind: CONTENT_KIND.RESOURCE,
        contentId: String(resource.id),
        change: contentChange,
        actorUserId: context?.userId ?? null,
        actorSubaccountId: context?.subaccountId ?? null,
        hasMedia: ["file", "image", "pdf"].includes(String(resource.resource_type)),
        visibility: resource.visibility || null,
        recipeInstanceId: resource.recipe_instance_id || null,
      });
    } catch (err) {
      logger.warn({ err, verseId, event }, "content event emission threw (non-fatal)");
    }
  }
  try {
    const fileBacked = resource && ["file", "image", "pdf"].includes(String(resource.resource_type));
    const accessMode = fileBacked ? normalizeAccessMode(resource.storage_access_mode, "public") : null;
    await __deps.recordAudit({
      verseId,
      actorUserId: context?.userId ?? null,
      actorSubaccountId: context?.subaccountId ?? null,
      actionType: `resource.${event}`,
      targetType: "resource",
      targetId: resource?.id ? String(resource.id) : String(verseId),
      summary: event,
      metadata: {
        event,
        resourceId: resource?.id ? String(resource.id) : null,
        resourceType: resource?.resource_type || null,
        title: resource?.title || null,
        visibility: resource?.visibility || null,
        scopeType: link?.scope_type || null,
        scopeId: link?.scope_id != null ? String(link.scope_id) : null,
        accessRestriction: link?.access_restriction || null,
        // R6: report the ACTUAL storage posture, never a blanket public-safe
        // claim. No URL (public or signed) is ever placed in audit metadata.
        storageAccessMode: accessMode,
        privateStorageEnabled: fileBacked ? accessMode === "private" : null,
        storagePublicSafe: fileBacked ? accessMode !== "private" : null,
        ...extra,
      },
    });
  } catch (err) {
    logger.warn({ err, verseId, event }, "emitResourceEvent failed (non-fatal)");
  }
}

// ─── Reads ──────────────────────────────────────────────────────────────────

export async function listResources(ctxInput, rawFilters = {}, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;

  const parsed = validateListFilters(rawFilters);
  if (!parsed.ok) return fail(parsed.code, parsed.error, 422);
  const filters = parsed.value;
  const bindingFingerprint = resourceListCursorFingerprint({
    verseId: loaded.verseId,
    userId: loaded.context.userId,
    filters,
  });
  const decodedCursor = decodeResourceListCursor(filters.cursor, bindingFingerprint);
  if (!decodedCursor.ok) return fail(decodedCursor.code, decodedCursor.error, 422);

  const readSpec = applyResourceVisibilityFilter(loaded.context, filters);
  if (readSpec.allowedVisibilities.length === 0) {
    return { ok: true, resources: [], viewer: shapeViewer(loaded.context) };
  }

  // Scope filter: resolve the resource ids placed in that scope first.
  let resourceIds = null;
  if (filters.scope_type) {
    const links = await model.listLinksForScope(
      { verseId: loaded.verseId, scopeType: filters.scope_type, scopeId: filters.scope_id ?? null },
      db
    );
    resourceIds = links.map((l) => String(l.resource_id));
    if (resourceIds.length === 0) return { ok: true, resources: [], viewer: shapeViewer(loaded.context) };
  }

  const pageSize = filters.limit || 50;
  const rows = await model.listResourcesForVerse(
    {
      verseId: loaded.verseId,
      statuses: readSpec.statuses,
      allowedVisibilities: readSpec.allowedVisibilities,
      resourceType: filters.resource_type || null,
      q: filters.q || null,
      includeRemoved: false,
      resourceIds,
      // CP-03: managed images are not library items (MANAGED_RESOURCE_AUTHORITIES).
      excludeMetadataAuthorities: Object.keys(MANAGED_RESOURCE_AUTHORITIES),
      limit: pageSize + 1,
      beforeCreatedAt: decodedCursor.value?.createdAt || null,
      beforeId: decodedCursor.value?.id || null,
    },
    db
  );

  // Final per-row permission pass (defense in depth over the query filter).
  const visibleRows = rows
    .filter((row) => canViewResource(loaded.context, row) && !managedResourceAuthority(row))
    .slice(0, pageSize);
  const resources = visibleRows.map((row) => shapeResource(row, { context: loaded.context }));
  const last = visibleRows[visibleRows.length - 1];

  // VERSE-B6S2 (LG-ALL-res-04, L-9): the caller's OWN uploads that are still
  // being checked are outside the list (it shows released rows only), so an
  // upload used to vanish after "Resource created.". The first page carries
  // them separately, newest first, marked with the owner's admission view.
  // Only the uploader ever receives a held row; nobody else's appears here.
  // iMac SR-C00-04: a failed read is `pendingMine: null` with
  // `pendingMineState: "unavailable"`, never an empty list that reads as "none".
  const pending = (!decodedCursor.value && !filters.scope_type)
    ? await listOwnPendingUploads(loaded, filters, db)
    : null;

  return {
    ok: true,
    resources,
    nextCursor: rows.length > pageSize && last ? encodeResourceListCursor(last, bindingFingerprint) : null,
    meta: { countKind: "loaded", loaded: resources.length, pageSize },
    ...(pending ? { pendingMine: pending.items, pendingMineState: pending.state } : {}),
    viewer: shapeViewer(loaded.context),
  };
}

const PENDING_MINE_LIMIT = 20;

// One held upload's check, in the operation read's words (C6-S2-RES-OPS):
// withdrawn, not_queued (no check record yet), queued (being checked or
// awaiting a person) or decided (closed).
function pendingAdmissionState(row, record, view) {
  if (row?.metadata?.mediaAdmission?.state === WITHDRAWN_MARKER_STATE) return "withdrawn";
  if (!record) return "not_queued";
  return view && OPEN_ADMISSION_STATES.has(view.admission.state) ? "queued" : "decided";
}

// `{ items, state }`: `ok`; `partial` (the uploads were read, their review
// state wasn't, so no `_moderation`); `unavailable` (they couldn't be read:
// `items` is null).
async function listOwnPendingUploads(loaded, filters, db) {
  const userId = coerceId(loaded.context.userId);
  if (userId == null) return { items: [], state: "ok" };
  try {
    const rows = (await model.listResourcesForVerse({
      verseId: loaded.verseId,
      statuses: ["active"],
      allowedVisibilities: null,
      resourceType: filters.resource_type || null,
      q: filters.q || null,
      moderationStatuses: [RESOURCE_HELD_STATUS],
      createdByUserId: userId,
      excludeMetadataAuthorities: Object.keys(MANAGED_RESOURCE_AUTHORITIES),
      limit: PENDING_MINE_LIMIT,
    }, db)).filter((row) => isResourcePendingAdmission(row) && Number(row.created_by_user_id) === userId
      && !managedResourceAuthority(row));
    if (!rows.length) return { items: [], state: "ok" };
    let admissions = new Map();
    let state = "ok";
    try {
      admissions = await latestAdmissions(RESOURCE_SUBJECT, rows.map((row) => row.id), { db });
    } catch (err) {
      logger.warn({ err, verseId: loaded.verseId }, "own pending uploads: admission state unavailable");
      state = "partial";
    }
    return {
      state,
      items: rows.map((row) => {
        const record = admissions.get(String(row.id)) || null;
        const view = ownerAdmissionView(record);
        return {
          ...shapeResource(row, { context: loaded.context }),
          ...(view ? { _moderation: view } : {}),
          // SR-PENDINGMINE-ADMISSION-01 (additive): the same states as the
          // operation read (C6-S2-RES-OPS), so "check not started" is sayable.
          // Omitted when the review state couldn't be read (state "partial").
          ...(state === "ok" ? { admission: { state: pendingAdmissionState(row, record, view) } } : {}),
        };
      }),
    };
  } catch (err) {
    logger.warn({ err, verseId: loaded.verseId }, "own pending uploads could not be read");
    return { items: null, state: "unavailable" };
  }
}

// VERSE-B6S2 (LG-ALL-res-08/10): the placements a write changed, so a shelf
// (Reader's Reference Shelf, Showcase Materials, a channel's shelf) knows to
// refresh itself without guessing.
export function changedScopesOf(links) {
  const seen = new Map();
  for (const link of Array.isArray(links) ? links : []) {
    if (!link) continue;
    const scopeType = link.scope_type ?? link.scopeType ?? null;
    if (!scopeType) continue;
    const rawId = link.scope_id ?? link.scopeId ?? null;
    const scopeId = rawId == null ? null : String(rawId);
    seen.set(`${scopeType}\0${scopeId}`, { scopeType, scopeId });
  }
  return [...seen.values()];
}

export async function getResource(ctxInput, resourceId, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  const row = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  if (!row) return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  if (!canViewResource(loaded.context, row) || workGatedResource(row)) {
    // Do not leak existence to a viewer who cannot see it.
    return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  }
  const links = canManageResource(loaded.context)
    ? (await model.listResourceLinks({ resourceId, verseId: loaded.verseId }, db)).map(shapeLink)
    : undefined;
  return {
    ok: true,
    resource: shapeResource(row, { context: loaded.context }),
    permissions: { canManage: canManageResource(loaded.context) },
    links,
  };
}

// ─── Permission-gated file access (R6) ───────────────────────────────────────
// The single path that turns a file resource into an openable URL. ORDER MATTERS
// and is security-critical:
//   1. resolve the row inside this verse (cross-verse fence via the model read)
//   2. canViewResource — denied viewers get RESOURCE_NOT_FOUND (no existence
//      leak), and crucially NO signed URL is minted before this passes
//   3. public/legacy file → return the permanent public URL (no signing)
//   4. private file → mint a short-lived signed URL and return it (never stored)
// A non-file resource has no signed access (links open their own url; text is
// inline), so it returns NOT_FILE_BACKED. canViewResource already hides
// removed/deleted/archived rows from non-managers, so a moderated-away or
// soft-deleted resource is unreachable here for members/visitors.
export async function getResourceAccess(ctxInput, resourceId, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;

  const row = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  if (!row) return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);

  // Permission gate BEFORE any URL is produced or minted.
  if (!canViewResource(loaded.context, row) || workGatedResource(row)) {
    return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  }

  const storageBacked = ["file", "image", "pdf"].includes(String(row.resource_type));
  if (!storageBacked) {
    return fail("NOT_FILE_BACKED", "only file resources expose signed access", 422);
  }

  const accessMode = normalizeAccessMode(row.storage_access_mode, "public");
  const mimeType = row.mime_type || null;
  const originalFilename = row.original_filename || null;

  if (accessMode !== "private") {
    // Public / legacy public-safe file. The URL is still permanent and still
    // needs no authorization — it is simply a Rora media URL now, so the
    // Storage origin does not travel to the browser with it.
    const stored = row.storage_public_url || null;
    const projected = projectStorageObject({ bucket: row.storage_bucket, objectKey: row.storage_object_key })
      || projectMediaUrl(stored);
    if (!projected) return fail("FILE_UNAVAILABLE", "this file has no stored object", 404);
    return {
      ok: true,
      access: {
        mode: "public",
        url: projected,
        expiresAt: null,
        expiresInSeconds: null,
        mimeType,
        originalFilename,
      },
    };
  }

  // Private file — mint a short-lived signed URL only now that access is proven.
  const bucket = row.storage_bucket || null;
  const objectKey = row.storage_object_key || null;
  if (!bucket || !objectKey) return fail("FILE_UNAVAILABLE", "this file has no stored object", 404);

  // Private file. The answer is a Rora byte route rather than a signed Storage
  // URL, and that is a narrowing, not a widening: the signed URL was a bearer
  // capability that anyone holding it could redeem from anywhere for its whole
  // TTL, whereas the byte route re-runs loadContext and canViewResource for
  // this session on every single request. Revoked membership, a moderation
  // action or a sign-out all take effect immediately instead of after the TTL.
  //
  // `expiresAt` keeps the same bound and the same field name so existing
  // consumers are unaffected; it now means "revalidate by then".
  const contentUrl = roraApiUrl(
    `/verses/${encodeURIComponent(loaded.verseId)}/resources/${encodeURIComponent(row.id)}/content`,
  );
  if (contentUrl) {
    return {
      ok: true,
      access: {
        mode: "private",
        url: contentUrl,
        expiresAt: new Date(Date.now() + RESOURCE_SIGNED_URL_TTL_SECONDS * 1000).toISOString(),
        expiresInSeconds: RESOURCE_SIGNED_URL_TTL_SECONDS,
        mimeType,
        originalFilename,
      },
    };
  }

  return fail("FILE_UNAVAILABLE", "File delivery is temporarily unavailable.", 503);
}

/**
 * The byte-route authority for a file resource.
 *
 * Deliberately a thin re-run of getResourceAccess's checks rather than a new
 * decision: same loadContext, same canViewResource, same storage-backed test,
 * same NOT_FOUND for a viewer who may not see the row. It returns the object
 * coordinates instead of a URL because its caller streams rather than redirects.
 *
 * Public resources are served through it too. They do not need it — their bytes
 * are world-readable — but a resource that is later made private must not leave
 * a working public URL behind in a rendered page, and routing both modes
 * through one authority is what guarantees that.
 */
export async function getResourceContentTarget(ctxInput, resourceId, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;

  const row = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  if (!row) return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  // 2.2.19k S4: a Verse's current hero, background or banner reaches every signed-in viewer who can see the listing
  // (owner, 19 Nov: "show them"); every other Resource keeps the Verse's own permissions.
  const viewable = canViewResource(loaded.context, row)
    || (!workGatedResource(row) && await isListingVisualResource({ verseId: loaded.verseId, row, viewerId: ctxInput.userId }));
  if (!viewable || workGatedResource(row)) {
    return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  }
  if (!["file", "image", "pdf"].includes(String(row.resource_type))) {
    return fail("NOT_FILE_BACKED", "only file resources expose byte access", 422);
  }

  const bucket = row.storage_bucket || null;
  const objectKey = row.storage_object_key || null;
  if (!bucket || !objectKey) return fail("FILE_UNAVAILABLE", "this file has no stored object", 404);
  if (await resourceBytesWithheld({ db, resourceId: row.id, bucket, objectKey })) {
    return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  }

  return {
    ok: true,
    target: {
      bucket,
      objectKey,
      accessMode: normalizeAccessMode(row.storage_access_mode, "public"),
      mimeType: row.mime_type || null,
      originalFilename: row.original_filename || null,
    },
  };
}

/**
 * The byte route answers the same preconditions the public byte authority
 * (`authorize_public_resource_media`) applies, so a member's route is never
 * looser than the gateway: a platform moderation hold on the Resource, a
 * removal fence or an erasure record withholds the bytes from everyone. A
 * failed lookup withholds (fail closed). Media safety M04.7.
 */
async function resourceBytesWithheld({ db, resourceId, bucket, objectKey }) {
  try {
    const [state, fence, erased] = await Promise.all([
      db.from("moderation_subject_state").select("visibility_state, decision_state")
        .eq("subject_type", "resource").eq("subject_id", String(resourceId)).maybeSingle(),
      db.from("media_storage_fences").select("state").eq("bucket", bucket).eq("object_key", objectKey).maybeSingle(),
      db.from("media_erasure_ledger").select("object_key").eq("bucket", bucket).eq("object_key", objectKey).maybeSingle(),
    ]);
    for (const result of [state, fence, erased]) {
      if (result?.error && !model.isMissingTableError(result.error)) throw result.error;
    }
    if (state?.data && (state.data.visibility_state !== "visible" || state.data.decision_state === "pending_review")) return true;
    if (fence?.data && fence.data.state !== "live") return true;
    if (erased?.data) return true;
    return false;
  } catch (err) {
    logger.warn({ err, context: "resource.bytesWithheld" }, "Resource byte preconditions unavailable; withholding");
    return true;
  }
}

/**
 * Ephemeral access to a managed image whose read authorization was already
 * proven by the owning recipe.
 *
 * This is the one adapter that does NOT consult Verse membership, and it exists
 * for exactly one shape of caller: a recipe runtime that owns an object whose
 * own visibility rules are stricter or broader than Resource membership. Showcase
 * is the motivating case — a PUBLIC Work must be viewable by an anonymous
 * visitor, and a PRIVATE Work must be refused even to an active member, so the
 * Work row (not the Resource row) is the authority.
 *
 * The contract on the caller is absolute: it MUST have already resolved that
 * this viewer may see the object referencing `resourceId`. What this function
 * still enforces on its own, every time:
 *
 *   · the Resource belongs to the exact Verse;
 *   · it is an image created under the expected recipe `authority`;
 *   · it is active and moderation-clean (a removed/moderated image goes dark
 *     without disclosing why);
 *   · the returned URL is minted now and short-lived — no permanent public URL,
 *     bucket, object key or token is ever returned.
 */
export async function resolveDelegatedImageAccess(
  { verseId, resourceId, authority = PROFILE_AUTHORITY },
  db = supabase,
) {
  const vid = coerceId(verseId);
  if (vid == null || !resourceId || !managedAdapter(authority)) {
    return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  }
  const row = await model.getResourceById({ resourceId: String(resourceId), verseId: vid }, db);
  const metadata = row?.metadata && typeof row.metadata === "object" ? row.metadata : {};
  if (!row
      || String(row.resource_type) !== "image"
      || String(metadata.authority || "") !== String(authority)
      || String(row.status) !== "active"
      || String(row.moderation_status || "clean") !== "clean") {
    return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  }

  const accessMode = normalizeAccessMode(row.storage_access_mode, "public");
  if (accessMode !== "private") {
    const publicUrl = row.storage_public_url || null;
    if (!publicUrl) return fail("FILE_UNAVAILABLE", "this file has no stored object", 404);
    return {
      ok: true,
      access: { mode: "public", url: publicUrl, expiresAt: null, expiresInSeconds: null,
        mimeType: row.mime_type || null, originalFilename: null },
      intrinsics: managedImageIntrinsics(metadata),
    };
  }

  const bucket = row.storage_bucket || null;
  const objectKey = row.storage_object_key || null;
  if (!bucket || !objectKey) return fail("FILE_UNAVAILABLE", "this file has no stored object", 404);
  const signed = await __deps.createResourceSignedUrl({
    bucket, objectKey, expiresInSeconds: RESOURCE_SIGNED_URL_TTL_SECONDS,
  });
  // The L1 object fence: a withheld object answers like a missing one (never a retryable failure).
  if (signed.code === "MEDIA_WITHHELD") return fail("FILE_UNAVAILABLE", "this file has no stored object", 404);
  if (!signed.ok || !signed.url) {
    return fail("SIGNED_URL_FAILED", "could not create a signed access link for this file", 502);
  }
  return {
    ok: true,
    access: {
      mode: "private",
      url: signed.url,
      expiresAt: signed.expiresAt,
      expiresInSeconds: signed.expiresInSeconds,
      mimeType: row.mime_type || null,
      originalFilename: null,
    },
    intrinsics: managedImageIntrinsics(metadata),
  };
}

/**
 * The BYTE-ACCESS form of `resolveDelegatedImageAccess`.
 *
 * Same contract, same checks, same order — it returns the object's coordinates
 * instead of a URL, because its caller streams rather than redirects.
 *
 * Why this exists rather than a projection of the URL: the delegated-image
 * authority is the WORK row, not the Resource row, so the entitlement decision
 * belongs to the recipe that owns the Work. A Rora media reference minted here
 * would be a permanent, viewer-independent handle to bytes whose visibility can
 * change — which is precisely the property a 302 to a signed Storage URL had.
 * The recipe route re-proves the Work on every byte request instead.
 *
 * `resolveDelegatedImageAccess` is retained: it is the tested minting path and
 * is still the right answer for a server-side caller that needs a URL.
 */
export async function resolveDelegatedImageTarget(
  { verseId, resourceId, authority = PROFILE_AUTHORITY },
  db = supabase,
) {
  const vid = coerceId(verseId);
  if (vid == null || !resourceId || !managedAdapter(authority)) {
    return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  }
  const row = await model.getResourceById({ resourceId: String(resourceId), verseId: vid }, db);
  const metadata = row?.metadata && typeof row.metadata === "object" ? row.metadata : {};
  // Byte-for-byte the same gate as resolveDelegatedImageAccess: exact Verse,
  // image type, the expected recipe authority marker, active, moderation-clean.
  // A removed or moderated image goes dark without disclosing why.
  if (!row
      || String(row.resource_type) !== "image"
      || String(metadata.authority || "") !== String(authority)
      || String(row.status) !== "active"
      || String(row.moderation_status || "clean") !== "clean") {
    return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  }

  const bucket = row.storage_bucket || null;
  const objectKey = row.storage_object_key || null;
  if (!bucket || !objectKey) return fail("FILE_UNAVAILABLE", "this file has no stored object", 404);

  return {
    ok: true,
    target: {
      bucket,
      objectKey,
      accessMode: normalizeAccessMode(row.storage_access_mode, "public"),
      mimeType: row.mime_type || null,
    },
    intrinsics: managedImageIntrinsics(metadata),
  };
}

/** Intrinsic pixel size recorded at intake, or nulls when it was unreadable. */
function managedImageIntrinsics(metadata) {
  const width = Number(metadata?.width);
  const height = Number(metadata?.height);
  return {
    width: Number.isSafeInteger(width) && width > 0 ? width : null,
    height: Number.isSafeInteger(height) && height > 0 ? height : null,
  };
}

/**
 * Batch existence/intrinsics probe for managed images the caller already proved
 * the viewer may see. Returns one entry per requested id that resolves; ids that
 * are missing, foreign, moderated or removed are simply absent, so a wall can
 * render an "unavailable" tombstone without learning why.
 */
export async function describeDelegatedImages(
  { verseId, resourceIds, authority = PROFILE_AUTHORITY },
  db = supabase,
) {
  const vid = coerceId(verseId);
  const ids = [...new Set((Array.isArray(resourceIds) ? resourceIds : [])
    .map((id) => String(id || "").trim().toLowerCase())
    .filter(Boolean))];
  if (vid == null || !ids.length || !managedAdapter(authority)) return new Map();
  const rows = await model.listResourcesForVerse({
    verseId: vid,
    statuses: ["active"],
    includeRemoved: false,
    resourceIds: ids,
    limit: ids.length,
  }, db);
  const out = new Map();
  for (const row of rows || []) {
    const metadata = row?.metadata && typeof row.metadata === "object" ? row.metadata : {};
    if (String(row.resource_type) !== "image") continue;
    if (String(metadata.authority || "") !== String(authority)) continue;
    if (String(row.moderation_status || "clean") !== "clean") continue;
    out.set(String(row.id).toLowerCase(), {
      resourceId: String(row.id),
      mimeType: row.mime_type || null,
      sizeBytes: Number.isFinite(Number(row.size_bytes)) ? Number(row.size_bytes) : null,
      ...managedImageIntrinsics(metadata),
    });
  }
  return out;
}

function normalizeProfileImageDescriptor(input, authority = PROFILE_AUTHORITY) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const adapter = managedAdapter(authority);
  if (!adapter) return null;
  const resourceId = typeof input.resourceId === "string" ? input.resourceId.trim().toLowerCase() : "";
  const renditionKey = typeof input.renditionKey === "string" ? input.renditionKey.trim() : "";
  if (!resourceId || !Object.values(adapter.slots).includes(renditionKey)) return null;
  return { resourceId, renditionKey };
}

async function loadProfileImageRows({ loaded, descriptors, db, requireOwned, authority = PROFILE_AUTHORITY }) {
  const normalized = (Array.isArray(descriptors) ? descriptors : [])
    .map((entry) => normalizeProfileImageDescriptor(entry, authority))
    .filter(Boolean);
  if (normalized.length !== (Array.isArray(descriptors) ? descriptors.length : 0)) {
    return fail("INVALID_PROFILE_RESOURCE", "invalid profile image descriptor", 422);
  }
  if (normalized.length === 0) return { ok: true, descriptors: [], rows: [] };

  const ids = [...new Set(normalized.map((entry) => entry.resourceId))];
  const rows = await model.listResourcesForVerse({
    verseId: loaded.verseId,
    statuses: ["active"],
    includeRemoved: false,
    // An owner may save a profile image that is still being checked: it is
    // served to others only once its admission releases it (every delegated
    // image read requires `clean`), and `canViewResource` below lets only its
    // uploader resolve a pending row.
    moderationStatuses: ["clean", RESOURCE_HELD_STATUS],
    resourceIds: ids,
    limit: ids.length,
  }, db);
  const byId = new Map(rows.map((row) => [String(row.id).toLowerCase(), row]));
  const ordered = [];
  for (const descriptor of normalized) {
    const row = byId.get(descriptor.resourceId);
    const profileOwned = String(row?.metadata?.authority || "") === String(authority)
      && Number(row?.created_by_subaccount_id) === Number(loaded.context.subaccountId)
      && Number(row?.created_by_user_id) === Number(loaded.context.userId);
    if (
      !row
      || String(row.resource_type) !== "image"
      // `removed` rows load only so an owner's still-pending upload can be
      // saved; a genuinely removed image never can.
      || (String(row.moderation_status || "clean") !== "clean" && !isResourcePendingAdmission(row))
      || !canViewResource(loaded.context, row)
      || (requireOwned && !profileOwned)
    ) {
      return fail("PROFILE_RESOURCE_NOT_FOUND", "profile image is unavailable", 404);
    }
    ordered.push(row);
  }
  return { ok: true, descriptors: normalized, rows: ordered };
}

/** Validate stable profile descriptors without minting or exposing a URL. */
export async function validateProfileImageResources(ctxInput, descriptors, db = supabase, { authority = PROFILE_AUTHORITY } = {}) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!loaded.context.isMember || !loaded.context.subaccountId) {
    return fail("FORBIDDEN", "active membership required", 403);
  }
  const result = await loadProfileImageRows({ loaded, descriptors, db, requireOwned: true, authority });
  if (!result.ok) return result;
  return {
    ok: true,
    descriptors: result.descriptors.map((descriptor) => ({ ...descriptor })),
    // Parallel to `descriptors`, never persisted with them: whether each image
    // is admitted (`clean`) or still being checked (`pending`).
    moderationStatuses: result.rows.map((row) => effectiveResourceModerationStatus(row)),
  };
}

/**
 * Finalize a profile image after the caller has made the descriptor canonical
 * profile state. Reader and other recipe-owned profile surfaces use this
 * narrow lifecycle adapter; Channel Hub performs the same transition inside
 * its transactional profile RPC.
 */
export async function commitProfileImageResourceChange(
  ctxInput,
  { descriptor = null, previousResourceId = null, slot = "avatar", authority = PROFILE_AUTHORITY } = {},
  db = supabase,
) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!loaded.context.isMember || !loaded.context.subaccountId) {
    return fail("FORBIDDEN", "active membership required", 403);
  }

  let nextRow = null;
  if (descriptor) {
    const validated = await loadProfileImageRows({
      loaded,
      descriptors: [descriptor],
      db,
      requireOwned: true,
      authority,
    });
    if (!validated.ok) return validated;
    [nextRow] = validated.rows;
    const metadata = nextRow?.metadata && typeof nextRow.metadata === "object"
      ? nextRow.metadata
      : {};
    const boundSlots = [...new Set([
      ...(Array.isArray(metadata.boundSlots) ? metadata.boundSlots.map(String) : []),
      String(slot || "avatar"),
    ])];
    nextRow = await model.updateResourceRow({
      resourceId: nextRow.id,
      verseId: loaded.verseId,
      patch: {
        metadata: {
          ...metadata,
          bindingStatus: "bound",
          boundSubaccountId: loaded.context.subaccountId,
          boundSlots,
        },
      },
    }, db);
    if (!nextRow) return fail("PROFILE_RESOURCE_NOT_FOUND", "profile image is unavailable", 404);
  }

  const previousId = String(previousResourceId || "").trim().toLowerCase();
  const nextId = String(nextRow?.id || "").trim().toLowerCase();
  if (previousId && previousId !== nextId) {
    const previous = await model.getResourceById({ resourceId: previousId, verseId: loaded.verseId }, db);
    const metadata = previous?.metadata && typeof previous.metadata === "object" ? previous.metadata : {};
    const ownedProfileImage = previous
      && String(previous.resource_type) === "image"
      && String(previous.status) === "active"
      && String(metadata.authority || "") === String(authority)
      && Number(previous.created_by_user_id) === Number(loaded.context.userId)
      && Number(previous.created_by_subaccount_id) === Number(loaded.context.subaccountId);
    if (ownedProfileImage) {
      await model.updateResourceRow({
        resourceId: previous.id,
        verseId: loaded.verseId,
        patch: {
          status: "archived",
          archived_at: new Date().toISOString(),
          metadata: { ...metadata, bindingStatus: "replaced" },
        },
      }, db);
    }
  }

  return { ok: true, descriptor: descriptor ? { ...descriptor } : null };
}

/**
 * Batch projection authority. One Verse-scoped resource read validates every
 * descriptor; the returned `src` is a backend rendition gate, never a bucket,
 * object path, public URL, or signed URL. The gate re-checks access immediately
 * before redirecting to Resource Core's ephemeral access result.
 */
export async function resolveProfileImageRenditions(ctxInput, descriptors, db = supabase, { authority = PROFILE_AUTHORITY } = {}) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  const result = await loadProfileImageRows({ loaded, descriptors, db, requireOwned: false, authority });
  if (!result.ok) return result;
  return {
    ok: true,
    renditions: result.descriptors.map((descriptor) => ({
      resourceId: descriptor.resourceId,
      renditionKey: descriptor.renditionKey,
      src: `/verses/${encodeURIComponent(loaded.verseId)}/resources/${encodeURIComponent(descriptor.resourceId)}`
        + `/renditions/${encodeURIComponent(descriptor.renditionKey)}`,
    })),
  };
}

/** Member-owned profile intake, implemented as a narrow Resource Core adapter. */
export async function createProfileImageResource(
  ctxInput,
  { slot, file, idempotencyKey, authority = PROFILE_AUTHORITY } = {},
  db = supabase,
) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!loaded.context.isMember || !loaded.context.subaccountId) {
    return fail("FORBIDDEN", "active membership required", 403);
  }
  const adapter = managedAdapter(authority);
  if (!adapter) return fail("INVALID_PROFILE_SLOT", "managed image authority is invalid", 422);
  const normalizedSlot = String(slot || "").trim().toLowerCase();
  const renditionKey = adapter.slots[normalizedSlot];
  if (!renditionKey) return fail("INVALID_PROFILE_SLOT", "profile image slot is invalid", 422);
  if (!file) return fail("FILE_REQUIRED", "profile images require an uploaded file", 422);
  if (!isMimeAllowedForType("image", file.mimetype)) {
    return fail("UNSUPPORTED_MIME", "unsupported profile image type", 415);
  }
  if (Number.isFinite(file.size) && file.size > RESOURCE_MAX_SIZE_BYTES) {
    return fail("FILE_TOO_LARGE", `file exceeds ${RESOURCE_MAX_SIZE_BYTES} bytes`, 413);
  }
  const intakeKey = String(idempotencyKey || "").trim();
  if (!PROFILE_INTAKE_KEY.test(intakeKey)) {
    return fail("INVALID_IDEMPOTENCY_KEY", "profile upload key is invalid", 400);
  }
  if (!file.buffer || !(file.buffer instanceof Uint8Array)) {
    return fail("FILE_REQUIRED", "profile images require uploaded bytes", 422);
  }
  const fileFingerprint = crypto.createHash("sha256").update(file.buffer).digest("hex");
  const resourceId = profileIntakeResourceId({
    verseId: loaded.verseId,
    userId: loaded.context.userId,
    subaccountId: loaded.context.subaccountId,
    idempotencyKey: intakeKey,
    authority,
  });
  const prior = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  if (prior) {
    if (!isMatchingProfileIntake(prior, loaded, { normalizedSlot, fileFingerprint, authority })) {
      return fail("IDEMPOTENCY_KEY_REUSED", "profile upload key was already used", 409);
    }
    return {
      ok: true,
      replayed: true,
      descriptor: profileImageDescriptor({ verseId: loaded.verseId, resourceId, renditionKey }),
    };
  }

  let storage;
  try {
    storage = await __deps.uploadResourceObject({
      file,
      accessMode: "private",
      verseId: loaded.verseId,
      folder: `verse/${loaded.verseId}/resources/${adapter.folder}`,
      ownerId: loaded.context.userId, requestKey: intakeKey,
    });
  } catch (err) {
    // PS-FUNC-IOS-717: an expired upload id is a definite refusal (the stage
    // expired or was cleaned; this id can never be stored again), not a
    // transient failure: 410, pick the file again under a new upload id.
    if (err?.code === "media_upload_expired") return fail("UPLOAD_EXPIRED", "this upload expired; pick the file again", 410);
    logger.error({ err, verseId: loaded.verseId, context: "createProfileImageResource.upload" }, "profile resource upload failed");
    return fail(err?.code === "PRIVATE_STORAGE_UNAVAILABLE" ? err.code : "UPLOAD_FAILED", "could not store profile image", 502);
  }

  const intrinsics = readImageIntrinsics(file.buffer);
  const built = await buildResourceRow({
    loaded,
    value: {
      resource_type: "image",
      title: adapter.title(normalizedSlot),
      description: null,
      visibility: "members",
      metadata: {
        authority,
        [adapter.slotField]: normalizedSlot,
        bindingStatus: "staged",
        // Intrinsic pixel size, read from the uploaded header. Recorded once at
        // intake so any surface can reserve the right box before the bytes land.
        ...(intrinsics ? { width: intrinsics.width, height: intrinsics.height } : {}),
      },
    },
    storage,
  });
  if (!built.ok) return fail(built.code, built.error, 422);
  built.row.id = resourceId;
  built.row.checksum = fileFingerprint;
  const inserted = await model.createResource(built.row, db);
  if (!inserted.ok) {
    await __deps.deleteResourceObject({
      bucket: storage?.storage_bucket,
      objectKey: storage?.storage_object_key,
    });
    // A concurrent retry may have won the deterministic primary key. Re-read
    // after cleaning this request's private object and replay only an exact
    // actor/slot/file match; every other collision is a typed rejection.
    const winner = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
    if (isMatchingProfileIntake(winner, loaded, { normalizedSlot, fileFingerprint, authority })) {
      return {
        ok: true,
        replayed: true,
        descriptor: profileImageDescriptor({ verseId: loaded.verseId, resourceId, renditionKey }),
      };
    }
    return fail(inserted.code || "CREATE_FAILED", "could not create profile image", 503);
  }
  const admission = await admitCreatedResource({ resource: inserted.resource, loaded, file, storage, db });
  if (!admission.ok) return admission;
  await emitResourceEvent({
    event: RESOURCE_EVENTS.CREATED,
    verseId: loaded.verseId,
    context: loaded.context,
    resource: inserted.resource,
    extra: { adapter: authority, [adapter.slotField]: normalizedSlot },
  });
  return {
    ok: true,
    replayed: false,
    descriptor: profileImageDescriptor({
      verseId: loaded.verseId,
      resourceId: inserted.resource.id,
      renditionKey,
    }),
    ...(admission.view ? { pending: true, _moderation: admission.view } : {}),
  };
}

/**
 * PS-FUNC-IOS-717: what became of one managed-image upload, by its upload key,
 * read-only. The Resource id is deterministic (profileIntakeResourceId) and the
 * storage stage is keyed by uploadRegistryKey, so the exact upload is found
 * without listing. States (contracts/upload-status-contract.json; the iMac's
 * review of 35a36bb9, U: "absent" only when proven):
 *   absent    — no Resource AND no stage row: never received, or cleaned and
 *               its stage record purged. Nothing is held; the same upload id
 *               may be sent again;
 *   in_flight — a live (unexpired) or published stage without a Resource yet:
 *               retry the SAME upload;
 *   expired   — a stage that expired before any Resource: the same upload id
 *               is refused (410 UPLOAD_EXPIRED). cleanupStatus "pending" (the
 *               server's cleanup job still holds or is removing the bytes and
 *               retries on its own) or "complete" (removed);
 *   staged    — a staged Resource (review "pending" while the automatic media
 *               review holds it);
 *   bound     — no longer staged: it belongs to saved state (a Work);
 *   discarded — removed by its owner; cleanupStatus says whether the bytes are
 *               gone, and media.resourceId is the handle for the idempotent
 *               DELETE retry (so a client that lost its receipt can retry).
 * A read that fails, or a stage in an unknown state, is a 503, never "absent".
 */
export async function readProfileImageIntake(ctxInput, { idempotencyKey, authority = PROFILE_AUTHORITY } = {}, db = supabase, registry = __deps.readUploadStage) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!loaded.context.isMember || !loaded.context.subaccountId) return fail("FORBIDDEN", "active membership required", 403);
  const adapter = managedAdapter(authority);
  if (!adapter) return fail("INVALID_PROFILE_SLOT", "managed image authority is invalid", 422);
  const intakeKey = String(idempotencyKey || "").trim();
  if (!PROFILE_INTAKE_KEY.test(intakeKey)) return fail("INVALID_IDEMPOTENCY_KEY", "profile upload key is invalid", 400);
  const resourceId = profileIntakeResourceId({
    verseId: loaded.verseId, userId: loaded.context.userId, subaccountId: loaded.context.subaccountId, idempotencyKey: intakeKey, authority,
  });
  let row;
  try { row = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db); }
  catch { return fail("UPLOAD_STATUS_UNAVAILABLE", "upload status is unavailable", 503); }
  const owned = row
    && String(row.metadata?.authority || "") === String(authority)
    && Number(row.created_by_user_id) === Number(loaded.context.userId)
    && Number(row.created_by_subaccount_id) === Number(loaded.context.subaccountId);
  if (owned) {
    const binding = String(row.metadata?.bindingStatus || "");
    if (String(row.status) === "deleted") {
      return { ok: true, state: "discarded", cleanupStatus: row.metadata?.cleanupStatus === "complete" ? "complete" : "retry_required", media: { resourceId } };
    }
    if (binding === "staged") {
      return { ok: true, state: "staged", review: isResourcePendingAdmission(row) ? "pending" : "clear",
        media: profileImageDescriptor({ verseId: loaded.verseId, resourceId, renditionKey: adapter.slots.main || Object.values(adapter.slots)[0] }) };
    }
    return { ok: true, state: "bound" };
  }
  let stage;
  try {
    stage = await registry({
      requestKey: uploadRegistryKey({ ownerId: loaded.context.userId, authority: "resource", folder: `verse/${loaded.verseId}/resources/${adapter.folder}`, requestKey: intakeKey }),
    }, db);
  } catch { return fail("UPLOAD_STATUS_UNAVAILABLE", "upload status is unavailable", 503); }
  return uploadStageState(stage);
}

/**
 * One stage row (or none) as an upload status, following the stage lifecycle
 * (2026-09-10_user_media_staging.sql, MEDIA_SAFETY_2026-10-06_15_stage_lifetime.sql):
 * reserved/stored until expiry, then claimed into "cleanup" (a retry lease;
 * a failed removal leaves it there and it is claimed again), "cleaned" once
 * the bytes are removed, and the cleaned row purged after 30 days. Reuse of an
 * expired, cleanup or cleaned key is refused (media_upload_expired).
 */
export function uploadStageState(stage, now = Date.now()) {
  if (!stage) return { ok: true, state: "absent" };
  const status = String(stage.status);
  const expired = new Date(stage.expires_at).getTime() <= now;
  if (status === "published") return { ok: true, state: "in_flight" };
  if (status === "reserved" || status === "stored") {
    return expired ? { ok: true, state: "expired", cleanupStatus: "pending" } : { ok: true, state: "in_flight" };
  }
  if (status === "cleanup") return { ok: true, state: "expired", cleanupStatus: "pending" };
  if (status === "cleaned") return { ok: true, state: "expired", cleanupStatus: "complete" };
  return fail("UPLOAD_STATUS_UNAVAILABLE", "upload status is unavailable", 503);
}

/** The storage stage for one request key (status and expiry only), or null. */
async function readUploadStage({ requestKey }, db = supabase) {
  const { data, error } = await db.from("media_upload_stages").select("status, expires_at").eq("request_key", requestKey).maybeSingle();
  if (error) throw Object.assign(new Error("upload_stage_unavailable"), { cause: error });
  return data || null;
}

/**
 * Dispose a profile upload that never became authoritative profile state.
 * Ownership and `bindingStatus=staged` are checked twice: once for a safe
 * public result and again by the conditional UPDATE that wins the cleanup
 * claim. A concurrent save therefore wins safely and leaves the bound bytes.
 */
export async function discardProfileImageResource(ctxInput, resourceId, db = supabase, { authority = PROFILE_AUTHORITY } = {}) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!loaded.context.isMember || !loaded.context.subaccountId) {
    return fail("FORBIDDEN", "active membership required", 403);
  }

  let row = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  const metadata = row?.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const ownedStagedProfileImage = row
    && String(row.resource_type) === "image"
    && String(metadata.authority || "") === String(authority)
    && String(metadata.bindingStatus || "") === "staged"
    && Number(row.created_by_user_id) === Number(loaded.context.userId)
    && Number(row.created_by_subaccount_id) === Number(loaded.context.subaccountId)
    && ["active", "deleted"].includes(String(row.status));
  if (!ownedStagedProfileImage) {
    return fail("PROFILE_RESOURCE_NOT_FOUND", "profile image is unavailable", 404);
  }

  if (String(row.status) === "active") {
    row = await model.deleteStagedProfileResource({
      resourceId,
      verseId: loaded.verseId,
      userId: loaded.context.userId,
      subaccountId: loaded.context.subaccountId,
      metadata,
      authority,
    }, db);
    if (!row) {
      return fail("PROFILE_RESOURCE_ALREADY_BOUND", "profile image is no longer staged", 409);
    }
  }

  const removed = await __deps.deleteResourceObject({
    bucket: row.storage_bucket,
    objectKey: row.storage_object_key,
  });
  const cleanupStatus = removed?.ok ? "complete" : "retry_required";
  const nextMetadata = { ...(row.metadata || {}), cleanupStatus };
  try {
    const updated = await model.updateResourceRow({
      resourceId,
      verseId: loaded.verseId,
      patch: { metadata: nextMetadata },
    }, db);
    if (updated) row = updated;
  } catch (err) {
    logger.warn(
      { err, verseId: loaded.verseId, resourceId, cleanupStatus },
      "profile resource cleanup status could not be persisted",
    );
  }
  await emitResourceEvent({
    event: RESOURCE_EVENTS.DELETED,
    verseId: loaded.verseId,
    context: loaded.context,
    resource: row,
    extra: { adapter: authority, cleanupStatus },
  });
  return { ok: true, discarded: true, cleanupStatus };
}

// ─── R222-READER-RESOURCE-STAGE: private Reader work-file stages ─────────────
// Contract reader-work-file-stage-2026-11-01.1
// (docs/reports/platform-sweep-2026-10/server/contracts/reader-work-file-stage-contract.json).
//
// A Reader work file is staged the moment the owner picks it, as a Resource
// Core row of the managed authority `reader.work_file`: PRIVATE storage,
// `owner_only`, listed nowhere, refused (404) by every generic Resource route
// (workGatedResource) and unattachable (refuseManagedResource). The stage runs
// today's Publish-path checks, unchanged, at pick: stageMediaUpload (L1 known
// content, CS-1 PDF parts) and then the Resource admission (automatic L2 or a
// person, by class). Publishing the work consumes it: the work names it in
// `metadata.reader.stageClaims` (server-owned) and the database (migration 27,
// reader_work_file_stage_consume_v1) promotes it to an ordinary library
// Resource of the work's visibility in the SAME transaction as the work write,
// for exactly one work. Until then nobody can read, list or link it.
export const READER_WORK_FILE_STAGE_CONTRACT = "reader-work-file-stage-2026-11-01.2";
/** PS-FUNC-API-729: the hold reason of a Reader work held for its claimed files (released/removed by migration 27). */
export const READER_WORK_FILE_HOLD_REASON = "awaiting_attached_file";
export const READER_WORK_FILE_STAGE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const READER_WORK_FILE_STAGE_KIND = "reader_work_file";
const READER_WORK_FILE_SWEEP_LIMIT = 10;
const readerWorkFileFolder = (verseId) => `verse/${verseId}/resources/reader-stage`;

function readerWorkFileType(mime) {
  const value = String(mime || "").toLowerCase();
  if (value === "application/pdf") return "pdf";
  if (value.startsWith("image/")) return "image";
  return "file";
}

function readerStageOperationId(raw) {
  const id = String(raw || "").trim().toLowerCase();
  return OPERATION_ID_PATTERN.test(id) ? id : null;
}

function readerStageTitle(title, file) {
  const raw = String(title || file?.originalname || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 200);
  return raw || "Work file";
}

function readerStageResourceId(loaded, operationId) {
  return profileIntakeResourceId({
    verseId: loaded.verseId, userId: loaded.context.userId, subaccountId: loaded.context.subaccountId,
    idempotencyKey: operationId, authority: READER_WORK_FILE_AUTHORITY,
  });
}

function readerStageOf(row) {
  const stage = row?.metadata && typeof row.metadata === "object" ? row.metadata.stage : null;
  return stage && typeof stage === "object" && stage.kind === READER_WORK_FILE_STAGE_KIND ? stage : null;
}

/** Still a stage: the managed authority and `bindingStatus: staged` (consumption removes both). */
export function isStagedReaderWorkFile(row) {
  const metadata = row?.metadata && typeof row.metadata === "object" ? row.metadata : {};
  return String(metadata.authority || "") === READER_WORK_FILE_AUTHORITY && String(metadata.bindingStatus || "") === "staged";
}

function ownsReaderStage(row, loaded) {
  return Boolean(row) && Boolean(readerStageOf(row))
    && Number(row.verse_id) === Number(loaded.verseId)
    && Number(row.created_by_user_id) === Number(loaded.context.userId)
    && Number(row.created_by_subaccount_id) === Number(loaded.context.subaccountId);
}

function readerStageExpired(row, now = Date.now()) {
  const at = new Date(readerStageOf(row)?.expiresAt || 0).getTime();
  return !Number.isFinite(at) || at <= now;
}

const READER_STAGE_STATUS_UNAVAILABLE = ["UPLOAD_STATUS_UNAVAILABLE", "The work file's status couldn't be read. Nothing was changed; check again shortly.", 503];

/**
 * clear | pending | refused (+ whether its check was never queued). From the row and its admission: never a
 * reason. Throws when the admission can't be read (the caller answers 503, never a guess).
 */
async function readerStageReview(row, db) {
  if (!isResourcePendingAdmission(row)) {
    return { review: String(row?.moderation_status || "") === "clean" ? "clear" : "refused", notQueued: false };
  }
  const admission = await admissionStateOf(row, db);
  if (admission.state === "unknown") throw Object.assign(new Error("reader stage admission unavailable"), { code: "UPLOAD_STATUS_UNAVAILABLE" });
  if (admission.state === "queued") return { review: "pending", notQueued: false };
  if (admission.state === "not_queued") return { review: "pending", notQueued: true };
  // decided while the row is still held = refused (a release sets it clean in the same transaction); withdrawn too.
  return { review: "refused", notQueued: false };
}

function readerStageFile(row) {
  return {
    resourceId: String(row.id),
    resourceType: String(row.resource_type),
    title: row.title || null,
    mimeType: row.mime_type || null,
    sizeBytes: Number.isFinite(Number(row.size_bytes)) ? Number(row.size_bytes) : null,
    originalFilename: row.original_filename || null,
  };
}

/** One stage row as the contract's answer (state + what the client may do next). */
async function readerStageAnswer(row, loaded, db, { replayed = false, requeue = false } = {}) {
  const stage = readerStageOf(row) || {};
  const base = { ok: true, operationId: String(stage.operationId || ""), ...(replayed ? { replayed: true } : {}) };
  if (String(row.status) === "deleted") {
    return { ...base, state: "discarded", cleanupStatus: row.metadata?.cleanupStatus === "complete" ? "complete" : "retry_required",
      file: { resourceId: String(row.id) } };
  }
  if (!isStagedReaderWorkFile(row)) {
    return { ...base, state: "consumed", workId: stage.consumedBy != null ? String(stage.consumedBy) : null, file: { resourceId: String(row.id) } };
  }
  let checked;
  try { checked = await readerStageReview(row, db); }
  catch { return fail(...READER_STAGE_STATUS_UNAVAILABLE); }
  if (checked.notQueued && requeue) {
    // As replayCreate: the first answer was 503 MEDIA_ADMISSION_UNAVAILABLE; queue the check of the exact stored
    // object (read back from storage), so nothing is uploaded again and nothing is released.
    const requeued = await requeueStoredAdmission({ prior: row, loaded, db });
    if (!requeued.ok) return fail("MEDIA_ADMISSION_UNAVAILABLE", "The file was stored but could not be queued for checking. Please retry.", 503,
      { committed: true, resourceId: String(row.id), held: true });
  }
  if (readerStageExpired(row)) return { ...base, state: "expired", cleanupStatus: "pending", file: { resourceId: String(row.id) } };
  return { ...base, state: "staged", review: checked.review, expiresAt: stage.expiresAt || null, file: readerStageFile(row) };
}

async function removeReaderStageBytes(loaded, row, db) {
  const removed = await __deps.deleteResourceObject({ bucket: row.storage_bucket, objectKey: row.storage_object_key })
    .catch(() => ({ ok: false }));
  const cleanupStatus = removed?.ok ? "complete" : "retry_required";
  try {
    const updated = await model.updateResourceRow({ resourceId: row.id, verseId: loaded.verseId,
      patch: { metadata: { ...(row.metadata || {}), cleanupStatus } } }, db);
    if (updated) row = updated;
  } catch (err) {
    logger.warn({ err, verseId: loaded.verseId, cleanupStatus }, "reader work-file stage cleanup status could not be persisted");
  }
  return { row, cleanupStatus };
}

/** Discard one owned, still-staged row (the conditional update loses to a concurrent consumption). */
async function discardOwnedReaderStage(loaded, row, db) {
  let current = row;
  if (String(row.status) === "active") {
    current = await model.deleteStagedProfileResource({
      resourceId: row.id, verseId: loaded.verseId, userId: loaded.context.userId,
      subaccountId: loaded.context.subaccountId, metadata: row.metadata || {}, authority: READER_WORK_FILE_AUTHORITY,
    }, db);
    if (!current) return { ok: false, lost: true };
  }
  const removed = await removeReaderStageBytes(loaded, current, db);
  return { ok: true, row: removed.row, cleanupStatus: removed.cleanupStatus };
}

/** Best effort: this actor's expired, never-consumed stages in this Verse are discarded when it stages again. */
async function sweepExpiredReaderStages(loaded, db) {
  try {
    const rows = await model.listOwnReaderWorkFileStages({ verseId: loaded.verseId, userId: loaded.context.userId,
      subaccountId: loaded.context.subaccountId, limit: READER_WORK_FILE_SWEEP_LIMIT }, db);
    for (const row of rows) {
      if (ownsReaderStage(row, loaded) && isStagedReaderWorkFile(row) && readerStageExpired(row)) await discardOwnedReaderStage(loaded, row, db);
    }
  } catch (err) {
    logger.warn({ err, verseId: loaded.verseId }, "reader work-file stage sweep skipped");
  }
}

function readerStageActor(loaded) {
  return loaded.context.isMember && loaded.context.subaccountId && canCreateResource(loaded.context);
}

/**
 * POST …/reader/work-files/:operationId: stage one picked work file. The same operation id with the same bytes
 * answers the same stage (replayed); with other bytes it is 409 STAGE_KEY_REUSED. The Reader route has already
 * proved the actor is the Reader's owner; this re-checks the Resource Core create authority.
 */
export async function stageReaderWorkFile(ctxInput, { operationId, file = null, title = null } = {}, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!readerStageActor(loaded)) return fail("FORBIDDEN", "only the Reader owner can add work files", 403);
  const opId = readerStageOperationId(operationId);
  if (!opId) return fail("invalid_operation_identity", "operation id must be a UUID", 400);
  if (!file || !(file.buffer instanceof Uint8Array) || !file.buffer.length) return fail("FILE_REQUIRED", "a work file is required", 422);
  const resourceType = readerWorkFileType(file.mimetype);
  if (!isMimeAllowedForType(resourceType, file.mimetype)) {
    return fail("UNSUPPORTED_MIME", `mime "${file.mimetype}" not allowed for a Reader work file`, 415);
  }
  if (file.buffer.length > RESOURCE_MAX_SIZE_BYTES || (Number.isFinite(file.size) && file.size > RESOURCE_MAX_SIZE_BYTES)) {
    return fail("FILE_TOO_LARGE", `file exceeds ${RESOURCE_MAX_SIZE_BYTES} bytes`, 413);
  }
  const checksum = crypto.createHash("sha256").update(file.buffer).digest("hex");
  const resourceId = readerStageResourceId(loaded, opId);
  const replay = (prior) => (ownsReaderStage(prior, loaded) && String(prior.checksum || "") === checksum
    && String(readerStageOf(prior)?.operationId || "") === opId
    ? readerStageAnswer(prior, loaded, db, { replayed: true, requeue: true })
    : fail("STAGE_KEY_REUSED", "This upload id was already used for another file. Pick the file again.", 409));
  let prior;
  try { prior = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db); }
  catch { return fail(...READER_STAGE_STATUS_UNAVAILABLE); }
  if (prior) return replay(prior);

  await sweepExpiredReaderStages(loaded, db);
  let storage;
  try {
    storage = await __deps.uploadResourceObject({
      file, accessMode: "private", verseId: loaded.verseId, folder: readerWorkFileFolder(loaded.verseId),
      ownerId: loaded.context.userId, requestKey: opId,
    });
  } catch (err) {
    if (err?.code === "media_upload_expired") return fail("UPLOAD_EXPIRED", "This upload expired. Pick the file again.", 410);
    if (err?.code === "media_upload_key_conflict") return fail("STAGE_KEY_REUSED", "This upload id was already used for another file. Pick the file again.", 409);
    if (err?.code === "PRIVATE_STORAGE_UNAVAILABLE") return fail(err.code, "Private resource storage is unavailable. Please retry later.", 503);
    // CS-1 (PS-SAFE-API-906): a file the pipeline can't check is a permanent, typed refusal (as createResource).
    if (err?.knownContent === "refused" && Number(err.status) === 400) return fail(err.code, err.message, 400);
    logger.error({ err, verseId: loaded.verseId, context: "stageReaderWorkFile.upload" }, "reader work-file stage upload failed");
    return fail("UPLOAD_FAILED", "could not store the work file", 502);
  }
  const expiresAt = new Date(Date.now() + READER_WORK_FILE_STAGE_TTL_MS).toISOString();
  const built = await buildResourceRow({
    loaded,
    value: {
      resource_type: resourceType,
      title: readerStageTitle(title, file),
      description: null,
      visibility: "owner_only",
      metadata: {
        authority: READER_WORK_FILE_AUTHORITY,
        bindingStatus: "staged",
        stage: { kind: READER_WORK_FILE_STAGE_KIND, operationId: opId, expiresAt },
      },
    },
    storage,
  });
  if (!built.ok) return fail(built.code, built.error, 422);
  built.row.id = resourceId;
  built.row.checksum = checksum;
  const inserted = await model.createResource(built.row, db);
  if (!inserted.ok) {
    // A concurrent same-key request may have won the deterministic primary key. Both share ONE storage stage
    // (the registry is keyed by the same request key), so the bytes are removed only when no row holds them.
    let winner = null;
    try { winner = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db); } catch { winner = null; }
    if (!winner || winner.storage_object_key !== storage.storage_object_key) {
      await __deps.deleteResourceObject({ bucket: storage.storage_bucket, objectKey: storage.storage_object_key }).catch(() => {});
    }
    if (winner) return replay(winner);
    return fail(inserted.code === model.VERSE_RESOURCE_TABLES_ABSENT ? inserted.code : "CREATE_FAILED", "could not stage the work file", 503);
  }
  const admission = await admitCreatedResource({ resource: inserted.resource, loaded, file, storage, db });
  if (!admission.ok) return admission;
  return readerStageAnswer(inserted.resource, loaded, db);
}

/**
 * GET …/reader/work-files/:operationId: what became of one stage, read-only (the upload-status vocabulary):
 * absent (proven: no row and no storage stage) | in_flight | expired | staged (review clear|pending|refused)
 * | consumed (workId) | discarded (cleanupStatus). A failed read is 503, never "absent".
 */
export async function readReaderWorkFileStage(ctxInput, { operationId } = {}, db = supabase, registry = __deps.readUploadStage) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!readerStageActor(loaded)) return fail("FORBIDDEN", "only the Reader owner can add work files", 403);
  const opId = readerStageOperationId(operationId);
  if (!opId) return fail("invalid_operation_identity", "operation id must be a UUID", 400);
  let row;
  try { row = await model.getResourceById({ resourceId: readerStageResourceId(loaded, opId), verseId: loaded.verseId }, db); }
  catch { return fail(...READER_STAGE_STATUS_UNAVAILABLE); }
  if (row) return ownsReaderStage(row, loaded) ? readerStageAnswer(row, loaded, db) : fail(...READER_STAGE_STATUS_UNAVAILABLE);
  let stage;
  try {
    stage = await registry({ requestKey: uploadRegistryKey({ ownerId: loaded.context.userId, authority: "resource",
      folder: readerWorkFileFolder(loaded.verseId), requestKey: opId }) }, db);
  } catch { return fail(...READER_STAGE_STATUS_UNAVAILABLE); }
  const state = uploadStageState(stage);
  return state.ok ? { ...state, operationId: opId } : state;
}

/**
 * DELETE …/reader/work-files/:operationId: remove a stage the draft no longer uses. Only a still-staged row is
 * removed (a concurrent Publish that consumed it wins: 409 STAGE_ALREADY_CONSUMED). Repeating it after a
 * discard retries the byte removal. With no row, nothing is held by this route (an in-flight upload's bytes
 * expire with their storage stage).
 */
export async function discardReaderWorkFileStage(ctxInput, { operationId } = {}, db = supabase, registry = __deps.readUploadStage) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!readerStageActor(loaded)) return fail("FORBIDDEN", "only the Reader owner can add work files", 403);
  const opId = readerStageOperationId(operationId);
  if (!opId) return fail("invalid_operation_identity", "operation id must be a UUID", 400);
  let row;
  try { row = await model.getResourceById({ resourceId: readerStageResourceId(loaded, opId), verseId: loaded.verseId }, db); }
  catch { return fail(...READER_STAGE_STATUS_UNAVAILABLE); }
  if (!row) {
    const status = await readReaderWorkFileStage(ctxInput, { operationId: opId }, db, registry);
    return status.ok ? { ...status, discarded: false } : status;
  }
  if (!ownsReaderStage(row, loaded)) return fail(...READER_STAGE_STATUS_UNAVAILABLE);
  const consumed = () => fail("STAGE_ALREADY_CONSUMED", "This file belongs to a published work. Remove it from the work instead.", 409,
    { workId: readerStageOf(row)?.consumedBy != null ? String(readerStageOf(row).consumedBy) : null });
  if (String(row.status) !== "deleted" && !isStagedReaderWorkFile(row)) return consumed();
  const discarded = await discardOwnedReaderStage(loaded, row, db);
  if (!discarded.ok) {
    try { row = await model.getResourceById({ resourceId: row.id, verseId: loaded.verseId }, db) || row; } catch { /* keep */ }
    return consumed();
  }
  return { ok: true, operationId: opId, state: "discarded", discarded: true, cleanupStatus: discarded.cleanupStatus,
    file: { resourceId: String(row.id) } };
}

/**
 * Which references of a Reader work write are this actor's own work-file stages, and may this write consume
 * them. A stage of anyone else, a discarded or expired stage, or a refused file is a typed refusal; a stage whose
 * check is still running is accepted only where `allowPending` (create: the work posts and the file serves once
 * its own check clears, as a Showcase work image) and is 409 READER_WORK_FILE_PENDING otherwise (edit: the
 * Reader edit authority requires clean references). Ids that are not stages are left to the ordinary resolver.
 */
export async function resolveReaderWorkFileClaims(ctxInput, { resourceIds = [], allowPending = false } = {}, db = supabase) {
  const none = { ok: true, stageIds: [], statuses: new Map() };
  const wanted = [...new Set((Array.isArray(resourceIds) ? resourceIds : []).map((id) => String(id || "").trim().toLowerCase()).filter(Boolean))];
  if (!wanted.length) return none;
  // One read of the referenced rows; only when one of them IS a stage does the actor's context load. A write
  // with ordinary references only is answered exactly as before (the ordinary resolver decides them).
  let rows;
  try { rows = await model.getResourcesByIds({ verseId: ctxInput?.verseId, resourceIds: wanted }, db); }
  catch { return fail(...READER_STAGE_STATUS_UNAVAILABLE); }
  const staged = rows.filter(isStagedReaderWorkFile);
  if (!staged.length) return none;
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  const stageIds = [];
  const statuses = new Map();
  for (const row of staged) {
    const id = String(row.id).toLowerCase();
    if (!ownsReaderStage(row, loaded) || String(row.status) !== "active") {
      return fail("READER_WORK_FILE_UNAVAILABLE", "That work file is no longer available. Remove it and add the file again.", 409);
    }
    if (readerStageExpired(row)) return fail("UPLOAD_EXPIRED", "This work file expired before it was published. Add the file again.", 410);
    let checked;
    try { checked = await readerStageReview(row, db); }
    catch { return fail(...READER_STAGE_STATUS_UNAVAILABLE); }
    if (checked.review === "refused") return fail("READER_WORK_FILE_REFUSED", "This file can't be used. Remove it and choose another file.", 409);
    if (checked.review === "pending" && !allowPending) {
      return fail("READER_WORK_FILE_PENDING", "The work file isn't ready yet. Nothing was changed; save again shortly.", 409, { retryable: true });
    }
    stageIds.push(id);
    statuses.set(id, checked.review === "clear" ? "clean" : "pending");
  }
  return { ok: true, stageIds, statuses };
}

/** A database refusal of a work-file stage claim (migration 27), as the 409 the client acts on; else null. */
export function readerWorkFileStageError(error) {
  const text = [error?.message, error?.details, error?.cause?.message].filter(Boolean).join(" ");
  if (/\breader_work_file_stage_used\b/.test(text)) {
    return fail("READER_WORK_FILE_STAGE_USED", "That work file was already published with another work. Add the file again.", 409,
      { reason: "reader_work_file_stage_used" });
  }
  if (/\breader_work_file_stage_(unavailable|unclaimed)\b/.test(text)) {
    return fail("READER_WORK_FILE_UNAVAILABLE", "That work file is no longer available. Remove it and add the file again.", 409,
      { reason: /unclaimed/.test(text) ? "reader_work_file_stage_unclaimed" : "reader_work_file_stage_unavailable" });
  }
  return null;
}

/**
 * After a work write committed with stage claims: the owner audit and content events today's upload-at-Publish
 * emitted at upload time (resource_created), now at publication. Never fails the write.
 */
export async function noteReaderWorkFilesPublished(ctxInput, { resourceIds = [], workId = null } = {}, db = supabase) {
  if (!Array.isArray(resourceIds) || !resourceIds.length) return;
  try {
    const loaded = await loadContext({ ...ctxInput, db });
    if (!loaded.ok) return;
    const rows = await model.getResourcesByIds({ verseId: loaded.verseId, resourceIds }, db);
    for (const row of rows) {
      if (isStagedReaderWorkFile(row) || String(readerStageOf(row)?.consumedBy ?? "") !== String(workId ?? "")) continue;
      await emitResourceEvent({ event: RESOURCE_EVENTS.CREATED, verseId: loaded.verseId, context: loaded.context, resource: row,
        extra: { adapter: READER_WORK_FILE_AUTHORITY, workId: workId == null ? null : String(workId) } });
    }
  } catch (err) {
    logger.warn({ err }, "reader work-file publication events skipped");
  }
}

export async function getProfileImageRenditionAccess(ctxInput, resourceId, renditionKey, db = supabase) {
  if (!MANAGED_RENDITION_KEYS.has(String(renditionKey || ""))) {
    return fail("RENDITION_NOT_FOUND", "rendition not found", 404);
  }
  const resource = await getResource(ctxInput, resourceId, db);
  if (!resource.ok || resource.resource?.resourceType !== "image") {
    return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  }
  return getResourceAccess(ctxInput, resourceId, db);
}

/**
 * The BYTE-ACCESS form of `getProfileImageRenditionAccess`.
 *
 * Same two gates in the same order — a known rendition key, then Resource Core's
 * own `getResource` authority (which is the membership/visibility evaluator, not
 * the Work row) — and then the object coordinates instead of a URL.
 *
 * Unlike the Showcase gate this one IS ordinary Resource Core authority, so it
 * delegates the second half to `getResourceContentTarget` rather than
 * re-deriving it.
 */
export async function getProfileImageRenditionTarget(ctxInput, resourceId, renditionKey, db = supabase) {
  if (!MANAGED_RENDITION_KEYS.has(String(renditionKey || ""))) {
    return fail("RENDITION_NOT_FOUND", "rendition not found", 404);
  }
  const resource = await getResource(ctxInput, resourceId, db);
  if (!resource.ok || resource.resource?.resourceType !== "image") {
    return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  }
  return getResourceContentTarget(ctxInput, resourceId, db);
}

function shapeViewer(context) {
  return {
    isMember: context.isMember,
    role: context.role || null,
    subaccountId: context.subaccountId ?? null,
    canManage: context.isManager,
    canCreate: context.isManager,
  };
}

// ─── Create ─────────────────────────────────────────────────────────────────

async function buildResourceRow({ loaded, value, storage = null, trustedRepoAsset = false }) {
  const metadata = value.metadata && typeof value.metadata === "object" ? value.metadata : {};
  const hasText =
    (typeof value.description === "string" && value.description.trim().length > 0) ||
    (typeof metadata.body === "string" && metadata.body.trim().length > 0);

  const content = validateResourceTypeContent(value.resource_type, {
    url: value.url || null,
    hasText,
    hasStorage: !!(storage && storage.storage_object_key),
  });
  if (!content.ok) return content;

  const row = {
    verse_id: loaded.verseId,
    recipe_instance_id: loaded.recipeInstanceId,
    resource_type: value.resource_type,
    title: value.title,
    description: value.description ?? null,
    // url is meaningful only for link resources; never carried on file/text rows.
    url: value.resource_type === "link" ? value.url ?? null : null,
    storage_bucket: storage?.storage_bucket ?? null,
    storage_object_key: storage?.storage_object_key ?? null,
    storage_public_url: storage?.storage_public_url ?? null,
    // NOT NULL in the DB (default 'public'); non-file rows resolve to 'public'.
    storage_access_mode: storage?.storage_access_mode || "public",
    mime_type: storage?.mime_type ?? null,
    size_bytes: storage?.size_bytes ?? null,
    original_filename: storage?.original_filename ?? null,
    checksum: null,
    created_by_user_id: loaded.context.userId ?? null,
    created_by_subaccount_id: loaded.context.subaccountId ?? null,
    visibility: value.visibility || "members",
    status: "active",
    // Media safety: stored bytes are admitted before anyone but the uploader
    // can reach them (resourceMediaAdmission.js). Link and text Resources
    // carry no stored media and stay `clean`.
    // A Resource Pack item whose bytes are a repository asset (verified
    // against the pack's recorded digest before upload) is operator content,
    // not a member's upload, and is not admitted. Everything else stored is
    // held (`removed` + pending marker) until its admission releases it.
    moderation_status: storage?.storage_object_key && !trustedRepoAsset ? RESOURCE_HELD_STATUS : "clean",
    metadata: storage?.storage_object_key && !trustedRepoAsset
      ? { ...metadata, mediaAdmission: pendingResourceMarker() }
      : metadata,
  };
  return { ok: true, row };
}

/**
 * Admit a just-created file Resource. A failure leaves the Resource pending
 * (invisible to everyone but its uploader) and answers 503: it never goes live
 * unadmitted.
 */
async function admitCreatedResource({ resource, loaded, file, storage, db }) {
  if (!storage?.storage_object_key || !isResourcePendingAdmission(resource)) return { ok: true, view: null };
  try {
    const admitted = await __deps.admitResourceMedia({
      resourceId: resource.id, ownerUserId: loaded.context.userId, file, storage, db,
    });
    return { ok: true, view: admitted.view };
  } catch (err) {
    logger.error({ err, verseId: loaded.verseId, context: "resource.admission" }, "Resource media admission failed; the resource stays pending");
    // Additive (SR-RESOPS-02): the item IS stored and held. With an operation
    // key, resending the same request re-queues this check (no second upload).
    return fail("MEDIA_ADMISSION_UNAVAILABLE", "The file was stored but could not be queued for checking. Please retry.", 503,
      { committed: true, resourceId: String(resource.id), held: true });
  }
}

// ─── Operation identity (VERSE-B6S2 CP05-RECOVERY-01) ───────────────────────
// A create whose answer was lost can't be settled by reading the library: the
// item may be held, refused, or still in flight, and titles aren't unique. The
// client may send `Idempotency-Key: <uuid>` (B5's header and semantics): the
// same key and the same payload answer the committed resource as `replayed`
// with nothing written again; a different payload is 409; and
// GET …/resources/operations/:operationId reads the outcome without the bytes.
// Stored on the row (migration #5: client_operation_id, unique per creator).
const OPERATION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RELIABLE_UNAVAILABLE = ["reliable_operation_unavailable", "This change could not be saved reliably right now. Nothing was changed; try again shortly.", 503];

function canonicalValue(value) {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value && typeof value === "object" && !Buffer.isBuffer(value)) {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalValue(value[key])]));
  }
  return value;
}

/**
 * Parse the optional key; the request fingerprint covers the body and the file's bytes.
 * A key that isn't a UUID is ignored (the create is unkeyed, as before): the
 * shared client has added `Idempotency-Key` to every multipart request since
 * 6beda348, and where `crypto.randomUUID` is missing that key is
 * `client-<time>-<hex>`. Refusing it would break uploads that work today.
 */
export async function resourceOperationFrom(key, { verseId, userId, payload = {}, file = null }) {
  if (key == null || String(key) === "") return { ok: true, operation: null };
  if (!OPERATION_ID_PATTERN.test(String(key))) return { ok: true, operation: null, ignoredKey: "not_uuid" };
  const id = String(key).toLowerCase();
  let fileFacts = null;
  if (file) {
    const bytes = file.buffer || null;
    fileFacts = { name: file.originalname || null, type: file.mimetype || null, size: bytes ? bytes.length : (file.size ?? null),
      sha256: bytes ? crypto.createHash("sha256").update(bytes).digest("hex") : null };
  }
  const secret = JSON.stringify(canonicalValue({ kind: "verse_resource", verseId: Number(verseId), body: payload, file: fileFacts }));
  const context = `${Number(userId)}:verse_resource:${id}`;
  try {
    return { ok: true, operation: { id, context, secret, requestHash: verifierDigest({ purpose: "client-operation", context, secret }) } };
  } catch (err) {
    logger.warn({ err, verseId }, "resource operation fingerprint unavailable");
    return fail(...RELIABLE_UNAVAILABLE);
  }
}

function sameOperationRequest(stored, operation) {
  const kid = parseVerifier(stored)?.kid;
  if (!kid) return false;
  return constantTimeEqual(stored, verifierDigest({ purpose: "client-operation", context: operation.context, secret: operation.secret, kid }));
}

async function priorOperationResource({ loaded, operationId, db }) {
  try {
    return { ok: true, prior: await model.getResourceByOperation({ verseId: loaded.verseId, userId: loaded.context.userId, operationId }, db) };
  } catch (err) {
    if (err?.code === model.RESOURCE_OPERATION_UNAVAILABLE) return fail(...RELIABLE_UNAVAILABLE);
    throw err;
  }
}

// ─── What a committed operation left behind (SR-RESOPS-01/02, iMac #916) ─────
// A replay and the settlement read describe the WHOLE submitted command, not
// just the row: the requested placement (stored with the key, migration #5)
// and, for a held upload, whether its check is queued. Each part is read; a
// part that can't be read is reported as unknown, never as an empty success.
const OPEN_ADMISSION_STATES = new Set(["checking", "awaiting_review"]);
const ADMISSION_STATE_UNAVAILABLE = ["MEDIA_ADMISSION_STATE_UNAVAILABLE", "The item is saved and held, but its check status couldn't be read. Nothing was changed; check again shortly.", 503];

function requestedPlacementOf(value) {
  if (!value?.scope_type) return null;
  return { scopeType: String(value.scope_type), scopeId: scopeRequiresId(value.scope_type) && value.scope_id != null ? String(value.scope_id) : null };
}

function storedPlacement(raw) {
  if (!raw || typeof raw !== "object" || !raw.scopeType) return null;
  return { scopeType: String(raw.scopeType), scopeId: raw.scopeId == null ? null : String(raw.scopeId) };
}

/** The held upload's check: queued (open), decided, withdrawn, not_queued (no record) or unknown (read failed). */
async function admissionStateOf(resource, db) {
  if (!isResourcePendingAdmission(resource)) return { state: "not_required" };
  let record;
  try {
    record = (await latestAdmissions(RESOURCE_SUBJECT, [resource.id], { db })).get(String(resource.id)) || null;
  } catch (err) {
    logger.warn({ err, resourceId: resource.id }, "resource operation: admission state unavailable");
    return { state: "unknown" };
  }
  const view = record ? ownerAdmissionView(record) || null : null;
  // Removed by the Verse while held: the removal stands, and no check is re-queued.
  if (resource.metadata?.mediaAdmission?.state === WITHDRAWN_MARKER_STATE) return { state: "withdrawn", view };
  if (!record) return { state: "not_queued" };
  return { state: view && OPEN_ADMISSION_STATES.has(view.admission.state) ? "queued" : "decided", view };
}

/**
 * Re-queue the check of a held upload whose admission never recorded (the
 * first answer was 503 MEDIA_ADMISSION_UNAVAILABLE). The admission is built
 * from the EXACT stored object, read back from storage, so it never depends on
 * the resend's bytes; nothing is uploaded again and nothing is released.
 */
async function requeueStoredAdmission({ prior, loaded, db }) {
  try {
    const buffer = await __deps.readResourceObject({ bucket: prior.storage_bucket, objectKey: prior.storage_object_key });
    const admitted = await __deps.admitResourceMedia({
      resourceId: prior.id,
      ownerUserId: loaded.context.userId,
      file: { buffer, mimetype: prior.mime_type || null, originalname: prior.original_filename || null, size: buffer.length },
      storage: prior,
      db,
    });
    return { ok: true, view: admitted.view || null };
  } catch (err) {
    logger.error({ err, verseId: loaded.verseId, context: "resource.admission.requeue" }, "Held resource admission could not be re-queued; it stays held");
    return { ok: false };
  }
}

async function settledParts({ prior, loaded, db }) {
  let links = null;
  try {
    links = (await model.listResourceLinks({ resourceId: prior.id, verseId: loaded.verseId }, db)).map(shapeLink);
  } catch (err) {
    logger.warn({ err, resourceId: prior.id }, "resource operation: placements unavailable");
  }
  const requested = storedPlacement(prior.client_requested_placement);
  const outcome = { state: "completed", applied: ["resource_created"], notApplied: [] };
  let placed = null;
  if (requested && links === null) {
    Object.assign(outcome, { state: "partially_applied", reason: "PLACEMENT_STATE_UNAVAILABLE",
      message: "The item is saved; whether it was placed where you asked couldn't be checked. Check again shortly.",
      unknown: ["requested_placement_attached"] });
  } else if (requested) {
    placed = links.find((link) => link.scopeType === requested.scopeType && (link.scopeId ?? null) === requested.scopeId) || null;
    if (placed) outcome.applied.push("requested_placement_attached");
    else Object.assign(outcome, { state: "partially_applied", reason: "REQUESTED_PLACEMENT_NOT_ATTACHED",
      message: "The item is saved to the library, but it isn't placed where you asked.", notApplied: ["requested_placement_attached"] });
  }
  return { links, outcome, changedScopes: changedScopesOf(placed ? [placed] : []) };
}

function heldHeadline(admission) {
  if (admission.state === "queued") return { pending: true, ...(admission.view ? { _moderation: admission.view } : {}) };
  if (["decided", "withdrawn"].includes(admission.state) && admission.view) return { _moderation: admission.view };
  return {};
}

async function replayCreate({ prior, operation, loaded, db }) {
  if (!sameOperationRequest(prior.client_request_hash, operation)) {
    return fail("idempotency_conflict", "This retry differs from the original submission. Recover the original before sending again.", 409);
  }
  if (String(prior.status) === "deleted") {
    // 409, not B5's 410: C6-S2-RS classifies it as a definite refusal.
    return fail("operation_committed_unavailable", "This submission was saved, then removed. It can't be retried.", 409,
      { committed: true, resourceId: String(prior.id) });
  }
  const held = { committed: true, resourceId: String(prior.id), held: true };
  let admission = await admissionStateOf(prior, db);
  if (admission.state === "unknown") return fail(...ADMISSION_STATE_UNAVAILABLE, held);
  let recovered = false;
  if (admission.state === "not_queued") {
    const requeued = await requeueStoredAdmission({ prior, loaded, db });
    if (!requeued.ok) return fail("MEDIA_ADMISSION_UNAVAILABLE", "The file was stored but could not be queued for checking. Please retry.", 503, held);
    admission = { state: "queued", view: requeued.view };
    recovered = true;
  }
  const parts = await settledParts({ prior, loaded, db });
  return {
    ok: true,
    replayed: true,
    resource: shapeResource(prior, { context: loaded.context }),
    ...heldHeadline(admission),
    ...(admission.state === "not_required" ? {} : { admission: { state: admission.state } }),
    permissions: { canManage: true },
    links: parts.links,
    changedScopes: parts.changedScopes,
    outcome: recovered ? { ...parts.outcome, recovered: ["media_check_queued"] } : parts.outcome,
  };
}

/**
 * GET …/resources/operations/:operationId: the settlement read for a lost create
 * answer. Only someone who may create resources here now may read it (that is
 * who could resend), and a committed item is disclosed only through the ordinary
 * read's gate (SR-RESOPS-03): anyone else gets the create route's own 403,
 * whether or not the operation committed.
 */
export async function readResourceOperation(ctxInput, operationId, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!OPERATION_ID_PATTERN.test(String(operationId || ""))) return fail("invalid_operation_identity", "operation id must be a UUID", 400);
  const refused = () => fail("FORBIDDEN", "owner, cohost, or mod role required to create resources", 403);
  if (!canCreateResource(loaded.context)) return refused();
  const id = String(operationId).toLowerCase();
  const found = await priorOperationResource({ loaded, operationId: id, db });
  if (!found.ok) return found;
  const { prior } = found;
  if (!prior) return { ok: true, operation: { id, state: "not_found" } };
  if (String(prior.status) === "deleted") return { ok: true, operation: { id, state: "committed_removed", resourceId: String(prior.id) } };
  if (!canViewResource(loaded.context, prior) || workGatedResource(prior)) return refused();
  const admission = await admissionStateOf(prior, db);
  if (admission.state === "unknown") return fail(...ADMISSION_STATE_UNAVAILABLE, { committed: true, resourceId: String(prior.id), held: true });
  const parts = await settledParts({ prior, loaded, db });
  const notQueued = admission.state === "not_queued";
  const outcome = notQueued
    ? { ...parts.outcome, state: "partially_applied", reason: parts.outcome.reason || "MEDIA_CHECK_NOT_QUEUED",
      message: parts.outcome.message || "The file is saved and held, but its check isn't queued. Send the same upload again to queue it, or remove it.",
      notApplied: [...parts.outcome.notApplied, "media_check_queued"] }
    : parts.outcome;
  return {
    ok: true,
    operation: {
      id,
      state: "committed",
      resource: shapeResource(prior, { context: loaded.context }),
      ...heldHeadline(admission),
      ...(admission.state === "not_required" ? {} : { admission: { state: admission.state } }),
      links: parts.links,
      changedScopes: parts.changedScopes,
      outcome,
    },
  };
}

export async function createResource(ctxInput, rawPayload = {}, file = null, db = supabase, { trustedRepoAsset = null, operation = null } = {}) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!canCreateResource(loaded.context)) {
    return fail("FORBIDDEN", "owner, cohost, or mod role required to create resources", 403);
  }

  const parsed = validateCreate(rawPayload);
  if (!parsed.ok) return fail(parsed.code, parsed.error, 422);
  const value = parsed.value;

  if (!isKnownResourceType(value.resource_type)) {
    return fail("UNKNOWN_RESOURCE_TYPE", `unknown resource_type "${value.resource_type}"`, 422);
  }

  // CP05-RECOVERY-01: an operation that already committed is answered before
  // any storage write; a different payload under the same key is refused.
  if (operation) {
    const found = await priorOperationResource({ loaded, operationId: operation.id, db });
    if (!found.ok) return found;
    if (found.prior) return replayCreate({ prior: found.prior, operation, loaded, db });
  }

  // File-backed types: validate + upload to the bucket dictated by visibility.
  // public visibility → public bucket (permanent URL). members/owner_only →
  // PRIVATE bucket (no public URL; signed access only). There is NO silent
  // public fallback for a private file — if the private bucket is unprovisioned
  // the create fails loudly so a sensitive file is never world-readable.
  let storage = null;
  let trustedRepoAssetVerified = false;
  const def = getResourceTypeDef(value.resource_type);
  if (def.requiresStorage) {
    if (!file) return fail("FILE_REQUIRED", `${value.resource_type} resources require an uploaded file`, 422);
    if (!isMimeAllowedForType(value.resource_type, file.mimetype)) {
      return fail("UNSUPPORTED_MIME", `mime "${file.mimetype}" not allowed for ${value.resource_type}`, 415);
    }
    if (Number.isFinite(file.size) && file.size > RESOURCE_MAX_SIZE_BYTES) {
      return fail("FILE_TOO_LARGE", `file exceeds ${RESOURCE_MAX_SIZE_BYTES} bytes`, 413);
    }
    const accessMode = resolveAccessModeForVisibility(value.visibility || "members");
    // Server-side callers only (never a request field): the exact repository
    // bytes a Resource Pack declares, checked before any re-encoding.
    if (trustedRepoAsset) {
      const declared = String(trustedRepoAsset.checksumSha256 || "").toLowerCase();
      const actual = Buffer.isBuffer(file.buffer) ? crypto.createHash("sha256").update(file.buffer).digest("hex") : "";
      trustedRepoAssetVerified = /^[0-9a-f]{64}$/.test(declared) && declared === actual;
      if (!trustedRepoAssetVerified) return fail("ASSET_DIGEST_MISMATCH", "pack asset bytes do not match the pack", 422);
    }
    try {
      storage = await __deps.uploadResourceObject({ file, accessMode, verseId: loaded.verseId, ownerId: loaded.context.userId });
    } catch (err) {
      if (err?.code === "PRIVATE_STORAGE_UNAVAILABLE") {
        logger.error({ err, verseId: loaded.verseId, context: "createResource.upload" }, "private resource storage unavailable");
        return fail(
          "PRIVATE_STORAGE_UNAVAILABLE",
          "Private resource storage is unavailable. Please retry later or contact support.",
          503
        );
      }
      // CS-1 (PS-SAFE-API-906): a file the pipeline can't check (over a scanning
      // limit, carrying an embedded file, unparseable) is a permanent, typed refusal.
      if (err?.knownContent === "refused" && Number(err.status) === 400) return fail(err.code, err.message, 400);
      logger.error({ err, verseId: loaded.verseId, context: "createResource.upload" }, "resource upload failed");
      return fail("UPLOAD_FAILED", "could not store the uploaded file", 502);
    }
  } else if (file) {
    return fail("FILE_NOT_ALLOWED", `${value.resource_type} resources do not accept a file`, 422);
  }

  const built = await buildResourceRow({ loaded, value, storage, trustedRepoAsset: trustedRepoAssetVerified });
  if (!built.ok) return fail(built.code, built.error, 422);
  if (operation) Object.assign(built.row, { client_operation_id: operation.id, client_request_hash: operation.requestHash, client_requested_placement: requestedPlacementOf(value) });

  const result = await model.createResource(built.row, db);
  if (!result.ok && operation && String(result.code) === "23505") {
    // The same key committed concurrently: this attempt's stored bytes are
    // removed, and the committed resource is answered.
    if (storage?.storage_object_key) {
      await __deps.deleteResourceObject({ bucket: storage.storage_bucket, objectKey: storage.storage_object_key }).catch((err) => {
        logger.warn({ err, verseId: loaded.verseId }, "resource operation race: duplicate upload cleanup failed");
      });
    }
    const found = await priorOperationResource({ loaded, operationId: operation.id, db });
    if (found.ok && found.prior) return replayCreate({ prior: found.prior, operation, loaded, db });
  }
  if (!result.ok) {
    if (result.code === model.VERSE_RESOURCE_TABLES_ABSENT) {
      return fail("VERSE_RESOURCE_TABLES_ABSENT", "verse resource tables are not applied yet", 503);
    }
    return fail(result.code || "CREATE_FAILED", "could not create resource", 400);
  }
  const resource = result.resource;
  const admission = await admitCreatedResource({ resource, loaded, file, storage, db });
  if (!admission.ok) return admission;

  await emitResourceEvent({ event: RESOURCE_EVENTS.CREATED, verseId: loaded.verseId, context: loaded.context, resource });

  // Optional attach-on-create.
  let link = null;
  let placementOutcome = null;
  if (value.scope_type) {
    const attach = await attachResourceInternal({ loaded, resource, scope: value, db });
    if (attach.ok) {
      link = attach.link;
      placementOutcome = {
        state: "completed",
        applied: ["resource_created", "requested_placement_attached"],
        notApplied: [],
      };
    } else {
      // H14 — creation is the primary write and remains useful as a library
      // item, so deleting it would be the wrong compensation. Preserve it and
      // report the dependent placement failure as a typed partial outcome.
      placementOutcome = {
        state: "partially_applied",
        reason: attach.code || "ATTACH_FAILED",
        message: attach.error || "Resource created, but its requested placement could not be attached.",
        applied: ["resource_created"],
        notApplied: ["requested_placement_attached"],
      };
    }
  }

  return {
    ok: true,
    resource: shapeResource(resource, { context: loaded.context }),
    ...(admission.view ? { pending: true, _moderation: admission.view } : {}),
    permissions: { canManage: true },
    links: link ? [shapeLink(link)] : [],
    changedScopes: changedScopesOf(link ? [link] : []),
    outcome: placementOutcome || {
      state: "completed",
      applied: ["resource_created"],
      notApplied: [],
    },
  };
}

export function createLinkResource(ctxInput, payload = {}, db = supabase) {
  return createResource(ctxInput, { ...payload, resource_type: "link" }, null, db);
}

export function createTextResource(ctxInput, payload = {}, db = supabase) {
  return createResource(ctxInput, { ...payload, resource_type: "text" }, null, db);
}

export function createFileResource(ctxInput, file, payload = {}, db = supabase) {
  const type = payload.resource_type && isPublicSafeOnly(payload.resource_type) ? payload.resource_type : "file";
  return createResource(ctxInput, { ...payload, resource_type: type }, file, db);
}

// ─── Update / lifecycle ─────────────────────────────────────────────────────

export async function updateResource(ctxInput, resourceId, rawPayload = {}, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!canManageResource(loaded.context)) return fail("FORBIDDEN", "manager role required to update resources", 403);

  const existing = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  if (!existing) return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  if (managedResourceAuthority(existing)) return refuseManagedResource(existing);

  const parsed = validateUpdate(rawPayload);
  if (!parsed.ok) return fail(parsed.code, parsed.error, 422);
  const reservedKey = findReservedResourceMetadataKey(parsed.value.metadata);
  if (reservedKey) {
    return fail("RESERVED_RESOURCE_METADATA", `metadata.${reservedKey} is set by Rora and can't be edited`, 422, { key: reservedKey });
  }

  // CP-03 (LG-ALL-res-05, L-9): a Public file's bytes sit in the public bucket,
  // which only the public media authority serves, and only while the row is
  // public. Narrowing the row would not move the bytes: copies already fetched
  // or cached stay out, and the members it was narrowed to would lose the file
  // too, since its URL is the public one. Refused, with what to do instead. A
  // members file made public keeps its private bytes and the byte route serves
  // the wider audience, so widening stays allowed.
  if (parsed.value.visibility !== undefined && parsed.value.visibility !== existing.visibility
    && ["file", "image", "pdf"].includes(String(existing.resource_type))
    && existing.storage_object_key
    && normalizeAccessMode(existing.storage_access_mode, "public") === "public"
    && resolveAccessModeForVisibility(parsed.value.visibility) === "private") {
    return fail(
      "RESOURCE_VISIBILITY_NARROWING_REFUSED",
      "This file was shared publicly, so it can't be limited now. Upload it again for members only, then remove this copy.",
      409,
      { currentVisibility: existing.visibility || null, requestedVisibility: parsed.value.visibility, storageAccessMode: "public" },
    );
  }

  const patch = {};
  if (parsed.value.title !== undefined) patch.title = parsed.value.title;
  if (parsed.value.description !== undefined) patch.description = parsed.value.description;
  if (parsed.value.visibility !== undefined) patch.visibility = parsed.value.visibility;
  if (parsed.value.metadata !== undefined) {
    // The stored server-owned keys (a held file's admission marker) survive a
    // metadata replace.
    const stored = existing.metadata && typeof existing.metadata === "object" ? existing.metadata : {};
    const kept = Object.fromEntries(RESERVED_RESOURCE_METADATA_KEYS
      .filter((key) => Object.prototype.hasOwnProperty.call(stored, key))
      .map((key) => [key, stored[key]]));
    patch.metadata = { ...(parsed.value.metadata || {}), ...kept };
  }
  if (parsed.value.status !== undefined) {
    patch.status = parsed.value.status;
    patch.archived_at = parsed.value.status === "archived" ? new Date().toISOString() : null;
  }

  const updated = await model.updateResourceRow({ resourceId, verseId: loaded.verseId, patch }, db);
  if (!updated) return fail("VERSE_RESOURCE_TABLES_ABSENT", "verse resource tables are not applied yet", 503);

  await emitResourceEvent({ event: RESOURCE_EVENTS.UPDATED, verseId: loaded.verseId, context: loaded.context, resource: updated, extra: { fields: Object.keys(patch) } });
  return { ok: true, resource: shapeResource(updated, { context: loaded.context }) };
}

export async function archiveResource(ctxInput, resourceId, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!canManageResource(loaded.context)) return fail("FORBIDDEN", "manager role required to archive resources", 403);

  const existing = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  if (!existing) return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  if (managedResourceAuthority(existing)) return refuseManagedResource(existing);
  // CP05-RECOVERY-01: archiving an archived item is a replay; nothing is rewritten.
  if (String(existing.status) === "archived") {
    return { ok: true, replayed: true, resource: shapeResource(existing, { context: loaded.context }) };
  }

  const updated = await model.archiveResource({ resourceId, verseId: loaded.verseId }, db);
  if (!updated) return fail("VERSE_RESOURCE_TABLES_ABSENT", "verse resource tables are not applied yet", 503);

  await emitResourceEvent({ event: RESOURCE_EVENTS.ARCHIVED, verseId: loaded.verseId, context: loaded.context, resource: updated });
  return { ok: true, resource: shapeResource(updated, { context: loaded.context }) };
}

export async function deleteResource(ctxInput, resourceId, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!canManageResource(loaded.context)) return fail("FORBIDDEN", "manager role required to delete resources", 403);

  const existing = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  if (!existing) return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  // Before the soft delete and the purge: a managed image's bytes are still shown.
  if (managedResourceAuthority(existing)) return refuseManagedResource(existing);

  // CP05-RECOVERY-01: removing a removed item is a replay. The row isn't
  // rewritten; an unfinished cleanup is still retried (the documented
  // `cleanup_retry_required` path); a finished one is answered from the row.
  const repeat = String(existing.status) === "deleted";
  let updated = existing;
  if (!repeat) {
    updated = await model.deleteResource({ resourceId, verseId: loaded.verseId }, db);
    if (!updated) return fail("VERSE_RESOURCE_TABLES_ABSENT", "verse resource tables are not applied yet", 503);
  }

  const cleanup = repeat && existing.metadata?.cleanupStatus === "complete"
    ? { completed: true }
    : await runMediaRemovalTask({ kind: 'resource', id: resourceId, db });
  const finalRow = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db) || updated;
  if (!repeat) await emitResourceEvent({ event: RESOURCE_EVENTS.DELETED, verseId: loaded.verseId, context: loaded.context, resource: finalRow });
  return {
    ok: true, ...(repeat ? { replayed: true } : {}), resource: shapeResource(finalRow, { context: loaded.context }),
    removal: { state: "removed_from_library", resourceRow: "soft_deleted",
      storedBytes: cleanup.completed ? (finalRow.metadata?.bytesDisposition === 'retained_current_reference' ? 'retained_current_reference' : 'deleted') : "cleanup_retry_required",
      placementLinks: cleanup.completed ? "deleted" : "cleanup_retry_required", restoreAvailableHere: false },
  };
}
// A soft-deleted row is the durable pointer inventory. A failed/unconfigured
// purge keeps it intact; the worker retries without another library action.
// PS-FUNC-API-070: every failure names its step (codes only, resourceCleanupPatch.js); each step is safe to repeat
// (the byte removal of an already-removed object answers 'removing' again; links already gone delete nothing), so a
// retry finishes where the last attempt stopped. The scrub needs migration 29 (deleted rows exempt from
// verse_resources_content_chk); before it, the scrub step fails with pgCode 23514.
export async function completeResourceMediaRemoval(resourceId, db = supabase) {
  const { data: existing, error } = await db.from('verse_resources').select('*').eq('id', resourceId).maybeSingle();
  if (error || !existing || existing.status !== 'deleted') throw cleanupStepError(RESOURCE_CLEANUP_STEPS.STATE, error);
  let bytesDisposition = 'removed';
  if (existing.storage_bucket && existing.storage_object_key) {
    const removed = await __deps.deleteResourceObject({ bucket: existing.storage_bucket, objectKey: existing.storage_object_key });
    if (!removed?.ok) throw cleanupStepError(RESOURCE_CLEANUP_STEPS.BYTES);
    bytesDisposition = removed.disposition || 'removed';
  }
  await requireMediaPurgeCheckpoint('resource', resourceId, db);
  let links;
  try { links = await model.deleteResourceLinks({ resourceId, verseId: existing.verse_id }, db); }
  catch (linkError) { throw cleanupStepError(RESOURCE_CLEANUP_STEPS.LINKS, linkError); }
  if (!links.ok) throw cleanupStepError(RESOURCE_CLEANUP_STEPS.LINKS);
  let updated;
  try {
    updated = await model.updateResourceRow({ resourceId, verseId: existing.verse_id, patch: resourceCleanupPatch(bytesDisposition) }, db);
  } catch (rowError) { throw cleanupStepError(RESOURCE_CLEANUP_STEPS.ROW, rowError); }
  if (!updated) throw cleanupStepError(RESOURCE_CLEANUP_STEPS.ROW);
}

// ─── Links / scopes ─────────────────────────────────────────────────────────

async function attachResourceInternal({ loaded, resource, scope, db }) {
  // Cross-verse fence: the resource must belong to this verse.
  const same = assertSameVerse(resource.verse_id, loaded.verseId);
  if (!same.ok) return same;

  const validScope = validateLink(scope);
  if (!validScope.ok) return fail(validScope.code, validScope.error, 422);
  const v = validScope.value;

  // Every non-verse scope (channel / open_hours / open_hours_cadence / hearth)
  // requires a non-empty scope_id; only the verse-library scope stores null.
  if (scopeRequiresId(v.scope_type) && !(v.scope_id != null && String(v.scope_id).trim())) {
    return fail("SCOPE_ID_REQUIRED", `${v.scope_type} scope requires scope_id`, 422);
  }

  if (v.scope_type === "channel") {
    let target;
    try {
      target = await model.getActiveChannelScopeTarget({
        verseId: loaded.verseId,
        channelId: v.scope_id,
      }, db);
    } catch (err) {
      logger.warn({ err, verseId: loaded.verseId }, "resource channel scope resolution failed");
      return fail("CHANNEL_SCOPE_UNAVAILABLE", "channel scope is temporarily unavailable", 503);
    }
    if (!target) return fail("CHANNEL_SCOPE_NOT_FOUND", "channel scope not found in this verse", 404);
  }

  const row = {
    verse_id: loaded.verseId,
    resource_id: String(resource.id),
    scope_type: v.scope_type,
    scope_id: scopeRequiresId(v.scope_type) ? String(v.scope_id) : null,
    access_restriction: v.access_restriction ?? null,
    label: v.label ?? null,
    note: v.note ?? null,
    sort_index: v.sort_index ?? null,
    pinned: v.pinned === true,
    created_by_user_id: loaded.context.userId ?? null,
    created_by_subaccount_id: loaded.context.subaccountId ?? null,
  };

  const existing = await model.getResourceLinkForPlacement({
    verseId: loaded.verseId,
    resourceId: resource.id,
    scopeType: v.scope_type,
    scopeId: row.scope_id,
  }, db);
  if (existing) return { ok: true, link: existing, idempotent: true };

  const result = await model.createResourceLink(row, db);
  if (!result.ok) {
    if (result.code === model.VERSE_RESOURCE_TABLES_ABSENT) {
      return fail("VERSE_RESOURCE_TABLES_ABSENT", "verse resource tables are not applied yet", 503);
    }
    if (result.code === "CHANNEL_SCOPE_NOT_BOUND") {
      return fail("CHANNEL_SCOPE_NOT_FOUND", "channel scope not found in this verse", 404);
    }
    if (result.code === "RESOURCE_SCOPE_NOT_BOUND") {
      return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
    }
    return fail(result.code || "ATTACH_FAILED", "could not attach resource", 400);
  }

  if (!result.idempotent) {
    await emitResourceEvent({ event: RESOURCE_EVENTS.LINKED, verseId: loaded.verseId, context: loaded.context, resource, link: result.link });
  }
  return { ok: true, link: result.link };
}

export async function attachResource(ctxInput, resourceId, scopePayload = {}, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  if (!canAttachResource(loaded.context, scopePayload)) {
    return fail("FORBIDDEN", "manager role required to attach resources", 403);
  }
  const resource = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  if (!resource) return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  if (managedResourceAuthority(resource)) return refuseManagedResource(resource);

  const attach = await attachResourceInternal({ loaded, resource, scope: scopePayload, db });
  if (!attach.ok) return attach;
  return { ok: true, link: shapeLink(attach.link), changedScopes: changedScopesOf([attach.link]) };
}

export async function detachResource(ctxInput, resourceId, linkId, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;

  const resource = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  if (!resource) return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);

  const link = await model.getResourceLinkById({ linkId, verseId: loaded.verseId }, db);
  if (!link || String(link.resource_id) !== String(resourceId)) {
    return fail("LINK_NOT_FOUND", "link not found for this resource in this verse", 404);
  }
  if (!canDetachResource(loaded.context, resource, link)) {
    return fail("FORBIDDEN", "manager role required to detach resources", 403);
  }

  const removed = await model.deleteResourceLink({ linkId, verseId: loaded.verseId }, db);
  if (!removed.ok) return fail("VERSE_RESOURCE_TABLES_ABSENT", "verse resource tables are not applied yet", 503);

  await emitResourceEvent({ event: RESOURCE_EVENTS.UNLINKED, verseId: loaded.verseId, context: loaded.context, resource, link });
  return { ok: true, removed: removed.removed, changedScopes: changedScopesOf([link]) };
}

export async function listLinks(ctxInput, resourceId, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  const resource = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  if (!resource) return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  if (!canViewResource(loaded.context, resource)) {
    return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  }

  const links = await model.listResourceLinks({ resourceId, verseId: loaded.verseId }, db);
  // Managers see every placement; members only see placements they can access.
  const visible = canManageResource(loaded.context)
    ? links
    : links.filter((l) => canViewResource(loaded.context, resource, l));
  return { ok: true, links: visible.map(shapeLink) };
}

export async function listScopeResources(ctxInput, scopeType, scopeId, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  return listScopeResourcesWith(loaded, scopeType, scopeId, db);
}

// Inner scope read over an already-loaded context. Split out so the Hybrid Club
// adapters (Open Hours cadence) can run an ownership gate between context load
// and the scope read without paying for a second loadContext.
async function listScopeResourcesWith(loaded, scopeType, scopeId, db = supabase) {
  if (!RESOURCE_SCOPE_TYPES.includes(scopeType)) {
    return fail("UNSUPPORTED_SCOPE", `unsupported scope_type "${scopeType}"`, 422);
  }
  if (scopeRequiresId(scopeType) && !(scopeId != null && String(scopeId).trim())) {
    return fail("SCOPE_ID_REQUIRED", `${scopeType} scope requires scope_id`, 422);
  }
  if (scopeType === "channel") {
    let target;
    try {
      target = await model.getActiveChannelScopeTarget({
        verseId: loaded.verseId,
        channelId: scopeId,
      }, db);
    } catch (err) {
      logger.warn({ err, verseId: loaded.verseId }, "resource channel scope read resolution failed");
      return fail("CHANNEL_SCOPE_UNAVAILABLE", "channel scope is temporarily unavailable", 503);
    }
    if (!target) return fail("CHANNEL_SCOPE_NOT_FOUND", "channel scope not found in this verse", 404);
  }
  const links = await model.listLinksForScope({ verseId: loaded.verseId, scopeType, scopeId: scopeId ?? null }, db);
  const out = [];
  for (const link of links) {
    const resource = await model.getResourceById({ resourceId: link.resource_id, verseId: loaded.verseId }, db);
    if (!resource) continue;
    if (!canViewResource(loaded.context, resource, link)) continue;
    out.push({ link: shapeLink(link), resource: shapeResource(resource, { context: loaded.context, link }) });
  }
  return { ok: true, scope: { scopeType, scopeId: scopeId ?? null }, items: out };
}

// ─── Hybrid Club recipe adapters (HC-R2) ─────────────────────────────────────
// Thin readers/attachers over the certified Resource Core scope primitives.
// They add ONLY recipe placement meaning + (for cadence) ownership validation;
// storage, permissions, visibility, signed access, moderation, removal, and
// cleanup all remain Resource Core's authority. scope_id is the literal "main"
// for the recipe-wide Open Hours / Hearth materials, and the cadence id for
// cadence-scoped materials.
export const OPEN_HOURS_SCOPE_ID = "main";
export const HEARTH_SCOPE_ID = "main";

export function listOpenHoursResources(ctxInput, db = supabase) {
  return listScopeResources(ctxInput, "open_hours", OPEN_HOURS_SCOPE_ID, db);
}

export function listHearthResources(ctxInput, db = supabase) {
  return listScopeResources(ctxInput, "hearth", HEARTH_SCOPE_ID, db);
}

// Verse-scoped cadence ownership gate. Fails closed (CADENCE_NOT_FOUND) when the
// cadence does not belong to this verse, so an `open_hours_cadence` link can
// never dangle off a foreign / nonexistent cadence (HC-R1 risk §16).
async function assertCadenceInVerse({ verseId, cadenceId, db }) {
  if (!(cadenceId != null && String(cadenceId).trim())) {
    return fail("CADENCE_REQUIRED", "cadence id required", 422);
  }
  const cadence = await model.getCadenceForVerse({ cadenceId, verseId }, db);
  if (!cadence) return fail("CADENCE_NOT_FOUND", "cadence not found in this verse", 404);
  return { ok: true, cadence };
}

export async function listOpenHoursCadenceResources(ctxInput, cadenceId, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;
  const gate = await assertCadenceInVerse({ verseId: loaded.verseId, cadenceId, db });
  if (!gate.ok) return gate;
  return listScopeResourcesWith(loaded, "open_hours_cadence", String(cadenceId), db);
}

// Thin cadence attach adapter: validates cadence ownership BEFORE calling the
// Resource Core attach, so the generic attach-on-create bypass can never create
// a cadence link for a foreign cadence. Detach uses the generic Resource Core
// endpoint (link ids are already verse-scoped, so no extra gate is needed).
export async function attachOpenHoursCadenceResource(ctxInput, resourceId, cadenceId, extra = {}, db = supabase) {
  const loaded = await loadContext({ ...ctxInput, db });
  if (!loaded.ok) return loaded;

  const scopePayload = { ...extra, scope_type: "open_hours_cadence", scope_id: String(cadenceId) };
  if (!canAttachResource(loaded.context, scopePayload)) {
    return fail("FORBIDDEN", "manager role required to attach resources", 403);
  }
  const gate = await assertCadenceInVerse({ verseId: loaded.verseId, cadenceId, db });
  if (!gate.ok) return gate;

  const resource = await model.getResourceById({ resourceId, verseId: loaded.verseId }, db);
  if (!resource) return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);
  if (managedResourceAuthority(resource)) return refuseManagedResource(resource);

  const attach = await attachResourceInternal({ loaded, resource, scope: scopePayload, db });
  if (!attach.ok) return attach;
  return { ok: true, link: shapeLink(attach.link) };
}

// Cadence-archive cleanup hook (called from the cadence lifecycle when an active
// cadence is archived/replaced). Removes only the cadence's placement links and
// leaves the verse-owned resource rows intact. Non-fatal + idempotent.
export function removeOpenHoursCadenceResourceLinks({ verseId, cadenceId, actor = null, reason = "open_hours_cadence_archived", db = supabase } = {}) {
  return removeResourceLinksForScope({ verseId, scopeType: "open_hours_cadence", scopeId: String(cadenceId), actor, reason, db });
}

// ─── Scope cleanup helper (R3 channel-delete wiring will call this) ──────────
// Idempotent: removes the matching verse_resource_links rows and NEVER touches
// verse_resources rows. Returns the removed count. (R0 §8 / brief §9.)
export async function removeResourceLinksForScope({ verseId, scopeType, scopeId = null, actor = null, reason = null, db = supabase } = {}) {
  const vid = coerceId(verseId);
  if (vid == null) return fail("BAD_VERSE_ID", "valid verseId required", 400);
  if (!RESOURCE_SCOPE_TYPES.includes(scopeType)) {
    return fail("UNSUPPORTED_SCOPE", `unsupported scope_type "${scopeType}"`, 422);
  }
  if (scopeRequiresId(scopeType) && !(scopeId != null && String(scopeId).trim())) {
    return fail("SCOPE_ID_REQUIRED", `${scopeType} scope cleanup requires scopeId`, 422);
  }

  const removed = await model.removeResourceLinksForScope({ verseId: vid, scopeType, scopeId }, db);
  if (!removed.ok && removed.code === model.VERSE_RESOURCE_TABLES_ABSENT) {
    // Honest no-op when tables are absent — never a 500 on a cleanup side effect.
    return { ok: true, removed: 0, tablesAbsent: true };
  }

  if (removed.removed > 0) {
    await emitResourceEvent({
      event: RESOURCE_EVENTS.UNLINKED,
      verseId: vid,
      context: normalizeContext({ subaccountId: actor?.subaccountId ?? null, userId: actor?.userId ?? null }),
      resource: null,
      link: { scope_type: scopeType, scope_id: scopeId },
      extra: { scopeCleanup: true, reason: reason || null, removedCount: removed.removed },
    });
  }
  return { ok: true, removed: removed.removed };
}

// ─── Moderation state (R4) ───────────────────────────────────────────────────
// Sets a resource's moderation_status to "removed" or "clean" and emits the
// non-fatal `resource_moderated` owner audit event. Lean by design: the CALLER
// (the verse moderation service, reached through the owner/mod-gated report
// PATCH route) has already authorized the actor, so this does NOT re-run the
// full membership/recipe loadContext — it only enforces the cross-verse fence
// through the verse-scoped model read. Idempotent: a no-op status change returns
// `changed: false` without writing or auditing. R1 list/scope reads already hide
// `moderation_status = "removed"`, so removal makes a resource disappear from
// normal shelves/library views with no extra filtering here.
export async function moderateResource(
  { verseId, resourceId, moderationStatus, actor = null, reason = null, reportId = null } = {},
  db = supabase
) {
  const vid = coerceId(verseId);
  if (vid == null) return fail("BAD_VERSE_ID", "valid verseId required", 400);
  if (!resourceId) return fail("RESOURCE_REQUIRED", "resourceId required", 400);
  const nextStatus = String(moderationStatus || "").trim().toLowerCase();
  if (nextStatus !== "removed" && nextStatus !== "clean") {
    return fail("BAD_MODERATION_STATUS", 'moderation_status must be "removed" or "clean"', 422);
  }

  const existing = await model.getResourceById({ resourceId, verseId: vid }, db);
  if (!existing) return fail("RESOURCE_NOT_FOUND", "resource not found in this verse", 404);

  const previous = String(existing.moderation_status || "clean").toLowerCase();
  // A pending Resource is released only by its media admission (the screening
  // result or a platform moderator's decision on it): a Verse-level "restore"
  // must not publish bytes nobody has checked.
  if (isResourcePendingAdmission(existing) && nextStatus === "clean") {
    return fail("MEDIA_ADMISSION_PENDING", "This file is still being checked and can't be restored yet.", 409);
  }
  // Removing a pending Resource records the Verse's removal on the marker, so
  // the release effect puts it back to `removed` if screening later clears it.
  if (isResourcePendingAdmission(existing) && nextStatus === "removed") {
    const metadata = existing.metadata && typeof existing.metadata === "object" ? existing.metadata : {};
    // VERSE-B6S2 (iMac SR-EE2-04): already withdrawn by the Verse: the removal
    // stands, nothing to write, and the answer says so.
    if (metadata.mediaAdmission?.state === WITHDRAWN_MARKER_STATE) {
      return { ok: true, changed: false, previousModerationStatus: "pending", newModerationStatus: "removed", resource: shapeResource(existing) };
    }
    const updated = await model.updateResourceRow({ resourceId, verseId: vid, patch: {
      metadata: { ...metadata, mediaAdmission: { ...(metadata.mediaAdmission || {}), state: WITHDRAWN_MARKER_STATE, withdrawnAt: new Date().toISOString() } },
    } }, db);
    if (!updated) return fail("VERSE_RESOURCE_TABLES_ABSENT", "verse resource tables are not applied yet", 503);
    return { ok: true, changed: true, previousModerationStatus: "pending", newModerationStatus: "removed", resource: shapeResource(updated) };
  }
  if (previous === nextStatus) {
    return {
      ok: true,
      changed: false,
      previousModerationStatus: previous,
      newModerationStatus: nextStatus,
      resource: shapeResource(existing),
    };
  }

  const updated = await model.updateResourceRow(
    { resourceId, verseId: vid, patch: { moderation_status: nextStatus } },
    db
  );
  if (!updated) return fail("VERSE_RESOURCE_TABLES_ABSENT", "verse resource tables are not applied yet", 503);

  await emitResourceEvent({
    event: RESOURCE_EVENTS.MODERATED,
    verseId: vid,
    context: normalizeContext({ userId: actor?.userId ?? null, subaccountId: actor?.subaccountId ?? null }),
    resource: updated,
    extra: {
      action: nextStatus === "removed" ? "remove" : "restore",
      oldModerationStatus: previous,
      newModerationStatus: nextStatus,
      reportId: reportId != null ? String(reportId) : null,
      reason: reason || null,
    },
  });

  return {
    ok: true,
    changed: true,
    previousModerationStatus: previous,
    newModerationStatus: nextStatus,
    resource: shapeResource(updated),
  };
}

export {
  canManageResource,
  canCreateResource,
  computeEffectiveAccess,
  applyResourceVisibilityFilter,
  PROFILE_IMAGE_SLOTS,
};
