import { engagementForPosts } from "../../roraArch/services/postEngagement.js";
import { contentPolicyCapabilities } from '../contentPolicy/contentPolicyProjection.js';
import { canShareRecipeVerse, recipeWorkShareMap, recipeWorkShareProjection } from './recipeShareCapabilities.js';
import { withPostMutationCounts } from "../../roraArch/services/postMutationCounts.js";
import { projectMediaUrl } from "../../mediaArch/mediaProjection.js";
import { toRosterMediaDescriptor, PROFILE_MEDIA_RENDITIONS } from "../channelHub/profile/profileMedia.js";
import { filterRecipePublicationRows, getRecipePublicationReview } from "./recipePublicationRead.js";
import { assertNativeDiscussionNotMuted, createNativeDiscussionRow, readNativeDiscussionMute } from "./discussionOperation.js";
import { discussionReplyPreview, readDiscussionReplies } from "./nativeDiscussionReplies.js";
import { assertRecipeCompatibility } from "../shared/recipeCompatibilityGate.js";
// Showcase Wall canonical runtime boundary (gallery_showcase.showcase_wall).
//
// This module is the ONE server authority for Showcase Works. It owns:
//
//   · publication/management authority — rederived per request from the Verse
//     owner record, never from a browser role label, a Resource-manager boolean,
//     `canManageResources`, or the author of a Work;
//   · the dedicated read model — a recipe query over `rora_posts` with an exact
//     Verse + Showcase-Work predicate, viewer-scoped visibility, cursor
//     pagination, whole-Verse counts/facets, and NO social-feed side effects
//     (no impressions, no feature backfill, no taste/recommendation writes);
//   · typed mutations — create/edit/feature with CAS, idempotency, atomic
//     zero-or-one Featured, and byte-preserved visibility;
//   · main Work media — Resource Core owned, resolved through a gate that
//     enforces the WORK's visibility rather than the Resource's membership;
//   · wall + artist identity — the Verse owner's Verse-scoped subaccount and the
//     canonical Config Core identity, never the author of the first/Featured Work;
//   · a real public (unauthenticated) projection for public content only.
//
// It deliberately does not reuse Resource-manager roles as publication
// authority, and never accepts an actor, role, capability, recipe identity or
// Resource visibility claim from the request body.

import { GATE_OUTCOMES, gateBlockFor, screenForPublication } from "../../moderationArch/moderation/publicationGate.js";
import { recordVersePostOutcome } from "../services/versePostOutcomeLog.js";
import { publicationReviewForHeldBlock } from "../../moderationArch/moderation/publicationReview.js";
import { EDIT_DECISIONS, screenPostEdit } from "../../moderationArch/moderation/publicationEditGate.js";
import { verseTextPolicy } from "../../moderationArch/textSafety/textPolicy.js";
import crypto from "node:crypto";

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { latestAdmissions } from "../../roraArch/models/mediaAdmissionModel.js";
import { ownerAdmissionView } from "../../shared/mediaAdmission.js";
import * as verseModel from "../verseModel.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import { recordVerseAuditEvent } from "../services/auditService.js";
import { resolveShowcaseLayoutSelection } from "../showcase/layoutSelection.js";
import { designStudioService } from "../designStudio/designStudioService.js";
import * as verseResourceModel from "../resources/verseResourceModel.js";
import {
  SHOWCASE_WORK_IMAGE_AUTHORITY,
  SHOWCASE_WORK_IMAGE_RENDITION,
  commitProfileImageResourceChange,
  createProfileImageResource,
  describeDelegatedImages,
  discardProfileImageResource,
  readProfileImageIntake,
  resolveDelegatedImageAccess,
  resolveDelegatedImageTarget,
  validateProfileImageResources,
} from "../resources/verseResourceService.js";
import { memberWorkImagePath } from "./showcaseWorkImagePath.js";
import { evaluateSelfVersePostVisibility } from "../shared/selfVerseVisibilityPolicy.js";
// VERSE-B6 owner Q4 (option B): the public wall follows B5's anonymous-author
// rule, and Share hands out Rora's canonical /s link (U9).
import { ANONYMOUS_AUTHOR_NAME, loadVerseCard } from "../../roraArch/services/verseEngagementService.js";
import { readOperationResult, requestOperation } from "../../roraArch/reliability/operationIdentity.js";
import { verseDisplayName } from "../../roraArch/contracts/verseDisplayName.js";
import { publicSiteOrigin } from "../../shareArch/publicOrigin.js";
import { SHARE_TYPES, buildSlug } from "../../shareArch/shareTypes.js";
// Shared, canonical primitives — the Showcase discussion adapter reuses these
// rather than growing a second moderation or block-list policy of its own.
import { filterComments, moderateSharedContent } from "../../moderationArch/moderationHooks.js";
import { getBidirectionalBlockedIds } from "../../roraArch/models/blockModel.js";
import { mutateOwnedComment } from "../../shared/commentMutationModel.js";
import {
  SHOWCASE_FEED_V2,
  SHOWCASE_FIELD_KEYS,
  SHOWCASE_RECIPE_KEY,
  isShowcaseManifest,
  isShowcaseRecipeInstance,
  normalizeShowcaseMetadata,
  projectShowcaseMetadata,
  resolveShowcaseResourceIds,
} from "./showcaseMetadata.js";
import { CREATE_OPERATION_SIGNAL } from "./readerCreateReplay.js";

export { SHOWCASE_WORK_IMAGE_AUTHORITY, SHOWCASE_WORK_IMAGE_RENDITION };

const PAGE_MIN = 6;
const PAGE_MAX = 48;
const DEFAULT_PAGE = 24;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const WORK_COLUMNS =
  "id, user_id, verse_id, verse_subaccount_id, text_content, media, hashtags, visibility, metadata, created_at, updated_at, view_count";

// The exact canonical predicate for "this post is a Showcase Work". Anything
// that does not satisfy it is a generic Verse post: it never enters a Showcase
// read, and it can never be reached through a Showcase mutation.
const WORK_PREDICATE = Object.freeze({ showcase: { kind: "work" } });

// Client-supplied visibility vocabulary, normalized to the values already
// stored on live Showcase rows. `members` and `followers` are the same tier;
// `private` and `owner_only` are the same tier.
const VISIBILITY_INPUT = Object.freeze({
  public: "public",
  members: "followers",
  followers: "followers",
  private: "private",
  owner_only: "private",
});

// Fields an owner may send on a Work write. Server-owned lifecycle coordinates
// (`kind`, `featured`, `publishedAt`) are deliberately absent: featuring is its
// own typed operation and publication history is never client-writable.
const EDITABLE_WORK_FIELDS = new Set([
  "title", "statement", "medium", "year", "series", "credits", "displayOrder",
  "client", "location", "dimensions", "processNote", "resourceIds", "coverResourceId",
]);

const CREATE_BODY_KEYS = new Set(["idempotencyKey", "visibility", "featured", "showcase"]);
const MUTATION_BODY_KEYS = Object.freeze({
  edit: new Set(["expectedUpdatedAt", "idempotencyKey", "changes"]),
  feature: new Set(["expectedUpdatedAt", "idempotencyKey", "featured"]),
});

export const SHOWCASE_SETUP_KEYS = Object.freeze([
  "add-wall-statement", "publish-first-work", "add-work-details",
  "feature-first-work", "add-first-material", "create-first-series", "share-showcase",
]);

export class ShowcaseRuntimeError extends Error {
  constructor(code, message, httpStatus = 400, details = null) {
    super(message);
    this.name = "ShowcaseRuntimeError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requirePositiveId(value, code = "SHOWCASE_CONTEXT_INVALID") {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ShowcaseRuntimeError(code, "Invalid Showcase coordinate.", 400);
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

function validateExactKeys(value, allowed, code = "SHOWCASE_MUTATION_INVALID") {
  if (!isObject(value)) throw new ShowcaseRuntimeError(code, "Invalid Showcase request body.", 400);
  const unknown = Object.keys(value).filter((key) => !allowed.has(key));
  if (unknown.length) {
    throw new ShowcaseRuntimeError(code, "Showcase request contains unsupported fields.", 400, {
      fields: unknown.slice(0, 12),
    });
  }
}

function normalizeVisibility(value, fallback = "public") {
  if (value == null) return fallback;
  const normalized = VISIBILITY_INPUT[String(value).trim().toLowerCase()];
  if (!normalized) {
    throw new ShowcaseRuntimeError("SHOWCASE_VISIBILITY_INVALID", "Invalid work visibility.", 400);
  }
  return normalized;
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

function encodeCursor(value) {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

export function decodeShowcaseCursor(raw, binding) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(raw), "base64url").toString("utf8"));
    const id = requirePositiveId(parsed.id, "SHOWCASE_CURSOR_INVALID");
    if (Number(parsed.verseId) !== Number(binding.verseId)
        || String(parsed.viewerScope) !== String(binding.viewerScope)
        || String(parsed.series ?? "") !== String(binding.series ?? "")) {
      throw new Error("binding mismatch");
    }
    const phase = parsed.phase == null ? "regular" : String(parsed.phase);
    if (!new Set(["featured", "regular"]).has(phase)) throw new Error("phase mismatch");
    // Keep the server timestamp text EXACTLY. PostgreSQL returns microseconds
    // that Date#toISOString truncates, which would break the tie predicate.
    if (!Number.isFinite(new Date(parsed.createdAt).getTime())) throw new Error("timestamp");
    return { id, createdAt: String(parsed.createdAt), phase };
  } catch {
    throw new ShowcaseRuntimeError("SHOWCASE_CURSOR_INVALID", "Invalid Showcase cursor.", 400);
  }
}

// ── Authority ────────────────────────────────────────────────────────────────

function assertShowcaseVerse(verse, instance) {
  const manifest = verse?.compiled_payload?.manifest || null;
  return Boolean(
    verse
    && verse.is_predefined !== true
    && isShowcaseManifest(manifest)
    && instance
    && instance.status === "active"
    && isShowcaseRecipeInstance(instance),
  );
}

/**
 * The authenticated Showcase context.
 *
 * `requireOwner` is the publication/management gate. Showcase is a curated
 * gallery, not an open posting wall: ordinary active membership grants reading
 * according to Work visibility and nothing else. The repository has no canonical
 * server-owned delegation primitive that expresses "may curate this Showcase"
 * (Resource-manager roles are Resource Core authority and explicitly not
 * publication authority), so owner-only is the accepted MVP boundary rather than
 * an approximation of delegation.
 */
export async function resolveShowcaseRuntimeAuthority({ verseId, userId, requireOwner = false }) {
  const numericVerseId = requirePositiveId(verseId);
  const numericUserId = requirePositiveId(userId);
  const [verse, membership, instance] = await Promise.all([
    verseModel.fetchVerseById(numericVerseId),
    verseModel.fetchActiveMembership(numericVerseId, numericUserId),
    getActiveRecipeInstanceForVerse(numericVerseId),
  ]);
  if (!assertShowcaseVerse(verse, instance)) {
    throw new ShowcaseRuntimeError("SHOWCASE_NOT_FOUND", "Showcase not found.", 404);
  }
  if (!membership || Number(membership.user_id) !== numericUserId
      || Number(membership.verse_id) !== numericVerseId
      || String(membership.status || "").toLowerCase() !== "active") {
    throw new ShowcaseRuntimeError("SHOWCASE_NOT_FOUND", "Showcase not found.", 404);
  }
  if (!membership.subaccount_id) {
    throw new ShowcaseRuntimeError("SHOWCASE_IDENTITY_UNAVAILABLE", "Showcase identity is unavailable.", 503);
  }
  const { data: actorSubaccount, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, profiledata, deactivated_at, purged_at")
    .eq("id", membership.subaccount_id)
    .eq("user_id", numericUserId)
    .eq("verse_id", numericVerseId)
    .maybeSingle();
  if (error) throw error;
  if (!actorSubaccount || actorSubaccount.deactivated_at || actorSubaccount.purged_at) {
    throw new ShowcaseRuntimeError("SHOWCASE_IDENTITY_UNAVAILABLE", "Showcase identity is unavailable.", 503);
  }
  const isOwner = Number(verse.owner_user_id) === numericUserId;
  if (requireOwner && !isOwner) {
    throw new ShowcaseRuntimeError(
      "SHOWCASE_PUBLICATION_FORBIDDEN",
      "Only the Showcase owner can publish or curate works.",
      403,
    );
  }
  assertRecipeCompatibility(verse.compiled_payload);
  return {
    verseId: numericVerseId,
    userId: numericUserId,
    verse,
    membership,
    actorSubaccount,
    instance,
    isOwner,
    isAnonymous: false,
    viewerScope: isOwner ? "owner" : "member",
  };
}

/**
 * The anonymous public Showcase context, resolved by Verse slug.
 *
 * No membership and NO subaccount is created or required: a public wall must be
 * readable without manufacturing a Verse seat merely to look at public work.
 * Only a Verse whose own visibility is public exposes a public projection; an
 * invite-only or private Verse is indistinguishable from a missing one.
 */
export async function resolvePublicShowcaseContext({ slug }) {
  const normalized = String(slug || "").trim().toLowerCase();
  if (!normalized || normalized.length > 120) {
    throw new ShowcaseRuntimeError("SHOWCASE_NOT_FOUND", "Showcase not found.", 404);
  }
  // fetchVerseBySlug projects only the id, so the full row is read by id — the
  // slug is a routing key, never the authority record.
  const located = await verseModel.fetchVerseBySlug(normalized);
  if (!located?.verse_id) throw new ShowcaseRuntimeError("SHOWCASE_NOT_FOUND", "Showcase not found.", 404);
  const verse = await verseModel.fetchVerseById(located.verse_id);
  if (!verse) throw new ShowcaseRuntimeError("SHOWCASE_NOT_FOUND", "Showcase not found.", 404);
  const instance = await getActiveRecipeInstanceForVerse(verse.verse_id);
  if (!assertShowcaseVerse(verse, instance)) {
    throw new ShowcaseRuntimeError("SHOWCASE_NOT_FOUND", "Showcase not found.", 404);
  }
  if (!isPubliclyVisibleVerse(verse)) {
    throw new ShowcaseRuntimeError("SHOWCASE_NOT_FOUND", "Showcase not found.", 404);
  }
  return {
    verseId: Number(verse.verse_id),
    userId: null,
    verse,
    membership: null,
    actorSubaccount: null,
    instance,
    isOwner: false,
    isAnonymous: true,
    viewerScope: "public",
  };
}

export function isPubliclyVisibleVerse(verse) {
  const visibility = String(verse?.visibility || "").trim().toLowerCase();
  // A Verse with no explicit visibility column value predates the field; treat
  // the absence as NOT public so a public projection is always an opt-in fact.
  return visibility === "public";
}

// ── Identity ─────────────────────────────────────────────────────────────────

function normalizeLink(entry) {
  if (!isObject(entry)) return null;
  const url = String(entry.url ?? "").trim();
  if (!/^https?:\/\//i.test(url) || url.length > 300) return null;
  return { label: String(entry.label ?? "").trim().slice(0, 48), url: url.slice(0, 300) };
}

/**
 * The safe viewer projection of the Verse owner's Verse-scoped identity.
 *
 * It is an allowlist, not a redaction: an auth id, email, storage path, signed
 * URL, moderation reason or any other private profile field structurally cannot
 * travel through it. A Resource-backed avatar stays an opaque descriptor and is
 * withheld entirely from anonymous viewers, because profile media is member
 * visibility — a public visitor gets the initial-letter fallback instead.
 */
function projectArtist(subaccount, fallbackName, { anonymous = false, verseId = null } = {}) {
  const profile = parseProfileDocument(subaccount?.profiledata);
  const displayName = String(profile.displayName || profile.name || profile.username || fallbackName || "Artist")
    .trim().slice(0, 200) || "Artist";
  const avatar = anonymous && isObject(profile.pfp) ? null
    : toRosterMediaDescriptor(profile.pfp, { verseId, rendition: PROFILE_MEDIA_RENDITIONS.AVATAR });
  return {
    subaccountId: subaccount?.id ? String(subaccount.id) : null,
    displayName,
    avatar,
    bio: String(profile.bio || "").trim().slice(0, 400) || null,
    links: Array.isArray(profile.links)
      ? profile.links.map(normalizeLink).filter(Boolean).slice(0, 5)
      : [],
  };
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

function findShowcaseFeature(compiledPayload) {
  const collections = [
    compiledPayload?.features,
    compiledPayload?.routes?.feed?.features,
    compiledPayload?.routes?.home?.features,
  ];
  for (const collection of collections) {
    const features = Array.isArray(collection) ? collection : Object.values(collection || {});
    const found = features.find((entry) => entry?.type === "showcaseWall");
    if (found) return found;
  }
  return null;
}

/**
 * The wall's durable identity.
 *
 * ONE canonical owner: `verses.builder_config` through Config Core, compiled
 * into the `showcaseWall` feature the renderer already consumes. `showcase.title`
 * is the wall display name and `tagline`/`description` is the wall statement —
 * exactly the split Reader uses for its archive. No second Showcase identity
 * store exists, and the previously dormant `builder_config.showcase` allowlist
 * entry is now genuinely consumed rather than an apparent no-op authority.
 */
export function projectWallIdentity(verse) {
  const feature = findShowcaseFeature(verse?.compiled_payload) || {};
  const ui = isObject(feature?.props?.ui) ? feature.props.ui : {};
  const verseTitle = String(verse?.compiled_payload?.name || "Showcase Wall").slice(0, 200);
  return {
    verseTitle,
    title: String(ui.wallDisplayName || ui.title || verseTitle).slice(0, 200),
    statement: String(ui.subtitle || "").slice(0, 1200),
    recipeLabel: String(ui.recipeLabel || "Showcase Wall").slice(0, 120),
    surfaceLabel: String(ui.surfaceLabel || "The Wall").slice(0, 120),
    materialsLabel: String(ui.materialsLabel || "Materials").slice(0, 120),
  };
}

// ── Read model ───────────────────────────────────────────────────────────────

function visibilitiesFor(scope) {
  if (scope === "owner") return ["public", "followers", "members", "private", "owner_only"];
  if (scope === "member") return ["public", "followers", "members"];
  return ["public"];
}

function baseWorksQuery(context, { series, featured, fetchLimit, decoded }) {
  let query = supabase
    .from("rora_posts")
    .select(WORK_COLUMNS)
    .eq("verse_id", String(context.verseId))
    .contains("metadata", WORK_PREDICATE)
    .in("visibility", visibilitiesFor(context.viewerScope))
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(fetchLimit);
  query = query.eq("metadata->showcase->>featured", featured ? "true" : "false");
  if (series) query = query.eq("metadata->showcase->>series", series);
  if (decoded) {
    query = query.or(`created_at.lt.${decoded.createdAt},and(created_at.eq.${decoded.createdAt},id.lt.${decoded.id})`);
  }
  return query;
}

/**
 * Whole-Verse wall aggregate: work count, Featured identity, Series facets.
 *
 * This is a read-only SQL aggregate precisely so counts and facets describe the
 * whole wall rather than the first loaded page. When the function is not present
 * (a database that has not taken the closure SQL yet) the caller degrades to a
 * page-scoped count that is explicitly labelled as such, never to a silent lie.
 */
async function loadWallSummary(context) {
  const { data, error } = await supabase.rpc("showcase_wall_summary_v1", {
    p_verse_id: context.verseId,
    p_viewer_scope: context.viewerScope,
  });
  if (error) {
    logger.warn(
      { err: error, verseId: context.verseId, where: "loadWallSummary" },
      "Showcase wall summary unavailable; falling back to loaded-page counts",
    );
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  const series = Array.isArray(row.series) ? row.series : [];
  return {
    countKind: "exact",
    workCount: Number(row.work_count) || 0,
    featuredWorkId: row.featured_work_id == null ? null : String(row.featured_work_id),
    featuredOverflow: Number(row.featured_overflow) || 0,
    series: series
      .map((entry) => ({ series: String(entry?.series || ""), count: Number(entry?.count) || 0 }))
      .filter((entry) => entry.series),
  };
}

/**
 * Batch-resolve the main image for a page of Works.
 *
 * ONE Resource read for the whole page — never a per-card database round trip
 * and never a per-card signed URL. The returned descriptor carries a gate path,
 * intrinsic pixel size and nothing else; bytes are only minted when the gate is
 * called and re-proves the Work's visibility at that moment.
 */
async function loadWorkImages(context, rows) {
  const wanted = new Map();
  for (const row of rows) {
    const showcase = isObject(row?.metadata?.showcase) ? row.metadata.showcase : null;
    const resourceId = String(showcase?.coverResourceId || "").trim().toLowerCase();
    if (UUID_RE.test(resourceId)) wanted.set(String(row.id), resourceId);
  }
  if (!wanted.size) return new Map();
  const described = await describeDelegatedImages({
    verseId: context.verseId,
    resourceIds: [...wanted.values()],
    authority: SHOWCASE_WORK_IMAGE_AUTHORITY,
  });
  const out = new Map();
  for (const [workId, resourceId] of wanted.entries()) {
    const info = described.get(resourceId);
    out.set(workId, info || null);
  }
  // VERSE-B6S2 (LG-S-work-held-01, W-1): a work's own AUTHOR is told why its
  // picture isn't shown while the image waits for review or was refused, with
  // the same owner view uploads use (C6-S2-RES-PENDING): state, since, review
  // stage and a reason code (never a child-safety one). Nobody else learns
  // anything new: they keep "media_unavailable". A failed admission read adds
  // nothing, so it can never read as "not held".
  const authored = rows.filter((row) => out.has(String(row.id)) && out.get(String(row.id)) == null
    && context.userId != null && Number(row.user_id) === Number(context.userId));
  if (authored.length) {
    try {
      const admissions = await latestAdmissions("verse_resource", authored.map((row) => wanted.get(String(row.id))));
      for (const row of authored) {
        const view = ownerAdmissionView(admissions.get(wanted.get(String(row.id))));
        if (view && view.admission.state !== "released") out.set(String(row.id), { held: view });
      }
    } catch (err) {
      logger.warn({ err, verseId: context.verseId }, "showcase work images: admission state unavailable");
    }
  }
  return out;
}

function legacyMediaUrl(row) {
  const media = Array.isArray(row?.media) ? row.media : [];
  for (const entry of media) {
    const url = String(entry?.url || entry?.src || "").trim();
    if (url) return url;
  }
  return "";
}

/**
 * The Work's main image descriptor.
 *
 * Three exact shapes, and no fourth:
 *
 *   · `resource`        — canonical Resource-owned media. Carries a gate path,
 *                         never a bucket, object key, public URL or token.
 *   · `legacy_public`   — a historical world-readable object on a PUBLIC Work.
 *                         Bounded compatibility until backfill; the bytes were
 *                         already public, so nothing new is disclosed.
 *   · `unavailable`     — everything else. A historical public object attached
 *                         to a Members/Private Work fails CLOSED here: the known
 *                         URL is never projected, which is the whole point.
 *                         `reason: "media_held"` with `_moderation` only for the
 *                         work's own author while its image is held (W-1).
 */
function projectWorkImage(context, row, imageInfo) {
  const showcase = isObject(row?.metadata?.showcase) ? row.metadata.showcase : null;
  const resourceId = String(showcase?.coverResourceId || "").trim().toLowerCase();
  if (UUID_RE.test(resourceId)) {
    if (imageInfo?.held) return { kind: "unavailable", reason: "media_held", _moderation: imageInfo.held };
    if (!imageInfo) return { kind: "unavailable", reason: "media_unavailable" };
    return {
      kind: "resource",
      resourceId,
      renditionKey: SHOWCASE_WORK_IMAGE_RENDITION,
      src: showcaseImageGatePath(context, row.id, resourceId),
      width: imageInfo.width ?? null,
      height: imageInfo.height ?? null,
      mimeType: imageInfo.mimeType || null,
    };
  }
  const legacy = legacyMediaUrl(row);
  if (!legacy) return { kind: "unavailable", reason: "no_media" };
  if (String(row.visibility || "").toLowerCase() === "public") {
    return { kind: "legacy_public", src: projectMediaUrl(legacy), width: null, height: null, mimeType: null };
  }
  return { kind: "unavailable", reason: "legacy_protected" };
}

function showcaseImageGatePath(context, workId, coverResourceId = null) {
  if (context.isAnonymous) {
    const slug = encodeURIComponent(String(context.verse?.slug || ""));
    return `/verses/showcase/public/${slug}/works/${encodeURIComponent(String(workId))}/image`;
  }
  // List 03 part 2: versioned by the cover Resource (showcaseWorkImagePath.js).
  return memberWorkImagePath(context.verseId, workId, coverResourceId);
}

export function projectShowcaseWork(context, row, artist, imageInfo, share = null, engagement = null) {
  const showcase = projectShowcaseMetadata(row?.metadata);
  if (!row || !showcase) return null;
  return {
    id: String(row.id),
    showcase,
    ...(row._moderation ? { _moderation: row._moderation } : {}),
    visibility: String(row.visibility || "public"),
    ...recipeWorkShareProjection(share),
    image: projectWorkImage(context, row, imageInfo),
    caption: String(row.text_content || "").slice(0, 1200),
    createdAt: row.created_at || null,
    // The canonical shared counter on the post row. Read-only here: it is only
    // ever moved by the shared `record_post_view` primitive.
    viewCount: engagement ? engagement.views.count : Math.max(0, Number(row.view_count) || 0),
    // 2.2.19k S1.1: stars (the existing like rows), comments, views and shares — the same numbers the feed shows.
    ...(engagement ? { engagement } : {}),
    // The CAS coordinate an owner must echo back on the next edit. Present for
    // every viewer because it is a revision marker, not a capability.
    updatedAt: row.updated_at || null,
    artist: artist ? { displayName: artist.displayName, avatar: artist.avatar, subaccountId: artist.subaccountId } : null,
  };
}

async function fetchWorkRow(context, workId, { forMutation = false } = {}) {
  const id = requirePositiveId(workId, "SHOWCASE_WORK_NOT_FOUND");
  const { data, error } = await supabase
    .from("rora_posts")
    .select(WORK_COLUMNS)
    .eq("id", id)
    // The Verse predicate shares the lookup, so a guessed cross-Verse work id is
    // indistinguishable from a missing one.
    .eq("verse_id", String(context.verseId))
    .contains("metadata", WORK_PREDICATE)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ShowcaseRuntimeError("SHOWCASE_WORK_NOT_FOUND", "Work not found.", 404);
  const decision = evaluateSelfVersePostVisibility(data, {
    userId: context.userId,
    ownerUserId: context.verse.owner_user_id,
    isActiveMember: context.viewerScope !== "public",
  });
  if (!decision.canView) {
    throw new ShowcaseRuntimeError("SHOWCASE_WORK_NOT_FOUND", "Work not found.", 404);
  }
  if (forMutation && context.isOwner) return data;
  const [visible] = await filterRecipePublicationRows([data], context.userId);
  if (!visible) throw new ShowcaseRuntimeError("SHOWCASE_WORK_NOT_FOUND", "Work not found.", 404);
  return visible;
}

/**
 * VERSE-B6 owner Q4 (option B): a signed-out visitor sees the artist under
 * B5's anonymous-author rule (C5-2.09). When the owner's Verse is anonymous to
 * an anonymous viewer (the same `loadVerseCard(verseId, null)` reading Main and
 * shared links use), the wall names the anonymous author (the owner's chosen
 * anonymous name, else the default) with no avatar, bio or links, because
 * those come from the owner's persona. If that reading fails, the wall fails
 * closed to the anonymous author.
 */
function projectAnonymousArtist(author) {
  const name = author?.kind === "anonymous" && String(author.displayName || "").trim()
    ? String(author.displayName).trim().slice(0, 200)
    : ANONYMOUS_AUTHOR_NAME;
  return { subaccountId: null, displayName: name, avatar: null, bio: null, links: [] };
}

async function loadArtist(context) {
  if (context.isAnonymous) {
    let card = null;
    try {
      card = await loadVerseCard(context.verseId, null);
    } catch (err) {
      logger.warn({ err, verseId: context.verseId, where: "showcase.public.artist" }, "Verse card unavailable; artist shown anonymously");
    }
    if (!card || card.anonymous || card.author?.kind !== "owner") return projectAnonymousArtist(card?.author);
  }
  const subaccount = await fetchOwnerSubaccount(context);
  return projectArtist(subaccount, context.verse.compiled_payload?.name, {
    anonymous: context.isAnonymous,
    verseId: context.verseId,
  });
}

/**
 * The recipe read model.
 *
 * Two bounded queries at most, a stable `featured → newest` ordering, an opaque
 * cursor bound to the viewer scope and series filter, and no writes of any kind:
 * opening a wall is a read. `displayOrder` remains a curatorial refinement the
 * surface applies to loaded Works; it is not the pagination key, because a JSON
 * numeric cannot be ordered deterministically in this query layer.
 */
export async function listShowcaseWorks(context, { series = null, limit, cursor } = {}) {
  const pageSize = Math.max(PAGE_MIN, Math.min(PAGE_MAX, Number(limit) || DEFAULT_PAGE));
  const seriesFilter = series == null || String(series).trim() === "" ? null : String(series).trim().slice(0, 120);
  const decoded = decodeShowcaseCursor(cursor, {
    verseId: context.verseId,
    viewerScope: context.viewerScope,
    series: seriesFilter,
  });
  let rows = [];
  let nextPhase = decoded?.phase || "featured";
  let hasMore = false;
  if (nextPhase === "featured") {
    const { data, error } = await baseWorksQuery(context, {
      series: seriesFilter, featured: true, fetchLimit: pageSize + 1, decoded,
    });
    if (error) throw error;
    const featuredRows = Array.isArray(data) ? data : [];
    if (featuredRows.length > pageSize) {
      rows = featuredRows;
      hasMore = true;
    } else {
      const remaining = pageSize - featuredRows.length;
      const { data: regular, error: regularError } = await baseWorksQuery(context, {
        series: seriesFilter, featured: false, fetchLimit: remaining + 1, decoded: null,
      });
      if (regularError) throw regularError;
      const regularRows = Array.isArray(regular) ? regular : [];
      rows = [...featuredRows, ...regularRows];
      nextPhase = "regular";
      hasMore = regularRows.length > remaining;
    }
  } else {
    const { data, error } = await baseWorksQuery(context, {
      series: seriesFilter, featured: false, fetchLimit: pageSize + 1, decoded,
    });
    if (error) throw error;
    rows = Array.isArray(data) ? data : [];
    hasMore = rows.length > pageSize;
  }

  // Consume the raw page before filtering so a fully held page still advances.
  const rawPage = rows.slice(0, pageSize);
  const visible = (await filterRecipePublicationRows(rawPage, context.userId)).filter((row) => evaluateSelfVersePostVisibility(row, {
    userId: context.userId,
    ownerUserId: context.verse.owner_user_id,
    isActiveMember: context.viewerScope !== "public",
  }).canView);
  const page = visible.slice(0, pageSize);
  const [artist, images] = await Promise.all([loadArtist(context), loadWorkImages(context, page)]);
  const [shares, engagement] = await Promise.all([recipeWorkShareMap(context, page), showcaseEngagement(context, page)]);
  const works = page.map((row) => projectShowcaseWork(context, row, artist, images.get(String(row.id)), shares.get(String(row.id)),
    engagement.get(String(row.id)) || null)).filter(Boolean);
  const last = rawPage[rawPage.length - 1];
  return {
    works,
    nextCursor: hasMore && last
      ? encodeCursor({
          verseId: context.verseId,
          viewerScope: context.viewerScope,
          series: seriesFilter,
          phase: nextPhase,
          createdAt: last.created_at,
          id: Number(last.id),
        })
      : null,
    meta: { loaded: works.length, pageSize, series: seriesFilter },
  };
}

export async function getShowcaseWork(context, workId) {
  const row = await fetchWorkRow(context, workId);
  const [artist, images] = await Promise.all([loadArtist(context), loadWorkImages(context, [row])]);
  const [shares, engagement] = await Promise.all([recipeWorkShareMap(context, [row]), showcaseEngagement(context, [row])]);
  return projectShowcaseWork(context, row, artist, images.get(String(row.id)), shares.get(String(row.id)),
    engagement.get(String(row.id)) || null);
}

/** 2.2.19k S1.1: engagement for a page of works, as this viewer (null on the signed-out public wall). */
async function showcaseEngagement(context, rows) {
  try {
    return await engagementForPosts({
      viewerId: context.isAnonymous ? null : context.userId,
      posts: rows,
      verseFor: () => context.verse,
      recipeKeyFor: () => SHOWCASE_RECIPE_KEY,
    });
  } catch {
    return new Map();
  }
}

// ── Setup truth ──────────────────────────────────────────────────────────────

const WORK_DETAIL_KEYS = ["statement", "medium", "year", "credits", "processNote", "client", "location", "dimensions"];

function showcaseWorkHasDetails(showcase) {
  if (!showcase || !String(showcase.title || "").trim()) return false;
  return WORK_DETAIL_KEYS.some((key) => String(showcase[key] || "").trim() !== "");
}

const SETUP_SCAN_PAGE = 50;
const SETUP_SCAN_MAX_PAGES = 20;

/**
 * VERSE-B6 SC-4 (the SR6-05 rule for Showcase): does ANY work on the wall
 * carry a title and a detail? Read from qualifying rows (a titled work, in
 * SQL), removed or quarantined works excluded per page (the wall's own
 * publication read), paged until found or the rows run out. An answer the
 * bound can't reach, or a read that fails, is `null` (not observed), never a
 * definite "not done".
 */
async function showcaseWorkDetailsExist(context) {
  try {
    for (let page = 0; page < SETUP_SCAN_MAX_PAGES; page += 1) {
      const from = page * SETUP_SCAN_PAGE;
      const { data, error } = await supabase
        .from("rora_posts")
        .select(WORK_COLUMNS)
        .eq("verse_id", String(context.verseId))
        .contains("metadata", WORK_PREDICATE)
        .ilike("metadata->showcase->>title", "_%")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, from + SETUP_SCAN_PAGE - 1);
      if (error) throw error;
      const rows = Array.isArray(data) ? data : [];
      if (!rows.length) return false;
      const readable = await filterRecipePublicationRows(rows, context.userId);
      if (readable.some((row) => showcaseWorkHasDetails(projectShowcaseMetadata(row.metadata)))) return true;
      if (rows.length < SETUP_SCAN_PAGE) return false;
    }
    return null;
  } catch (err) {
    logger.warn({ err, verseId: context.verseId, where: "showcase.setup.details" }, "Showcase work-details probe failed");
    return null;
  }
}

/**
 * Setup completion derived from canonical post-closure state.
 *
 * Every data-backed task reads the same authority the renderer reads. The only
 * acknowledgement task left is `share-showcase`, and it is persisted by the
 * share route AFTER the server has actually produced a canonical link — never
 * from an unrelated endpoint call and never from a click.
 */
// The Command Panel row each Showcase setup step opens (VERSE-B6 SC-1), the
// same ids the compiler catalog declares for newly compiled Verses. Rows the
// wall's own checklist resolves by key ignore it.
export const SHOWCASE_SETUP_TASK_COMMANDS = Object.freeze({
  "add-wall-statement": "showcase:edit-statement",
  "publish-first-work": "showcase:new-work",
  "add-work-details": "showcase:open-works",
  "feature-first-work": "showcase:open-works",
  "add-first-material": "showcase:add-material",
  "create-first-series": "showcase:new-work",
  "share-showcase": "showcase:share-wall",
});

export function deriveShowcaseSetup({ tasks, statement, summary, works, resources, persistedKeys, facts = null }) {
  const persisted = persistedKeys instanceof Set ? persistedKeys : new Set(persistedKeys || []);
  // VERSE-B6 SC-4: `facts.hasWorkDetails` (true, false or null = not observed)
  // is read from the whole wall; without it the loaded works answer, as before.
  const fact = (name, derived) => (facts && Object.prototype.hasOwnProperty.call(facts, name) ? facts[name] : derived);
  // Resource rows arrive as stored (`moderation_status`); the camelCase form is
  // accepted too. Reading only `moderationStatus` meant "Add a material" could
  // never complete from real rows (VERSE-B6 SC-2).
  const validResources = (resources || []).filter(
    (resource) => resource && resource.status === "active"
      && (resource.moderationStatus ?? resource.moderation_status) === "clean",
  );
  const done = {
    "add-wall-statement": Boolean(String(statement || "").trim()),
    "publish-first-work": (summary?.workCount ?? (works || []).length) > 0,
    "add-work-details": fact("hasWorkDetails", (works || []).some((work) => showcaseWorkHasDetails(work?.showcase))),
    "feature-first-work": Boolean(summary?.featuredWorkId)
      || (works || []).some((work) => work?.showcase?.featured === true),
    "add-first-material": validResources.length > 0,
    "create-first-series": (summary?.series?.length ?? 0) > 0
      || (works || []).some((work) => String(work?.showcase?.series || "").trim() !== ""),
    "share-showcase": persisted.has("share-showcase"),
  };
  return (Array.isArray(tasks) ? tasks : [])
    .filter((task) => SHOWCASE_SETUP_KEYS.includes(String(task?.key || "")))
    .map((task) => ({ ...task, commandId: SHOWCASE_SETUP_TASK_COMMANDS[task.key], done: done[task.key] === null ? null : done[task.key] === true }));
}

/**
 * Recipe-state `setup_progress` for a Showcase owner (VERSE-B6 SC-1): the same
 * reading the wall's own checklist shows, as `{ key, done, commandId }` rows.
 * Empty for anyone else.
 */
export async function showcaseSetupProgress({ verseId, userId }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId });
  if (!context.isOwner) return [];
  const tasks = Array.isArray(context.verse.compiled_payload?.manifest?.recipe?.firstRunTasks)
    ? context.verse.compiled_payload.manifest.recipe.firstRunTasks
    : [];
  if (!tasks.length) return [];
  const [summary, page, setupRows, resources, hasWorkDetails] = await Promise.all([
    loadWallSummary(context),
    listShowcaseWorks(context, { limit: PAGE_MIN }),
    verseModel.listVerseSetupTasksForUser({ verseId: context.verseId, userId: context.userId }).catch(() => []),
    verseResourceModel.listResourcesForVerse({
      verseId: context.verseId, statuses: ["active"], includeRemoved: false, limit: 100,
    }).catch((err) => {
      logger.warn({ err, verseId: context.verseId, where: "showcase.setup.resources" }, "Showcase material probe failed");
      return [];
    }),
    showcaseWorkDetailsExist(context),
  ]);
  const persistedKeys = new Set((setupRows || [])
    .filter((row) => row?.completed_at != null)
    .map((row) => String(row.task_key)));
  return deriveShowcaseSetup({
    tasks,
    statement: projectWallIdentity(context.verse).statement,
    summary,
    works: page.works,
    resources,
    persistedKeys,
    facts: { hasWorkDetails },
  }).map((task) => ({ key: task.key, done: task.done === null ? null : task.done === true, commandId: task.commandId }));
}

// ── Runtime projection ───────────────────────────────────────────────────────

const absoluteShareUrl = (path) => {
  const origin = publicSiteOrigin();
  return origin ? `${origin}${path}` : path;
};

// VERSE-B6 owner Q4 (option B, 21 Oct): Share hands out Rora's canonical link
// for the Verse (`/s/verse/<id>/<slug>`, U9: it opens the app or the website,
// with no signed-out content view), never the public wall's address. The wall
// stays reachable only by its direct address. `publiclyReadable` still says
// whether a non-member may read the target, so the surface never promises
// access the Verse does not grant; a share never grants access.
function shareTargets(context) {
  const slug = String(context.verse?.slug || "").trim().toLowerCase();
  const isPublic = isPubliclyVisibleVerse(context.verse);
  const path = `/s/${encodeURIComponent(SHARE_TYPES.VERSE)}/${encodeURIComponent(String(context.verseId))}/${buildSlug(verseDisplayName(context.verse))}`;
  return {
    slug: slug || null,
    path,
    url: absoluteShareUrl(path),
    publiclyReadable: isPublic,
  };
}

// VERSE-B6 E-PUBLIC-SHARE-01 (owner Q4 = B): the signed-out wall's Share hands
// out the same canonical Verse link members share. Absolute only: without a
// configured public origin there is no link to hand out, so it is null rather
// than a relative path. It names the Verse already shown; it grants nothing.
function publicWallShare(context) {
  const { url } = shareTargets(context);
  return { wallUrl: /^https?:\/\//i.test(String(url || "")) ? url : null };
}

async function loadShowcasePresentation(verseId) {
  try {
    return await designStudioService.runtimePresentation({ verseId });
  } catch (err) {
    // Appearance must fail closed without taking the canonical Showcase read
    // model down. Unbound and unavailable both mean "render polished literals".
    logger.warn({ err, verseId, where: "showcase.runtime.presentation" }, "Showcase presentation could not be projected");
    return null;
  }
}

export async function getShowcaseRuntimeProjection({ verseId, userId }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId });
  const canShare = await canShareRecipeVerse(context.verse);
  const identity = projectWallIdentity(context.verse);
  const [artist, summary, page, setupRows, presentation] = await Promise.all([
    loadArtist(context),
    loadWallSummary(context),
    listShowcaseWorks(context, { limit: PAGE_MIN }),
    context.isOwner
      ? verseModel.listVerseSetupTasksForUser({ verseId: context.verseId, userId: context.userId }).catch(() => [])
      : Promise.resolve([]),
    loadShowcasePresentation(context.verseId),
  ]);
  let resources = [];
  if (context.isOwner) {
    try {
      resources = await verseResourceModel.listResourcesForVerse({
        verseId: context.verseId, statuses: ["active"], includeRemoved: false, limit: 100,
      });
    } catch (err) {
      logger.warn({ err, verseId: context.verseId, where: "showcase.runtime.resources" }, "Showcase material probe failed");
    }
  }
  const tasks = Array.isArray(context.verse.compiled_payload?.manifest?.recipe?.firstRunTasks)
    ? context.verse.compiled_payload.manifest.recipe.firstRunTasks
    : [];
  const persistedKeys = new Set((setupRows || [])
    .filter((row) => row?.completed_at != null)
    .map((row) => String(row.task_key)));
  const hasWorkDetails = context.isOwner && tasks.length ? await showcaseWorkDetailsExist(context) : null;

  return {
    verseId: context.verseId,
    recipeInstanceId: String(context.instance.id),
    layoutKey: resolveShowcaseLayoutSelection({ instance: context.instance }),
    presentation,
    identity: { ...identity, artist },
    summary: summary || {
      countKind: "loaded",
      workCount: page.works.length,
      featuredWorkId: page.works.find((work) => work.showcase?.featured)?.id || null,
      featuredOverflow: 0,
      series: [],
    },
    // Server-issued capabilities. The surface renders actions from THIS and
    // never from a role label, a Resource-manager boolean or work authorship.
    capabilities: {
      ...contentPolicyCapabilities(context.verse, userId),
      canPublishWorks: context.isOwner,
      canEditWorks: context.isOwner,
      canFeatureWorks: context.isOwner,
      canEditWallIdentity: context.isOwner,
      canManageMaterials: context.isOwner,
      canCompleteSetup: context.isOwner,
      canShare,
    },
    viewer: {
      scope: context.viewerScope,
      subaccountId: context.actorSubaccount?.id ? String(context.actorSubaccount.id) : null,
    },
    share: canShare ? shareTargets(context) : null,
    // E-CREATE-RECOVERY-01: this backend honours create keys (SC-OP).
    operations: { ...CREATE_OPERATION_SIGNAL },
    setup: context.isOwner
      ? deriveShowcaseSetup({
          tasks,
          statement: identity.statement,
          summary,
          works: page.works,
          resources,
          persistedKeys,
          facts: { hasWorkDetails },
        })
      : [],
  };
}

// ── Media intake ─────────────────────────────────────────────────────────────

/**
 * Stage a Work image inside Resource Core.
 *
 * The bytes become a private, Verse-scoped Resource under the
 * `gallery_showcase.work` authority in `bindingStatus: "staged"`. Nothing about
 * the Work exists yet, so a composer that is abandoned leaves a staged Resource
 * the owner can discard, and a retried upload with the same key returns the SAME
 * Resource instead of a second copy of the bytes.
 */
export async function uploadShowcaseWorkImage({ verseId, userId, file, idempotencyKey }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId, requireOwner: true });
  if (!file) throw new ShowcaseRuntimeError("SHOWCASE_MEDIA_REQUIRED", "A work image is required.", 400);
  const result = await createProfileImageResource(
    { verseId: context.verseId, userId: context.userId },
    { slot: "main", file, idempotencyKey, authority: SHOWCASE_WORK_IMAGE_AUTHORITY },
  );
  if (!result.ok) {
    throw new ShowcaseRuntimeError(
      `SHOWCASE_MEDIA_${result.code || "FAILED"}`,
      result.error || "Could not store this work image.",
      result.httpStatus || 422,
    );
  }
  return {
    replayed: result.replayed === true,
    media: {
      resourceId: result.descriptor.resourceId,
      renditionKey: SHOWCASE_WORK_IMAGE_RENDITION,
    },
  };
}

/** Dispose a staged Work image that never became a Work. */
export async function discardShowcaseWorkImage({ verseId, userId, resourceId }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId, requireOwner: true });
  const result = await discardProfileImageResource(
    { verseId: context.verseId, userId: context.userId },
    String(resourceId || ""),
    undefined,
    { authority: SHOWCASE_WORK_IMAGE_AUTHORITY },
  );
  if (!result.ok) {
    throw new ShowcaseRuntimeError(
      `SHOWCASE_MEDIA_${result.code || "FAILED"}`,
      result.error || "That work image is unavailable.",
      result.httpStatus || 404,
    );
  }
  return { discarded: true, cleanupStatus: result.cleanupStatus };
}

/**
 * PS-FUNC-IOS-717: what became of one Work-image upload, by the client's
 * upload id (the idempotencyKey it sent). Read-only; owner only, like intake.
 * Contract: docs/reports/platform-sweep-2026-10/server/contracts/upload-status-contract.json.
 */
export async function readShowcaseWorkImageUpload({ verseId, userId, uploadId }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId, requireOwner: true });
  const result = await readProfileImageIntake(
    { verseId: context.verseId, userId: context.userId },
    { idempotencyKey: uploadId, authority: SHOWCASE_WORK_IMAGE_AUTHORITY },
  );
  if (!result.ok) {
    throw new ShowcaseRuntimeError(`SHOWCASE_MEDIA_${result.code || "FAILED"}`, result.error || "Upload status is unavailable.", result.httpStatus || 503);
  }
  const { ok: _ok, ...status } = result;
  return { uploadId: String(uploadId), ...status, ...(status.media ? { media: { resourceId: status.media.resourceId, renditionKey: SHOWCASE_WORK_IMAGE_RENDITION } } : {}) };
}

async function bindWorkImage(context, resourceId, previousResourceId) {
  const result = await commitProfileImageResourceChange(
    { verseId: context.verseId, userId: context.userId },
    {
      descriptor: resourceId
        ? { resourceId: String(resourceId), renditionKey: SHOWCASE_WORK_IMAGE_RENDITION }
        : null,
      previousResourceId: previousResourceId || null,
      slot: "main",
      authority: SHOWCASE_WORK_IMAGE_AUTHORITY,
    },
  );
  if (!result.ok) {
    // The Work row is already canonical at this point. Keep the successful save
    // visible and leave the Resource for a later lifecycle retry rather than
    // corrupting authoritative Work state.
    logger.warn(
      { verseId: context.verseId, code: result.code, where: "showcase.bindWorkImage" },
      "Showcase work image lifecycle could not be finalized",
    );
  }
}

/**
 * The Work media gate.
 *
 * The WORK's visibility is the authority, not the Resource's: a public Work
 * resolves for an anonymous visitor, and a Members/Private Work is refused with
 * the same 404 an absent Work produces, so a probe cannot distinguish "hidden"
 * from "missing". Only after that decision is a short-lived URL minted.
 */
export async function getShowcaseWorkImageAccess(context, workId) {
  const row = await fetchWorkRow(context, workId);
  if (row._moderation?.moderationState && row._moderation.moderationState !== "visible") {
    throw new ShowcaseRuntimeError("SHOWCASE_MEDIA_NOT_FOUND", "This work image is unavailable.", 404);
  }
  const showcase = isObject(row?.metadata?.showcase) ? row.metadata.showcase : null;
  const resourceId = String(showcase?.coverResourceId || "").trim().toLowerCase();
  if (!UUID_RE.test(resourceId)) {
    throw new ShowcaseRuntimeError("SHOWCASE_MEDIA_NOT_FOUND", "This work has no image.", 404);
  }
  const access = await resolveDelegatedImageAccess({
    verseId: context.verseId,
    resourceId,
    authority: SHOWCASE_WORK_IMAGE_AUTHORITY,
  });
  if (!access.ok) {
    throw new ShowcaseRuntimeError("SHOWCASE_MEDIA_NOT_FOUND", "This work image is unavailable.", 404);
  }
  return { access: access.access, intrinsics: access.intrinsics };
}

/**
 * The Work media gate, in its byte-serving form.
 *
 * Identical authority to `getShowcaseWorkImageAccess` and deliberately written
 * as the same three steps, because the WORK's visibility is what decides this
 * and it must be decided again on every byte request:
 *
 *   1. `fetchWorkRow` — the Verse predicate shares the lookup, so a guessed
 *      cross-Verse work id is indistinguishable from a missing one, and
 *      `evaluateSelfVersePostVisibility` refuses a Members/Private Work with the
 *      same 404 an absent Work produces;
 *   2. the Work must actually carry a cover Resource;
 *   3. the Resource must still be this Verse's, an image, under the Showcase
 *      authority, active and moderation-clean.
 *
 * Only then are the object's coordinates returned — and they go to the shared
 * streamer, never to the browser.
 */
export async function getShowcaseWorkImageTarget(context, workId) {
  const row = await fetchWorkRow(context, workId);
  if (row._moderation?.moderationState && row._moderation.moderationState !== "visible") {
    throw new ShowcaseRuntimeError("SHOWCASE_MEDIA_NOT_FOUND", "This work image is unavailable.", 404);
  }
  const showcase = isObject(row?.metadata?.showcase) ? row.metadata.showcase : null;
  const resourceId = String(showcase?.coverResourceId || "").trim().toLowerCase();
  if (!UUID_RE.test(resourceId)) {
    throw new ShowcaseRuntimeError("SHOWCASE_MEDIA_NOT_FOUND", "This work has no image.", 404);
  }
  const resolved = await resolveDelegatedImageTarget({
    verseId: context.verseId,
    resourceId,
    authority: SHOWCASE_WORK_IMAGE_AUTHORITY,
  });
  if (!resolved.ok) {
    throw new ShowcaseRuntimeError("SHOWCASE_MEDIA_NOT_FOUND", "This work image is unavailable.", 404);
  }
  return { target: resolved.target, intrinsics: resolved.intrinsics, resourceId };
}

// ── Mutations ────────────────────────────────────────────────────────────────

function normalizeWorkFields(raw, existingShowcase, mode) {
  validateExactKeys(raw, EDITABLE_WORK_FIELDS, "SHOWCASE_FIELDS_INVALID");
  const { showcase, errors } = normalizeShowcaseMetadata(
    { kind: "work", ...raw },
    { mode, existingShowcase },
  );
  if (errors.length) {
    throw new ShowcaseRuntimeError("SHOWCASE_METADATA_INVALID", errors.join("; "), 400);
  }
  return showcase;
}

async function requireResolvableResources(context, showcase) {
  const resolved = await resolveShowcaseResourceIds(
    { verseId: context.verseId, resourceIds: showcase.resourceIds, coverResourceId: showcase.coverResourceId },
    { listResourcesForVerse: verseResourceModel.listResourcesForVerse },
  );
  // Silent dropping is what made a "saved" work quietly lose its attachments.
  // A reference that cannot be resolved is now a typed rejection.
  if (resolved.droppedResourceIds.length || resolved.coverDropped) {
    throw new ShowcaseRuntimeError(
      "SHOWCASE_RESOURCE_INVALID",
      "Every attached material must be active, moderation-clean, and belong to this Verse.",
      400,
      { dropped: resolved.droppedResourceIds.slice(0, 12) },
    );
  }
  return resolved;
}

/**
 * Publish a Work.
 *
 * VERSE-B6 SC-OP: a keyed create is one B5 operation (kind `main_post`). The
 * live `record_client_operation` trigger writes its receipt in the inserting
 * transaction under (user, kind, key), so overlapping submissions of one key
 * can't both commit; the loser answers with the winner. (Before B6 the only
 * record was `metadata.showcaseIntake`, read before the insert, which two
 * overlapping requests could both pass; it is still written and still read,
 * for works the deployed API created.) The key never grants authority.
 */
export async function createShowcaseWork({ verseId, userId, body }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId, requireOwner: true });
  validateExactKeys(body, CREATE_BODY_KEYS, "SHOWCASE_MUTATION_INVALID");
  const idempotencyKey = String(body?.idempotencyKey || "").toLowerCase();
  if (!UUID_RE.test(idempotencyKey)) {
    throw new ShowcaseRuntimeError("SHOWCASE_IDEMPOTENCY_KEY_INVALID", "A valid idempotency key is required.", 400);
  }
  const visibility = normalizeVisibility(body?.visibility, "public");
  const showcase = normalizeWorkFields(body?.showcase, null, "create");
  if (!showcase.coverResourceId) {
    throw new ShowcaseRuntimeError("SHOWCASE_MEDIA_REQUIRED", "A work image is required.", 400);
  }

  // VERSE-B6 SC-OP: one durable operation per key, on the receipt boundary B5
  // built for this table (kind `main_post`, as the Reader create, C6-OP.1).
  // Status first, before any admission check only a NEW create needs.
  const operation = await showcaseCreateOperation(context, idempotencyKey, body);
  const recovered = await recoverShowcaseCreate(context, operation);
  if (recovered) return recovered;
  // A work the deployed (pre-B6) API created under this key carries only
  // `metadata.showcaseIntake`; a retry that spans the release still replays it.
  const { data: priorRows, error: priorError } = await supabase
    .from("rora_posts")
    .select(WORK_COLUMNS)
    .eq("verse_id", String(context.verseId))
    .contains("metadata", { showcaseIntake: { key: idempotencyKey, actorUserId: context.userId } })
    .limit(1);
  if (priorError) throw showcaseCreateFailure(priorError);
  const prior = Array.isArray(priorRows) ? priorRows[0] : null;
  if (prior) return showcaseCommittedOutcome(context, prior);

  // The image must be a staged Showcase-authority Resource this actor owns. A
  // guessed Material id, a foreign Verse id, or another member's upload all fail
  // here rather than becoming this Work's picture.
  const validated = await validateProfileImageResources(
    { verseId: context.verseId, userId: context.userId },
    [{ resourceId: showcase.coverResourceId, renditionKey: SHOWCASE_WORK_IMAGE_RENDITION }],
    undefined,
    { authority: SHOWCASE_WORK_IMAGE_AUTHORITY },
  );
  if (!validated.ok) {
    throw new ShowcaseRuntimeError("SHOWCASE_MEDIA_UNAVAILABLE", "That work image is unavailable.", validated.httpStatus || 404);
  }
  const resolved = await requireResolvableResources(context, { ...showcase, coverResourceId: null });
  showcase.resourceIds = resolved.resourceIds;
  // Featuring is a separate typed operation with its own singleton guarantee, so
  // a new Work is always born unfeatured and promoted afterwards.
  showcase.featured = false;

  // The verse-type namespace is the compiled manifest's, exactly as the generic
  // create path resolves it. It is never inferred from the request.
  const verseType = String(
    context.verse.compiled_payload?.manifest?.verseType
    || findShowcaseFeature(context.verse.compiled_payload)?.props?.data?.verseType
    || "",
  ).trim();
  if (!verseType) {
    throw new ShowcaseRuntimeError("SHOWCASE_CONTEXT_INVALID", "This Showcase has no resolved verse type.", 503);
  }
  // The Work image is a Resource admitted on its own (served only once
  // `clean`); the gate records it — and any attached Resources — as gated
  // media rather than screening the Work's metadata alone.
  const gate = await screenForPublication({
    metadata: { showcase },
    surface: "showcase_work",
    ownerUserId: context.userId,
    // Owner decision, 25 Nov 2026: an invite-only Verse's works are not text-screened (textPolicy.js).
    textPolicy: await verseTextPolicy({ verseId: context.verseId }),
    resources: [
      { id: String(showcase.coverResourceId), moderationStatus: validated.moderationStatuses?.[0] || "clean" },
      ...(Array.isArray(showcase.resourceIds) ? showcase.resourceIds : []).map((id) => ({ id: String(id), moderationStatus: "clean" })),
    ],
  });
  if (gate.outcome === GATE_OUTCOMES.REJECTED) {
    // PS-FUNC-API-122: the Verse's owner sees that a work was not published (generic wording; no reason codes).
    void recordVersePostOutcome({ verseId: context.verseId, userId: context.userId, personaId: context.actorSubaccount?.id,
      outcome: "refused", surface: "showcase_work", operation: idempotencyKey });
    throw new ShowcaseRuntimeError("content_refused", gate.safeReason, 422);
  }
  const block = gateBlockFor(gate);
  let created;
  try {
    created = await verseModel.createVersePost({
      userId: context.userId,
      verseSubaccountId: context.actorSubaccount.id,
      verseType,
      verseId: String(context.verseId),
      caption: "",
      media: [],
      hashtags: [],
      visibility,
      metadata: {
        showcase,
        ...(block ? { moderationGate: block } : {}),
        // Kept so a rollback to the pre-B6 API still recognises this work.
        showcaseIntake: { key: idempotencyKey, actorUserId: context.userId },
      },
      ...SHOWCASE_FEED_V2,
      operation,
    });
  } catch (err) {
    throw showcaseCreateFailure(err);
  }
  const row = Array.isArray(created) ? created[0] : created;
  // The other request carrying this key committed first: its current truth.
  if (row?.operationReplayed) return showcaseCommittedOutcome(context, row);
  if (!row?.id) {
    throw new ShowcaseRuntimeError("SHOWCASE_CREATE_STATE_UNKNOWN", "We couldn't confirm this work was published. Retry with the same key to find out.", 503, { retryable: true });
  }
  await bindWorkImage(context, showcase.coverResourceId, null);

  let work = null;
  if (body?.featured === true) {
    const featured = await mutateShowcaseWork({
      verseId: context.verseId,
      userId: context.userId,
      workId: row.id,
      operation: "feature",
      body: {
        expectedUpdatedAt: row.updated_at || row.created_at,
        idempotencyKey,
        featured: true,
      },
    }).catch((err) => {
      // The Work is published and canonical; only the promotion failed.
      logger.warn({ err, verseId: context.verseId, workId: row.id }, "Showcase work published but not featured");
      return null;
    });
    work = featured?.work || null;
  }
  if (!work) work = await getShowcaseWork(context, row.id);
  // PS-FUNC-API-065: stage + the owner admission view, as every later read answers.
  return { replayed: false, work, ...(block?.hold ? { review: publicationReviewForHeldBlock(block) } : {}) };
}

// ── VERSE-B6 SC-OP: the keyed create's operation and recovery ───────────────

/** B5 operation for this create: the key, the exact request, this Verse. */
async function showcaseCreateOperation(context, idempotencyKey, body) {
  const { idempotencyKey: _key, ...request } = body && typeof body === "object" ? body : {};
  try {
    return await requestOperation({
      headers: { "idempotency-key": idempotencyKey },
      body: request,
      params: { verseId: String(context.verseId) },
      files: [],
    }, context.userId, "main_post");
  } catch (err) {
    if (err?.code === "invalid_operation_identity") {
      throw new ShowcaseRuntimeError("SHOWCASE_IDEMPOTENCY_KEY_INVALID", "A valid idempotency key is required.", 400);
    }
    throw err;
  }
}

/** Any failure of the keyed create, typed. Unknown = resend the same key. */
function showcaseCreateFailure(err) {
  if (err instanceof ShowcaseRuntimeError) return err;
  if (err?.code === "idempotency_conflict") {
    return new ShowcaseRuntimeError("SHOWCASE_IDEMPOTENCY_MISMATCH", "This retry key was already used for a different work.", 409);
  }
  if (err?.code === "operation_expired") {
    return new ShowcaseRuntimeError("SHOWCASE_CREATE_KEY_EXPIRED", "This retry key has expired.", 410);
  }
  if (err?.code === "operation_committed_unavailable") {
    return new ShowcaseRuntimeError("SHOWCASE_CREATE_COMMITTED_UNAVAILABLE", "This work was published but is no longer available.", 410, { committed: true });
  }
  logger.warn({ err, where: "showcase.create.unknown" }, "Showcase create outcome unknown");
  return new ShowcaseRuntimeError("SHOWCASE_CREATE_STATE_UNKNOWN", "We couldn't confirm this work was published. Retry with the same key to find out.", 503, { retryable: true });
}

async function recoverShowcaseCreate(context, operation) {
  let row;
  try {
    row = await readOperationResult(operation);
  } catch (err) {
    throw showcaseCreateFailure(err);
  }
  return row ? showcaseCommittedOutcome(context, row) : null;
}

/** What a committed Showcase create answers NOW (the SR6-02 rule). */
async function showcaseCommittedOutcome(context, row) {
  if (Number(row?.user_id) !== Number(context.userId) || String(row?.verse_id) !== String(context.verseId)
      || !projectShowcaseMetadata(row?.metadata)) {
    throw new ShowcaseRuntimeError("SHOWCASE_IDEMPOTENCY_MISMATCH", "This retry key was already used for a different work.", 409);
  }
  const [readable] = await filterRecipePublicationRows([row], context.userId);
  if (!readable) {
    throw new ShowcaseRuntimeError("SHOWCASE_CREATE_COMMITTED_UNAVAILABLE", "This work was published but is no longer available.", 410,
      { committed: true, workId: String(row.id) });
  }
  let review = null;
  try {
    review = await getRecipePublicationReview(row.id);
  } catch {
    review = { status: "unknown", reason: "publication_state_unavailable" };
  }
  const [artist, images] = await Promise.all([loadArtist(context), loadWorkImages(context, [readable])]);
  return { replayed: true, work: projectShowcaseWork(context, readable, artist, images.get(String(readable.id))),
    ...(review ? { review } : {}) };
}

function mapMutationOutcome(row) {
  const outcome = String(row?.outcome || "");
  if (outcome === "accepted") {
    return {
      replayed: row.replayed === true,
      currentUpdatedAt: row.current_updated_at || null,
      result: row.work || null,
      demotedIds: Array.isArray(row.demoted_ids) ? row.demoted_ids.map(String) : [],
    };
  }
  if (outcome === "stale_write") {
    throw new ShowcaseRuntimeError("SHOWCASE_STALE_WRITE", "This work changed elsewhere. Your draft was kept.", 409, {
      currentUpdatedAt: row?.current_updated_at || null,
    });
  }
  const mapping = {
    invalid_request: ["SHOWCASE_MUTATION_INVALID", "Invalid Showcase mutation.", 400],
    forbidden: ["SHOWCASE_PUBLICATION_FORBIDDEN", "Only the Showcase owner can curate works.", 403],
    not_found: ["SHOWCASE_WORK_NOT_FOUND", "Work not found.", 404],
    idempotency_mismatch: ["SHOWCASE_IDEMPOTENCY_MISMATCH", "This retry key was already used for another change.", 409],
    dependency_failure: ["SHOWCASE_DEPENDENCY_FAILURE", "An attached material is no longer available.", 409],
  };
  const [code, message, status] = mapping[outcome] || ["SHOWCASE_MUTATION_FAILED", "Showcase mutation failed.", 500];
  throw new ShowcaseRuntimeError(code, message, status);
}

export async function mutateShowcaseWork({ verseId, userId, workId, operation, body }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId, requireOwner: true });
  const allowed = MUTATION_BODY_KEYS[operation];
  if (!allowed) throw new ShowcaseRuntimeError("SHOWCASE_MUTATION_INVALID", "Unsupported Showcase mutation.", 400);
  validateExactKeys(body, allowed);
  const idempotencyKey = String(body?.idempotencyKey || "").toLowerCase();
  if (!UUID_RE.test(idempotencyKey)) {
    throw new ShowcaseRuntimeError("SHOWCASE_IDEMPOTENCY_KEY_INVALID", "A valid idempotency key is required.", 400);
  }
  if (!Number.isFinite(new Date(body?.expectedUpdatedAt).getTime())) {
    throw new ShowcaseRuntimeError("SHOWCASE_STALE_COORDINATE_INVALID", "A valid work revision is required.", 400);
  }
  // CAS compares the exact server projection; Date#toISOString would truncate
  // PostgreSQL microseconds and manufacture false stale-write failures.
  const expectedUpdatedAt = String(body.expectedUpdatedAt);

  const existing = await fetchWorkRow(context, workId, { forMutation: true });
  const existingShowcase = isObject(existing.metadata?.showcase) ? existing.metadata.showcase : null;
  const previousCover = String(existingShowcase?.coverResourceId || "").trim().toLowerCase() || null;
  let patch = {};
  let nextCover = previousCover;
  let editGate = null;

  if (operation === "feature") {
    if (typeof body.featured !== "boolean") {
      throw new ShowcaseRuntimeError("SHOWCASE_MUTATION_INVALID", "Featured must be a boolean.", 400);
    }
    // `visibility` is not part of this operation's vocabulary at all, so
    // featuring a Members or Private work structurally cannot publish it.
    patch = { featured: body.featured };
  } else {
    validateExactKeys(body.changes, new Set(["visibility", "showcase"]), "SHOWCASE_MUTATION_INVALID");
    const showcase = normalizeWorkFields(body.changes?.showcase ?? {}, existingShowcase, "update");
    const visibility = body.changes?.visibility == null
      ? String(existing.visibility || "public")
      : normalizeVisibility(body.changes.visibility);
    nextCover = String(showcase.coverResourceId || "").trim().toLowerCase() || null;
    if (!nextCover) {
      throw new ShowcaseRuntimeError("SHOWCASE_MEDIA_REQUIRED", "A work image is required.", 400);
    }
    if (nextCover !== previousCover) {
      const validated = await validateProfileImageResources(
        { verseId: context.verseId, userId: context.userId },
        [{ resourceId: nextCover, renditionKey: SHOWCASE_WORK_IMAGE_RENDITION }],
        undefined,
        { authority: SHOWCASE_WORK_IMAGE_AUTHORITY },
      );
      if (!validated.ok) {
        throw new ShowcaseRuntimeError("SHOWCASE_MEDIA_UNAVAILABLE", "That work image is unavailable.", validated.httpStatus || 404);
      }
    }
    const resolved = await requireResolvableResources(context, { ...showcase, coverResourceId: null });
    showcase.resourceIds = resolved.resourceIds;
    // Preserve unknown/future-safe siblings the normalizer does not own; the SQL
    // authority independently pins `featured` and `publishedAt`.
    patch = { showcase: { ...existingShowcase, ...showcase }, visibility };
    editGate = await screenPostEdit({
      previous: { text: existing.text_content, media: existing.media, metadata: existing.metadata },
      next: { text: existing.text_content, media: existing.media, metadata: { ...existing.metadata, showcase: patch.showcase } },
      postId: existing.id,
      surface: "showcase_work_edit",
      ownerUserId: context.userId,
    });
    if (editGate.decision === EDIT_DECISIONS.REFUSED) {
      throw new ShowcaseRuntimeError("content_refused", editGate.safeReason, 422);
    }
  }

  const payloadFingerprint = fingerprint({
    verseId: context.verseId,
    workId: Number(workId),
    actorUserId: context.userId,
    operation,
    expectedUpdatedAt,
    patch,
  });
  const { data, error } = await supabase.rpc("mutate_showcase_work_v1", {
    p_verse_id: context.verseId,
    p_work_id: Number(workId),
    p_actor_user_id: context.userId,
    p_expected_updated_at: expectedUpdatedAt,
    p_idempotency_key: idempotencyKey,
    p_fingerprint: payloadFingerprint,
    p_operation: operation,
    p_patch: editGate && editGate.decision !== EDIT_DECISIONS.UNCHANGED
      ? { ...patch, moderationGate: editGate.moderationGate || null }
      : patch,
  });
  if (error) throw error;
  const semantic = mapMutationOutcome(Array.isArray(data) ? data[0] : data);

  if (operation === "edit" && !semantic.replayed && nextCover !== previousCover) {
    await bindWorkImage(context, nextCover, previousCover);
  }

  const accepted = isObject(semantic.result) ? semantic.result : {};
  const acceptedShowcase = isObject(accepted.showcase) ? accepted.showcase : existingShowcase;
  const mergedRow = {
    ...existing,
    visibility: accepted.visibility ?? existing.visibility,
    metadata: { ...(isObject(existing.metadata) ? existing.metadata : {}), showcase: acceptedShowcase },
    updated_at: accepted.updatedAt ?? semantic.currentUpdatedAt ?? existing.updated_at,
  };
  const [artist, images] = await Promise.all([loadArtist(context), loadWorkImages(context, [mergedRow])]);
  const review = !semantic.replayed && editGate?.review
    ? editGate.review : await getRecipePublicationReview(workId);
  return {
    replayed: semantic.replayed,
    demotedIds: semantic.demotedIds,
    ...(review ? { review } : {}),
    work: projectShowcaseWork(context, mergedRow, artist, images.get(String(mergedRow.id))),
  };
}

export async function deleteShowcaseWork({ verseId, userId, workId, expectedUpdatedAt }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId, requireOwner: true });
  const expected = String(expectedUpdatedAt || "");
  if (!Number.isFinite(new Date(expected).getTime())) {
    throw new ShowcaseRuntimeError("SHOWCASE_STALE_COORDINATE_INVALID", "A valid work revision is required.", 400);
  }
  const existing = await fetchWorkRow(context, workId, { forMutation: true });
  if (String(existing.updated_at || "") !== expected) {
    throw new ShowcaseRuntimeError("SHOWCASE_STALE_WRITE", "This work changed elsewhere. Refresh before deleting it.", 409, {
      currentUpdatedAt: existing.updated_at || null,
    });
  }
  const showcase = isObject(existing.metadata?.showcase) ? existing.metadata.showcase : null;
  const coverResourceId = String(showcase?.coverResourceId || "").trim().toLowerCase() || null;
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
    throw new ShowcaseRuntimeError("SHOWCASE_STALE_WRITE", "This work changed elsewhere. Refresh before deleting it.", 409);
  }

  if (coverResourceId) await bindWorkImage(context, null, coverResourceId);
  await recordVerseAuditEvent({
    verseId: context.verseId,
    actorUserId: context.userId,
    eventType: "showcase.work_deleted",
    entityType: "showcase_work",
    entityId: String(existing.id),
    summary: "Showcase work permanently deleted by the Verse owner",
    metadata: { cover_resource_id: coverResourceId },
  });
  return { deleted: true, workId: String(existing.id) };
}

// ── Share ────────────────────────────────────────────────────────────────────

/**
 * Produce the canonical share link and record the setup task.
 *
 * The task is persisted only once the server has actually produced a link for a
 * target with current public-read authority. Private, held and unavailable
 * targets are refused before recording completion (W24).
 */
export async function resolveShowcaseShare({ verseId, userId, target = "wall", workId = null }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId });
  if (!await canShareRecipeVerse(context.verse)) {
    throw new ShowcaseRuntimeError("SHOWCASE_SHARE_UNAVAILABLE", "Sharing is unavailable.", 403);
  }
  const share = shareTargets(context);
  let path = share.path;
  let publiclyReadable = share.publiclyReadable;
  if (target === "work") {
    const work = await getShowcaseWork(context, workId);
    if (!work) throw new ShowcaseRuntimeError("SHOWCASE_WORK_NOT_FOUND", "Work not found.", 404);
    if (!work.capabilities.canShare) throw new ShowcaseRuntimeError("SHOWCASE_SHARE_UNAVAILABLE", "Sharing is unavailable.", 403);
    // The canonical link for a Verse work (`/s/verse-post/<id>/<slug>`), which
    // Main's share already resolves for Showcase works under B5's rules.
    path = new URL(work.share.url).pathname;
    publiclyReadable = true;
  } else if (target !== "wall") {
    throw new ShowcaseRuntimeError("SHOWCASE_SHARE_INVALID", "Unsupported share target.", 400);
  }

  let setupPersisted = false;
  if (context.isOwner) {
    try {
      await verseModel.upsertVerseSetupTask({
        verseId: context.verseId, userId: context.userId, taskKey: "share-showcase",
      });
      setupPersisted = true;
    } catch (err) {
      logger.warn({ err, verseId: context.verseId, where: "showcase.share.setup" }, "Showcase share task could not be persisted");
    }
  }
  return { target, path, url: absoluteShareUrl(path), publiclyReadable, setupPersisted };
}

// ── Public projection ────────────────────────────────────────────────────────

/**
 * The public wall.
 *
 * Public-safe wall identity, the owner/artist display projection, public Works
 * only, and public-safe Series facets/counts. Members and Private Works, private
 * Resource descriptors, moderation reasons, membership data, management
 * capabilities and hidden Resource existence structurally cannot appear: the
 * viewer scope is `public` for every query and every projection below it.
 */
export async function getPublicShowcaseWall({ slug, limit, cursor, series }) {
  const context = await resolvePublicShowcaseContext({ slug });
  const canShare = await canShareRecipeVerse(context.verse);
  const identity = projectWallIdentity(context.verse);
  const [artist, summary, page, presentation] = await Promise.all([
    loadArtist(context),
    loadWallSummary(context),
    listShowcaseWorks(context, { limit, cursor, series }),
    loadShowcasePresentation(context.verseId),
  ]);
  return {
    verseSlug: String(context.verse.slug || ""),
    // Public pages have no authenticated Verse bootstrap. Project the same
    // bounded layout coordinate from the canonical instance so public/member
    // rendering cannot diverge and a corrupt stored value still fails closed.
    layoutKey: resolveShowcaseLayoutSelection({ instance: context.instance }),
    presentation,
    identity: { ...identity, artist },
    summary: summary || {
      countKind: "loaded", workCount: page.works.length, featuredWorkId: null, featuredOverflow: 0, series: [],
    },
    capabilities: {
      canPublishWorks: false, canEditWorks: false, canFeatureWorks: false,
      canEditWallIdentity: false, canManageMaterials: false, canCompleteSetup: false, canShare,
      ...contentPolicyCapabilities(context.verse, null),
    },
    viewer: { scope: "public", subaccountId: null },
    share: canShare ? publicWallShare(context) : { wallUrl: null },
    ...page,
  };
}

export async function getPublicShowcaseWork({ slug, workId }) {
  const context = await resolvePublicShowcaseContext({ slug });
  const work = await getShowcaseWork(context, workId);
  if (!work) throw new ShowcaseRuntimeError("SHOWCASE_WORK_NOT_FOUND", "Work not found.", 404);
  return { work };
}

export async function getPublicShowcaseWorkImage({ slug, workId }) {
  const context = await resolvePublicShowcaseContext({ slug });
  return getShowcaseWorkImageAccess(context, workId);
}

/**
 * The public wall's byte gate.
 *
 * The public context is resolved from the slug on every request, so a Verse that
 * stops being publicly listed stops serving its Work images at once — the same
 * property the JSON wall route already has.
 */
export async function getPublicShowcaseWorkImageTarget({ slug, workId }) {
  const context = await resolvePublicShowcaseContext({ slug });
  return getShowcaseWorkImageTarget(context, workId);
}

// ── Work discussion ──────────────────────────────────────────────────────────
//
// A THIN Showcase adapter over the canonical shared comment store. It is not a
// second comments system:
//
//   · storage is `rora_comments`, keyed by `post_id` — the same canonical row a
//     Showcase Work already is. No Showcase-owned comment table exists;
//   · read/write eligibility is the WORK's own visibility, re-proved on every
//     call by `fetchWorkRow`, which fails closed and indistinguishably. There is
//     no per-Work discussion flag, so every existing Work has a valid empty
//     thread and no backfill is required;
//   · moderation, block lists and the safe-author projection are the shared
//     primitives every other surface uses;
//   · the write goes through ONE SECURITY DEFINER function that re-derives the
//     Verse membership, the Work and the nesting bound inside the transaction —
//     the service never inserts a comment row directly.
//
// Anonymous reads are deliberately NOT exposed: the shared discussion authority
// has no anonymous read primitive (Reader's route is `requireAuth` for the same
// reason), so a public wall shows no discussion rather than a guessed one.

const DISCUSSION_TEXT_MAX = 2000;
const DISCUSSION_PAGE_MAX = 20;
const DISCUSSION_REPLY_FANOUT = 100;

function encodeDiscussionCursor(row) {
  return encodeCursor({ createdAt: row.created_at, id: Number(row.id) });
}

function decodeDiscussionCursor(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(raw), "base64url").toString("utf8"));
    const id = requirePositiveId(parsed.id, "SHOWCASE_DISCUSSION_CURSOR_INVALID");
    if (!Number.isFinite(new Date(parsed.createdAt).getTime())) throw new Error("bad cursor date");
    return { id, createdAt: String(parsed.createdAt) };
  } catch {
    throw new ShowcaseRuntimeError("SHOWCASE_DISCUSSION_CURSOR_INVALID", "Invalid discussion cursor.", 400);
  }
}

/**
 * Batch the safe author identity for a page of comments.
 *
 * TWO queries for the whole page regardless of how many comments it holds — the
 * subaccount rows and the active memberships that prove those subaccounts still
 * belong to this Verse. A comment whose author has left, been deactivated,
 * purged or blocked resolves to a null author rather than a leaked identity.
 */
async function loadCommentAuthors(context, subaccountIds) {
  const ids = [...new Set((subaccountIds || [])
    .map(Number)
    .filter((id) => Number.isSafeInteger(id) && id > 0))];
  if (!ids.length) return new Map();
  const [{ data: subaccounts, error: subError }, { data: memberships, error: memError }] = await Promise.all([
    supabase.from("verse_sub_accounts")
      .select("id, user_id, verse_id, profiledata, deactivated_at, purged_at")
      .eq("verse_id", context.verseId).in("id", ids),
    supabase.from("verse_memberships")
      .select("id, user_id, verse_id, subaccount_id, status")
      .eq("verse_id", context.verseId).eq("status", "active").in("subaccount_id", ids),
  ]);
  if (subError) throw subError;
  if (memError) throw memError;
  const activeSubIds = new Set((memberships || []).map((row) => Number(row.subaccount_id)));
  const blocked = new Set(await getBidirectionalBlockedIds(context.userId));
  return new Map((subaccounts || [])
    .filter((row) => !row.deactivated_at && !row.purged_at)
    .filter((row) => activeSubIds.has(Number(row.id)))
    .filter((row) => !blocked.has(Number(row.user_id)))
    .map((row) => [Number(row.id), {
      // The SAME allowlist the artist projection uses — an auth id, an email or
      // a storage path structurally cannot travel through it.
      ...projectArtist(row, "A gallery member", { verseId: context.verseId }),
      isOwner: Number(row.user_id) === Number(context.verse.owner_user_id),
      userId: Number(row.user_id),
    }]));
}

function projectShowcaseComment(row, authors) {
  const author = authors.get(Number(row.verse_subaccount_id)) || null;
  return {
    id: String(row.id),
    parentId: row.parent_comment_id == null ? null : String(row.parent_comment_id),
    // Rendered as text by the surface. No markup contract exists here.
    text: String(row.text || ""),
    createdAt: row.created_at || null,
    editedAt: row.edited_at || null,
    // Preserve the shared filter's viewer-safe notice alongside its redacted
    // body; omitted or held content must not look like an ordinary comment.
    ...(row._moderation ? { _moderation: row._moderation } : {}),
    canManage: Number(row.user_id) === Number(authors.viewerUserId),
    author: author ? {
      subaccountId: author.subaccountId,
      displayName: author.displayName,
      avatar: author.avatar,
      isOwner: author.isOwner === true,
    } : null,
  };
}

async function visibleShowcaseComments(rows, viewerUserId) {
  const blocked = new Set(await getBidirectionalBlockedIds(viewerUserId));
  const unblocked = (rows || []).filter((row) => !blocked.has(Number(row.user_id)));
  return filterComments(unblocked, viewerUserId);
}

/**
 * One bounded page of a Work's discussion: newest root comments plus their
 * replies, never an unbounded thread payload.
 */
export async function listShowcaseDiscussion({ verseId, userId, workId, limit = 10, cursor }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId });
  // Re-proves Verse scope AND the Work's visibility for this exact viewer. A
  // Work they may not read is a 404, so its thread is unaddressable.
  const work = await fetchWorkRow(context, workId);
  const pageSize = Math.max(1, Math.min(DISCUSSION_PAGE_MAX, Number(limit) || 10));
  const decoded = decodeDiscussionCursor(cursor);

  let rootQuery = supabase.from("rora_comments")
    .select("id, post_id, parent_comment_id, user_id, text, created_at, edited_at, verse_subaccount_id")
    .eq("post_id", work.id).is("parent_comment_id", null)
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .limit(pageSize + 1);
  if (decoded) {
    rootQuery = rootQuery.or(
      `created_at.lt.${decoded.createdAt},and(created_at.eq.${decoded.createdAt},id.lt.${decoded.id})`,
    );
  }
  const { data: rootRows, error: rootError } = await rootQuery;
  if (rootError) throw rootError;

  const roots = (rootRows || []).slice(0, pageSize);
  const rootIds = roots.map((row) => row.id);
  let replies = [];
  if (rootIds.length) {
    const { data, error } = await supabase.from("rora_comments")
      .select("id, post_id, parent_comment_id, user_id, text, created_at, edited_at, verse_subaccount_id")
      .eq("post_id", work.id).in("parent_comment_id", rootIds)
      .order("created_at", { ascending: true }).order("id", { ascending: true })
      .limit(DISCUSSION_REPLY_FANOUT + 1);
    if (error) throw error;
    replies = data || [];
  }

  const preview = discussionReplyPreview({ roots, rows: replies, limit: DISCUSSION_REPLY_FANOUT,
    recipe: "showcase_wall", verseId: context.verseId, workId: work.id });
  const visible = await visibleShowcaseComments([...roots, ...preview.replies], context.userId);
  const authors = await loadCommentAuthors(context, visible.map((row) => row.verse_subaccount_id));
  authors.viewerUserId = context.userId;
  const projected = visible.map((row) => projectShowcaseComment(row, authors));
  const repliesByRoot = new Map();
  for (const comment of projected.filter((row) => row.parentId)) {
    if (!repliesByRoot.has(comment.parentId)) repliesByRoot.set(comment.parentId, []);
    repliesByRoot.get(comment.parentId).push(comment);
  }
  const threads = projected
    .filter((row) => !row.parentId)
    .map((root) => ({ ...root, replies: repliesByRoot.get(root.id) || [], ...preview.pages.get(root.id) }));

  const { count, error: countError } = await supabase.from("rora_comments")
    .select("id", { count: "exact", head: true }).eq("post_id", work.id);
  if (countError) throw countError;

  const last = roots[roots.length - 1];
  // VERSE-B6 SH-1: a muted member reads, but the composer is closed with a reason.
  const mute = await readNativeDiscussionMute(context);
  const canComment = work.metadata?.allowComments !== false && !mute.muted;
  return {
    workId: String(work.id),
    threads,
    total: Number(count) || 0,
    nextCursor: (rootRows || []).length > pageSize && last ? encodeDiscussionCursor(last) : null,
    // Server-issued, never inferred by the surface from a role label.
    capabilities: { canComment, canReply: canComment, ...(mute.muted ? { mutedUntil: mute.until } : {}) },
  };
}

export async function listShowcaseDiscussionReplies({ verseId, userId, workId, parentId, limit, cursor }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId });
  const work = await fetchWorkRow(context, workId);
  const parent = requirePositiveId(parentId, "SHOWCASE_COMMENT_INVALID");
  const { rows, ...page } = await readDiscussionReplies({ context, work, parentId: parent, limit, cursor,
    recipe: "showcase_wall", visibleComments: visibleShowcaseComments,
    fail: (code, message, status) => new ShowcaseRuntimeError(`SHOWCASE_${code}`, message, status) });
  const authors = await loadCommentAuthors(context, rows.map(row => row.verse_subaccount_id));
  authors.viewerUserId = context.userId;
  return { parentId: String(parent), replies: rows.map(row => projectShowcaseComment(row, authors)), ...page };
}

export async function createShowcaseDiscussionComment({ verseId, userId, workId, text, parentId = null, operation = null }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId });
  const work = await fetchWorkRow(context, workId);
  const value = String(text || "").trim();
  if (!value || value.length > DISCUSSION_TEXT_MAX) {
    throw new ShowcaseRuntimeError("SHOWCASE_COMMENT_INVALID", "Write a shorter comment.", 400);
  }
  const parent = parentId == null ? null : requirePositiveId(parentId, "SHOWCASE_COMMENT_INVALID");

  const row = await createNativeDiscussionRow({
    recipe: "showcase_wall", context, work, text: value, parentId: parent, operation,
  });
  if (!row?.id) {
    throw new ShowcaseRuntimeError("SHOWCASE_COMMENT_FAILED", "Comment could not be published.", 500);
  }

  // The same shared moderation hook every other comment surface uses. It is
  // fire-and-forget by design: a moderation outage must not swallow the write.
  if (!row.operationReplayed) moderateSharedContent("comment", row, {
    originArch: "verse", verseType: context.verse.template_key, verseId: context.verseId,
  }).catch((moderationError) => logger.error(
    { err: moderationError, context: "showcase.comment.moderation" },
    "Showcase comment moderation hook failed",
  ));

  const authors = await loadCommentAuthors(context, [row.verse_subaccount_id]);
  authors.viewerUserId = context.userId;
  return withPostMutationCounts({ comment: projectShowcaseComment(row, authors) }, work.id, context.userId);
}

export async function mutateShowcaseDiscussionComment({ verseId, userId, workId, commentId, operation, text = null }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId });
  const work = await fetchWorkRow(context, workId);
  const id = requirePositiveId(commentId, "SHOWCASE_COMMENT_INVALID");
  const value = operation === "edit" ? String(text || "").trim() : null;
  if (operation === "edit" && (!value || value.length > DISCUSSION_TEXT_MAX)) {
    throw new ShowcaseRuntimeError("SHOWCASE_COMMENT_INVALID", "Write a shorter comment.", 400);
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
    throw new ShowcaseRuntimeError("SHOWCASE_COMMENT_NOT_FOUND", "Comment not found.", 404);
  }
  if (operation === "delete") return withPostMutationCounts({ deleted: true, commentId: String(id) }, work.id, context.userId);
  moderateSharedContent("comment", mutation.result, {
    originArch: "verse", verseType: context.verse.template_key, verseId: context.verseId,
  }).catch((error) => logger.error({ err: error, context: "showcase.comment.edit.moderation" }, "Showcase edited-comment moderation failed"));
  const authors = await loadCommentAuthors(context, [mutation.result.verse_subaccount_id]);
  authors.viewerUserId = context.userId;
  return withPostMutationCounts({ comment: projectShowcaseComment(mutation.result, authors) }, work.id, context.userId);
}

// ── Work views ───────────────────────────────────────────────────────────────
//
// A view is recorded ONLY by this explicit call — never as a side effect of
// reading. It reuses the canonical shared primitive (`record_post_view` over
// `rora_posts.view_count`), the same one the rest of the app already uses, so
// Showcase adds no counter of its own and needs no migration.
//
// The shared function owns the deduplication, so a reload or a second open by
// the same viewer does not inflate the number; `viewed` reports whether this
// call was a new view or a repeat.
export async function recordShowcaseWorkView({ verseId, userId, workId }) {
  const context = await resolveShowcaseRuntimeAuthority({ verseId, userId });
  // Re-proves Verse scope AND the Work's visibility for this exact viewer, so a
  // Work they may not read cannot have its count moved, and a guessed
  // cross-Verse id is indistinguishable from a missing one.
  const work = await fetchWorkRow(context, workId);
  const result = await verseModel.recordPostView({ postId: work.id, userId: context.userId });
  return {
    workId: String(work.id),
    counted: result?.viewed === true,
    viewCount: Math.max(0, Number(result?.view_count) || 0),
  };
}

export { SHOWCASE_FIELD_KEYS };
