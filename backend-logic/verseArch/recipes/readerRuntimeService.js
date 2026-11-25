import { engagementForPosts } from "../../roraArch/services/postEngagement.js";
import { isPlaceholderPicture } from "../../roraArch/contracts/profileDefaults.js";
import { contentPolicyCapabilities } from '../contentPolicy/contentPolicyProjection.js';
import { canShareRecipeVerse, recipeWorkShareMap, recipeWorkShareProjection } from './recipeShareCapabilities.js';
import { withPostMutationCounts } from "../../roraArch/services/postMutationCounts.js";
import { signalVersePostStats } from "../../realtimeArch/verseStatsSignal.js";
import { filterRecipePublicationRows, getRecipePublicationReview } from "./recipePublicationRead.js";
import { assertNativeDiscussionNotMuted, createNativeDiscussionRow, readNativeDiscussionMute } from "./discussionOperation.js";
import { discussionReplyPreview, readDiscussionReplies } from "./nativeDiscussionReplies.js";
import { assertRecipeCompatibility } from "../shared/recipeCompatibilityGate.js";
// Reader canonical runtime boundary.
//
// This module owns Reader-specific authority, bounded work projections, and
// typed work mutations. It deliberately does not reuse Resource-manager roles
// as publication authority and never accepts actor/role/capability claims from
// the browser.

import crypto from "node:crypto";
import { notePostPublication } from "../health/healthSignalRecorder.js";

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { filterComments, moderateSharedContent, moderateVerseIdentityField } from "../../moderationArch/moderationHooks.js";
import { EDIT_DECISIONS, screenPostEdit } from "../../moderationArch/moderation/publicationEditGate.js";
import { getBidirectionalBlockedIds } from "../../roraArch/models/blockModel.js";
import { mutateOwnedComment } from "../../shared/commentMutationModel.js";
import * as verseModel from "../verseModel.js";
import { normalizeChannelHubAccountUrl } from "../schemas/channelHubAccountUrlPolicy.js";
import { projectMediaUrl } from "../../mediaArch/mediaProjection.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import * as verseResourceModel from "../resources/verseResourceModel.js";
import { verseDisplayName } from "../../roraArch/contracts/verseDisplayName.js";
import { publicSiteOrigin } from "../../shareArch/publicOrigin.js";
import { SHARE_TYPES, buildSlug } from "../../shareArch/shareTypes.js";
import { recordVerseAuditEvent } from "../services/auditService.js";
import {
  commitProfileImageResourceChange,
  createProfileImageResource,
  discardProfileImageResource,
  discardReaderWorkFileStage,
  noteReaderWorkFilesPublished,
  readReaderWorkFileStage,
  readerWorkFileStageError,
  resolveReaderWorkFileClaims,
  stageReaderWorkFile,
  READER_WORK_FILE_STAGE_CONTRACT,
  resolveProfileImageRenditions,
  validateProfileImageResources,
} from "../resources/verseResourceService.js";
import {
  fetchAuthorizedSelfVersePost,
} from "../shared/verseContentSubstrate.js";
import { evaluateSelfVersePostVisibility } from "../shared/selfVerseVisibilityPolicy.js";
import {
  isReaderManifest,
  normalizeReaderMetadata,
  projectReaderMetadata,
} from "./readerMetadata.js";
import {
  READER_PRESENCE_TTL_MS,
  summarizeReaderPresence,
} from "./readerParticipationPolicy.js";
import { CREATE_OPERATION_SIGNAL } from "./readerCreateReplay.js";

export { READER_PRESENCE_TTL_MS, summarizeReaderPresence };

const PAGE_MIN = 6;
const PAGE_MAX = 48;
const DEFAULT_PAGE = 24;
export const MAX_READER_BODY = 250000;
export const READER_PROFILE_BOUNDS = Object.freeze({ displayName: 80, bio: 400, links: 5, linkLabel: 48, linkUrl: 300 });
export const READER_NOTE_BOUNDS = Object.freeze({ count: 7, text: 500 });
export const READER_FAVOURITE_MAX = 3;
const PRESENCE_CLEANUP_MS = 24 * 60 * 60 * 1000;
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

// ── Curator profile content bounds ───────────────────────────────────────────
// These fields are PROFILE CONTENT on the Verse-scoped subaccount the
// Reader already reads its curator identity from — not Reader records, not
// Config Core state, and never Design Studio presentation. The bounds match the
// repository's existing profile vocabulary (`PROFILE_BOUNDS.bio.max` is 400 and
// the verse account policy already declares a bounded `links` list); the link
// count and label ceiling are the tighter values this brief specifies.
export const READER_CURATOR_BOUNDS = Object.freeze({
  bio: 400,
  links: 5,
  linkLabel: 48,
  linkUrl: 300,
});
const EDITABLE_CURATOR_FIELDS = new Set(["displayName", "bio", "links", "avatar"]);
const EDITABLE_MEMBER_FIELDS = new Set(["displayName", "bio", "links", "avatar"]);
const READER_AVATAR_RENDITION = "avatar.sq";

// Markup is neutralized rather than rejected, matching the profile convention:
// stored curator text is plain text and is rendered as text by React, so a
// pasted tag can never become an element on any surface that reads it.
function plainText(value, max) {
  return String(value ?? "")
    // Strip C0/C1 control characters, then any tag-shaped run.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
    .replace(/<[^>]*>/g, "")
    .trim()
    .slice(0, max);
}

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
  if (typeof value === "string") {
    if (isPlaceholderPicture(value)) return null;   // List 03 part 2: a stored placeholder is no picture
    const src = normalizeChannelHubAccountUrl(value, { allowRelative: true });
    return src ? { src: projectMediaUrl(src) } : null;
  }
  if (!isObject(value)) return null;
  // Resource-backed profile media remains an opaque descriptor. The Reader
  // runtime never exposes a storage bucket/object key or mints file access.
  if (value.resourceId && value.renditionKey) {
    return { resourceId: String(value.resourceId), renditionKey: String(value.renditionKey) };
  }
  return null;
}

function storedProfileResourceId(value) {
  if (!isObject(value) || value.renditionKey !== READER_AVATAR_RENDITION) return null;
  const resourceId = String(value.resourceId || "").trim().toLowerCase();
  return UUID_RE.test(resourceId) ? resourceId : null;
}

async function normalizeReaderAvatarPatch(context, avatar, invalidCode) {
  if (avatar === null) return { stored: "", descriptor: null };
  if (!isObject(avatar) || !avatar.resourceId || avatar.renditionKey !== READER_AVATAR_RENDITION) {
    throw new ReaderRuntimeError(invalidCode, "Avatar must be a managed resource.", 400);
  }
  const descriptor = {
    resourceId: String(avatar.resourceId),
    renditionKey: READER_AVATAR_RENDITION,
  };
  const validation = await validateProfileImageResources(
    { verseId: context.verseId, userId: context.userId },
    [descriptor],
  );
  if (!validation.ok) {
    throw new ReaderRuntimeError(
      "READER_PROFILE_AVATAR_UNAVAILABLE",
      "That profile image is unavailable.",
      validation.httpStatus || validation.status || 404,
    );
  }
  return { stored: validation.descriptors[0], descriptor: validation.descriptors[0] };
}

async function commitReaderAvatarChange(context, previousValue, descriptor) {
  try {
    const result = await commitProfileImageResourceChange(
      { verseId: context.verseId, userId: context.userId },
      {
        descriptor,
        previousResourceId: storedProfileResourceId(previousValue),
        slot: "avatar",
      },
    );
    if (!result.ok) {
      logger.warn(
        { verseId: context.verseId, code: result.code, where: "commitReaderAvatarChange" },
        "Reader profile image lifecycle could not be finalized",
      );
    }
  } catch (err) {
    // Profile state is already canonical at this point. Keep the successful
    // save visible; the retained Resource row remains available for a later
    // lifecycle retry without corrupting authoritative profile state.
    logger.warn(
      { err, verseId: context.verseId, where: "commitReaderAvatarChange" },
      "Reader profile image lifecycle could not be finalized",
    );
  }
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
    const phase = parsed.phase == null ? "regular" : String(parsed.phase);
    if (!new Set(["featured", "regular"]).has(phase)) throw new Error("phase mismatch");
    return { id, updatedAt: String(parsed.updatedAt), phase };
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

// The Command Panel row each Reader setup step opens (VERSE-B6 L1). The compiler
// catalog declares the same ids for newly compiled Verses
// (`templateCompiler/diversityCatalog.cjs`); this map is how a Verse compiled
// before the field existed gets them too, at read time, without rewriting its
// stored manifest. `tests/verseB6ReaderSetupWiring.test.mjs` keeps the two equal.
export const READER_SETUP_TASK_COMMANDS = Object.freeze({
  "add-archive-description": "reader:edit-profile",
  "choose-topics": "reader:new-work",
  "publish-first-work": "reader:new-work",
  "add-first-reference": "reader:add-reference",
  "feature-work": "reader:feature-work",
  "share-reader": "reader:share-archive",
});

// Current owner-facing copy where the compiled copy promised something the
// Reader does not have (L11: topics come from works; there is no topic manager).
export const READER_SETUP_TASK_COPY = Object.freeze({
  "choose-topics": Object.freeze({
    label: "Give a work a topic",
    hint: "Topics come from your works. Add one, like Papers or Notes, when you publish.",
  }),
});

function isCleanActiveResource(resource) {
  if (!resource || resource.status !== "active") return false;
  // Resource rows arrive as stored (`moderation_status`); projected ones carry
  // `moderationStatus`. Either answers.
  return (resource.moderationStatus ?? resource.moderation_status) === "clean";
}

/**
 * `facts` (optional) carries existence answers read from the Verse itself:
 * `{ hasActiveWork, hasTopic, hasFeatured }`, each true, false or null
 * (unknown), and `hasReference` / `hasShared` = null when that probe failed.
 * A given fact replaces the answer derived from the other inputs; an unknown
 * fact yields `done: null`, never a definite "not done" (SR6-05).
 */
export function deriveReaderSetup({ tasks, archiveDescription, works, resources, shareCompleted, persistedKeys, facts = null }) {
  const supported = new Set(Object.keys(READER_SETUP_TASK_COMMANDS));
  const persisted = persistedKeys instanceof Set ? persistedKeys : new Set(persistedKeys || []);
  const activeWorks = (works || []).filter((work) => !work?.reader?.archivedAt);
  const topics = new Set(activeWorks.map((work) => String(work?.reader?.topicKey || "").trim()).filter(Boolean));
  const validResources = (resources || []).filter(isCleanActiveResource);
  const fact = (name, derived) => (facts && Object.prototype.hasOwnProperty.call(facts, name) ? facts[name] : derived);
  const done = {
    "add-archive-description": Boolean(String(archiveDescription || "").trim()),
    "choose-topics": fact("hasTopic", topics.size > 0),
    "publish-first-work": fact("hasActiveWork", activeWorks.length > 0),
    "add-first-reference": fact("hasReference", validResources.length > 0),
    "feature-work": fact("hasFeatured", activeWorks.some((work) => work?.reader?.featured === true)),
    // Sharing leaves no trace on the Verse, so this one step is the persisted
    // record of a link the owner actually shared or copied
    // (`POST /verses/:id/setupTasks/share-reader/done`), never a page-local flag.
    "share-reader": shareCompleted === true || persisted.has("share-reader") || fact("hasShared", false),
  };
  return (Array.isArray(tasks) ? tasks : [])
    .filter((task) => supported.has(String(task?.key || "")))
    .map((task) => ({
      ...task,
      ...(READER_SETUP_TASK_COPY[task.key] || {}),
      commandId: READER_SETUP_TASK_COMMANDS[task.key],
      done: done[task.key] === null ? null : done[task.key] === true,
    }));
}

const READER_SETUP_PAGE = 50;
const READER_SETUP_MAX_PAGES = 20;

/**
 * Does a qualifying work exist? Qualifying = a Reader work of this Verse, not
 * archived (filtered in the query, so archived rows never fill the window),
 * and not removed or quarantined (the same publication read the archive list
 * applies, per page). `refine` narrows to topic-bearing or featured works.
 * Pages until it finds one or the rows run out (SR6-05): an incomplete scan is
 * reported as unknown (null), never as false.
 */
async function readerWorkExists(context, refine = (query) => query) {
  for (let page = 0; page < READER_SETUP_MAX_PAGES; page += 1) {
    const from = page * READER_SETUP_PAGE;
    const { data, error } = await refine(supabase.from("rora_posts")
      .select("id, user_id, verse_id, visibility, metadata, updated_at")
      .eq("verse_id", String(context.verseId))
      .contains("metadata", { reader: { kind: "work" } })
      .is("metadata->reader->>archivedAt", null))
      .order("updated_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + READER_SETUP_PAGE - 1);
    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    if (!rows.length) return false;
    const readable = await filterRecipePublicationRows(rows, context.userId);
    if (readable.some((row) => projectReaderMetadata(row.metadata) && !projectReaderMetadata(row.metadata).archivedAt)) return true;
    if (rows.length < READER_SETUP_PAGE) return false;
  }
  return null;
}

/**
 * The Reader's setup facts, read from the Verse itself (VERSE-B6 L2, SR6-05).
 * One authority for the archive's own checklist and the Command Panel.
 * Owner-only by construction: callers pass an owner context.
 */
async function readReaderSetup(context) {
  const tasks = Array.isArray(context.manifest?.recipe?.firstRunTasks) ? context.manifest.recipe.firstRunTasks : [];
  if (!tasks.length) return [];
  const readerFeature = findReaderFeature(context.verse.compiled_payload) || {};
  const configUi = isObject(readerFeature?.props?.ui) ? readerFeature.props.ui : {};
  const [hasActiveWork, hasTopic, hasFeatured, resources, setupRows] = await Promise.all([
    readerWorkExists(context),
    // A work without a topic stores topicKey "" (readerMetadata), so
    // "has a topic" is a non-empty key: ILIKE '_%' (NULL never matches).
    readerWorkExists(context, (query) => query.ilike("metadata->reader->>topicKey", "_%")),
    // Featuring is a strict boolean (mutate_reader_work_v1), and archiving
    // clears it; the same paging applies, so a removed featured work can't
    // hide a valid one.
    readerWorkExists(context, (query) => query.eq("metadata->reader->>featured", "true")),
    verseResourceModel.listResourcesForVerse({
      verseId: context.verseId, statuses: ["active"], includeRemoved: false, limit: 100,
    }).catch((err) => {
      logger.warn({ err, verseId: context.verseId, where: "reader.setup.resources" }, "Reader reference probe failed");
      return null;
    }),
    verseModel.listVerseSetupTasksForUser({ verseId: context.verseId, userId: context.userId }).catch((err) => {
      logger.warn({ err, verseId: context.verseId, where: "reader.setup.persisted" }, "Reader setup record read failed");
      return null;
    }),
  ]);
  const persistedKeys = new Set((setupRows || [])
    .filter((row) => row?.completed_at != null)
    .map((row) => String(row.task_key)));
  const facts = { hasActiveWork, hasTopic, hasFeatured };
  // A probe that failed is unknown, never "not done" (SR6-05).
  if (resources === null) facts.hasReference = null;
  if (setupRows === null) facts.hasShared = null;
  return deriveReaderSetup({
    tasks,
    archiveDescription: configUi.subtitle,
    works: [],
    resources: resources || [],
    persistedKeys,
    facts,
  });
}

/**
 * Recipe-state `setup_progress` for a Reader owner: `{ key, done, commandId }`
 * rows from the same reading the archive shows. Empty for anyone else.
 */
export async function readerSetupProgress({ verseId, userId }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  if (!context.isOwner) return [];
  const rows = await readReaderSetup(context);
  // `done: null` = not observed (SR6-05: the Verse couldn't be read to an
  // answer), never a definite "not done". Reader completion is server-observed
  // only (C6-SETUP, set 7), so the panel renders it neutral: neither ticked nor
  // offered as the next step. The row stays so its `commandId` still resolves.
  return rows.map((task) => ({ key: task.key, done: task.done === null ? null : task.done === true, commandId: task.commandId }));
}

/**
 * The canonical address of a Reader archive (VERSE-B6 C6-ID.F4): the Main share
 * link `/s/verse/<id>/<slug>` on the public origin. A phone's WebView origin is
 * never a link a person can open, so the client must not build one from it.
 */
export function readerArchiveShareTarget(verse, verseId) {
  const name = verseDisplayName(verse);
  const path = `/s/${encodeURIComponent(SHARE_TYPES.VERSE)}/${encodeURIComponent(String(verseId))}/${buildSlug(name)}`;
  const origin = publicSiteOrigin();
  return { archiveUrl: origin ? `${origin}${path}` : path, archivePath: path };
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
  if (!membership.subaccount_id) {
    throw new ReaderRuntimeError("READER_IDENTITY_UNAVAILABLE", "Reader identity is unavailable.", 503);
  }
  const { data: actorSubaccount, error: actorSubaccountError } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, profiledata, deactivated_at, purged_at")
    .eq("id", membership.subaccount_id)
    .eq("user_id", numericUserId)
    .eq("verse_id", numericVerseId)
    .maybeSingle();
  if (actorSubaccountError) throw actorSubaccountError;
  if (!actorSubaccount || actorSubaccount.deactivated_at || actorSubaccount.purged_at) {
    throw new ReaderRuntimeError("READER_IDENTITY_UNAVAILABLE", "Reader identity is unavailable.", 503);
  }
  const isOwner = Number(verse.owner_user_id) === numericUserId;
  if (requireOwner && !isOwner) {
    throw new ReaderRuntimeError(
      "READER_PUBLICATION_FORBIDDEN",
      "Only the Reader owner can change published works.",
      403,
    );
  }
  assertRecipeCompatibility(verse.compiled_payload);
  return { verseId: numericVerseId, userId: numericUserId, verse, membership, actorSubaccount, instance, manifest, isOwner };
}

// The safe viewer projection of the curator's Verse-scoped profile.
//
// It emits exactly four presentation-safe fields. No auth id, email, storage
// path or key, signed URL, moderation reason, username-change history, or any
// other private profile field can travel through it, because the projection is
// an allowlist rather than a redaction of the stored document.
function projectCuratorLinks(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const entry of value) {
    if (!isObject(entry)) continue;
    // Re-sanitize on READ as well as on write: a link written before these
    // bounds existed, or by any other writer, still cannot reach a viewer with
    // an unsafe scheme.
    const url = normalizeChannelHubAccountUrl(
      String(entry.url ?? "").trim().slice(0, READER_CURATOR_BOUNDS.linkUrl),
      { allowRelative: false },
    );
    if (!url) continue;
    out.push({ label: plainText(entry.label, READER_CURATOR_BOUNDS.linkLabel), url });
    if (out.length >= READER_CURATOR_BOUNDS.links) break;
  }
  return out;
}

function projectCurator(subaccount, fallbackName) {
  const profile = parseProfileDocument(subaccount?.profiledata);
  const displayName = String(profile.displayName || profile.name || fallbackName || "Curator")
    .trim().slice(0, 80) || "Curator";
  return {
    displayName,
    avatar: safeAvatar(profile.pfp),
    bio: plainText(profile.bio, READER_CURATOR_BOUNDS.bio),
    links: projectCuratorLinks(profile.links),
    subaccountId: subaccount?.id || null,
    favouriteWorkIds: Array.isArray(profile.readerFavourites)
      ? profile.readerFavourites.map(String).filter((id) => /^\d+$/.test(id)).slice(0, READER_FAVOURITE_MAX)
      : [],
  };
}

function projectMemberProfile(subaccount, membership = null) {
  const profile = parseProfileDocument(subaccount?.profiledata);
  return {
    subaccountId: subaccount?.id == null ? null : String(subaccount.id),
    displayName: plainText(profile.displayName || profile.name || profile.username || "Reader", READER_PROFILE_BOUNDS.displayName) || "Reader",
    avatar: safeAvatar(profile.pfp),
    bio: plainText(profile.bio, READER_PROFILE_BOUNDS.bio),
    links: projectCuratorLinks(profile.links),
    role: String(membership?.role || "member").toLowerCase(),
  };
}

async function resolveReaderProfileAvatars(context, profiles) {
  const projected = profiles.map((profile) => ({ ...profile }));
  const positions = [];
  const descriptors = [];
  projected.forEach((profile, index) => {
    if (!profile.avatar?.resourceId || profile.avatar.renditionKey !== READER_AVATAR_RENDITION) return;
    positions.push(index);
    descriptors.push(profile.avatar);
  });
  if (!descriptors.length) return projected;
  try {
    const result = await resolveProfileImageRenditions(
      { verseId: context.verseId, userId: context.userId },
      descriptors,
    );
    if (!result.ok) return projected.map((profile, index) => positions.includes(index) ? { ...profile, avatar: null } : profile);
    result.renditions.forEach((rendition, index) => {
      const position = positions[index];
      if (position == null || !rendition?.src) return;
      projected[position].avatar = rendition;
    });
    return projected;
  } catch (err) {
    logger.warn({ err, verseId: context.verseId, where: "resolveReaderProfileAvatars" }, "Reader profile media resolution failed closed");
    return projected.map((profile, index) => positions.includes(index) ? { ...profile, avatar: null } : profile);
  }
}

function normalizeProfileLinks(value) {
  if (!Array.isArray(value) || value.length > READER_PROFILE_BOUNDS.links) {
    throw new ReaderRuntimeError("READER_PROFILE_INVALID", `Profiles allow up to ${READER_PROFILE_BOUNDS.links} links.`, 400);
  }
  return value.map((entry) => {
    if (!isObject(entry)) throw new ReaderRuntimeError("READER_PROFILE_INVALID", "Each link needs a label and address.", 400);
    validateExactKeys(entry, new Set(["label", "url"]), "READER_PROFILE_INVALID");
    const rawUrl = String(entry.url || "").trim();
    const url = normalizeChannelHubAccountUrl(rawUrl.slice(0, READER_PROFILE_BOUNDS.linkUrl), { allowRelative: false });
    if (!url || rawUrl.length > READER_PROFILE_BOUNDS.linkUrl) {
      throw new ReaderRuntimeError("READER_PROFILE_INVALID", "That profile link cannot be used.", 400);
    }
    return { label: plainText(entry.label, READER_PROFILE_BOUNDS.linkLabel), url };
  });
}

async function loadReaderProfileSavedWorks(context, targetUserId, limit = 24) {
  const pageSize = Math.max(PAGE_MIN, Math.min(PAGE_MAX, Number(limit) || DEFAULT_PAGE));
  const { data: saves, error: saveError } = await supabase.from("saved_content")
    .select("id, content_id, saved_at")
    .eq("user_id", Number(targetUserId))
    .eq("content_type", "reader_work")
    .eq("source_verse_key", `verse:${context.verseId}`)
    .order("saved_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(pageSize);
  if (saveError) throw saveError;
  const ids = (saves || []).map((row) => Number(row.content_id))
    .filter((id) => Number.isSafeInteger(id) && id > 0);
  if (!ids.length) return [];
  const { data: rows, error } = await supabase.from("rora_posts")
    .select("id, user_id, verse_id, visibility, metadata")
    .eq("verse_id", String(context.verseId))
    .in("id", ids)
    .contains("metadata", { reader: { kind: "work" } })
    .is("metadata->reader->>archivedAt", null);
  if (error) throw error;
  const visibleById = new Map((await filterRecipePublicationRows(rows, context.userId)).filter((row) =>
    evaluateSelfVersePostVisibility(row, {
      userId: context.userId,
      ownerUserId: context.verse.owner_user_id,
      isActiveMember: true,
    }).canView).map((row) => [String(row.id), row]));
  return (saves || []).map((save) => {
    const row = visibleById.get(String(save.content_id));
    const reader = projectReaderMetadata(row?.metadata);
    return row && reader ? {
      id: String(row.id),
      title: String(reader.title || "Reader work"),
      topic: String(reader.topic || "Unfiled"),
      savedAt: save.saved_at || null,
      navTarget: { kind: "reader_work", verseId: context.verseId, workId: String(row.id) },
    } : null;
  }).filter(Boolean);
}

export async function getReaderMemberProfile({ verseId, userId, subaccountId }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const targetId = requirePositiveId(subaccountId, "READER_PROFILE_INVALID");
  const { data: membership, error: membershipError } = await supabase
    .from("verse_memberships")
    .select("id, user_id, verse_id, role, subaccount_id, status")
    .eq("verse_id", context.verseId)
    .eq("subaccount_id", targetId)
    .eq("status", "active")
    .maybeSingle();
  if (membershipError) throw membershipError;
  if (!membership) throw new ReaderRuntimeError("READER_PROFILE_NOT_FOUND", "Profile not found.", 404);
  const blockedIds = new Set(await getBidirectionalBlockedIds(context.userId));
  if (blockedIds.has(Number(membership.user_id))) {
    throw new ReaderRuntimeError("READER_PROFILE_NOT_FOUND", "Profile not found.", 404);
  }
  const [subaccountResult, savedWorks] = await Promise.all([
    supabase.from("verse_sub_accounts")
      .select("id, user_id, verse_id, profiledata, deactivated_at, purged_at")
      .eq("id", targetId).eq("verse_id", context.verseId).eq("user_id", membership.user_id).maybeSingle(),
    loadReaderProfileSavedWorks(context, membership.user_id),
  ]);
  const { data: subaccount, error } = subaccountResult;
  if (error) throw error;
  if (!subaccount || subaccount.deactivated_at || subaccount.purged_at) {
    throw new ReaderRuntimeError("READER_PROFILE_NOT_FOUND", "Profile not found.", 404);
  }
  const [profile] = await resolveReaderProfileAvatars(context, [projectMemberProfile(subaccount, membership)]);
  return {
    profile: { ...profile, savedWorks },
    canEdit: Number(targetId) === Number(context.membership.subaccount_id),
  };
}

export async function updateReaderMemberProfile({ verseId, userId, patch }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  validateExactKeys(patch, EDITABLE_MEMBER_FIELDS, "READER_PROFILE_INVALID");
  if (!Object.keys(patch).length) throw new ReaderRuntimeError("READER_PROFILE_INVALID", "Nothing to save.", 400);
  const update = {};
  if (Object.prototype.hasOwnProperty.call(patch, "displayName")) {
    if (typeof patch.displayName !== "string" || !patch.displayName.trim() || patch.displayName.trim().length > READER_PROFILE_BOUNDS.displayName) {
      throw new ReaderRuntimeError("READER_PROFILE_INVALID", "A shorter display name is required.", 400);
    }
    update.displayName = plainText(patch.displayName, READER_PROFILE_BOUNDS.displayName);
  }
  if (Object.prototype.hasOwnProperty.call(patch, "bio")) {
    if (typeof patch.bio !== "string" || patch.bio.trim().length > READER_PROFILE_BOUNDS.bio) {
      throw new ReaderRuntimeError("READER_PROFILE_INVALID", "That biography is too long.", 400);
    }
    update.bio = plainText(patch.bio, READER_PROFILE_BOUNDS.bio);
  }
  if (Object.prototype.hasOwnProperty.call(patch, "links")) update.links = normalizeProfileLinks(patch.links);
  let avatarChange = null;
  if (Object.prototype.hasOwnProperty.call(patch, "avatar")) {
    avatarChange = await normalizeReaderAvatarPatch(context, patch.avatar, "READER_PROFILE_INVALID");
    // The shared profile writer treats JSON null as "leave the old value".
    // Empty string is therefore the canonical explicit removal for this
    // legacy document and still projects as an absent avatar everywhere.
    update.pfp = avatarChange.stored;
  }
  const saved = await verseModel.updateProfileDataForSubAccId(context.actorSubaccount.id, update, {
    verseId: context.verseId, userId: context.userId,
  });
  if (!saved) throw new ReaderRuntimeError("READER_PROFILE_UNAVAILABLE", "Profile could not be updated.", 409);
  if (avatarChange) {
    await commitReaderAvatarChange(
      context,
      parseProfileDocument(context.actorSubaccount.profiledata).pfp,
      avatarChange.descriptor,
    );
  }
  const [profile] = await resolveReaderProfileAvatars(context, [projectMemberProfile(saved, context.membership)]);
  return { profile };
}

export async function uploadReaderProfileMedia({ verseId, userId, file, idempotencyKey }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const result = await createProfileImageResource(
    { verseId: context.verseId, userId: context.userId },
    { slot: "avatar", file, idempotencyKey },
  );
  if (!result.ok) {
    throw new ReaderRuntimeError(
      result.code || "READER_PROFILE_MEDIA_INVALID",
      result.error || "That profile image could not be uploaded.",
      result.httpStatus || 400,
    );
  }
  return { descriptor: result.descriptor, replayed: result.replayed === true };
}

export async function discardReaderProfileMedia({ verseId, userId, resourceId }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const result = await discardProfileImageResource(
    { verseId: context.verseId, userId: context.userId },
    String(resourceId || ""),
  );
  if (!result.ok) {
    throw new ReaderRuntimeError(
      result.code || "READER_PROFILE_MEDIA_UNAVAILABLE",
      result.error || "That profile image could not be discarded.",
      result.httpStatus || 400,
    );
  }
  return { discarded: true, cleanupStatus: result.cleanupStatus || "complete" };
}

// R222-READER-RESOURCE-STAGE (reader-work-file-stage-2026-11-01.1): the Reader owner's private work-file stages.
// The owner authority runs first (the routes call `authorizeReaderWorkFileStage` before multer buffers any
// bytes, and these again after); Resource Core then re-checks its own create authority and owns the lifecycle.
export async function authorizeReaderWorkFileStage({ verseId, userId }) {
  return resolveReaderRuntimeAuthority({ verseId, userId, requireOwner: true });
}

function readerStageResult(result, fallbackCode) {
  if (!result?.ok) {
    throw new ReaderRuntimeError(result?.code || fallbackCode, result?.error || "That work file is unavailable.",
      result?.httpStatus || 400, result?.details || null);
  }
  const { ok: _ok, ...answer } = result;
  return { contract: READER_WORK_FILE_STAGE_CONTRACT, ...answer };
}

export async function stageReaderWorkFileForOwner({ verseId, userId, operationId, file, title }) {
  const context = await authorizeReaderWorkFileStage({ verseId, userId });
  return readerStageResult(await stageReaderWorkFile({ verseId: context.verseId, userId: context.userId },
    { operationId, file, title }), "READER_WORK_FILE_INVALID");
}

export async function readReaderWorkFileStageForOwner({ verseId, userId, operationId }) {
  const context = await authorizeReaderWorkFileStage({ verseId, userId });
  return readerStageResult(await readReaderWorkFileStage({ verseId: context.verseId, userId: context.userId },
    { operationId }), "UPLOAD_STATUS_UNAVAILABLE");
}

export async function discardReaderWorkFileStageForOwner({ verseId, userId, operationId }) {
  const context = await authorizeReaderWorkFileStage({ verseId, userId });
  return readerStageResult(await discardReaderWorkFileStage({ verseId: context.verseId, userId: context.userId },
    { operationId }), "READER_WORK_FILE_UNAVAILABLE");
}

async function fetchOwnerSubaccount(context) {
  const ownerMembership = await verseModel.fetchActiveMembership(context.verseId, context.verse.owner_user_id);
  if (!ownerMembership?.subaccount_id) return null;
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, profiledata")
    .eq("id", ownerMembership.subaccount_id)
    .eq("verse_id", context.verseId)
    .eq("user_id", context.verse.owner_user_id)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function loadStableCurator(context) {
  const subaccount = await fetchOwnerSubaccount(context);
  return projectCurator(subaccount, context.verse.compiled_payload?.name);
}

// VERSE-B6 S2 (B6-2.05, R-FAV): the stored favourites keep a work's id after
// it is archived or deleted, and the curator editor resubmits what it was
// given, so one stale id made every later curator save fail its favourites
// half (409 "A favourite work is unavailable") with no visible row to clear.
// The projection now carries only ids that pass the exact predicate
// `updateReaderFavourites` enforces, so the list it hands out can always be
// saved back. The stored document is not rewritten: a restored work becomes a
// favourite again. A failed check keeps the stored ids (the previous answer)
// rather than an empty list an editor could save over the real favourites.
async function projectLiveFavouriteWorkIds(context, curator) {
  const ids = Array.isArray(curator?.favouriteWorkIds) ? curator.favouriteWorkIds : [];
  if (!ids.length) return curator;
  const { data, error } = await supabase.from("rora_posts").select("id")
    .eq("verse_id", String(context.verseId)).in("id", ids.map(Number))
    .contains("metadata", { reader: { kind: "work" } })
    .is("metadata->reader->>archivedAt", null);
  if (error) {
    logger.warn({ err: error, verseId: context.verseId, where: "reader.favourites.project" }, "Reader favourites could not be checked");
    return curator;
  }
  const live = new Set((data || []).map((row) => String(row.id)));
  return { ...curator, favouriteWorkIds: ids.filter((id) => live.has(String(id))) };
}

/**
 * Owner-only curator profile write.
 *
 * Ownership of these fields is the canonical Verse-scoped subaccount
 * `profiledata` document — the exact row `loadStableCurator` already reads. The
 * write goes through the existing generic writer
 * `verseModel.updateProfileDataForSubAccId`, which deep-merges, scopes the
 * UPDATE by both `verse_id` and `user_id`, and runs the established profile
 * moderation hook over bio text and link labels/URLs.
 *
 * NO new table, column, RPC, identity model or migration is introduced, and no
 * Config Core / Design Studio state is touched: curator display name, avatar,
 * bio and links are profile CONTENT and can never become presentation
 * overrides.
 */
export async function updateReaderCuratorProfile({ verseId, userId, patch }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId, requireOwner: true });
  validateExactKeys(patch, EDITABLE_CURATOR_FIELDS, "READER_CURATOR_INVALID");
  if (Object.keys(patch).length === 0) {
    throw new ReaderRuntimeError("READER_CURATOR_INVALID", "Nothing to save.", 400);
  }

  const update = {};
  if (Object.prototype.hasOwnProperty.call(patch, "displayName")) {
    if (typeof patch.displayName !== "string" || !patch.displayName.trim()
        || patch.displayName.trim().length > READER_PROFILE_BOUNDS.displayName) {
      throw new ReaderRuntimeError("READER_CURATOR_INVALID", "A shorter display name is required.", 400);
    }
    update.displayName = plainText(patch.displayName, READER_PROFILE_BOUNDS.displayName);
  }
  if (Object.prototype.hasOwnProperty.call(patch, "bio")) {
    if (patch.bio !== null && typeof patch.bio !== "string") {
      throw new ReaderRuntimeError("READER_CURATOR_INVALID", "Curator bio must be text.", 400);
    }
    // Over-long input is REJECTED, not silently truncated: an owner must never
    // discover later that half a sentence was thrown away.
    if (typeof patch.bio === "string" && patch.bio.trim().length > READER_CURATOR_BOUNDS.bio) {
      throw new ReaderRuntimeError(
        "READER_CURATOR_BIO_TOO_LONG",
        "That biography is too long.",
        400,
        { max: READER_CURATOR_BOUNDS.bio },
      );
    }
    update.bio = plainText(patch.bio, READER_CURATOR_BOUNDS.bio);
  }
  if (Object.prototype.hasOwnProperty.call(patch, "links")) {
    if (!Array.isArray(patch.links)) {
      throw new ReaderRuntimeError("READER_CURATOR_INVALID", "Curator links must be a list.", 400);
    }
    if (patch.links.length > READER_CURATOR_BOUNDS.links) {
      throw new ReaderRuntimeError(
        "READER_CURATOR_LINKS_TOO_MANY",
        "That is more links than this profile allows.",
        400,
        { max: READER_CURATOR_BOUNDS.links },
      );
    }
    const links = [];
    for (const entry of patch.links) {
      if (!isObject(entry)) {
        throw new ReaderRuntimeError("READER_CURATOR_INVALID", "Each link needs a label and an address.", 400);
      }
      validateExactKeys(entry, new Set(["label", "url"]), "READER_CURATOR_INVALID");
      const rawUrl = String(entry.url ?? "").trim();
      if (!rawUrl) continue;
      if (rawUrl.length > READER_CURATOR_BOUNDS.linkUrl) {
        throw new ReaderRuntimeError("READER_CURATOR_LINK_INVALID", "That link address is too long.", 400);
      }
      // Only absolute http/https survives. A relative path, a scheme-relative
      // `//host`, `javascript:`, `data:`, or embedded credentials all fail.
      const url = normalizeChannelHubAccountUrl(rawUrl, { allowRelative: false });
      if (!url) {
        throw new ReaderRuntimeError("READER_CURATOR_LINK_INVALID", "That link address cannot be used.", 400);
      }
      const label = plainText(entry.label, READER_CURATOR_BOUNDS.linkLabel);
      links.push({ label, url });
    }
    update.links = links;
  }

  const subaccount = await fetchOwnerSubaccount(context);
  if (!subaccount?.id) {
    throw new ReaderRuntimeError(
      "READER_CURATOR_PROFILE_UNAVAILABLE",
      "This archive has no curator profile to edit yet.",
      409,
    );
  }
  let avatarChange = null;
  if (Object.prototype.hasOwnProperty.call(patch, "avatar")) {
    avatarChange = await normalizeReaderAvatarPatch(context, patch.avatar, "READER_CURATOR_INVALID");
    update.pfp = avatarChange.stored;
  }
  // No partial write: every field was validated above, so the single merge
  // either applies whole or the request already threw.
  const saved = await verseModel.updateProfileDataForSubAccId(subaccount.id, update, {
    verseId: context.verseId,
    userId: context.verse.owner_user_id,
  });
  if (!saved) {
    throw new ReaderRuntimeError(
      "READER_CURATOR_PROFILE_UNAVAILABLE",
      "The curator profile could not be updated.",
      409,
    );
  }
  if (avatarChange) {
    await commitReaderAvatarChange(
      context,
      parseProfileDocument(subaccount.profiledata).pfp,
      avatarChange.descriptor,
    );
  }
  const [curator] = await resolveReaderProfileAvatars(context, [
    await projectLiveFavouriteWorkIds(context, projectCurator(saved, context.verse.compiled_payload?.name)),
  ]);
  return { curator };
}

function projectReaderNotes(subaccount) {
  const profile = parseProfileDocument(subaccount?.profiledata);
  if (!Array.isArray(profile.readerNotes)) return [];
  return profile.readerNotes.map((note) => ({
    id: String(note?.id || ""),
    text: plainText(note?.text, READER_NOTE_BOUNDS.text),
    createdAt: note?.createdAt || null,
    updatedAt: note?.updatedAt || null,
  })).filter((note) => note.id && note.text)
    .sort((left, right) => Date.parse(right.updatedAt || right.createdAt || 0)
      - Date.parse(left.updatedAt || left.createdAt || 0))
    .slice(0, READER_NOTE_BOUNDS.count);
}

export async function updateReaderNotes({ verseId, userId, notes }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId, requireOwner: true });
  if (!Array.isArray(notes) || notes.length > READER_NOTE_BOUNDS.count) {
    throw new ReaderRuntimeError("READER_NOTES_INVALID", `The notes board allows up to ${READER_NOTE_BOUNDS.count} notes.`, 400);
  }
  const current = new Map(projectReaderNotes(context.actorSubaccount).map((note) => [note.id, note]));
  const now = new Date().toISOString();
  const ids = new Set();
  const normalized = notes.map((note) => {
    if (!isObject(note)) throw new ReaderRuntimeError("READER_NOTES_INVALID", "Invalid note.", 400);
    validateExactKeys(note, new Set(["id", "text"]), "READER_NOTES_INVALID");
    const text = plainText(note.text, READER_NOTE_BOUNDS.text);
    if (!text || String(note.text || "").trim().length > READER_NOTE_BOUNDS.text) {
      throw new ReaderRuntimeError("READER_NOTES_INVALID", "Each note needs shorter text.", 400);
    }
    const requestedId = String(note.id || "").toLowerCase();
    const id = UUID_RE.test(requestedId) ? requestedId : crypto.randomUUID();
    if (ids.has(id)) throw new ReaderRuntimeError("READER_NOTES_INVALID", "Duplicate note id.", 400);
    ids.add(id);
    const prior = current.get(id);
    return { id, text, createdAt: prior?.createdAt || now, updatedAt: now };
  });
  // VERSE-B6 S2 (B6-2.05, R-NOTES): the notes board is archive text every
  // member reads, like the archive description, which `PATCH /admin/config`
  // screens before it is written. Notes had no screen at all (the profile
  // writer's hook covers name, bio and links only). A new or changed note now
  // passes the same identity-field screen first; an unchanged note is not
  // re-screened. A refusal writes nothing, so the board keeps its last state.
  for (const note of normalized) {
    if (current.get(note.id)?.text === note.text) continue;
    const screened = await moderateVerseIdentityField({
      field: `reader.note.${note.id}`,
      value: note.text,
      ownerUserId: context.userId,
      verseType: context.verse.template_key,
      verseId: context.verseId,
      metadataSnapshot: { surface: "reader_notes", note_id: note.id },
    });
    if (screened?.unavailable) {
      throw new ReaderRuntimeError("text_screening_unavailable", "Notes can't be saved right now. Try again.", 503, { noteId: note.id });
    }
    if (screened?.blocked) {
      // #2840: a level-2/3 refusal carries its own wording ("aimed at someone", "less swearing").
      throw new ReaderRuntimeError("content_refused", screened.refusal ? screened.message : "This note did not pass our community guidelines.", 422,
        { noteId: note.id, ...(screened.refusal ? { refusal: screened.refusal } : {}) });
    }
  }
  const saved = await verseModel.updateProfileDataForSubAccId(context.actorSubaccount.id, { readerNotes: normalized }, {
    verseId: context.verseId, userId: context.userId,
  });
  if (!saved) throw new ReaderRuntimeError("READER_NOTES_UNAVAILABLE", "Notes could not be updated.", 409);
  return { notes: projectReaderNotes(saved) };
}

export async function updateReaderFavourites({ verseId, userId, workIds }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId, requireOwner: true });
  if (!Array.isArray(workIds) || workIds.length > READER_FAVOURITE_MAX) {
    throw new ReaderRuntimeError("READER_FAVOURITES_INVALID", `Choose up to ${READER_FAVOURITE_MAX} works.`, 400);
  }
  const ids = [...new Set(workIds.map((id) => requirePositiveId(id, "READER_FAVOURITES_INVALID")))];
  if (ids.length !== workIds.length) throw new ReaderRuntimeError("READER_FAVOURITES_INVALID", "Favourite works must be unique.", 400);
  if (ids.length) {
    const { data, error } = await supabase.from("rora_posts").select("id, metadata")
      .eq("verse_id", String(context.verseId)).in("id", ids)
      .contains("metadata", { reader: { kind: "work" } })
      .is("metadata->reader->>archivedAt", null);
    if (error) throw error;
    if ((data || []).length !== ids.length) throw new ReaderRuntimeError("READER_FAVOURITES_INVALID", "A favourite work is unavailable.", 409);
  }
  const saved = await verseModel.updateProfileDataForSubAccId(context.actorSubaccount.id, {
    readerFavourites: ids.map(String),
  }, { verseId: context.verseId, userId: context.userId });
  if (!saved) throw new ReaderRuntimeError("READER_FAVOURITES_UNAVAILABLE", "Favourites could not be updated.", 409);
  return { favouriteWorkIds: projectCurator(saved, context.verse.compiled_payload?.name).favouriteWorkIds };
}

export async function getReaderRuntimeProjection({ verseId, userId }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const canShare = await canShareRecipeVerse(context.verse);
  const readerFeature = findReaderFeature(context.verse.compiled_payload) || {};
  const configUi = isObject(readerFeature?.props?.ui) ? readerFeature.props.ui : {};
  const ownerSubaccount = await fetchOwnerSubaccount(context);
  const curator = await projectLiveFavouriteWorkIds(context, projectCurator(ownerSubaccount, context.verse.compiled_payload?.name));
  const viewer = projectMemberProfile(context.actorSubaccount, context.membership);
  const [[resolvedCurator, resolvedViewer], setupRows] = await Promise.all([
    resolveReaderProfileAvatars(context, [curator, viewer]),
    context.isOwner
      ? readReaderSetup(context).catch((err) => {
        logger.warn({ err, verseId: context.verseId, where: "reader.runtime.setup" }, "Reader setup could not be read");
        return null;
      })
      : Promise.resolve([]),
  ]);
  // TWO identities, deliberately (owner direction §3.3).
  //
  //  · `verseTitle`  — the official Verse name. Canonical Verse identity, shown
  //    in the top mast, owned by the Command/Verse identity path. The Reader's
  //    "Edit archive identity" flow may NOT change it.
  //  · `title`       — the archive DISPLAY name. Reader archive content, edited
  //    through that flow, and free to differ from the Verse name. It falls back
  //    to the Verse name so every archive that predates the split keeps exactly
  //    the heading it has today.
  const verseTitle = verseDisplayName(context.verse).slice(0, 200);
  return {
    verseId: context.verseId,
    recipeInstanceId: String(context.instance.id),
    identity: {
      verseTitle,
      title: String(configUi.archiveDisplayName || configUi.title || verseTitle).slice(0, 200),
      description: String(configUi.subtitle || "").slice(0, 1200),
      curator: resolvedCurator,
      notes: projectReaderNotes(ownerSubaccount),
    },
    viewer: resolvedViewer,
    capabilities: {
      ...contentPolicyCapabilities(context.verse, userId),
      canManageWorks: context.isOwner,
      canEditArchiveIdentity: context.isOwner,
      // Curator bio/links are PROFILE content on the owner's own Verse-scoped
      // subaccount, so the authority is deliberately separate from archive
      // identity even though the UI places the two actions near each other.
      canEditCuratorProfile: context.isOwner,
      canEditNotes: context.isOwner,
      canEditFavourites: context.isOwner,
      // The owner has one Reader identity: the curator profile. Ordinary
      // members retain the self-subaccount profile editor; exposing both to the
      // owner would present two controls for the same underlying document.
      canEditOwnProfile: !context.isOwner,
      canShare,
    },
    share: canShare ? readerArchiveShareTarget(context.verse, context.verseId) : null,
    // E-CREATE-RECOVERY-01: this backend honours create keys (C6-OP.1).
    operations: { ...CREATE_OPERATION_SIGNAL },
    // Owner-only, server-derived (L2). Each row is the compiled task plus the
    // current copy, its Command Panel `commandId` and `done`.
    setup: setupRows,
  };
}

export function projectReaderWork(row, curator = null, extras = {}) {
  const reader = projectReaderMetadata(row?.metadata);
  if (!row || !reader || reader.kind !== "work") return null;
  return {
    id: String(row.id),
    body: String(row.text_content || ""),
    media: Array.isArray(row.media) ? row.media : (row.media || null),
    hashtags: Array.isArray(row.hashtags) ? row.hashtags.map(String) : [],
    visibility: String(row.visibility || "public"),
    ...recipeWorkShareProjection(extras.share),
    reader,
    ...(row._moderation ? { _moderation: row._moderation } : {}),
    author: curator ? { name: curator.displayName, avatar: curator.avatar, subaccountId: curator.subaccountId } : null,
    saved: extras.saved === true,
    presence: extras.presence || { total: 0, members: [] },
    discussion: extras.discussion || {
      enabled: reader.discussionEnabled === true,
      total: 0,
      preview: [],
    },
    ...(extras.engagement ? { engagement: extras.engagement } : {}),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

async function fetchReaderWorkRow({ context, workId, includeArchivedOwner = false, forMutation = false }) {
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
  if (forMutation && context.isOwner) return data;
  const [visible] = await filterRecipePublicationRows([data], context.userId);
  if (!visible) throw new ReaderRuntimeError("READER_WORK_NOT_FOUND", "Work not found.", 404);
  return visible;
}

function readerPresenceKey(workId) {
  return `work:${requirePositiveId(workId, "READER_WORK_INVALID")}`;
}

async function loadProfileMap(context, subaccountIds) {
  const ids = [...new Set((subaccountIds || []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  if (!ids.length) return new Map();
  const [{ data: subaccounts, error: subError }, { data: memberships, error: memError }] = await Promise.all([
    supabase.from("verse_sub_accounts").select("id, user_id, verse_id, profiledata, deactivated_at, purged_at")
      .eq("verse_id", context.verseId).in("id", ids),
    supabase.from("verse_memberships").select("id, user_id, verse_id, role, subaccount_id, status")
      .eq("verse_id", context.verseId).eq("status", "active").in("subaccount_id", ids),
  ]);
  if (subError) throw subError;
  if (memError) throw memError;
  const membershipsBySub = new Map((memberships || []).map((row) => [Number(row.subaccount_id), row]));
  const blockedIds = new Set(await getBidirectionalBlockedIds(context.userId));
  const eligible = (subaccounts || [])
    .filter((row) => !row.deactivated_at && !row.purged_at && membershipsBySub.has(Number(row.id)))
    .filter((row) => !blockedIds.has(Number(row.user_id)));
  // Reuse the native profile resolver for reads, create/edit acknowledgments
  // and previews. It validates Resource Core authority before returning a gate;
  // the byte route independently rechecks current access when the image loads.
  const profiles = await resolveReaderProfileAvatars(context, eligible.map((row) =>
    projectMemberProfile(row, membershipsBySub.get(Number(row.id)))));
  return new Map(eligible.map((row, index) => [Number(row.id), { ...profiles[index], userId: Number(row.user_id) }]));
}

async function visibleReaderComments(rows, viewerUserId) {
  const blocked = new Set(await getBidirectionalBlockedIds(viewerUserId));
  const unblocked = (rows || []).filter((row) => !blocked.has(Number(row.user_id)));
  return filterComments(unblocked, viewerUserId);
}

function projectReaderComment(row, profiles) {
  const author = profiles.get(Number(row.verse_subaccount_id));
  return {
    id: String(row.id),
    parentId: row.parent_comment_id == null ? null : String(row.parent_comment_id),
    text: String(row.text || ""),
    createdAt: row.created_at || null,
    editedAt: row.edited_at || null,
    // The shared filter already chose any redacted body and viewer-safe notice.
    // Keep that disposition when adapting a root, reply or work preview.
    ...(row._moderation ? { _moderation: row._moderation } : {}),
    canManage: Number(row.user_id) === Number(profiles.viewerUserId),
    author: author ? {
      subaccountId: author.subaccountId,
      displayName: author.displayName,
      avatar: author.avatar,
    } : null,
  };
}

async function loadReaderWorkExtras(context, rows) {
  const workIds = (rows || []).map((row) => Number(row.id)).filter((id) => Number.isSafeInteger(id) && id > 0);
  if (!workIds.length) return new Map();
  const keys = workIds.map(readerPresenceKey);
  const cutoff = new Date(Date.now() - READER_PRESENCE_TTL_MS).toISOString();
  const [{ data: savedRows, error: saveError }, { data: presenceRows, error: presenceError }, previewResult] = await Promise.all([
    supabase.from("saved_content").select("content_id").eq("user_id", context.userId)
      .eq("content_type", "reader_work").eq("source_verse_key", `verse:${context.verseId}`)
      .in("content_id", workIds.map(String)),
    supabase.from("verse_chat_presence").select("channel_key, subaccount_id, last_seen_at")
      .eq("verse_type", `reader:${context.verseId}`).in("channel_key", keys)
      .gte("last_seen_at", cutoff).neq("subaccount_id", context.membership.subaccount_id)
      .order("last_seen_at", { ascending: false }),
    supabase.rpc("reader_discussion_previews_v1", { p_verse_id: context.verseId, p_work_ids: workIds }),
  ]);
  if (saveError) throw saveError;
  if (presenceError) throw presenceError;
  if (previewResult.error) throw previewResult.error;
  const previewRows = Array.isArray(previewResult.data) ? previewResult.data : [];
  // The existing preview RPC predates edited_at. Reload only the comments it
  // selected for these authorized works, binding both IDs before projecting.
  // Take text and timestamp from the same row if an edit raced the RPC.
  // Missing rows may have been deleted since the RPC; never resurrect their
  // cached text or invent an unedited state when the metadata read fails.
  const allowedWorkIds = new Set(workIds.map(String));
  const previewComments = previewRows.flatMap((row) => allowedWorkIds.has(String(row.post_id)) && Array.isArray(row.comments)
    ? row.comments.filter(comment => String(comment.post_id) === String(row.post_id)) : []);
  const previewIds = [...new Set(previewComments.map(row => Number(row.id)).filter(id => Number.isSafeInteger(id) && id > 0))];
  let rawComments = [];
  if (previewIds.length) {
    const { data: currentRows, error: commentError } = await supabase.from("rora_comments")
      .select("id, post_id, parent_comment_id, user_id, text, created_at, edited_at, verse_subaccount_id")
      .in("id", previewIds).in("post_id", workIds).limit(previewIds.length);
    if (commentError) throw commentError;
    const currentByComment = new Map((currentRows || []).map(row => [`${row.post_id}:${row.id}`, row]));
    rawComments = previewComments.flatMap(row => {
      const current = currentByComment.get(`${row.post_id}:${row.id}`);
      return current ? [current] : [];
    });
  }
  const visibleComments = await visibleReaderComments(rawComments, context.userId);
  const profileMap = await loadProfileMap(context, [
    ...(presenceRows || []).map((row) => row.subaccount_id),
    ...(visibleComments || []).map((row) => row.verse_subaccount_id),
  ]);
  const saved = new Set((savedRows || []).map((row) => String(row.content_id)));
  const presenceByKey = summarizeReaderPresence({
    rows: presenceRows,
    profileMap,
    allowedChannelKeys: keys,
    currentSubaccountId: context.membership.subaccount_id,
  });
  const commentsByPost = new Map();
  for (const row of visibleComments || []) {
    const projected = projectReaderComment(row, profileMap);
    if (!projected) continue;
    const key = String(row.post_id);
    if (!commentsByPost.has(key)) commentsByPost.set(key, []);
    commentsByPost.get(key).push(projected);
  }
  const previewByPost = new Map(previewRows.map((row) => [String(row.post_id), row]));
  // 2.2.19k S1.1: views, comments, saves and shares — the same numbers the Joined feed shows. No like is offered.
  let engagementById = new Map();
  try {
    engagementById = await engagementForPosts({
      viewerId: context.userId, posts: rows, verseFor: () => context.verse, recipeKeyFor: () => "reader",
    });
  } catch { engagementById = new Map(); }
  return new Map(rows.map((row) => {
    const id = String(row.id);
    const presence = presenceByKey.get(readerPresenceKey(row.id)) || { total: 0, members: [] };
    const preview = previewByPost.get(id);
    const enabled = projectReaderMetadata(row.metadata)?.discussionEnabled === true;
    const engagement = engagementById.get(id) || null;
    // 2.2.19n S7.2 (owner: "not two different values"): the discussion total is the engagement read's comment count
    // (every visible comment, replies included), the number the Joined feed shows. The preview RPC's raw total counted
    // hidden and held comments too; it is used only when the engagement read gave nothing.
    const canonicalComments = Number.isSafeInteger(engagement?.comments?.count) ? engagement.comments.count : null;
    return [id, {
      saved: saved.has(id),
      engagement,
      presence,
      discussion: {
        enabled,
        total: enabled ? (canonicalComments ?? Number(preview?.total_count || 0)) : 0,
        preview: enabled ? (commentsByPost.get(id) || []).slice(0, 2) : [],
      },
    }];
  }));
}

export async function getReaderWorkProjection({ verseId, userId, workId }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const row = await fetchReaderWorkRow({ context, workId, includeArchivedOwner: context.isOwner });
  const curator = await loadStableCurator(context);
  const extras = await loadReaderWorkExtras(context, [row]);
  const shares = await recipeWorkShareMap(context, [row]);
  return projectReaderWork(row, curator, { ...extras.get(String(row.id)), share: shares.get(String(row.id)) });
}

function baseReaderWorksQuery(context, state, featured, fetchLimit, decoded = null) {
  let query = supabase
    .from("rora_posts")
    .select("id, user_id, verse_id, verse_subaccount_id, text_content, media, hashtags, visibility, metadata, created_at, updated_at")
    .eq("verse_id", String(context.verseId))
    .contains("metadata", { reader: { kind: "work" } })
    .order("updated_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(fetchLimit);
  query = state === "archived"
    ? query.not("metadata->reader->>archivedAt", "is", null)
    : query.is("metadata->reader->>archivedAt", null);
  if (state === "active") query = query.eq("metadata->reader->>featured", featured ? "true" : "false");
  query = query.in("visibility", context.isOwner
    ? ["public", "followers", "members", "private", "owner_only"]
    : ["public", "followers", "members"]);
  if (decoded) query = query.or(`updated_at.lt.${decoded.updatedAt},and(updated_at.eq.${decoded.updatedAt},id.lt.${decoded.id})`);
  return query;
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
  let rows = [];
  let nextPhase = state === "active" ? (decoded?.phase || "featured") : "regular";
  let hasMore = false;
  if (state === "active" && nextPhase === "featured") {
    const { data, error } = await baseReaderWorksQuery(context, state, true, pageSize + 1, decoded);
    if (error) throw error;
    const featuredRows = Array.isArray(data) ? data : [];
    if (featuredRows.length > pageSize) {
      rows = featuredRows;
      hasMore = true;
    } else {
      const remaining = pageSize - featuredRows.length;
      const { data: regularData, error: regularError } = await baseReaderWorksQuery(context, state, false, remaining + 1, null);
      if (regularError) throw regularError;
      const regularRows = Array.isArray(regularData) ? regularData : [];
      rows = [...featuredRows, ...regularRows];
      nextPhase = "regular";
      hasMore = regularRows.length > remaining;
    }
  } else {
    const { data, error } = await baseReaderWorksQuery(context, state, false, pageSize + 1, decoded);
    if (error) throw error;
    rows = Array.isArray(data) ? data : [];
    hasMore = rows.length > pageSize;
  }
  // Consume the raw page before filtering so a fully held page still advances.
  const rawPage = rows.slice(0, pageSize);
  const visible = (await filterRecipePublicationRows(rawPage, context.userId)).filter((row) => evaluateSelfVersePostVisibility(row, {
    userId: context.userId,
    ownerUserId: context.verse.owner_user_id,
    isActiveMember: true,
  }, { includeArchivedOwner: state === "archived" && context.isOwner }).canView);
  const page = visible.slice(0, pageSize);
  const curator = await loadStableCurator(context);
  const extras = await loadReaderWorkExtras(context, page);
  const shares = await recipeWorkShareMap(context, page);
  const works = page.map((row) => projectReaderWork(row, curator, { ...extras.get(String(row.id)), share: shares.get(String(row.id)) })).filter(Boolean);
  const last = rawPage[rawPage.length - 1];
  return {
    works,
    nextCursor: hasMore && last
      ? encodeCursor({
          verseId: context.verseId,
          viewerUserId: context.userId,
          lifecycle: state,
          phase: nextPhase,
          updatedAt: last.updated_at,
          id: Number(last.id),
        })
      : null,
    meta: { countKind: "loaded", loaded: works.length, pageSize },
  };
}

export async function setReaderWorkSaved({ verseId, userId, workId, saved }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  if (typeof saved !== "boolean") throw new ReaderRuntimeError("READER_SAVE_INVALID", "Saved must be a boolean.", 400);
  const row = await fetchReaderWorkRow({ context, workId, includeArchivedOwner: false });
  const projected = projectReaderMetadata(row.metadata);
  const contentId = String(row.id);
  if (saved) {
    const { error } = await supabase.from("saved_content").upsert({
      user_id: context.userId,
      content_id: contentId,
      content_type: "reader_work",
      source_verse_key: `verse:${context.verseId}`,
      source_subaccount_id: row.verse_subaccount_id || null,
      title_snapshot: String(projected?.title || "Reader work").slice(0, 200),
      media_snapshot: null,
      author_username: null,
      author_pfp: null,
      nav_target: { kind: "reader_work", verseId: context.verseId, workId: contentId },
      saved_at: new Date().toISOString(),
    }, { onConflict: "user_id,content_id,content_type" });
    if (error) throw error;
  } else {
    const { error } = await supabase.from("saved_content").delete()
      .eq("user_id", context.userId).eq("content_id", contentId).eq("content_type", "reader_work");
    if (error) throw error;
  }
  signalVersePostStats(contentId);
  return { workId: contentId, saved };
}

export async function listReaderSavedWorks({ verseId, userId, limit = 24 }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const pageSize = Math.max(PAGE_MIN, Math.min(PAGE_MAX, Number(limit) || DEFAULT_PAGE));
  const { data: saves, error: saveError } = await supabase.from("saved_content")
    .select("id, content_id, saved_at")
    .eq("user_id", context.userId).eq("content_type", "reader_work")
    .eq("source_verse_key", `verse:${context.verseId}`)
    .order("saved_at", { ascending: false }).order("id", { ascending: false }).limit(pageSize);
  if (saveError) throw saveError;
  const ids = (saves || []).map((row) => Number(row.content_id)).filter((id) => Number.isSafeInteger(id) && id > 0);
  if (!ids.length) return { works: [], meta: { countKind: "loaded", loaded: 0, pageSize } };
  const { data: rows, error } = await supabase.from("rora_posts")
    .select("id, user_id, verse_id, verse_subaccount_id, text_content, media, hashtags, visibility, metadata, created_at, updated_at")
    .eq("verse_id", String(context.verseId)).in("id", ids)
    .contains("metadata", { reader: { kind: "work" } })
    .is("metadata->reader->>archivedAt", null);
  if (error) throw error;
  const byId = new Map((await filterRecipePublicationRows(rows, context.userId)).filter((row) => evaluateSelfVersePostVisibility(row, {
    userId: context.userId, ownerUserId: context.verse.owner_user_id, isActiveMember: true,
  }).canView).map((row) => [String(row.id), row]));
  const ordered = (saves || []).map((save) => byId.get(String(save.content_id))).filter(Boolean);
  const [curator, extras] = await Promise.all([loadStableCurator(context), loadReaderWorkExtras(context, ordered)]);
  const shares = await recipeWorkShareMap(context, ordered);
  const works = ordered.map((row) => projectReaderWork(row, curator, { ...extras.get(String(row.id)), saved: true, share: shares.get(String(row.id)) }));
  return { works, meta: { countKind: "loaded", loaded: works.length, pageSize } };
}

export async function heartbeatReaderWorkPresence({ verseId, userId, workId }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const row = await fetchReaderWorkRow({ context, workId, includeArchivedOwner: false });
  const now = new Date().toISOString();
  const { error } = await supabase.from("verse_chat_presence").upsert({
    verse_type: `reader:${context.verseId}`,
    channel_key: readerPresenceKey(row.id),
    subaccount_id: context.membership.subaccount_id,
    last_seen_at: now,
  }, { onConflict: "verse_type,channel_key,subaccount_id" });
  if (error) throw error;
  // Opportunistic bounded cleanup keeps this ephemeral authority from growing
  // forever as members visit different works. Failure does not falsify the
  // current heartbeat and is logged with the established logger.
  const stale = new Date(Date.now() - PRESENCE_CLEANUP_MS).toISOString();
  supabase.from("verse_chat_presence").delete()
    .like("verse_type", "reader:%").lt("last_seen_at", stale)
    .then(({ error: cleanupError }) => {
      if (cleanupError) logger.warn({ err: cleanupError, context: "reader.presence.cleanup" }, "Reader presence cleanup failed");
    });
  const extras = await loadReaderWorkExtras(context, [row]);
  return { workId: String(row.id), presence: extras.get(String(row.id))?.presence || { total: 0, members: [] }, heartbeatAt: now };
}

function encodeDiscussionCursor(row) {
  return encodeCursor({ createdAt: row.created_at, id: Number(row.id) });
}

function decodeDiscussionCursor(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(raw), "base64url").toString("utf8"));
    const id = requirePositiveId(parsed.id, "READER_DISCUSSION_CURSOR_INVALID");
    if (!Number.isFinite(new Date(parsed.createdAt).getTime())) throw new Error("bad date");
    return { id, createdAt: String(parsed.createdAt) };
  } catch {
    throw new ReaderRuntimeError("READER_DISCUSSION_CURSOR_INVALID", "Invalid discussion cursor.", 400);
  }
}

async function requireDiscussionWork(context, workId) {
  const row = await fetchReaderWorkRow({ context, workId, includeArchivedOwner: false });
  if (projectReaderMetadata(row.metadata)?.discussionEnabled !== true) {
    throw new ReaderRuntimeError("READER_DISCUSSION_NOT_FOUND", "Discussion not found.", 404);
  }
  return row;
}

export async function listReaderDiscussion({ verseId, userId, workId, limit = 10, cursor }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const work = await requireDiscussionWork(context, workId);
  const pageSize = Math.max(1, Math.min(20, Number(limit) || 10));
  const decoded = decodeDiscussionCursor(cursor);
  let rootQuery = supabase.from("rora_comments")
    .select("id, post_id, parent_comment_id, user_id, text, created_at, edited_at, verse_subaccount_id")
    .eq("post_id", work.id).is("parent_comment_id", null)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(pageSize + 1);
  if (decoded) rootQuery = rootQuery.or(`created_at.lt.${decoded.createdAt},and(created_at.eq.${decoded.createdAt},id.lt.${decoded.id})`);
  const { data: rootRows, error: rootError } = await rootQuery;
  if (rootError) throw rootError;
  const roots = (rootRows || []).slice(0, pageSize);
  const rootIds = roots.map((row) => row.id);
  let replies = [];
  if (rootIds.length) {
    const { data, error } = await supabase.from("rora_comments")
      .select("id, post_id, parent_comment_id, user_id, text, created_at, edited_at, verse_subaccount_id")
      .eq("post_id", work.id).in("parent_comment_id", rootIds)
      .order("created_at", { ascending: true }).order("id", { ascending: true }).limit(101);
    if (error) throw error;
    replies = data || [];
  }
  const preview = discussionReplyPreview({ roots, rows: replies, limit: 100,
    recipe: "reader", verseId: context.verseId, workId: work.id });
  const visible = await visibleReaderComments([...roots, ...preview.replies], context.userId);
  const profiles = await loadProfileMap(context, visible.map((row) => row.verse_subaccount_id));
  profiles.viewerUserId = context.userId;
  const projected = visible.map((row) => projectReaderComment(row, profiles)).filter(Boolean);
  const repliesByRoot = new Map();
  for (const comment of projected.filter((row) => row.parentId)) {
    if (!repliesByRoot.has(comment.parentId)) repliesByRoot.set(comment.parentId, []);
    repliesByRoot.get(comment.parentId).push(comment);
  }
  const threads = projected.filter((row) => !row.parentId).map((root) => ({ ...root,
    replies: repliesByRoot.get(root.id) || [], ...preview.pages.get(root.id) }));
  const last = roots[roots.length - 1];
  const mute = await readNativeDiscussionMute(context);
  const canComment = work.metadata?.allowComments !== false && !mute.muted;
  return { threads, nextCursor: (rootRows || []).length > pageSize && last ? encodeDiscussionCursor(last) : null,
    capabilities: { canComment, canReply: canComment, ...(mute.muted ? { mutedUntil: mute.until } : {}) } };
}

export async function listReaderDiscussionReplies({ verseId, userId, workId, parentId, limit, cursor }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const work = await requireDiscussionWork(context, workId);
  const parent = requirePositiveId(parentId, "READER_COMMENT_INVALID");
  const { rows, ...page } = await readDiscussionReplies({ context, work, parentId: parent, limit, cursor,
    recipe: "reader", visibleComments: visibleReaderComments,
    fail: (code, message, status) => new ReaderRuntimeError(`READER_${code}`, message, status) });
  const profiles = await loadProfileMap(context, rows.map(row => row.verse_subaccount_id));
  profiles.viewerUserId = context.userId;
  return { parentId: String(parent), replies: rows.map(row => projectReaderComment(row, profiles)), ...page };
}

export async function createReaderDiscussionComment({ verseId, userId, workId, text, parentId = null, operation = null }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const work = await requireDiscussionWork(context, workId);
  const value = String(text || "").trim();
  if (!value || value.length > 2000) throw new ReaderRuntimeError("READER_COMMENT_INVALID", "Write a shorter comment.", 400);
  const parent = parentId == null ? null : requirePositiveId(parentId, "READER_COMMENT_INVALID");
  const row = await createNativeDiscussionRow({
    recipe: "reader", context, work, text: value, parentId: parent, operation,
  });
  if (!row?.id) throw new ReaderRuntimeError("READER_COMMENT_FAILED", "Comment could not be published.", 500);
  if (!row.operationReplayed) moderateSharedContent("comment", row, {
    originArch: "verse", verseType: context.verse.template_key, verseId: context.verseId,
  }).catch((moderationError) => logger.error({ err: moderationError, context: "reader.comment.moderation" }, "Reader comment moderation hook failed"));
  const profiles = await loadProfileMap(context, [row.verse_subaccount_id]);
  profiles.viewerUserId = context.userId;
  return withPostMutationCounts({ comment: projectReaderComment(row, profiles) }, work.id, context.userId);
}

export async function mutateReaderDiscussionComment({ verseId, userId, workId, commentId, operation, text = null }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId });
  const work = await requireDiscussionWork(context, workId);
  const id = requirePositiveId(commentId, "READER_COMMENT_INVALID");
  const value = operation === "edit" ? String(text || "").trim() : null;
  if (operation === "edit" && (!value || value.length > 2000)) {
    throw new ReaderRuntimeError("READER_COMMENT_INVALID", "Write a shorter comment.", 400);
  }
  // A muted member cannot rewrite what they said; removing it stays allowed.
  if (operation === "edit") await assertNativeDiscussionNotMuted(context);
  const mutation = await mutateOwnedComment({
    commentId: id,
    postId: work.id,
    userId: context.userId,
    operation,
    text: value,
  });
  if (mutation.outcome === "not_found") {
    throw new ReaderRuntimeError("READER_COMMENT_NOT_FOUND", "Comment not found.", 404);
  }
  if (operation === "delete") return withPostMutationCounts({ deleted: true, commentId: String(id) }, work.id, context.userId);
  moderateSharedContent("comment", mutation.result, {
    originArch: "verse", verseType: context.verse.template_key, verseId: context.verseId,
  }).catch((error) => logger.error({ err: error, context: "reader.comment.edit.moderation" }, "Reader edited-comment moderation failed"));
  const profiles = await loadProfileMap(context, [mutation.result.verse_subaccount_id]);
  profiles.viewerUserId = context.userId;
  return withPostMutationCounts({ comment: projectReaderComment(mutation.result, profiles) }, work.id, context.userId);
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
  const existing = await fetchReaderWorkRow({ context, workId, includeArchivedOwner: true, forMutation: true });
  const existingReader = isObject(existing.metadata?.reader) ? existing.metadata.reader : null;
  let patch = {};
  let editGate = null;
  let newStageClaims = [];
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
    if (nextBody.length > MAX_READER_BODY) {
      throw new ReaderRuntimeError("READER_BODY_INVALID", "Work body is too long.", 400);
    }
    // Preserve unknown/future-safe Reader siblings; the normalizer owns known
    // fields, and the SQL authority independently preserves lifecycle fields.
    const nextReader = { ...existingReader, ...reader };
    // R222-READER-RESOURCE-STAGE: a reference this edit ADDS that is the owner's own work-file stage is claimed
    // here (server-owned `stageClaims`; the database consumes it with the write, migration 27). The edit
    // authority (mutate_reader_work_v1) accepts only clean references, so a stage still being checked is
    // 409 READER_WORK_FILE_PENDING: the client saves again once its status reads clear.
    const previousIds = new Set((Array.isArray(existingReader?.resourceIds) ? existingReader.resourceIds : []).map((id) => String(id).toLowerCase()));
    const addedIds = (Array.isArray(nextReader.resourceIds) ? nextReader.resourceIds : []).map(String).filter((id) => !previousIds.has(id.toLowerCase()));
    const claims = await resolveReaderWorkFileClaims({ verseId: context.verseId, userId: context.userId },
      { resourceIds: addedIds, allowPending: false });
    if (!claims.ok) throw new ReaderRuntimeError(claims.code, claims.error, claims.httpStatus || 409, claims.details || null);
    if (claims.stageIds.length) {
      const prior = Array.isArray(existingReader?.stageClaims) ? existingReader.stageClaims.map(String) : [];
      nextReader.stageClaims = [...new Set([...prior, ...claims.stageIds])];
      newStageClaims = claims.stageIds;
    }
    patch = { body: nextBody, visibility, reader: nextReader };
    // ── The publication gate, for an edit ──
    // The generic create path and this typed edit screen the merged body and
    // public recipe prose before either is written; a held
    // edit is hidden by the trigger in the same transaction as the write.
    editGate = await screenPostEdit({
      previous: { text: existing.text_content, media: existing.media, metadata: existing.metadata },
      next: { text: nextBody, media: existing.media, metadata: { ...existing.metadata, reader: nextReader } },
      postId: existing.id,
      surface: "reader_work_edit",
      ownerUserId: existing.user_id ?? null,
    });
    if (editGate.decision === EDIT_DECISIONS.REFUSED) {
      throw new ReaderRuntimeError("content_refused", editGate.safeReason, 422);
    }
  }
  // The fingerprint names the author's change only. The gate block is derived
  // from it on the server (and carries its own timestamp), so a retry of the
  // same change still replays instead of reading as a different request.
  const payloadFingerprint = fingerprint({
    verseId: context.verseId,
    workId: Number(workId),
    actorUserId: context.userId,
    operation,
    expectedUpdatedAt: normalized.expectedUpdatedAt,
    patch,
  });
  const rpcPatch = editGate && editGate.decision !== EDIT_DECISIONS.UNCHANGED
    ? { ...patch, moderationGate: editGate.moderationGate || null }
    : patch;
  const { data, error } = await supabase.rpc("mutate_reader_work_v1", {
    p_verse_id: context.verseId,
    p_work_id: Number(workId),
    p_actor_user_id: context.userId,
    p_expected_updated_at: normalized.expectedUpdatedAt,
    p_idempotency_key: normalized.idempotencyKey,
    p_fingerprint: payloadFingerprint,
    p_operation: operation,
    p_patch: rpcPatch,
  });
  if (error) {
    // Migration 27 refused a claimed stage (another work consumed it, or it was discarded meanwhile): nothing
    // was written. A same-key edit never reaches this (the RPC serialises it and replays first).
    const stageRefusal = readerWorkFileStageError(error);
    if (stageRefusal) throw new ReaderRuntimeError(stageRefusal.code, stageRefusal.error, stageRefusal.httpStatus, stageRefusal.details || null);
    throw error;
  }
  const semantic = mapMutationOutcome(Array.isArray(data) ? data[0] : data);
  if (newStageClaims.length && !semantic.replayed) {
    void noteReaderWorkFilesPublished({ verseId: context.verseId, userId: context.userId }, { resourceIds: newStageClaims, workId: existing.id });
  }
  const accepted = isObject(semantic.result) ? semantic.result : {};
  const acceptedReader = isObject(accepted.reader) ? accepted.reader : existingReader;
  // Track A / A2c — a work written privately and made visible later publishes
  // NOW, not when its row was created. Write-once, so an edit or a second
  // flip records nothing; a work that was already visible was already counted.
  void notePostPublication({
    verseId: context.verseId,
    postId: workId,
    userId,
    metadata: { ...(existing.metadata || {}), reader: acceptedReader },
    visibility: accepted.visibility || existing.visibility,
    recipeKey: "reader",
    recipeInstanceId: context.instance?.id || null,
    publishedAt: new Date().toISOString(),
  });
  const curator = await loadStableCurator(context);
  const work = projectReaderWork({
    ...existing,
    text_content: accepted.body ?? existing.text_content,
    visibility: accepted.visibility ?? existing.visibility,
    metadata: { ...(isObject(existing.metadata) ? existing.metadata : {}), reader: acceptedReader },
    updated_at: accepted.updatedAt ?? semantic.currentUpdatedAt ?? existing.updated_at,
  }, curator);
  // Replay can follow a lost held response (unchanged content now), or a human
  // clear. Read current state in both cases; a persisted gate is not a decision.
  const review = !semantic.replayed && editGate?.review
    ? editGate.review : await getRecipePublicationReview(workId);
  return { ...semantic, work, ...(review ? { review } : {}) };
}

export async function deleteReaderWork({ verseId, userId, workId, expectedUpdatedAt }) {
  const context = await resolveReaderRuntimeAuthority({ verseId, userId, requireOwner: true });
  const expected = String(expectedUpdatedAt || "");
  if (!Number.isFinite(new Date(expected).getTime())) {
    throw new ReaderRuntimeError("READER_STALE_COORDINATE_INVALID", "A valid work revision is required.", 400);
  }
  const existing = await fetchReaderWorkRow({ context, workId, includeArchivedOwner: true, forMutation: true });
  if (String(existing.updated_at || "") !== expected) {
    throw new ReaderRuntimeError("READER_STALE_WRITE", "This work changed elsewhere. Refresh before deleting it.", 409, {
      currentUpdatedAt: existing.updated_at || null,
    });
  }

  const { data, error } = await supabase
    .from("rora_posts")
    .delete()
    .eq("id", Number(existing.id))
    .eq("verse_id", String(context.verseId))
    .eq("updated_at", expected)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new ReaderRuntimeError("READER_STALE_WRITE", "This work changed elsewhere. Refresh before deleting it.", 409);
  }

  const cleanup = await Promise.allSettled([
    supabase.from("saved_content").delete()
      .eq("content_type", "reader_work")
      .eq("source_verse_key", `verse:${context.verseId}`)
      .eq("content_id", String(existing.id)),
    supabase.from("verse_chat_presence").delete()
      .eq("verse_type", `reader:${context.verseId}`)
      .eq("channel_key", readerPresenceKey(existing.id)),
  ]);
  if (cleanup.some((entry) => entry.status === "rejected" || entry.value?.error)) {
    logger.warn({ verseId: context.verseId, workId: existing.id }, "Reader work deleted with deferred secondary cleanup");
  }
  await recordVerseAuditEvent({
    verseId: context.verseId,
    actorUserId: context.userId,
    eventType: "reader.work_deleted",
    entityType: "reader_work",
    entityId: String(existing.id),
    summary: "Reader work permanently deleted by the Verse owner",
    metadata: { was_archived: Boolean(projectReaderMetadata(existing.metadata)?.archivedAt) },
  });
  return { deleted: true, workId: String(existing.id) };
}
