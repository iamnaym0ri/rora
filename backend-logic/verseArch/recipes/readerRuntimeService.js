// Reader canonical runtime boundary.
//
// This module owns Reader-specific authority, bounded work projections, and
// typed work mutations. It deliberately does not reuse Resource-manager roles
// as publication authority and never accepts actor/role/capability claims from
// the browser.

import crypto from "node:crypto";

import { supabase } from "../../shared/db.js";
import * as verseModel from "../verseModel.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import {
  fetchAuthorizedSelfVersePost,
} from "../shared/verseContentSubstrate.js";
import { evaluateSelfVersePostVisibility } from "../shared/selfVerseVisibilityPolicy.js";
import {
  isReaderManifest,
  normalizeReaderMetadata,
  projectReaderMetadata,
} from "./readerMetadata.js";

const PAGE_MIN = 6;
const PAGE_MAX = 48;
const DEFAULT_PAGE = 24;
const EDITABLE_READER_FIELDS = new Set([
  "title", "excerpt", "topic", "topicKey", "sourceLabel", "resourceIds", "coverResourceId",
]);
const MUTATION_BODY_KEYS = Object.freeze({
  edit: new Set(["expectedUpdatedAt", "idempotencyKey", "changes"]),
  feature: new Set(["expectedUpdatedAt", "idempotencyKey", "featured"]),
  archive: new Set(["expectedUpdatedAt", "idempotencyKey"]),
  restore: new Set(["expectedUpdatedAt", "idempotencyKey"]),
});
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class ReaderRuntimeError extends Error {
  constructor(code, message, httpStatus = 400, details = null) {
    super(message);
    this.name = "ReaderRuntimeError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requirePositiveId(value, code = "READER_CONTEXT_INVALID") {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ReaderRuntimeError(code, "Invalid Reader coordinate.", 400);
  }
  return id;
}

function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

function fingerprint(value) {
  return crypto.createHash("sha256").update(stableStringify(value), "utf8").digest("hex");
}

function parseProfileDocument(value) {
  if (isObject(value)) return value;
  if (typeof value !== "string") return {};
  try {
    const parsed = JSON.parse(value);
    return isObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function safeAvatar(value) {
  if (typeof value === "string") return value.slice(0, 2048) || null;
  if (!isObject(value)) return null;
  // Resource-backed profile media remains an opaque descriptor. The Reader
  // runtime never exposes a storage bucket/object key or mints file access.
  if (value.resourceId && value.renditionKey) {
    return { resourceId: String(value.resourceId), renditionKey: String(value.renditionKey) };
  }
  return null;
}

function findReaderFeature(compiledPayload) {
  const collections = [
    compiledPayload?.features,
    compiledPayload?.routes?.feed?.features,
    compiledPayload?.routes?.home?.features,
  ];
  for (const collection of collections) {
    const features = Array.isArray(collection) ? collection : Object.values(collection || {});
    const found = features.find((entry) => entry?.type === "readerArchive");
    if (found) return found;
  }
  return null;
}

function encodeCursor(value) {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

export function decodeReaderCursor(raw, binding) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(raw), "base64url").toString("utf8"));
    const id = requirePositiveId(parsed.id, "READER_CURSOR_INVALID");
    const updatedAt = new Date(parsed.updatedAt);
    if (!Number.isFinite(updatedAt.getTime())
        || Number(parsed.verseId) !== Number(binding.verseId)
        || Number(parsed.viewerUserId) !== Number(binding.viewerUserId)
        || String(parsed.lifecycle) !== String(binding.lifecycle)) {
      throw new Error("binding mismatch");
    }
    // Retain the server timestamp text exactly. PostgreSQL commonly returns
    // microseconds that Date#toISOString would truncate, breaking the tie
    // predicate on otherwise-valid cursors.
    return { id, updatedAt: String(parsed.updatedAt) };
  } catch {
    throw new ReaderRuntimeError("READER_CURSOR_INVALID", "Invalid Reader cursor.", 400);
  }
}

function validateExactKeys(value, allowed, code = "READER_MUTATION_INVALID") {
  if (!isObject(value)) throw new ReaderRuntimeError(code, "Invalid Reader mutation body.", 400);
  const unknown = Object.keys(value).filter((key) => !allowed.has(key));
  if (unknown.length) {
    throw new ReaderRuntimeError(code, "Reader mutation contains unsupported fields.", 400, {
      fields: unknown.slice(0, 12),
    });
  }
}

export function deriveReaderSetup({ tasks, archiveDescription, works, resources, shareCompleted }) {
  const supported = new Set([
    "add-archive-description", "choose-topics", "publish-first-work",
    "add-first-reference", "feature-work", "share-reader",
  ]);
  const activeWorks = (works || []).filter((work) => !work?.reader?.archivedAt);
  const topics = new Set(activeWorks.map((work) => String(work?.reader?.topicKey || "").trim()).filter(Boolean));
  const validResources = (resources || []).filter((resource) =>
    resource && resource.status === "active" && resource.moderationStatus === "clean"
  );
  const done = {
    "add-archive-description": Boolean(String(archiveDescription || "").trim()),
    "choose-topics": topics.size > 0,
    "publish-first-work": activeWorks.length > 0,
    "add-first-reference": validResources.length > 0,
    "feature-work": activeWorks.some((work) => work?.reader?.featured === true),
    "share-reader": shareCompleted === true,
  };
  return (Array.isArray(tasks) ? tasks : [])
    .filter((task) => supported.has(String(task?.key || "")))
    .map((task) => ({ ...task, done: done[task.key] === true }));
}

export async function resolveReaderRuntimeAuthority({ verseId, userId, requireOwner = false }) {
  const numericVerseId = requirePositiveId(verseId);
  const numericUserId = requirePositiveId(userId);
  const [verse, membership, instance] = await Promise.all([
    verseModel.fetchVerseById(numericVerseId),
    verseModel.fetchActiveMembership(numericVerseId, numericUserId),
    getActiveRecipeInstanceForVerse(numericVerseId),
  ]);
  const manifest = verse?.compiled_payload?.manifest || null;
  if (!verse || verse.is_predefined === true || !isReaderManifest(manifest)
      || !instance || instance.status !== "active" || instance.recipe_key !== "reader"
      || instance.archetype_key !== "editorial_journal") {
    throw new ReaderRuntimeError("READER_NOT_FOUND", "Reader not found.", 404);
  }
  if (!membership || Number(membership.user_id) !== numericUserId
      || Number(membership.verse_id) !== numericVerseId
      || String(membership.status || "").toLowerCase() !== "active") {
    throw new ReaderRuntimeError("READER_NOT_FOUND", "Reader not found.", 404);
  }
  const isOwner = Number(verse.owner_user_id) === numericUserId;
  if (requireOwner && !isOwner) {
    throw new ReaderRuntimeError(
      "READER_PUBLICATION_FORBIDDEN",
      "Only the Reader owner can change published works.",
      403,
    );
  }
  return { verseId: numericVerseId, userId: numericUserId, verse, membership, instance, manifest, isOwner };
}

async function loadStableCurator(context) {
  const ownerMembership = await verseModel.fetchActiveMembership(context.verseId, context.verse.owner_user_id);
  let subaccount = null;
  if (ownerMembership?.subaccount_id) {
    const { data, error } = await supabase
      .from("verse_sub_accounts")
      .select("id, user_id, verse_id, profiledata")
      .eq("id", ownerMembership.subaccount_id)
      .eq("verse_id", context.verseId)
      .eq("user_id", context.verse.owner_user_id)
      .maybeSingle();
    if (error) throw error;
    subaccount = data || null;
  }
  const profile = parseProfileDocument(subaccount?.profiledata);
  const displayName = String(profile.displayName || profile.name || context.verse.compiled_payload?.name || "Curator")
    .trim().slice(0, 80) || "Curator";
  return { displayName, avatar: safeAvatar(profile.pfp), subaccountId: subaccount?.id || null };
}

export async function getReaderRuntimeProjection({ verseId, userId }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const readerFeature = findReaderFeature(context.verse.compiled_payload) || {};
  const configUi = isObject(readerFeature?.props?.ui) ? readerFeature.props.ui : {};
  const curator = await loadStableCurator(context);
  return {
    verseId: context.verseId,
    recipeInstanceId: String(context.instance.id),
    identity: {
      title: String(configUi.title || context.verse.compiled_payload?.name || "Reader Archive").slice(0, 200),
      description: String(configUi.subtitle || "").slice(0, 1200),
      curator,
    },
    capabilities: {
      canManageWorks: context.isOwner,
      canEditArchiveIdentity: context.isOwner,
      canShare: true,
    },
  };
}

export function projectReaderWork(row, curator = null) {
  const reader = projectReaderMetadata(row?.metadata);
  if (!row || !reader || reader.kind !== "work") return null;
  return {
    id: String(row.id),
    body: String(row.text_content || ""),
    media: Array.isArray(row.media) ? row.media : (row.media || null),
    hashtags: Array.isArray(row.hashtags) ? row.hashtags.map(String) : [],
    visibility: String(row.visibility || "public"),
    reader,
    author: curator ? { name: curator.displayName, avatar: curator.avatar } : null,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

async function fetchReaderWorkRow({ context, workId, includeArchivedOwner = false }) {
  const numericWorkId = requirePositiveId(workId, "READER_WORK_INVALID");
  const authorized = await fetchAuthorizedSelfVersePost({
    userId: context.userId,
    viewerSubaccountId: context.membership.subaccount_id,
    verseId: context.verseId,
    postId: numericWorkId,
    includeArchivedOwner,
  });
  if (!authorized) throw new ReaderRuntimeError("READER_WORK_NOT_FOUND", "Work not found.", 404);
  const { data, error } = await supabase
    .from("rora_posts")
    .select("id, user_id, verse_id, verse_subaccount_id, text_content, media, hashtags, visibility, metadata, created_at, updated_at")
    .eq("id", numericWorkId)
    .eq("verse_id", String(context.verseId))
    .maybeSingle();
  if (error) throw error;
  if (!data || projectReaderMetadata(data.metadata)?.kind !== "work") {
    throw new ReaderRuntimeError("READER_WORK_NOT_FOUND", "Work not found.", 404);
  }
  return data;
}

export async function getReaderWorkProjection({ verseId, userId, workId }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const row = await fetchReaderWorkRow({ context, workId, includeArchivedOwner: context.isOwner });
  const curator = await loadStableCurator(context);
  return projectReaderWork(row, curator);
}

export async function listReaderWorks({ verseId, userId, lifecycle = "active", limit, cursor }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const state = String(lifecycle || "active").toLowerCase();
  if (!new Set(["active", "archived"]).has(state)) {
    throw new ReaderRuntimeError("READER_LIFECYCLE_INVALID", "Invalid Reader lifecycle.", 400);
  }
  if (state === "archived" && !context.isOwner) {
    throw new ReaderRuntimeError("READER_WORK_NOT_FOUND", "Reader works not found.", 404);
  }
  const pageSize = Math.max(PAGE_MIN, Math.min(PAGE_MAX, Number(limit) || DEFAULT_PAGE));
  const decoded = decodeReaderCursor(cursor, {
    verseId: context.verseId,
    viewerUserId: context.userId,
    lifecycle: state,
  });
  let query = supabase
    .from("rora_posts")
    .select("id, user_id, verse_id, verse_subaccount_id, text_content, media, hashtags, visibility, metadata, created_at, updated_at")
    .eq("verse_id", String(context.verseId))
    .contains("metadata", { reader: { kind: "work" } })
    .order("updated_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(pageSize + 1);
  query = state === "archived"
    ? query.not("metadata->reader->>archivedAt", "is", null)
    : query.is("metadata->reader->>archivedAt", null);
  // Exclude malformed/unknown visibility values in SQL so rows that fail the
  // final policy cannot consume a page slot or influence the next cursor.
  query = query.in("visibility", context.isOwner
    ? ["public", "followers", "members", "private", "owner_only"]
    : ["public", "followers", "members"]);
  if (decoded) {
    query = query.or(`updated_at.lt.${decoded.updatedAt},and(updated_at.eq.${decoded.updatedAt},id.lt.${decoded.id})`);
  }
  const { data, error } = await query;
  if (error) throw error;
  const rows = Array.isArray(data) ? data : [];
  const visible = rows.filter((row) => evaluateSelfVersePostVisibility(row, {
    userId: context.userId,
    ownerUserId: context.verse.owner_user_id,
    isActiveMember: true,
  }, { includeArchivedOwner: state === "archived" && context.isOwner }).canView);
  const page = visible.slice(0, pageSize);
  const curator = await loadStableCurator(context);
  const works = page.map((row) => projectReaderWork(row, curator)).filter(Boolean);
  const last = page[page.length - 1];
  return {
    works,
    nextCursor: rows.length > pageSize && last
      ? encodeCursor({
          verseId: context.verseId,
          viewerUserId: context.userId,
          lifecycle: state,
          updatedAt: last.updated_at,
          id: Number(last.id),
        })
      : null,
    meta: { countKind: "loaded", loaded: works.length, pageSize },
  };
}

function normalizeMutationInput(operation, body) {
  const allowed = MUTATION_BODY_KEYS[operation];
  if (!allowed) throw new ReaderRuntimeError("READER_MUTATION_INVALID", "Unsupported Reader mutation.", 400);
  validateExactKeys(body, allowed);
  if (!UUID_RE.test(String(body.idempotencyKey || ""))) {
    throw new ReaderRuntimeError("READER_IDEMPOTENCY_KEY_INVALID", "A valid idempotency key is required.", 400);
  }
  const expected = new Date(body.expectedUpdatedAt);
  if (!Number.isFinite(expected.getTime())) {
    throw new ReaderRuntimeError("READER_STALE_COORDINATE_INVALID", "A valid work revision is required.", 400);
  }
  // CAS must compare the exact server projection. Date#toISOString truncates
  // PostgreSQL microseconds and would manufacture false stale-write failures.
  return { expectedUpdatedAt: String(body.expectedUpdatedAt), idempotencyKey: String(body.idempotencyKey).toLowerCase() };
}

function mapMutationOutcome(row) {
  const outcome = String(row?.outcome || "");
  if (outcome === "accepted") {
    return { replayed: row.replayed === true, currentUpdatedAt: row.current_updated_at || null, result: row.work || null };
  }
  if (outcome === "stale_write") {
    throw new ReaderRuntimeError("READER_STALE_WRITE", "This work changed elsewhere. Your draft was kept.", 409, {
      currentUpdatedAt: row?.current_updated_at || null,
    });
  }
  const mapping = {
    invalid_request: ["READER_MUTATION_INVALID", "Invalid Reader mutation.", 400],
    forbidden: ["READER_PUBLICATION_FORBIDDEN", "Only the Reader owner can change published works.", 403],
    not_found: ["READER_WORK_NOT_FOUND", "Work not found.", 404],
    idempotency_mismatch: ["READER_IDEMPOTENCY_MISMATCH", "This retry key was already used for another change.", 409],
    lifecycle_conflict: ["READER_LIFECYCLE_CONFLICT", "The work lifecycle changed. Refresh and try again.", 409],
    dependency_failure: ["READER_DEPENDENCY_FAILURE", "An attached reference is no longer available.", 409],
  };
  const [code, message, status] = mapping[outcome] || ["READER_MUTATION_FAILED", "Reader mutation failed.", 500];
  throw new ReaderRuntimeError(code, message, status);
}

export async function mutateReaderWork({ verseId, userId, workId, operation, body }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId, requireOwner: true });
  const normalized = normalizeMutationInput(operation, body);
  const existing = await fetchReaderWorkRow({ context, workId, includeArchivedOwner: true });
  const existingReader = isObject(existing.metadata?.reader) ? existing.metadata.reader : null;
  let patch = {};
  if (operation === "feature") {
    if (typeof body.featured !== "boolean") {
      throw new ReaderRuntimeError("READER_MUTATION_INVALID", "Featured must be a boolean.", 400);
    }
    patch = { featured: body.featured };
  } else if (operation === "edit") {
    validateExactKeys(body.changes, new Set(["body", "visibility", "reader"]));
    const readerPatch = body.changes.reader == null ? {} : body.changes.reader;
    validateExactKeys(readerPatch, EDITABLE_READER_FIELDS, "READER_FIELDS_INVALID");
    const { reader, errors } = normalizeReaderMetadata({ kind: "work", ...readerPatch }, {
      mode: "update",
      existingReader,
    });
    if (errors.length) throw new ReaderRuntimeError("READER_METADATA_INVALID", errors.join("; "), 400);
    const visibility = body.changes.visibility == null ? existing.visibility : String(body.changes.visibility);
    if (!["public", "followers", "private"].includes(visibility)) {
      throw new ReaderRuntimeError("READER_VISIBILITY_INVALID", "Invalid work visibility.", 400);
    }
    const nextBody = body.changes.body == null ? String(existing.text_content || "") : String(body.changes.body);
    if (nextBody.length > 2000) {
      throw new ReaderRuntimeError("READER_BODY_INVALID", "Work body is too long.", 400);
    }
    // Preserve unknown/future-safe Reader siblings; the normalizer owns known
    // fields, and the SQL authority independently preserves lifecycle fields.
    const nextReader = { ...existingReader, ...reader };
    patch = { body: nextBody, visibility, reader: nextReader };
  }
  const payloadFingerprint = fingerprint({
    verseId: context.verseId,
    workId: Number(workId),
    actorUserId: context.userId,
    operation,
    expectedUpdatedAt: normalized.expectedUpdatedAt,
    patch,
  });
  const { data, error } = await supabase.rpc("mutate_reader_work_v1", {
    p_verse_id: context.verseId,
    p_work_id: Number(workId),
    p_actor_user_id: context.userId,
    p_expected_updated_at: normalized.expectedUpdatedAt,
    p_idempotency_key: normalized.idempotencyKey,
    p_fingerprint: payloadFingerprint,
    p_operation: operation,
    p_patch: patch,
  });
  if (error) throw error;
  const semantic = mapMutationOutcome(Array.isArray(data) ? data[0] : data);
  const accepted = isObject(semantic.result) ? semantic.result : {};
  const acceptedReader = isObject(accepted.reader) ? accepted.reader : existingReader;
  const curator = await loadStableCurator(context);
  const work = projectReaderWork({
    ...existing,
    text_content: accepted.body ?? existing.text_content,
    visibility: accepted.visibility ?? existing.visibility,
    metadata: { ...(isObject(existing.metadata) ? existing.metadata : {}), reader: acceptedReader },
    updated_at: accepted.updatedAt ?? semantic.currentUpdatedAt ?? existing.updated_at,
  }, curator);
  return { ...semantic, work };
}
