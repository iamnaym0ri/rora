import { isReaderWork, LIKES_NOT_OFFERED } from "../roraArch/services/postEngagement.js";
import { isPlaceholderPicture, personaPicture } from "../roraArch/contracts/profileDefaults.js";
import { withoutDeadListingVisuals } from "../mediaArch/verseListingVisuals.js";
import { requestTextPostOperation, textOperationIdentity, readTextPostReceipt, textPostOutcome,
  commitTextPost, sendTextPostError, textOperationError } from './recipes/textPostOperation.js';
import { isAestheticVerse, roomCreationCapabilities, AESTHETIC_ROOM_REFUSAL } from './recipes/aestheticRoomPolicy.js';
import { contentPolicyCapabilities } from './contentPolicy/contentPolicyProjection.js';
import { canShareRecipeVerse } from './recipes/recipeShareCapabilities.js';
import { withPostMutationCounts } from "../roraArch/services/postMutationCounts.js";
import { isFirstGenerationVerse, hasExistingFirstGenerationAccess } from "./shared/firstGenerationAdmission.js";
import { summarizeSetup } from "./recipes/setupSummary.js";
import { LIBRARY_SHELF_KEYS } from "../roraArch/contracts/librarySections.js";
import { ANONYMOUS_AUTHOR_NAME, loadVerseCard, projectCardEngagement, verseAccessClass, verseOwnLikeCount } from "../roraArch/services/verseEngagementService.js";
import { contentEtag } from "../shared/contentEtag.js";
import { orderVerseCollection } from "../roraArch/contracts/verseCollectionOrder.js";
import { getSettingsRow as getCollectionSettings } from "../roraArch/models/settingsModel.js";
import { assertRecipeCompatibility, sendRecipeCompatibilityFailure } from "./shared/recipeCompatibilityGate.js";
import { filterContactContent, assertContactPersonas, assertContactUsers, assertDirectMessagePersonas } from "../roraArch/services/contactBoundary.js";
import { minorModeOrDefault, feedModeFor } from "../roraArch/services/minorModeRules.js";
import { personalOrderingFor } from "../roraArch/services/personalOrdering.js";
import { versePreviewAccess, inviteAllowsPreview, invitationPreview, privatePreviewCache } from "./contracts/versePreviewAccess.js";
import { dispatchMediaInvalidation } from '../mediaArch/mediaInvalidation.js';
import { filterLifecycleContent } from "../roraArch/models/lifecycleVisibility.js";
// SELF-VERSE REBUILD — Phase 3 Boundary Banner
// Owner: mixed (predefined + self-verse + shared)
// Policy: 12,649-line monolith mixing self-verse authoring/instance/admin, predefined Aesthetics handlers, and shared post/feed/dm/chat/board logic. Per-span ownership recorded in PHASE_1_MIXED_SURFACES_MAP.md. Self-verse content read/write paths now consume the Phase 2 identity coordinate via verseArch/shared/verseContentSubstrate.js (Phase 3). Physical extraction still forbidden until later phases.
// Future-phase repair: Phase 5 (manifest), Phase 7 (main-system), Phase 8 (control plane) each own a slice of the eventual split. Inline PHASE-N markers tag the precise contamination sites.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md
//      docs/self-verse-rebuild/phase-3/PHASE_3_READ_PATH_MODEL.md

import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import { supabase } from "../shared/db.js";
import {
  cancelRoomOperation, isReceiptReplayConflict, isReplacementKeyConflict, isRoomOperationId, readRoomReceipt,
  readRoomTombstone, requestRoomOperation, roomOperationColumns, roomOperationError, roomOperationReceipt,
  roomOperationStamp, ROOM_OPERATION_CONTRACT, ROOM_OPERATION_HELD_SCOPE, ROOM_OPERATION_RETENTION_MS,
} from "./chat/roomOperation.js";
import { ownerAdmissionView as ownerRoomAdmissionView, withOwnerAdmission as withOwnerRoomAdmission } from "../shared/mediaAdmission.js";
import { mediaClassForMime } from "../shared/mediaClasses.js";
import { getOwnHeldOperation, withdrawHeldText } from "../moderationArch/textSafety/heldTextService.js";
import { compatibilityFor } from "./shared/recipeCompatibilityGate.js";

const require = createRequire(import.meta.url);
const templateCompiler = require("./templateCompiler/index.cjs");
const { compileVersePayload, validateCompiledPayload } = templateCompiler;
import * as verseModel from "./verseModel.js";
import { inviteTokenColumns } from "../roraArch/contracts/inviteToken.js";
import { generateShortInviteToken, inviteShortUrl, shortLinksLive, verseShortUrl } from "../shareArch/shortLinks.js";
import { readEngagementCounts, verseOffersShare } from "../roraArch/services/postEngagement.js";
import * as accountLifecycleModel from "../roraArch/models/accountLifecycleModel.js";
import * as seedAssetModel from "./seedAssetModel.js";
import {
  attachSeedCuration,
  ensureSeedAssetPromotionState,
  getSeedCurationForPost,
  isOfficialSystemAuthor,
  promoteEligibleSeedAssets,
} from "./seedAssetPromotionService.js";
import { ensurePredefinedMembership, subAccCreation } from "../roraArch/models/identityModel.js";
import {
  fetchSubAccountUserForRequest,
  fetchSelfVerseFeedPool,
  verseIsPredefined,
  fetchAuthorizedSelfVersePost,
  resolveSelfVersePostVerseId,
} from "./shared/verseContentSubstrate.js";
import { ensureSubaccount, ensureManifest, resolveBehavior } from "./shared/verseRuntimeContext.js";
import * as verseResourceModel from "./resources/verseResourceModel.js";
import {
  VERSE_CAPABILITY,
  normalizeCustomRoles,
  resolveRoleAssignment,
  CUSTOM_ROLE_METADATA_KEY,
  VERSE_ROLE,
  can,
  resolveVerseActor,
} from "./authority/verseAuthority.js";
import {
  normalizeReaderMetadata,
  resolveReaderResourceIds,
  projectReaderMetadata,
  isReaderManifest,
  READER_FIELD_KEYS,
  READER_FEED_V2,
} from "./recipes/readerMetadata.js";
import {
  ReaderRuntimeError,
  resolveReaderRuntimeAuthority,
  readerSetupProgress,
} from "./recipes/readerRuntimeService.js";
import {
  readerCreateCommittedOutcome,
  readerCreateFailureOutcome,
  readerCreateOperation,
  recoverReaderCreate,
} from "./recipes/readerCreateReplay.js";
import { verseDisplayName } from "../roraArch/contracts/verseDisplayName.js";
import { nativeFontFamilyOf } from "../roraArch/contracts/verseNativeFont.js";
import {
  projectShowcaseMetadata,
  isShowcaseManifest,
} from "./recipes/showcaseMetadata.js";
import {
  ShowcaseRuntimeError,
  resolveShowcaseRuntimeAuthority,
  showcaseSetupProgress,
} from "./recipes/showcaseRuntimeService.js";
import {
  normalizeCollectionAtlasMetadata,
  resolveCollectionAtlasResourceIds,
  projectCollectionAtlasMetadata,
  isCollectionAtlasManifest,
  COLLECTION_ATLAS_FEED_V2,
} from "./recipes/collectionAtlasMetadata.js";
import {
  normalizeDiscoveryLoopMetadata,
  resolveDiscoveryLoopResourceIds,
  projectDiscoveryLoopMetadata,
  deriveDiscoveryLoopMediaType,
  isDiscoveryLoopManifest,
  DISCOVERY_LOOP_FEED_V2,
  DISCOVERY_LOOP_RECIPE_KEY,
} from "./recipes/discoveryLoopMetadata.js";
// Phase 4B — generic self-verse media feature jobs (Discovery Loop first
// consumer). Enqueue-only from this file: user writes NEVER block on the
// embedding worker, and a missing feature table degrades to a no-op.
import { enqueueSelfVerseTargetFeatureJobsForPost } from "./selfVerseMediaFeatures/selfVerseMediaFeatureService.js";
import { uploadToBucket } from "../shared/mediaUpload.js";
import {
  canonicalizeMediaDeep,
  canonicalizeMediaUrl,
  projectMediaDeep,
  projectMediaItem,
  projectMediaUrl,
  projectStorageObject,
} from "../mediaArch/mediaProjection.js";
import { deleteResourceObject } from "../shared/resourceStorage.js";
import { TRACKER_CONFIG } from "./aestheticTrackerConfig.js";
import {
  buildTrackerSnapshot,
  deriveChatRouting,
  isTrackerSnapshotSoftStale,
  isTrackerSnapshotStale,
  normalizeTasteVec,
  normalizeTrackerTimeZone,
  toDayKeyInTimeZone,
  toTrackerTheme,
} from "./aestheticTrackerEngine.js";
// PHASE 5b — content lifecycle observation. Best-effort, never awaited into a
// failure: a telemetry write must never break a member's message.
import {
  CONTENT_CHANGE,
  CONTENT_KIND,
  observeContentChange,
} from "./operationalTelemetry/contentEventEmitter.js";
// PHASE 5c — the analytics coordinate a write landed on. Declared by the route
// that resolved it, because the response observer can only see what was asked
// for and `routing` proves those two can differ.
import { stampOperationalCoordinate } from "./operationalTelemetry/operationalTelemetryObserver.js";
import {
  moderateVerseDm,
  moderateVerseChatMessage,
  moderateVerseIdentityField,
  invalidateVerseInternalModerationCache,
  filterVerseDmMessages,
  filterVerseChatMessages,
  filterComments,
  filterSinglePost,
  filterPosts,
  moderateComment,
} from "../moderationArch/moderationHooks.js";
import {
  PERSONA_POST_SCAN_CAP,
  filterPostItemsForReader,
  filterPostRowsForReader,
  readPostItemsForViewer,
} from "./services/postReaderAccess.js";
import { mutateOwnedComment } from "../shared/commentMutationModel.js";
import { applyContentAccess, guardSingleContent } from "../roraArch/services/contentAccessService.js";
import { classifyContent, readEnforcedClassification } from "../roraArch/contracts/contentEligibility.js";
import { recordPostMediaRestriction } from "../mediaArch/mediaRestrictions.js";
import {
  activePolicyVersionId,
  admissionMode,
  admissionObjectFromUpload,
  assertVerseMediaAdmissionReady,
  attachmentKindForClass,
  buildVerseMessageAdmission,
  classifyCommitError,
  logAdmission,
  mediaError,
  requestMediaWorkerDispatch,
  sendVerseMediaError,
  VERSE_ADMISSION_SURFACES,
  withInsertedAdmissionView,
} from "./shared/verseMediaAdmission.js";
import { noteMediaAdmissionPending } from "../roraArch/services/mediaReleaseDrainer.js";
import { admitVerseProfileSlot, profileMediaDecisionsFrom, sanitizeVerseProfileMediaFields, verseProfileSlotState } from "./services/verseProfileMediaAdmission.js";
import { embSimilaritiesToTasteVec } from "./trackerEmbeddingTaste.js";
import { advanceCoreLongTerm, coreEvidence, publicTrackerSnapshot, readCoreLongTerm } from "./trackerCoreLongTerm.js";
import { presentVerseComment, presentVerseComments } from "./shared/verseCommentPresenter.js";
import { sendTrackerUpdateNotice } from "./services/trackerUpdateNotice.js";
import { admitBoardCover, admitVerseVisual, pendingVerseVisuals } from "./services/verseSlotMediaAdmission.js";
import { checkVerseConfigImages } from "./services/verseConfigMediaGuard.js";
import { callHandler as callVerseHandlerInProcess } from "./translation/core/requestBridge.mjs";
// Registers the Verse release effects with the outbox drainer (side effect).
import "./services/mediaReleaseEffects.js";
import { GATE_OUTCOMES, gateBlockFor, screenForPublication } from "../moderationArch/moderation/publicationGate.js";
import { publicationReviewForHeldBlock } from "../moderationArch/moderation/publicationReview.js";
import { composerStageConsumedError, parseComposerStagedMedia, resolveComposerMedia } from "../shared/composerStagedMedia.js";
import { composerVerseType } from "./media/composerStageAuthority.js";
import { EDIT_DECISIONS, metadataWithEditGate, screenPostEdit } from "../moderationArch/moderation/publicationEditGate.js";
import { verseTextPolicy } from "../moderationArch/textSafety/textPolicy.js";
import { logger } from "../shared/logger.js";
import { beginFeedObservation, FEED_STAGES } from "./shared/feedObservability.js";
import { parseSeedRef, SEED_KINDS } from "./shared/seedIdentity.js";
import {
  TRENDING_WINDOWS,
  TRENDING_RECENCY_HALF_LIFE_HOURS,
  TRENDING_STATES,
  evaluateTrendingSupply,
} from "./shared/trendingContract.js";
import {
  EXPLORE_SECTION_STATE,
  EXPLORE_SECTIONS,
  buildSectionEnvelope,
} from "./shared/exploreSectionState.js";
import {
  TRACKER_SCHEMA_VERSION,
  TRACKER_ENGINE_REVISION,
  TRACKER_STATUS,
  TRACKER_FRESHNESS,
  TRACKER_REFRESH,
  isSnapshotCurrent,
  evaluateTrackingControls,
} from "./shared/trackerSnapshotContract.js";
import {
  emitLookIntoThreadChanged,
  emitVerseChatChanged,
  emitVersePresenceChanged,
} from "../realtimeArch/realtimeEmit.js";
import * as messageSignalModel from "../roraArch/models/messageSignalModel.js";
import { noteVersePersonaActivity, recordVersePersonaHeartbeat, withDmMemberPresence } from "./services/versePresence.js";
import { attachSafeChannelHubAttachmentDescriptors } from "./channelHub/attachments/attachmentProjection.js";
// parking2 §7 — opportunistic verse audit emission for Channel Hub
// mutations. The helper is best-effort and itself swallows missing-table
// errors, so it is safe to call unconditionally from a happy-path return.
import { recordVerseAuditEvent } from "./services/auditService.js";
import {
  createRecipeInstanceForNewVerse,
  getActiveRecipeInstanceForVerse,
  archiveRecipeInstance,
  insertRecipeInstance,
  extractRecipeIdentity,
  computeDriftSummary,
  computeCompiledRecipeHash as computeCompiledRecipeHashHelper,
  patchRecipeInstanceDriftState,
  driftChanged,
  stampVerseChatRoomOrigin,
  stampVerseChatChannelOrigin,
  recordRecipeAuditEvent,
  RECIPE_AUDIT_ACTIONS,
  RECIPE_ORIGIN_KIND,
} from "./services/recipeInstanceService.js";
import { defaultDesignStudioRuntimeFlagsForRecipeInstance } from "./designStudio/designStudioDefaultBindingPolicy.js";
// Hybrid Club Phase 2 — Prompt Engine live-seed-at-creation. Best-effort and
// itself swallows missing-table errors, so it is safe to call unconditionally
// from the happy-path verse-create return (Hearth gets one live prompt row;
// Open Hours / non-prompt recipes no-op).
import { seedLivePromptsForNewVerse } from "./promptEngine/promptEngineService.js";
// Hybrid Club Phase 3 — Hearth Core live-seed-at-creation (ambient mood + owner
// first-present trace). Both best-effort; a seed failure never blocks creation.
import { seedAmbientForNewVerse } from "./ambientRoomState/ambientRoomStateService.js";
import { seedOwnerTraceForNewVerse } from "./presenceTrace/presenceTraceService.js";
// Hybrid Club Phase 5 — Open Hours Cadence live-seed-at-creation (a real
// verse_cadences row + a live first ritual at t=0). Open Hours only; Hearth /
// non-cadence recipes no-op. Best-effort; a seed failure never blocks creation.
import { seedCadencesForNewVerse } from "./openHoursCadence/cadenceService.js";
import { appendCacheBuster, resolvePublicStorageUrl } from "../shared/storageUrl.js";
import {
  mergeVerseGovernance,
  normalizeVerseGovernance,
} from "./verseGovernance.js";
import { buildOwnerControlOverview, ControlPlaneAuthError, requireVerseOwner } from "./controlPlane/controlOverviewService.js";
import { buildVerseSupportAttachment } from "./controlPlane/roraSupportCatalog.js";
import { loadSupportPolicy } from "./controlPlane/supportPolicyStore.js";
import { decodeOwnerAuditCursor, listOwnerAuditEvents, recordOwnerAuditEvent, OWNER_AUDIT_ACTIONS } from "./controlPlane/ownerAuditService.js";
import { classifyAdminConfigPatch, shouldBlockPatch } from "./controlPlane/mutationSafety.js";
import { getVerseMetadata } from "../roraArch/contracts/verseMetadataRegistry.js";
import { deriveBackerBadgeDisplayState, normalizeBackerBadgeEntitlement } from "../roraArch/contracts/backerBadge.js";
import { validateUsername } from "../roraArch/contracts/usernamePolicy.js";
import { emitCreatedVerse } from "../roraArch/services/friendActivityService.js";
import { recordEventSafe } from "../roraArch/services/verseEventService.js";
import { invalidateSnapshotCache } from "../roraArch/services/recommendationService.js";
import {
  buildDefaultsFromDeclaration,
  getVerseSettingsDeclaration,
  validateVerseSettingsPatch,
} from "./contracts/verseSettingsDeclaration.js";
import { normalizeChannelHubAccountUrl } from "./schemas/channelHubAccountUrlPolicy.js";
import { readContentWarning } from "./contracts/contentWarning.js";
// Verse Resources R3 — Channel Hub runtime adapter. When a channel is
// archived/deleted its channel-scoped resource links must be cleaned up
// (resource rows are preserved). Imported as a NON-FATAL side effect, mirroring
// how recipe services emit audit events on lifecycle changes.
import { READER_WORK_FILE_AUTHORITY, READER_WORK_FILE_HOLD_REASON, noteReaderWorkFilesPublished, readerWorkFileStageError, removeResourceLinksForScope,
  resolveReaderWorkFileClaims } from "./resources/verseResourceService.js";

// R222-READER-RESOURCE-STAGE: an unpublished Reader work-file stage is never an ordinary reference (Reader, Collection
// Atlas or Discovery Loop): the resolvers below see the library without stage rows; only the owner's own claim at
// Reader create/edit may consume one (and migration 27 refuses anything else in the write itself).
// PS-FUNC-API-729: the gate block of a Reader work whose claimed files are still being checked. The gate's own hold,
// if any, stays (a person, or the worker for media, decides it) and names the files it also waits for; otherwise the
// work is held for the files alone (READER_WORK_FILE_HOLD_REASON), enforced whatever the gate mode, so the database
// can release it when the last file clears. Either way a refused file removes the work (migration 27).
function readerWorkFileHold(gateBlock, gate, awaitingResources) {
  if (gateBlock?.hold === true) return { ...gateBlock, awaitingResources };
  return { hold: true, holdReason: READER_WORK_FILE_HOLD_REASON, reasonCodes: [], checks: gate?.checks || {},
    awaitingResources, ...(gateBlock ? { observedGate: gateBlock } : {}), heldAt: new Date().toISOString() };
}

function listResourcesWithoutStages(args = {}) {
  return verseResourceModel.listResourcesForVerse({ ...args,
    excludeMetadataAuthorities: [...new Set([...(args.excludeMetadataAuthorities || []), READER_WORK_FILE_AUTHORITY])] });
}
import {
  PROFILE_MEDIA_RENDITIONS,
  parseStoredProfileResourceDescriptor,
  projectProfileDocumentMediaForCompatibility,
  projectStoredProfileMediaForCompatibility,
  resourceMediaAccessPath,
} from "./channelHub/profile/profileMedia.js";
// =====================================================================
// Variant Layer — Config Core authority-aware writer cutover (Phase 3)
// =====================================================================
// The three builder_config writer classes (D-016) consult these ONLY behind the
// VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED rollout flag. When the flag is OFF
// (default, and the state at deploy time) every writer keeps EXACTLY its legacy
// behavior — none of the canonical branches below execute. When ON, a Verse
// that already holds a canonical config row (config_authority='canonical') is
// routed through Config Core instead of a raw builder_config write; the DB
// write-guard (VL018) is the independent safety net if any path is missed.
import { getRolloutFlags, phase3MaintenanceActive, PHASE3_MAINTENANCE_RESPONSE } from "./configCore/rolloutFlags.js";
import { configCoreService } from "./configCore/configCoreService.js";
import { configCoreModel } from "./configCore/configCoreModel.js";
import { canonicalToCompilerInput, translateLegacyToCanonical } from "./configCore/legacyTranslator.js";
import { buildCanonicalAdminMutation } from "./configCore/adminPatchCanonical.js";
import { validateOwnerBuilderPatch } from "./configCore/mutationCommandRegistry.js";
import { canonicalizeVerse, CANON_RESULT } from "./configCore/canonicalizeVerse.js";
import { finalizeIdFirstEligibleVerse, ID_FIRST_STATUS, ID_FIRST_HIDDEN_STATUSES } from "./configCore/idFirstFinalize.js";
import { broadcastVerseConfigInvalidation } from "./configCore/invalidationBroadcast.js";
import { configProvider, ConfigProviderError, classifyEntryFallback } from "./configCore/configProvider.js";
import {
  routeRecipeMigration,
  WRITER_ROUTE,
  PINNED_LEGACY_RECOVERY_REASON,
} from "./configCore/writerCutover.js";
import { ConfigCoreError } from "./configCore/configCoreErrors.js";
import {
  ChannelHubChatAuthorityError,
  channelPolicyAllows,
  createChannelHubChatAuthority,
  normalizeChatNumericId,
} from "./services/channelHubChatAuthority.js";
import {
  canonicalChatChannelKey,
  scopeChatChannelKey,
} from "./services/channelHubChatLane.js";
import {
  projectRecipeStatePresentation,
  summarizeRecipeInstanceForPublic,
} from "./channelHub/presentationSelection.js";
import {
  channelHubLayoutRuntimeFlags,
  isChannelHubLayoutIdentity,
  resolveChannelHubLayoutSelection,
  validateChannelHubLayoutSelection,
} from "./channelHub/layoutSelection.js";
import {
  isReaderLayoutIdentity,
  readerLayoutRuntimeFlags,
  resolveReaderLayoutSelection,
  validateReaderLayoutSelection,
} from "./reader/layoutSelection.js";
import {
  isShowcaseLayoutIdentity,
  showcaseLayoutRuntimeFlags,
  resolveShowcaseLayoutSelection,
  validateShowcaseLayoutSelection,
} from "./showcase/layoutSelection.js";
// The ONE generic read-side composition over the per-recipe authorities. It
// merges no vocabulary: each authority answers only for its own recipe.
import { projectRecipeStateLayout } from "./recipeLayoutSelection.js";
import { outreachDraftGuard } from "./outreach/outreachDraftGuardInstance.js";
import { foundingAtFor } from "./founding/foundingProjection.js";
import { noteMessagePublication } from "./health/healthSignalRecorder.js";
import { buildChannelHubSetupControl } from "./channelHub/context/setupControl.js";
import { absoluteLink, linkOriginForRequest } from "../shareArch/publicOrigin.js";
import { resolveVerseHeroImages } from "./shared/verseHeroImage.js";
import { effectiveBuilderSurface, markPayloadSurfaceAuthority } from "./shared/verseOwnerSurface.js";
import {
  deriveChannelHubSetupProgress,
  starterTopicsByChannelId,
} from "./channelHub/context/setupProgress.js";
import { designStudioService } from "./designStudio/designStudioService.js";
import { refuseIfContained } from "../verseSupportArch/verseContainmentGate.js";
import { VERSE_POST_OUTCOME_ACTION_TYPES, recordVersePostOutcome } from "./services/versePostOutcomeLog.js";
import { ACCESS_CLASS, blockStatesFor } from "../verseSupportArch/verseAccessRegistry.js";
import { isCanonicalSettingPath, settingPathParts } from "./shared/settingsPath.js";
import { providerGifReference, withProviderGifAttachment } from "../roraArch/contracts/providerGifReference.js";

const resolveChannelHubChatAuthority = createChannelHubChatAuthority({ model: verseModel });

// Read a Verse's canonical authority state through the Config Core model.
// Returns { canonical:boolean, config, configRevision } — `canonical` is true
// only when a verse_configs row exists with config_authority='canonical'. On
// any read error it FAILS CLOSED to legacy=false so the caller keeps legacy
// behavior (the DB guard still blocks an illegal builder_config write). Only
// consulted when the authority-aware flag is ON.
async function readVerseAuthorityState(verseId) {
  try {
    const full = await configCoreModel.readVerseConfigFull(verseId);
    if (full && full.config_authority === "canonical") {
      return { canonical: true, config: full.config, configRevision: full.config_revision };
    }
  } catch (err) {
    logger.warn({ err, verseId, where: "readVerseAuthorityState" }, "config authority read failed — treating as legacy");
  }
  return { canonical: false, config: null, configRevision: null };
}

// Phase 3 RECOVERY containment: when VARIANT_PHASE3_MAINTENANCE_ENABLED is ON,
// the three builder_config writers (W-1/W-2/W-3) short-circuit BEFORE any DB
// mutation with a typed temporary-maintenance response, so the audited
// projection repair (run through the service-role RPC path) cannot race a live
// owner write. Returns true when it has sent the response (caller must return).
function sendPhase3MaintenanceIfActive(res, traceId) {
  if (!phase3MaintenanceActive()) return false;
  res.status(503).json({ ...PHASE3_MAINTENANCE_RESPONSE, traceId });
  return true;
}

// Map a ConfigCoreError to a stable HTTP response for the owner-facing writers.
// Public payload carries only { error, code } (never SQL/internal detail).
function sendConfigCoreError(res, traceId, err) {
  if (err instanceof ConfigCoreError) {
    return res.status(err.httpStatus || 400).json({ error: err.message || err.code, code: err.code, traceId });
  }
  logError({ traceId, where: "configCore.writer", err });
  return sendError(res, traceId, 500, "Configuration update failed");
}

function sendRecipeCreationRetiredIfRequested(res, traceId, identity) {
  const eligibility = templateCompiler.evaluateRecipeCreationEligibility(identity || {});
  if (eligibility.eligible) return false;
  return res.status(409).json({
    error: eligibility.message,
    code: eligibility.code,
    message: eligibility.message,
    traceId,
  });
}

const AESTHETIC_VERSE_TYPE = "aesthetics";
const USERNAME_COOLDOWN_DAYS = 7;
const GLOBAL_ROOM_KEYS = new Set(TRACKER_CONFIG.chatRouting.globalAliases || ["aesthetic-global", "aesthetics-global"]);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Bootstrap fallback aesthetics (used until first successful DB load)
const BOOTSTRAP_AESTHETICS = [
  { id: "grunge",   keywords: ["grunge","distressed","chains","punk","riot","rust","industrial","denim","garage","concrete"] },
  { id: "y2k",      keywords: ["y2k","chrome","cyber","bling","futuristic","2000","glossy","metallic"] },
  { id: "softgirl", keywords: ["softgirl","pastel","cozy","cute","gentle","minimal","makeup","bows","blush"] },
  { id: "scene",    keywords: ["scene","neon","emo","alt","myspace","hair","striped","rawr"] },
  { id: "pink",     keywords: ["pink","princess","barbie","gloss","sparkle","rosy"] },
  { id: "goth",     keywords: ["goth","black","dark","lace","vamp","cathedral","noir"] },
];

// --- Dynamic aesthetic registry (refreshed from DB every 5 min) ---
let _aesthetics = BOOTSTRAP_AESTHETICS;
let _aestheticIds = _aesthetics.map((a) => a.id);
let _aestheticKW = _buildAestheticKW(_aesthetics);
let _lastAestheticRefresh = 0;
const AESTHETIC_REFRESH_INTERVAL = 5 * 60 * 1000; // 5 min
const _trackerRefreshInFlight = new Set();
const _trackerLastBackgroundKick = new Map();
const EXPLORE_PERSONALIZATION = {
  // Tunable explore ranking weights (kept centralized for calibration)
  trending: {
    tasteWeight: 0.66,
    engagementWeight: 0.22,
    recencyWeight: 0.12,
    recencyHalfLifeHours: 96,
  },
  emergent: {
    noveltyWeight: 0.38,
    clusterWeight: 0.24,
    bridgeWeight: 0.18,
    freshnessWeight: 0.12,
    diversityWeight: 0.08,
    seenPenaltyWeight: 0.20,
    negativePenaltyWeight: 0.45,
    recencyHalfLifeHours: 168,
    recentEventWindowDays: 45,
    recentEventLimit: 360,
  },
};
const SEED_ASSET_CONTENT_ORIGIN = "editorial_seed";
const CURATED_SEED_BLOCK_SIZE = 5;
const CURATED_SEED_MAX_SHARE = 0.2;
const CURATED_SEED_PAGE_MULTIPLIER = 4;
const ONE_WAY_SEED_ASSET_EVENTS = new Set(["like", "save", "hide", "dismiss"]);
const RORA_EDITORIAL_NAME = "Rora";
const RORA_EDITORIAL_USERNAME = "rora";
const RORA_EDITORIAL_HANDLE = "@rora";

/**
 * Compile a builder config into a validated verse payload.
 * Pure function — no DB calls, no side effects.
 *
 * PHASE-10B: optional `compileOptions = { verseId, previewMode }` is
 * threaded into the compiler so `payload.id` can be the numeric
 * `verse_id` once it is known. Initial verse creation calls this twice:
 * once before insert (preview-shaped, slug id), and once after insert
 * to restamp the row with `verseId` so the runtime sees the canonical
 * dispatch identity. Verse-update flows pass `verseId` directly.
 */
function compileAndValidate(templateKey, builderConfig, compileOptions) {
  const compiled = compileVersePayload(templateKey, builderConfig, compileOptions);
  if (!compiled.valid) {
    const err = new Error("Template compilation failed");
    err.code = compiled.code || "COMPILE_ERROR";
    err.details = compiled.errors;
    throw err;
  }
  const validated = validateCompiledPayload(templateKey, compiled.payload);
  if (!validated.valid) {
    const err = new Error("Payload validation failed");
    err.code = "VALIDATION_ERROR";
    err.details = validated.errors;
    throw err;
  }
  return validated.payload;
}


function sanitizePathChunk(input, fallback = "attachment") {
  const raw = String(input || "").trim();
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/_+/g, "_");
  return cleaned || fallback;
}

function safeFolderPath(input, fallback = "chat") {
  const raw = String(input || "").trim();
  const cleaned = raw
    .replace(/\\/g, "/")
    .split("/")
    .map((seg) => sanitizePathChunk(seg, ""))
    .filter(Boolean)
    .join("/");
  return cleaned || fallback;
}

function cleanPreviewUrl(value) {
  return String(value || "").trim();
}

function formatPreviewCount(value) {
  if (value == null) return "—";
  const next = Number(value);
  if (!Number.isSafeInteger(next) || next < 0) return "—";
  return String(next);
}

function buildPreviewActivityLabel(value) {
  if (!value) return "No recent activity yet.";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recent activity unavailable.";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function normalizePreviewStatRows(rows = []) {
  return (Array.isArray(rows) ? rows : [])
    .map((row, index) => {
      if (!row || typeof row !== "object") return null;
      const label = String(row.label || row.name || row.key || "").trim();
      const value = row.value == null ? "" : String(row.value).trim();
      if (!label || !value) return null;
      return {
        id: `${label}-${index}`,
        label,
        value,
      };
    })
    .filter(Boolean)
    .slice(0, 4);
}

// MAIN-B5 C5-2.09 (Main contract, roraArch/services/verseEngagementService.js):
// { author } for a viewer the Verse is anonymous to (or who cannot see its
// card), { ownerTools } for its owner, null otherwise. Fails closed: when the
// rule cannot be read, the owner is not shown.
async function previewAuthorAnonymity(verseId, userId) {
  try {
    const card = await loadVerseCard(verseId, userId);
    if (!card) return { author: anonymousPreviewAuthor(null) };
    if (card.isOwner) return { ownerTools: projectCardEngagement(card).ownerTools };
    return card.anonymous ? { author: anonymousPreviewAuthor(card.author) } : null;
  } catch (err) {
    logger.warn({ err, verseId, where: "buildVersePreviewPayload.anonymity" }, "Verse author anonymity unreadable; author withheld");
    return { author: anonymousPreviewAuthor(null) };
  }
}

function anonymousPreviewAuthor(author) {
  const name = author?.username || ANONYMOUS_AUTHOR_NAME;
  return { userId: null, username: name, displayName: name, avatarUrl: author?.profilePicture || null, description: null, anonymous: true };
}

/** 2.2.19n S10: the recipe that names a Verse: its compiled recipe key; "aesthetic" for Rora's Aesthetic Verse. */
export function previewRecipeKey(verse, isPredefinedVerse) {
  const compiled = verse?.compiled_payload?.manifest?.recipe?.key;
  if (typeof compiled === "string" && compiled.trim()) return compiled.trim().toLowerCase();
  if (!isPredefinedVerse) return null;
  const template = String(verse?.template_key || "").trim().toLowerCase();
  if (!template) return null;
  return template.startsWith("aesthetic") ? "aesthetic" : template;
}

async function buildVersePreviewPayload({ verse, userId = null, existingAccess = false }) {
  const isPredefinedVerse = verse?.is_predefined === true || verse?.owner_user_id == null;
  const isDormant = String(verse?.status || "").trim().toLowerCase() === "dormant";
  const [
    verseMeta,
    memberCount,
    roomCount,
    likeCount,
    lastActivityAt,
    postCount,
    verseLikeCount,
    authorProfile,
  ] = await Promise.all([
    getVerseMetadata(verse?.template_key).catch(() => null),
    verseModel.countActiveMembers(verse.verse_id),
    verseModel.countActiveRooms(verse.verse_id),
    verseModel.sumVersePostLikes(verse.verse_id).catch(() => {
      logger.warn({ where: "buildVersePreviewPayload.likes" }, "Public Verse likes unavailable");
      return null;
    }),
    verseModel.fetchVerseLastActivityAt(verse.verse_id),
    // 2.2.19n S10: the info sheet's facts.
    verseModel.countVersePosts(verse.verse_id, { viewerId: userId }).catch(() => null),
    verseOwnLikeCount(verse, userId),
    isPredefinedVerse
      ? Promise.resolve(null)
      : verseModel.fetchVerseAuthorProfile(verse?.owner_user_id, { viewerUserId: userId }).catch((err) => {
          logger.warn(
            { err, verseId: verse?.verse_id, ownerUserId: verse?.owner_user_id, where: "buildVersePreviewPayload.author" },
            "Verse author profile unavailable for preview"
          );
          return null;
        }),
  ]);

  // The owner surface, from whichever copy is authoritative for this Verse.
  // A canonical Verse's `builder_config` is the frozen pre-cutover snapshot.
  const ownerSurface = effectiveBuilderSurface(verse);
  const showcase = ownerSurface.showcase && typeof ownerSurface.showcase === "object"
    ? ownerSurface.showcase
    : {};
  // The hero chain moved to `shared/verseHeroImage.js` so the Overview's
  // membership cards resolve a Verse's picture the same way this page does.
  // They used to fall back to TEMPLATE metadata and then to the viewer's own
  // main-account banner, which is why five different Verses showed one image.
  const heroImages = resolveVerseHeroImages(verse, verseMeta);

  const showcaseTitle = String(
    showcase.title
    || verse?.compiled_payload?.name
    || ownerSurface.name
    || verseMeta?.displayName
    || verse?.slug
    || "Verse"
  ).trim();
  const showcaseTagline = String(
    ownerSurface.tagline
    || verseMeta?.browseMetadata?.tagline
    || ""
  ).trim();
  const showcaseDescription = String(
    showcase.description
    || ownerSurface.description
    || (isPredefinedVerse ? verseMeta?.description : "")
    || ""
  ).trim();
  const authorDescription = String(ownerSurface.authorDescription || "").trim();
  const heroImageUrl = heroImages.heroImageUrl;
  const backgroundImageUrl = heroImages.backgroundImageUrl;
  const browseAnimationUrl = cleanPreviewUrl(
    showcase.browseAnimationUrl
    // The compiled copy: a canonical Verse's `builder_config` is frozen, so
    // this is where an owner's search cover actually arrives.
    || heroImages.browseAnimationUrl
    || showcase.animationUrl
    || showcase.previewGifUrl
    || showcase.previewAnimationUrl
    || showcase.gifUrl
  ) || null;

  const fallbackStats = [
    { id: "members", label: "Members", value: formatPreviewCount(memberCount) },
    { id: "rooms", label: "Rooms", value: formatPreviewCount(roomCount) },
    { id: "likes", label: "Public likes", value: formatPreviewCount(likeCount) },
    { id: "activity", label: "Activity", value: buildPreviewActivityLabel(lastActivityAt) },
  ];
  const showcaseStats = normalizePreviewStatRows(showcase.stats);

  const authorAnonymity = isPredefinedVerse ? null : await previewAuthorAnonymity(verse.verse_id, userId);

  let isOwner = false;
  let isMember = false;
  if (userId) {
    isOwner = Number(verse?.owner_user_id) === Number(userId);
    if (isOwner) {
      isMember = true;
    } else if (isPredefinedVerse) {
      isMember = existingAccess || !!(await verseModel.fetchSubAccountUser(userId, verse.template_key));
    } else {
      isMember = !!(await verseModel.fetchActiveMembership(verse.verse_id, userId));
    }
  }

  let cta = "enter";
  if (isDormant) {
    cta = "dormant";
  } else if (!userId) {
    cta = "enter";
  } else if (isOwner || isMember) {
    cta = "enter";
  } else if (verse.visibility === "invite_only") {
    cta = "invite_required";
  } else {
    cta = "join";
  }

  const dormancy = isDormant
    ? await accountLifecycleModel.findDormancyForVerse(verse.verse_id).catch((err) => {
        logger.warn({ err, verseId: verse.verse_id, where: "buildVersePreviewPayload.lifecycle" }, "Dormant Verse lifecycle record unavailable");
        return null;
      })
    : null;

  return {
    verse: {
      verse_id: Number(verse.verse_id),
      slug: verse.slug,
      name: String(verse?.compiled_payload?.name || showcaseTitle).trim(),
      template_key: verse.template_key,
      visibility: verse.visibility,
      status: verse.status || null,
      is_predefined: !!verse.is_predefined,
      // Track A / A2c — display only, and null unless RORA_FOUNDING_ENABLED.
      founding_at: foundingAtFor(verse),
      // 2.2.19n S10 (N26): what the info sheet explains in plain sentences. The recipe comes from the compiled
      // manifest (every user-made Verse's template_key is aesthetic_club, so it never names one).
      recipe_key: previewRecipeKey(verse, isPredefinedVerse),
      created_at: verse.created_at || null,
      member_count: Number.isSafeInteger(Number(memberCount)) ? Number(memberCount) : null,
      post_count: Number.isSafeInteger(Number(postCount)) && postCount != null ? Number(postCount) : null,
      last_activity_at: lastActivityAt || null,
      like_count: verseLikeCount,
      join_mode: verseAccessClass(verse, previewRecipeKey(verse, isPredefinedVerse)).joinMode,
    },
    showcase: {
      title: showcaseTitle,
      tagline: showcaseTagline,
      description: showcaseDescription,
      heroImageUrl,
      backgroundImageUrl,
      heroImagePosition: showcase.heroImagePosition || null,
      backgroundImagePosition: showcase.backgroundImagePosition || null,
      browseAnimationUrl,
      stats: showcaseStats.length > 0 ? showcaseStats : fallbackStats,
    },
    // MAIN-B5 C5-2.09: a viewer outside the owner's profile-post audience
    // gets the anonymous author, never the owner (decided in Main).
    author: authorAnonymity?.author ? authorAnonymity.author : authorProfile ? {
      ...authorProfile,
      description: authorDescription || null,
    } : null,
    ...(authorAnonymity?.ownerTools ? { anonymousAuthor: authorAnonymity.ownerTools.anonymousAuthor } : {}),
    stats: {
      memberCount,
      roomCount,
      likeCount,
      ...(likeCount == null ? { countsUnavailable: true } : {}),
      lastActivityAt,
    },
    product: {
      // PHASE 10B-A3 Task 6 — explicit blockMode in preview so the
      // creation flow renders predefined vs self-verse contracts
      // honestly without re-deriving the boolean in the UI.
      blockMode: verse?.compiled_payload?.manifest?.kind === "self-verse"
        ? "self_verse"
        : "predefined",
      verseTypeLiteral: verse?.compiled_payload?.manifest?.verseType
        || (isPredefinedVerse ? verse?.template_key || null : "self_verse"),
      archetype: verse?.compiled_payload?.manifest?.runtime?.archetype || null,
      styleProfile: verse?.compiled_payload?.manifest?.runtime?.styleProfile || null,
      defaultSurface: verse?.compiled_payload?.manifest?.runtime?.defaultSurface || 'feed',
      capabilities: verse?.compiled_payload?.manifest?.capabilities || {},
      surfaces: Array.isArray(verse?.compiled_payload?.manifest?.surfaces)
        ? verse.compiled_payload.manifest.surfaces
        : [],
      // PHASE 10B-A2 Task 8 — preview payload exposes the
      // archetype-defining product differences so the preview surface
      // can render distinct layouts/posture per archetype:
      //   - regionPolicy gives the layout shape and accepted block roles.
      //   - behaviors[] declares the active feed/board/community/onboarding
      //     policies that drive distinct frontend behavior.
      //   - supportAttachment summarizes which Rora platform services
      //     are attached to this verse.
      regionPolicy: verse?.compiled_payload?.manifest?.runtime?.regionPolicy || null,
      behaviors: Array.isArray(verse?.compiled_payload?.manifest?.behaviors)
        ? verse.compiled_payload.manifest.behaviors.map((b) => ({
            id: b?.id || null,
            kind: b?.kind || null,
            policy: b?.policy && typeof b.policy === "object" ? { ...b.policy } : null,
          }))
        : [],
      supportAttachment: buildVerseSupportAttachment(verse, { adminPolicy: await loadSupportPolicy() }),
    },
    viewer: {
      authenticated: !!userId,
      isOwner,
      isMember,
      cta,
    },
    lifecycle: dormancy ? {
      state: "dormant",
      kind: dormancy.lifecycle_kind,
      startedAt: dormancy.started_at,
      restoreAfter: dormancy.restore_after,
      ownerDeleted: dormancy.resolution === "owner_deleted",
    } : null,
  };
}

function extFromMime(mime) {
  const t = String(mime || "").toLowerCase().trim();
  const map = {
    "application/pdf": ".pdf",
    "application/json": ".json",
    "application/zip": ".zip",
    "application/x-zip-compressed": ".zip",
    "application/x-rar-compressed": ".rar",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "application/vnd.ms-excel": ".xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
    "application/vnd.ms-powerpoint": ".ppt",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
    "text/plain": ".txt",
  };
  if (map[t]) return map[t];
  if (t.startsWith("image/")) return `.${t.slice(6)}`;
  if (t.startsWith("video/")) return `.${t.slice(6)}`;
  if (t.startsWith("audio/")) return `.${t.slice(6)}`;
  return "";
}

function normalizeStoredChatMediaType(rawType) {
  const type = String(rawType || "").trim().toLowerCase();
  if (!type) return null;
  // GIF provider sends carry a remote URL plus this semantic type rather than
  // an upload MIME. Preserve it so every native client (including Main's Look
  // Into projection) can render extensionless provider URLs as animated media.
  if (type === "gif") return "gif";
  if (type.startsWith("image/")) return type;
  if (type.startsWith("video/")) return type;
  if (type.startsWith("audio/")) return type;
  // Non-media files can still be rendered from URL/filename; keep DB value conservative.
  return null;
}

function parseHttpOrigin(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.origin;
  } catch {
    return "";
  }
}

function publicOriginFromReq(req) {
  const configuredOrigin = parseHttpOrigin(
    process.env.BACKEND_PUBLIC_ORIGIN
    || process.env.BACKEND_PUBLIC_URL
    || process.env.INTERNAL_API_URL
  );
  if (configuredOrigin) return configuredOrigin;

  const isProduction = String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
  if (!isProduction) {
    const forwarded = String(req?.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
    const proto = forwarded || req?.protocol || "http";
    const host = req?.get?.("host") || "localhost:5000";
    return `${proto}://${host}`;
  }

  const port = Number(process.env.PORT) || 5000;
  return `http://localhost:${port}`;
}

async function uploadChatAttachmentWithFallback({ req, file, folder }) {
  if (!file) return { publicUrl: null, mediaType: null };

  try {
    const uploaded = await uploadToBucket({ file, folder, ownerId: req.user?.id || req.session?.user?.id });
    return {
      publicUrl: uploaded?.publicUrl || null,
      mediaType: file?.mimetype || null,
      storageProvider: "supabase",
      storageBucket: process.env.SUPABASE_MEDIA_BUCKET || "rora-media",
      storageObjectKey: uploaded?.objectKey || null,
      mediaId: uploaded?.mediaId || null,
      // The exact staged bytes (re-encoded by prepareUploadBytes), their
      // authoritative MIME and class: what a media admission binds to.
      sha256: uploaded?.sha256 || null,
      mime: uploaded?.mime || null,
      bytes: uploaded?.bytes ?? null,
      mediaClass: uploaded?.mediaClass || null,
      admissionObject: admissionObjectFromUpload(uploaded),
    };
  } catch (bucketErr) {
    logger.warn({ err: bucketErr, context: "uploadChatAttachment" }, "Protected attachment upload failed");
    throw bucketErr;
  }
}

async function cleanupStoredChatMedia(row, expectedSupabasePrefix) {
  const provider = String(row?.media_storage_provider || "").trim();
  const key = String(row?.media_storage_object_key || "").trim();
  if (!provider || !key) return;
  if (provider === "supabase") {
    const bucket = String(row?.media_storage_bucket || "");
    const expectedBucket = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";
    if (bucket === expectedBucket && key.startsWith(expectedSupabasePrefix)) {
      await deleteResourceObject({ bucket, objectKey: key });
    }
    return;
  }
  if (provider === "local" && key.startsWith(`uploads/chat/${expectedSupabasePrefix}`)) {
    const root = path.resolve(__dirname, "..", "uploads", "chat");
    const absolute = path.resolve(__dirname, "..", key);
    if (!absolute.startsWith(`${root}${path.sep}`)) return;
    try { await fs.unlink(absolute); } catch (error) {
      if (error?.code !== "ENOENT") logger.warn({ err: error, context: "cleanupStoredChatMedia", key }, "Chat media cleanup failed");
    }
  }
}

function _keywordVariants(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw) return [];

  const spaced = raw.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  const compact = spaced.replace(/\s+/g, "");
  return [...new Set([raw, spaced, compact].filter(Boolean))];
}

function _buildAestheticKW(aesthetics) {
  return (aesthetics || []).map((a) => {
    const keywords = [
      ..._keywordVariants(a.id),
      ..._keywordVariants(a.title),
      ...(a.keywords || []).flatMap(_keywordVariants),
    ];

    return {
      id: a.id,
      tokens: new Set(
        keywords
          .filter((kw) => kw && !String(kw).includes(" "))
          .map((kw) => String(kw).toLowerCase())
      ),
      phrases: keywords
        .filter((kw) => kw && String(kw).includes(" "))
        .map((kw) => String(kw).toLowerCase()),
    };
  });
}

function pickAestheticSeedImage(row) {
  const meta = row?.meta && typeof row.meta === "object" ? row.meta : {};
  return [
    row?.image,
    row?.image_url,
    row?.imageUrl,
    row?.display_image_url,
    row?.displayImageUrl,
    row?.representative_image_url,
    row?.representativeImageUrl,
    meta?.image,
    meta?.image_url,
    meta?.imageUrl,
    meta?.representative_image_url,
    meta?.representativeImageUrl,
    meta?.preview_image_url,
    meta?.previewImageUrl,
    meta?.top_clip_image_url,
    meta?.topClipImageUrl,
  ].find((value) => typeof value === "string" && value.trim()) || null;
}

async function refreshAestheticsIfNeeded() {
  if (Date.now() - _lastAestheticRefresh < AESTHETIC_REFRESH_INTERVAL) return;
  try {
    const rows = await verseModel.getActiveCanonicalAesthetics("aesthetics");
    if (rows?.length) {
      _aesthetics = rows.map((r) => ({
        id: r.seed_key,
        keywords: Array.isArray(r.seed_tags) ? r.seed_tags : [],
        title: r.title || r.seed_key,
        subtitle: r.subtitle || "",
        image: pickAestheticSeedImage(r),
        meta: r.meta || {},
        seed_emb: r.seed_emb || null,
      }));
      _aestheticIds = _aesthetics.map((a) => a.id);
      _aestheticKW = _buildAestheticKW(_aesthetics);
    }
    _lastAestheticRefresh = Date.now();
  } catch (e) {
    logger.error({ err: e, context: 'refreshAestheticsIfNeeded' }, 'Aesthetics registry refresh failed');
    // keep stale cache, retry next time
  }
}

//vector utilities functions
function emptyVec() {
  const v = {};
  for (const id of _aestheticIds) v[id] = 0;
  return v;
}

function normalizeVec(vec) {
  let sum = 0;
  for (const k of Object.keys(vec)) sum += Math.max(0, Number(vec[k] || 0));

  const out = {};
  if (sum <= 0) {
    for (const k of Object.keys(vec)) out[k] = 0;
    return out;
  }

  for (const k of Object.keys(vec)) {
    out[k] = Math.max(0, Number(vec[k] || 0)) / sum;
  }
  return out;
}


function dot(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) {
    let s = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) s += (Number(a[i] || 0) * Number(b[i] || 0));
    return s;
  }

  let s = 0;
  for (const k of Object.keys(a || {})) {
    s += Number(a?.[k] || 0) * Number(b?.[k] || 0);
  }
  return s;
}

function topAesthetics(vec, n = 2) {
  return Object.entries(vec || {})
    .filter(([,v]) => Number(v) > 0)
    .sort((a,b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

function extractTextSignals(post) {
  if (!post) return "";

  const rawText =
    post.tweet ??
    post.text_content ??
    post.textContent ??
    post.caption ??
    post.text ??
    post.content ??
    post.body ??
    post.title ??
    "";

  const caption = String(rawText).toLowerCase();

  let hashtagsArr = [];
  if (Array.isArray(post.hashtags)) hashtagsArr = post.hashtags;
  else if (typeof post.hashtags === "string") hashtagsArr = post.hashtags.split(",");
  else if (Array.isArray(post.tags)) hashtagsArr = post.tags;
  else if (typeof post.tags === "string") hashtagsArr = post.tags.split(",");

  const hashtags = hashtagsArr
    .map((x) => String(x).trim().replace(/^#/, ""))
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const directAestheticHints = [];
  const pushDirectHint = (value) => {
    const s = String(value || "").trim();
    if (s) directAestheticHints.push(s);
  };

  pushDirectHint(post.aesthetic_id);
  pushDirectHint(post.aestheticId);
  pushDirectHint(post.top_aesthetic);
  pushDirectHint(post.topAesthetic);
  pushDirectHint(post.primary_aesthetic);
  pushDirectHint(post.primaryAesthetic);

  const rawTopAesthetics = post.top_aesthetics ?? post.topAesthetics ?? null;
  if (Array.isArray(rawTopAesthetics)) {
    for (const entry of rawTopAesthetics) {
      if (typeof entry === "string") {
        pushDirectHint(entry);
        continue;
      }
      if (entry && typeof entry === "object") {
        pushDirectHint(entry.id);
        pushDirectHint(entry.label);
        pushDirectHint(entry.title);
        pushDirectHint(entry.name);
      }
    }
  }

  const rawAestheticTags = post.aesthetic_tags ?? post.aestheticTags ?? null;
  if (Array.isArray(rawAestheticTags)) {
    for (const tag of rawAestheticTags) pushDirectHint(tag);
  } else if (typeof rawAestheticTags === "string") {
    rawAestheticTags
      .split(",")
      .map((x) => String(x).trim())
      .filter(Boolean)
      .forEach(pushDirectHint);
  }

  const directAestheticText = directAestheticHints
    .join(" ")
    .toLowerCase()
    .replace(/[^\w\s#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const mediaHints = [];
  const media = post.media;

  if (typeof media === "string" && media) {
    mediaHints.push(media);
  } else if (Array.isArray(media)) {
    for (const m of media) {
      if (!m) continue;
      if (typeof m === "string") mediaHints.push(m);
      else if (typeof m === "object") {
        if (m.url) mediaHints.push(m.url);
        if (m.src) mediaHints.push(m.src);
        if (m.alt) mediaHints.push(m.alt);
      }
    }
  } else if (media && typeof media === "object") {
    if (media.url) mediaHints.push(media.url);
    if (media.src) mediaHints.push(media.src);
    if (media.alt) mediaHints.push(media.alt);
  }

  const mediaText = mediaHints
    .join(" ")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\w\s#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const meta = post.metadata && typeof post.metadata === "object" ? post.metadata : null;

  const metaHints = [];

  const vibeTags = meta?.vibeTags;
  if (Array.isArray(vibeTags)) {
    for (const t of vibeTags) {
      const s = String(t || "").trim();
      if (s) metaHints.push(s);
    }
  }

  const primary = meta?.primaryAesthetic;
  if (typeof primary === "string" && primary.trim()) {
    metaHints.push(primary.trim());
  }

  // optional: mood/location/style layout can be helpful signals
  const mood = meta?.mood;
  if (typeof mood === "string" && mood.trim()) metaHints.push(mood.trim());

  const location = meta?.location;
  if (typeof location === "string" && location.trim()) metaHints.push(location.trim());

  const layout = meta?.style?.layout;
  if (typeof layout === "string" && layout.trim()) metaHints.push(layout.trim());

  const metaText = metaHints
    .join(" ")
    .toLowerCase()
    .replace(/[^\w\s#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Return combined signals
  return `${caption} ${hashtags} ${directAestheticText} ${mediaText} ${metaText}`
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeSignals(text) {
  // keep # for hashtags; strip urls; normalize punctuation
  const clean = String(text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\w\s#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return { clean: "", tokens: new Set() };

  const tokens = new Set(
    clean
      .split(" ")
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => t.replace(/^#/, "")) // normalize hashtags
  );

  return { clean, tokens };
}

function computeAestheticVec(post) {
  const text = extractTextSignals(post);
  const v = emptyVec();
  if (!text) return v;

  const { clean, tokens } = tokenizeSignals(text);
  if (!clean) return v;

  let total = 0;

  for (const a of _aestheticKW) {
    let score = 0;

    // token matches
    for (const kw of a.tokens) {
      if (tokens.has(kw)) score += 1;
    }

    // phrase matches (still includes, but fewer)
    for (const ph of a.phrases) {
      if (clean.includes(ph)) score += 1;
    }

    if (score > 0) {
      v[a.id] = score;
      total += score;
    }
  }

  // Guard: if barely any signal, don't normalize into fake certainty
  // return empty vec => post won't match any aesthetic filters and won't dominate similarity
  if (total < 1) return emptyVec();

  return normalizeVec(v);
}

// Embeddings worker 
// We keep embeddings in pgvector columns, but Node treats them as plain arrays/strings.
// The Python worker does heavy compute; Node only calls it for query/text embeddings and queues jobs.

const EMBED_WORKER_URL = process.env.EMBED_WORKER_URL || process.env.RORA_EMBED_WORKER_URL || "";
// The token is read under several names on purpose. The worker itself accepts
// AUTH_TOKEN or EMBED_WORKER_TOKEN (rora_embed_worker.py:79), the URL above
// already accepts two names, and deployments in this project supply EMBED_TOKEN.
// Reading only one of them meant the Authorization header was omitted entirely
// and every embed call returned 401 "Missing Authorization header" — a silent
// auth failure that presents as a queue that will not drain.
const EMBED_WORKER_TOKEN =
  process.env.EMBED_WORKER_TOKEN
  || process.env.EMBED_TOKEN
  || process.env.AUTH_TOKEN
  || "";

function toVectorLiteral(arr) {
  // Postgres pgvector literal format: '[0.1,0.2,...]'
  if (!Array.isArray(arr) || arr.length === 0) return null;
  // keep it compact but deterministic
  return "[" + arr.map(v => {
    const n = Number(v);
    if (!Number.isFinite(n)) return "0";
    // 6 decimals is plenty; CLIP embeddings are noisy anyway
    return n.toFixed(6);
  }).join(",") + "]";
}

function parseVectorLiteral(v) {
  if (!v) return null;
  if (Array.isArray(v)) return v.map((x) => Number(x));
  if (typeof v !== "string") return null;

  const s = v.trim();
  if (!s.startsWith("[") || !s.endsWith("]")) return null;

  const body = s.slice(1, -1).trim();
  if (!body) return [];

  const arr = body.split(",").map((x) => Number(x.trim()));
  if (arr.some((n) => !Number.isFinite(n))) return null;
  return arr;
}


function l2Normalize(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return arr;
  let sum = 0;
  for (const x of arr) sum += x * x;
  const norm = Math.sqrt(sum) || 1;
  return arr.map(x => x / norm);
}

function blendEmb(oldEmb, targetEmb, alpha) {
  if (!Array.isArray(targetEmb) || targetEmb.length === 0) return oldEmb;

  const t = l2Normalize(targetEmb);
  const o = Array.isArray(oldEmb) && oldEmb.length === t.length ? oldEmb : null;
  if (!o) return t.slice();

  const sign = Number(alpha) < 0 ? -1 : 1;
  const a = Math.min(0.35, Math.abs(Number(alpha) || 0));
  const keep = 1 - a;

  const out = new Array(t.length);
  for (let i = 0; i < t.length; i++) out[i] = (o[i] * keep) + (t[i] * a * sign);
  return l2Normalize(out);
}

// Wave 2: Core taste decay (75-day half-life)
const CORE_HALF_LIFE_DAYS = 75;

function applyTasteDecay(profile) {
  const now = Date.now();
  const lastUpdate = profile?.last_taste_update_at
    ? new Date(profile.last_taste_update_at).getTime()
    : null;

  if (!lastUpdate || !Number.isFinite(lastUpdate)) return false;

  const dtDays = (now - lastUpdate) / (1000 * 60 * 60 * 24);
  if (dtDays < 0.01) return false; // skip if < ~15 min

  const decayFactor = Math.exp(-dtDays * Math.LN2 / CORE_HALF_LIFE_DAYS);

  // Decay taste_emb
  const tasteEmb = parseVectorLiteral(profile.taste_emb);
  if (Array.isArray(tasteEmb) && tasteEmb.length > 0) {
    for (let i = 0; i < tasteEmb.length; i++) tasteEmb[i] *= decayFactor;
    profile._decayedTasteEmb = tasteEmb;
  }

  // Decay taste_vec (keyword space)
  const tv = profile.taste_vec;
  if (tv && typeof tv === "object") {
    for (const k of Object.keys(tv)) {
      tv[k] = (Number(tv[k]) || 0) * decayFactor;
    }
  }

  return true;
}

// Wave 2: Classify embedding against canonical seed_embs
function classifyEmbAgainstCanonicals(emb, canonicals) {
  if (!Array.isArray(emb) || emb.length === 0 || !Array.isArray(canonicals)) return null;

  const normalized = l2Normalize(emb);
  const similarities = [];

  for (const c of canonicals) {
    const seedEmb = parseVectorLiteral(c.seed_emb);
    if (!Array.isArray(seedEmb) || seedEmb.length !== normalized.length) continue;
    const seedNorm = l2Normalize(seedEmb);
    const sim = dot(normalized, seedNorm);
    similarities.push({ slug: c.id || c.seed_key, sim });
  }

  similarities.sort((a, b) => b.sim - a.sim);

  return {
    primary: similarities[0] || null,
    top3: similarities.slice(0, 3),
    all: similarities,
  };
}

// Wave 2: Build a taste vector from embedding classification
// This converts embedding-space classification into keyword-space format
// so the existing identity derivation pipeline can consume it
// Release 2.2.17 (owner item 12): sharpened before it is normalised (trackerEmbeddingTaste.js). Normalising the raw
// similarities gave ~100 near-equal shares, so the core's confidence never reached "ready".
function embClassificationToTasteVec(classification) {
  if (!classification?.all?.length) return {};
  return embSimilaritiesToTasteVec(classification.all, TRACKER_CONFIG?.v2?.embedding || {});
}

// Wave 2: Compute lately taste embedding from recent events
function computeLatelyTasteEmb(recentEvents, featureByPostId, maxAgeDays = 10, halfLifeHours = 30) {
  const eventsCfg = TRACKER_CONFIG?.v2?.events || {};
  const defaultWeight = Number(eventsCfg.default ?? 0.08) || 0.08;
  const now = Date.now();
  const latelyEmb = new Float64Array(512).fill(0);
  let totalWeight = 0;
  let eventsUsed = 0;

  for (const evt of recentEvents || []) {
    const createdAt = evt?.created_at || evt?.createdAt;
    const atMs = createdAt ? Date.parse(String(createdAt)) : now;
    if (!Number.isFinite(atMs)) continue;

    const ageHours = Math.max(0, (now - atMs) / 3600000);
    const ageDays = ageHours / 24;
    if (ageDays > maxAgeDays) continue;

    const timeDecay = Math.exp(-ageHours * Math.LN2 / halfLifeHours);
    const rawWeight = Number(eventsCfg[evt?.event_type] ?? defaultWeight);
    const eventWeight = Number.isFinite(rawWeight) ? rawWeight : defaultWeight;
    const weight = eventWeight * timeDecay;

    const feat = featureByPostId?.get(String(evt?.post_id || ""));
    const postEmb = parseVectorLiteral(feat?.img_emb) || parseVectorLiteral(feat?.txt_emb);
    if (!Array.isArray(postEmb) || postEmb.length !== 512) continue;

    const norm = l2Normalize(postEmb);
    for (let i = 0; i < 512; i++) latelyEmb[i] += weight * norm[i];
    totalWeight += Math.abs(weight);
    eventsUsed += 1;
  }

  // L2 normalize result
  let mag = 0;
  for (let i = 0; i < 512; i++) mag += latelyEmb[i] * latelyEmb[i];
  mag = Math.sqrt(mag);
  if (mag > 0) {
    for (let i = 0; i < 512; i++) latelyEmb[i] /= mag;
  }

  return { emb: Array.from(latelyEmb), totalWeight, eventsUsed };
}

/**
 * Release 2.2.19 (owner item 4): "Lately" as the posts themselves read. Each event's post counts for its own top
 * aesthetic (the embedding worker's label, the one the tracker shows on the post; else its nearest canonical) and that
 * aesthetic gets the event's weight (its type's weight, decayed by the Lately half-life). Before, Lately classified the decayed MEAN embedding of
 * the window, and the mean of many different posts lands nearest a broad aesthetic: on account 28 the mean said boho
 * (14.7%, scene 12.4%, goth 11.4%) while the posts' own top aesthetics said goth (18.7%, scene 12.1%, boho 10.6%), so
 * "Lately: <x>" sat over posts labelled with other aesthetics. Returns shares summing to 1 over aesthetics with a
 * positive vote (a "hide" subtracts), the top three, and the events used. Pure.
 */
export function computeLatelyTopVote(recentEvents, featureByPostId, canonicals, maxAgeDays = 10, halfLifeHours = 30) {
  const eventsCfg = TRACKER_CONFIG?.v2?.events || {};
  const defaultWeight = Number(eventsCfg.default ?? 0.08) || 0.08;
  const seeds = [];
  for (const c of Array.isArray(canonicals) ? canonicals : []) {
    const seed = parseVectorLiteral(c?.seed_emb);
    if (Array.isArray(seed) && seed.length === 512) seeds.push({ slug: c.id || c.seed_key, v: l2Normalize(seed) });
  }
  const empty = { tasteVec: {}, top3: [], eventsUsed: 0 };
  const topByPost = new Map();
  const topOf = (postId) => {
    if (topByPost.has(postId)) return topByPost.get(postId);
    const feat = featureByPostId?.get(postId);
    // The label the tracker shows on the post (the embedding worker's classification) when it has one.
    const labelled = String(feat?.top_aesthetic || "").trim();
    if (labelled) { const known = { slug: labelled, sim: Number(feat?.top_aesthetic_sim) || null }; topByPost.set(postId, known); return known; }
    const emb = parseVectorLiteral(feat?.img_emb) || parseVectorLiteral(feat?.txt_emb);
    let best = null;
    if (seeds.length && Array.isArray(emb) && emb.length === 512) {
      const v = l2Normalize(emb);
      for (const seed of seeds) { const sim = dot(v, seed.v); if (!best || sim > best.sim) best = { slug: seed.slug, sim }; }
    }
    topByPost.set(postId, best);
    return best;
  };
  const now = Date.now();
  const votes = new Map();
  let eventsUsed = 0;
  for (const evt of recentEvents || []) {
    const createdAt = evt?.created_at || evt?.createdAt;
    const atMs = createdAt ? Date.parse(String(createdAt)) : now;
    if (!Number.isFinite(atMs)) continue;
    const ageHours = Math.max(0, (now - atMs) / 3600000);
    if (ageHours / 24 > maxAgeDays) continue;
    const top = topOf(String(evt?.post_id || ""));
    if (!top?.slug) continue;
    const rawWeight = Number(eventsCfg[evt?.event_type] ?? defaultWeight);
    const weight = (Number.isFinite(rawWeight) ? rawWeight : defaultWeight) * Math.exp(-ageHours * Math.LN2 / halfLifeHours);
    votes.set(top.slug, (votes.get(top.slug) || 0) + weight);
    eventsUsed += 1;
  }
  const positive = [...votes].filter(([, w]) => w > 0);
  const total = positive.reduce((acc, [, w]) => acc + w, 0);
  if (!(total > 0)) return { ...empty, eventsUsed };
  const ranked = positive.map(([slug, w]) => ({ slug, share: w / total })).sort((a, b) => b.share - a.share);
  return {
    tasteVec: Object.fromEntries(ranked.map(({ slug, share }) => [slug, Number(share.toFixed(6))])),
    top3: ranked.slice(0, 3).map(({ slug, share }) => ({ slug, sim: Number(share.toFixed(4)) })),
    eventsUsed,
  };
}

//CLIP helpers
function getAestheticPrompt(aestheticId) {
  const a = (_aesthetics || []).find((x) => x.id === aestheticId);
  if (!a) return String(aestheticId || "").trim();

  // A text prompt that CLIP can actually understand
  return [a.id, ...(a.keywords || [])].join(" ").trim();
}

function getFeatEmbedding(feat) {
  // prefer image embedding, fallback to text embedding
  const raw =
    parseVectorLiteral(feat?.img_emb) ||
    parseVectorLiteral(feat?.txt_emb) ||
    null;

  if (!Array.isArray(raw) || raw.length < 32) return null;
  return l2Normalize(raw);
}

function isSameDim(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.length >= 32;
}

// Feature reads are chunked because the id list rides in a PostgREST `in.()`
// filter and a whole feed pool would overflow the request line. The chunks
// cover disjoint id sets and every caller indexes the result by `post_id`, so
// they are independent reads and their order does not matter. Issuing them one
// after another made the wait the SUM of the chunk latencies; on the Aesthetic
// Verse pool (1,000 posts capped by PostgREST, 3 chunks of ~3.8 MB each) that
// was measured at ~2.9 s of purely serial provider wait per request. They are
// now issued with bounded concurrency, so the wait is the MAX instead.
//
// Concurrency is bounded rather than unbounded so a large pool cannot open an
// arbitrary number of simultaneous provider connections. A failing chunk still
// rejects the whole call exactly as the serial loop did.
const FEED_FEATURE_CHUNK_CONCURRENCY = 4;

async function chunkedGetFeedPostFeatures(postIds, verseType, chunkSize = 400) {
  const ids = Array.isArray(postIds) ? postIds : [];
  if (!ids.length) return [];

  const chunks = [];
  for (let i = 0; i < ids.length; i += chunkSize) {
    chunks.push(ids.slice(i, i + chunkSize));
  }

  const out = [];
  for (let i = 0; i < chunks.length; i += FEED_FEATURE_CHUNK_CONCURRENCY) {
    const wave = await Promise.all(
      chunks
        .slice(i, i + FEED_FEATURE_CHUNK_CONCURRENCY)
        .map((chunk) => verseModel.getFeedPostFeatures(chunk, verseType))
    );
    for (const rows of wave) {
      if (Array.isArray(rows)) out.push(...rows);
    }
  }
  return out;
}

//Activity helpers
async function recordCommentActivity({
  actorUserId,
  postId,
  commentId,
  verseType,
  verseId = null,
  commentText,
  traceId,
}) {
  const t0 = Date.now();

  // actor subaccount (required)
  const actorSubAcc = await fetchSubAccountUserForRequest({
    userId: actorUserId,
    verseType,
    verseId,
  });
  if (!actorSubAcc?.id) {
    logActivityDebug(traceId, "warn", "recordCommentActivity.skip", {
      reason: "actorSubAcc_missing",
      ctx: { verseType, postId, actorUserId },
    });
    return null;
  }

  // owner meta (best source of truth)
  let ownerUserId = null;
  let ownerSubAccId = null;

  try {
    const meta = await verseModel.getPostOwnerMeta({ postId: Number(postId) });
    ownerUserId = meta?.ownerUserId ?? null;
    ownerSubAccId = meta?.ownerSubAccId ?? null;
  } catch (err) {
    logActivityDebug(traceId, "error", "recordCommentActivity.ownerMeta.error", {
      ctx: { postId, verseType },
      err,
    });
  }

  // fallback: if we only got ownerUserId, resolve their subacc
  if (!ownerSubAccId && ownerUserId) {
    try {
      const ownerSub = await fetchSubAccountUserForRequest({
        userId: ownerUserId,
        verseType,
        verseId,
      });
      ownerSubAccId = ownerSub?.id ?? null;
    } catch (err) {
      logActivityDebug(traceId, "error", "recordCommentActivity.ownerSubAcc.error", {
        ctx: { postId, verseType, ownerUserId },
        err,
      });
    }
  }

  const recipientSubAccId = ownerSubAccId;

  // PLATFORM-SWEEP 2.2.8 (owner): the official @rora account is never notified (its curated posts).
  if (await isOfficialSystemAuthor(ownerUserId)) {
    logActivityDebug(traceId, "info", "recordCommentActivity.skip", { reason: "system_author", ctx: { verseType, postId } });
    return null;
  }

  if (!recipientSubAccId) {
    logActivityDebug(traceId, "warn", "recordCommentActivity.skip", {
      reason: "recipient_missing",
      ms: Date.now() - t0,
      ctx: { verseType, postId, ownerUserId, ownerSubAccId },
    });
    return null;
  }

  // don't notify yourself
  if (String(recipientSubAccId) === String(actorSubAcc.id)) return null;

  const dedupeKey = makeDedupeKey({
    verseType,
    activityType: "comment_post",
    objectType: "post",
    objectId: Number(postId),
    windowSec: ACTIVITY_ROLLUP_WINDOW_SEC,
  });

  // optional: rollup actors
  let actors = [subAccToActor(actorSubAcc)];
  try {
    const existing = await verseModel.getActivityByDedupeKey({
      verseType,
      recipientSubAccId: Number(recipientSubAccId),
      dedupeKey,
    });
    const prevActors =
      Array.isArray(existing?.payload?.actors) ? existing.payload.actors :
      existing?.payload?.actor ? [existing.payload.actor] :
      [];
    actors = mergeActors(prevActors, subAccToActor(actorSubAcc), 3);
  } catch (_) {}

  const row = await verseModel.upsertCommentPostActivity({
    verseType,
    recipientSubAccId: Number(recipientSubAccId),
    actorSubAccId: Number(actorSubAcc.id),
    postId: Number(postId),
    commentId: commentId ? Number(commentId) : null,
    commentPreview: String(commentText || "").slice(0, 280),
    actor: subAccToActor(actorSubAcc),
    actors,
    intent: {
      type: "OPEN_POST_FOCUS",
      payload: { postId: Number(postId), verseType, initialLeftView: "comments" },
    },
    dedupeKey,
  });

  logActivityDebug(traceId, row?.id ? "info" : "warn", "recordCommentActivity.write.done", {
    ms: Date.now() - t0,
    ctx: { verseType, postId, activityId: row?.id ?? null },
  });

  return row;
}

//emergent styles

function parseSeedPostId(seedText) {
  const s = typeof seedText === "string" ? seedText.trim() : "";
  const m = s.match(/^__post:(\d+)$/);
  return m ? Number(m[1]) : null;
}

function toTitle(s) {
  const x = String(s || "").trim();
  if (!x) return "";
  return x
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

const EMERGENT_CAPTION_STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "into", "this", "that", "these", "those",
  "your", "you", "are", "was", "were", "have", "has", "had", "just", "really",
  "very", "more", "most", "less", "some", "any", "all", "new", "vibe", "aesthetic",
  "look", "looks", "feels", "feel", "style", "styled", "post", "today", "tonight",
  "mine", "ours", "their", "them", "they", "about", "over", "under", "around",
]);

function emergentCaptionKeywords(post, limit = 2) {
  const caption = String(pickCaptionFromPost(post) || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[#@]/g, " ")
    .replace(/[^a-z0-9\s-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!caption) return [];

  const out = [];
  const seen = new Set();
  for (const raw of caption.split(" ")) {
    const tok = String(raw || "").trim();
    if (!tok) continue;
    if (tok.length < 4) continue;
    if (/^\d+$/.test(tok)) continue;
    if (EMERGENT_CAPTION_STOPWORDS.has(tok)) continue;
    if (seen.has(tok)) continue;
    seen.add(tok);
    out.push(toTitle(tok));
    if (out.length >= Math.max(1, Number(limit) || 1)) break;
  }
  return out;
}

function buildEmergentSeedTitle({ post = null, topIds = [] } = {}) {
  const tops = Array.isArray(topIds) ? topIds.filter(Boolean) : [];
  const labels = tops
    .slice(0, 2)
    .map((id) => resolveAestheticLabel(id) || toTitle(id))
    .filter(Boolean);

  if (labels.length >= 2) return `${labels[0]} × ${labels[1]}`;

  if (labels.length === 1) {
    const kws = emergentCaptionKeywords(post, 1);
    if (kws.length) return `${labels[0]} ${kws[0]}`;
    return labels[0];
  }

  const kws = emergentCaptionKeywords(post, 2);
  if (kws.length >= 2) return `${kws[0]} ${kws[1]}`;
  if (kws.length === 1) return `${kws[0]} Mood`;

  return "Emergent Mix";
}

function pickCoverUrlFromPost(p) {
  const pickFromMediaObject = (obj) =>
    obj?.publicUrl ||
    obj?.public_url ||
    obj?.url ||
    obj?.image ||
    obj?.src ||
    obj?.path ||
    obj?.mediaUrl ||
    obj?.media_url ||
    obj?.thumbnail_url ||
    obj?.thumbUrl ||
    obj?.thumb ||
    null;

  const m = p?.media;
  if (!m) {
    return (
      p?.image ||
      p?.publicUrl ||
      p?.public_url ||
      p?.image_url ||
      p?.thumbnail_url ||
      p?.media_url ||
      p?.mediaUrl ||
      p?.cover_url ||
      p?.coverUrl ||
      null
    );
  }

  let arr = m;
  if (typeof m === "string") {
    try { arr = JSON.parse(m); } catch { arr = null; }
  }
  if (!Array.isArray(arr) || arr.length === 0) {
    return (
      p?.image ||
      p?.publicUrl ||
      p?.public_url ||
      p?.image_url ||
      p?.thumbnail_url ||
      p?.media_url ||
      p?.mediaUrl ||
      p?.cover_url ||
      p?.coverUrl ||
      null
    );
  }

  const cover = arr.find((x) => x?.isCover) || arr[0];
  if (typeof cover === "string") return cover;
  return pickFromMediaObject(cover);
}

function pickCaptionFromPost(p) {
  return (
    p?.text_content ??
    p?.textContent ??
    p?.caption ??
    p?.text ??
    ""
  );
}

function pickUserHandleFromPost(p) {
  return (
    p?.user_profile?.username ||
    p?.userProfile?.username ||
    p?.user_handle ||
    p?.userHandle ||
    "anon"
  );
}

function pickPostIdFromPost(p) {
  const raw =
    p?.post_id ??
    p?.postId ??
    p?.postID ??
    p?.id ??
    null;

  if (raw == null) return null;
  const n = Number(raw);
  if (Number.isFinite(n) && n > 0) return Math.trunc(n);

  const s = String(raw).trim();
  return s || null;
}

function engagementScore(p) {
  const likes = Number(p?.like_count || p?.likes_count || 0);
  const comments = Number(p?.comment_count || 0);
  const views = Number(p?.view_count || 0);

  // log keeps it sane
  return (Math.log1p(likes) * 0.70) + (Math.log1p(comments) * 0.35) + (Math.log1p(views) * 0.10);
}

function postCreatedAtMs(post, fallbackMs = Date.now()) {
  const ms = Number(new Date(post?.created_at || post?.createdAt || 0).getTime());
  return Number.isFinite(ms) && ms > 0 ? ms : fallbackMs;
}

function postPoolScore(post, nowMs = Date.now()) {
  const createdAtMs = postCreatedAtMs(post, nowMs);
  const ageHours = Math.max(0, (nowMs - createdAtMs) / 36e5);
  const recency = Math.exp(-ageHours / 120);
  const engagement = Math.min(1, engagementScore(post) / 6);
  return (recency * 0.78) + (engagement * 0.22);
}

function selectPostCandidatePool(posts = [], {
  limit = 1400,
  preferLatest = false,
  pinnedPostIds = [],
} = {}) {
  const all = Array.isArray(posts) ? posts : [];
  const lim = Math.max(1, Number(limit) || 1);
  if (all.length <= lim) return all;

  const pinned = new Set((pinnedPostIds || []).map((x) => String(x)));
  const pinnedRows = [];
  const rest = [];
  for (const p of all) {
    const id = String(p?.id ?? "");
    if (id && pinned.has(id)) pinnedRows.push(p);
    else rest.push(p);
  }

  const nowMs = Date.now();
  const ranked = preferLatest
    ? rest
        .slice()
        .sort((a, b) => postCreatedAtMs(b, nowMs) - postCreatedAtMs(a, nowMs))
    : rest
        .slice()
        .sort((a, b) => postPoolScore(b, nowMs) - postPoolScore(a, nowMs));

  const slots = Math.max(0, lim - pinnedRows.length);
  return [...pinnedRows, ...ranked.slice(0, slots)];
}

function buildExploreSeedFromAesthetic(aestheticId) {
  const a = (_aesthetics || []).find((x) => x.id === aestheticId);
  return {
    // The id IS the seed_key. It used to be `seed_${aestheticId}`, which no row
    // has ever matched: `seed_key = 'scene'` exists with an embedding,
    // `seed_key = 'seed_scene'` matches zero rows, and no seed_key anywhere
    // carries a `seed_` prefix. Every click on one of these cards therefore
    // failed its lookup and fell through to the viewer's general taste vector
    // while the chosen label stayed on screen — the user was told they were
    // looking at "Scene" and served their own generic taste instead.
    //
    // Fixing it here fixes BOTH paths: the legacy getFeed lookup
    // (getAestheticSeedById) now resolves, and the Phase 2 candidate path
    // resolves through parseSeedRef, which tolerates the old prefix so links
    // and telemetry already in flight keep working.
    id: aestheticId,
    kind: "canonical",
    title: a?.title || toTitle(aestheticId),
    subtitle: a?.subtitle || "Curated vibe",
    image: a?.image || null,
    seedText: getAestheticPrompt(aestheticId), // CLIP text prompt
    seedTags: [aestheticId],
  };
}

// Pick diverse representatives in embedding space (farthest-first), then build “emergent mix” seeds.
// Returned seeds use seedText="__post:<id>" so getFeed can use that post's CLIP embedding as the query.
function buildEmergentSeedsFromEmbeddings({ userId, posts, featsByPostId, k = 6, pool = 160 } = {}) {
  const scored = (posts || [])
    .map((p) => {
      const feat = featsByPostId.get(String(p.id));
      const emb = getFeatEmbedding(feat);
      if (!emb) return null;
      return { p, feat, emb, s: engagementScore(p) };
    })
    .filter(Boolean)
    .sort((a, b) => b.s - a.s)
    .slice(0, pool);

  if (scored.length < 12) return []; // too little data -> don’t pretend

  const chosen = [];
  chosen.push(scored[0]);

  while (chosen.length < Math.min(k, scored.length)) {
    let best = null;
    let bestD = -1;

    for (const cand of scored) {
      if (chosen.some((c) => String(c.p.id) === String(cand.p.id))) continue;

      let minDist = Infinity;
      for (const c of chosen) {
        const sim = dot(cand.emb, c.emb);   // cosine sim (already normalized)
        const dist = 1 - sim;
        if (dist < minDist) minDist = dist;
      }

      const jitter = stableUnitFloatFromString(`${userId}:${cand.p.id}`) * 0.02;
      const d = minDist + jitter;

      if (d > bestD) {
        bestD = d;
        best = cand;
      }
    }

    if (!best) break;
    chosen.push(best);
  }

  return chosen.map(({ p, feat }) => {
    const vec = ensureNormalizedAestheticVec(feat?.aesthetic_vec || computeAestheticVec(p));
    const tops = topAesthetics(vec, 3);
    const title = buildEmergentSeedTitle({ post: p, topIds: tops });

    return {
      id: `em_${p.id}`,
      kind: "emergent",
      title,
      subtitle: "Discovered from CLIP similarity",
      image: pickCoverUrlFromPost(p),
      seedText: `__post:${p.id}`,     // IMPORTANT: special seed
      seedTags: tops,
      sourcePostId: p.id,
    };
  });
}

function normalizeDiscoveryTag(value) {
  return String(value || "")
    .trim()
    .replace(/^#+/, "")
    .replace(/^seed[_:-]+/i, "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function addDiscoveryTag(out, value) {
  const key = normalizeDiscoveryTag(value);
  if (!key) return;
  out.add(key);

  const compact = key.replace(/_/g, "");
  if (compact && compact !== key) out.add(compact);
}

function addDiscoveryTags(out, value) {
  if (value == null) return;

  if (Array.isArray(value)) {
    for (const entry of value) addDiscoveryTags(out, entry);
    return;
  }

  if (typeof value === "object") {
    addDiscoveryTag(
      out,
      value.id ||
        value.tag ||
        value.key ||
        value.seedKey ||
        value.seed_key ||
        value.aesthetic ||
        value.aesthetic_id ||
        value.title ||
        value.label
    );
    return;
  }

  if (typeof value === "string" && value.includes(",")) {
    for (const part of value.split(",")) addDiscoveryTag(out, part);
    return;
  }

  addDiscoveryTag(out, value);
}

function addKnownAestheticTagsFromText(out, text) {
  const raw = String(text || "").toLowerCase();
  if (!raw) return;
  const normalizedText = ` ${raw.replace(/[^a-z0-9]+/g, " ")} `;
  for (const id of _aestheticIds || []) {
    const key = normalizeDiscoveryTag(id);
    if (!key) continue;
    const spaced = key.replace(/_/g, " ");
    if (normalizedText.includes(` ${spaced} `) || normalizedText.includes(` ${key} `)) {
      addDiscoveryTag(out, key);
    }
  }
}

function seedDiscoveryTags(seed = {}) {
  const out = new Set();
  addDiscoveryTags(out, seed.seedTags || seed.seed_tags || seed.tags);
  addDiscoveryTags(out, seed.aesthetic_id || seed.aestheticId || seed.top_aesthetic);

  if (String(seed.kind || "") === "aesthetic") {
    addDiscoveryTag(out, seed.id);
  }

  addKnownAestheticTagsFromText(out, seed.title);
  addKnownAestheticTagsFromText(out, seed.subtitle);
  addKnownAestheticTagsFromText(out, seed.seedText || seed.seed_text);

  return [...out];
}

function discoveryTagsFromEvent(evt, feat) {
  const out = new Set();
  const meta = evt?.meta && typeof evt.meta === "object" ? evt.meta : {};

  addDiscoveryTags(out, meta.seedTags || meta.seed_tags);
  addDiscoveryTags(out, meta.top_aesthetics || meta.topAesthetics);
  addDiscoveryTags(out, meta.top_aesthetic || meta.topAesthetic);
  addDiscoveryTags(out, meta.primaryAesthetic || meta.primary_aesthetic);
  addDiscoveryTags(out, meta.aestheticId || meta.aesthetic_id);
  addDiscoveryTags(out, meta.seedId || meta.seed_id);
  addDiscoveryTags(out, feat?.top_aesthetics || feat?.topAesthetics);
  addDiscoveryTags(out, feat?.top_aesthetic || feat?.topAesthetic);

  return [...out];
}

function recentDiscoveryEventWeight(evt, nowMs = Date.now()) {
  const eventType = String(evt?.event_type || evt?.eventType || "").trim();
  const eventsCfg = TRACKER_CONFIG?.v2?.events || {};
  const defaultWeight = Number(eventsCfg.default ?? 0.09) || 0.09;
  const base = Number(eventsCfg[eventType] ?? defaultWeight);
  const multiplier = Number.isFinite(Number(evt?.weight)) ? Math.max(0.25, Math.min(3, Math.abs(Number(evt.weight)))) : 1;
  const createdAtMs = Number(new Date(evt?.created_at || evt?.createdAt || 0).getTime()) || nowMs;
  const ageHours = Math.max(0, (nowMs - createdAtMs) / 36e5);
  const halfLife = Math.max(1, Number(EXPLORE_PERSONALIZATION.emergent.recencyHalfLifeHours || 168));
  const recency = Math.exp(-ageHours * Math.LN2 / halfLife);
  return (Number.isFinite(base) ? base : defaultWeight) * multiplier * recency;
}

function buildDiscoveryInteractionProfile({ recentEvents = [], featsByPostId = new Map() } = {}) {
  const positive = {};
  const negative = {};
  const interactedTags = new Set();
  const nowMs = Date.now();

  for (const evt of recentEvents || []) {
    const feat = featsByPostId.get(String(evt?.post_id || ""));
    const tags = discoveryTagsFromEvent(evt, feat);
    if (!tags.length) continue;

    const weight = recentDiscoveryEventWeight(evt, nowMs);
    const target = weight < 0 ? negative : positive;
    const share = Math.abs(weight) / Math.max(1, tags.length);

    for (const tag of tags) {
      target[tag] = Number(target[tag] || 0) + share;
      if (weight > 0.02) interactedTags.add(tag);
    }
  }

  return {
    recentTasteVec: ensureNormalizedAestheticVec(positive),
    negativeTasteVec: ensureNormalizedAestheticVec(negative),
    interactedTags,
  };
}

function discoveryTagOverlap(tags, vec) {
  let score = 0;
  const source = vec && typeof vec === "object" ? vec : {};
  for (const tag of tags || []) {
    score += Math.max(0, Number(source?.[tag] || 0));
  }
  return clamp01(score);
}

function parseSeedClusterSize(seed = {}) {
  const meta = seed.meta && typeof seed.meta === "object" ? seed.meta : {};
  const direct =
    meta.clusterSize ??
    meta.cluster_size ??
    meta.postCount ??
    meta.post_count ??
    meta.size ??
    seed.clusterSize ??
    seed.cluster_size;
  const directNum = Number(direct);
  if (Number.isFinite(directNum) && directNum > 0) return directNum;

  const subtitleMatch = String(seed.subtitle || "").match(/cluster\s+size\s+(\d+)/i);
  if (subtitleMatch) return Number(subtitleMatch[1]) || 0;
  return 0;
}

function seedEmbeddingForDiscovery(seed, featsByPostId) {
  const seedEmb = Array.isArray(seed?._seedEmb) && seed._seedEmb.length >= 32
    ? l2Normalize(seed._seedEmb)
    : null;
  if (seedEmb) return seedEmb;

  const sourcePostId = seed?.sourcePostId || parseSeedPostId(seed?.seedText || seed?.seed_text);
  if (!sourcePostId) return null;
  return getFeatEmbedding(featsByPostId.get(String(sourcePostId))) || null;
}

function seedClusterStrength({ seed, seedTags, posts, featsByPostId, postsById }) {
  const clusterSize = parseSeedClusterSize(seed);
  const metaSizeScore = clusterSize > 0
    ? clamp01(Math.log1p(clusterSize) / Math.log1p(160))
    : 0;

  let matched = 0;
  let engagementTotal = 0;
  const tagSet = new Set(seedTags || []);

  if (tagSet.size) {
    for (const post of posts || []) {
      const feat = featsByPostId.get(String(post?.id || ""));
      const top = Array.isArray(feat?.top_aesthetics) && feat.top_aesthetics.length
        ? feat.top_aesthetics
        : topAesthetics(ensureNormalizedAestheticVec(feat?.aesthetic_vec || computeAestheticVec(post)), 3);
      const normalizedTop = top.map(normalizeDiscoveryTag);
      if (!normalizedTop.some((tag) => tagSet.has(tag))) continue;
      matched += 1;
      engagementTotal += engagementScore(post);
    }
  }

  const matchScore = matched ? clamp01(Math.sqrt(matched) / 10) : 0;
  const engagementScoreAvg = matched ? clamp01((engagementTotal / matched) / 4) : 0;

  const sourcePostId = seed?.sourcePostId || parseSeedPostId(seed?.seedText || seed?.seed_text);
  const sourcePost = sourcePostId ? postsById.get(String(sourcePostId)) : null;
  const sourceEngagement = sourcePost ? clamp01(engagementScore(sourcePost) / 5) : 0;

  return clamp01(
    metaSizeScore * 0.42 +
      matchScore * 0.32 +
      engagementScoreAvg * 0.16 +
      sourceEngagement * 0.10
  );
}

function seedFreshnessScore(seed, postsById) {
  const sourcePostId = seed?.sourcePostId || parseSeedPostId(seed?.seedText || seed?.seed_text);
  const sourcePost = sourcePostId ? postsById.get(String(sourcePostId)) : null;
  const rawDate =
    seed?.updatedAt ||
    seed?.updated_at ||
    seed?.createdAt ||
    seed?.created_at ||
    sourcePost?.created_at ||
    sourcePost?.createdAt ||
    "";
  const ms = Number(new Date(rawDate || 0).getTime());
  if (!Number.isFinite(ms) || ms <= 0) return 0.55;
  const ageHours = Math.max(0, (Date.now() - ms) / 36e5);
  const halfLife = Math.max(1, Number(EXPLORE_PERSONALIZATION.emergent.recencyHalfLifeHours || 168));
  return clamp01(Math.exp(-ageHours * Math.LN2 / halfLife));
}

function rankEmergentDiscoverySeeds({
  emergentSensitivity = "normal",
  seeds = [],
  posts = [],
  featsByPostId = new Map(),
  tasteVec = {},
  tasteEmb = null,
  hasTaste = false,
  interactionProfile = {},
  userId = null,
  limit = 8,
} = {}) {
  const postsById = new Map((posts || []).map((post) => [String(post?.id), post]));
  // discovery.emergentSensitivity scales how much unproven, still-forming style
  // reaches the member. `showEmergentStyles` was a bare on/off over a system that
  // already scores novelty, cluster strength, bridging and freshness separately —
  // all-or-nothing over a graded signal.
  //
  // Only the novelty term moves. Cluster strength, bridging and freshness are
  // measurements of the seed itself, identical for everyone; turning them up for
  // one member would not show them more emerging work, it would misreport how
  // established that work is.
  const SENSITIVITY_MULTIPLIER = { off: 0, low: 0.5, normal: 1, high: 1.6 };
  const sensitivity = SENSITIVITY_MULTIPLIER[String(emergentSensitivity || "normal")] ?? 1;
  const weights = {
    ...EXPLORE_PERSONALIZATION.emergent,
    noveltyWeight: EXPLORE_PERSONALIZATION.emergent.noveltyWeight * sensitivity,
  };

  return (seeds || [])
    .map((seed) => {
      const seedTags = seedDiscoveryTags(seed);
      const seedEmb = seedEmbeddingForDiscovery(seed, featsByPostId);
      const embBridge =
        hasTaste && isSameDim(tasteEmb, seedEmb)
          ? clamp01(Math.max(0, Number(dot(tasteEmb, seedEmb) || 0)))
          : 0;

      const tasteOverlap = hasTaste ? discoveryTagOverlap(seedTags, tasteVec) : 0;
      const recentOverlap = discoveryTagOverlap(seedTags, interactionProfile.recentTasteVec);
      const negativeOverlap = discoveryTagOverlap(seedTags, interactionProfile.negativeTasteVec);
      const interactedHit = seedTags.some((tag) => interactionProfile.interactedTags?.has?.(tag));

      const noveltyToUser = clamp01(1 - Math.max(
        tasteOverlap * 0.90,
        recentOverlap * 1.18,
        embBridge * 0.68
      ));
      const bridgeAffinity = hasTaste
        ? clamp01(tasteOverlap * 0.58 + embBridge * 0.34 + Math.min(0.08, recentOverlap * 0.16))
        : 0.35;
      const clusterStrength = seedClusterStrength({ seed, seedTags, posts, featsByPostId, postsById });
      const freshness = seedFreshnessScore(seed, postsById);
      const diversityHint = 0.45 + (stableUnitFloatFromString(`${userId || "anon"}:${seed.id || seed.seedText || seed.title}`) * 0.55);
      const seenPenalty = clamp01(recentOverlap * 0.72 + (interactedHit ? 0.18 : 0));
      const negativePenalty = clamp01(negativeOverlap);
      const score =
        noveltyToUser * weights.noveltyWeight +
        clusterStrength * weights.clusterWeight +
        bridgeAffinity * weights.bridgeWeight +
        freshness * weights.freshnessWeight +
        diversityHint * weights.diversityWeight -
        seenPenalty * weights.seenPenaltyWeight -
        negativePenalty * weights.negativePenaltyWeight;

      const fallbackImageTag = seedTags[0];
      const fallbackImage = fallbackImageTag
        ? buildExploreSeedFromAesthetic(fallbackImageTag)?.image
        : null;

      return {
        ...seed,
        image: seed.image || fallbackImage || null,
        seedTags: Array.isArray(seed.seedTags) && seed.seedTags.length ? seed.seedTags : seedTags,
        _score: score,
        _noveltyToUser: noveltyToUser,
        _bridgeAffinity: bridgeAffinity,
        _clusterStrength: clusterStrength,
        _freshness: freshness,
      };
    })
    .sort((a, b) => {
      if (b._score !== a._score) return b._score - a._score;
      return String(a.id || "").localeCompare(String(b.id || ""));
    })
    .slice(0, Math.max(1, Number(limit) || 8));
}

//activity helpers
const ACTIVITY_ROLLUP_WINDOW_SEC = 3; // you said 1–2 sec, this is close but less brittle

function activityBucket(windowSec = ACTIVITY_ROLLUP_WINDOW_SEC) {
  return Math.floor(Date.now() / (windowSec * 1000));
}

function makeDedupeKey({ verseType, activityType, objectType, objectId, windowSec }) {
  return `${verseType}:${activityType}:${objectType}:${objectId}:${activityBucket(windowSec)}`;
}

function safeJson(x) {
  if (!x) return null;
  if (typeof x === "object") return x;
  try { return JSON.parse(x); } catch { return null; }
}

function subAccToActor(subAcc) {
  const pd = safeJson(subAcc?.profiledata) || {};
  return {
    subAccId: subAcc?.id || null,
    name: pd?.displayName || pd?.name || subAcc?.username || "Someone",
    username: pd?.username || subAcc?.username || null,
    pfp: personaPicture(pd?.pfp || pd?.avatar || pd?.profilePic || null),
  };
}

function subAccToConnectionSummary(
  subAcc,
  viewerFollowingSet = new Set(),
  viewerPendingSet = new Set(),
  viewerSubAccId = null
) {
  const pd = safeJson(subAcc?.profiledata) || {};
  const acc = safeJson(subAcc?.acc_settings) || {};
  const id = subAcc?.id ?? null;
  const followingArr = Array.isArray(acc?.following) ? acc.following : [];
  // 2.2.18 item 19: whether this member follows the viewer ("Follows you"); the row's following list is loaded.
  const followsYouField = viewerSubAccId != null
    ? { followsYou: String(id) !== String(viewerSubAccId) && followingArr.map(String).includes(String(viewerSubAccId)) }
    : {};

  return {
    id,
    username: pd?.username || subAcc?.username || "user",
    displayName: pd?.displayName || pd?.name || pd?.username || "Unnamed",
    bio: pd?.bio || "",
    pfp: personaPicture(pd?.pfp || pd?.avatar || pd?.profilePic || null),
    banner: pd?.banner || null,
    followers_count: Number(acc?.followers_count ?? 0),
    following_count: Number(acc?.following_count ?? followingArr.length ?? 0),
    isFollowing: viewerFollowingSet.has(String(id)),
    requestPending: viewerPendingSet.has(String(id)),
    ...followsYouField,
  };
}

function mergeActors(existingActors, nextActor, max = 3) {
  const out = [];
  const seen = new Set();

  for (const a of [nextActor, ...(existingActors || [])]) {
    const key = a?.subAccId || a?.id || a?.username || a?.name;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(a);
    if (out.length >= max) break;
  }
  return out;
}


function sumPosAesthetic(vec) {
  let s = 0;
  for (const k of Object.keys(vec || {})) s += Math.max(0, Number(vec[k] || 0));
  return s;
}

function ensureNormalizedAestheticVec(vec) {
  const v = vec && typeof vec === "object" ? vec : emptyVec();
  const s = sumPosAesthetic(v);
  if (s <= 0) return emptyVec();
  if (s > 0.99 && s < 1.01) return v;
  return normalizeVec(v);
}

function dotAesthetic(a, b) {
  let s = 0;
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const k of keys) s += Number(a?.[k] || 0) * Number(b?.[k] || 0);
  return s;
}

async function fetchWithTimeout(url, opts = {}, ms = 6000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ac.signal });
  } finally {
    clearTimeout(t);
  }
}

async function embedTextViaWorker(text, { traceId, timeoutMs = 6000 } = {}) {
  const q = String(text || "").trim();
  if (!q || !EMBED_WORKER_URL) return null;

  const url = EMBED_WORKER_URL.replace(/\/$/, "") + "/embed/text";

  try {
    const resp = await fetchWithTimeout(
      url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(EMBED_WORKER_TOKEN ? { Authorization: `Bearer ${EMBED_WORKER_TOKEN}` } : {}),
          ...(traceId ? { "X-Trace-Id": traceId } : {}),
        },
        body: JSON.stringify({ text: q }),
      },
      timeoutMs
    );

    if (!resp.ok) {
      const body = await resp.text().catch(() => "");
      logger.warn({ status: resp.status, body: body?.slice?.(0, 200), context: 'embedTextViaWorker' }, 'Embed worker returned non-OK status');
      return null;
    }

    const data = await resp.json().catch(() => null);
    const emb = data?.embedding;
    if (!Array.isArray(emb) || emb.length < 32) return null;
    return emb.map(Number);
  } catch (err) {
    // AbortController throws a DOMException named AbortError
    const name = err?.name || "";
    if (name === "AbortError") {
      logger.warn({ timeoutMs, context: 'embedTextViaWorker' }, 'Embed worker request timed out');
      return null;
    }

    logger.warn({ err, context: 'embedTextViaWorker' }, 'Embed worker request failed');
    return null;
  }
}

async function triggerEmbedWorkerProcess({ maxJobs = 3, maxSeconds = 25, traceId } = {}) {
  if (!EMBED_WORKER_URL) {
    logger.warn({ context: 'triggerEmbedWorkerProcess' }, 'EMBED_WORKER_URL missing, cannot wake worker');
    return;
  }

  const base = EMBED_WORKER_URL.replace(/\/$/, "");
  const url = `${base}/process?max_jobs=${encodeURIComponent(maxJobs)}&max_seconds=${encodeURIComponent(maxSeconds)}`;

  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        ...(EMBED_WORKER_TOKEN ? { Authorization: `Bearer ${EMBED_WORKER_TOKEN}` } : {}),
        ...(traceId ? { "X-Trace-Id": traceId } : {}),
      },
    });

    const txt = await resp.text().catch(() => "");
    if (!resp.ok) {
      logger.warn({ status: resp.status, body: txt.slice(0, 300), context: 'triggerEmbedWorkerProcess' }, 'Embed worker /process failed');
      return;
    }

    logger.info({ body: txt.slice(0, 300), context: 'triggerEmbedWorkerProcess' }, 'Embed worker /process ok');
  } catch (e) {
    logger.warn({ err: e, context: 'triggerEmbedWorkerProcess' }, 'Embed worker /process fetch error');
  }
}


//user taste update functions
function blendTaste(tasteVec, postVec, alpha) {
  const out = { ...(tasteVec || emptyVec()) };

  // Extend: add any new aesthetic keys from postVec not yet in taste
  for (const k of Object.keys(postVec || {})) {
    if (!(k in out)) out[k] = 0;
  }

  for (const k of Object.keys(out)) {
    const tv = Number(out[k] || 0);
    const pv = Number(postVec?.[k] || 0);
    out[k] = tv + alpha * pv;
  }

  for (const k of Object.keys(out)) if (out[k] < 0) out[k] = 0;

  const normed = normalizeVec(out);
  return normed && Object.values(normed).some((v) => v > 0) ? normed : emptyVec();
}


function eventAlpha(eventType, weight = 1) {
  const w = Math.max(0.25, Math.min(3, Number(weight) || 1)); // clamp

  // Tracker V2 keeps event weighting centralized for calibration.
  const eventsCfg = TRACKER_CONFIG?.v2?.events || {};
  const fallbackBase = Number(eventsCfg.default ?? 0.09) || 0.09;
  const raw = Number(eventsCfg[eventType] ?? fallbackBase);
  const signed = Number.isFinite(raw) ? raw : fallbackBase;
  const mag = Math.min(0.35, Math.abs(signed) * w);

  return signed < 0 ? -mag : mag;
}

function safeJsonParse(val, fallback = {}) {
  if (val && typeof val === "object") return val;
  if (typeof val !== "string") return fallback;
  try { return JSON.parse(val); } catch { return fallback; }
}

function trackerLog(traceId, event, payload = {}) {
  try {
    logger.info({ traceId: traceId || null, event, ...payload }, 'aestheticTracker');
  } catch (_) {}
}

function getTrackerFromAccSettings(accSettings = {}) {
  const acc = accSettings || {};
  return acc.aesthetic_tracker || acc.aestheticTracker || null;
}

function trackerSnapshotFromRow(row) {
  // 2.2.18a: as served (the core's long-term sum stays on the server; the compute reads row.payload itself).
  return row?.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
    ? publicTrackerSnapshot({ ...row.payload, revision: row.revision })
    : null;
}

function subaccountWithTracker(subAcc, snapshot) {
  if (!subAcc || !snapshot) return subAcc;
  // Response projection only; never write the legacy settings document.
  return { ...subAcc, acc_settings: { ...(subAcc.acc_settings || {}), aesthetic_tracker: snapshot } };
}

function getTrackerHistoryFromAccSettings(accSettings = {}) {
  const acc = accSettings || {};
  const fromSnake = Array.isArray(acc.aesthetic_tracker_history) ? acc.aesthetic_tracker_history : null;
  const fromCamel = Array.isArray(acc.aestheticTrackerHistory) ? acc.aestheticTrackerHistory : null;
  return fromSnake || fromCamel || [];
}

function clamp01(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}

function trackerSummaryFromSnapshot(snapshot = null) {
  if (!snapshot) {
    return {
      status: "forming",
      identity: null,
      quickSignal: null,
      layers: null,
      widget: null,
      chatRouting: null,
    };
  }

  const coreLayer = snapshot?.layers?.core || null;
  const latelyLayer = snapshot?.layers?.lately || null;
  const relationship = snapshot?.layers?.relationship || null;
  const identity = snapshot.identity || coreLayer?.identity || null;
  const quickSignal = {
    confidence: clamp01(coreLayer?.identity?.confidence ?? identity?.confidence ?? 0),
    evolutionStatus: coreLayer?.signals?.evolutionStatus || snapshot?.signals?.evolutionStatus || "evolving",
    distinctiveness: clamp01(coreLayer?.signals?.distinctiveness ?? snapshot?.signals?.distinctiveness ?? 0),
    stability: clamp01(coreLayer?.signals?.stability ?? snapshot?.signals?.stability ?? 0),
    latelyConfidence: clamp01(latelyLayer?.identity?.confidence || 0),
    relationshipState: relationship?.state || "forming",
  };

  return {
    status: coreLayer?.status || snapshot.status || "forming",
    identity,
    quickSignal,
    widget: snapshot?.widget || null,
    layers: {
      core: coreLayer
        ? {
            status: coreLayer.status || "forming",
            identity: coreLayer.identity || null,
            signals: coreLayer.signals || null,
          }
        : null,
      lately: latelyLayer
        ? {
            status: latelyLayer.status || "forming",
            identity: latelyLayer.identity || null,
            signals: latelyLayer.signals || null,
          }
        : null,
      relationship: relationship || null,
    },
    chatRouting: snapshot.chatRouting || null,
  };
}

function toFinite(n, fallback = 0) {
  const v = Number(n);
  return Number.isFinite(v) ? v : fallback;
}

function topTasteMixEntries(vec = {}, limit = 3) {
  return Object.entries(normalizeTasteVec(vec || {}))
    .map(([id, share]) => ({ id, share: clamp01(share) }))
    .filter((x) => x.share > 0)
    .sort((a, b) => b.share - a.share)
    .slice(0, Math.max(1, Number(limit) || 1));
}

function resolveAestheticLabel(aestheticId) {
  if (!aestheticId) return null;
  const match = (_aesthetics || []).find((a) => String(a.id) === String(aestheticId));
  if (match?.title) return match.title;
  return String(aestheticId)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function normalizeLatelyEventWeight(eventType, weight = 1) {
  const cfg = TRACKER_CONFIG?.v2?.events || {};
  const base = toFinite(cfg[eventType], toFinite(cfg.default, 0.09));
  const mult = Math.max(0.2, Math.min(3, toFinite(weight, 1)));
  return base * mult;
}

function aestheticVecFromEventMeta(meta = {}) {
  const acc = {};
  const add = (id, val = 1) => {
    if (!id) return;
    const key = String(id).trim();
    if (!key) return;
    acc[key] = toFinite(acc[key], 0) + Math.max(0, toFinite(val, 0));
  };

  const byId = new Map((_aesthetics || []).map((a) => [String(a.id).toLowerCase(), String(a.id)]));
  const byLabel = new Map(
    (_aesthetics || []).map((a) => [String(a?.title || "").trim().toLowerCase(), String(a.id)])
  );

  const parseCandidate = (raw, val = 1) => {
    const txt = String(raw || "").trim().toLowerCase();
    if (!txt) return;
    if (byId.has(txt)) return add(byId.get(txt), val);
    if (byLabel.has(txt)) return add(byLabel.get(txt), val);
    for (const [idLc, id] of byId.entries()) {
      if (txt.includes(idLc)) add(id, val * 0.7);
    }
  };

  const primary = meta?.primaryAesthetic || meta?.aestheticId || null;
  if (primary) parseCandidate(primary, 1.4);

  const tags = Array.isArray(meta?.seedTags)
    ? meta.seedTags
    : typeof meta?.seedTags === "string"
    ? meta.seedTags.split(",")
    : [];
  for (const t of tags) parseCandidate(t, 1);

  const seedText = typeof meta?.seedText === "string" ? meta.seedText : "";
  if (seedText) parseCandidate(seedText, 0.8);

  return normalizeTasteVec(acc);
}

function formatTrackerPct(v) {
  return `${Math.round(clamp01(v) * 100)}%`;
}

function buildLatelySignalBundle({
  events = [],
  featuresByPostId = new Map(),
  timezone = "UTC",
  nowIso = new Date().toISOString(),
  // taste.tracking / taste.resetAt. Defaults keep every existing caller on the
  // previous behaviour: tracking on, no cutoff.
  tasteTracking = true,
  tasteResetAt = null,
}) {
  // Paused means the profile FREEZES, not that it empties. A member who turns
  // tracking off still has the taste they built; erasing it is what
  // taste.resetAt is for, and conflating the two would make a pause button
  // destructive.
  if (tasteTracking === false) {
    return {
      tasteVec: {},
      interactionCount: 0,
      timeline: [],
      stats: { paused: true, timezone, usableEvents: 0, eventsWithFeatureVec: 0, eventsWithMetaVec: 0 },
    };
  }
  const resetMs = tasteResetAt ? Date.parse(String(tasteResetAt)) : NaN;
  const halfLifeHours = Math.max(1, toFinite(TRACKER_CONFIG?.v2?.lately?.recencyHalfLifeHours, 30));
  const minSignal = Math.max(0, toFinite(TRACKER_CONFIG?.v2?.lately?.minimumSignalWeight, 0.025));
  const dailyMinEvents = Math.max(1, toFinite(TRACKER_CONFIG?.v2?.lately?.dailyMinEvents, 1));

  const nowMs = Date.parse(String(nowIso || new Date().toISOString()));
  const byDay = new Map();
  const totalVec = {};

  let positiveInteractionCount = 0;
  let negativeEventCount = 0;
  let eventsWithFeatureVec = 0;
  let eventsWithMetaVec = 0;
  let usableEvents = 0;

  for (const evt of Array.isArray(events) ? events : []) {
    const createdAt = evt?.created_at || evt?.createdAt || nowIso;
    // A reset is a CUTOFF, not a delete. These events are shared infrastructure —
    // the feed, explore ranking and emergent discovery all read them — so
    // deleting a member's history to reset their tracker would quietly degrade
    // four other systems. Skipping them here resets what the member sees while
    // leaving the corpus whole, and it is reversible if it was a mistake.
    if (Number.isFinite(resetMs) && Date.parse(String(createdAt)) < resetMs) continue;
    const atMs = Number.isFinite(Date.parse(String(createdAt))) ? Date.parse(String(createdAt)) : nowMs;
    const ageHours = Math.max(0, (nowMs - atMs) / 3600000);
    const decay = Math.pow(0.5, ageHours / halfLifeHours);
    const signedWeight = normalizeLatelyEventWeight(evt?.event_type, evt?.weight) * decay;

    if (!Number.isFinite(signedWeight) || Math.abs(signedWeight) < minSignal) continue;

    const feat = featuresByPostId.get(String(evt?.post_id || ""));
    const fromFeature = normalizeTasteVec(feat?.aesthetic_vec || {});
    const fromMeta = aestheticVecFromEventMeta(evt?.meta || {});
    const vec = Object.keys(fromFeature).length ? fromFeature : fromMeta;

    if (!Object.keys(vec).length) continue;
    usableEvents += 1;

    if (Object.keys(fromFeature).length) eventsWithFeatureVec += 1;
    else eventsWithMetaVec += 1;

    if (signedWeight > 0) positiveInteractionCount += 1;
    else negativeEventCount += 1;

    for (const [k, v] of Object.entries(vec)) {
      totalVec[k] = toFinite(totalVec[k], 0) + (toFinite(v, 0) * signedWeight);
    }

    const dayKey = toDayKeyInTimeZone(createdAt, timezone);
    const day = byDay.get(dayKey) || {
      dayKey,
      at: createdAt,
      vec: {},
      interactions: 0,
      status: "forming",
    };

    for (const [k, v] of Object.entries(vec)) {
      day.vec[k] = toFinite(day.vec[k], 0) + (toFinite(v, 0) * signedWeight);
    }
    if (signedWeight > 0) day.interactions += 1;
    day.at = createdAt;
    byDay.set(dayKey, day);
  }

  const clamped = {};
  for (const [k, v] of Object.entries(totalVec)) {
    if (toFinite(v, 0) > 0) clamped[k] = toFinite(v, 0);
  }

  const tasteVec = normalizeTasteVec(clamped);
  const timeline = Array.from(byDay.values())
    .sort((a, b) => String(a.dayKey).localeCompare(String(b.dayKey)))
    .map((row) => {
      const nonNeg = {};
      for (const [k, v] of Object.entries(row.vec || {})) {
        if (toFinite(v, 0) > 0) nonNeg[k] = toFinite(v, 0);
      }
      const dayVec = normalizeTasteVec(nonNeg);
      const top = topTasteMixEntries(dayVec, 1)[0] || null;
      const isReady = !!top && Number(row.interactions || 0) >= dailyMinEvents;

      return {
        at: row.at,
        dayKey: row.dayKey,
        primaryAestheticId: top?.id || null,
        label: top?.id ? resolveAestheticLabel(top.id) : null,
        confidence: top ? clamp01(top.share) : 0,
        status: isReady ? "ready" : "forming",
        interactionCount: Math.max(0, Number(row.interactions || 0)),
      };
    })
    .slice(-Math.max(1, toFinite(TRACKER_CONFIG?.v2?.time?.latelyTimelineMaxPoints, 18)));

  return {
    tasteVec,
    interactionCount: positiveInteractionCount,
    timeline,
    stats: {
      timezone,
      windowDays: Math.max(1, toFinite(TRACKER_CONFIG?.v2?.time?.shortWindowDays, 10)),
      eventsConsidered: usableEvents,
      eventsWithFeatureVec,
      eventsWithMetaVec,
      negativeEventCount,
    },
  };
}

function buildFallbackTrackerSnapshot(verseType, reason = "tracker_unavailable") {
  const nowIso = new Date().toISOString();
  const timezone = normalizeTrackerTimeZone(null, TRACKER_CONFIG?.v2?.time?.defaultTimeZone || "UTC");
  const dayKey = toDayKeyInTimeZone(nowIso, timezone);
  const fallbackRouting = {
    channelKey: `${verseType}-${TRACKER_CONFIG.chatRouting.fallbackSuffix}`,
    source: "fallback",
    reason,
    primaryAestheticId: null,
  };

  const widget = {
    priority: "forming",
    eventType: "forming",
    expiresAt: null,
    headline: "Your core aesthetic is still forming",
    subline: "Keep interacting with the feed to unlock your long-term identity.",
    badges: ["Core forming"],
    cta: "Open Tracker",
  };

  return {
    version: TRACKER_CONFIG.version,
    status: "forming",
    computedAt: nowIso,
    staleAfter: nowIso,
    identity: {
      primaryAestheticId: null,
      label: null,
      subtitle: "",
      image: null,
      confidence: 0,
      clarity: 0,
      blend: [],
      isBlend: false,
    },
    signals: {
      distinctiveness: 0.5,
      distinctivenessSource: reason,
      nearestSimilarity: null,
      stability: 0,
      delta: 0,
      evolutionStatus: "evolving",
    },
    explanation: {
      headline: "Your aesthetic identity is still forming.",
      bullets: ["Keep interacting with posts to help us learn your taste profile."],
      formingReason: reason,
    },
    stats: {
      interactionCount: 0,
      nonZeroTasteKeys: 0,
      latelyInteractionCount: 0,
    },
    tasteVec: {},
    latelyTasteVec: {},
    layers: {
      core: {
        status: "forming",
        identity: null,
        signals: {
          distinctiveness: 0.5,
          stability: 0,
          delta: 0,
          evolutionStatus: "forming",
        },
        explanation: {
          headline: "Your core aesthetic is still forming.",
          bullets: ["Keep interacting with posts to help us learn your long-term taste profile."],
          formingReason: reason,
        },
        stats: {
          interactionCount: 0,
          nonZeroTasteKeys: 0,
        },
        tasteVec: {},
      },
      lately: {
        status: "forming",
        identity: null,
        signals: {
          stability: 0,
          delta: 0,
          evolutionStatus: "forming",
        },
        explanation: {
          headline: "Your lately pulse is still forming.",
          bullets: ["Interact with a few more posts so we can map what you are into lately."],
          formingReason: reason,
        },
        stats: {
          interactionCount: 0,
          nonZeroTasteKeys: 0,
          eventStats: null,
        },
        tasteVec: {},
      },
      relationship: {
        state: "forming",
        alignment: 0,
        driftTargetId: null,
        driftTargetLabel: null,
        driftStrength: 0,
      },
    },
    histories: {
      core: [],
      lately: [],
    },
    timelines: {
      timezone,
      generatedAt: nowIso,
      core: [
        {
          at: nowIso,
          dayKey,
          primaryAestheticId: null,
          label: null,
          confidence: 0,
          stability: 0,
          status: "forming",
          note: "Core aesthetic is still forming.",
        },
      ],
      lately: [
        {
          at: nowIso,
          dayKey,
          primaryAestheticId: null,
          label: null,
          confidence: 0,
          status: "forming",
          interactionCount: 0,
        },
      ],
    },
    history: [],
    chatRouting: fallbackRouting,
    widget,
    theme: toTrackerTheme(null, _aesthetics),
    lastReason: reason,
  };
}

/**
 * Bounded re-materialization of stale or superseded tracker snapshots.
 *
 * At recon time ALL 21 persisted snapshots were stale and 9 of 30 active
 * Aesthetic subaccounts had none at all. Bumping engineRevision invalidates
 * every remaining snapshot at once by design, so the rebuild has to be paced:
 * an unbounded sweep would simply become the refresh storm this phase exists to
 * remove.
 *
 * Deliberately bounded three ways — a batch cap, the single-flight each refresh
 * already goes through, and the caller's own interval. It is exported so a
 * scheduler or an operator can drive it; nothing calls it on the request path.
 *
 * @returns {Promise<{scanned:number, rebuilt:number, failed:number}>}
 */
export async function rebuildStaleTrackerSnapshots({
  verseType = AESTHETIC_VERSE_TYPE,
  limit = TRACKER_REFRESH.rebuildBatchSize,
  traceId = null,
} = {}) {
  const staleBefore = new Date(Date.now() - TRACKER_FRESHNESS.staleAfterMs).toISOString();

  let candidates = [];
  try {
    candidates = await verseModel.listStaleTrackerSnapshots({
      verseType,
      engineRevision: TRACKER_ENGINE_REVISION,
      staleBefore,
      limit,
    });
  } catch (err) {
    logger.warn(
      { err, context: "tracker.rebuildSweep.census", verseType },
      "Could not enumerate stale tracker snapshots",
    );
    return { scanned: 0, rebuilt: 0, failed: 0 };
  }

  let rebuilt = 0;
  let failed = 0;

  for (const row of candidates) {
    try {
      const subAcc = await verseModel.fetchSubAccountById({ subAccId: row.subaccount_id });
      if (!subAcc) continue;

      // Not forced: a snapshot another path has just refreshed is skipped by
      // the minimum-interval guard rather than recomputed again.
      await refreshAestheticTrackerSnapshot({
        userId: subAcc.user_id,
        subAcc,
        verseType,
        traceId,
        reason: `rebuild:${row.reason}`,
      });
      rebuilt += 1;
    } catch (err) {
      failed += 1;
      logger.warn(
        { err, context: "tracker.rebuildSweep.item", subAccId: row.subaccount_id, verseType },
        "Tracker snapshot rebuild failed for one subaccount",
      );
    }
  }

  logger.info(
    { context: "tracker.rebuildSweep", verseType, scanned: candidates.length, rebuilt, failed },
    "Tracker snapshot rebuild sweep completed",
  );
  return { scanned: candidates.length, rebuilt, failed };
}

// ── Tracker refresh coalescing ─────────────────────────────────────────────
//
// Production telemetry showed CLUSTERED duplicate tracker recomputations. The
// only guard that existed covered the background "stale" kick — a 60-second
// throttle plus an in-flight set — and every FORCED refresh went straight past
// it. Forced refreshes are exactly what user interactions trigger, so the storm
// came in through the unguarded door.
//
// This wrapper carries the original name, so all eight existing call sites are
// covered without being touched. Concurrent callers JOIN the in-flight refresh
// and receive its result instead of starting a second computation.
//
// A minimum interval also applies to non-forced refreshes: a burst of events
// marks the snapshot dirty, it does not each recompute it. Forced refreshes
// (an explicit user request, a timezone change) still bypass the interval —
// what they cannot bypass is the single-flight.
const _trackerRefreshPromises = new Map();
const _trackerLastComputeAt = new Map();

function trackerRefreshKey(subAccId, verseType) {
  return `${subAccId}::${verseType}`;
}

async function refreshAestheticTrackerSnapshot(args) {
  // Resolve authority and the concrete persona BEFORE coalescing. Main user
  // IDs and subaccount IDs are different namespaces; a user can hold several
  // personas under the same self-Verse template.
  const verseType = args?.verseType || AESTHETIC_VERSE_TYPE;
  const subAcc = args?.subAcc || await verseModel.fetchSubAccountUser(
    args?.userId, verseType, normalizeRuntimeVerseId(args?.verseId),
  );
  if (!subAcc) return { subAcc: null, snapshot: null, source: "missing_subaccount" };
  const subAccId = subAcc.id;
  args = { ...args, subAcc, verseType };
  const key = trackerRefreshKey(subAccId, verseType);

  const inFlight = _trackerRefreshPromises.get(key);
  if (inFlight) {
    trackerLog(args?.traceId, "refresh_joined_inflight", {
      subAccId, verseType: args?.verseType, reason: args?.reason,
    });
    return inFlight;
  }

  if (!args?.force) {
    const last = Number(_trackerLastComputeAt.get(key) || 0);
    const since = Date.now() - last;
    if (last && since < TRACKER_REFRESH.minIntervalMs) {
      trackerLog(args?.traceId, "refresh_suppressed_min_interval", {
        subAccId, verseType: args?.verseType, sinceMs: since,
      });
      return { subAcc: args?.subAcc || null, snapshot: null, suppressed: true };
    }
  }

  const promise = (async () => {
    try {
      const result = await computeAestheticTrackerSnapshot(args);
      _trackerLastComputeAt.set(key, Date.now());
      return result;
    } finally {
      _trackerRefreshPromises.delete(key);
    }
  })();

  _trackerRefreshPromises.set(key, promise);
  return promise;
}

async function computeAestheticTrackerSnapshot({
  userId,
  subAcc = null,
  verseType = AESTHETIC_VERSE_TYPE,
  verseId = null,
  traceId = null,
  reason = "manual",
  force = false,
  timezone = null,
}) {
  try {
    await refreshAestheticsIfNeeded();

    let resolvedSubAcc = subAcc;
    if (!resolvedSubAcc) {
      // Pass verseId so self-verse instances (which share the base template
      // versetype, e.g. "aesthetic_club") resolve the correct subaccount via
      // Mode 2 instead of an ambiguous versetype-only Mode-1 lookup.
      resolvedSubAcc = await verseModel.fetchSubAccountUser(userId, verseType, normalizeRuntimeVerseId(verseId));
      if (!resolvedSubAcc) return { subAcc: null, snapshot: null, source: "missing_subaccount" };
    }

    const acc = resolvedSubAcc.acc_settings || {};
    // The member's own settings drive tracker.focus / tracker.showLatelyLayer and
    // the taste controls below. Read once here rather than per-use; a failure
    // yields {} so every consumer falls back to its declared default instead of
    // throwing inside a background refresh.
    const trackerPrefs = await verseModel
      .getVerseSettingsForSubAccId({ subAccId: resolvedSubAcc.id, verseType })
      .catch(() => ({})) || {};
    // PHASE 5: the dedicated table is authoritative; acc_settings is a
    // bootstrap fallback for subaccounts not yet migrated. Reading the stored
    // revision here is what makes the compare-and-swap write below meaningful —
    // without it every writer would think it was the first.
    // An unavailable read is not proof of an absent row. Never bootstrap a
    // compare-and-swap write from an unknown revision.
    const storedSnapshotRow = await verseModel.readTrackerSnapshot({
      subaccountId: resolvedSubAcc.id,
      verseType,
    });
    const existingSnapshotRevision = storedSnapshotRow?.revision ?? null;
    const existingSnapshot = storedSnapshotRow?.payload || getTrackerFromAccSettings(acc);
    const existingHistory = getTrackerHistoryFromAccSettings(acc);
    const resolvedTimeZone = normalizeTrackerTimeZone(
      timezone ||
        acc?.timezone ||
        acc?.userTimezone ||
        acc?.preferences?.timezone ||
        existingSnapshot?.timelines?.timezone ||
        TRACKER_CONFIG?.v2?.time?.defaultTimeZone ||
        "UTC"
    );

    if (!force && existingSnapshot && !isTrackerSnapshotStale(existingSnapshot)) {
      return {
        subAcc: resolvedSubAcc,
        snapshot: trackerSnapshotFromRow(storedSnapshotRow) || existingSnapshot,
        source: "cached_fresh",
      };
    }

    trackerLog(traceId, "compute_started", {
      userId,
      subAccId: resolvedSubAcc.id,
      verseType,
      reason,
      hadSnapshot: !!existingSnapshot,
      timezone: resolvedTimeZone,
    });

    const [profile, interactionCount, population, recentEvents] = await Promise.all([
      verseModel.getFeedUserProfile(resolvedSubAcc.id, verseType),
      verseModel.countFeedEventsForSubAcc({
        subAccId: resolvedSubAcc.id,
        verseType,
        windowDays: 60,
      }),
      verseModel.listFeedUserProfilesByVerse({
        verseType,
        excludeSubAccId: resolvedSubAcc.id,
        limit: TRACKER_CONFIG.distinctiveness.populationSampleLimit,
      }),
      verseModel.listRecentFeedEventsForSubAcc({
        subAccId: resolvedSubAcc.id,
        verseType,
        windowDays: Math.max(1, toFinite(TRACKER_CONFIG?.v2?.time?.shortWindowDays, 10)),
        limit: Math.max(1, toFinite(TRACKER_CONFIG?.v2?.time?.shortEventLimit, 240)),
      }),
    ]);

    const nowIso = new Date().toISOString();
    const eventPostIds = Array.from(
      new Set((recentEvents || []).map((e) => Number(e?.post_id)).filter((x) => Number.isFinite(x) && x > 0))
    );
    const eventFeatures = eventPostIds.length
      ? await chunkedGetFeedPostFeatures(eventPostIds, verseType, 300)
      : [];
    const featureByPostId = new Map((eventFeatures || []).map((f) => [String(f.post_id), f]));

    // Release 2.2.19 (U1): an account that may not learn (its Data & Learning switches off, a hidden account) has its
    // tracker paused. The database's learning-write guard drops a tracker write for it without an error, and the
    // refresh used to answer that as a 500 forever ("Tracker snapshot superseded but unavailable"), serving a months-old
    // legacy copy as stale. Unreadable: the database remains the authority (the write is attempted and handled below).
    let learningAllowed = true;
    try {
      learningAllowed = await verseModel.accountLearningAllowed({ userId: resolvedSubAcc.user_id ?? userId, verseType });
    } catch (gateErr) {
      trackerLog(traceId, "learning_gate_unreadable", { userId, verseType, err: safeErr(gateErr) });
    }
    const tasteTracking = learningAllowed && getAtPath(trackerPrefs, "taste.tracking") !== false;
    const tasteResetAt = getAtPath(trackerPrefs, "taste.resetAt") || null;

    // PHASE 5: pause/reset must gate EVERY lately path, not just the keyword
    // one.
    //
    // These two controls were passed to buildLatelySignalBundle (the keyword
    // lane) and ignored by computeLatelyTasteEmb (the embedding lane) — and the
    // embedding lane is the one that actually produces the lately taste vector
    // whenever classification succeeds. So a paused tracker kept advancing
    // through the lane that mattered, and a reset did not clear it.
    //
    // Gating the EVENT LIST once, before either lane reads it, makes the
    // control impossible to bypass: a lane cannot honour or dishonour a rule it
    // is never given the data to break.
    const trackingControls = evaluateTrackingControls(
      { tracking: tasteTracking, resetAt: tasteResetAt },
      existingSnapshot,
      Date.parse(nowIso) || Date.now(),
    );

    const resetBoundaryMs = tasteResetAt ? Date.parse(tasteResetAt) : NaN;
    const gatedRecentEvents = !trackingControls.mayAdvance
      ? []
      : (Number.isFinite(resetBoundaryMs)
          ? (recentEvents || []).filter((e) => {
              const t = Date.parse(e?.created_at || "");
              return Number.isFinite(t) && t >= resetBoundaryMs;
            })
          : (recentEvents || []));

    if (!trackingControls.mayAdvance || gatedRecentEvents.length !== (recentEvents || []).length) {
      trackerLog(traceId, "tracking_controls_applied", {
        userId,
        verseType,
        paused: trackingControls.paused,
        resetInvalidates: trackingControls.resetInvalidates,
        eventsBefore: (recentEvents || []).length,
        eventsAfter: gatedRecentEvents.length,
      });
    }

    const latelyBundle = buildLatelySignalBundle({
      events: gatedRecentEvents,
      featuresByPostId: featureByPostId,
      timezone: resolvedTimeZone,
      nowIso,
      tasteTracking,
      tasteResetAt,
    });

    // Wave 2: Derive core + lately identity from embedding classification
    const canonicals = _aesthetics || [];
    const userTasteEmb = parseVectorLiteral(profile?.taste_emb) || null;

    // Release 2.2.18a (owner: the core is a long-term signal; trackerCoreLongTerm.js): the core is classified from its
    // own long-term state, advanced here with only the interactions it has not seen. The feed's taste_emb (which every
    // interaction moves by up to 35%) no longer decides it. A first compute (no state yet) reads up to 3000
    // interactions of the last 90 days once.
    const previousLongTerm = existingSnapshot?.layers?.core?.longTerm || null;
    const longTermBootstrap = !readCoreLongTerm(previousLongTerm);
    let longTerm = { state: previousLongTerm, emb: null };
    {
      const prev = readCoreLongTerm(previousLongTerm);
      const latelyLimit = Math.max(1, toFinite(TRACKER_CONFIG?.v2?.time?.shortEventLimit, 240));
      const oldestRecent = (recentEvents || []).map((e) => e?.created_at).filter(Boolean).sort()[0] || null;
      // The recent page covers everything since the watermark only when it did not hit its limit, or reaches back
      // past the watermark; otherwise (and on a first compute) the history is read in pages.
      const recentCovers = prev?.watermark && ((recentEvents || []).length < latelyLimit || (oldestRecent && oldestRecent <= prev.watermark));
      let events = gatedRecentEvents;
      let features = featureByPostId;
      if (trackingControls.mayAdvance && !recentCovers) {
        const pages = [];
        let before = null;
        for (let page = 0; page < 3; page += 1) {
          const rows = await verseModel.listRecentFeedEventsForSubAcc({ subAccId: resolvedSubAcc.id, verseType, windowDays: 90, limit: 1000, before });
          pages.push(...rows);
          const oldest = rows[rows.length - 1]?.created_at || null;
          if (rows.length < 1000 || !oldest || (prev?.watermark && oldest <= prev.watermark)) break;
          before = oldest;
        }
        events = pages;
        const missing = Array.from(new Set(pages.map((e) => Number(e?.post_id)).filter((x) => Number.isFinite(x) && x > 0 && !featureByPostId.has(String(x)))));
        const extra = missing.length ? await chunkedGetFeedPostFeatures(missing, verseType, 300) : [];
        features = new Map([...featureByPostId, ...(extra || []).map((f) => [String(f.post_id), f])]);
      }
      const embOf = (event) => {
        const f = features.get(String(event?.post_id || ""));
        return parseVectorLiteral(f?.img_emb) || parseVectorLiteral(f?.txt_emb) || null;
      };
      longTerm = trackingControls.mayAdvance
        ? advanceCoreLongTerm({ previous: previousLongTerm, events, embOf, nowIso, resetAt: tasteResetAt })
        : { state: previousLongTerm, emb: null };
      if (!trackingControls.mayAdvance && prev) {
        // Paused: the state is kept as it is, and the core still reads it.
        const n = Math.sqrt(prev.sum.reduce((acc, x) => acc + x * x, 0));
        longTerm.emb = n > 0 ? prev.sum.map((x) => x / n) : null;
      }
    }

    // Core: classify the long-term embedding against canonical seed_embs
    const coreEmbClassification = longTerm.emb
      ? classifyEmbAgainstCanonicals(longTerm.emb, canonicals)
      : null;
    const coreTasteVecFromEmb = coreEmbClassification
      ? embClassificationToTasteVec(coreEmbClassification)
      : null;

    // Lately: compute short-term taste_emb, then classify
    const shortWindowDays = Math.max(1, toFinite(TRACKER_CONFIG?.v2?.time?.shortWindowDays, 10));
    const shortHalfLife = Math.max(1, toFinite(TRACKER_CONFIG?.v2?.lately?.recencyHalfLifeHours, 30));
    const latelyEmbResult = computeLatelyTasteEmb(gatedRecentEvents, featureByPostId, shortWindowDays, shortHalfLife);

    // The mean embedding still measures how close lately sits to the core (coreLateSim below); the Lately IDENTITY
    // is the posts' own top aesthetics, decayed (2.2.19 item 4, computeLatelyTopVote).
    const latelyEmbClassification = latelyEmbResult.eventsUsed > 0
      ? classifyEmbAgainstCanonicals(latelyEmbResult.emb, canonicals)
      : null;
    const latelyVote = computeLatelyTopVote(gatedRecentEvents, featureByPostId, canonicals, shortWindowDays, shortHalfLife);
    const latelyTasteVecFromEmb = latelyVote.eventsUsed > 0 && Object.keys(latelyVote.tasteVec).length
      ? latelyVote.tasteVec
      : null;

    // Use embedding-derived taste vectors when available, fall back to keyword-based. 2.2.18a: the core has no
    // fallback; without long-term evidence it is still forming.
    const effectiveCoreTasteVec = coreTasteVecFromEmb || {};
    const effectiveLatelyTasteVec = latelyTasteVecFromEmb || latelyBundle?.tasteVec || {};

    trackerLog(traceId, "compute_inputs", {
      userId,
      subAccId: resolvedSubAcc.id,
      verseType,
      timezone: resolvedTimeZone,
      interactionCount,
      shortEvents: (recentEvents || []).length,
      shortEventsWithFeatures: latelyBundle?.stats?.eventsWithFeatureVec || 0,
      shortEventsWithMeta: latelyBundle?.stats?.eventsWithMetaVec || 0,
      wave2_coreFromEmb: !!coreTasteVecFromEmb,
      wave2_latelyFromEmb: !!latelyTasteVecFromEmb,
      wave2_latelyEmbEvents: latelyEmbResult.eventsUsed,
    });

    // 2.2.18a: the first compute on the long-term core is a change of definition, not a change of taste: the core
    // built from the short-memory embedding is not committed against the new one (no hysteresis hold, no carried
    // core) and that compute sends no inbox item.
    const definitionChange = longTermBootstrap && !!existingSnapshot;
    const previousForEngine = definitionChange && existingSnapshot?.layers?.core
      ? { ...existingSnapshot, layers: { ...existingSnapshot.layers, core: { ...existingSnapshot.layers.core, status: "forming", committedCore: null, pendingCore: null } } }
      : existingSnapshot;
    const longTermState = longTerm.state || null;
    const snapshot = buildTrackerSnapshot({
      verseType,
      tasteVec: effectiveCoreTasteVec,
      latelyTasteVec: effectiveLatelyTasteVec,
      interactionCount,
      coreInteractionCount: coreEvidence(longTermState).interactions,
      coreLongTerm: longTermState,
      coreEvidence: coreEvidence(longTermState),
      latelyInteractionCount: latelyBundle?.interactionCount || 0,
      aesthetics: _aesthetics || [],
      previousSnapshot: previousForEngine,
      previousHistory: existingHistory,
      population,
      nowIso,
      timezone: resolvedTimeZone,
      latelyTimeline: latelyBundle?.timeline || [],
      latelyEventStats: latelyBundle?.stats || null,
      // tracker.focus / tracker.showLatelyLayer. Both default to the balanced
      // reading, so a member who has never opened settings sees BOTH layers
      // rather than the lately-only widget the old cascade produced.
      trackerFocus: getAtPath(trackerPrefs, "tracker.focus") || "balanced",
      showLatelyLayer: getAtPath(trackerPrefs, "tracker.showLatelyLayer") !== false,
    });

    snapshot.theme = toTrackerTheme(snapshot, _aesthetics);
    snapshot.staleAfter = new Date(Date.parse(nowIso) + TRACKER_CONFIG.staleSoftMs).toISOString();
    snapshot.lastReason = String(reason || "unknown");

    // Tripwire 9: Log tracker snapshot (fire-and-forget)
    const coreLateSim = coreEmbClassification && latelyEmbClassification && userTasteEmb && latelyEmbResult.eventsUsed > 0
      ? dot(l2Normalize(userTasteEmb), l2Normalize(latelyEmbResult.emb))
      : (snapshot?.layers?.relationship?.alignment ?? null);
    verseModel.insertTrackerTripwire({
      user_id: userId,
      core_primary: snapshot?.layers?.core?.identity?.primaryAestheticId || null,
      core_top3: coreEmbClassification?.top3 || snapshot?.layers?.core?.identity?.blend?.slice(0, 3) || [],
      core_confidence: snapshot?.layers?.core?.identity?.confidence ?? null,
      lately_primary: snapshot?.layers?.lately?.identity?.primaryAestheticId || null,
      lately_top3: (latelyVote.top3.length ? latelyVote.top3 : null) || latelyEmbClassification?.top3 || snapshot?.layers?.lately?.identity?.blend?.slice(0, 3) || [],
      lately_confidence: snapshot?.layers?.lately?.identity?.confidence ?? null,
      relationship: snapshot?.layers?.relationship?.state || null,
      core_lately_sim: coreLateSim,
      wave_version: "feed_intelligence",
    }).catch(() => {});

    // PHASE 5: stamp the snapshot with its identity BEFORE persisting.
    //
    // `version: 2` described the SHAPE, so a snapshot produced by a superseded
    // algorithm was indistinguishable from a current one — every stale snapshot
    // observed in production said `version: 2`. schemaVersion keeps that
    // meaning; engineRevision is new and is what actually invalidates.
    snapshot.schemaVersion = TRACKER_SCHEMA_VERSION;
    snapshot.engineRevision = TRACKER_ENGINE_REVISION;
    let engineWidget = null;
    snapshot.computedAt = nowIso;
    snapshot.sourceEventWatermark = gatedRecentEvents.length
      ? gatedRecentEvents
          .map((e) => e?.created_at)
          .filter(Boolean)
          .sort()
          .slice(-1)[0]
      : (existingSnapshot?.sourceEventWatermark ?? null);
    if (trackingControls.paused) snapshot.status = TRACKER_STATUS.PAUSED;

    // PHASE 5: the BACKEND authors presentation. Every tracker surface used to
    // re-derive these for itself — the compact card, phone hero, tablet mini and
    // profile tag each reinterpreted core-vs-lately priority, forming-vs-ready,
    // the headline, and "trust" differently from the full overlay. Raw
    // confidence and the displayed support-adjusted percentage are materially
    // different numbers, and clients were each computing their own, so the same
    // snapshot rendered as different numbers in different places.
    //
    // One authored block, rendered verbatim. A surface that disagrees is now a
    // bug in that surface rather than a difference of opinion.
    {
      const coreIdentity = snapshot?.layers?.core?.identity || {};
      const latelyIdentity = snapshot?.layers?.lately?.identity || {};
      const sig = snapshot?.signals || {};
      const stats = snapshot?.stats || {};

      const clamp01 = (n) => Math.max(0, Math.min(1, Number(n) || 0));

      // These are the formulas the compact card was already computing locally
      // (coreTrustForDisplay / latelyTrustForDisplay). They are RELOCATED here
      // rather than replaced: the point of centralizing was that four surfaces
      // disagreed, not that the arithmetic was wrong. Substituting a simpler
      // metric would have quietly changed every displayed percentage.
      const coreRaw = clamp01(coreIdentity.confidence);
      const coreSupport = clamp01(
        Math.log1p(Math.max(0, Number(stats.interactionCount || 0))) / Math.log1p(40),
      );
      const stabilityStatus = String(sig.evolutionStatus || "forming");
      const stabilityWeight =
        stabilityStatus === "stable" ? 1
        : stabilityStatus === "evolving" ? 0.72
        : (stabilityStatus === "changed" || stabilityStatus === "changing") ? 0.52
        : 0.45;

      let coreDisplayed = clamp01(coreRaw * 0.2 + coreSupport * 0.45 + stabilityWeight * 0.35);
      if (snapshot.status === TRACKER_STATUS.READY && coreSupport >= 0.75 && stabilityWeight >= 0.8) {
        coreDisplayed = Math.max(coreDisplayed, 0.9);
      }

      const latelyRaw = clamp01(latelyIdentity.confidence);
      const latelySupport = clamp01(
        Math.log1p(Math.max(0, Number(stats.latelyInteractionCount || 0))) / Math.log1p(18),
      );
      const alignment = clamp01(snapshot?.layers?.relationship?.alignment);
      let latelyDisplayed = clamp01(
        latelyRaw * 0.34 + latelySupport * 0.42 + alignment * 0.12 + stabilityWeight * 0.12,
      );
      latelyDisplayed = snapshot.status === TRACKER_STATUS.READY
        ? Math.max(latelyDisplayed, latelySupport >= 0.45 ? 0.62 : 0.52)
        : Math.max(latelyDisplayed, 0.34);

      // `confidence` is the raw model confidence; `support` is how much evidence
      // backs it. `displayed` is the ONLY value a surface may render as a
      // percentage. Clients previously each computed their own from materially
      // different inputs, which is why the same snapshot showed different
      // numbers in different places.
      const confidence = coreRaw;
      const support = coreSupport;
      const displayed = Math.round(coreDisplayed * 100);

      snapshot.priority =
        snapshot.status !== TRACKER_STATUS.READY ? "balanced"
        : (latelyIdentity.primaryAestheticId &&
           latelyIdentity.primaryAestheticId !== coreIdentity.primaryAestheticId)
            ? "lately"
            : "core";

      snapshot.metrics = {
        confidence: Number(confidence.toFixed(4)),
        support: Number(support.toFixed(4)),
        displayed,
        // Per-layer, because the card renders both and they are genuinely
        // different numbers with different inputs.
        core: { confidence: Number(coreRaw.toFixed(4)), support: Number(coreSupport.toFixed(4)), displayed: Math.round(coreDisplayed * 100) },
        lately: { confidence: Number(latelyRaw.toFixed(4)), support: Number(latelySupport.toFixed(4)), displayed: Math.round(latelyDisplayed * 100) },
      };

      engineWidget = snapshot.widget || null;
      snapshot.widget = {
        // Rendered as-is. Clients must not re-phrase it, and must not parse a
        // percentage back out of it — that is what `metrics.displayed` is for.
        headline:
          snapshot.status === TRACKER_STATUS.PAUSED ? "Tracking paused"
          : snapshot.status !== TRACKER_STATUS.READY ? "Still forming"
          // 2.2.17 item 12: the layer identity carries `label` (it never had primaryAestheticLabel), so a ready
          // headline showed the slug.
          : (coreIdentity.label || coreIdentity.primaryAestheticLabel || coreIdentity.primaryAestheticId || "Mixed signals"),
        priority: snapshot.priority,
        // The single gate every surface must respect. Identity labels are not
        // shown while forming or paused — phone and profile tags were showing
        // them anyway.
        mayDisplayIdentity: snapshot.status === TRACKER_STATUS.READY,
        metricLabel: "confidence",
      };
    }

    // PHASE 5: persist to the dedicated table under compare-and-swap.
    //
    // The tracker used to be written by spreading the WHOLE acc_settings
    // document and putting it back, so two overlapping refreshes could drop
    // each other's unrelated settings. That write is gone. acc_settings stays
    // READABLE as a bootstrap source through the migration, so nothing breaks
    // the moment this lands — it simply stops being the write target.
    //
    // A refused write is a normal outcome under coalescing, not an error:
    // another refresh got there first, and its result is at least as fresh as
    // this one. Retrying would just race again.
    //
    // Release 2.2.19 (U1): nothing is written for an account that may not learn (the guard would drop it); the paused
    // snapshot is served as computed, unpersisted, and the row (if any) stays as it was.
    if (!learningAllowed) {
      trackerLog(traceId, "snapshot_not_persisted_learning_off", { userId, subAccId: resolvedSubAcc.id, verseType });
      if (Number.isSafeInteger(existingSnapshotRevision)) snapshot.revision = existingSnapshotRevision;
      return { subAcc: resolvedSubAcc, snapshot: publicTrackerSnapshot(snapshot), source: "learning_off" };
    }
    const written = await verseModel.writeTrackerSnapshot({
      subaccountId: resolvedSubAcc.id,
      verseType,
      schemaVersion: TRACKER_SCHEMA_VERSION,
      engineRevision: TRACKER_ENGINE_REVISION,
      status: snapshot.status || TRACKER_STATUS.FORMING,
      payload: snapshot,
      sourceEventWatermark: snapshot.sourceEventWatermark,
      expectedRevision: existingSnapshotRevision,
    });
    if (!written) {
      trackerLog(traceId, "snapshot_write_superseded", {
        userId, subAccId: resolvedSubAcc.id, verseType, expectedRevision: existingSnapshotRevision,
      });
      const winner = trackerSnapshotFromRow(await verseModel.readTrackerSnapshot({
        subaccountId: resolvedSubAcc.id, verseType,
      }));
      if (!winner) {
        // 2.2.19 (U1): a first write that left no row was dropped by the learning guard (learning turned off between
        // the check above and the write): serve what was computed, as paused, rather than failing the refresh.
        let allowedNow = true;
        try { allowedNow = await verseModel.accountLearningAllowed({ userId: resolvedSubAcc.user_id ?? userId, verseType }); } catch { allowedNow = true; }
        if (!allowedNow) {
          snapshot.status = TRACKER_STATUS.PAUSED;
          if (snapshot.widget) { snapshot.widget.headline = "Tracking paused"; snapshot.widget.mayDisplayIdentity = false; }
          return { subAcc: resolvedSubAcc, snapshot: publicTrackerSnapshot(snapshot), source: "learning_off" };
        }
        throw new Error("Tracker snapshot superseded but unavailable");
      }
      return { subAcc: resolvedSubAcc, snapshot: winner, source: "superseded" };
    }
    // Revision is row authority and is attached only after a successful write.
    if (written.out_revision == null) throw new Error("Tracker snapshot write missing revision");
    snapshot.revision = written.out_revision;

    // Release 2.2.17 (owner item 14): one Aesthetic-inbox item for a real tracker change, at most one per committed
    // revision (this point is reached once per successful compare-and-swap write). Never fatal, never on a
    // superseded or paused snapshot; in-app only.
    // 2.2.19: nor on the first compute under a new engine definition (r5 reads Lately from the posts' own top
    // aesthetics): a different reading is not a change in the person's taste.
    const engineRevisionChange = !!existingSnapshot?.engineRevision && existingSnapshot.engineRevision !== TRACKER_ENGINE_REVISION;
    if (!trackingControls.paused && !definitionChange && !engineRevisionChange) {
      await sendTrackerUpdateNotice({
        model: verseModel, subAccId: resolvedSubAcc.id, verseType, previous: existingSnapshot, next: snapshot,
        engineWidget, revision: snapshot.revision, now: Date.parse(nowIso) || Date.now(),
        log: (event, payload) => trackerLog(traceId, event, { userId, subAccId: resolvedSubAcc.id, ...payload }),
      });
    }

    const updatedSubAcc = resolvedSubAcc;

    trackerLog(traceId, "compute_completed", {
      userId,
      subAccId: resolvedSubAcc.id,
      verseType,
      reason,
      status: snapshot.status,
      primary: snapshot?.identity?.primaryAestheticId || null,
      confidence: snapshot?.identity?.confidence ?? null,
      clarity: snapshot?.identity?.clarity ?? null,
      distinctiveness: snapshot?.signals?.distinctiveness ?? null,
      stability: snapshot?.signals?.stability ?? null,
      evolutionStatus: snapshot?.signals?.evolutionStatus ?? null,
      interactionCount: snapshot?.stats?.interactionCount ?? 0,
      latelyPrimary: snapshot?.layers?.lately?.identity?.primaryAestheticId || null,
      latelyConfidence: snapshot?.layers?.lately?.identity?.confidence ?? null,
      latelyStatus: snapshot?.layers?.lately?.status || "forming",
      relationshipState: snapshot?.layers?.relationship?.state || "forming",
      widgetPriority: snapshot?.widget?.priority || null,
      widgetEvent: snapshot?.widget?.eventType || null,
      formingReason: snapshot?.explanation?.formingReason || null,
      chatRoutingSource: snapshot?.chatRouting?.source || "fallback",
      chatRoutingKey: snapshot?.chatRouting?.channelKey || null,
      timezone: snapshot?.timelines?.timezone || resolvedTimeZone,
    });

    return { subAcc: updatedSubAcc, snapshot: publicTrackerSnapshot(snapshot), source: "fresh" };
  } catch (err) {
    trackerLog(traceId, "compute_failed", {
      userId,
      verseType,
      reason,
      err: safeErr(err),
    });
    throw err;
  }
}

async function ensureTrackerSnapshot({
  userId,
  verseType = AESTHETIC_VERSE_TYPE,
  verseId = null,
  traceId = null,
  forceRefresh = false,
  timezone = null,
}) {
  // verseId routes self-verse instances (shared base versetype) through the
  // Mode-2 membership lookup so the correct per-instance subaccount resolves;
  // predefined verses (verseId null) keep the legacy versetype-only Mode-1.
  const subAcc = await verseModel.fetchSubAccountUser(userId, verseType, normalizeRuntimeVerseId(verseId));
  if (!subAcc) return { subAcc: null, snapshot: null, source: "missing_subaccount", stale: false };

  let cached;
  let cachedFromRow = false;
  try {
    const fromRow = trackerSnapshotFromRow(await verseModel.readTrackerSnapshot({
      subaccountId: subAcc.id, verseType,
    }));
    cachedFromRow = !!fromRow;
    cached = fromRow || getTrackerFromAccSettings(subAcc.acc_settings || {});
  } catch (err) {
    trackerLog(traceId, "snapshot_read_failed", { userId, verseType, err: safeErr(err) });
    return {
      subAcc,
      snapshot: getTrackerFromAccSettings(subAcc.acc_settings || {}) || buildFallbackTrackerSnapshot(verseType, "snapshot_read_failed"),
      source: "snapshot_read_failed_fallback",
      stale: true,
    };
  }
  const requestedTz = normalizeTrackerTimeZone(
    timezone || TRACKER_CONFIG?.v2?.time?.defaultTimeZone || "UTC"
  );
  const cachedTz = normalizeTrackerTimeZone(
    cached?.timelines?.timezone || TRACKER_CONFIG?.v2?.time?.defaultTimeZone || "UTC"
  );
  const timezoneMismatch = !!cached && requestedTz !== cachedTz;

  if (!forceRefresh && timezoneMismatch) {
    try {
      const fresh = await refreshAestheticTrackerSnapshot({
        userId,
        subAcc,
        verseType,
        traceId,
        reason: "timezone_changed",
        force: true,
        timezone: requestedTz,
      });

      trackerLog(traceId, "timezone_refresh_completed", {
        userId,
        verseType,
        oldTimezone: cachedTz,
        newTimezone: requestedTz,
      });

      return {
        subAcc: fresh.subAcc || subAcc,
        snapshot: fresh.snapshot || cached || buildFallbackTrackerSnapshot(verseType, "timezone_refresh_empty"),
        source: "fresh_timezone",
        stale: false,
      };
    } catch (err) {
      trackerLog(traceId, "timezone_refresh_failed", {
        userId,
        verseType,
        oldTimezone: cachedTz,
        newTimezone: requestedTz,
        err: safeErr(err),
      });
      return { subAcc, snapshot: cached, source: "refresh_failed_fallback", stale: true };
    }
  }

  // Release 2.2.19 (U1): a persona with only the legacy acc_settings copy (no verse_tracker_snapshots row) recomputes
  // now, into the table (or paused, unpersisted, when it may not learn), instead of serving that frozen copy as stale
  // on every open while a background refresh never lands.
  const legacyOnly = !!cached && !cachedFromRow;
  // ...and a stale row of an account that may no longer learn is answered with its paused snapshot now: a background
  // refresh would never replace it (nothing is written), so the app would say "couldn't refresh" on every open.
  let learningOffStale = false;
  if (!forceRefresh && cached && !legacyOnly && isTrackerSnapshotStale(cached)) {
    try { learningOffStale = !(await verseModel.accountLearningAllowed({ userId, verseType })); } catch { learningOffStale = false; }
  }
  if (forceRefresh || !cached || legacyOnly || learningOffStale) {
    try {
      const fresh = await refreshAestheticTrackerSnapshot({
        userId,
        subAcc,
        verseType,
        traceId,
        reason: forceRefresh ? "force_refresh" : legacyOnly ? "legacy_copy" : learningOffStale ? "learning_off" : "cache_miss",
        force: true,
        timezone,
      });

      return {
        subAcc: fresh.subAcc || subAcc,
        snapshot: fresh.snapshot || cached || buildFallbackTrackerSnapshot(verseType, "refresh_empty"),
        source: fresh.source || "fresh",
        stale: false,
      };
    } catch (err) {
      trackerLog(traceId, "ensure_refresh_failed", {
        userId,
        verseType,
        err: safeErr(err),
      });

      return {
        subAcc,
        snapshot: cached || buildFallbackTrackerSnapshot(verseType, "refresh_failed"),
        source: "refresh_failed_fallback",
        stale: true,
      };
    }
  }

  const stale = isTrackerSnapshotStale(cached);
  const softStale = isTrackerSnapshotSoftStale(cached);

  if (stale) {
    // Background refresh: return stale immediately, refresh asynchronously.
    const refreshKey = `${verseType}:${subAcc.id}`;
    const lastKick = Number(_trackerLastBackgroundKick.get(refreshKey) || 0);
    const now = Date.now();
    const shouldKick = !_trackerRefreshInFlight.has(refreshKey) && (now - lastKick > 60 * 1000);

    if (shouldKick) {
      _trackerRefreshInFlight.add(refreshKey);
      _trackerLastBackgroundKick.set(refreshKey, now);

      refreshAestheticTrackerSnapshot({
        userId,
        subAcc,
        verseType,
        traceId,
        reason: "stale_background",
        force: true,
        timezone,
      })
        .catch((err) => {
          trackerLog(traceId, "background_refresh_failed", {
            userId,
            verseType,
            err: safeErr(err),
          });
        })
        .finally(() => {
          _trackerRefreshInFlight.delete(refreshKey);
        });
    }
  }

  return {
    subAcc,
    snapshot: cached,
    source: stale ? "cached_stale" : "cached",
    stale: softStale,
  };
}

function scorePopulationByTaste(myVec, rows = []) {
  const mine = normalizeTasteVec(myVec || {});
  const keysMine = Object.keys(mine);
  if (!keysMine.length) return [];

  const cosine = (otherRaw) => {
    const other = normalizeTasteVec(otherRaw || {});
    const keys = new Set([...Object.keys(mine), ...Object.keys(other)]);
    if (!keys.size) return 0;

    let dotp = 0;
    let a2 = 0;
    let b2 = 0;
    for (const k of keys) {
      const a = Number(mine[k] || 0);
      const b = Number(other[k] || 0);
      dotp += a * b;
      a2 += a * a;
      b2 += b * b;
    }
    if (a2 <= 0 || b2 <= 0) return 0;
    return dotp / (Math.sqrt(a2) * Math.sqrt(b2));
  };

  return (rows || [])
    .map((row) => ({
      subAccId: row?.subaccount_id,
      score: clamp01(cosine(row?.taste_vec || {})),
      tasteVec: row?.taste_vec || {},
      updatedAt: row?.updated_at || null,
    }))
    .filter((x) => x.subAccId != null && Number.isFinite(x.score))
    .sort((a, b) => b.score - a.score);
}

function mapSubAccToTrackerUser(sub, scoreObj, bucket = "similar") {
  if (!sub) return null;
  const pd = sub.profiledata || {};
  const banner =
    pd.banner ||
    pd.cover ||
    pd.coverImage ||
    pd.cover_image ||
    pd.header ||
    pd.headerImage ||
    pd.header_image ||
    null;
  const tracker = getTrackerFromAccSettings(sub.acc_settings || {}) || {};
  const coreIdentity = tracker?.layers?.core?.identity || tracker?.identity || null;
  const latelyIdentity = tracker?.layers?.lately?.identity || null;

  return {
    subAccId: sub.id,
    username: pd.username || `user-${sub.id}`,
    displayName: pd.name || pd.username || `User ${sub.id}`,
    pfp: personaPicture(pd.pfp || null),
    banner,
    bio: pd.bio || "",
    subtitle: pd.subtitle || pd.tagline || "",
    verseType: sub.versetype || null,
    similarity: clamp01(scoreObj?.score || 0),
    primaryAestheticId: coreIdentity?.primaryAestheticId || null,
    primaryAestheticLabel: coreIdentity?.label || null,
    latelyAestheticId: latelyIdentity?.primaryAestheticId || null,
    latelyAestheticLabel: latelyIdentity?.label || null,
    bucket,
    updatedAt: scoreObj?.updatedAt || null,
  };
}

function compactHistory(history = []) {
  const arr = Array.isArray(history) ? history : [];
  return arr
    .slice(-8)
    .map((h) => ({
      at: h?.at || null,
      status: h?.status || null,
      primaryAestheticId: h?.primaryAestheticId || null,
      confidence: clamp01(h?.confidence || 0),
      stability: clamp01(h?.stability || 0),
      blend: Array.isArray(h?.blend) ? h.blend.slice(0, 2) : [],
    }));
}

function ensureCoreTimelineStartsFormed(points = [], coreStatus = "forming") {
  const safe = Array.isArray(points) ? points.slice() : [];
  if (String(coreStatus || "forming") !== "ready") return safe;
  if (!safe.length) return safe;
  if (safe.some((pt) => String(pt?.status || "").toLowerCase() === "formed")) return safe;
  const headIdx = safe.findIndex((pt) => !!(pt?.primaryAestheticId || pt?.label));
  if (headIdx < 0) return safe;
  const next = safe.slice();
  next[headIdx] = {
    ...next[headIdx],
    status: "formed",
    note: next[headIdx]?.note || "Core aesthetic formed at this checkpoint.",
  };
  return next;
}

function normalizeAestheticKey(input) {
  return String(input || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function representativeCoreImages({
  posts = [],
  targetAestheticId = null,
  targetAestheticLabel = null,
  limit = 3,
}) {
  const max = Math.max(1, Number(limit) || 3);
  const targetKeys = new Set(
    [normalizeAestheticKey(targetAestheticId), normalizeAestheticKey(targetAestheticLabel)].filter(Boolean)
  );

  const seenPostIds = new Set();
  const seenImages = new Set();
  const candidates = [];

  for (const raw of Array.isArray(posts) ? posts : []) {
    const postLike = raw?.post || raw;
    const postId = String(raw?.id ?? raw?.postId ?? postLike?.id ?? "");
    if (postId && seenPostIds.has(postId)) continue;
    if (postId) seenPostIds.add(postId);

    const image = raw?.image || pickCoverUrlFromPost(postLike);
    if (!image) continue;
    const imageKey = String(image).trim();
    if (!imageKey || seenImages.has(imageKey)) continue;
    seenImages.add(imageKey);

    const topId = raw?.topAestheticId || raw?.top_aesthetic || raw?.topAesthetic || null;
    const topLabel = raw?.topAestheticLabel || (topId ? resolveAestheticLabel(topId) : null);
    const score = toFinite(raw?.score, 0);
    const createdAt = raw?.createdAt || raw?.created_at || postLike?.createdAt || postLike?.created_at || null;

    candidates.push({
      image: imageKey,
      score,
      createdAt,
      topKey: normalizeAestheticKey(topId),
      labelKey: normalizeAestheticKey(topLabel),
    });
  }

  const aligned = candidates
    .filter((c) => targetKeys.size && (targetKeys.has(c.topKey) || targetKeys.has(c.labelKey)))
    .sort((a, b) => {
      if (Number(b.score || 0) !== Number(a.score || 0)) return Number(b.score || 0) - Number(a.score || 0);
      const bm = Date.parse(String(b?.createdAt || 0));
      const am = Date.parse(String(a?.createdAt || 0));
      return (Number.isFinite(bm) ? bm : 0) - (Number.isFinite(am) ? am : 0);
    });

  const alignedImages = new Set(aligned.map((x) => x.image));
  const remainder = candidates
    .filter((c) => !alignedImages.has(c.image))
    .sort((a, b) => {
      if (Number(b.score || 0) !== Number(a.score || 0)) return Number(b.score || 0) - Number(a.score || 0);
      const bm = Date.parse(String(b?.createdAt || 0));
      const am = Date.parse(String(a?.createdAt || 0));
      return (Number.isFinite(bm) ? bm : 0) - (Number.isFinite(am) ? am : 0);
    });

  return [...aligned, ...remainder]
    .slice(0, max)
    .map((x) => x.image);
}

function buildCoreInsightCards({ snapshot, coreIdentity, relationship, corePosts = [] }) {
  const blend = Array.isArray(coreIdentity?.blend) ? coreIdentity.blend : [];
  const topBlend = blend
    .slice(0, 2)
    .map((b) => `${b.label} ${formatTrackerPct(b.share)}`)
    .join(" + ");
  const interactionCount = Number(snapshot?.layers?.core?.stats?.interactionCount || snapshot?.stats?.interactionCount || 0);
  const dist = clamp01(snapshot?.layers?.core?.signals?.distinctiveness ?? snapshot?.signals?.distinctiveness ?? 0);
  const evo = snapshot?.layers?.core?.signals?.evolutionStatus || snapshot?.signals?.evolutionStatus || "evolving";
  const driftLabel = relationship?.driftTargetLabel || null;
  const topPost = (corePosts || [])[0] || null;

  const cards = [];
  if (topBlend) cards.push(`Your core mix is anchored by ${topBlend}.`);
  cards.push(
    dist >= 0.7
      ? "Your core taste profile is highly distinctive in this verse."
      : dist <= 0.35
      ? "Your core aligns with a broader shared taste cluster."
      : "Your core blends familiar motifs with your own direction."
  );
  cards.push(
    evo === "stable"
      ? "Your long-term identity is holding steady."
      : evo === "changed"
      ? "Your long-term identity recently shifted from sustained drift."
      : "Your long-term identity is evolving."
  );
  if (driftLabel) cards.push(`Recent behavior is leaning toward ${driftLabel}.`);
  if (interactionCount > 0) cards.push(`${interactionCount} interactions currently support your core profile.`);
  if (topPost?.caption) cards.push(`Recent aligned content: "${String(topPost.caption).slice(0, 72)}".`);

  return cards.slice(0, Math.max(2, toFinite(TRACKER_CONFIG?.v2?.details?.insightCards, 5)));
}

/**
 * Release 2.2.19 (owner item 4): Lately's posts are chosen the way the core's images are. Posts of the lately
 * aesthetic come first (in rank order), then posts of its blend, and the ranked rest only tops up when there are too
 * few. Before, they were simply the top lately recommendations, unfiltered, so "Lately: Scene Queen" sat over posts
 * labelled with other aesthetics. `items` are rankTrackerPostsForLayer items (mode "lately"). Pure.
 */
export function selectLatelyRecentPosts(items, latelyIdentity, limit = 4) {
  const max = Math.max(1, Number(limit) || 4);
  const key = (value) => normalizeAestheticKey(value || null);
  const primary = new Set([key(latelyIdentity?.primaryAestheticId), key(latelyIdentity?.label)].filter(Boolean));
  const blend = new Set((Array.isArray(latelyIdentity?.blend) ? latelyIdentity.blend : []).slice(0, 3)
    .flatMap((b) => [key(b?.id), key(b?.label)]).filter((k) => k && !primary.has(k)));
  const tierOf = (item) => {
    const id = key(item?.topAestheticId);
    const label = key(item?.topAestheticId ? resolveAestheticLabel(item.topAestheticId) : null);
    if ((id && primary.has(id)) || (label && primary.has(label))) return 0;
    if ((id && blend.has(id)) || (label && blend.has(label))) return 1;
    return 2;
  };
  return (Array.isArray(items) ? items : [])
    .map((item, index) => ({ item, index, tier: tierOf(item) }))
    .sort((a, b) => a.tier - b.tier || a.index - b.index)
    .slice(0, max)
    .map(({ item }) => item);
}

// 2.2.19 (owner item 4): the sentence names an aesthetic only when a shown post has it.
export function buildLatelyInsight({ latelyIdentity, relationship, latelyPosts = [] }) {
  if (!latelyIdentity?.label) {
    return "Your recent vibe is still forming. A few more interactions will sharpen it.";
  }

  const shown = new Set((latelyPosts || [])
    .flatMap((p) => [normalizeAestheticKey(p?.topAestheticId || null), normalizeAestheticKey(p?.topAestheticLabel || null)])
    .filter(Boolean));
  const showsLately = shown.has(normalizeAestheticKey(latelyIdentity.primaryAestheticId || null))
    || shown.has(normalizeAestheticKey(latelyIdentity.label || null));
  const topPost = (latelyPosts || [])[0] || null;
  const relState = relationship?.state || "forming";
  if (relState === "aligned" && showsLately) {
    return `Lately you are reinforcing your core through ${latelyIdentity.label}.`;
  }
  const driftKey = normalizeAestheticKey(relationship?.driftTargetLabel || null);
  if (relationship?.driftTargetLabel && driftKey && shown.has(driftKey)) {
    return `Your short-term behavior is drifting toward ${relationship.driftTargetLabel}.`;
  }
  if (!showsLately) {
    return "These are the posts closest to what you've been into lately.";
  }
  if (topPost?.caption) {
    return `Recent interactions suggest a ${latelyIdentity.label} mood, led by what you engaged with most recently.`;
  }
  return `Your lately pulse is ${latelyIdentity.label} right now.`;
}

function normalizeSubAccId(input) {
  const n = Number(input);
  return Number.isFinite(n) ? n : null;
}

function postOwnerSubAccId(post) {
  return normalizeSubAccId(
    post?.verse_subaccount_id ??
      post?.verseSubaccountId ??
      post?.subaccount_id ??
      post?.subAccId ??
      post?.owner_sub_acc_id ??
      null
  );
}

function uniqueUsersBySubAcc(users = []) {
  const out = [];
  const seen = new Set();
  for (const user of Array.isArray(users) ? users : []) {
    if (!user) continue;
    const key = String(user?.subAccId ?? "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(user);
  }
  return out;
}

function recencyNorm(input, halfLifeHours = 96) {
  const ms = Date.parse(String(input || ""));
  if (!Number.isFinite(ms)) return 0.35;
  const ageHours = Math.max(0, (Date.now() - ms) / 36e5);
  const decay = Math.exp(-ageHours / Math.max(1, Number(halfLifeHours) || 96));
  return clamp01(decay);
}

function rankBoardsForLayer(
  boards = [],
  scoreBySubAcc = new Map(),
  mode = "core",
  targetVec = {},
  boardVecById = new Map()
) {
  const isLately = String(mode) === "lately";
  const ownerWeight = isLately ? 0.36 : 0.5;
  const boardWeight = isLately ? 0.48 : 0.36;
  const recencyWeight = isLately ? 0.12 : 0.1;
  const qualityWeight = Math.max(0, 1 - ownerWeight - boardWeight - recencyWeight);
  const halfLifeHours = isLately ? 72 : 168;
  const target = normalizeTasteVec(targetVec || {});

  return (Array.isArray(boards) ? boards : [])
    .map((board) => {
      const ownerId = String(board?.subAccId ?? "");
      const ownerAffinity = clamp01(scoreBySubAcc.get(ownerId) ?? 0);
      const fresh = recencyNorm(board?.updatedAt || board?.createdAt, halfLifeHours);
      const quality = board?.displayImageUrl ? 1 : 0.45;
      const boardVec = normalizeTasteVec(boardVecById.get(String(board?.id)) || {});
      const boardAffinity = clamp01(dotAesthetic(boardVec, target));
      const score = clamp01(
        (ownerAffinity * ownerWeight) +
          (boardAffinity * boardWeight) +
          (fresh * recencyWeight) +
          (quality * qualityWeight)
      );

      return {
        ...board,
        score: Number(score.toFixed(4)),
        ownerAffinity: Number(ownerAffinity.toFixed(4)),
        boardAffinity: Number(boardAffinity.toFixed(4)),
        reason: isLately
          ? boardAffinity > 0.5
            ? "Board vibe matches your current lately pulse."
            : ownerAffinity > 0.55
            ? "People with your current vibe are saving this."
            : "Fresh board activity near your lately pulse."
          : boardAffinity > 0.5
          ? "Board theme aligns with your core aesthetic."
          : ownerAffinity > 0.55
          ? "People with a similar core taste save this."
          : "Strong long-term fit from nearby creators.",
      };
    })
    .sort((a, b) => {
      if (Number(b.score || 0) !== Number(a.score || 0)) {
        return Number(b.score || 0) - Number(a.score || 0);
      }
      const bm = Date.parse(String(b?.updatedAt || b?.createdAt || 0));
      const am = Date.parse(String(a?.updatedAt || a?.createdAt || 0));
      return (Number.isFinite(bm) ? bm : 0) - (Number.isFinite(am) ? am : 0);
    });
}

function groupBoardsByAesthetic(boards = []) {
  const groups = new Map();
  for (const board of Array.isArray(boards) ? boards : []) {
    const id = String(board?.topAestheticId || "mixed");
    if (!groups.has(id)) {
      groups.set(id, {
        id,
        label: id === "mixed" ? "Mixed" : (resolveAestheticLabel(id) || toTitle(id)),
        boards: [],
      });
    }
    groups.get(id).boards.push(board);
  }
  return Array.from(groups.values()).sort((a, b) => b.boards.length - a.boards.length);
}

function rankTrackerPostsForLayer({
  posts = [],
  featByPostId = new Map(),
  targetVec = {},
  viewerSubAccId = null,
  mode = "core",
}) {
  const all = Array.isArray(posts) ? posts : [];
  const viewerId = normalizeSubAccId(viewerSubAccId);
  const isLately = String(mode) === "lately";
  const minCommunityPool = 3;
  const seen = new Set();
  const idSignatures = new Map();
  const uniquePool = [];
  for (const p of all) {
    const postId = pickPostIdFromPost(p);
    const imageKey = String(pickCoverUrlFromPost(p) || "").trim();
    const createdKey = String(p?.created_at || p?.createdAt || "");
    const captionKey = String(pickCaptionFromPost(p) || "").trim().slice(0, 80);
    const signature = `${imageKey}|${createdKey}|${captionKey}`;

    if (postId != null) {
      const idKey = `id:${postId}`;
      const prevSig = idSignatures.get(idKey);
      if (!prevSig) {
        idSignatures.set(idKey, signature);
        if (seen.has(idKey)) continue;
        seen.add(idKey);
        uniquePool.push(p);
        continue;
      }

      if (prevSig === signature) continue;

      // Defensive path: tolerate dirty RPC rows where post_id collides but payload differs.
      const collisionKey = `${idKey}|sig:${signature}`;
      if (seen.has(collisionKey)) continue;
      seen.add(collisionKey);
      uniquePool.push(p);
      continue;
    }

    const fallbackKey = imageKey ? `img:${imageKey}` : `${createdKey}:${captionKey}`;
    if (!fallbackKey || seen.has(fallbackKey)) continue;
    seen.add(fallbackKey);
    uniquePool.push(p);
  }

  const target = normalizeTasteVec(targetVec || {});
  const scored = uniquePool
    .map((post) => {
      const owner = postOwnerSubAccId(post);
      const isCommunity = viewerId == null || owner == null || String(owner) !== String(viewerId);
      const postId = pickPostIdFromPost(post);
      const feat = postId != null ? featByPostId.get(String(postId)) : null;
      const vec = normalizeTasteVec(feat?.aesthetic_vec || computeAestheticVec(post));
      const sim = dotAesthetic(vec, target);
      const pop = Math.min(
        1,
        (Number(post?.like_count || post?.likes_count || 0) * 0.045) +
          (Number(post?.comment_count || 0) * 0.085) +
          (Number(post?.view_count || 0) * 0.01)
      );
      const fresh = recencyNorm(post?.created_at || post?.createdAt, isLately ? 48 : 120);
      const score = isLately
        ? (sim * 0.58) + (fresh * 0.3) + (pop * 0.12)
        : (sim * 0.78) + (pop * 0.16) + (fresh * 0.06);
      const topAestheticId =
        feat?.top_aesthetic ||
        topAesthetics(vec, 1)?.[0] ||
        null;
      const topLabel = resolveAestheticLabel(topAestheticId);

      return {
        post,
        postId,
        isCommunity,
        score,
        topAestheticId,
        source: null,
        reason: isLately
          ? topLabel
            ? `Lately signal leans ${topLabel}.`
            : "Aligned with your current lately pulse."
          : topLabel
          ? `Strong core match with ${topLabel}.`
          : "Strong fit with your core blend.",
      };
    })
    .filter((x) => Number.isFinite(x.score))
    .sort((a, b) => b.score - a.score);

  const communityRanked = scored.filter((x) => x.isCommunity);
  const selfRanked = scored.filter((x) => !x.isCommunity);

  let poolSource = "fallback_self_pool";
  let selected = selfRanked;

  if (communityRanked.length >= minCommunityPool) {
    poolSource = "community_pool";
    selected = communityRanked;
  } else if (communityRanked.length > 0) {
    poolSource = "community_plus_self_pool";
    selected = [...communityRanked, ...selfRanked];
  }

  const items = selected.map((row) => ({ ...row, source: poolSource }));

  return {
    poolSource,
    totalCount: all.length,
    communityCount: communityRanked.length,
    items,
  };
}

async function buildTrackerDetails({
  userId,
  subAcc,
  verseType,
  snapshot,
  traceId = null,
  timezone = null,
  learningOff = false,
}) {
  const nowIso = new Date().toISOString();
  const tz = normalizeTrackerTimeZone(
    timezone || snapshot?.timelines?.timezone || TRACKER_CONFIG?.v2?.time?.defaultTimeZone || "UTC"
  );
  const coreStatus = snapshot?.layers?.core?.status || snapshot?.status || "forming";
  const latelyStatus = snapshot?.layers?.lately?.status || "forming";
  const coreReady = coreStatus === "ready";

  const sectionAvailability = {
    yourAesthetic: { available: true },
    evolution: {
      available: coreReady,
      lockedReason: coreReady ? null : "Your core aesthetic is still forming. The timeline unlocks once your long-term identity settles.",
      lockedHint: coreReady ? null : "Keep interacting with the feed to build a credible core.",
    },
    people: {
      available: coreReady,
      lockedReason: coreReady ? null : "Like-minded matches unlock once your core aesthetic is ready.",
      lockedHint: coreReady ? null : "We need a stable core to find your people.",
    },
    recommendations: {
      available: coreReady,
      lockedReason: coreReady ? null : "Recommendations unlock once your core identity forms.",
      lockedHint: coreReady ? null : "Interact with more posts so we can recommend things that truly match you.",
    },
  };

  const out = {
    version: TRACKER_CONFIG.version,
    generatedAt: nowIso,
    timezone: tz,
    status: snapshot?.status || "forming",
    sectionAvailability,
    sections: {
      yourAesthetic: {
        core: null,
        lately: null,
      },
      evolution: {
        timezone: tz,
        coreTimeline: ensureCoreTimelineStartsFormed(
          Array.isArray(snapshot?.timelines?.core) ? snapshot.timelines.core : [],
          coreStatus
        ),
        latelyTimeline: Array.isArray(snapshot?.timelines?.lately) ? snapshot.timelines.lately : [],
      },
      people: {
        core: { matches: [], emptyMessage: null },
        lately: { matches: [], emptyMessage: null },
      },
      recommendations: {
        core: { boards: [], boardGroups: [], posts: [], creators: [] },
        lately: { boards: [], boardGroups: [], posts: [], creators: [] },
      },
    },
    social: { similarUsers: [], nearbyUsers: [], contrastUsers: [] },
    recommendations: { boards: [], posts: [] },
    history: compactHistory(snapshot?.history || []),
  };

  // Release 2.2.19 (owner, 14 Nov 2026: learning off = "no new data collected or used"): with learning off the
  // tracker shows its saved, paused state, and nothing is recommended or matched from the taste it learned.
  if (learningOff) {
    const off = { available: false, lockedReason: "Learning is off, so we can't suggest things based on your taste.", lockedHint: "Turn learning back on in Verse Settings › Data & Learning to see what fits you." };
    out.learningOff = true;
    out.sectionAvailability = { ...sectionAvailability, people: off, recommendations: off };
    return out;
  }

  try {
    const coreVec = normalizeTasteVec(snapshot?.layers?.core?.tasteVec || snapshot?.tasteVec || {});
    const latelyVec = normalizeTasteVec(snapshot?.layers?.lately?.tasteVec || snapshot?.latelyTasteVec || {});
    const coreIdentity = snapshot?.layers?.core?.identity || snapshot?.identity || null;
    const latelyIdentity = snapshot?.layers?.lately?.identity || null;
    const relationship = snapshot?.layers?.relationship || null;

    // --- Your Aesthetic section (always built) ---
    out.sections.yourAesthetic.core = {
      status: coreStatus,
      identity: coreIdentity || null,
      confidence: clamp01(coreIdentity?.confidence || 0),
      distinctiveness: clamp01(snapshot?.layers?.core?.signals?.distinctiveness ?? snapshot?.signals?.distinctiveness ?? 0),
      stabilityStatus: snapshot?.layers?.core?.signals?.evolutionStatus || snapshot?.signals?.evolutionStatus || "forming",
      representativeImages: [],
      explanation: snapshot?.layers?.core?.explanation || snapshot?.explanation || null,
      insightCards: buildCoreInsightCards({
        snapshot,
        coreIdentity,
        relationship,
        corePosts: [],
      }),
    };

    out.sections.yourAesthetic.lately = {
      status: latelyStatus,
      identity: latelyIdentity || null,
      confidence: clamp01(latelyIdentity?.confidence || 0),
      evolutionStatus: snapshot?.layers?.lately?.signals?.evolutionStatus || "forming",
      recentPosts: [],
      insight: buildLatelyInsight({
        latelyIdentity,
        relationship,
        latelyPosts: [],
      }),
      explanation: snapshot?.layers?.lately?.explanation || null,
    };

    out.sections.evolution.coreTimeline = ensureCoreTimelineStartsFormed(
      Array.isArray(snapshot?.timelines?.core) ? snapshot.timelines.core : [],
      coreStatus
    );
    out.sections.evolution.latelyTimeline = Array.isArray(snapshot?.timelines?.lately) ? snapshot.timelines.lately : [];
    out.sections.evolution.relationship = relationship || null;
    out.sections.evolution.coreDriftNote =
      relationship?.driftTargetLabel && coreReady
        ? `Core is leaning toward ${relationship.driftTargetLabel}.`
        : !coreReady
        ? "Core is still forming from long-term behavior."
        : "Core remains stable for now.";

    // --- Gated sections: only populated when core is ready ---
    if (!coreReady) {
      out.sections.people.core.emptyMessage = "Core matches unlock once your core aesthetic forms.";
      out.sections.people.lately.emptyMessage = "Lately matches unlock once your core aesthetic forms.";

      trackerLog(traceId, "details_build_completed", {
        userId,
        verseType,
        coreStatus,
        latelyStatus,
        gated: true,
        timezone: tz,
      });

      return out;
    }

    const populationRowsRaw = await verseModel.listFeedUserProfilesByVerse({
      verseType,
      excludeSubAccId: subAcc.id,
      limit: TRACKER_CONFIG.recommendations.populationScanLimit,
    });

    // discovery.discoverable — a member can decline being surfaced to others
    // through shared taste. This governs appearing TO others: their own
    // recommendations are unaffected, because opting out of being found is not
    // the same as opting out of finding.
    //
    // Absent means yes. The setting post-dates most rows, and a missing value
    // must not read as a silent opt-out for everyone who has never opened
    // settings — hence an opt-OUT set rather than an allow-list.
    const optedOut = await verseModel
      .listNonDiscoverableSubAccIds({ verseType })
      .catch(() => new Set());
    const populationRows = (populationRowsRaw || []).filter(
      (row) => !optedOut.has(String(row?.subaccount_id ?? row?.subAccId ?? ""))
    );

    const scoredCore = scorePopulationByTaste(coreVec, populationRows);
    const scoredLately = scorePopulationByTaste(latelyVec, populationRows);

    const similar = scoredCore.slice(0, TRACKER_CONFIG.recommendations.similarUsers);

    const nearby = scoredCore
      .filter(
        (x) =>
          x.score >= TRACKER_CONFIG.recommendations.nearbyMinSimilarity &&
          x.score <= TRACKER_CONFIG.recommendations.nearbyMaxSimilarity
      )
      .sort(
        (a, b) =>
          Math.abs(TRACKER_CONFIG.recommendations.nearbyTargetSimilarity - a.score) -
          Math.abs(TRACKER_CONFIG.recommendations.nearbyTargetSimilarity - b.score)
      )
      .slice(0, TRACKER_CONFIG.recommendations.nearbyUsers);

    const contrast = scoredCore
      .slice()
      .reverse()
      .slice(0, TRACKER_CONFIG.recommendations.contrastUsers);

    const corePrimary = coreIdentity?.primaryAestheticId || null;
    const latelyPrimary = latelyIdentity?.primaryAestheticId || null;

    const sameCoreMatches = corePrimary
      ? scoredCore.filter((x) => {
          const row = populationRows.find((p) => Number(p?.subaccount_id) === Number(x?.subAccId));
          const top = topTasteMixEntries(row?.taste_vec || {}, 1)[0] || null;
          return top?.id && String(top.id) === String(corePrimary);
        })
      : [];

    const sameLatelyMatches = latelyPrimary
      ? scoredLately.filter((x) => {
          const row = populationRows.find((p) => Number(p?.subaccount_id) === Number(x?.subAccId));
          const top = topTasteMixEntries(row?.taste_vec || {}, 1)[0] || null;
          return top?.id && String(top.id) === String(latelyPrimary);
        })
      : [];

    const candidateIds = Array.from(
      new Set(
        [...similar, ...nearby, ...contrast, ...sameCoreMatches, ...sameLatelyMatches]
          .map((x) => x.subAccId)
          .filter(Boolean)
      )
    );

    const candidateSubs = await verseModel.fetchSubAccountsByIds({
      subAccIds: candidateIds,
      verseType,
    });

    const byId = new Map((candidateSubs || []).map((s) => [String(s.id), s]));

    out.social.similarUsers = similar
      .map((x) => mapSubAccToTrackerUser(byId.get(String(x.subAccId)), x, "similar"))
      .filter(Boolean);

    out.social.nearbyUsers = nearby
      .map((x) => mapSubAccToTrackerUser(byId.get(String(x.subAccId)), x, "nearby"))
      .filter(Boolean);

    out.social.contrastUsers = contrast
      .map((x) => mapSubAccToTrackerUser(byId.get(String(x.subAccId)), x, "contrast"))
      .filter(Boolean);

    out.sections.people.core.matches = sameCoreMatches
      .slice(0, Math.max(1, toFinite(TRACKER_CONFIG?.v2?.details?.corePeopleLimit, 3)))
      .map((x) => mapSubAccToTrackerUser(byId.get(String(x.subAccId)), x, "core_match"))
      .filter(Boolean);
    out.sections.people.lately.matches = sameLatelyMatches
      .slice(0, Math.max(1, toFinite(TRACKER_CONFIG?.v2?.details?.latelyPeopleLimit, 3)))
      .map((x) => mapSubAccToTrackerUser(byId.get(String(x.subAccId)), x, "lately_match"))
      .filter(Boolean);

    if (!out.sections.people.core.matches.length) {
      out.sections.people.core.emptyMessage = corePrimary
        ? "Your core mix is rare right now. You are standing out."
        : "Core matches will appear once your core forms.";
    }
    if (!out.sections.people.lately.matches.length) {
      out.sections.people.lately.emptyMessage = latelyPrimary
        ? "No close lately matches yet. Check back as your short-term vibe updates."
        : "Lately matches appear once we have enough recent signal.";
    }

    const boardSubAccIds = Array.from(
      new Set([
        ...out.social.similarUsers.map((u) => u.subAccId),
        ...out.sections.people.core.matches.map((u) => u.subAccId),
        ...out.sections.people.lately.matches.map((u) => u.subAccId),
      ])
    );
    const boardPoolLimit = Math.max(
      Number(TRACKER_CONFIG.recommendations.boards) || 10,
      Number(toFinite(TRACKER_CONFIG?.v2?.details?.coreBoardsLimit, 6)) +
        Number(toFinite(TRACKER_CONFIG?.v2?.details?.latelyBoardsLimit, 6))
    );
    const boardSeedPool = await verseModel.listPublicBoardsBySubAccIds({
      verseType,
      subAccIds: boardSubAccIds,
      limit: boardPoolLimit,
    });
    const boardMinFill = Math.max(3, Math.floor(boardPoolLimit * 0.45));
    let boardPoolSource = "match_pool";
    let boardPool = Array.isArray(boardSeedPool) ? boardSeedPool : [];

    if (boardPool.length < boardMinFill) {
      const broadBoards = await verseModel.listPublicBoardsByVerse({
        verseType,
        limit: Math.max(boardPoolLimit * 2, 16),
        excludeSubAccId: subAcc?.id || null,
      });
      const byBoardId = new Map();
      for (const b of boardPool) {
        if (b?.id == null) continue;
        byBoardId.set(String(b.id), b);
      }
      for (const b of broadBoards || []) {
        if (b?.id == null) continue;
        const key = String(b.id);
        if (!byBoardId.has(key)) byBoardId.set(key, b);
      }
      boardPool = Array.from(byBoardId.values());
      if ((broadBoards || []).length) {
        boardPoolSource = boardSeedPool.length ? "match_plus_public_pool" : "public_pool";
      }
    }

    const boardOwnerIds = Array.from(
      new Set(
        boardPool
          .map((b) => normalizeSubAccId(b?.subAccId))
          .filter((x) => x != null)
      )
    );
    const missingBoardOwnerIds = boardOwnerIds.filter((id) => !byId.has(String(id)));
    if (missingBoardOwnerIds.length) {
      const boardOwnerSubs = await verseModel.fetchSubAccountsByIds({
        subAccIds: missingBoardOwnerIds,
        verseType,
      });
      for (const s of boardOwnerSubs || []) {
        if (!s?.id) continue;
        byId.set(String(s.id), s);
      }
    }

    const boardOwnerSubsForPool = boardOwnerIds
      .map((id) => byId.get(String(id)))
      .filter(Boolean);
    const boardOwnerSettingsBySubAccId = await buildOwnerSettingsBySubAccIdMap({
      ownerSubs: boardOwnerSubsForPool,
      verseType,
    });
    boardPool = boardPool.filter((board) => {
      const ownerId = normalizeSubAccId(board?.subAccId);
      if (ownerId == null) return false;
      const ownerSub = byId.get(String(ownerId));
      if (!ownerSub) return false;

      const ownerSettings = boardOwnerSettingsBySubAccId.get(String(ownerId)) || {
        privacy: { accountPrivate: false },
      };
      const access = buildPrivateAccessState({
        viewerSubAcc: subAcc,
        targetSubAcc: ownerSub,
        targetSettings: ownerSettings,
      });
      return !!access.canViewPrivateContent;
    });

    const boardVecById = new Map();
    const boardIds = boardPool
      .map((b) => b?.id)
      .filter((id) => id != null);

    if (boardIds.length) {
      let boardPostRows = [];
      try {
        boardPostRows = await verseModel.getBoardPostIdsByBoardIds({
          boardIds,
          limitPerBoard: 24,
        });
      } catch (err) {
        logError({
          traceId,
          where: "buildTrackerDetails.boardPostIds",
          req: null,
          extra: { userId, verseType, boardCount: boardIds.length },
          err,
        });
        boardPostRows = [];
      }

      const boardPostIdsByBoardId = new Map(
        (boardPostRows || []).map((row) => [String(row.boardId), Array.isArray(row.postIds) ? row.postIds : []])
      );
      const allBoardPostIds = Array.from(
        new Set(
          (boardPostRows || [])
            .flatMap((row) => (Array.isArray(row.postIds) ? row.postIds : []))
            .map((id) => String(id))
            .filter(Boolean)
        )
      );

      let boardFeatRows = [];
      if (allBoardPostIds.length) {
        try {
          boardFeatRows = await chunkedGetFeedPostFeatures(allBoardPostIds, verseType, 300);
        } catch (err) {
          logError({
            traceId,
            where: "buildTrackerDetails.boardPostFeatures",
            req: null,
            extra: { userId, verseType, postCount: allBoardPostIds.length },
            err,
          });
          boardFeatRows = [];
        }
      }

      const boardFeatByPostId = new Map(
        (boardFeatRows || []).map((row) => [String(row.post_id), row])
      );

      for (const board of boardPool) {
        const bid = String(board?.id ?? "");
        if (!bid) continue;

        const postIds = boardPostIdsByBoardId.get(bid) || [];
        const vecAccum = {};
        let vecCount = 0;

        for (const pid of postIds) {
          const feat = boardFeatByPostId.get(String(pid));
          const vec = normalizeTasteVec(feat?.aesthetic_vec || {});
          if (!Object.values(vec).some((v) => Number(v) > 0)) continue;
          vecCount += 1;
          for (const key of Object.keys(vec)) {
            vecAccum[key] = Number(vecAccum[key] || 0) + Number(vec[key] || 0);
          }
        }

        let boardVec = null;
        if (vecCount > 0) {
          boardVec = normalizeTasteVec(vecAccum);
        } else {
          const fallbackVec = normalizeTasteVec(
            computeAestheticVec({
              tweet: `${String(board?.name || "").trim()} ${String(board?.description || "").trim()}`.trim(),
            })
          );
          if (Object.values(fallbackVec).some((v) => Number(v) > 0)) {
            boardVec = fallbackVec;
          }
        }

        if (boardVec) boardVecById.set(bid, boardVec);
      }
    }

    out.recommendations.boards = boardPool.map((b) => {
      const owner = byId.get(String(b.subAccId));
      const ownerPd = owner?.profiledata || {};
      const boardVec = boardVecById.get(String(b.id)) || null;
      const topAestheticId = boardVec ? (topAesthetics(boardVec, 1)?.[0] || null) : null;
      return {
        id: b.id,
        name: b.name,
        description: b.description,
        displayImageUrl: projectVerseBoardForResponse(b).displayImageUrl,
        subAccId: b.subAccId,
        ownerUsername: ownerPd.username || null,
        ownerDisplayName: ownerPd.name || ownerPd.username || null,
        createdAt: b.createdAt || null,
        updatedAt: b.updatedAt || null,
        topAestheticId,
        topAestheticLabel: topAestheticId ? resolveAestheticLabel(topAestheticId) : null,
      };
    });

    const allPostsRaw = await verseModel.getVersePostsForSubaccount(userId, subAcc.id);
    // PS-SEC-API-071 sibling: the tracker's community posts come from the same unfiltered template pool (no
    // moderation, no visibility); the reader rule applies, and the viewer's own posts get the owner projection.
    const allPosts = await filterPostsByPrivateAccess({
      posts: await readablePostItemsForViewer(allPostsRaw, subAcc, { getId: pickPostIdFromPost }),
      viewerSubAcc: subAcc,
      verseType,
    });
    const posts = selectPostCandidatePool(allPosts, {
      limit: 2200,
      preferLatest: false,
    });
    const resolvedPostIdCount = (allPosts || []).reduce(
      (count, p) => (pickPostIdFromPost(p) != null ? count + 1 : count),
      0
    );
    const postIds = (posts || [])
      .map((p) => pickPostIdFromPost(p))
      .filter((id) => id != null);
    const feats = await chunkedGetFeedPostFeatures(postIds, verseType);
    const featByPostId = new Map((feats || []).map((f) => [String(f.post_id), f]));

    const coreScoreBySubAcc = new Map(
      (scoredCore || [])
        .map((x) => [String(x?.subAccId), clamp01(x?.score || 0)])
        .filter(([k]) => !!k)
    );
    const latelyScoreBySubAcc = new Map(
      (scoredLately || [])
        .map((x) => [String(x?.subAccId), clamp01(x?.score || 0)])
        .filter(([k]) => !!k)
    );

    const rankedCoreBoards = rankBoardsForLayer(
      out.recommendations.boards,
      coreScoreBySubAcc,
      "core",
      coreVec,
      boardVecById
    );
    const rankedLatelyBoards = rankBoardsForLayer(
      out.recommendations.boards,
      latelyScoreBySubAcc,
      "lately",
      latelyVec,
      boardVecById
    );

    const corePostBundle = rankTrackerPostsForLayer({
      posts,
      featByPostId,
      targetVec: coreVec,
      viewerSubAccId: subAcc?.id,
      mode: "core",
    });
    const latelyPostBundle = rankTrackerPostsForLayer({
      posts,
      featByPostId,
      targetVec: latelyVec,
      viewerSubAccId: subAcc?.id,
      mode: "lately",
    });

    const rankedCorePosts = corePostBundle.items.slice(
      0,
      Math.max(TRACKER_CONFIG.recommendations.posts, toFinite(TRACKER_CONFIG?.v2?.details?.corePostsLimit, 8))
    );
    const rankedLatelyPosts = latelyPostBundle.items.slice(
      0,
      Math.max(TRACKER_CONFIG.recommendations.posts, toFinite(TRACKER_CONFIG?.v2?.details?.latelyPostsLimit, 8))
    );

    const toPostDto = ({ post, postId, score, topAestheticId, reason, source }) => {
      const projectedPost = projectVersePostForResponse(post);
      return {
        id: postId ?? pickPostIdFromPost(projectedPost),
        caption: pickCaptionFromPost(projectedPost),
        image:
          pickCoverUrlFromPost(projectedPost) ||
          projectedPost?.image ||
          projectedPost?.image_url ||
          projectedPost?.thumbnail_url ||
          projectedPost?.cover_url ||
          null,
        userHandle: pickUserHandleFromPost(projectedPost),
        ownerSubAccId: postOwnerSubAccId(projectedPost),
        score: Number(score.toFixed(4)),
        topAestheticId: topAestheticId || null,
        topAestheticLabel: topAestheticId ? resolveAestheticLabel(topAestheticId) : null,
        reason: reason || null,
        source: source || null,
        likeCount: Number(projectedPost?.like_count || 0),
        commentCount: Number(projectedPost?.comment_count || 0),
        viewCount: Number(projectedPost?.view_count || 0),
      };
    };

    out.recommendations.posts = rankedCorePosts
      .slice(0, TRACKER_CONFIG.recommendations.posts)
      .map(toPostDto);

    const coreBoardsLimit = Math.max(1, toFinite(TRACKER_CONFIG?.v2?.details?.coreBoardsLimit, 6));
    const latelyBoardsLimit = Math.max(1, toFinite(TRACKER_CONFIG?.v2?.details?.latelyBoardsLimit, 6));
    const creatorsLimit = Math.max(1, toFinite(TRACKER_CONFIG?.v2?.details?.creatorsLimit, 6));
    const corePostsLimit = Math.max(1, toFinite(TRACKER_CONFIG?.v2?.details?.corePostsLimit, 8));
    const latelyPostsLimit = Math.max(1, toFinite(TRACKER_CONFIG?.v2?.details?.latelyPostsLimit, 8));

    const coreBoardAffinityFloor = 0.16;
    const latelyBoardAffinityFloor = 0.2;
    const coreAffinityFilteredBoards = rankedCoreBoards.filter(
      (b) => Number(b?.boardAffinity || 0) >= coreBoardAffinityFloor || Number(b?.ownerAffinity || 0) >= 0.66
    );
    const latelyAffinityFilteredBoards = rankedLatelyBoards.filter(
      (b) => Number(b?.boardAffinity || 0) >= latelyBoardAffinityFloor || Number(b?.ownerAffinity || 0) >= 0.6
    );

    const coreBoardPoolForSlice =
      coreAffinityFilteredBoards.length >= Math.max(2, Math.floor(coreBoardsLimit * 0.5))
        ? coreAffinityFilteredBoards
        : rankedCoreBoards;
    const latelyBoardPoolForSlice =
      latelyAffinityFilteredBoards.length >= Math.max(2, Math.floor(latelyBoardsLimit * 0.5))
        ? latelyAffinityFilteredBoards
        : rankedLatelyBoards;

    out.sections.recommendations.core.boards = coreBoardPoolForSlice.slice(0, coreBoardsLimit);
    out.sections.recommendations.lately.boards = latelyBoardPoolForSlice.slice(0, latelyBoardsLimit);
    out.sections.recommendations.core.boardGroups = groupBoardsByAesthetic(
      out.sections.recommendations.core.boards
    );
    out.sections.recommendations.lately.boardGroups = groupBoardsByAesthetic(
      out.sections.recommendations.lately.boards
    );
    out.sections.recommendations.core.posts = rankedCorePosts.slice(0, corePostsLimit).map(toPostDto);
    out.sections.recommendations.lately.posts = rankedLatelyPosts.slice(0, latelyPostsLimit).map(toPostDto);
    const coreCreatorPool = uniqueUsersBySubAcc(
      out.sections.people.core.matches.length
        ? out.sections.people.core.matches
        : out.social.similarUsers
    );
    const latelyCreatorPool = uniqueUsersBySubAcc(
      out.sections.people.lately.matches.length
        ? out.sections.people.lately.matches
        : [...out.social.nearbyUsers, ...out.social.similarUsers]
    );
    out.sections.recommendations.core.creators = coreCreatorPool.slice(0, creatorsLimit);
    out.sections.recommendations.lately.creators = latelyCreatorPool.slice(0, creatorsLimit);
    out.sections.recommendations.meta = {
      postPoolSource: {
        core: corePostBundle.poolSource,
        lately: latelyPostBundle.poolSource,
      },
      boardPoolSource,
      candidateCount: {
        total: corePostBundle.totalCount,
        community: corePostBundle.communityCount,
        boards: boardPool.length,
        resolvedPostIds: resolvedPostIdCount,
      },
    };

    const coreRepresentativeCandidates = corePostBundle.items.map((item) => ({
      post: item?.post || null,
      id: item?.postId ?? pickPostIdFromPost(item?.post) ?? null,
      image: pickCoverUrlFromPost(item?.post),
      topAestheticId: item?.topAestheticId || null,
      topAestheticLabel: item?.topAestheticId ? resolveAestheticLabel(item.topAestheticId) : null,
      score: toFinite(item?.score, 0),
      createdAt: item?.post?.created_at || item?.post?.createdAt || null,
    }));
    const coreTargetIdKey = normalizeAestheticKey(coreIdentity?.primaryAestheticId || null);
    const coreTargetLabelKey = normalizeAestheticKey(coreIdentity?.label || null);
    const coreRepTargetMatches = coreRepresentativeCandidates.filter((x) => {
      const topIdKey = normalizeAestheticKey(x?.topAestheticId || null);
      const topLabelKey = normalizeAestheticKey(x?.topAestheticLabel || null);
      return (
        (!!coreTargetIdKey && (topIdKey === coreTargetIdKey || topLabelKey === coreTargetIdKey)) ||
        (!!coreTargetLabelKey && (topIdKey === coreTargetLabelKey || topLabelKey === coreTargetLabelKey))
      );
    }).length;

    const coreRepresentativeImages = representativeCoreImages({
      posts: coreRepresentativeCandidates,
      targetAestheticId: coreIdentity?.primaryAestheticId || null,
      targetAestheticLabel: coreIdentity?.label || null,
      limit: Math.max(1, toFinite(TRACKER_CONFIG?.v2?.details?.representativeImages, 3)),
    });

    const latelyRecentPosts = selectLatelyRecentPosts(
      latelyPostBundle.items,
      latelyIdentity,
      Math.max(1, toFinite(TRACKER_CONFIG?.v2?.details?.latelyRecentPosts, 4)),
    ).map(toPostDto);

    // Enrich yourAesthetic with data from recommendations (only reached when core is ready)
    out.sections.yourAesthetic.core.representativeImages = coreRepresentativeImages;
    out.sections.yourAesthetic.core.representativeImageMeta = {
      candidates: coreRepresentativeCandidates.length,
      targetMatches: coreRepTargetMatches,
      selected: coreRepresentativeImages.length,
    };
    out.sections.yourAesthetic.core.insightCards = buildCoreInsightCards({
      snapshot,
      coreIdentity,
      relationship,
      corePosts: out.sections.recommendations.core.posts,
    });
    out.sections.yourAesthetic.lately.recentPosts = latelyRecentPosts;
    out.sections.yourAesthetic.lately.insight = buildLatelyInsight({
      latelyIdentity,
      relationship,
      latelyPosts: latelyRecentPosts,
    });

    trackerLog(traceId, "details_build_completed", {
      userId,
      verseType,
      coreStatus,
      latelyStatus,
      corePrimary: coreIdentity?.primaryAestheticId || null,
      latelyPrimary: latelyIdentity?.primaryAestheticId || null,
      corePeople: out.sections.people.core.matches.length,
      latelyPeople: out.sections.people.lately.matches.length,
      corePosts: out.sections.recommendations.core.posts.length,
      latelyPosts: out.sections.recommendations.lately.posts.length,
      coreBoards: out.sections.recommendations.core.boards.length,
      latelyBoards: out.sections.recommendations.lately.boards.length,
      coreRepImages: coreRepresentativeImages.length,
      coreRepCandidates: coreRepresentativeCandidates.length,
      coreRepTargetMatches,
      resolvedPostIds: resolvedPostIdCount,
      corePostPoolSource: out.sections?.recommendations?.meta?.postPoolSource?.core || null,
      latelyPostPoolSource: out.sections?.recommendations?.meta?.postPoolSource?.lately || null,
      boardPoolSource: out.sections?.recommendations?.meta?.boardPoolSource || null,
      timezone: tz,
    });
  } catch (err) {
    trackerLog(traceId, "details_build_failed", {
      userId,
      verseType,
      timezone: tz,
      err: safeErr(err),
    });
  }

  return out;
}

function resolveChatChannelForSnapshot({ verseType, requestedChannelKey, snapshot }) {
  const reqKey = String(requestedChannelKey || "").trim().toLowerCase();
  if (!reqKey) return null;

  const isGlobalAlias =
    GLOBAL_ROOM_KEYS.has(reqKey) ||
    reqKey === `${verseType}-global` ||
    reqKey === "global";

  if (!isGlobalAlias) return {
    channelKey: String(requestedChannelKey),
    source: "requested",
    reason: "explicit_channel",
    primaryAestheticId: null,
  };

  const routing = deriveChatRouting({
    verseType,
    snapshot: snapshot || { status: "forming", identity: {}, stats: {} },
    previousRouting: snapshot?.chatRouting || null,
  });

  return routing;
}


function normalizeHashtags(x) {
  const arr =
    Array.isArray(x) ? x :
    (typeof x === "string" ? x.split(",") : []);

  return arr
    .map((t) => String(t || "").replace(/^#/, "").trim())
    .filter(Boolean)
    .slice(0, 24);
}

function enforceSingleCover(media) {
  if (!Array.isArray(media) || media.length === 0) return media;
  if (!media.some((m) => m && typeof m === "object" && m.isCover)) media[0].isCover = true;

  let seen = false;
  for (const m of media) {
    if (!m || typeof m !== "object") continue;
    if (m.isCover && !seen) seen = true;
    else if (m.isCover && seen) m.isCover = false;
  }
  return media;
}

// ──────────────────────────────────────────────────────────────────────────
// Verse System V2 — Feed V2 semantic-field validation
// ──────────────────────────────────────────────────────────────────────────

const FEED_V2_CONTENT_FAMILIES = new Set([
  "text_only", "text_image", "image_dominant", "video_long", "video_short",
]);
const FEED_V2_LAYOUT_FAMILIES   = new Set(["column", "masonry", "grid"]);
const FEED_V2_FOCUS_MODES       = new Set([
  "reader", "contextual", "gallery", "watch", "rail",
]);
const FEED_V2_COMPOSITION_MODES = new Set(["text_first", "image_first"]);
const FEED_V2_VIDEO_DURATIONS   = new Set(["short", "long"]);

/**
 * Extract a flat URL list from the JSONB `media` column. The column may hold
 * a single string, an array of strings, an array of objects ({ url|src }),
 * or a single object. Returns at most one URL per media entry, in order, so
 * gallery viewers can scroll through every asset (not just a coverUrl).
 */
function extractMediaUrls(media) {
  if (!media) return [];
  const out = [];
  const push = (v) => {
    if (typeof v === "string" && v) out.push(v);
  };
  if (typeof media === "string") {
    push(media);
  } else if (Array.isArray(media)) {
    for (const m of media) {
      if (!m) continue;
      if (typeof m === "string") push(m);
      else if (typeof m === "object") {
        push(m.url || m.src || m.uri || m.href || "");
      }
    }
  } else if (typeof media === "object") {
    push(media.url || media.src || media.uri || media.href || "");
  }
  return out;
}

function projectMediaCollectionForResponse(value) {
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (!item || typeof item !== "object") return projectMediaUrl(item);
      const provider = String(item.storageProvider || item.storage_provider || "").toLowerCase();
      return projectMediaDeep(
        provider && provider !== "supabase" ? item : projectMediaItem(item),
      );
    });
  }
  if (value && typeof value === "object") {
    if (Array.isArray(value.visualMedia)) {
      return {
        ...projectMediaDeep(value),
        visualMedia: projectMediaCollectionForResponse(value.visualMedia),
      };
    }
    const provider = String(value.storageProvider || value.storage_provider || "").toLowerCase();
    return projectMediaDeep(
      provider && provider !== "supabase" ? value : projectMediaItem(value),
    );
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if ((trimmed.startsWith("[") || trimmed.startsWith("{")) && trimmed.length > 1) {
      try {
        return JSON.stringify(projectMediaCollectionForResponse(JSON.parse(trimmed)));
      } catch {
        // Historical plain-string URLs are handled below without changing shape.
      }
    }
    return projectMediaUrl(value);
  }
  return value;
}

// VERSE-B6 C6-OP.1: one response shape for a recovered Reader create.
function sendReaderCreateOutcome(res, outcome) {
  for (const [name, value] of Object.entries(outcome.headers || {})) res.set?.(name, value);
  if (outcome.row) {
    return res.status(200).json({ ok: true, replayed: true, postId: outcome.row.id,
      post: projectVersePostForResponse(outcome.row), ...(outcome.review ? { review: outcome.review } : {}) });
  }
  return res.status(outcome.status).json(outcome.body);
}

export function projectVersePostForResponse(post) {
  if (!post || typeof post !== "object") return post;
  // The persisted gate is for moderation, not an author/read response. Keep
  // ordinary metadata and the existing owner-safe review/receipt contracts.
  if (post.metadata && typeof post.metadata === "object" && Object.hasOwn(post.metadata, "moderationGate")) {
    const { moderationGate: _privateGate, ...metadata } = post.metadata;
    post = { ...post, metadata };
  }
  const media = projectMediaCollectionForResponse(post.media);
  return projectMediaDeep(media === post.media ? post : { ...post, media });
}

export function projectVerseMessageForResponse(message) {
  if (!message || typeof message !== "object") return message;
  const urlKey = Object.prototype.hasOwnProperty.call(message, "media_url")
    ? "media_url"
    : "mediaUrl";
  const provider = String(
    message.storageProvider
      || message.storage_provider
      || message.media_storage_provider
      || "",
  ).toLowerCase();
  let projected = message;
  if (!provider || provider === "supabase") {
    const projectionInput = projectMediaItem({
      ...message,
      storageProvider:
        message.storageProvider
        || message.storage_provider
        || message.media_storage_provider,
      storageBucket:
        message.storageBucket
        || message.storage_bucket
        || message.media_storage_bucket,
      storageObjectKey:
        message.storageObjectKey
        || message.storage_object_key
        || message.media_storage_object_key,
    }, { urlKey });
    if (projectionInput[urlKey] !== message[urlKey]) {
      projected = { ...message, [urlKey]: projectionInput[urlKey] };
    }
  }
  if (Array.isArray(projected.attachments)) {
    projected = {
      ...projected,
      attachments: projectMediaCollectionForResponse(projected.attachments),
    };
  }
  // REFINEMENT List 01 S4 (L1): a Look Into picker GIF (dm_messages.provider_gif) is a GIPHY reference,
  // shown as one more attachment; the column itself never reaches a client.
  if (Object.prototype.hasOwnProperty.call(projected, "provider_gif")) {
    const { provider_gif: providerGif, ...rest } = projected;
    const withGif = withProviderGifAttachment(Array.isArray(rest.attachments) ? rest.attachments : [], providerGif);
    projected = withGif.length ? { ...rest, attachments: withGif } : rest;
  }
  return projectMediaDeep(projected);
}

export function projectVerseBoardForResponse(board) {
  if (!board || typeof board !== "object") return board;
  const next = { ...board };
  const objectKey = next.coverStoragePath || next.cover_image_object_key || null;
  const projectedCover = objectKey
    ? projectStorageObject({
        bucket: process.env.SUPABASE_MEDIA_BUCKET || "rora-media",
        objectKey,
      })
    : null;
  next.displayImageUrl = projectedCover || projectMediaUrl(next.displayImageUrl);
  if (Array.isArray(next.items)) {
    next.items = next.items.map(projectVersePostForResponse);
  }
  // Durable identity is an internal projection input, not a browser contract.
  delete next.coverStoragePath;
  delete next.cover_image_object_key;
  return projectMediaDeep(next);
}

/**
 * Attach Feed V2 semantic fields under their camelCase contract names.
 * The DB exposes them as snake_case columns (content_family, etc.); the
 * Verse System V2 contract document the frontend will build against uses
 * camelCase. This helper layers the camelCase names on top, leaving the
 * snake_case fields in place so legacy callers keep working.
 *
 * Also derives `mediaUrls` (flat list of every asset URL) so the gallery /
 * watch viewers can iterate through all media without re-parsing the JSONB
 * `media` blob themselves.
 */
function withFeedV2Aliases(item) {
  if (!item || typeof item !== "object") return item;
  const projected = projectVersePostForResponse(item);
  const derivedMediaUrls = extractMediaUrls(projected.media);
  return {
    ...projected,
    contentFamily:      projected.contentFamily      ?? projected.content_family       ?? null,
    layoutFamily:       projected.layoutFamily       ?? projected.layout_family        ?? null,
    focusMode:          projected.focusMode          ?? projected.focus_mode            ?? null,
    compositionMode:    projected.compositionMode    ?? projected.composition_mode      ?? null,
    videoDurationClass: projected.videoDurationClass ?? projected.video_duration_class  ?? null,
    mediaUrls:          derivedMediaUrls.length > 0
      ? derivedMediaUrls
      : Array.isArray(projected.mediaUrls)
      ? projectMediaCollectionForResponse(projected.mediaUrls)
      : [],
  };
}

/**
 * Pluck Feed V2 semantic fields from a request payload, validating each
 * against its allowed value set. Unknown values throw a 400 — they should
 * never silently degrade. Missing fields are returned as null so the DB
 * layer can fall through to its existing defaults.
 */
function pickFeedV2Fields(src = {}) {
  const out = {
    contentFamily: null,
    layoutFamily: null,
    focusMode: null,
    compositionMode: null,
    videoDurationClass: null,
  };

  const checks = [
    ["contentFamily",      "content_family",       FEED_V2_CONTENT_FAMILIES],
    ["layoutFamily",       "layout_family",        FEED_V2_LAYOUT_FAMILIES],
    ["focusMode",          "focus_mode",           FEED_V2_FOCUS_MODES],
    ["compositionMode",    "composition_mode",     FEED_V2_COMPOSITION_MODES],
    ["videoDurationClass", "video_duration_class", FEED_V2_VIDEO_DURATIONS],
  ];
  for (const [camel, snake, allowed] of checks) {
    const raw = src[camel] ?? src[snake];
    if (raw == null || raw === "") continue;
    const v = String(raw);
    if (!allowed.has(v)) {
      const e = new Error(`Invalid ${camel}: ${v}`);
      e.code = "INVALID_FEED_V2_FIELD";
      throw e;
    }
    out[camel] = v;
  }
  return out;
}

/**
 * Reader recipe (editorial_journal.reader) server-side guard. A request is a
 * Reader context only when the verse's compiled manifest declares the Reader
 * recipe. This reads `verses.compiled_payload.manifest` (memoized on ctx) — it
 * never trusts a client-submitted recipe key. Predefined verses (no verseId)
 * resolve to a null manifest and are never Reader, so non-Reader post/feed
 * behavior is unchanged.
 */
async function isReaderVerseContext(ctx) {
  try {
    const manifest = await ensureManifest(ctx);
    return isReaderManifest(manifest);
  } catch (err) {
    logger.warn({ err, verseId: ctx?.verseId, context: "isReaderVerseContext" }, "reader guard manifest read failed");
    return false;
  }
}

async function resolveReaderPublicationAuthority({ verseId, userId }) {
  try {
    const context = await resolveReaderRuntimeAuthority({ verseId, userId, requireOwner: true });
    return { ok: true, ...context };
  } catch (err) {
    if (err instanceof ReaderRuntimeError) {
      return { ok: false, status: err.httpStatus, code: err.code };
    }
    throw err;
  }
}


/**
 * For a page of feed items belonging to a Reader verse, attach each post's
 * metadata + a sanitized reader projection AND its visibility (all batch-
 * fetched, since the feed-pool RPC omits `metadata` and `visibility`). Without
 * the visibility projection the archive owner can never see which works are
 * private/members — they all default to "public" client-side. Non-Reader
 * verses never call this. Item ids are unchanged.
 */
async function enrichReaderFeedItemsMetadata(items) {
  const ids = (items || []).map((i) => i?.id).filter((v) => v != null).map(String);
  if (!ids.length) return items;
  const byId = new Map();
  try {
    const { data, error } = await supabase
      .from("rora_posts")
      .select("id, metadata, visibility")
      .in("id", ids);
    if (error) return items;
    for (const row of data || []) byId.set(String(row.id), row);
  } catch {
    return items;
  }
  return items.map((item) => {
    const row = byId.get(String(item.id)) || null;
    const md = row ? (row.metadata ?? null) : null;
    const reader = projectReaderMetadata(md);
    return {
      ...item,
      metadata: md,
      ...(row && row.visibility != null ? { visibility: row.visibility } : {}),
      ...(reader ? { reader } : {}),
    };
  });
}

/**
 * THE AUTHOR'S CONTENT WARNING, AND WHO IS ALLOWED THE POST AT ALL.
 *
 * This used to be `enrichFeedItemsSensitivity`, which projected
 * `metadata.contentWarning` onto `item.sensitive` so the shared feed card
 * could blur it. Its own comment was careful about what it was not: a
 * disclosure control rather than an access control, with the note that content
 * a reader may not see "must be kept out of the payload by audience and
 * moderation, upstream of here".
 *
 * For age, nothing upstream did that — `is_minor` and `age_band` were
 * computed, stored and re-checked daily, and read by no content path anywhere.
 * So the blur was the only thing between a 16-year-old and material marked for
 * adults, and a blur is one client setting away from nothing at all.
 *
 * `applyContentAccess` is that missing upstream step, in
 * `roraArch/services/contentAccessService.js`. It still emits `sensitive` for
 * a viewer who may have the post, so the card's blur and `feed.showSensitive`
 * are untouched; it withholds the body entirely from a viewer who may not.
 * The two have opposite failure rules and that is the reason they are one
 * function apart rather than one flag apart — see that file's header.
 */

/**
 * Showcase Wall recipe (gallery_showcase.showcase_wall) server-side guard. A
 * request is a Showcase context only when the verse's compiled manifest
 * declares the Showcase recipe. This reads `verses.compiled_payload.manifest`
 * (memoized on ctx) — it never trusts a client-submitted recipe key.
 * Predefined verses (no verseId) resolve to a null manifest and are never
 * Showcase, so non-Showcase post/feed behavior is unchanged.
 */
async function isShowcaseVerseContext(ctx) {
  try {
    const manifest = await ensureManifest(ctx);
    return isShowcaseManifest(manifest);
  } catch (err) {
    logger.warn({ err, verseId: ctx?.verseId, context: "isShowcaseVerseContext" }, "showcase guard manifest read failed");
    return false;
  }
}

/**
 * Showcase publication authority, resolved through the canonical Showcase
 * runtime boundary rather than re-derived here. It exists only so the generic
 * post routes can return the RIGHT refusal — 403 for a member who genuinely
 * cannot publish, 404 for a Verse that is not an active Showcase — before
 * redirecting every caller to the typed Showcase mutation routes.
 */
async function resolveShowcasePublicationAuthority({ verseId, userId }) {
  try {
    const context = await resolveShowcaseRuntimeAuthority({ verseId, userId, requireOwner: true });
    return { ok: true, ...context };
  } catch (err) {
    if (err instanceof ShowcaseRuntimeError) {
      return { ok: false, status: err.httpStatus, code: err.code };
    }
    throw err;
  }
}

/**
 * For a page of feed items belonging to a Showcase verse, attach each post's
 * metadata + a sanitized showcase projection AND its visibility (all batch-
 * fetched, since the feed-pool RPC omits `metadata` and `visibility`). Without
 * the visibility projection the wall owner can never see which works are
 * private/members — they all default to "public" client-side. Non-Showcase
 * verses never call this. Item ids are unchanged. No file URLs / signed links
 * are returned — only metadata + resource ids; Resource Core still gates
 * signed access.
 */
async function enrichShowcaseFeedItemsMetadata(items) {
  const ids = (items || []).map((i) => i?.id).filter((v) => v != null).map(String);
  if (!ids.length) return items;
  const byId = new Map();
  try {
    const { data, error } = await supabase
      .from("rora_posts")
      .select("id, metadata, visibility")
      .in("id", ids);
    if (error) return items;
    for (const row of data || []) byId.set(String(row.id), row);
  } catch {
    return items;
  }
  return items.map((item) => {
    const row = byId.get(String(item.id)) || null;
    const md = row ? (row.metadata ?? null) : null;
    const showcase = projectShowcaseMetadata(md);
    return {
      ...item,
      metadata: md,
      ...(row && row.visibility != null ? { visibility: row.visibility } : {}),
      ...(showcase ? { showcase } : {}),
    };
  });
}

/**
 * Collection Atlas recipe (boards_collections.collection_atlas) server-side
 * guard. A request is a Collection Atlas context only when the verse's compiled
 * manifest declares the recipe. This reads `verses.compiled_payload.manifest`
 * (memoized on ctx) — it never trusts a client-submitted recipe key. Predefined
 * verses (no verseId) resolve to a null manifest and are never Collection
 * Atlas, so non-Atlas post/feed behavior is unchanged.
 */
async function isCollectionAtlasVerseContext(ctx) {
  try {
    const manifest = await ensureManifest(ctx);
    return isCollectionAtlasManifest(manifest);
  } catch (err) {
    logger.warn({ err, verseId: ctx?.verseId, context: "isCollectionAtlasVerseContext" }, "collection atlas guard manifest read failed");
    return false;
  }
}

/**
 * For a page of feed items belonging to a Collection Atlas verse, attach each
 * post's metadata + a sanitized collectionAtlas projection AND its visibility
 * (all batch-fetched, since the feed-pool RPC omits `metadata` and
 * `visibility`). Without the visibility projection the atlas owner can never see
 * which entries are private/members — they all default to "public" client-side.
 * Non-Atlas verses never call this. Item ids are unchanged. No file URLs /
 * signed links are returned — only metadata + resource ids; Resource Core still
 * gates signed access.
 */
async function enrichCollectionAtlasFeedItemsMetadata(items) {
  const ids = (items || []).map((i) => i?.id).filter((v) => v != null).map(String);
  if (!ids.length) return items;
  const byId = new Map();
  try {
    const { data, error } = await supabase
      .from("rora_posts")
      .select("id, metadata, visibility")
      .in("id", ids);
    if (error) return items;
    for (const row of data || []) byId.set(String(row.id), row);
  } catch {
    return items;
  }
  return items.map((item) => {
    const row = byId.get(String(item.id)) || null;
    const md = row ? (row.metadata ?? null) : null;
    const collectionAtlas = projectCollectionAtlasMetadata(md);
    return {
      ...item,
      metadata: md,
      ...(row && row.visibility != null ? { visibility: row.visibility } : {}),
      ...(collectionAtlas ? { collectionAtlas } : {}),
    };
  });
}

/**
 * Discovery Loop recipe (media_social.discovery_loop) server-side guard. A
 * request is a Discovery Loop context only when the verse's compiled manifest
 * declares the recipe. This reads `verses.compiled_payload.manifest` (memoized
 * on ctx) — it never trusts a client-submitted recipe key. Predefined verses
 * (no verseId) resolve to a null manifest and are never Discovery Loop, so
 * non-Discovery-Loop post/feed behavior is unchanged.
 */
async function isDiscoveryLoopVerseContext(ctx) {
  try {
    const manifest = await ensureManifest(ctx);
    return isDiscoveryLoopManifest(manifest);
  } catch (err) {
    logger.warn({ err, verseId: ctx?.verseId, context: "isDiscoveryLoopVerseContext" }, "discovery loop guard manifest read failed");
    return false;
  }
}

/**
 * For a page of feed items belonging to a Discovery Loop verse, attach each
 * post's metadata + a sanitized discoveryLoop projection AND its visibility
 * (all batch-fetched, since the feed-pool RPC omits `metadata` and
 * `visibility`). Without the visibility projection the loop owner can never see
 * which posts are private/members — they all default to "public" client-side.
 * Non-Discovery-Loop verses never call this. Item ids are unchanged. No file
 * URLs / signed links are returned — only metadata + resource ids; Resource Core
 * still gates signed access.
 */
async function enrichDiscoveryLoopFeedItemsMetadata(items) {
  const ids = (items || []).map((i) => i?.id).filter((v) => v != null).map(String);
  if (!ids.length) return items;
  const byId = new Map();
  try {
    const { data, error } = await supabase
      .from("rora_posts")
      .select("id, metadata, visibility")
      .in("id", ids);
    if (error) return items;
    for (const row of data || []) byId.set(String(row.id), row);
  } catch {
    return items;
  }
  return items.map((item) => {
    const row = byId.get(String(item.id)) || null;
    const md = row ? (row.metadata ?? null) : null;
    const discoveryLoop = projectDiscoveryLoopMetadata(md);
    return {
      ...item,
      metadata: md,
      ...(row && row.visibility != null ? { visibility: row.visibility } : {}),
      ...(discoveryLoop ? { discoveryLoop } : {}),
    };
  });
}

/**
 * Scope a chat channel key by verseId for user-created verses.
 * Predefined verses (no verseId or owner_user_id IS NULL) keep their existing key.
 */
function getAuthIds(req) {
  // adjust to your auth shape
  const userId = req.user?.id || req.user?.user_id;
  const verseSubaccountId =
    req.user?.verse_subaccount_id ||
    req.user?.subaccount_id ||
    req.user?.active_subaccount_id;

  if (!userId) throw new Error("Missing userId (auth)");
  // verseSubaccountId might be null depending on your system; allow it if needed
  return { userId, verseSubaccountId: verseSubaccountId || null };
}



function b64urlEncode(obj) {
  const s = JSON.stringify(obj);
  return Buffer.from(s, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function b64urlDecode(str) {
  if (!str) return null;
  try {
    const b64 = String(str).replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
    const json = Buffer.from(b64 + pad, "base64").toString("utf8");
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// deterministic jitter in [0,1)
function stableUnitFloatFromString(s) {
  // FNV-1a-ish tiny hash -> [0,1)
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // unsigned -> [0,1)
  return (h >>> 0) / 4294967296;
}

function isUuidLike(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || "").trim());
}

function toEpochMs(value, fallback = Date.now()) {
  const ms = new Date(value || 0).getTime();
  return Number.isFinite(ms) ? ms : fallback;
}

function seedAssetOffsetFromCursor(cursor, total) {
  if (!cursor || !total) return 0;
  const n = Math.floor(stableUnitFloatFromString(String(cursor)) * total);
  return Math.max(0, Math.min(n, total - 1));
}

function seedAssetAestheticVec(row) {
  const direct = ensureNormalizedAestheticVec(row?.aesthetic_vec || emptyVec());
  if (sumPosAesthetic(direct) > 0) return direct;

  const fallback = emptyVec();
  const seen = new Set();
  const ordered = [];
  const topAesthetic = String(row?.top_aesthetic || "").trim();
  if (topAesthetic) ordered.push(topAesthetic);

  const rawTop = Array.isArray(row?.top_aesthetics)
    ? row.top_aesthetics
    : safeJsonParse(row?.top_aesthetics, []);

  if (Array.isArray(rawTop)) {
    for (const entry of rawTop) {
      const key = typeof entry === "string"
        ? entry
        : (entry?.aesthetic || entry?.key || entry?.id || entry?.label);
      const normalized = String(key || "").trim();
      if (normalized) ordered.push(normalized);
    }
  }

  let total = 0;
  for (let i = 0; i < ordered.length; i++) {
    const key = ordered[i];
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const weight = Math.max(0.15, 1 - (i * 0.18));
    fallback[key] = weight;
    total += weight;
  }

  if (total <= 0) return emptyVec();
  return ensureNormalizedAestheticVec(fallback);
}


function buildSeedAssetPostId(assetId) {
  const normalized = String(assetId || "").trim();
  return normalized ? `seed:${normalized}` : null;
}

function extractSeedAssetIdFromPostId(postId) {
  const raw = String(postId || "").trim();
  if (!raw) return null;
  const match = raw.match(/^seed:([0-9a-f-]{36})$/i);
  if (!match) return null;
  const assetId = String(match[1] || "").trim();
  return isUuidLike(assetId) ? assetId : null;
}

/**
 * PLATFORM-SWEEP 2.2.8: the post ids a feed request must leave out. The candidate SQL takes bigint[] and tests
 * `NOT (p.id = ANY(p_exclude_ids))`, so one non-numeric id (an older client's hidden `seed:<uuid>`, which became
 * `null` on the wire) made that test NULL for every row and emptied the page. Numeric ids pass; a `seed:<uuid>` becomes
 * the post the asset is; and a seed asset the viewer hid or dismissed keeps its post out too (taste signals keep
 * working). Anything else is dropped. A failed seed read leaves only the numeric ids, never an empty page.
 */
async function resolveFeedExclusions({ excludeSet, subAcc, verseType, traceId }) {
  const numeric = [];
  const seedAssetIds = [];
  for (const raw of excludeSet || []) {
    const value = String(raw || "").trim();
    if (/^\d{1,18}$/.test(value)) numeric.push(Number(value));
    else {
      const assetId = extractSeedAssetIdFromPostId(value);
      if (assetId) seedAssetIds.push(assetId);
    }
  }
  let promoted = [];
  try {
    const suppressed = subAcc?.id
      ? await seedAssetModel.listSuppressedSeedAssetIds({ subAccId: subAcc.id, verseType })
      : [];
    const assetIds = [...new Set([...seedAssetIds, ...suppressed])];
    promoted = assetIds.length ? await seedAssetModel.listSeedAssetPromotedPostIds(assetIds) : [];
  } catch (err) {
    logger.warn({ err, context: "serveFeedFromCandidates.exclusions", traceId }, "Seed exclusions unavailable; numeric exclusions only");
  }
  const all = [...new Set([...numeric, ...promoted])].filter((id) => Number.isSafeInteger(id) && id > 0);
  return all.length ? all : null;
}

function toSeedAssetFeedItem(row, state = {}) {
  const assetId = String(row?.asset_id || row?.assetId || "").trim();
  const caption = String(row?.caption_raw || row?.captionRaw || "").trim();
  const resolvedMedia = buildSeedAssetFeedMedia(row);
  const primaryMedia = resolvedMedia[0] || null;
  const imageUrl = primaryMedia?.url || null;
  const thumbUrl = primaryMedia?.thumbUrl || imageUrl || null;

  return {
    id: buildSeedAssetPostId(assetId),
    contentOrigin: SEED_ASSET_CONTENT_ORIGIN,
    seedAssetId: assetId,
    verseType: row?.verse_type || AESTHETIC_VERSE_TYPE,
    createdAt:
      row?.published_at
      || row?.publishedAt
      || row?.processed_at
      || row?.processedAt
      || row?.updated_at
      || row?.updatedAt
      || null,
    displayName: RORA_EDITORIAL_NAME,
    displayHandle: RORA_EDITORIAL_HANDLE,
    isSystem: true,
    curatedLabel: row?.curated_label || row?.curatedLabel || "Curated by Rora",
    sourcePlatform: row?.source_platform || row?.sourcePlatform || null,
    sourcePageUrl: row?.source_page_url || row?.sourcePageUrl || null,
    sourceUrl: row?.source_url || row?.sourceUrl || imageUrl,
    imageUrl,
    thumbUrl,
    coverUrl: imageUrl || thumbUrl,
    media: resolvedMedia,
    author: buildSeedAssetFeedAuthor(),
    creatorName: row?.creator_name || row?.creatorName || null,
    creatorUrl: row?.creator_url || row?.creatorUrl || null,
    licenseType: row?.license_type || row?.licenseType || null,
    licenseUrl: row?.license_url || row?.licenseUrl || null,
    attributionText: row?.attribution_text || row?.attributionText || null,
    text: caption,
    likeCount: Math.max(0, Number(row?.like_count ?? row?.likeCount ?? state?.likeCount ?? 0)),
    commentCount: Math.max(0, Number(row?.comment_count ?? row?.commentCount ?? 0)),
    saveCount: Math.max(0, Number(row?.save_count ?? row?.saveCount ?? state?.saveCount ?? 0)),
    viewCount: Math.max(0, Number(row?.view_count ?? row?.viewCount ?? state?.viewCount ?? 0)),
    score: row?.score ?? null,
    sensitive: false,
    likedByMe: Boolean(state?.likedByMe),
    savedByMe: Boolean(state?.savedByMe),
    hiddenByMe: Boolean(state?.hiddenByMe),
    dismissedByMe: Boolean(state?.dismissedByMe),
  };
}

function buildSeedAssetFeedAuthor() {
  return {
    id: "rora-editorial",
    subAccId: null,
    username: RORA_EDITORIAL_USERNAME,
    handle: RORA_EDITORIAL_HANDLE,
    name: RORA_EDITORIAL_NAME,
    displayName: RORA_EDITORIAL_NAME,
    pfp: null,
    isSystem: true,
  };
}

function normalizeRenderableSeedMediaUrl(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  if (text === "null" || text === "undefined") return null;
  if (text.startsWith("{") || text.startsWith("[")) return null;
  if (
    /^https?:\/\//i.test(text)
    || text.startsWith("/")
    || text.startsWith("data:")
    || text.startsWith("blob:")
    || text.startsWith("./")
    || text.startsWith("../")
  ) {
    return text;
  }
  return text.includes("/") || text.includes(".") ? text : null;
}

function resolveSeedAssetMediaUrls(row = {}) {
  const cacheBuster =
    row?.processed_at
    || row?.processedAt
    || row?.updated_at
    || row?.updatedAt
    || row?.published_at
    || row?.publishedAt
    || row?.asset_id
    || row?.assetId
    || row?.id
    || null;

  const storageUrl = appendCacheBuster(
    resolvePublicStorageUrl(row?.storage_object_key || row?.storageObjectKey || null),
    cacheBuster,
  );
  const sourcePayloadUrl = extractSeedAssetSourcePayloadUrl(row?.source_payload || row?.sourcePayload || null);

  const imageUrl = [
    storageUrl,
    row?.image_url,
    row?.imageUrl,
    sourcePayloadUrl,
    row?.thumb_url,
    row?.thumbUrl,
  ]
    .map(normalizeRenderableSeedMediaUrl)
    .find(Boolean)
    || null;

  const thumbUrl = [
    storageUrl,
    row?.thumb_url,
    row?.thumbUrl,
    row?.image_url,
    row?.imageUrl,
    sourcePayloadUrl,
  ]
    .map(normalizeRenderableSeedMediaUrl)
    .find(Boolean)
    || imageUrl
    || null;

  return { imageUrl, thumbUrl };
}

function extractSeedAssetSourcePayloadUrl(payload = null) {
  const source = payload && typeof payload === "object" ? payload : {};
  return [
    source?.src?.original,
    source?.src?.large2x,
    source?.src?.large,
    source?.src?.medium,
    source?.imageUrl,
    source?.image_url,
    source?.image,
    source?.coverUrl,
    source?.cover_url,
    source?.thumbUrl,
    source?.thumb_url,
    extractMediaValue(source?.media),
    extractMediaValue(source?.images),
  ]
    .map(normalizeRenderableSeedMediaUrl)
    .find(Boolean)
    || null;
}

function buildSeedAssetAltText(row = {}) {
  const caption = String(row?.caption_raw || row?.captionRaw || "").trim();
  if (caption) return caption;
  const attribution = String(row?.attribution_text || row?.attributionText || "").trim();
  if (attribution) return attribution;
  return "Curated by Rora";
}

function buildSeedAssetFeedMedia(row = {}) {
  const { imageUrl, thumbUrl } = resolveSeedAssetMediaUrls(row);
  const primaryUrl = imageUrl || thumbUrl;
  if (!primaryUrl) return [];
  return [{
    url: primaryUrl,
    type: "image",
    thumbUrl: thumbUrl || primaryUrl,
    altText: buildSeedAssetAltText(row),
  }];
}



//activity helpers


//Error handling functions
function getTraceId(req, res) {
  // Prefer upstream IDs (CDN/proxy) if present
  const fromHeader =
    req.headers["x-request-id"] ||
    req.headers["x-correlation-id"] ||
    req.headers["x-amzn-trace-id"];

  if (fromHeader) return String(fromHeader);
  if (res?.locals?.traceId) return res.locals.traceId;

  const gen = `tr_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  if (res?.locals) res.locals.traceId = gen;
  return gen;
}

function safeErr(err) {
  if (!err) return { message: "" };
  if (err instanceof Error) {
    return { name: err.name, message: err.message, stack: err.stack };
  }
  return {
    message: err?.message ?? String(err),
    code: err?.code,
    details: err?.details,
    hint: err?.hint,
  };
}

// VERSE-B6S2 (iMac SR-CE9-01): the matched route TEMPLATE ("/verses/join/:token"),
// never the requested URL. A path can carry a credential (an invite token) and
// the shared log minimizer keeps relative paths.
function routeTemplate(req) {
  const path = typeof req?.route?.path === "string" ? req.route.path : null;
  return path ? `${typeof req.baseUrl === "string" ? req.baseUrl : ""}${path}` : undefined;
}

function logError({ traceId, where, req, extra, err }) {
  // One structured blob per failure → easy filtering in logs
  const payload = {
    level: "error",
    traceId,
    where,
    route: routeTemplate(req),
    method: req?.method,
    userId: req?.user?.id,
    extra: extra || {},
    err: safeErr(err),
    ts: new Date().toISOString(),
  };

  logger.error(payload, 'verseService error');
}

function sendError(res, traceId, status, publicMessage, extra = null) {
  return res.status(status).json({
    error: publicMessage,
    ...(extra && typeof extra === "object" ? extra : {}),
    traceId,
  });
}

function sendModerationFailure(res, traceId, field) {
  return res.status(400).json({
    error: "Verse content did not pass our community guidelines.",
    code: "CONTENT_MODERATION_FAILED",
    field,
    traceId,
  });
}

function normalizeIncomingGovernancePatch(rawGovernance) {
  if (rawGovernance === undefined) {
    return { provided: false, governance: null, error: null };
  }

  if (!rawGovernance || typeof rawGovernance !== "object" || Array.isArray(rawGovernance)) {
    return {
      provided: true,
      governance: null,
      error: "governance must be an object",
    };
  }

  if (
    rawGovernance.moderation !== undefined
    && (
      !rawGovernance.moderation
      || typeof rawGovernance.moderation !== "object"
      || Array.isArray(rawGovernance.moderation)
    )
  ) {
    return {
      provided: true,
      governance: null,
      error: "governance.moderation must be an object",
    };
  }

  const roraAssist = rawGovernance.moderation?.roraAssist;
  if (roraAssist !== undefined) {
    const normalized = String(roraAssist || "").trim().toLowerCase();
    if (normalized !== "on" && normalized !== "off") {
      return {
        provided: true,
        governance: null,
        error: "governance.moderation.roraAssist must be 'on' or 'off'",
      };
    }
  }

  // COMMAND PANEL V2 — Phase 6. `governance.roles[]` is the custom-role store.
  // Before this phase the whole object was forwarded UNEXAMINED — only
  // `moderation.roraAssist` was checked — so an owner PATCH could put any value
  // at all into `governance.roles`. Resolution has always failed closed on a
  // malformed bundle, so nothing could be GRANTED by it; what was missing was
  // the owner being TOLD. Phase 1's rule is that a rejection belongs at
  // definition, so the owner learns when they author the role rather than a
  // member learning when they click.
  if (rawGovernance.roles !== undefined) {
    if (!Array.isArray(rawGovernance.roles)) {
      return { provided: true, governance: null, error: "governance.roles must be an array" };
    }
    const normalized = normalizeCustomRoles(rawGovernance.roles);
    if (normalized.rejected.length > 0) {
      return {
        provided: true,
        governance: null,
        error: "governance.roles contains a role this Verse cannot define",
        rejected: normalized.rejected,
      };
    }
    return {
      provided: true,
      governance: { ...rawGovernance, roles: normalized.roles.map((role) => ({ ...role, capabilities: [...role.capabilities] })) },
      error: null,
    };
  }

  return { provided: true, governance: rawGovernance, error: null };
}

async function findFailingVerseIdentityField({
  ownerUserId,
  verseId = null,
  verseType,
  builderConfig,
  fields = [],
}) {
  const config = builderConfig && typeof builderConfig === "object" ? builderConfig : {};
  const traceKey = verseId != null
    ? `verse:${verseId}`
    : `${ownerUserId || "anon"}:${String(config.slug || config.name || "draft").trim().toLowerCase()}`;

  const resolveFieldValue = (fieldPath) => {
    const parts = String(fieldPath || "").split(".").filter(Boolean);
    let current = config;
    for (const part of parts) {
      if (!current || typeof current !== "object") return undefined;
      current = current?.[part];
    }
    return current;
  };

  for (const field of fields) {
    const rawValue = resolveFieldValue(field);
    const text = String(rawValue || "").trim();
    if (!text) continue;

    const result = await moderateVerseIdentityField({
      field,
      value: text,
      ownerUserId,
      verseType,
      verseId,
      traceKey,
      metadataSnapshot: {
        slug: config.slug || null,
        name: config.name || null,
        tagline: config.tagline || null,
        description: config.description || null,
        authorDescription: config.authorDescription || null,
        showcaseTitle: config.showcase?.title || null,
        showcaseDescription: config.showcase?.description || null,
      },
    });

    if (result?.blocked) {
      return field;
    }
  }

  return null;
}


function uniqBigints(arr) {
  return Array.from(
    new Set((arr || []).map((x) => Number(x)).filter((n) => Number.isFinite(n)))
  );
}

function summarizeThreadsForCache(threads) {
  return (threads || []).map((t) => ({
    id: t.id,
    title: t.title,
    isGroup: t.isGroup ?? t.is_group,
    verseType: t.verseType ?? t.verse_type,
    updatedAt: t.updatedAt ?? t.updated_at,
    lastMessageText: t.lastMessageText ?? t.last_message_text,
    lastMessageAt: t.lastMessageAt ?? t.last_message_at,
    lastSenderSubAccId: t.lastSenderSubAccId ?? t.last_sender_subaccount_id,
    createdBySubaccountId: t.createdBySubaccountId ?? t.created_by_subaccount_id ?? null,
    unreadCount: Number(t.unreadCount || 0),
    other: t.other || null,
    others: Array.isArray(t.others) ? t.others : [],
    members: Array.isArray(t.members) ? t.members : [],
  }));
}

function normalizeVerseDmThread(thread) {
  if (!thread || typeof thread !== "object") return null;
  return projectMediaDeep({
    ...thread,
    isGroup: !!(thread.isGroup ?? thread.is_group),
    verseType: thread.verseType || thread.verse_type || null,
    updatedAt: thread.updatedAt || thread.updated_at || null,
    lastMessageText: thread.lastMessageText || thread.last_message_text || "",
    lastMessageAt: thread.lastMessageAt || thread.last_message_at || null,
    lastSenderSubAccId: thread.lastSenderSubAccId || thread.last_sender_subaccount_id || null,
    createdBySubaccountId:
      thread.createdBySubaccountId || thread.created_by_subaccount_id || null,
    unreadCount: Number(thread.unreadCount || 0),
    other: thread.other || null,
    others: Array.isArray(thread.others) ? thread.others : [],
    members: Array.isArray(thread.members) ? thread.members : [],
  });
}

function logActivityDebug(...args) {
  // style A: logActivityDebug({ level, traceId, where, reason, ms, ctx, err })
  if (args.length === 1 && args[0] && typeof args[0] === "object") {
    const { level = "info", traceId, where, reason, ms, ctx, err } = args[0];
    const data = {
      ...(reason ? { reason } : {}),
      ...(ms != null ? { ms } : {}),
      ...(ctx ? { ctx } : {}),
      ...(err ? { err: safeErr(err) } : {}),
    };
    return logActivityDebug(traceId, level, where, data); // forward to style B
  }

  // style B: logActivityDebug(traceId, level, where, data)
  const [traceId, level = "info", where, data = {}] = args;

  const payload = { level, traceId, where, ...data, ts: new Date().toISOString() };

  // keep prod cleaner unless enabled
  const ACTIVITY_DEBUG = ["1", "true", "yes", "on"].includes(
    String(process.env.ACTIVITY_DEBUG || "").toLowerCase()
  );
  if (!ACTIVITY_DEBUG && level === "info") return;

  if (level === "error") logger.error(payload, 'activityDebug');
  else if (level === "warn") logger.warn(payload, 'activityDebug');
  else logger.info(payload, 'activityDebug');
}

function pickOwnerUserIdFromPost(post) {
  if (!post) return null;
  return (
    post.user_id ??
    post.userId ??
    post.owner_user_id ??
    post.author_user_id ??
    post.user_profile?.user_id ??
    post.userProfile?.user_id ??
    post.user_profile?.id ??        // sometimes “profile id” is actually user_id in your shapes
    post.userProfile?.id ??
    null
  );
}

function pickOwnerSubAccIdFromPost(post) {
  if (!post) return null;
  return (
    post.verse_subaccount_id ??
    post.verseSubaccountId ??
    post.owner_verse_subaccount_id ??
    post.author_verse_subaccount_id ??
    null
  );
}




// -------------------- ACTIVITY DEBUGGING --------------------
const ACTIVITY_DEBUG = ["1", "true", "yes", "on"].includes(
  String(process.env.ACTIVITY_DEBUG || "").toLowerCase()
);

function activityHintFromErr(err) {
  const msg = String(err?.message || "");

  // Supabase/PostgREST schema cache mismatch
  if (msg.toLowerCase().includes("schema cache")) {
    return "Schema cache mismatch: your table/columns don’t match what the API thinks exists. Common: recipient_subacc_id vs recipient_sub_acc_id, entity_* vs object_*. Restart/redeploy can help, but usually it’s a column name mismatch.";
  }

  // Postgres missing column
  const mCol = msg.match(/column \"([^\"]+)\".*does not exist/i);
  if (mCol) {
    const col = mCol[1];
    const map = {
      recipient_sub_acc_id: "recipient_subacc_id",
      actor_sub_acc_id: "actor_subacc_id",
      object_type: "entity_type",
      object_id: "entity_id",
    };
    const guess = map[col]
      ? `Looks like you might have named it "${map[col]}" instead of "${col}".`
      : "Likely column name mismatch.";

    return `DB column mismatch (${col}). ${guess}`;
  }

  // Missing table
  const mRel = msg.match(/relation \"([^\"]+)\" does not exist/i);
  if (mRel) return `Missing table: ${mRel[1]} (wrong DB/schema/env vars).`;

  return null;
}

function asPositiveInt(x) {
  const n = Number(x);
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function activityGuardedWrite(traceId, where, ctx, fn) {
  const start = Date.now();

  // Validate tiny misalignments before you even hit DB
  const problems = [];
  if (!ctx?.verseType) problems.push("missing verseType");
  if (ctx?.recipientSubAccId != null && asPositiveInt(ctx.recipientSubAccId) == null) problems.push("invalid recipientSubAccId");
  if (ctx?.actorSubAccId != null && asPositiveInt(ctx.actorSubAccId) == null) problems.push("invalid actorSubAccId");
  if (ctx?.objectId != null && asPositiveInt(ctx.objectId) == null) problems.push("invalid objectId");

  if (problems.length) {
    logActivityDebug(traceId, "warn", where + ".skip", {
      reason: "guard_failed",
      problems,
      ctx,
    });
    return null;
  }

  logActivityDebug(traceId, "info", where + ".attempt", { ctx });

  try {
    const out = await fn();
    const ms = Date.now() - start;

    // “Success but suspiciously empty” gets flagged
    const outShape = out && typeof out === "object"
      ? {
          id: out.id ?? null,
          dedupe_key: out.dedupe_key ?? out.dedupeKey ?? null,
          rollup_count: out.rollup_count ?? out.rollupCount ?? null,
          is_read: out.is_read ?? out.isRead ?? null,
        }
      : null;

    logActivityDebug(traceId, "info", where + ".success", { ms, outShape });

    if (!out) {
      logActivityDebug(traceId, "warn", where + ".weird", {
        reason: "write_returned_null",
        ms,
        ctx,
      });
    }

    return out;
  } catch (err) {
    const ms = Date.now() - start;
    const hint = activityHintFromErr(err);
    logActivityDebug(traceId, "error", where + ".failed", {
      ms,
      ctx,
      err: safeErr(err),
      hint,
    });

    // Don’t break the main action (like/comment/follow), but do scream in logs.
    return null;
  }
}
// ------------------ END ACTIVITY DEBUGGING -------------------



async function tryUpdateDmCacheForUser({ userId = null, subAccId = null, verseType, threads }) {
  try {
    let subAcc = null;
    if (subAccId != null) {
      subAcc = await verseModel.fetchSubAccountById({ subAccId });
    } else if (userId != null) {
      subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    }
    if (!subAcc?.id) return null;

    const acc = subAcc.acc_settings || {};
    const nextAcc = { ...acc, dm_threads: summarizeThreadsForCache(threads) };

    return await verseModel.updateAccSettingsForSubAccId(subAcc.id, nextAcc);
  } catch (_) {
    // best-effort cache; never fail the request
    return null;
  }
}

async function refreshDmCachesForSubAccIds({ verseType, subAccIds = [] }) {
  try {
    const subs = await verseModel.fetchSubAccountsByIds({
      subAccIds: Array.from(new Set((subAccIds || []).filter((id) => id != null))),
      verseType,
    });

    await Promise.all(
      (subs || [])
        .filter((sub) => sub?.user_id != null)
        .map(async (sub) => {
          const threadIds = await verseModel.getDmMemberThreadIds({ subAccId: sub.id });
          const threads = await verseModel.getDmThreadsByIds({
            threadIds,
            verseType,
            selfSubAccId: sub.id,
          });
          await tryUpdateDmCacheForUser({
            subAccId: sub.id,
            verseType,
            threads,
          });
        })
    );
  } catch (_) {
    // best-effort cache refresh
  }
}

async function ensureAestheticTrackerInitialized(userId, traceId, reqForLog) {
  try {
    const ensured = await ensureTrackerSnapshot({
      userId,
      verseType: AESTHETIC_VERSE_TYPE,
      traceId,
      forceRefresh: false,
    });

    return subaccountWithTracker(ensured?.subAcc, ensured?.snapshot) || null;
  } catch (err) {
    logError({
      traceId,
      where: "ensureAestheticTrackerInitialized",
      req: reqForLog,
      extra: { userId, verseType: AESTHETIC_VERSE_TYPE },
      err,
    });
    return null;
  }
}

async function buildMediaFromMetaAndFiles(mediaMeta = [], files = [], { folder, requestKey } = {}) {
  const safeMeta = Array.isArray(mediaMeta) ? mediaMeta : [];
  const out = [];

  // Existing meta items with URLs stay as-is — but they arrive from the BROWSER.
  // Several surfaces (pin, feature, visibility, cover) re-post the media array
  // they were rendered with, so what comes back is whatever was projected out.
  // Canonicalising here is what keeps projection a presentation transform: a
  // Rora media URL is turned back into the stored Storage URL before it can be
  // persisted, and everything else — a provider URL, a user link — is untouched.
  for (const m of safeMeta) {
    if (m?.url && typeof m.url === "string") {
      out.push(canonicalizeMediaDeep(m));
    }
  }

  const pendingMeta = safeMeta.filter(m => !m?.url);

  // any newly uploaded files become new media items
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const meta = pendingMeta[i] || {};
    // A keyed create (VERSE-B6 SR6-01) uploads to deterministic object keys,
    // exactly as Main's keyed post does, so a racing retry overwrites rather
    // than orphans.
    const uploaded = await uploadToBucket({ file: f, folder, ...(requestKey ? { requestKey: `${requestKey}:${i}` } : {}) });

    out.push({
      id: meta.id || crypto.randomUUID(),
      alt: meta.alt || "",
      kind: meta.kind || (f.mimetype?.startsWith("video") ? "video" : "image"),
      name: meta.name || f.originalname || "media",
      size: Number(meta.size || f.size || 0),
      isCover: !!meta.isCover,
      url: uploaded.publicUrl,
      storagePath: uploaded.objectKey,
      // Release 2.2.19i: an animated upload may be stored as animated WebP; `animated` keeps it a GIF in facets.
      ...(uploaded.mediaClass === "animated_image" ? { animated: true } : {}),
    });
  }

  return enforceSingleCover(out);
}

function mediaRows(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") {
    if (Array.isArray(value.visualMedia)) return value.visualMedia;
    return [];
  }
  if (typeof value !== "string") return [];
  try { return mediaRows(JSON.parse(value)); } catch { return []; }
}

// Reference removal/replacement is captured by the database in the mutation.
async function cleanupOwnedVersePostMedia() {
  await dispatchMediaInvalidation();
}

async function cleanupOwnedPublicStorageKey(objectKey, expectedPrefix) {
  const key = String(objectKey || "").trim();
  if (!key || !key.startsWith(expectedPrefix)) return;
  await deleteResourceObject({
    bucket: process.env.SUPABASE_MEDIA_BUCKET || "rora-media",
    objectKey: key,
  });
}

//settings helpers

function normalizeVerseType(vt) {
  const normalized = String(vt ?? "aesthetics").trim().toLowerCase();
  return normalized === "aesthetic" ? AESTHETIC_VERSE_TYPE : normalized;
}

function normalizeOptionalVerseType(vt) {
  const normalized = String(vt || "").trim().toLowerCase();
  return normalized === "aesthetic" ? AESTHETIC_VERSE_TYPE : normalized;
}

function normalizeRuntimeVerseId(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function backfillVerseContext(ctx, { verseType, verseId }) {
  if (!ctx) return;
  const normalizedVerseType = normalizeOptionalVerseType(verseType);
  if (!ctx.verseType && normalizedVerseType) {
    ctx.verseType = normalizedVerseType;
  }
  if (ctx.verseId == null) {
    const numericVerseId = normalizeRuntimeVerseId(verseId);
    if (numericVerseId != null) ctx.verseId = numericVerseId;
  }
}

function resolvePostRuntime(ctx, post) {
  const postVerseType = normalizeOptionalVerseType(post?.verse_type || post?.verseType || "");
  const postVerseId = normalizeRuntimeVerseId(post?.verse_id ?? post?.verseId);
  const verseType = normalizeOptionalVerseType(ctx?.verseType || postVerseType);
  const verseId = ctx?.verseId ?? postVerseId;
  backfillVerseContext(ctx, { verseType, verseId });
  return { verseType, verseId };
}

function isSelfVerseInstance(verseType, verseId) {
  return normalizeOptionalVerseType(verseType) === "self-verse"
    && normalizeRuntimeVerseId(verseId) != null;
}

function matchesSubAccountSearchQuery(subAcc, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return true;

  const profile = safeJson(subAcc?.profiledata) || {};
  const username = String(profile?.username || "").trim().toLowerCase();
  const displayName = String(profile?.displayName || profile?.name || "").trim().toLowerCase();

  return username.startsWith(q) || displayName.startsWith(q);
}

async function listRuntimeScopedSubAccounts({ verseType, verseId, pageSize = 1000, maxRows = 10000 }) {
  if (isSelfVerseInstance(verseType, verseId)) {
    const scopedIds = await verseModel.listActiveMembershipSubAccIds({
      verseId: normalizeRuntimeVerseId(verseId),
    });
    if (!scopedIds.length) return [];
    return verseModel.fetchSubAccountsByIds({ subAccIds: scopedIds, verseType });
  }

  return verseModel.listSubAccountsByVerseType({ verseType, pageSize, maxRows });
}

async function fetchRuntimeTargetSubAccount({ subAccId, verseType, verseId }) {
  const target = await verseModel.fetchSubAccountById({ subAccId });
  if (!target) return null;

  if (normalizeOptionalVerseType(target.versetype) !== normalizeOptionalVerseType(verseType)) {
    return null;
  }

  if (isSelfVerseInstance(verseType, verseId)) {
    const membership = await verseModel.fetchActiveMembershipBySubAccId({
      verseId: normalizeRuntimeVerseId(verseId),
      subAccId: target.id,
    });
    if (!membership) return null;
    return { ...target, membership };
  }

  return target;
}

async function getRuntimeViewerSettings({ subAcc, userId, verseType, verseId }) {
  const defaults = getVerseSettingsDefaults(verseType);

  if (isSelfVerseInstance(verseType, verseId)) {
    return deepMerge(defaults, verseModel.extractVerseSettingsFromSubAccRow(subAcc) || {});
  }

  try {
    const row = await verseModel.getVerseSettingsRow({ userId, verseType });
    return row ? deepMerge(defaults, row.settings ?? {}) : defaults;
  } catch (_) {
    return deepMerge(defaults, verseModel.extractVerseSettingsFromSubAccRow(subAcc) || {});
  }
}

async function persistRuntimeViewerSettings({ subAcc, userId, verseType, verseId, settings }) {
  const defaults = getVerseSettingsDefaults(verseType);
  const nextSettings = isPlainObj(settings) ? settings : {};
  invalidateSnapshotCache(userId);

  if (isSelfVerseInstance(verseType, verseId)) {
    const nextAcc = {
      ...(safeJson(subAcc?.acc_settings) || {}),
      verse_settings: nextSettings,
    };
    const updatedSubAcc = await verseModel.updateAccSettingsForSubAccId(subAcc.id, nextAcc);
    return {
      settings: deepMerge(defaults, safeJson(updatedSubAcc?.acc_settings)?.verse_settings || nextSettings),
      subAcc: updatedSubAcc,
      updatedAt: updatedSubAcc?.updated_at ?? null,
    };
  }

  const row = await verseModel.upsertVerseSettings({
    userId,
    verseType,
    settings: nextSettings,
  });

  return {
    settings: row?.settings ?? nextSettings,
    subAcc,
    updatedAt: row?.updated_at ?? null,
  };
}

function setNestedSettingValue(source, path, value) {
  const next = isPlainObj(source) ? sanitizeAny(source) || {} : {};
  const parts = settingPathParts(path);
  if (!parts.length) return next;

  let cur = next;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    cur[key] = isPlainObj(cur[key]) ? { ...cur[key] } : {};
    cur = cur[key];
  }

  cur[parts[parts.length - 1]] = value;
  return next;
}

function deleteNestedSettingPath(source, path) {
  const next = isPlainObj(source) ? sanitizeAny(source) || {} : {};
  const parts = settingPathParts(path);
  if (!parts.length) return next;

  let cur = next;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    if (!isPlainObj(cur[key])) return next;
    cur[key] = { ...cur[key] };
    cur = cur[key];
  }

  delete cur[parts[parts.length - 1]];
  return next;
}

function isPlainObj(x) {
  return !!x && typeof x === "object" && !Array.isArray(x);
}

function deepMerge(a, b) {
  if (!isPlainObj(a) || !isPlainObj(b)) return b ?? a;
  const out = { ...a };
  for (const k of Object.keys(b)) {
    const av = out[k];
    const bv = b[k];
    out[k] = isPlainObj(av) && isPlainObj(bv) ? deepMerge(av, bv) : bv;
  }
  return out;
}

// JSON-sanitize: drops undefined/functions/symbols and anything non-serializable.
function sanitizeAny(x) {
  try {
    return JSON.parse(JSON.stringify(x));
  } catch (e) {
    return null;
  }
}

// Single source of truth: verseModel.DEFAULTS_BY_VERSE_TYPE
// This wrapper adds profile defaults dynamically (not stored in model defaults).
function getVerseSettingsDefaults(verseType) {
  const vt = String(verseType || "").toLowerCase();
  // The declaration is the authority. `DEFAULTS_BY_VERSE_TYPE` only ever had
  // an entry for `aesthetics`, so every self-verse resolved to `{}` and fell
  // through to a two-toggle stub.
  const base = buildDefaultsFromDeclaration(vt);

  // Retained only for the shape the generic branch used to produce.
  const fallback = buildDefaultsFromDeclaration("self_verse");

  // Profile defaults are dynamic (not stored in model) — merge them in
  const profileDefaults = {
    username: "",
    displayName: "",
    bio: "",
    banner: "",
    pfp: "",
    bannerPosX: 50,
    bannerPosY: 50,
    bannerZoom: 1,
    pfpPosX: 50,
    pfpPosY: 50,
    pfpZoom: 1,
  };

  const merged = Object.keys(base).length > 0
    ? { ...base, profile: { ...profileDefaults, ...(base.profile || {}) } }
    : { ...fallback, profile: profileDefaults };

  return merged;
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj || {}, key);
}

function createVerseSettingsProfileError(status, message, extra = {}) {
  const error = new Error(message);
  error.status = status;
  Object.assign(error, extra);
  return error;
}

function normalizeProfileTimestamp(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function normalizeProfileLinks(value) {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  for (const entry of list) {
    if (typeof entry === "string") {
      const url = entry.trim();
      if (!url) continue;
      out.push({ label: "", url: url.slice(0, 300) });
    } else if (isPlainObj(entry)) {
      const url = typeof entry.url === "string" ? entry.url.trim() : "";
      if (!url) continue;
      const label = typeof entry.label === "string" ? entry.label.trim().slice(0, 60) : "";
      out.push({ label, url: url.slice(0, 300) });
    }
    if (out.length >= 6) break;
  }
  return out;
}

function normalizeProfileMetadata(value, fallback = {}) {
  const src = isPlainObj(value) ? value : {};
  const base = isPlainObj(fallback) ? fallback : {};
  const out = { ...base, ...src };

  const identifier = String(src.identifier || base.identifier || "").trim();
  if (identifier) out.identifier = identifier.slice(0, 80);

  const accountKind = String(src.accountKind || base.accountKind || "").trim();
  if (accountKind) out.accountKind = accountKind.slice(0, 80);

  const recipe = String(src.recipe || base.recipe || "").trim();
  if (recipe) out.recipe = recipe.slice(0, 80);

  return out;
}

function sendVerseSettingsProfileError(res, traceId, error) {
  const status = Number(error?.status || 0);
  if (![400, 409, 429].includes(status)) return false;

  const payload = {
    error: String(error?.message || "Failed to update verse profile."),
    traceId,
  };

  if (error?.code) payload.code = error.code;
  if (error?.cooldownEndsAt) payload.cooldownEndsAt = error.cooldownEndsAt;
  if (Number.isFinite(Number(error?.daysLeft))) payload.daysLeft = Number(error.daysLeft);

  res.status(status).json(payload);
  return true;
}

function normalizeProfileSettingsPatch(profileSettings = {}, fallbackProfile = {}) {
  if (!isPlainObj(profileSettings)) return {};

  const out = {};
  const src = profileSettings;
  const fallback = isPlainObj(fallbackProfile) ? fallbackProfile : {};

  if (hasOwn(src, "displayName")) {
    const displayName = typeof src.displayName === "string" ? src.displayName.trim() : "";
    if (displayName) {
      out.displayName = displayName.slice(0, 80);
      out.name = displayName.slice(0, 80);
    }
  }

  if (hasOwn(src, "username")) {
    const username = typeof src.username === "string" ? src.username.trim() : "";
    if (username) {
      out.username = username;
    }
  }

  if (hasOwn(src, "bio")) {
    const bio = typeof src.bio === "string" ? src.bio : "";
    out.bio = bio.slice(0, 400);
  }

  if (hasOwn(src, "banner")) {
    const banner = typeof src.banner === "string" ? src.banner.trim() : "";
    out.banner = banner || null;
  }

  if (hasOwn(src, "pfp")) {
    const pfp = typeof src.pfp === "string" ? src.pfp.trim() : "";
    out.pfp = pfp || null;
  }

  if (hasOwn(src, "links")) {
    out.links = normalizeProfileLinks(src.links);
  }

  if (hasOwn(src, "metadata")) {
    out.metadata = normalizeProfileMetadata(src.metadata, fallback.metadata);
  }

  if (hasOwn(src, "bannerPosX")) {
    out.bannerPosX = clampNum(src.bannerPosX, 0, 100, clampNum(fallback.bannerPosX, 0, 100, 50));
  }
  if (hasOwn(src, "bannerPosY")) {
    out.bannerPosY = clampNum(src.bannerPosY, 0, 100, clampNum(fallback.bannerPosY, 0, 100, 50));
  }
  if (hasOwn(src, "bannerZoom")) {
    out.bannerZoom = clampNum(src.bannerZoom, 1, 3, clampNum(fallback.bannerZoom, 1, 3, 1));
  }

  if (hasOwn(src, "pfpPosX")) {
    out.pfpPosX = clampNum(src.pfpPosX, 0, 100, clampNum(fallback.pfpPosX, 0, 100, 50));
  }
  if (hasOwn(src, "pfpPosY")) {
    out.pfpPosY = clampNum(src.pfpPosY, 0, 100, clampNum(fallback.pfpPosY, 0, 100, 50));
  }
  if (hasOwn(src, "pfpZoom")) {
    out.pfpZoom = clampNum(src.pfpZoom, 1, 3, clampNum(fallback.pfpZoom, 1, 3, 1));
  }

  return out;
}

/**
 * Release 2.2.17 (owner item 11): the username rules for a profile settings change, checked on their own so every
 * settings writer can run them BEFORE it saves anything (a refused username used to be half-saved: the settings copy
 * kept it while the persona kept the old one). Returns the new username to install, or null when the change carries
 * none (absent, empty, or the current one in another case). Throws the 400 / 429 / 409 the writers answer with.
 */
async function checkProfileUsernameChange({ subAcc, profileSettings }) {
  if (!subAcc?.id || !isPlainObj(profileSettings)) return null;
  const currentProfile = isObj(subAcc?.profiledata) ? subAcc.profiledata : {};
  const profilePatch = normalizeProfileSettingsPatch(profileSettings, currentProfile);
  if (!hasOwn(profilePatch, "username")) return null;
  const nextUsername = String(profilePatch.username || "").trim();
  const currentUsername = String(currentProfile.username || "").trim();
  if (!nextUsername) return null;
  if (currentUsername && currentUsername.toLowerCase() === nextUsername.toLowerCase()) return null;
  const validation = validateUsername(nextUsername);
  if (!validation.valid) {
    throw createVerseSettingsProfileError(400, validation.message, { code: validation.code });
  }

  const lastChanged =
    normalizeProfileTimestamp(currentProfile.usernameChangedAt)
    || normalizeProfileTimestamp(currentProfile.username_changed_at);
  if (lastChanged) {
    const cooldownEnd = new Date(lastChanged.getTime() + USERNAME_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
    const now = new Date();
    if (now < cooldownEnd) {
      const daysLeft = Math.ceil((cooldownEnd - now) / (24 * 60 * 60 * 1000));
      throw createVerseSettingsProfileError(
        429,
        `You can change your username again in ${daysLeft} day${daysLeft === 1 ? "" : "s"}.`,
        {
          code: "username_cooldown",
          cooldownEndsAt: cooldownEnd.toISOString(),
          daysLeft,
        }
      );
    }
  }

  const taken = await verseModel.isUsernameTakenInVerseSubaccounts({
    verseType: subAcc.versetype,
    username: nextUsername,
    excludeSubAccId: subAcc.id,
  });
  if (taken) {
    throw createVerseSettingsProfileError(409, "That username is already taken in this verse.", {
      code: "username_taken",
    });
  }
  return nextUsername;
}

async function syncProfileSettingsToSubAccount({
  subAcc,
  profileSettings,
  traceId = null,
  where = "settings.syncProfile",
  req = null,
}) {
  if (!subAcc?.id || !isPlainObj(profileSettings)) return subAcc || null;

  const currentProfile = isObj(subAcc?.profiledata) ? subAcc.profiledata : {};
  const profilePatch = normalizeProfileSettingsPatch(profileSettings, currentProfile);
  if (!Object.keys(profilePatch).length) return subAcc;

  if (hasOwn(profilePatch, "username")) {
    if (await checkProfileUsernameChange({ subAcc, profileSettings })) profilePatch.usernameChangedAt = new Date().toISOString();
    else delete profilePatch.username;
  }

  if (!Object.keys(profilePatch).length) return subAcc;

  try {
    return await verseModel.updateProfileDataForSubAccId(subAcc.id, profilePatch);
  } catch (err) {
    logError({
      traceId,
      where: `${where}.updateProfileDataForSubAccId`,
      req,
      extra: { subAccId: subAcc.id },
      err,
    });
    throw err;
  }
}

// ──────────────────────────────────────────────────────────────────────────
// Channel Hub subaccount compatibility contract. Legacy account/settings reads
// stay live; all legacy profile mutation shapes return an explicit canonical
// path and write nothing. The revision-aware profile RPC is the sole writer.
// ──────────────────────────────────────────────────────────────────────────

const CHANNEL_HUB_DEFAULT_POLICY = Object.freeze({
  style: "discord_compact",
  requiredFields: ["displayName", "pfp", "metadata.identifier"],
  optionalFields: [],
  editableFields: ["displayName", "pfp"],
  publicFields:   ["displayName", "pfp", "metadata.identifier"],
  labels: { displayName: "Display name", pfp: "Avatar", banner: "Profile banner", bio: "About", links: "Links" },
  caps:   { displayName: { max: 80 }, bio: { max: 400 }, links: { max: 6, labelMax: 60, urlMax: 300 } },
  metadata: { identifierMode: "default" },
  badges: { allowed: [], self_editable: [] },
  allowedAccountStyles: ["discord_compact"],
});

const CHANNEL_HUB_DEPRECATED_SETTINGS_PATH_ACTORS = new Set();

// Test seam for the sanctioned Phase 3 projection provider. Production callers
// always use Config Core; tests may replace this one function with an in-memory
// projection reader without introducing a second identity authority.
export const __channelHubProjectionDeps = {
  getRuntimeProjection: (verseId) => configProvider.getVerseRuntimeProjection(verseId, { flags: getRolloutFlags() }),
};

export function readChannelHubPolicyFromProjection(projection) {
  const payload = isObj(projection) ? projection : safeJson(projection);
  const runtimePolicy = payload && isObj(payload.manifest)
    ? payload.manifest.runtime && payload.manifest.runtime.channelHubAccount
    : null;
  if (!isObj(runtimePolicy)) return CHANNEL_HUB_DEFAULT_POLICY;

  const knownStyles = ["discord_compact", "creator_card", "private_club_card", "workspace_compact", "anonymous_compact"];
  const style = knownStyles.includes(runtimePolicy.style) ? runtimePolicy.style : CHANNEL_HUB_DEFAULT_POLICY.style;
  return {
    style,
    requiredFields: Array.isArray(runtimePolicy.requiredFields) && runtimePolicy.requiredFields.length
      ? runtimePolicy.requiredFields.slice()
      : CHANNEL_HUB_DEFAULT_POLICY.requiredFields.slice(),
    optionalFields: Array.isArray(runtimePolicy.optionalFields) ? runtimePolicy.optionalFields.slice() : [],
    editableFields: Array.isArray(runtimePolicy.editableFields) && runtimePolicy.editableFields.length
      ? runtimePolicy.editableFields.slice()
      : CHANNEL_HUB_DEFAULT_POLICY.editableFields.slice(),
    publicFields: Array.isArray(runtimePolicy.publicFields) && runtimePolicy.publicFields.length
      ? runtimePolicy.publicFields.slice()
      : CHANNEL_HUB_DEFAULT_POLICY.publicFields.slice(),
    labels: { ...CHANNEL_HUB_DEFAULT_POLICY.labels, ...(isObj(runtimePolicy.labels) ? runtimePolicy.labels : {}) },
    caps: {
      displayName: { ...CHANNEL_HUB_DEFAULT_POLICY.caps.displayName, ...(isObj(runtimePolicy.caps?.displayName) ? runtimePolicy.caps.displayName : {}) },
      bio:         { ...CHANNEL_HUB_DEFAULT_POLICY.caps.bio,         ...(isObj(runtimePolicy.caps?.bio)         ? runtimePolicy.caps.bio         : {}) },
      links:       { ...CHANNEL_HUB_DEFAULT_POLICY.caps.links,       ...(isObj(runtimePolicy.caps?.links)       ? runtimePolicy.caps.links       : {}) },
    },
    metadata: { identifierMode: runtimePolicy.metadata?.identifierMode === "opaque" ? "opaque" : "default" },
    badges: {
      allowed:       Array.isArray(runtimePolicy.badges?.allowed)       ? runtimePolicy.badges.allowed.slice()       : [],
      self_editable: Array.isArray(runtimePolicy.badges?.self_editable) ? runtimePolicy.badges.self_editable.slice() : [],
    },
    allowedAccountStyles: Array.isArray(runtimePolicy.allowedAccountStyles) && runtimePolicy.allowedAccountStyles.length
      ? runtimePolicy.allowedAccountStyles.slice()
      : [style],
    extraFields: Array.isArray(runtimePolicy.extraFields)
      ? runtimePolicy.extraFields
          .map((entry) => {
            if (!entry || typeof entry !== "object") return null;
            const key = typeof entry.key === "string" ? entry.key : "";
            if (!key) return null;
            return {
              key,
              label: typeof entry.label === "string" ? entry.label : key,
              type: ["text", "chip", "url"].includes(entry.type) ? entry.type : "text",
              editable: !!entry.editable,
              public:   !!entry.public,
            };
          })
          .filter(Boolean)
      : [],
  };
}

export async function resolveChannelHubRuntimeIdentity(verseId) {
  const runtime = await __channelHubProjectionDeps.getRuntimeProjection(Number(verseId));
  const projection = runtime?.projection || null;
  const recipeKey = String(projection?.manifest?.recipe?.key || "").trim().toLowerCase() || null;
  return {
    known: recipeKey != null,
    isChannelHub: recipeKey === "channel_hub",
    recipeKey,
    lane: runtime?.lane || null,
    projection,
    policy: recipeKey === "channel_hub"
      ? readChannelHubPolicyFromProjection(projection)
      : CHANNEL_HUB_DEFAULT_POLICY,
  };
}

async function requireChannelHubRuntimeIdentity(verseId) {
  try {
    const identity = await resolveChannelHubRuntimeIdentity(verseId);
    if (!identity.known || !identity.isChannelHub) {
      return { ok: false, code: 409, error: "Channel Hub recipe identity unavailable", errorCode: "CHANNEL_HUB_RECIPE_REQUIRED" };
    }
    return { ok: true, ...identity };
  } catch (err) {
    logger.warn({ err, verseId, where: "requireChannelHubRuntimeIdentity" }, "Channel Hub projection authority unavailable");
    return { ok: false, code: 503, error: "Channel Hub policy unavailable", errorCode: "CHANNEL_HUB_POLICY_UNAVAILABLE" };
  }
}

async function applyChannelHubLegacyProfileMutation({ verseId, userId, patch, traceId }) {
  const numericVerseId = normalizeRuntimeVerseId(verseId);
  if (numericVerseId == null) return { ok: true, handled: false };
  let verse;
  try {
    verse = await verseModel.fetchVerseById(numericVerseId);
  } catch (err) {
    logger.warn({ err, verseId: numericVerseId, where: "applyChannelHubLegacyProfileMutation.verse" }, "Legacy profile Verse lookup unavailable");
    return {
      ok: false,
      code: 503,
      error: "Profile policy unavailable",
      errorCode: "CHANNEL_HUB_POLICY_UNAVAILABLE",
    };
  }
  const isSelfVerse = !!verse && verse.is_predefined !== true && verse.owner_user_id != null;
  if (!isSelfVerse) return { ok: true, handled: false };

  let identity;
  try {
    identity = await resolveChannelHubRuntimeIdentity(numericVerseId);
  } catch (err) {
    logger.warn({ err, verseId: numericVerseId, where: "applyChannelHubLegacyProfileMutation.recipeIdentity" }, "Legacy profile mutation identity unavailable");
    return {
      ok: false,
      code: 503,
      error: "Profile policy unavailable",
      errorCode: "CHANNEL_HUB_POLICY_UNAVAILABLE",
    };
  }
  if (!identity.known) {
    return {
      ok: false,
      code: 503,
      error: "Profile policy unavailable",
      errorCode: "CHANNEL_HUB_POLICY_UNAVAILABLE",
    };
  }
  if (!identity.isChannelHub) return { ok: true, handled: false };

  const result = await patchMyChannelHubAccount({ verseId: numericVerseId, userId, patch, traceId });
  if (!result.ok) {
    return {
      ok: false,
      code: result.code || 500,
      error: result.error || "Failed to patch profile",
      errorCode: result.errorCode || "CHANNEL_HUB_PROFILE_UPDATE_FAILED",
      canonicalPath: result.canonicalPath || null,
    };
  }
  const profile = isObj(result.subAccount?.profiledata)
    ? sanitizeAny(result.subAccount.profiledata) || {}
    : safeJson(result.subAccount?.profiledata) || {};
  return { ok: true, handled: true, subAccount: result.subAccount, profile };
}

function sendChannelHubLegacyProfileMutationError(res, traceId, result) {
  return res.status(result.code || 500).json({
    error: result.error || "Failed to patch profile",
    code: result.errorCode || "CHANNEL_HUB_PROFILE_UPDATE_FAILED",
    ...(result.canonicalPath ? { canonicalPath: result.canonicalPath } : {}),
    traceId,
  });
}

export async function getChannelHubAccountPolicy({ verseId } = {}) {
  if (!verseId) return { ok: false, code: 400, error: "Missing verseId" };
  const verse = await verseModel.fetchVerseById(verseId);
  if (!verse) return { ok: false, code: 404, error: "Verse not found" };
  const identity = await requireChannelHubRuntimeIdentity(verseId);
  if (!identity.ok) return identity;
  return { ok: true, verse, policy: identity.policy, recipeIdentity: identity };
}

// Pure deep-merge. The caller passes already-parsed `profile`/`patch`
// objects; this helper only enforces the contract:
//   * required keys (displayName, pfp) always pass through
//   * optional keys (banner, bio, links) only pass when listed in
//     `policy.optionalFields` AND `policy.editableFields`
//   * metadata is variant-owned but the server-controlled keys
//     (identifier, accountKind, recipe) are preserved from the existing
//     profile — they are never client-set
//   * caps are applied (lengths, link counts, label/url caps)
// Returns { nextProfile, changedFields[], mediaChanged, linksChanged }.
export function normalizeChannelHubAccountProfile({ currentProfile, patch, policy }) {
  const cur = isObj(currentProfile) ? { ...currentProfile } : {};
  const ptc = isObj(patch) ? patch : {};
  const pol = policy || CHANNEL_HUB_DEFAULT_POLICY;
  const editable = new Set(pol.editableFields || []);
  const optionalAllowed = new Set(pol.optionalFields || []);

  const next = { ...cur };
  const changed = new Set();
  let mediaChanged = false;
  let linksChanged = false;

  // displayName — required floor; caps from policy.caps.displayName.max
  if (hasOwn(ptc, "displayName") && editable.has("displayName")) {
    const cap = Number(pol.caps?.displayName?.max) || 80;
    const trimmed = typeof ptc.displayName === "string" ? ptc.displayName.trim().slice(0, cap) : "";
    if (trimmed) {
      if (trimmed !== cur.displayName) changed.add("displayName");
      next.displayName = trimmed;
      next.name = trimmed; // rail consumes legacy `name`; keep mirror in sync
    }
  }

  // pfp — required floor; value may be null
  if (hasOwn(ptc, "pfp") && editable.has("pfp")) {
    const value = typeof ptc.pfp === "string" ? ptc.pfp.trim() : (ptc.pfp === null ? null : undefined);
    if (value !== undefined) {
      const safeValue = value ? normalizeChannelHubAccountUrl(value, { allowRelative: true }) : "";
      if (safeValue !== null) {
        const nextValue = safeValue || null;
        if (nextValue !== (cur.pfp ?? null)) { changed.add("pfp"); mediaChanged = true; }
        next.pfp = nextValue;
      }
    }
  }

  // banner — optional, gated by policy
  if (hasOwn(ptc, "banner") && optionalAllowed.has("banner") && editable.has("banner")) {
    const value = typeof ptc.banner === "string" ? ptc.banner.trim() : (ptc.banner === null ? null : undefined);
    if (value !== undefined) {
      const safeValue = value ? normalizeChannelHubAccountUrl(value, { allowRelative: true }) : "";
      if (safeValue !== null) {
        const nextValue = safeValue || null;
        if (nextValue !== (cur.banner ?? null)) { changed.add("banner"); mediaChanged = true; }
        next.banner = nextValue;
      }
    }
  }

  // bio — optional, gated by policy
  if (hasOwn(ptc, "bio") && optionalAllowed.has("bio") && editable.has("bio")) {
    const cap = Number(pol.caps?.bio?.max) || 400;
    const value = typeof ptc.bio === "string" ? ptc.bio.slice(0, cap) : "";
    if (value !== (cur.bio || "")) changed.add("bio");
    next.bio = value;
  }

  // links — optional, gated by policy; cap count and label/url lengths
  if (hasOwn(ptc, "links") && optionalAllowed.has("links") && editable.has("links")) {
    const cap   = Number(pol.caps?.links?.max)      || 6;
    const lblCap = Number(pol.caps?.links?.labelMax) || 60;
    const urlCap = Number(pol.caps?.links?.urlMax)   || 300;
    const list = Array.isArray(ptc.links) ? ptc.links : [];
    const normalized = [];
    for (const entry of list) {
      if (!isObj(entry)) continue;
      const url = typeof entry.url === "string" ? entry.url.trim().slice(0, urlCap) : "";
      if (!url) continue;
      const safeUrl = normalizeChannelHubAccountUrl(url, { allowRelative: true });
      if (safeUrl === null || !safeUrl) continue;
      const label = typeof entry.label === "string" ? entry.label.trim().slice(0, lblCap) : "";
      normalized.push({ label, url: safeUrl });
      if (normalized.length >= cap) break;
    }
    const prevSerialized = JSON.stringify(Array.isArray(cur.links) ? cur.links : []);
    const nextSerialized = JSON.stringify(normalized);
    if (prevSerialized !== nextSerialized) { changed.add("links"); linksChanged = true; }
    next.links = normalized;
  }

  // metadata — variant-owned keys merge through; server-owned keys never
  // change here (the schema already rejects them, but be defensive).
  // parking3 §15.7 — when the policy declares `extraFields`, only keys in
  // that allowlist are writable as variant metadata (and only if
  // `editable: true`). When no extraFields list exists, the legacy
  // permissive behavior is preserved so variants that haven't declared
  // anything yet still work.
  if (hasOwn(ptc, "metadata") && isObj(ptc.metadata)) {
    const baseMetadata = isObj(cur.metadata) ? cur.metadata : {};
    const nextMetadata = { ...baseMetadata };
    const extraFields = Array.isArray(pol.extraFields) ? pol.extraFields : [];
    const allowedExtra = new Map();
    for (const field of extraFields) {
      if (field && typeof field.key === "string" && field.editable) {
        allowedExtra.set(field.key, field);
      }
    }
    const enforceExtraAllowlist = extraFields.length > 0;
    let metaChanged = false;
    for (const [key, val] of Object.entries(ptc.metadata)) {
      if (key === "identifier" || key === "accountKind" || key === "recipe") continue;
      if (val === undefined) continue;
      if (enforceExtraAllowlist && !allowedExtra.has(key)) continue;
      // Cheap JSON-serializable enforcement — anything that round-trips
      // through JSON.stringify without throwing is acceptable. Size cap
      // applied for safety so a runaway client can't bloat profiledata.
      let serialized;
      try { serialized = JSON.stringify(val); } catch { continue; }
      if (!serialized || serialized.length > 4096) continue;
      let coerced = JSON.parse(serialized);
      const declared = allowedExtra.get(key);
      if (declared && declared.type === "url" && typeof coerced === "string") {
        coerced = normalizeChannelHubAccountUrl(coerced, { allowRelative: true }) || null;
      } else if (declared && declared.type === "text" && typeof coerced === "string") {
        coerced = coerced.slice(0, 400);
      } else if (declared && declared.type === "chip" && typeof coerced === "string") {
        coerced = coerced.slice(0, 60);
      }
      if (JSON.stringify(baseMetadata[key]) !== JSON.stringify(coerced)) {
        metaChanged = true;
      }
      nextMetadata[key] = coerced;
    }
    if (metaChanged) {
      changed.add("metadata");
      next.metadata = nextMetadata;
    }
  }

  return {
    nextProfile: next,
    changedFields: Array.from(changed),
    mediaChanged,
    linksChanged,
  };
}

// blueprint §7.8 + §13.1 — read the moderation snapshot stored on the
// subaccount row (when present) and produce a per-field `{ status }`
// map. Falls back to an empty object so callers can always read
// `account.moderation.<field>?.status` without nil checks. Status
// values follow the existing moderation schema: `under_review`,
// `blocked`, `flagged` suppress the field for non-owner non-self
// viewers; clean fields are omitted.
function buildAccountModerationSnapshot(subaccount) {
  const out = {};
  const sources = [
    subaccount?.moderation_state,
    subaccount?.moderation,
    subaccount?.profiledata?.moderation,
  ];
  for (const src of sources) {
    if (!isObj(src)) continue;
    for (const [field, entry] of Object.entries(src)) {
      const status = String(entry?.status || entry?.decision || "").toLowerCase();
      if (status === "under_review" || status === "blocked" || status === "flagged") {
        out[field] = { status };
      }
    }
  }
  return out;
}

export function deriveChannelHubAccountBadges({ verse, subaccount, membership, policy }) {
  const allowed = new Set(Array.isArray(policy?.badges?.allowed) ? policy.badges.allowed : []);
  const badges = [];
  const role = String(membership?.role || "").trim().toLowerCase();
  const isActive = String(membership?.status || "").trim().toLowerCase() === "active";

  if (!isActive) return badges;

  const isOwner = Number(verse?.owner_user_id) === Number(subaccount?.user_id);
  if (isOwner && allowed.has("owner")) {
    badges.push("owner");
  }

  if (
    !badges.includes("owner")
    && allowed.has("mod")
    && ["mod", "moderator", "admin"].includes(role)
  ) {
    badges.push("mod");
  }

  return badges;
}

export function serializeChannelHubAccount({ verse, subaccount, membership, policy, viewerRole, isSelf }) {
  if (!subaccount) return null;
  const pol = policy || CHANNEL_HUB_DEFAULT_POLICY;
  const profile = isObj(subaccount.profiledata) ? subaccount.profiledata : safeJson(subaccount.profiledata) || {};
  const publicSet = new Set(pol.publicFields || []);
  const pfpResource = parseStoredProfileResourceDescriptor(profile.pfp, {
    rendition: PROFILE_MEDIA_RENDITIONS.AVATAR,
  });
  const safePfp = pfpResource
    ? resourceMediaAccessPath({ verseId: subaccount.verse_id, ...pfpResource })
    : (typeof profile.pfp === "string" && !isPlaceholderPicture(profile.pfp)
      ? normalizeChannelHubAccountUrl(profile.pfp, { allowRelative: true })
      : "");

  // blueprint §7.8 — flagged content is suppressed for non-owner
  // non-self viewers (rendered as `(under review)` placeholder on the
  // FE). Self always sees own content + a Resolve affordance.
  // Owners/mods see the raw content alongside a labeled banner so they
  // can act through the Member Moderation Sheet.
  const moderation = buildAccountModerationSnapshot(subaccount);
  const viewerIsModerator = viewerRole === "owner" || viewerRole === "mod";
  const redact = (field) => !isSelf && !viewerIsModerator && moderation[field];

  const account = {
    subaccount_id: subaccount.id,
    role:   membership?.role || (viewerRole === "owner" && isSelf ? "owner" : null),
    status: membership?.status || subaccount?.status || "active",
    joinedAt: membership?.joined_at || null,
    displayName: redact("displayName") ? null : (profile.displayName || profile.name || null),
    pfp: redact("pfp") ? null : (safePfp || null),
    metadata: {
      identifier:  profile.metadata?.identifier  ?? null,
      accountKind: profile.metadata?.accountKind ?? "channel_hub_member",
      recipe:      profile.metadata?.recipe      ?? "channel_hub",
    },
    badges: deriveChannelHubAccountBadges({ verse, subaccount, membership, policy: pol }),
    moderation,
  };

  // parking3 §15.7 — variant-declared extra metadata. Self viewers always
  // see their own extras; non-self viewers see only fields flagged
  // `public: true`. URL-typed extras are URL-normalized before exposure.
  if (Array.isArray(pol.extraFields) && pol.extraFields.length && isObj(profile.metadata)) {
    for (const field of pol.extraFields) {
      if (!field || typeof field.key !== "string") continue;
      if (!isSelf && !field.public) continue;
      const raw = profile.metadata[field.key];
      if (raw === undefined) continue;
      let value = raw;
      if (field.type === "url" && typeof value === "string") {
        value = normalizeChannelHubAccountUrl(value, { allowRelative: true }) || null;
      } else if (field.type === "text" && typeof value === "string") {
        value = value.slice(0, 400);
      } else if (field.type === "chip" && typeof value === "string") {
        value = value.slice(0, 60);
      }
      account.metadata[field.key] = value;
    }
  }

  // Anonymous mode hides the readable identifier shape. Authoritative
  // opaque generation belongs upstream (the identity layer); this
  // serializer applies a defensive redaction so a misconfigured Verse
  // never leaks the `ch-{verseId}-{userId}` shape on the wire. The
  // redaction is a stable djb2 hash of the original identifier scoped
  // to 6 hex chars — enough to disambiguate cards within a Verse
  // without exposing user_id.
  if (pol.metadata?.identifierMode === "opaque" && typeof account.metadata.identifier === "string") {
    const raw = account.metadata.identifier;
    if (raw.startsWith("ch-") && !raw.startsWith("ch-anon-")) {
      let hash = 5381;
      for (let i = 0; i < raw.length; i++) {
        hash = ((hash << 5) + hash + raw.charCodeAt(i)) >>> 0;
      }
      account.metadata.identifier = `ch-anon-${hash.toString(16).padStart(6, "0").slice(-6)}`;
    }
  }

  // Self always sees own fields. Non-self viewers see only publicFields.
  // Owners/mods see the same projection as members for profile data —
  // moderation/role tools live in a separate sheet (blueprint §7.4).
  const includeOptional = (key) => isSelf || publicSet.has(key);
  if (includeOptional("banner") && hasOwn(profile, "banner")) {
    if (redact("banner")) {
      account.banner = null;
    } else {
      const bannerResource = parseStoredProfileResourceDescriptor(profile.banner, {
        rendition: PROFILE_MEDIA_RENDITIONS.BANNER,
      });
      const safeBanner = bannerResource
        ? resourceMediaAccessPath({ verseId: subaccount.verse_id, ...bannerResource })
        : (typeof profile.banner === "string"
          ? normalizeChannelHubAccountUrl(profile.banner, { allowRelative: true })
          : "");
      account.banner = safeBanner || null;
    }
  }
  if (includeOptional("bio") && hasOwn(profile, "bio")) {
    account.bio = redact("bio") ? "" : (profile.bio || "");
  }
  if (includeOptional("links") && Array.isArray(profile.links)) {
    if (redact("links")) {
      account.links = [];
    } else {
      const maxLinks = Number(pol.caps?.links?.max) || 6;
      account.links = profile.links
        .map((entry) => {
          if (!isObj(entry)) return null;
          const safeUrl = normalizeChannelHubAccountUrl(entry.url, { allowRelative: true });
          if (!safeUrl) return null;
          const label = typeof entry.label === "string" ? entry.label : "";
          return { label, url: safeUrl };
        })
        .filter(Boolean)
        .slice(0, maxLinks);
    }
  }

  // Caller exposes the viewer's user id only for self-views — the
  // overlay needs it to decide whether to render edit controls.
  if (isSelf && subaccount.user_id != null) account.user_id = subaccount.user_id;

  return account;
}

export function isChannelHubSubaccountScopedToVerse({ verseId, subaccount, membership }) {
  const numericVerseId = Number(verseId);
  if (!Number.isSafeInteger(numericVerseId) || numericVerseId <= 0 || !subaccount) return false;

  const subAccountId = Number(subaccount?.id);
  if (!Number.isSafeInteger(subAccountId) || subAccountId <= 0) return false;

  const subAccountVerseId = subaccount?.verse_id == null || subaccount?.verse_id === ""
    ? null
    : Number(subaccount.verse_id);
  if (subAccountVerseId != null && subAccountVerseId !== numericVerseId) return false;

  const membershipVerseId = Number(membership?.verse_id);
  const membershipSubAccountId = Number(membership?.subaccount_id);
  if (membership) {
    if (membershipVerseId !== numericVerseId || membershipSubAccountId !== subAccountId) return false;
    const membershipUserId = Number(membership?.user_id);
    const subAccountUserId = Number(subaccount?.user_id);
    if (
      Number.isFinite(membershipUserId)
      && Number.isFinite(subAccountUserId)
      && membershipUserId !== subAccountUserId
    ) {
      return false;
    }
    return true;
  }

  return subAccountVerseId === numericVerseId;
}

export async function patchMyChannelHubAccount({ verseId, userId, patch, traceId = null }) {
  if (!verseId) return { ok: false, code: 400, error: "Missing verseId" };
  if (!userId)  return { ok: false, code: 401, error: "Unauthorized" };

  const access = await _userCanReadVerse({ verseId, userId });
  if (!access.ok) return access;

  const identity = await requireChannelHubRuntimeIdentity(verseId);
  if (!identity.ok) return identity;
  return {
    ok: false,
    code: 409,
    error: "This Channel Hub profile write path has been retired.",
    errorCode: "CHANNEL_HUB_PROFILE_LEGACY_WRITE_RETIRED",
    canonicalPath: `/verses/${Number(verseId)}/channel-hub/profile/me`,
  };
}

export async function getChannelHubAccountForViewer({ verseId, viewerUserId, subaccountId }) {
  if (!verseId || !subaccountId) return { ok: false, code: 400, error: "Missing verseId or subaccountId" };
  if (!viewerUserId) return { ok: false, code: 401, error: "Unauthorized" };

  const access = await _userCanReadVerse({ verseId, userId: viewerUserId });
  if (!access.ok) return access;

  const identity = await requireChannelHubRuntimeIdentity(verseId);
  if (!identity.ok) return identity;
  const policy = identity.policy;

  const subAcc = await verseModel.fetchSubAccountById({ subAccId: subaccountId });
  if (!subAcc) return { ok: false, code: 404, error: "Subaccount not found" };

  const targetMembership = await verseModel.fetchActiveMembershipBySubAccId({ verseId, subAccId: subaccountId });
  if (
    targetMembership
    && !isChannelHubSubaccountScopedToVerse({ verseId, subaccount: subAcc, membership: targetMembership })
  ) {
    return { ok: false, code: 404, error: "Subaccount not found for this verse" };
  }
  if (!targetMembership) {
    const historicalMembership = typeof verseModel.fetchMembershipBySubAccId === "function"
      ? await verseModel.fetchMembershipBySubAccId({ verseId, subAccId: subaccountId })
      : null;

    if (!isChannelHubSubaccountScopedToVerse({ verseId, subaccount: subAcc, membership: historicalMembership })) {
      return { ok: false, code: 404, error: "Subaccount not found for this verse" };
    }

    // Subaccount is scoped to this verse but no longer active — the overlay
    // should render the "left this verse" state, not expose unrelated rows.
    return {
      ok: true,
      code: 200,
      deactivated: true,
      verse: access.verse,
      policy,
      account: serializeChannelHubAccount({
        verse: access.verse,
        subaccount: subAcc,
        membership: historicalMembership,
        policy,
        viewerRole: access.role,
        isSelf: false,
      }),
    };
  }

  const isSelf = Number(subAcc.user_id) === Number(viewerUserId);

  return {
    ok: true,
    verse: access.verse,
    policy,
    deactivated: false,
    account: serializeChannelHubAccount({
      verse: access.verse,
      subaccount: subAcc,
      membership: targetMembership,
      policy,
      viewerRole: access.role,
      isSelf,
    }),
    viewerRole: access.role,
    isSelf,
  };
}

export async function getChannelHubAccountHandler(req, res) {
  const traceId = getTraceId(req, res);
  res.setHeader("Cache-Control", "no-store");
  try {
    const viewerUserId = req.user?.id ?? getAuthIds(req).userId;
    if (!viewerUserId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.verseId);
    const subaccountId = Number(req.params.subaccountId);
    if (!Number.isFinite(verseId)) return sendError(res, traceId, 400, "Invalid verse id");
    if (!Number.isFinite(subaccountId)) return sendError(res, traceId, 400, "Invalid subaccount id");

    const result = await getChannelHubAccountForViewer({ verseId, viewerUserId, subaccountId });
    if (!result.ok) return sendError(res, traceId, result.code || 500, result.error || "Failed to load account");

    return res.json({
      ok: true,
      account: result.account,
      deactivated: result.deactivated === true,
      policy: {
        style: result.policy.style,
        editableFields: result.policy.editableFields,
        publicFields:   result.policy.publicFields,
        optionalFields: result.policy.optionalFields,
        allowedAccountStyles: result.policy.allowedAccountStyles,
        extraFields: Array.isArray(result.policy.extraFields) ? result.policy.extraFields : [],
      },
      isSelf: result.isSelf === true,
      viewerRole: result.viewerRole || null,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "getChannelHubAccountHandler.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to load account");
  }
}

export async function patchMyChannelHubAccountHandler(req, res) {
  const traceId = getTraceId(req, res);
  res.setHeader("Cache-Control", "no-store");
  try {
    const userId = req.user?.id ?? getAuthIds(req).userId;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.verseId);
    if (!Number.isFinite(verseId)) return sendError(res, traceId, 400, "Invalid verse id");

    // Lazy-import the schema to keep the verseService dependency graph
    // shallow at module load (schemas are tiny and side-effect free).
    const { channelHubAccountPatchSchema, formatChannelHubAccountPatchError } = await import(
      "./schemas/channelHubAccountPatchSchema.js"
    );
    const parsed = channelHubAccountPatchSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const formatted = formatChannelHubAccountPatchError(parsed.error);
      return res.status(400).json({ ok: false, error: formatted.message, reason: formatted.reason, field: formatted.field, traceId });
    }

    const result = await patchMyChannelHubAccount({ verseId, userId, patch: parsed.data, traceId });
    if (!result.ok) {
      if (result.errorCode === "CHANNEL_HUB_PROFILE_LEGACY_WRITE_RETIRED") {
        return res.status(409).json({
          ok: false,
          error: result.error,
          code: result.errorCode,
          canonicalPath: result.canonicalPath,
          traceId,
        });
      }
      return sendError(res, traceId, result.code || 500, result.error || "Failed to patch account");
    }

    return res.json({
      ok: true,
      account: result.account,
      policy: {
        style: result.policy.style,
        editableFields: result.policy.editableFields,
        publicFields:   result.policy.publicFields,
        optionalFields: result.policy.optionalFields,
        allowedAccountStyles: result.policy.allowedAccountStyles,
        extraFields: Array.isArray(result.policy.extraFields) ? result.policy.extraFields : [],
      },
      changedFields: result.changedFields,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "patchMyChannelHubAccountHandler.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to patch account");
  }
}

// ----------------------------------------------------------------------
// Channel Hub Member Moderation (blueprint §7.4, parking3 §15.1)
// ----------------------------------------------------------------------
// Actor permission matrix:
//
//                    | mute | unmute | kick | ban | unban | set_role
//   owner            |  ✓   |   ✓    |  ✓   |  ✓  |   ✓   |   ✓ (member ↔ mod)
//   mod              |  ✓   |   ✓    |  ✓   |  -  |   -   |   -
//
// Universal rules:
//   * actor must hold active membership in the verse
//   * target must hold a membership row in the verse (any status)
//   * owner (verse.owner_user_id) is untouchable — no actor can moderate
//     the owner, even another owner (v1 has at most one owner)
//   * actors may not moderate themselves
//
// All mutations emit a `channel_hub_member.moderated` audit event.
const CHANNEL_HUB_MOD_OWNER_ONLY_ACTIONS = new Set(["ban", "unban", "set_role"]);
const CHANNEL_HUB_MOD_MUTE_DEFAULT_MINUTES = 60;

function _hashCanonicalMuteUntil(durationMinutes) {
  if (durationMinutes == null) return null;
  const ms = Math.max(1, Number(durationMinutes)) * 60_000;
  return new Date(Date.now() + ms).toISOString();
}

export async function moderateChannelHubMember({
  verseId,
  actorUserId,
  targetSubAccId,
  action,
  payload = {},
  traceId = null,
}) {
  if (!verseId) return { ok: false, code: 400, error: "Missing verseId", reason: "invalid_request" };
  if (!actorUserId) return { ok: false, code: 401, error: "Unauthorized", reason: "unauthenticated" };
  if (!targetSubAccId) {
    return { ok: false, code: 400, error: "Missing target subaccount id", reason: "invalid_request" };
  }

  // The actor's row carries their custom role (VERSE-B6S2: without metadata a
  // custom role granting `verse.members.moderate` was never recognised).
  const access = await _userCanReadVerse({ verseId, userId: actorUserId, includeMetadata: true });
  if (!access.ok) return access;

  // COMMAND PANEL V2 — Phase 1. The accepted actor set was a local array that
  // included `admin` — a role no code path in this repository can write to
  // `verse_memberships.role` (`set_role` accepts `member` and `mod` only) and
  // which the moderation routes, the analytics routes, Design Studio and the
  // chat authority all refuse. It resolves through the shared authority now, so
  // the panel's answer and this service's answer are the same value.
  const actor = resolveVerseActor({
    viewerUserId: actorUserId,
    ownerUserId: access.verse?.owner_user_id ?? null,
    membership: access.membership ?? null,
    membershipRole: access.isOwner === true ? "owner" : (access.role ?? null),
    membershipStatus: access.membership ? undefined : (access.isOwner === true ? null : "active"),
    customRoles: access.verse?.governance?.roles ?? null,
  });
  const actorIsOwner = actor.role === VERSE_ROLE.OWNER;
  const actorRole = actor.role;
  if (!can(actor, VERSE_CAPABILITY.MEMBERS_MODERATE)) {
    return { ok: false, code: 403, error: "Not authorized to moderate members", reason: "not_authorized" };
  }

  const ownerOnlyCapability = action === "set_role"
    ? VERSE_CAPABILITY.MEMBERS_ASSIGN_ROLE
    : VERSE_CAPABILITY.MEMBERS_BAN;
  if (CHANNEL_HUB_MOD_OWNER_ONLY_ACTIONS.has(action) && !can(actor, ownerOnlyCapability)) {
    return {
      ok: false,
      code: 403,
      error: "Only the owner can perform this action",
      reason: "owner_only",
    };
  }

  // VERSE-B6S2 (proposed LG-ALL-members-14): the target row is read WITH its
  // metadata. `mutate_self_verse_membership_v1` replaces the column whole, and
  // every action below writes `{ ...baseMetadata, … }`; without the stored
  // metadata each mute, kick, ban or role change rewrote it from `{}`, so a
  // timeout silently removed a member's custom role, and the rank check below
  // could not see a custom moderator.
  const targetMembership =
    (await verseModel.fetchActiveMembershipBySubAccId({
      verseId,
      subAccId: targetSubAccId,
      includeMetadata: true,
    }))
    || (typeof verseModel.fetchMembershipBySubAccId === "function"
      ? await verseModel.fetchMembershipBySubAccId({ verseId, subAccId: targetSubAccId, includeMetadata: true })
      : null);

  if (!targetMembership) {
    return { ok: false, code: 404, error: "Target membership not found", reason: "target_not_found" };
  }

  if (Number(targetMembership.user_id) === Number(actorUserId)) {
    return { ok: false, code: 400, error: "Cannot moderate yourself", reason: "self" };
  }

  // Owner-untouchable guard. The verse.owner_user_id is the canonical
  // source of truth — never role text. A user whose membership row
  // happens to say `role: "owner"` but who is not the actual verse
  // owner can still be moderated (paranoid, defensive: keeps a future
  // bug from accidentally creating an untouchable membership).
  if (
    Number(targetMembership.user_id) === Number(access.verse?.owner_user_id)
    && Number(access.verse?.owner_user_id) > 0
  ) {
    return { ok: false, code: 403, error: "Cannot moderate the verse owner", reason: "owner_untouchable" };
  }

  // VERSE-B6S2 O7 (owner, 25 Oct): a moderator can't act on a peer or anyone
  // above them. The target's rank is the authority it holds NOW, resolved the
  // way the actor's is: anyone whose role carries `verse.members.moderate` (mod,
  // or a custom role that grants it) is a moderator; everyone else ranks as a
  // member. The canonical owner, above everyone, is untouchable (above) and is
  // the only actor who can act on a moderator. A departed or banned member has
  // no standing, so ranks as a member.
  if (!actorIsOwner) {
    const targetActor = resolveVerseActor({
      viewerUserId: targetMembership.user_id,
      ownerUserId: access.verse?.owner_user_id ?? null,
      membership: targetMembership,
      customRoles: access.verse?.governance?.roles ?? null,
    });
    if (can(targetActor, VERSE_CAPABILITY.MEMBERS_MODERATE)) {
      return {
        ok: false,
        code: 403,
        error: "Moderators can't act on other moderators. Ask the owner.",
        reason: "rank_peer_or_higher",
      };
    }
  }

  const previousRole = targetMembership.role || "member";
  const previousStatus = targetMembership.status || "active";
  const baseMetadata = isObj(targetMembership.metadata) ? targetMembership.metadata : {};
  const nextMetadata = { ...baseMetadata };
  const update = {};

  switch (action) {
    case "mute": {
      // A timeout silences an active member; a member who left or was banned
      // has nothing to be silenced in (the same rule kick has).
      if (previousStatus !== "active") {
        return { ok: false, code: 400, error: "Member is not active", reason: "member_not_active" };
      }
      const minutes = Number.isFinite(Number(payload.durationMinutes))
        ? Math.max(1, Number(payload.durationMinutes))
        : CHANNEL_HUB_MOD_MUTE_DEFAULT_MINUTES;
      const untilIso = _hashCanonicalMuteUntil(minutes);
      nextMetadata.muted_until = untilIso;
      nextMetadata.muted_by = actorUserId;
      nextMetadata.muted_at = new Date().toISOString();
      if (payload.note) nextMetadata.mute_note = String(payload.note).slice(0, 280);
      update.metadata = nextMetadata;
      break;
    }
    case "unmute": {
      delete nextMetadata.muted_until;
      delete nextMetadata.muted_by;
      delete nextMetadata.muted_at;
      delete nextMetadata.mute_note;
      update.metadata = nextMetadata;
      break;
    }
    case "kick": {
      if (previousStatus !== "active") {
        return { ok: false, code: 400, error: "Member is not active", reason: "member_not_active" };
      }
      update.status = "left";
      nextMetadata.removed_by = actorUserId;
      nextMetadata.removed_at = new Date().toISOString();
      nextMetadata.removal_reason = "kick";
      if (payload.note) nextMetadata.removal_note = String(payload.note).slice(0, 280);
      update.metadata = nextMetadata;
      break;
    }
    case "ban": {
      update.status = "banned";
      nextMetadata.banned_by = actorUserId;
      nextMetadata.banned_at = new Date().toISOString();
      if (payload.note) nextMetadata.ban_note = String(payload.note).slice(0, 280);
      update.metadata = nextMetadata;
      break;
    }
    case "unban": {
      if (previousStatus !== "banned") {
        return { ok: false, code: 400, error: "Member is not banned", reason: "member_not_banned" };
      }
      update.status = "active";
      delete nextMetadata.banned_by;
      delete nextMetadata.banned_at;
      delete nextMetadata.ban_note;
      nextMetadata.unbanned_by = actorUserId;
      nextMetadata.unbanned_at = new Date().toISOString();
      update.metadata = nextMetadata;
      break;
    }
    case "set_role": {
      // COMMAND PANEL V2 — Phase 6. Phase 1 left this door closed at
      // `member | mod`; this is the minimum change that opens it.
      //
      // A CUSTOM role is NOT written into `verse_memberships.role`. The
      // database's own `assert_channel_hub_attachment_write_authority` collapses
      // that column to `owner | mod | member` and RAISES on anything else, and
      // its JavaScript twin denies chat on an unrecognised value BEFORE the
      // read/write policy is consulted — so an id in that column would silently
      // take away the holder's chat READ, their attachments, and their profile
      // relationship, none of which any capability names. The row therefore
      // keeps the floor-safe grade `CUSTOM_ROLE_BASE_GRADE` and the role rides
      // in `metadata`, exactly as the mute already does.
      const assignment = resolveRoleAssignment({
        roleId: payload.targetRole,
        customRoles: access.verse?.governance?.roles ?? null,
      });
      if (!assignment.ok) {
        return {
          ok: false,
          code: 400,
          error: assignment.reason === "unknown_role"
            ? "This Verse has no role with that id"
            : "Invalid targetRole",
          reason: assignment.reason,
        };
      }
      const previousCustomRole = String(baseMetadata?.[CUSTOM_ROLE_METADATA_KEY] ?? "").trim().toLowerCase() || null;
      const nextCustomRole = assignment.customRoleId || null;
      if (assignment.grade === previousRole && nextCustomRole === previousCustomRole) {
        return { ok: false, code: 400, error: "Member already has that role", reason: "role_unchanged" };
      }
      update.role = assignment.grade;
      if (nextCustomRole) nextMetadata[CUSTOM_ROLE_METADATA_KEY] = nextCustomRole;
      else delete nextMetadata[CUSTOM_ROLE_METADATA_KEY];
      nextMetadata.role_changed_by = actorUserId;
      nextMetadata.role_changed_at = new Date().toISOString();
      nextMetadata.role_previous = previousRole;
      nextMetadata.custom_role_previous = previousCustomRole;
      update.metadata = nextMetadata;
      break;
    }
    default:
      return { ok: false, code: 400, error: "Unsupported action", reason: "invalid_request" };
  }

  let updatedRow;
  try {
    updatedRow = await verseModel.updateMembershipById({
      membershipId: targetMembership.id,
      patch: update,
    });
  } catch (err) {
    // VERSE-B6S2 (SR-D55-01): the membership write refuses a custom role the
    // Verse no longer defines (the owner removed it while this was in flight).
    if (err?.code === "RL001") {
      return { ok: false, code: 409, error: "That role was just removed. Reload the roles and choose again.", reason: "role_removed" };
    }
    logError({
      traceId,
      where: "moderateChannelHubMember.updateMembershipById",
      extra: { verseId, targetSubAccId, action },
      err,
    });
    return { ok: false, code: 500, error: "Failed to apply moderation action", reason: "apply_failed" };
  }

  try {
    await recordVerseAuditEvent({
      verseId,
      actorUserId,
      eventType: "channel_hub_member.moderated",
      entityType: "channel_hub_membership",
      entityId: String(targetMembership.id),
      summary: `Channel Hub member ${action}`,
      metadata: {
        action,
        target_subaccount_id: targetMembership.subaccount_id,
        target_user_id: targetMembership.user_id,
        previous_role: previousRole,
        previous_status: previousStatus,
        next_role: updatedRow?.role || update.role || previousRole,
        next_status: updatedRow?.status || update.status || previousStatus,
        // Phase 6 — the grade column alone no longer describes a role change.
        // A custom role moves only `metadata.custom_role`, so an audit that
        // recorded `role` would report "member → member" for a real change.
        previous_custom_role: String(baseMetadata?.[CUSTOM_ROLE_METADATA_KEY] ?? "").trim().toLowerCase() || null,
        next_custom_role: action === "set_role"
          ? (String(nextMetadata?.[CUSTOM_ROLE_METADATA_KEY] ?? "").trim().toLowerCase() || null)
          : (String(baseMetadata?.[CUSTOM_ROLE_METADATA_KEY] ?? "").trim().toLowerCase() || null),
        note: payload.note ? String(payload.note).slice(0, 280) : null,
        duration_minutes:
          action === "mute" && payload.durationMinutes
            ? Number(payload.durationMinutes)
            : null,
      },
    });
  } catch (err) {
    logger.error(
      { err, where: "moderateChannelHubMember.audit", verseId, action },
      "Audit event emit failed",
    );
  }

  // The answer's metadata is what THIS action wrote (the contract before the
  // row was read whole) plus the member's custom role. Notes already on the row
  // (an owner's earlier ban or removal note) are not handed to whoever acted now.
  const writtenMetadata = Object.fromEntries(Object.entries(nextMetadata)
    .filter(([key, value]) => JSON.stringify(baseMetadata[key]) !== JSON.stringify(value)));
  if (nextMetadata[CUSTOM_ROLE_METADATA_KEY]) writtenMetadata[CUSTOM_ROLE_METADATA_KEY] = nextMetadata[CUSTOM_ROLE_METADATA_KEY];

  return {
    ok: true,
    membership: updatedRow || { ...targetMembership, ...update },
    responseMetadata: writtenMetadata,
    action,
    actorRole,
  };
}

export async function moderateChannelHubMemberHandler(req, res) {
  const traceId = getTraceId(req, res);
  res.setHeader("Cache-Control", "no-store");
  try {
    const actorUserId = req.user?.id ?? getAuthIds(req).userId;
    if (!actorUserId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.verseId);
    const targetSubAccId = Number(req.params.subaccountId);
    if (!Number.isFinite(verseId)) return sendError(res, traceId, 400, "Invalid verse id");
    if (!Number.isFinite(targetSubAccId)) {
      return sendError(res, traceId, 400, "Invalid subaccount id");
    }

    const {
      channelHubMemberModerationSchema,
      formatChannelHubMemberModerationError,
    } = await import("./schemas/channelHubMemberModerationSchema.js");

    const parsed = channelHubMemberModerationSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const formatted = formatChannelHubMemberModerationError(parsed.error);
      return res.status(400).json({
        ok: false,
        error: formatted.message,
        reason: formatted.reason,
        field: formatted.field,
        traceId,
      });
    }

    const { action, note, durationMinutes, targetRole } = parsed.data;
    const result = await moderateChannelHubMember({
      verseId,
      actorUserId,
      targetSubAccId,
      action,
      payload: { note, durationMinutes, targetRole },
      traceId,
    });
    if (!result.ok) {
      // `reason` is additive (VERSE-B6S2): e.g. rank_peer_or_higher,
      // unknown_role, reserved_id, member_not_active.
      return sendError(res, traceId, result.code || 500, result.error || "Moderation failed",
        result.reason ? { reason: result.reason } : null);
    }

    return res.json({
      ok: true,
      membership: {
        id: result.membership?.id,
        verse_id: result.membership?.verse_id,
        subaccount_id: result.membership?.subaccount_id,
        user_id: result.membership?.user_id,
        role: result.membership?.role,
        status: result.membership?.status,
        // VERSE-B6S2: the row is now read with its whole metadata, which holds
        // the owner-facing notes; the answer keeps its earlier contract (the
        // keys this action wrote) and adds the custom role.
        metadata: result.responseMetadata || {},
      },
      action: result.action,
      actorRole: result.actorRole,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "moderateChannelHubMemberHandler.unhandled", req, err });
    return sendError(res, traceId, 500, "Moderation failed");
  }
}

function isObj(x) {
  return x && typeof x === "object" && !Array.isArray(x);
}


function getAtPath(obj, path) {
  if (!path) return obj;
  const parts = String(path).split(".");
  let cur = obj;
  for (const p of parts) {
    if (!isObj(cur) && !Array.isArray(cur)) return undefined;
    cur = cur?.[p];
  }
  return cur;
}

async function shouldNotify(recipientSubAccId, verseType, kind) {
  try {
    const s = await verseModel.getVerseSettingsForSubAccId({
      subAccId: recipientSubAccId,
      verseType,
    });

    const v = getAtPath(s || {}, `notifications.${kind}`);
    return v === undefined ? true : !!v;
  } catch (_) {
    return true;
  }
}

function canViewCanvas({ visibility, isSelf, isFollowing }) {
  const v = String(visibility || "everyone");
  if (isSelf) return true;
  if (v === "everyone") return true;
  if (v === "followers") return !!isFollowing;
  if (v === "no_one") return false;
  return true;
}


function stripProfileContent(profiledata) {
  const pd = isObj(profiledata) ? { ...profiledata } : {};
  // Strip personal content — keep only username and pfp for basic identification
  if ("canvas" in pd) pd.canvas = null;
  if ("aestheticCanvas" in pd) pd.aestheticCanvas = null;
  if ("aesthetic_canvas" in pd) pd.aesthetic_canvas = null;
  if ("bio" in pd) pd.bio = null;
  if ("interests" in pd) pd.interests = null;
  if ("links" in pd) pd.links = null;
  if ("location" in pd) pd.location = null;
  return pd;
}

function extractMediaValue(value, depth = 0) {
  if (depth > 4) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || null;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      const next = extractMediaValue(entry, depth + 1);
      if (next) return next;
    }
    return null;
  }

  if (!value || typeof value !== "object") return null;

  for (const key of ["publicUrl", "public_url", "url", "src", "path", "mediaUrl", "media_url", "image", "image_url", "cover_url", "cover"]) {
    const next = extractMediaValue(value?.[key], depth + 1);
    if (next) return next;
  }

  for (const key of ["file", "asset", "media", "value", "data"]) {
    const nested = value?.[key];
    const next = extractMediaValue(nested, depth + 1);
    if (next) return next;
  }

  return null;
}

function pickProfileMediaField(profiledata, keys = []) {
  const pd = isObj(profiledata) ? profiledata : {};
  for (const key of keys) {
    const next = extractMediaValue(pd?.[key]);
    if (next) return next;
  }
  return null;
}

function normalizePublicProfileMedia(profiledata) {
  const pd = isObj(profiledata) ? { ...profiledata } : {};

  const pfp = pickProfileMediaField(pd, [
    "pfp",
    "profile_picture",
    "profilePicture",
    "profilePic",
    "avatar",
    "avatar_url",
    "avatarUrl",
    "pfp_url",
    "photo",
  ]);
  const banner = pickProfileMediaField(pd, [
    "banner",
    "banner_url",
    "bannerUrl",
    "cover",
    "cover_url",
    "coverUrl",
    "cover_image",
    "coverImage",
    "header",
    "header_image",
    "headerImage",
  ]);

  const projectedPfp = projectMediaUrl(pfp);
  const projectedBanner = projectMediaUrl(banner);

  if (projectedPfp) {
    pd.pfp = projectedPfp;
    if (!pd.profile_picture) pd.profile_picture = projectedPfp;
    if (!pd.profilePicture) pd.profilePicture = projectedPfp;
  }
  if (projectedBanner) {
    pd.banner = projectedBanner;
    if (!pd.bannerUrl) pd.bannerUrl = projectedBanner;
    if (!pd.banner_url) pd.banner_url = projectedBanner;
  }

  return projectMediaDeep(pd);
}

function canDmTarget({ allowDMs, isSelf, isFollowing, verseType }) {
  const v = String(allowDMs || "followers").trim().toLowerCase();
  const normalizedVerseType = normalizeVerseType(verseType);
  if (isSelf) return true;
  if (v === "everyone") return true;
  if (v === "followers") {
    if (normalizedVerseType === AESTHETIC_VERSE_TYPE) return true;
    return !!isFollowing;
  }
  if (v === "no_one") return false;
  return false;
}

function toIdArray(list) {
  if (!Array.isArray(list)) return [];
  return Array.from(
    new Set(
      list
        .map((x) => String(x || "").trim())
        .filter(Boolean)
    )
  );
}

function addId(list, id) {
  const key = String(id || "").trim();
  if (!key) return toIdArray(list);
  return toIdArray([...(toIdArray(list) || []), key]);
}

function removeId(list, id) {
  const key = String(id || "").trim();
  if (!key) return toIdArray(list);
  return toIdArray(list).filter((x) => x !== key);
}

function getFollowingIds(subAcc) {
  const acc = safeJson(subAcc?.acc_settings) || {};
  return toIdArray(acc?.following);
}

function getFollowRequestIds(subAcc) {
  const acc = safeJson(subAcc?.acc_settings) || {};
  return {
    sent: toIdArray(acc?.follow_requests_sent),
    received: toIdArray(acc?.follow_requests_received),
  };
}

function isAccountPrivate(targetSettings) {
  return !!getAtPath(targetSettings || {}, "privacy.accountPrivate");
}

function buildPrivateAccessState({
  viewerSubAcc = null,
  targetSubAcc = null,
  targetSettings = null,
}) {
  const viewerId = viewerSubAcc?.id != null ? String(viewerSubAcc.id) : null;
  const targetId = targetSubAcc?.id != null ? String(targetSubAcc.id) : null;
  const isSelf = !!viewerId && !!targetId && viewerId === targetId;

  const viewerFollowingIds = getFollowingIds(viewerSubAcc);
  const targetFollowingIds = getFollowingIds(targetSubAcc);
  const viewerFollowsTarget = !!targetId && viewerFollowingIds.includes(targetId);
  const targetFollowsViewer = !!viewerId && targetFollowingIds.includes(viewerId);
  const isMutualFollowing = viewerFollowsTarget && targetFollowsViewer;
  const accountPrivate = isAccountPrivate(targetSettings);
  const canViewPrivateContent = isSelf || !accountPrivate || isMutualFollowing;

  const reqFromViewer = getFollowRequestIds(viewerSubAcc);
  const reqFromTarget = getFollowRequestIds(targetSubAcc);
  const requestPendingOutgoing =
    !!targetId &&
    (reqFromViewer.sent.includes(targetId) || reqFromTarget.received.includes(viewerId || ""));
  const requestPendingIncoming =
    !!targetId &&
    (reqFromViewer.received.includes(targetId) || reqFromTarget.sent.includes(viewerId || ""));

  return {
    isSelf,
    accountPrivate,
    viewerFollowsTarget,
    targetFollowsViewer,
    isMutualFollowing,
    canViewPrivateContent,
    requestPendingOutgoing,
    requestPendingIncoming,
  };
}

function getPostOwnerSubAccId(post) {
  const direct =
    post?.verse_subaccount_id ??
    post?.verseSubaccountId ??
    post?.ownerSubAccId ??
    post?.subAccId ??
    post?.subaccount_id ??
    post?.subaccountId ??
    null;

  if (direct == null) return null;
  const n = Number(direct);
  return Number.isFinite(n) && n > 0 ? n : direct;
}

function getPostOwnerUserId(post) {
  const direct =
    post?.user_id ??
    post?.userId ??
    post?.ownerUserId ??
    post?.owner_user_id ??
    null;
  const n = Number(direct);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function pickAccountPrivateFromSettings(settingsLike) {
  return !!getAtPath(settingsLike || {}, "privacy.accountPrivate");
}

async function buildOwnerSettingsBySubAccIdMap({ ownerSubs = [], verseType }) {
  const list = Array.isArray(ownerSubs) ? ownerSubs : [];
  const bySubAccId = new Map();

  if (!list.length) return bySubAccId;

  const useTableSettings = normalizeOptionalVerseType(verseType) !== "self-verse";

  const userIds = list
    .map((sub) => Number(sub?.user_id))
    .filter((n) => Number.isInteger(n) && n > 0);

  const settingsRows = useTableSettings
    ? await verseModel.getVerseSettingsRowsForUsers({
        userIds,
        verseType,
      })
    : [];

  const settingsByUserId = new Map();
  for (const row of settingsRows || []) {
    const userId = Number(row?.user_id);
    if (!Number.isInteger(userId) || userId <= 0) continue;
    settingsByUserId.set(userId, isObj(row?.settings) ? row.settings : {});
  }

  for (const sub of list) {
    if (!sub?.id) continue;
    const userId = Number(sub?.user_id);
    const tableSettings =
      Number.isInteger(userId) && userId > 0
        ? settingsByUserId.get(userId) || null
        : null;
    const legacySettings = verseModel.extractVerseSettingsFromSubAccRow(sub);
    const accountPrivate = pickAccountPrivateFromSettings(
      tableSettings || legacySettings || {}
    );
    bySubAccId.set(String(sub.id), {
      privacy: { accountPrivate },
    });
  }

  return bySubAccId;
}

async function filterPostsByPrivateAccess({
  posts = [],
  viewerSubAcc = null,
  verseType = null,
}) {
  const source = await filterContactContent(await filterLifecycleContent(Array.isArray(posts) ? posts : [], "post"), viewerSubAcc?.user_id, "post");
  if (!source.length) return [];

  const ownerIds = Array.from(
    new Set(
      source
        .map((post) => getPostOwnerSubAccId(post))
        .filter((id) => id != null)
        .map((id) => String(id))
    )
  );

  if (!ownerIds.length) return source;

  // The owner subaccount ids come from the feed pool's own posts, which are
  // already verse-scoped, so the ids are authoritative unique keys. We must NOT
  // re-filter by verseType here: every self-verse runs under the `self_verse`
  // runtime namespace while its owner subaccount carries the template versetype
  // (e.g. `aesthetic_club`). A versetype-filtered lookup therefore returns no
  // rows for self-verses, so `ownerById` is empty and EVERY post is dropped as
  // "owner unknown" below — hiding even the owner's own public works. Looking
  // up strictly by id is correct for predefined verses too (their owner subs
  // already match the verse type, so the result is unchanged).
  const ownerSubs = await verseModel.fetchSubAccountsByIds({
    subAccIds: ownerIds,
  });

  const ownerById = new Map((ownerSubs || []).map((sub) => [String(sub.id), sub]));
  const settingsBySubAccId = await buildOwnerSettingsBySubAccIdMap({
    ownerSubs,
    verseType: String(verseType || "").trim() || "aesthetics",
  });

  return source.filter((post) => {
    const ownerId = getPostOwnerSubAccId(post);
    if (ownerId == null) return true;

    const ownerKey = String(ownerId);
    const ownerSub = ownerById.get(ownerKey);
    if (!ownerSub) return false;

    const ownerSettings = settingsBySubAccId.get(ownerKey) || {
      privacy: { accountPrivate: false },
    };

    const access = buildPrivateAccessState({
      viewerSubAcc,
      targetSubAcc: ownerSub,
      targetSettings: ownerSettings,
    });

    return access.canViewPrivateContent;
  });
}

async function resolvePostPrivateAccess({ post, viewerSubAcc, verseType, verseId = null }) {
  if (!(await filterContactContent([post], viewerSubAcc?.user_id, "post")).length) return { canView: false, visibilityDenied: true, access: null, ownerSubAcc: null };
  const selfVerseId = normalizeRuntimeVerseId(post?.verse_id ?? post?.verseId);
  // Predefined Aesthetics also has a numeric row id (1), and new composers
  // persist that id. Only actual self-Verses use the membership authority,
  // which deliberately rejects predefined rows.
  if (selfVerseId && !(await verseIsPredefined(selfVerseId))) {
    const authorizedPost = await fetchAuthorizedSelfVersePost({
      userId: viewerSubAcc?.user_id ?? viewerSubAcc?.userId,
      viewerSubaccountId: viewerSubAcc?.id,
      verseId: selfVerseId,
      postId: post?.id,
    });
    if (!authorizedPost) {
      return {
        canView: false,
        visibilityDenied: true,
        access: null,
        ownerSubAcc: null,
      };
    }
  }
  const ownerSubAccId = getPostOwnerSubAccId(post);
  if (ownerSubAccId == null) {
    return { canView: true, access: null, ownerSubAcc: null };
  }

  if (viewerSubAcc?.id != null && String(viewerSubAcc.id) === String(ownerSubAccId)) {
    return { canView: true, access: null, ownerSubAcc: null };
  }

  let ownerSubAcc = await verseModel.fetchSubAccountById({ subAccId: ownerSubAccId });

  if (!ownerSubAcc) {
    const ownerUserId = getPostOwnerUserId(post);
    const runtimeVerseId =
      verseId ??
      normalizeRuntimeVerseId(post?.verse_id ?? post?.verseId);
    if (ownerUserId) {
      ownerSubAcc = await fetchSubAccountUserForRequest({
        userId: ownerUserId,
        verseType,
        verseId: runtimeVerseId,
      });
    }
  }

  if (!ownerSubAcc) {
    return {
      canView: false,
      access: {
        isSelf: false,
        accountPrivate: true,
        viewerFollowsTarget: false,
        targetFollowsViewer: false,
        isMutualFollowing: false,
        canViewPrivateContent: false,
        requestPendingOutgoing: false,
        requestPendingIncoming: false,
        unresolvedOwner: true,
      },
      ownerSubAcc: null,
    };
  }

  const ownerSettings = await verseModel.getVerseSettingsForSubAccId({
    subAccId: ownerSubAcc.id,
    verseType,
  });

  const access = buildPrivateAccessState({
    viewerSubAcc,
    targetSubAcc: ownerSubAcc,
    targetSettings: ownerSettings,
  });

  return {
    canView: !!access.canViewPrivateContent,
    access,
    ownerSubAcc,
  };
}



//Export Functions 
export async function verse(req, res) {
  const traceId = getTraceId(req, res);

  try {
    // PHASE-4: kernel-provided runtime context. The kernel cannot decide
    // predefined-vs-self purely from the URL (predefined verses also have a
    // verseId), so this handler still derives `isPredefinedVerse` from the
    // loaded verse row. The kernel ctx provides userId / verseId here.
    const ctx = req.verseCtx;
    const user = req.user;
    const { verseId } = req.params;
    const { verseName } = req.body;
    const userId = ctx?.userId ?? user?.id;

    if (!userId) {
      return sendError(res, traceId, 401, "Unauthorized");
    }

    if (!verseId || !verseName) {
      return res.status(400).json({
        error: "Missing verseId or verseName",
        traceId,
      });
    }

    // STEP 2: Validate verseId matches verseName (slug)
    try {
      const resolvedId = await verseModel.resolveVerseIdByName(verseName);
      if (String(resolvedId) !== String(verseId)) {
        return res.status(400).json({
          error: "verseId does not match verseName",
          traceId,
        });
      }
    } catch (resolveErr) {
      logError({ traceId, where: "verse.validateVerseIdName", req, extra: { verseId, verseName }, err: resolveErr });
      return sendError(res, traceId, 400, "Invalid verse name");
    }

    // STEP 3: Load the full verse row by verseId
    let verseRow;
    try {
      const { data, error } = await supabase
        .from("verses")
        .select("owner_user_id, visibility, template_key, slug, compiled_payload, status, is_predefined, governance, founding_at")
        .eq("verse_id", verseId)
        .single();
      if (error) throw error;
      verseRow = data;
    } catch (err) {
      logError({ traceId, where: "verse.loadVerseRow", req, extra: { verseId }, err });
      return sendError(res, traceId, 404, "Verse not found");
    }

    // STEP 4: Derive verseType from template_key (not from verseName)
    const verseType = verseRow.template_key;
    const isPredefinedVerse = verseRow.is_predefined === true || verseRow.owner_user_id === null;

    if (String(verseRow.status || "").trim().toLowerCase() !== "active") {
      return sendError(res, traceId, 404, "Verse not found");
    }

    // First-generation admission preserves active legacy predefined personas.
    // It runs before creation/reactivation, including before the data proposal is applied.
    const firstGenerationVerse = { ...verseRow, verse_id: Number(verseId) };
    const firstGeneration = await isFirstGenerationVerse(firstGenerationVerse);
    if (firstGeneration && !await hasExistingFirstGenerationAccess(firstGenerationVerse, userId)) {
      return res.status(403).json({ error: "This verse is invite-only", code: "VERSE_INVITE_ONLY", traceId });
    }
    // STEP 5: VISIBILITY GATE — runs BEFORE subaccount creation
    if (!firstGeneration && verseRow.visibility === "invite_only") {
      try {
        const { data: membership, error: memErr } = await supabase
          .from("verse_memberships")
          .select("id")
          .eq("verse_id", verseId)
          .eq("user_id", userId)
          .eq("status", "active")
          .maybeSingle();
        if (memErr) throw memErr;
        if (!membership) {
          return res.status(403).json({
            error: "This verse is invite-only",
            code: "VERSE_INVITE_ONLY",
            traceId,
          });
        }
      } catch (gateErr) {
        logError({ traceId, where: "verse.visibilityGate", req, extra: { verseId, verseType }, err: gateErr });
        return sendError(res, traceId, 500, "Failed to check verse membership");
      }
    }

    // STEP 6: Fetch subaccount
    let subAcc;
    try {
      subAcc = await fetchSubAccountUserForRequest({
        userId,
        verseType,
        verseId: Number(verseId),
        modeOverride: isPredefinedVerse ? "predefined" : "self-verse",
      });
    } catch (err) {
      logError({ traceId, where: "verse.fetchSubAccountUser", req, extra: { verseType, verseId }, err });
      return sendError(res, traceId, 500, "Failed to load subaccount");
    }

    // STEP 7: If no subaccount, create one
    if (!subAcc) {
      try {
        if (isPredefinedVerse) {
          await subAccCreation(user, verseType);
        } else {
          await subAccCreation(user, verseType, Number(verseId), "member");
        }
      } catch (err) {
        logError({ traceId, where: "verse.createSubaccount", req, extra: { verseType, verseId, userId }, err });
        return sendError(res, traceId, 500, "Subaccount creation failed");
      }

      // A referral is credited HERE — inside the `!subAcc` branch — and that
      // placement is the whole of its correctness. This is the one moment a
      // person becomes a member of this Verse for the first time; crediting on
      // arrival at the preview would count people who looked and left, and
      // crediting outside this branch would re-credit an existing member every
      // time they entered.
      //
      // Deliberately not awaited into the response and deliberately unable to
      // fail the request: they are already in.
      if (req.body?.referralCode) {
        void creditVerseReferral({
          code: req.body.referralCode,
          verseId: Number(verseId),
          joinedUserId: userId,
        });
      }

      try {
        subAcc = await fetchSubAccountUserForRequest({
          userId,
          verseType,
          verseId: Number(verseId),
          modeOverride: isPredefinedVerse ? "predefined" : "self-verse",
        });
      } catch (err) {
        logError({ traceId, where: "verse.fetchSubAccountUser.afterCreate", req, extra: { verseType, verseId }, err });
        return sendError(res, traceId, 500, "Failed to load subaccount after creation");
      }

      if (!subAcc) {
        logger.error({ traceId, where: "verse.subAccMissingAfterCreate", userId, verseType, verseId }, "Subaccount created but not found");
        return sendError(res, traceId, 500, "Subaccount created but not found");
      }

      // First entry into a self-Verse IS the join: this branch only runs when
      // no subaccount existed. Predefined Verses have no owner to notify.
      // Nothing anywhere told an owner someone had joined until now.
      if (!isPredefinedVerse && verseRow?.owner_user_id) {
        import("../roraArch/services/inboxService.js")
          .then(({ notifyVerseJoined }) => notifyVerseJoined({
            verse: {
              verse_id: Number(verseId),
              slug: verseRow.slug,
              owner_user_id: verseRow.owner_user_id,
              compiled_payload: verseRow.compiled_payload,
            },
            member: user,
            joinPath: "direct_entry",
          }))
          .catch((notifyErr) => {
            logError({ traceId, where: "verse.entry.inbox", req, err: notifyErr });
          });
      }
    }

    // STEP 7b: a predefined Verse's persona needs its membership link, because every
    // later request carries this verseId and resolves the persona through the
    // membership (fetchSubAccountUser Mode 2). Accounts made since 26 May had the
    // persona but no membership, so Aesthetic answered "No subaccount found"
    // (owner report 12 Nov 2026). Writes only when the link is missing; a left or
    // banned membership is never reactivated. Best effort: entry still succeeds.
    if (verseRow.is_predefined === true && subAcc?.id && !subAcc.deactivated_at && !subAcc.purged_at) {
      try {
        await ensurePredefinedMembership({ userId, verseId: Number(verseId), subaccountId: subAcc.id });
      } catch (err) {
        logError({ traceId, where: "verse.predefinedMembership", req, extra: { verseType, verseId }, err });
      }
    }

    // STEP 8: Tracker init for predefined aesthetics verses
    if (isPredefinedVerse && verseType === AESTHETIC_VERSE_TYPE) {
      subAcc = (await ensureAestheticTrackerInitialized(userId, traceId, req)) || subAcc;
    }

    // Resolve recipe identity through the same Phase 3 projection authority
    // used by entry. The shared template key (`aesthetic_club`) is not recipe
    // identity. Unknown identity stays narrow and never enables optional
    // Channel Hub fields.
    let entryChannelHubIdentity = { known: false, isChannelHub: false, policy: CHANNEL_HUB_DEFAULT_POLICY };
    if (!isPredefinedVerse) {
      try {
        entryChannelHubIdentity = await resolveChannelHubRuntimeIdentity(Number(verseId));
      } catch (identityErr) {
        logger.warn({ err: identityErr, verseId, where: "verse.entry.recipeIdentity" }, "Entry recipe identity unavailable; using narrow account projection");
      }
    }

    // Channel Hub uses a Discord-inspired lightweight account overlay. Its
    // required identity is intentionally small: displayName, pfp, and a
    // stable recipe-scoped metadata identifier. Older rows may predate that
    // shape, so fill only required gaps and leave optional fields untouched.
    if (!isPredefinedVerse && entryChannelHubIdentity.isChannelHub && subAcc?.id) {
      const pd = safeJson(subAcc.profiledata) || {};
      const metadata = isObj(pd.metadata) ? pd.metadata : {};
      const profilePatch = {};
      const displayName = String(pd.displayName || pd.name || user?.name || user?.username || `Member ${userId}`).trim();
      if (!pd.displayName && displayName) profilePatch.displayName = displayName.slice(0, 80);
      if (!hasOwn(pd, "pfp")) profilePatch.pfp = user?.pfp ?? null;
      if (!metadata.identifier) {
        profilePatch.metadata = {
          ...metadata,
          accountKind: metadata.accountKind || "channel_hub_member",
          recipe: metadata.recipe || "channel_hub",
          identifier: `ch-${Number(verseId) || "verse"}-${userId}`,
        };
      }
      // Compatibility projection only. A read/entry request must never become
      // a second profile writer; the canonical mutation RPC establishes these
      // fields when the member explicitly saves.
      if (Object.keys(profilePatch).length > 0) {
        subAcc = {
          ...subAcc,
          profiledata: deepMerge(pd, profilePatch),
        };
      }
      // Entry and global rail consumers still accept string `src` values.
      // Project Resource descriptors to the authenticated rendition gate in
      // memory only; stored profiledata remains descriptor-owned.
      subAcc = {
        ...subAcc,
        profiledata: projectProfileDocumentMediaForCompatibility(
          safeJson(subAcc.profiledata) || {},
          Number(verseId),
        ),
      };
    }

    // STEP 8b: Member count for user-created verses
    let memberCount = null;
    if (!isPredefinedVerse) {
      try {
        const { count } = await supabase
          .from("verse_memberships")
          .select("id", { count: "exact", head: true })
          .eq("verse_id", verseId)
          .eq("status", "active");
        memberCount = count ?? 0;
      } catch {
        // member count is best-effort
      }
    }

    // STEP 8c: Verse System V2 — accessible chat rooms for this user.
    // Public rooms that the verse owns + private rooms the user is a member
    // of (or all private rooms if the user is the verse owner). Best-effort:
    // a failure here must not block verse entry.
    //
    // PHASE 11UX Phase 1 — Each room carries `channels` from
    // `listVerseRooms`. Serializing via `_serializeRoom` ensures the live
    // channel rows reach the frontend on the verse-entry hydrate path so
    // the Channel Hub recipe can bootstrap `activeChannelId` from a real
    // `verse_chat_channels.id` instead of falling back to manifest starter
    // channels (which have no IDs).
    let rooms = [];
    try {
      const roomRows = await verseModel.listVerseRooms({
        verseId: Number(verseId),
        userId,
      });
      rooms = (roomRows || []).map(_serializeRoom).filter(Boolean);
    } catch (roomErr) {
      logger.warn({ err: roomErr, verseId, userId, context: "verse.entry.rooms" }, "Failed to load verse rooms");
    }

    // STEP 8d — PHASE 11UX Phase 3: prefetch verse membership for the
    // member rail so the Channel Hub Verse can paint a truthful "Here"
    // surface on first hydrate. Best-effort: rail degrades to the owner
    // self-row if this fails. Predefined verses skip this (no recipe rail).
    let presenceMembers = [];
    if (!isPredefinedVerse && typeof verseModel.listVerseMembershipsForRail === "function") {
      try {
        presenceMembers = await verseModel.listVerseMembershipsForRail({ verseId: Number(verseId) });
      } catch (memErr) {
        logger.warn({ err: memErr, verseId, userId, context: "verse.entry.memberships" }, "Failed to load verse memberships");
      }
    }

    // blueprint §11.6 + §6 — apply the Channel Hub publicFields projection
    // to the rail rows so optional fields (banner/bio/links) are only
    // shipped when the variant policy allows them. Self-row keeps full
    // fields so the FE can render the user's own card without a refetch.
    if (
      !isPredefinedVerse
      && (!entryChannelHubIdentity.known || entryChannelHubIdentity.isChannelHub)
      && Array.isArray(presenceMembers)
      && presenceMembers.length
    ) {
      const railPolicy = entryChannelHubIdentity.isChannelHub
        ? entryChannelHubIdentity.policy
        : CHANNEL_HUB_DEFAULT_POLICY;
      const publicSet = new Set(railPolicy.publicFields || []);
      presenceMembers = presenceMembers.map((m) => {
        const isSelf = Number(m.id) === Number(userId);
        const next = {
          ...m,
          avatar_url: projectStoredProfileMediaForCompatibility(m.avatar_url, {
            verseId: Number(verseId),
            rendition: PROFILE_MEDIA_RENDITIONS.AVATAR,
          }),
          banner_url: projectStoredProfileMediaForCompatibility(m.banner_url, {
            verseId: Number(verseId),
            rendition: PROFILE_MEDIA_RENDITIONS.BANNER,
          }),
        };
        if (isSelf) return next;
        if (!publicSet.has("banner")) next.banner_url = null;
        if (!publicSet.has("bio"))    next.bio = "";
        if (!publicSet.has("links"))  next.links = [];
        return next;
      });
    }

    // Gate I (§14) + carried invariant #1: the canonical RUNTIME PROJECTION
    // reader is the SINGLE authority-aware gate for what entry serves. It is
    // consulted in BOTH flag states because ONLY the provider knows whether a row
    // is canonical (the entry select does not load config_authority, and
    // legacy/predefined payloads legitimately carry id=slug + previewMode=true, so
    // a canonical shape check cannot be applied blindly here). The provider:
    //   - canonical + provider ON:  serves the validated stored projection, or an
    //     in-memory recompute from canonical config (operational alert) — never a
    //     wrapper, never builder_config;
    //   - canonical + provider OFF: serves the stored projection ONLY when it is a
    //     VALID, revision-matched last-known-good; an invalid/stale canonical
    //     projection has no safe source with recompute disabled, so it throws
    //     canonical_runtime_error (we fail closed 503, never a legacy/builder
    //     fallback);
    //   - legacy / pinned / predefined: returns the stored projection unchanged in
    //     both flag states (behavior byte-identical to before for these lanes).
    // A canonical row whose projection cannot be safely produced ALWAYS fails
    // closed (503) rather than serving a malformed projection or builder_config.
    let entryProjection = verseRow.compiled_payload;
    try {
      const view = await configProvider.getVerseRuntimeProjection(verseId, { flags: getRolloutFlags() });
      if (view && view.projection && typeof view.projection === "object") {
        entryProjection = view.projection;
      }
    } catch (projErr) {
      if (projErr instanceof ConfigProviderError && projErr.code === "canonical_runtime_error") {
        logError({ traceId, where: "verse.canonicalRuntimeProjection", req, extra: { verseId }, err: projErr });
        return sendError(res, traceId, 503, "Verse configuration temporarily unavailable");
      }
      // Any OTHER (unexpected/transient) provider error — e.g. a DB read failure
      // that fired before the row could be classified. We must NOT blindly serve
      // the row's stored compiled_payload: for a CANONICAL row that column may be
      // the invalid/stale incident shape. Classify the row's AUTHORITY + REVISION
      // first (carried item #2): canonical rows may fall back ONLY to a validated,
      // revision-matched last-known-good; legacy/pinned/predefined retain their
      // deliberate stored behavior; unknown authority fails closed. This never
      // consults builder_config — only the verses.compiled_payload column.
      let fallbackConfigRow; // undefined => authority unknown (read failed) => fail closed
      try {
        fallbackConfigRow = await configCoreModel.readVerseConfigFull(verseId); // null when no canonical row
      } catch (authErr) {
        logError({ traceId, where: "verse.canonicalRuntimeProjectionFallbackAuthority", req, extra: { verseId }, err: authErr });
        fallbackConfigRow = undefined;
      }
      const fallbackDecision = classifyEntryFallback({
        isPredefined: isPredefinedVerse,
        configRow: fallbackConfigRow,
        storedPayload: verseRow.compiled_payload,
        verseId,
      });
      if (!fallbackDecision.serveStored) {
        logError({ traceId, where: "verse.canonicalRuntimeProjectionFailClosed", req, extra: { verseId, reason: fallbackDecision.reason }, err: projErr });
        return sendError(res, traceId, 503, "Verse configuration temporarily unavailable");
      }
      // Safe to serve the stored projection (verses.compiled_payload only, never
      // builder_config): predefined/legacy/pinned deliberate behavior OR a
      // canonical validated revision-matched last-known-good. entryProjection is
      // already the stored payload; leave it.
      logError({ traceId, where: "verse.canonicalRuntimeProjectionSoftClassified", req, extra: { verseId, reason: fallbackDecision.reason }, err: projErr });
    }

    // A successful self-Verse runtime hydrate is the canonical proof that the
    // member actually entered this exact Verse. Recording here covers every
    // entry surface (direct links, previews, Main feed/messages, and future
    // clients) after access has been granted, without asking each caller to
    // infer instance identity from the shared template key. Predefined Verses
    // retain their existing Main event producers unchanged.
    if (!isPredefinedVerse) {
      void recordEventSafe(userId, {
        verseKey: verseType,
        eventType: "enter",
        surface: "verseRuntime",
        verseId: Number(verseId),
        slug: verseRow.slug,
        templateKey: verseRow.template_key,
        subaccountId: Number(subAcc?.id) || null,
        isPredefined: false,
        context: { entrySource: "runtimeHydrate" },
      });
    }

    // STEP 9: Return response (same shape as before for frontend compat)
    return res.status(200).json({
      message: "Verse Payload Acquired!",
      // The installed-client verdict: can THIS build render the persisted
      // recipe? Derived from the row's compiled manifest and the header the
      // client declared; a client that declared nothing is always supported.
      // Additive — every existing field is exactly as before.
      compatibility: compatibilityFor(req.installedClient, verseRow.compiled_payload),
      subAcc: projectMediaDeep(subAcc),
      verse: {
        ...entryProjection,
        capabilities: { ...entryProjection?.capabilities, ...roomCreationCapabilities(verseRow, userId) },
        owner_user_id: verseRow.owner_user_id ?? null,
        // Track A / A2c — display only; grants nothing inside the runtime.
        founding_at: foundingAtFor(verseRow),
        member_count: memberCount,
        governance: isPredefinedVerse ? null : normalizeVerseGovernance(verseRow.governance),
        rooms,
        // PHASE 11UX Phase 3 — truthful member rail data. May be [] when
        // membership lookup fails or the verse is predefined. Consumers
        // (memberListBlock) inject the owner self-row when absent so the
        // rail is never empty for the owner viewing their own verse.
        members: presenceMembers,
      },
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "verse.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

export async function getVersePosts(req, res) {
  const traceId = getTraceId(req, res);

  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const verseType = ctx?.verseType;
    const numericVerseId = ctx?.verseId ?? null;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    if (!numericVerseId || !verseType) {
      return res.json({ posts: [], message: "Missing verseId or verseType", traceId });
    }

    let subAcc;
    try {
      subAcc = await ensureSubaccount(ctx);
    } catch (err) {
      logError({
        traceId,
        where: "getVersePosts.fetchSubAccountUser",
        req,
        extra: { verseId: numericVerseId, verseType },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load subaccount");
    }

    if (!subAcc) {
      return res.json({ posts: [], message: "No subaccount for this verse!", traceId });
    }

    let posts;
    try {
      posts = await fetchSelfVerseFeedPool({ userId, viewerSubaccountId: subAcc.id, verseId: numericVerseId });
    } catch (err) {
      logError({
        traceId,
        where: "getVersePosts.getVersePostsForSubaccount",
        req,
        extra: { verseId: numericVerseId, verseType, verseSubaccountId: subAcc.id },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load verse posts");
    }

    // PS-SEC-API-071 sibling (corrects a0e2b791 §9.2): the pool RPCs (all_verse_posts_with_users_and_likes, _v2)
    // read no moderation state and, on the predefined path, no visibility. The reader rule applies; the viewer's
    // own posts get the owner projection (PS-FUNC-API-734).
    const visiblePosts = await filterPostsByPrivateAccess({
      posts: await readablePostItemsForViewer(posts, subAcc, { getId: pickPostIdFromPost }),
      viewerSubAcc: subAcc,
      verseType,
    });

    // The post pool does not go through the candidate feed, so it never saw the
    // sensitivity projection and it has never seen an age check. These rows
    // carry their own `metadata`, so classifying them costs no extra query.
    const { items: permittedPosts } = await applyContentAccess(
      visiblePosts.map(projectVersePostForResponse), req,
      { metadataOf: (post) => post?.metadata ?? null },
    );

    return res.json({
      posts: permittedPosts,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "getVersePosts.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

export async function resolveVerse(req, res) {
  privatePreviewCache(res);
  const traceId = getTraceId(req, res);

  try {
    const { verseName } = req.params;

    if (!verseName) {
      return res.status(400).json({ error: "Missing verseName", traceId });
    }

    try {
      const verseId = await verseModel.resolveVerseIdByName(verseName);
      const verse = await verseModel.fetchVerseById(verseId);
      const firstGeneration = await isFirstGenerationVerse(verse);
      const access = await versePreviewAccess({
        verse: firstGeneration ? { ...verse, visibility: "invite_only" } : verse,
        userId: req.user?.id,
        membership: firstGeneration
          ? (_verseId, userId) => hasExistingFirstGenerationAccess(verse, userId)
          : verseModel.fetchActiveMembership,
      });
      if (access === 'denied') return sendError(res, traceId, 404, "Verse not found");
      // Platform containment, class `direct_entry`: a quarantined Verse does
      // not resolve, so its URL does not open for anybody, member or owner.
      // A RESTRICTED Verse still resolves — a restriction stops Rora admitting
      // people, not the people already there.
      if (await refuseIfContained(res, verseId, {
        blockAt: blockStatesFor(ACCESS_CLASS.DIRECT_ENTRY),
      })) return undefined;
      // VERSE-B6 C6-ID.F2 (U11): the earliest authorized source of a created
      // Verse's official name and native font at cold entry, so the loading
      // screen never shows the slug. Same gate as the preview, whose payload
      // already carries both. Predefined Verses keep the client's fixed names
      // ("Aesthetic Verse"), so they carry none here.
      let identity = null;
      if (verse && verse.is_predefined !== true) {
        // W-07: loading metadata follows the same gates as name/font. An
        // absent/unknown recipe stays neutral; templates and names are not IDs.
        let recipeKey = null;
        try {
          const instance = await getActiveRecipeInstanceForVerse(verseId);
          if (["reader", "channel_hub", "showcase_wall"].includes(instance?.recipe_key)) {
            recipeKey = instance.recipe_key;
          }
        } catch (err) {
          // Optional presentation metadata must not break an authorized entry.
          logError({ traceId, where: "resolveVerse.recipeIdentity", req, err });
        }
        identity = {
          name: verseDisplayName(verse),
          nativeFontFamily: nativeFontFamilyOf(verse),
          recipeKey,
        };
      }
      return res.json({ verseId, ...(identity ? { identity } : {}), traceId });
    } catch (err) {
      logError({
        traceId,
        where: "resolveVerse.resolveVerseIdByName",
        req,
        extra: { verseName },
        err,
      });
      return res.status(404).json({ error: "Verse not found", traceId });
    }
  } catch (err) {
    logError({ traceId, where: "resolveVerse.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

/* WATCHLIST — SAFE STUB */
export async function getWatchlist(req, res) {
  const traceId = getTraceId(req, res);
  return res.status(501).json({
    ok: false,
    error: "Anime watchlist is not implemented in this build.",
    traceId,
  });
}

/* Legacy alias for DM thread list */
export async function getMessages(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    const subAcc = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const threadIds = await verseModel.getDmMemberThreadIds({ subAccId: subAcc.id });
    const threads = await verseModel.getDmThreadsByIds({
      threadIds,
      verseType,
      selfSubAccId: subAcc.id,
    });
    const normalized = threads.map(normalizeVerseDmThread).filter(Boolean);
    // 2.2.18 item 20: each other member's presence.
    await withDmMemberPresence(normalized, { viewerUserId: userId, selfSubAccId: subAcc.id }).catch(() => null);

    return res.json({
      threads: normalized,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "getMessages.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to get messages");
  }
}

export async function getAestheticTracker(req, res) {
  const traceId = getTraceId(req, res);

  try {
    await refreshAestheticsIfNeeded();

    const userId = req.user?.id;
    const verseType = normalizeVerseType(req.query?.verseType);
    const verseId = normalizeRuntimeVerseId(req.query?.verseId);
    const forceRefresh = String(req.query?.forceRefresh || "0").toLowerCase() === "1";
    const detail = String(req.query?.detail || "0").toLowerCase() === "1";
    const timezone = normalizeTrackerTimeZone(
      req.query?.timezone || req.headers?.["x-timezone"] || null,
      TRACKER_CONFIG?.v2?.time?.defaultTimeZone || "UTC"
    );

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const ensured = await ensureTrackerSnapshot({
      userId,
      verseType,
      verseId,
      traceId,
      forceRefresh,
      timezone,
    });

    if (!ensured?.subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const snapshot = ensured.snapshot || null;
    const details = detail
      ? await buildTrackerDetails({
          userId,
          subAcc: ensured.subAcc,
          verseType,
          snapshot,
          traceId,
          timezone,
          // 2.2.19: nothing suggested from the learned taste while learning is off.
          learningOff: ensured.source === "learning_off",
        })
      : null;

    trackerLog(traceId, "details_fetch", {
      userId,
      verseType,
      source: ensured.source,
      stale: !!ensured.stale,
      detailRequested: detail,
      status: snapshot?.status || "forming",
      primary: snapshot?.identity?.primaryAestheticId || null,
      confidence: snapshot?.identity?.confidence ?? null,
      evolutionStatus: snapshot?.signals?.evolutionStatus || null,
      timezone,
    });

    return res.json(projectMediaDeep({
      ok: true,
      traceId,
      source: ensured.source,
      stale: !!ensured.stale,
      tracker: {
        status: snapshot?.status || "forming",
        summary: trackerSummaryFromSnapshot(snapshot),
        snapshot,
        details,
      },
    }));
  } catch (err) {
    logError({ traceId, where: "getAestheticTracker.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to load tracker");
  }
}

export async function refreshAestheticTracker(req, res) {
  const traceId = getTraceId(req, res);

  try {
    await refreshAestheticsIfNeeded();

    const userId = req.user?.id;
    const verseType = normalizeVerseType(req.body?.verseType || req.query?.verseType);
    const verseId = normalizeRuntimeVerseId(req.body?.verseId || req.query?.verseId);
    const timezone = normalizeTrackerTimeZone(
      req.body?.timezone || req.query?.timezone || req.headers?.["x-timezone"] || null,
      TRACKER_CONFIG?.v2?.time?.defaultTimeZone || "UTC"
    );

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const fresh = await refreshAestheticTrackerSnapshot({
      userId,
      subAcc: null,
      verseType,
      verseId,
      traceId,
      reason: "manual_refresh_endpoint",
      force: true,
      timezone,
    });

    if (!fresh?.subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    trackerLog(traceId, "manual_refresh", {
      userId,
      verseType,
      status: fresh?.snapshot?.status || "forming",
      primary: fresh?.snapshot?.identity?.primaryAestheticId || null,
      confidence: fresh?.snapshot?.identity?.confidence ?? null,
      timezone,
    });

    return res.json(projectMediaDeep({
      ok: true,
      traceId,
      source: fresh?.source || "fresh",
      tracker: {
        status: fresh?.snapshot?.status || "forming",
        summary: trackerSummaryFromSnapshot(fresh?.snapshot || null),
        snapshot: fresh?.snapshot || null,
      },
      subAcc: subaccountWithTracker(fresh?.subAcc, fresh?.snapshot) || null,
    }));
  } catch (err) {
    logError({ traceId, where: "refreshAestheticTracker.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to refresh tracker");
  }
}

/* Deprecated: aesthetic chatrooms were replaced by tracker-driven global chat routing. */
export async function setAestheticChatrooms(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    trackerLog(traceId, "deprecated_chatrooms_endpoint", {
      endpoint: "setAestheticChatrooms",
      userId,
    });

    return res.status(409).json({
      ...AESTHETIC_ROOM_REFUSAL,
      ok: false,
      deprecated: true,
      traceId,
      message: "Aesthetic chatrooms have been replaced by tracker-driven global chat.",
      subAcc: subAcc || null,
    });
  } catch (err) {
    logError({ traceId, where: "setAestheticChatrooms.deprecated", req, err });
    return sendError(res, traceId, 500, "Failed to process request");
  }
}

export async function addAestheticChatroom(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    trackerLog(traceId, "deprecated_chatrooms_endpoint", {
      endpoint: "addAestheticChatroom",
      userId,
    });

    return res.status(409).json({
      ...AESTHETIC_ROOM_REFUSAL,
      ok: false,
      deprecated: true,
      traceId,
      message: "Aesthetic chatrooms have been replaced by tracker-driven global chat.",
      subAcc: subAcc || null,
    });
  } catch (err) {
    logError({ traceId, where: "addAestheticChatroom.deprecated", req, err });
    return sendError(res, traceId, 500, "Failed to process request");
  }
}

export async function removeAestheticChatroom(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    trackerLog(traceId, "deprecated_chatrooms_endpoint", {
      endpoint: "removeAestheticChatroom",
      userId,
    });

    return res.status(410).json({
      ok: false,
      deprecated: true,
      traceId,
      message: "Aesthetic chatrooms have been replaced by tracker-driven global chat.",
      subAcc: subAcc || null,
    });
  } catch (err) {
    logError({ traceId, where: "removeAestheticChatroom.deprecated", req, err });
    return sendError(res, traceId, 500, "Failed to process request");
  }
}

/**
 * GET /verses/dm/threads?verseType=aesthetics
 * Returns true thread list from tables (cache optional)
 */
export async function getDmThreads(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const subAcc = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const threadIds = await verseModel.getDmMemberThreadIds({ subAccId: subAcc.id });
    const threads = await verseModel.getDmThreadsByIds({
      threadIds,
      verseType,
      selfSubAccId: subAcc.id,
    });
    const normalizedThreads = threads.map(normalizeVerseDmThread).filter(Boolean);

    // best-effort cache refresh
    await tryUpdateDmCacheForUser({ subAccId: subAcc.id, verseType, threads: normalizedThreads });
    // 2.2.18 item 20: each other member's presence (after the cache write, which keeps no presence).
    await withDmMemberPresence(normalizedThreads, { viewerUserId: userId, selfSubAccId: subAcc.id }).catch(() => null);

    return res.json({ threads: normalizedThreads, subAccId: subAcc.id });
  } catch (err) {
    logger.error({ err, context: 'getDmThreads' }, 'Failed to load DM threads');
    return res.status(500).json({ error: "Failed to load threads" });
  }
}

/**
 * POST /verses/dm/thread
 * body: { verseType, participantSubAccIds: [..], title?, isGroup? }
 */
export async function createDmThread(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const {
      verseType: rawVerseType,
      verseId: rawVerseId,
      participantSubAccIds,
      title,
      isGroup,
    } = req.body;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(rawVerseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const me = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const members = uniqBigints([me.id, ...(participantSubAccIds || [])]);
    if (members.length < 2 && !isGroup) {
      return res.status(400).json({ error: "DM requires at least 1 other participant" });
    }

    await assertContactPersonas(userId, members);
    await assertDirectMessagePersonas(userId, members);

    // Idempotent direct DM: if a 1:1 thread already exists, reuse it.
    if (!isGroup && members.length === 2) {
      const otherSubAccId = members.find((id) => String(id) !== String(me.id)) || null;
      if (otherSubAccId != null) {
        const existingThreadId = await verseModel.findDirectDmThreadIdBetweenRpc({
          verseType,
          meSubAccId: me.id,
          targetSubAccId: otherSubAccId,
        });

        if (existingThreadId) {
          const existingThreads = await verseModel.getDmThreadsByIds({
            threadIds: [existingThreadId],
            verseType,
            selfSubAccId: me.id,
          });
          const existingThread = existingThreads?.[0] || { id: existingThreadId };
          return res.json({ thread: normalizeVerseDmThread(existingThread), existed: true });
        }
      }
    }

    const meFollowing = Array.isArray(me.acc_settings?.following)
      ? me.acc_settings.following.map(String)
      : [];

    // Enforce allowDMs for all non-self participants
    for (const subAccId of members) {
      if (String(subAccId) === String(me.id)) continue;

      const target = await fetchRuntimeTargetSubAccount({
        subAccId,
        verseType,
        verseId: numericVerseId,
      });
      if (!target) return res.status(404).json({ error: "Participant not found" });

      // Release 2.2.17 (owner item 7): the recipient's saved choice. A predefined Verse keeps it in verse_user_settings,
      // which the legacy nested blob read here missed (a saved "no one" still let a new thread open); the send path
      // already read the canonical settings.
      const targetSettings = await verseModel.getVerseSettingsForSubAccId({ subAccId: target.id, verseType })
        || verseModel.extractVerseSettingsFromSubAccRow(target);
      const allowDMs = getAtPath(targetSettings, "privacy.allowDMs") || "followers";

      const isFollowing = meFollowing.includes(String(target.id));
      const ok = canDmTarget({
        allowDMs,
        isSelf: false,
        isFollowing,
        verseType,
      });

      if (!ok) {
        return res.status(403).json({
          error:
            allowDMs === "no_one"
              ? "This user is not accepting DMs"
              : "This user only accepts DMs from followers",
        });
      }
    }

    const thread = await verseModel.createDmThreadRow({
      verseType,
      isGroup: !!isGroup,
      title: title || null,
      createdBySubAccId: me.id,
    });

    await verseModel.addDmMembers({ threadId: thread.id, subAccIds: members });

    // cache refresh for creator (best-effort)
    const myThreadIds = await verseModel.getDmMemberThreadIds({ subAccId: me.id });
    const myThreads = await verseModel.getDmThreadsByIds({ threadIds: myThreadIds, verseType, selfSubAccId: me.id });
    await tryUpdateDmCacheForUser({ subAccId: me.id, verseType, threads: myThreads });

    return res.json({ thread: normalizeVerseDmThread(thread) });
  } catch (err) {
    if (["blocked_contact", "contact_authority_unavailable", "dm_policy_blocked"].includes(err?.code)) return res.status(err.status || 403).json({error:"Contact is unavailable",code:err.code});
    logger.error({ err, context: 'createDmThread' }, 'Failed to create DM thread');
    return res.status(500).json({ error: "Failed to create thread" });
  }
}

/**
 * GET /verses/dm/messages?verseType=aesthetics&threadId=...&limit=50&before=ISO
 */
export async function getDmMessages(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const { threadId, limit, before } = req.query;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!threadId) return res.status(400).json({ error: "Missing threadId" });

    const subAcc = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const isMember = await verseModel.isSubAccMemberOfThread({
      threadId,
      subAccId: subAcc.id,
    });

    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });

    const messages = await verseModel.getDmMessages({
      threadId,
      limit: Math.min(Number(limit || 50), 100),
      before: before || null,
    });
    const thread = await verseModel.getDmThreadById({
      threadId,
      verseType,
      selfSubAccId: subAcc.id,
    });

    // return oldest->newest for UI
    const filtered = await filterVerseDmMessages(messages.slice().reverse(), userId);
    const normalizedThread = normalizeVerseDmThread(thread);
    // 2.2.18 item 20: an open chat's read carries the other members' presence too.
    if (normalizedThread) await withDmMemberPresence([normalizedThread], { viewerUserId: userId, selfSubAccId: subAcc.id }).catch(() => null);
    return res.json({
      messages: filtered.map(projectVerseMessageForResponse),
      thread: normalizedThread,
    });
  } catch (err) {
    logger.error({ err, context: 'getDmMessages' }, 'Failed to load DM messages');
    return res.status(500).json({ error: "Failed to load messages" });
  }
}

/**
 * POST /verses/dm/message
 * body: { verseType, threadId, content?, mediaUrl?, mediaType?, replyToMessageId? }
 *
 * Media is admitted privately (contract §3.3): every file is staged, the row
 * is inserted with `media_admission`, and the DB trigger holds it in the same
 * transaction. While held there is no doorbell, thread preview or activity
 * row for recipients; the release outbox performs them exactly once
 * (verseArch/services/mediaReleaseEffects.js). A client-supplied `mediaUrl`
 * is unverified external media and is refused.
 */
export async function sendDmMessage(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const {
      verseType: rawVerseType,
      verseId: rawVerseId,
      threadId: rawThreadId,
      content,
      mediaUrl: rawMediaUrl,
      mediaType: rawMediaType,
      replyToMessageId: rawReplyToMessageId,
    } = req.body || {};
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(rawVerseId);
    const threadId = String(rawThreadId || "").trim();
    const replyToMessageId = String(rawReplyToMessageId || "").trim() || null;
    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    void rawMediaType;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!threadId) return res.status(400).json({ error: "Missing threadId" });
    // A URL string is not admitted media: nothing staged it, nothing screened
    // it, and the byte authority cannot bind it to an object (contract §1).
    if (String(rawMediaUrl || "").trim()) {
      return sendVerseMediaError(res, mediaError("external_media_unverified"));
    }
    let admissionModeForSend = null;
    if (uploadedFiles.length) {
      try {
        admissionModeForSend = await assertVerseMediaAdmissionReady({ surface: VERSE_ADMISSION_SURFACES.VERSE_DM });
      } catch (paused) {
        return sendVerseMediaError(res, paused);
      }
    }

    const subAcc = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const isMember = await verseModel.isSubAccMemberOfThread({
      threadId,
      subAccId: subAcc.id,
    });

    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });

    // Re-check privacy.allowDMs for all other members (setting may have changed since thread creation)
    const meFollowing = Array.isArray(subAcc.acc_settings?.following)
      ? subAcc.acc_settings.following.map(String)
      : [];

    const memberIds = await verseModel.getDmThreadMemberSubAccIds({ threadId });
    if (memberIds.length <= 2) { await assertContactPersonas(userId, memberIds); await assertDirectMessagePersonas(userId, memberIds); }
    for (const recipientId of memberIds) {
      if (String(recipientId) === String(subAcc.id)) continue;

      const recipientSettings = await verseModel.getVerseSettingsForSubAccId({
        subAccId: recipientId,
        verseType,
      });

      const allowDMs = getAtPath(recipientSettings || {}, "privacy.allowDMs") || "followers";
      const isFollowing = meFollowing.includes(String(recipientId));
      const isSelf = false;

      if (!canDmTarget({ allowDMs, isSelf, isFollowing, verseType })) {
        return res.status(403).json({
          error: allowDMs === "no_one"
            ? "A participant is no longer accepting DMs"
            : "A participant only accepts DMs from followers",
        });
      }
    }

    const trimmed = typeof content === "string" ? content.trim() : "";
    const hasText = !!trimmed;
    const folder = `verse/${verseType}/dm/${threadId}`;
    const staged = [];
    // Every file is admitted (multer caps the array at CHAT_ATTACHMENT_LIMITS);
    // files beyond the first are no longer parsed and silently dropped.
    for (const file of uploadedFiles) {
      let uploaded;
      try {
        uploaded = await uploadChatAttachmentWithFallback({ req, file, folder });
      } catch (uploadErr) {
        if (sendVerseMediaError(res, uploadErr)) return;
        throw uploadErr;
      }
      staged.push({ file, uploaded });
    }
    const attachments = staged.map(({ file, uploaded }) => ({
      type: attachmentKindForClass(uploaded?.mediaClass, uploaded?.mime || file?.mimetype),
      url: uploaded?.publicUrl || null,
      name: file?.originalname || null,
      size: uploaded?.bytes ?? file?.size ?? null,
      mime: uploaded?.mime || file?.mimetype || null,
    }));
    const primary = staged[0]?.uploaded || null;
    const finalMediaUrl = primary?.publicUrl || null;
    const finalMediaType = primary ? normalizeStoredChatMediaType(primary.mediaType || staged[0].file?.mimetype) : null;
    const hasMedia = !!finalMediaUrl;

    if (!hasText && !hasMedia) {
      return res.status(400).json({ error: "Message must include content or media" });
    }
    const storedContent = hasText ? trimmed : (hasMedia ? "[attachment]" : null);
    const admissionObjects = staged.map(({ uploaded }) => uploaded?.admissionObject);
    const mediaAdmission = hasMedia
      ? buildVerseMessageAdmission({
        objects: admissionObjects,
        mode: admissionModeForSend || admissionMode(),
        policyVersionId: await activePolicyVersionId(),
        surface: VERSE_ADMISSION_SURFACES.VERSE_DM,
      })
      : null;
    // Every media submission is written held; the database decides the rest.
    const held = Boolean(mediaAdmission);

    let msg;
    try {
      msg = await verseModel.insertDmMessage({
        threadId,
        senderSubAccId: subAcc.id,
        content: storedContent,
        mediaUrl: finalMediaUrl,
        mediaType: finalMediaType,
        mediaStorageProvider: primary?.storageProvider || null,
        mediaStorageBucket: primary?.storageBucket || null,
        mediaStorageObjectKey: primary?.storageObjectKey || null,
        replyToMessageId,
        attachments: attachments.length > 1 ? attachments : null,
        mediaAdmission,
      });
    } catch (insertErr) {
      // A database answer means nothing committed; no answer means the insert
      // may have committed, and the client reconciles before retrying.
      const commit = classifyCommitError(insertErr);
      if (hasMedia && commit.typed && sendVerseMediaError(res, commit.typed)) return;
      throw insertErr;
    }
    if (held) {
      logAdmission({ surface: "verse_dm", objects: admissionObjects, outcome: "admitted", held: true });
      requestMediaWorkerDispatch();
      noteMediaAdmissionPending();
    }

    // ── Write-time moderation for verse DM ──
    moderateVerseDm({
      ...msg,
      sender_id: userId,
      sender_subaccount_id: subAcc.id,
      content: storedContent,
      thread_id: threadId,
      attachments: attachments.length ? attachments : msg?.attachments,
      media_admission: msg?.media_admission || mediaAdmission,
    }, verseType).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

    // Auto-mark sender as read using DB server time (avoids clock skew)
    await supabase.rpc("mark_dm_thread_read", {
      p_thread_id: threadId,
      p_subaccount_id: subAcc.id,
    });
    // 2.2.18 item 20: a send is the sender persona's activity (best-effort, never fails the send).
    void noteVersePersonaActivity(subAcc.id);

    // A held submission produces no recipient effect: no thread preview, no
    // activity row, no doorbell. Release performs them once.
    if (held) {
      return res.json({ message: withInsertedAdmissionView(projectVerseMessageForResponse(msg), msg, mediaAdmission) });
    }

    // denormalize thread sidebar fields
    const preview = hasText ? trimmed.slice(0, 280) : "[media]";
    await verseModel.touchDmThread({
      threadId,
      lastMessageText: preview,
      lastSenderSubAccId: subAcc.id,
    });

    // notify recipients (gated by notifications.dms setting)
    try {
      const memberIds = await verseModel.getDmThreadMemberSubAccIds({ threadId });
      const actor = subAccToActor(subAcc);

      for (const recipientId of memberIds) {
        if (String(recipientId) === String(subAcc.id)) continue; // skip sender

        const okNotify = await shouldNotify(Number(recipientId), verseType, "dms");
        if (!okNotify) continue;

        await activityGuardedWrite(
          getTraceId(req, res),
          "sendDmMessage.activity",
          { verseType, recipientSubAccId: Number(recipientId), actorSubAccId: subAcc.id, objectId: threadId },
          async () =>
            verseModel.upsertDmMessageActivity({
              verseType,
              recipientSubAccId: Number(recipientId),
              actorSubAccId: subAcc.id,
              threadId,
              messagePreview: preview.slice(0, 120),
              actor,
              intent: { type: "OPEN_DM_THREAD", payload: { threadId, label: actor.name || "DM" } },
              dedupeKey: `${verseType}:dm:${threadId}:${subAcc.id}`,
            })
        );
      }
    } catch (e) {
      // notification failure should not block message delivery
      logger.error({ err: e, context: 'sendDmMessage.activity' }, 'DM activity write failed');
    }

    // 2.2.18 item 17: the doorbells a released Verse DM already rings (roraArch/services/mediaReleaseDrainer.js
    // releaseVerseDmMessage): the thread's (an open Look Into view re-reads it) and the recipients' Messages signal
    // (`messages.unread`; the Aesthetic shell and Main's badge re-read their counts). A Verse DM thread is the
    // `look_into` rail (dm_threads), the source the signal table accepts. Best-effort, after delivery.
    emitLookIntoThreadChanged({ threadId });
    messageSignalModel
      .lookIntoRecipients(threadId, subAcc.id)
      .then((recipientUserIds) => messageSignalModel.signalUnread({
        recipientUserIds,
        source: messageSignalModel.SIGNAL_SOURCES.LOOK_INTO,
        threadId,
      }))
      .catch((err) => logger.error({ err, context: "sendDmMessage.signal", threadId }, "Unread signal fan-out failed"));

    return res.json({ message: projectVerseMessageForResponse(msg) });
  } catch (err) {
    if (["blocked_contact","contact_authority_unavailable","dm_policy_blocked"].includes(err?.code)) return res.status(err.status||403).json({error:"Contact is unavailable",code:err.code});
    logger.error({ err, context: 'sendDmMessage' }, 'Failed to send DM message');
    return res.status(500).json({ error: "Failed to send message", detail: err?.message || null });
  }
}

function sendMessageMutationOutcome(res, semantic) {
  const outcome = String(semantic?.outcome || "");
  if (outcome === "accepted") return null;
  if (outcome === "not_found") {
    return res.status(404).json({ error: "Message not found", code: "MESSAGE_NOT_FOUND" });
  }
  if (outcome === "not_text") {
    return res.status(409).json({
      error: "Attachments and GIFs can be deleted, but only text messages can be edited.",
      code: "MESSAGE_EDIT_TEXT_ONLY",
    });
  }
  if (outcome === "invalid_content") {
    return res.status(400).json({ error: "Invalid message content", code: "MESSAGE_CONTENT_INVALID" });
  }
  return res.status(400).json({ error: "Invalid message mutation", code: "MESSAGE_MUTATION_INVALID" });
}

async function mutateDmMessage(req, res, operation) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);
    const threadId = String(req.body?.threadId || "").trim();
    const messageId = String(req.params?.messageId || "").trim();
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType || !threadId || !isUuidLike(messageId)) {
      return res.status(400).json({ error: "Invalid message target", code: "MESSAGE_TARGET_INVALID" });
    }

    const subAcc = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!subAcc) return res.status(404).json({ error: "Message not found", code: "MESSAGE_NOT_FOUND" });
    const [isMember, existing] = await Promise.all([
      verseModel.isSubAccMemberOfThread({ threadId, subAccId: subAcc.id }),
      verseModel.getDmMessageForMutation({ messageId, threadId }),
    ]);
    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });
    if (!existing || String(existing.sender_subaccount_id) !== String(subAcc.id)) {
      return res.status(404).json({ error: "Message not found", code: "MESSAGE_NOT_FOUND" });
    }
    // REFINEMENT List 01 S4 (L1): a picker GIF message is deleted, never edited, as before. The database's
    // rule reads attachments and media_url; the GIPHY reference (provider_gif) is checked here.
    if (operation === "edit" && providerGifReference(existing.provider_gif)) {
      return sendMessageMutationOutcome(res, { outcome: "not_text" });
    }

    const semantic = await verseModel.mutateOwnedDmMessage({
      messageId,
      senderSubAccId: subAcc.id,
      operation,
      content: operation === "edit" ? req.body?.content : null,
    });
    const failure = sendMessageMutationOutcome(res, semantic);
    if (failure) return failure;
    const message = semantic?.result || null;

    if (operation === "edit" && message) {
      moderateVerseDm({
        ...message,
        sender_id: userId,
        sender_subaccount_id: subAcc.id,
        thread_id: threadId,
      }, verseType).catch((err) => logger.error({ err, context: "editDmMessage.moderation" }, "DM edit moderation hook failed"));
    }
    if (operation === "delete") {
      await cleanupStoredChatMedia(existing, `verse/${verseType}/dm/${threadId}/`);
    }
    if (numericVerseId) {
      observeContentChange({
        verseId: numericVerseId,
        contentKind: CONTENT_KIND.MESSAGE,
        contentId: messageId,
        change: operation === "edit" ? CONTENT_CHANGE.UPDATED : CONTENT_CHANGE.REMOVED,
        actorUserId: userId,
        actorSubaccountId: subAcc.id,
        hasMedia: Boolean(existing.media_url),
      });
      await recordVerseAuditEvent({
        verseId: numericVerseId,
        actorUserId: userId,
        eventType: `message.${operation === "edit" ? "edited" : "deleted"}`,
        entityType: "verse_dm_message",
        entityId: messageId,
        summary: `DM message ${operation === "edit" ? "edited" : "deleted"} by its sender`,
        metadata: { thread_id: threadId, sender_subaccount_id: subAcc.id },
      });
    }

    return operation === "delete"
      ? res.json({ ok: true, deleted: true, messageId })
      : res.json({ ok: true, message: projectVerseMessageForResponse(message) });
  } catch (err) {
    if (["blocked_contact", "contact_authority_unavailable", "dm_policy_blocked"].includes(err?.code)) return res.status(err.status || 403).json({error:"Contact is unavailable",code:err.code});
    logger.error({ err, operation, context: "mutateDmMessage" }, "Failed to mutate DM message");
    return res.status(500).json({ error: `Failed to ${operation} message` });
  }
}

export async function editDmMessage(req, res) {
  return mutateDmMessage(req, res, "edit");
}

export async function deleteDmMessage(req, res) {
  return mutateDmMessage(req, res, "delete");
}

/**
 * POST /verses/dm/read
 * Mark a verse DM thread as read for the user's subaccount.
 * Body: { verseType, threadId }
 */
/**
 * Release 2.2.18 (owner item 20): POST /verses/presence/heartbeat { verseType, verseId, state: "active" | "idle" }.
 * Records the viewer's persona in this Verse as seen now, in that state (services/versePresence.js). Answers
 * { ok, recorded }: `recorded` is false while the presence table is not there yet (nothing else changes).
 */
export async function heartbeatVersePresence(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);
    const state = String(req.body?.state || "");
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (state !== "active" && state !== "idle") return res.status(400).json({ error: "state must be active or idle" });
    const subAcc = ctx ? await ensureSubaccount(ctx) : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });
    const recorded = await recordVersePersonaHeartbeat({ subAccId: subAcc.id, state });
    return res.json({ ok: true, recorded });
  } catch (err) {
    logger.warn({ err, context: "heartbeatVersePresence" }, "Persona heartbeat failed");
    return res.status(503).json({ error: "Presence is unavailable right now" });
  }
}

export async function markDmThreadRead(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.session?.user?.id ?? req.user?.id;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const { verseType: rawVerseType, verseId: rawVerseId, threadId } = req.body;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(rawVerseId);
    if (!verseType || !threadId) {
      return res.status(400).json({ error: "verseType and threadId are required" });
    }

    const subAcc = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!subAcc) return res.status(403).json({ error: "No active subaccount for this verse" });

    // Verify membership
    const isMember = await verseModel.isSubAccMemberOfThread({
      threadId: threadId,
      subAccId: subAcc.id,
    });
    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });

    // Update last_read_at using DB server time (avoids clock skew)
    const { data: rpcResult, error: rpcErr } = await supabase.rpc("mark_dm_thread_read", {
      p_thread_id: threadId,
      p_subaccount_id: subAcc.id,
    });

    if (rpcErr) throw rpcErr;

    // 2.2.18 item 17: reading the thread reads its dm_message activity rows, and clears this person's Messages
    // signal for it (as Look Into's read does). Both best-effort: the read itself is already recorded.
    try {
      await verseModel.markDmThreadActivitiesRead({ verseType, recipientSubAccId: subAcc.id, threadId });
    } catch (activityErr) {
      logger.warn({ err: activityErr, context: "markDmThreadRead.activity" }, "DM activity rows were not marked read");
    }
    messageSignalModel.clearUnreadSignals({
      userId: Number(subAcc.user_id || userId),
      source: messageSignalModel.SIGNAL_SOURCES.LOOK_INTO,
      threadId,
    }).catch((signalErr) => logger.warn({ err: signalErr, context: "markDmThreadRead.signal" }, "Unread signal clear failed"));

    return res.json({ ok: true, lastReadAt: rpcResult });
  } catch (err) {
    logger.error({ err, context: 'markDmThreadRead' }, 'Failed to mark DM thread as read');
    return res.status(500).json({ error: "Failed to mark thread as read" });
  }
}

export async function deleteDmThread(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const { verseType: rawVerseType, verseId: rawVerseId, threadId } = req.body || {};
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(rawVerseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType || !threadId) {
      return res.status(400).json({ error: "verseType and threadId are required" });
    }

    const me = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const thread = await verseModel.getDmThreadById({
      threadId,
      verseType,
      selfSubAccId: me.id,
    });
    if (!thread) return res.status(404).json({ error: "Thread not found" });

    const isMember = await verseModel.isSubAccMemberOfThread({
      threadId,
      subAccId: me.id,
    });
    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });

    const memberIds = (thread.members || []).map((member) => member.id);

    if (!thread.isGroup) {
      await verseModel.hardDeleteDmThread({ threadId });
      await refreshDmCachesForSubAccIds({ verseType, subAccIds: memberIds });
      return res.json({ ok: true, deleted: "thread" });
    }

    if (String(thread.createdBySubaccountId || "") === String(me.id)) {
      await verseModel.hardDeleteDmThread({ threadId });
      await refreshDmCachesForSubAccIds({ verseType, subAccIds: memberIds });
      return res.json({ ok: true, deleted: "group" });
    }

    await verseModel.removeDmMembers({ threadId, subAccIds: [me.id] });
    await refreshDmCachesForSubAccIds({ verseType, subAccIds: memberIds });
    return res.json({ ok: true, deleted: "membership" });
  } catch (err) {
    logger.error({ err, context: "deleteDmThread" }, "Failed to delete DM thread");
    return res.status(500).json({ error: "Failed to delete thread" });
  }
}

export async function addDmGroupMembers(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const {
      verseType: rawVerseType,
      verseId: rawVerseId,
      threadId,
      participantSubAccIds,
    } = req.body || {};
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(rawVerseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType || !threadId) {
      return res.status(400).json({ error: "verseType and threadId are required" });
    }

    const me = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const thread = await verseModel.getDmThreadById({
      threadId,
      verseType,
      selfSubAccId: me.id,
    });
    if (!thread) return res.status(404).json({ error: "Thread not found" });
    if (!thread.isGroup) return res.status(400).json({ error: "Thread is not a group" });
    if (String(thread.createdBySubaccountId || "") !== String(me.id)) {
      return res.status(403).json({ error: "Only the group author can add members" });
    }

    const existingIds = new Set((thread.members || []).map((member) => String(member.id)));
    const candidateIds = uniqBigints(participantSubAccIds || []).filter(
      (id) => String(id) !== String(me.id) && !existingIds.has(String(id))
    );
    if (!candidateIds.length) {
      return res.status(400).json({ error: "No new members selected" });
    }

    const meFollowing = Array.isArray(me.acc_settings?.following)
      ? me.acc_settings.following.map(String)
      : [];

    for (const subAccId of candidateIds) {
      const target = await fetchRuntimeTargetSubAccount({
        subAccId,
        verseType,
        verseId: numericVerseId,
      });
      if (!target) return res.status(404).json({ error: "Participant not found" });

      const targetSettings = verseModel.extractVerseSettingsFromSubAccRow(target);
      const allowDMs = getAtPath(targetSettings, "privacy.allowDMs") || "followers";
      const isFollowing = meFollowing.includes(String(target.id));
      if (!canDmTarget({ allowDMs, isSelf: false, isFollowing, verseType })) {
        return res.status(403).json({
          error:
            allowDMs === "no_one"
              ? "This user is not accepting DMs"
              : "This user only accepts DMs from followers",
        });
      }
    }

    await verseModel.addDmMembers({ threadId, subAccIds: candidateIds });
    await refreshDmCachesForSubAccIds({
      verseType,
      subAccIds: [...existingIds].map(Number).filter((id) => Number.isFinite(id)).concat(candidateIds),
    });

    const nextThread = await verseModel.getDmThreadById({
      threadId,
      verseType,
      selfSubAccId: me.id,
    });

    return res.json({ ok: true, thread: normalizeVerseDmThread(nextThread) });
  } catch (err) {
    logger.error({ err, context: "addDmGroupMembers" }, "Failed to add DM group members");
    return res.status(500).json({ error: "Failed to add group members" });
  }
}

export async function removeDmGroupMembers(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const {
      verseType: rawVerseType,
      verseId: rawVerseId,
      threadId,
      participantSubAccIds,
    } = req.body || {};
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(rawVerseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType || !threadId) {
      return res.status(400).json({ error: "verseType and threadId are required" });
    }

    const me = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const thread = await verseModel.getDmThreadById({
      threadId,
      verseType,
      selfSubAccId: me.id,
    });
    if (!thread) return res.status(404).json({ error: "Thread not found" });
    if (!thread.isGroup) return res.status(400).json({ error: "Thread is not a group" });
    if (String(thread.createdBySubaccountId || "") !== String(me.id)) {
      return res.status(403).json({ error: "Only the group author can remove members" });
    }

    const removeIds = uniqBigints(participantSubAccIds || []).filter(
      (id) => String(id) !== String(me.id)
    );
    if (!removeIds.length) {
      return res.status(400).json({ error: "No members selected" });
    }

    await verseModel.removeDmMembers({ threadId, subAccIds: removeIds });
    await refreshDmCachesForSubAccIds({
      verseType,
      subAccIds: (thread.members || []).map((member) => member.id),
    });

    const nextThread = await verseModel.getDmThreadById({
      threadId,
      verseType,
      selfSubAccId: me.id,
    });

    return res.json({ ok: true, thread: normalizeVerseDmThread(nextThread) });
  } catch (err) {
    logger.error({ err, context: "removeDmGroupMembers" }, "Failed to remove DM group members");
    return res.status(500).json({ error: "Failed to remove group members" });
  }
}

export async function leaveDmGroup(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const { verseType: rawVerseType, verseId: rawVerseId, threadId } = req.body || {};
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(rawVerseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType || !threadId) {
      return res.status(400).json({ error: "verseType and threadId are required" });
    }

    const me = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const thread = await verseModel.getDmThreadById({
      threadId,
      verseType,
      selfSubAccId: me.id,
    });
    if (!thread) return res.status(404).json({ error: "Thread not found" });
    if (!thread.isGroup) return res.status(400).json({ error: "Thread is not a group" });
    if (String(thread.createdBySubaccountId || "") === String(me.id)) {
      return res.status(403).json({ error: "Group authors must delete the group instead" });
    }

    await verseModel.removeDmMembers({ threadId, subAccIds: [me.id] });
    await refreshDmCachesForSubAccIds({
      verseType,
      subAccIds: (thread.members || []).map((member) => member.id),
    });

    return res.json({ ok: true });
  } catch (err) {
    logger.error({ err, context: "leaveDmGroup" }, "Failed to leave DM group");
    return res.status(500).json({ error: "Failed to leave group" });
  }
}

export async function searchVerseUsers(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);
    const { q, limit } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const query = String(q || "").trim();
    if (query.length < 1) return res.json({ users: [] });

    const cappedLimit = Math.min(Number(limit || 8), 20);
    let users = [];

    if (isSelfVerseInstance(verseType, numericVerseId)) {
      const scopedSubs = await listRuntimeScopedSubAccounts({
        verseType,
        verseId: numericVerseId,
      });
      users = scopedSubs
        .filter((sub) => Number(sub?.user_id) !== Number(userId))
        .filter((sub) => matchesSubAccountSearchQuery(sub, query))
        .sort((a, b) => {
          const aProfile = safeJson(a?.profiledata) || {};
          const bProfile = safeJson(b?.profiledata) || {};
          const aName = String(aProfile?.displayName || aProfile?.name || aProfile?.username || "").toLowerCase();
          const bName = String(bProfile?.displayName || bProfile?.name || bProfile?.username || "").toLowerCase();
          return aName.localeCompare(bName);
        })
        .slice(0, cappedLimit);
    } else {
      users = await verseModel.searchSubAccounts({
        verseType,
        query,
        limit: cappedLimit,
        excludeUserId: userId,
      });
    }

    // output sanitization
    const safe = (users || []).map((u) => ({
      id: u.id,
      versetype: u.versetype,
      profiledata: u.profiledata || {},
      followers_count: u.acc_settings?.followers_count ?? 0,
      following_count: u.acc_settings?.following_count ?? 0,
    }));

    return res.json({ users: projectMediaDeep(safe) });
  } catch (err) {
    logger.error({ err, context: 'searchVerseUsers' }, 'Failed to search verse users');
    return res.status(500).json({ error: "Failed to search users" });
  }
}

export async function getVerseUserProfile(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const { subAccId } = req.params;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!subAccId) return res.status(400).json({ error: "Missing subAccId" });

    const me = ctx ? await ensureSubaccount(ctx) : await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const target = await fetchRuntimeTargetSubAccount({
      subAccId,
      verseType,
      verseId: numericVerseId,
    });
    if (!target) return res.status(404).json({ error: "User not found" });

    const targetSettings = await verseModel.getVerseSettingsForSubAccId({
      subAccId: target.id,
      verseType,
    });

    const profileVisibility =
      getAtPath(targetSettings || {}, "privacy.profileVisibility") || "everyone";

    const access = buildPrivateAccessState({
      viewerSubAcc: me,
      targetSubAcc: target,
      targetSettings,
    });

    const canViewByVisibility = canViewCanvas({
      visibility: profileVisibility,
      isSelf: access.isSelf,
      isFollowing: access.viewerFollowsTarget,
    });
    const canView = access.canViewPrivateContent && canViewByVisibility;

    // When restricted: strip all personal content, not just canvas fields
    const targetProfileBase = isObj(target.profiledata) ? target.profiledata : {};
    const rawProfileSettings = isObj(getAtPath(targetSettings || {}, "profile"))
      ? { ...getAtPath(targetSettings || {}, "profile") }
      : {};
    // Ignore empty media placeholders from settings defaults so existing
    // subaccount profile media does not get masked on read.
    for (const mediaKey of ["banner", "pfp"]) {
      const mediaValue = rawProfileSettings?.[mediaKey];
      const isBlankString = typeof mediaValue === "string" && mediaValue.trim() === "";
      if (mediaValue == null || isBlankString) {
        delete rawProfileSettings[mediaKey];
      }
    }
    const profileSettingsPatch = normalizeProfileSettingsPatch(
      profileSettingsForRead(rawProfileSettings, targetProfileBase),
      targetProfileBase
    );
    const targetProfileMerged = normalizePublicProfileMedia({
      ...targetProfileBase,
      ...profileSettingsPatch,
    });

    const safeProfiledata = canView
      ? targetProfileMerged
      : normalizePublicProfileMedia(stripProfileContent(targetProfileMerged));


    const dmThreadId = await verseModel.findDirectDmThreadIdBetweenRpc({
      verseType,
      meSubAccId: me.id,
      targetSubAccId: target.id,
    });

    const { data: accountRow, error: accountErr } = await supabase
      .from("rora")
      .select("is_backer, backer_badge_tier, backer_badge_granted_at, backer_badge_source")
      .eq("id", target.user_id)
      .maybeSingle();

    if (accountErr) throw accountErr;

    const badgeState = deriveBackerBadgeDisplayState({
      entitlement: normalizeBackerBadgeEntitlement(accountRow || {}),
      showBackerBadge: target.show_backer_badge !== false,
    });

    // Authoritative post total (DB COUNT) for the profile "Posts" stat. PS-SEC-API-071 sibling: another viewer's
    // count is the number of posts they may read (the persona list's own total), never the raw COUNT, which
    // counted Only-me, held and removed posts.
    let postsCount = 0;
    try {
      postsCount = isOwnPersona(me, target)
        ? await verseModel.countSubAccountPosts({
          verseType,
          subAccId: target.id,
        })
        : await readablePersonaPostRows({ viewerSubAcc: me, targetSubAcc: target, verseType, accountPrivacy: false })
          .then(({ visible, capped }) => (capped ? PERSONA_POST_SCAN_CAP : visible.length));
    } catch (countErr) {
      logger.warn(
        { err: countErr, context: "getVerseUserProfile.postsCount" },
        "Failed to count subaccount posts"
      );
    }

    return res.json({
      me: { id: me.id },
      user: {
        id: target.id,
        versetype: target.versetype,
        profiledata: projectMediaDeep(safeProfiledata),
        isBacker: badgeState.isBacker,
        backerBadgeTier: badgeState.backerBadgeTier,
        showBackerBadge: badgeState.showBackerBadge,
        shouldShowBackerBadge: badgeState.shouldShowBackerBadge,
        acc_settings: {
          followers_count: target.acc_settings?.followers_count ?? 0,
          following_count: target.acc_settings?.following_count ?? 0,
          posts_count: postsCount,
        },
        privacy: {
          profileVisibility,
          accountPrivate: access.accountPrivate,
          canViewPrivateContent: access.canViewPrivateContent,
          isMutualFollowing: access.isMutualFollowing,
          viewerFollowsTarget: access.viewerFollowsTarget,
          targetFollowsViewer: access.targetFollowsViewer,
          requestPendingOutgoing: access.requestPendingOutgoing,
          requestPendingIncoming: access.requestPendingIncoming,
          canViewCanvas: canView,
        },
      },
      isFollowing: access.viewerFollowsTarget,
      requestPendingOutgoing: access.requestPendingOutgoing,
      dmThreadId,
    });
  } catch (err) {
    logger.error({ err, context: 'getVerseUserProfile' }, 'Failed to load verse user profile');
    return res.status(500).json({ error: "Failed to load profile" });
  }
}

export async function getVerseUserConnections(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const { subAccId } = req.params;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!subAccId) return res.status(400).json({ error: "Missing subAccId" });

    const me = ctx ? await ensureSubaccount(ctx) : await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const target = await fetchRuntimeTargetSubAccount({
      subAccId,
      verseType,
      verseId: numericVerseId,
    });
    if (!target) return res.status(404).json({ error: "User not found" });

    const targetSettings = await verseModel.getVerseSettingsForSubAccId({
      subAccId: target.id,
      verseType,
    });
    const access = buildPrivateAccessState({
      viewerSubAcc: me,
      targetSubAcc: target,
      targetSettings,
    });
    if (!access.canViewPrivateContent) {
      return res.status(403).json({
        error: "Account is private",
        privacy: access,
      });
    }

    const meFollowing = Array.isArray(me?.acc_settings?.following)
      ? me.acc_settings.following.map(String)
      : [];
    const meFollowingSet = new Set(meFollowing);
    const mePendingRequests = Array.isArray(me?.acc_settings?.follow_requests_sent)
      ? me.acc_settings.follow_requests_sent.map(String)
      : [];
    const mePendingSet = new Set(mePendingRequests);

    const targetAcc = safeJson(target?.acc_settings) || {};
    const followingIds = Array.isArray(targetAcc?.following)
      ? targetAcc.following.map(String)
      : [];

    const allVerseSubs = await listRuntimeScopedSubAccounts({
      verseType,
      verseId: numericVerseId,
      pageSize: 1000,
      maxRows: 10000,
    });
    const allVerseSubsById = new Map((allVerseSubs || []).map((sub) => [String(sub.id), sub]));
    const followingSubs = followingIds
      .map((id) => allVerseSubsById.get(String(id)))
      .filter(Boolean);

    const targetId = String(target.id);
    const followersSubs = allVerseSubs.filter((sub) => {
      if (!sub?.id || String(sub.id) === targetId) return false;
      const acc = safeJson(sub?.acc_settings) || {};
      const following = Array.isArray(acc?.following) ? acc.following.map(String) : [];
      return following.includes(targetId);
    });

    const byDisplayName = (a, b) => {
      const aName = String((safeJson(a?.profiledata) || {}).displayName || (safeJson(a?.profiledata) || {}).name || "").toLowerCase();
      const bName = String((safeJson(b?.profiledata) || {}).displayName || (safeJson(b?.profiledata) || {}).name || "").toLowerCase();
      return aName.localeCompare(bName);
    };

    const followers = followersSubs
      .sort(byDisplayName)
      .map((sub) => subAccToConnectionSummary(sub, meFollowingSet, mePendingSet, me.id));

    const following = followingSubs
      .sort(byDisplayName)
      .map((sub) => subAccToConnectionSummary(sub, meFollowingSet, mePendingSet, me.id));

    return res.json(projectMediaDeep({
      targetSubAccId: target.id,
      followers,
      following,
      me: { id: me.id },
      privacy: access,
    }));
  } catch (err) {
    logger.error({ err, context: 'getVerseUserConnections' }, 'Failed to load verse user connections');
    return res.status(500).json({ error: "Failed to load user connections" });
  }
}

/**
 * Release 2.2.18 (owner item 19): POST /verses/users/followers/remove { verseType, verseId, targetSubAccId }.
 * The viewer removes one of their own followers: the viewer leaves the target's `following`, and the counts move.
 * Nothing is sent to anyone, nothing is blocked (the member can follow again), and the viewer's own following of
 * that member, if any, stays. Answers the viewer's updated counts; removing someone who doesn't follow you is a no-op.
 */
export async function removeVerseFollower(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);
    const { targetSubAccId } = req.body || {};

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!targetSubAccId) return res.status(400).json({ error: "Missing targetSubAccId" });

    const me = ctx ? await ensureSubaccount(ctx) : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });
    const follower = await fetchRuntimeTargetSubAccount({ subAccId: targetSubAccId, verseType, verseId: numericVerseId });
    if (!follower) return res.status(404).json({ error: "Target not found" });
    if (String(follower.id) === String(me.id)) return res.status(400).json({ error: "Cannot remove yourself" });

    const meIdKey = String(me.id);
    const followerAcc = safeJson(follower.acc_settings) || {};
    const followerFollowing = toIdArray(followerAcc.following);
    const removed = followerFollowing.includes(meIdKey);
    let updatedMe = me;
    let updatedFollower = follower;
    if (removed) {
      const nextFollowing = removeId(followerFollowing, meIdKey);
      updatedFollower = await verseModel.updateAccSettingsForSubAccId(follower.id, {
        ...followerAcc,
        following: nextFollowing,
        following_count: nextFollowing.length,
      });
      const meAcc = safeJson(me.acc_settings) || {};
      updatedMe = await verseModel.updateAccSettingsForSubAccId(me.id, {
        ...meAcc,
        followers_count: Math.max(0, Number(meAcc.followers_count ?? 0) - 1),
      });
    }
    const meAccNow = safeJson(updatedMe?.acc_settings) || {};
    return res.json({
      ok: true,
      removed,
      counts: {
        followers: Math.max(0, Number(meAccNow.followers_count ?? 0)),
        following: Math.max(0, Number(meAccNow.following_count ?? toIdArray(meAccNow.following).length)),
      },
      me: { id: updatedMe.id },
      user: { id: updatedFollower.id, isFollowing: toIdArray(meAccNow.following).includes(String(updatedFollower.id)), followsYou: false },
    });
  } catch (err) {
    logger.error({ err, context: "removeVerseFollower" }, "Failed to remove follower");
    return res.status(500).json({ error: "Failed to remove follower" });
  }
}

export async function toggleFollowUser(req, res) {
  try {
    const traceId = getTraceId(req, res);
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);
    const { targetSubAccId } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!targetSubAccId) return res.status(400).json({ error: "Missing targetSubAccId" });

    const me = ctx ? await ensureSubaccount(ctx) : await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const target = await fetchRuntimeTargetSubAccount({
      subAccId: targetSubAccId,
      verseType,
      verseId: numericVerseId,
    });
    if (!target) return res.status(404).json({ error: "Target not found" });
    if (String(target.id) === String(me.id)) return res.status(400).json({ error: "Cannot follow yourself" });

    const meAcc = safeJson(me.acc_settings) || {};
    const targetAcc = safeJson(target.acc_settings) || {};

    const meIdKey = String(me.id);
    const targetIdKey = String(target.id);

    const following = toIdArray(meAcc.following);
    const isFollowing = following.includes(targetIdKey);

    const meReq = getFollowRequestIds(me);
    const targetReq = getFollowRequestIds(target);
    const hasPendingRequestToTarget =
      meReq.sent.includes(targetIdKey) || targetReq.received.includes(meIdKey);

    if (isFollowing) {
      const nextFollowing = removeId(following, targetIdKey);
      const nextMeReqSent = removeId(meReq.sent, targetIdKey);
      const nextTargetReqReceived = removeId(targetReq.received, meIdKey);

      const nextMeAcc = {
        ...meAcc,
        following: nextFollowing,
        following_count: nextFollowing.length,
        follow_requests_sent: nextMeReqSent,
      };

      const nextTargetAcc = {
        ...targetAcc,
        followers_count: Math.max(0, Number(targetAcc.followers_count ?? 0) - 1),
        follow_requests_received: nextTargetReqReceived,
      };

      const updatedMe = await verseModel.updateAccSettingsForSubAccId(me.id, nextMeAcc);
      const updatedTarget = await verseModel.updateAccSettingsForSubAccId(
        target.id,
        nextTargetAcc
      );

      return res.json({
        isFollowing: false,
        requestPending: false,
        requestState: "none",
        me: { id: updatedMe.id, acc_settings: updatedMe.acc_settings },
        user: { id: updatedTarget.id, acc_settings: updatedTarget.acc_settings },
      });
    }

    const targetSettings = await verseModel.getVerseSettingsForSubAccId({
      subAccId: target.id,
      verseType,
    });

    const allowFollows = getAtPath(targetSettings || {}, "privacy.allowFollows");
    if (allowFollows === false) {
      return res.status(403).json({ error: "This user is not accepting follows" });
    }

    const access = buildPrivateAccessState({
      viewerSubAcc: me,
      targetSubAcc: target,
      targetSettings,
    });

    // Private accounts require request flow before follow is granted.
    if (access.accountPrivate) {
      if (hasPendingRequestToTarget) {
        const nextMeAcc = {
          ...meAcc,
          follow_requests_sent: removeId(meReq.sent, targetIdKey),
        };
        const nextTargetAcc = {
          ...targetAcc,
          follow_requests_received: removeId(targetReq.received, meIdKey),
        };

        const updatedMe = await verseModel.updateAccSettingsForSubAccId(me.id, nextMeAcc);
        const updatedTarget = await verseModel.updateAccSettingsForSubAccId(
          target.id,
          nextTargetAcc
        );

        return res.json({
          isFollowing: false,
          requestPending: false,
          requestState: "cancelled",
          me: { id: updatedMe.id, acc_settings: updatedMe.acc_settings },
          user: { id: updatedTarget.id, acc_settings: updatedTarget.acc_settings },
        });
      }

      const nextMeReqSent = addId(meReq.sent, targetIdKey);
      const nextTargetReqReceived = addId(targetReq.received, meIdKey);

      const nextMeAcc = {
        ...meAcc,
        follow_requests_sent: nextMeReqSent,
      };
      const nextTargetAcc = {
        ...targetAcc,
        follow_requests_received: nextTargetReqReceived,
      };

      const updatedMe = await verseModel.updateAccSettingsForSubAccId(me.id, nextMeAcc);
      const updatedTarget = await verseModel.updateAccSettingsForSubAccId(
        target.id,
        nextTargetAcc
      );

      const okNotify = await shouldNotify(target.id, verseType, "follows");
      if (okNotify) {
        await activityGuardedWrite(
          traceId,
          "toggleFollowUser.followRequest.activity",
          {
            verseType,
            recipientSubAccId: target.id,
            actorSubAccId: me.id,
            objectId: me.id,
          },
          async () =>
            verseModel.upsertActivity({
              verseType,
              recipientSubAccId: target.id,
              actorSubAccId: me.id,
              activityType: "follow_request",
              objectType: "sub_account",
              objectId: me.id,
              payload: {
                actor: subAccToActor(me),
                status: "pending",
                requesterSubAccId: me.id,
                intent: {
                  type: "OPEN_USER_OVERLAY",
                  payload: { subAccId: me.id, verseType, verseId: numericVerseId },
                },
              },
              dedupeKey: `${verseType}:follow_request:${target.id}:${me.id}`,
            })
        );
      }

      return res.json({
        isFollowing: false,
        requestPending: true,
        requestState: "pending",
        me: { id: updatedMe.id, acc_settings: updatedMe.acc_settings },
        user: { id: updatedTarget.id, acc_settings: updatedTarget.acc_settings },
      });
    }

    // Public-follow path
    const nextFollowing = addId(following, targetIdKey);
    const nextMeReqSent = removeId(meReq.sent, targetIdKey);
    const nextTargetReqReceived = removeId(targetReq.received, meIdKey);

    const nextMeAcc = {
      ...meAcc,
      following: nextFollowing,
      following_count: nextFollowing.length,
      follow_requests_sent: nextMeReqSent,
    };

    const nextTargetAcc = {
      ...targetAcc,
      followers_count: Math.max(0, Number(targetAcc.followers_count ?? 0) + 1),
      follow_requests_received: nextTargetReqReceived,
    };

    const updatedMe = await verseModel.updateAccSettingsForSubAccId(me.id, nextMeAcc);
    const updatedTarget = await verseModel.updateAccSettingsForSubAccId(
      target.id,
      nextTargetAcc
    );

    const okNotify = await shouldNotify(target.id, verseType, "follows");
    if (okNotify) {
      await activityGuardedWrite(
        traceId,
        "toggleFollowUser.activity",
        {
          verseType,
          recipientSubAccId: target.id,
          actorSubAccId: me.id,
          objectId: me.id,
        },
        async () => {
          const actor = subAccToActor(me);
          return verseModel.upsertFollowActivity({
            verseType,
            recipientSubAccId: target.id,
            actorSubAccId: me.id,
            actor,
            intent: {
              type: "OPEN_USER_OVERLAY",
              payload: { subAccId: me.id, verseType, verseId: numericVerseId },
            },
            dedupeKey: `${verseType}:follow:${target.id}:${me.id}`,
          });
        }
      );
    }

    return res.json({
      isFollowing: true,
      requestPending: false,
      requestState: "none",
      me: { id: updatedMe.id, acc_settings: updatedMe.acc_settings },
      user: { id: updatedTarget.id, acc_settings: updatedTarget.acc_settings },
    });
  } catch (err) {
    logger.error({ err, context: 'toggleFollowUser' }, 'Failed to toggle follow');
    return res.status(500).json({ error: "Failed to toggle follow" });
  }
}

export async function respondFollowRequest(req, res) {
  try {
    const traceId = getTraceId(req, res);
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);
    const { requesterSubAccId, decision } = req.body || {};

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!requesterSubAccId) return res.status(400).json({ error: "Missing requesterSubAccId" });

    const action = String(decision || "").trim().toLowerCase();
    if (action !== "accept" && action !== "deny") {
      return res.status(400).json({ error: "decision must be 'accept' or 'deny'" });
    }

    const me = ctx ? await ensureSubaccount(ctx) : await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const requester = await fetchRuntimeTargetSubAccount({
      subAccId: requesterSubAccId,
      verseType,
      verseId: numericVerseId,
    });
    if (!requester) return res.status(404).json({ error: "Requester not found" });

    const meIdKey = String(me.id);
    const requesterIdKey = String(requester.id);
    if (meIdKey === requesterIdKey) {
      return res.status(400).json({ error: "Invalid requesterSubAccId" });
    }

    const meAcc = safeJson(me.acc_settings) || {};
    const requesterAcc = safeJson(requester.acc_settings) || {};

    const meReq = getFollowRequestIds(me);
    const requesterReq = getFollowRequestIds(requester);

    const hasPending =
      meReq.received.includes(requesterIdKey) || requesterReq.sent.includes(meIdKey);
    if (!hasPending) {
      return res.status(404).json({ error: "Follow request not found" });
    }

    const requesterFollowing = toIdArray(requesterAcc.following);
    const requesterAlreadyFollowing = requesterFollowing.includes(meIdKey);

    let nextRequesterFollowing = requesterFollowing;
    let nextRequesterFollowingCount = requesterFollowing.length;
    let nextMeFollowersCount = Math.max(0, Number(meAcc.followers_count ?? 0));

    if (action === "accept" && !requesterAlreadyFollowing) {
      nextRequesterFollowing = addId(requesterFollowing, meIdKey);
      nextRequesterFollowingCount = nextRequesterFollowing.length;
      nextMeFollowersCount = Math.max(0, nextMeFollowersCount + 1);
    }

    const nextMeAcc = {
      ...meAcc,
      followers_count: nextMeFollowersCount,
      follow_requests_received: removeId(meReq.received, requesterIdKey),
    };

    const nextRequesterAcc = {
      ...requesterAcc,
      following: nextRequesterFollowing,
      following_count: nextRequesterFollowingCount,
      follow_requests_sent: removeId(requesterReq.sent, meIdKey),
    };

    const updatedMe = await verseModel.updateAccSettingsForSubAccId(me.id, nextMeAcc);
    const updatedRequester = await verseModel.updateAccSettingsForSubAccId(
      requester.id,
      nextRequesterAcc
    );

    const requestDedupeKey = `${verseType}:follow_request:${me.id}:${requester.id}`;
    try {
      const pendingEvent = await verseModel.getActivityByDedupeKey({
        verseType,
        recipientSubAccId: me.id,
        dedupeKey: requestDedupeKey,
      });
      if (pendingEvent?.id != null) {
        await verseModel.markActivitiesRead({
          verseType,
          recipientSubAccId: me.id,
          activityIds: [pendingEvent.id],
        });
      }
    } catch (_) {
      // non-blocking
    }

    const okNotifyRequester = await shouldNotify(requester.id, verseType, "follows");
    if (okNotifyRequester) {
      await activityGuardedWrite(
        traceId,
        "respondFollowRequest.resultActivity",
        {
          verseType,
          recipientSubAccId: requester.id,
          actorSubAccId: me.id,
          objectId: me.id,
        },
        async () =>
          verseModel.upsertActivity({
            verseType,
            recipientSubAccId: requester.id,
            actorSubAccId: me.id,
            activityType: "follow_request_result",
            objectType: "sub_account",
            objectId: me.id,
            payload: {
              actor: subAccToActor(me),
              decision: action,
              title:
                action === "accept"
                  ? "Your follow request was accepted"
                  : "Your follow request was declined",
              body:
                action === "accept"
                  ? "You can now follow this profile."
                  : "This account declined your request.",
              intent: {
                type: "OPEN_USER_OVERLAY",
                payload: { subAccId: me.id, verseType, verseId: numericVerseId },
              },
            },
            dedupeKey: `${verseType}:follow_request_result:${me.id}:${requester.id}:${action}`,
          })
      );
    }

    return res.json({
      ok: true,
      decision: action,
      isFollowing: nextRequesterFollowing.includes(meIdKey),
      requestPending: false,
      me: { id: updatedMe.id, acc_settings: updatedMe.acc_settings },
      requester: { id: updatedRequester.id, acc_settings: updatedRequester.acc_settings },
    });
  } catch (err) {
    logger.error({ err, context: 'respondFollowRequest' }, 'Failed to respond to follow request');
    return res.status(500).json({ error: "Failed to respond to follow request" });
  }
}

function sendChannelHubChatAuthorityError(res, traceId, error) {
  if (!(error instanceof ChannelHubChatAuthorityError)) return false;
  return res.status(error.httpStatus).json({
    error: error.message,
    code: error.code,
    traceId,
  });
}

// Backward-compatible pure test surface with fail-closed policy semantics.
// Production authorization uses the full resolver above, not this helper in
// isolation.
function policyAllows(policy, role, isOwner) {
  return channelPolicyAllows({
    policy,
    role: isOwner ? "owner" : String(role || "").trim().toLowerCase(),
    action: "read",
  });
}

async function resolveAuthorizedPresenceLane({
  actorUserId,
  verseId,
  verseType,
  channelKey,
  roomId = null,
  channelId = null,
  traceId,
}) {
  const hasRoomCoordinate = roomId != null && roomId !== "";
  const hasChannelCoordinate = channelId != null && channelId !== "";
  if (hasRoomCoordinate || hasChannelCoordinate) {
    const channelSlug = !hasChannelCoordinate && String(channelKey || "").includes(":")
      ? channelSlugFromChannelKey(channelKey)
      : null;
    const target = await resolveChannelHubChatAuthority({
      requestVerseId: verseId,
      actorUserId,
      roomId: hasRoomCoordinate ? roomId : null,
      channelId: hasChannelCoordinate ? channelId : null,
      channelSlug,
      action: "presence",
      requireChannel: hasChannelCoordinate || !!channelSlug,
    });
    return {
      subAcc: target.senderSubaccount,
      effectiveVerseType: String(target.verse.template_key || verseType),
      resolvedChannelKey: canonicalChatChannelKey({ verseId: target.verseId, room: target.room, channel: target.channel }),
      verseId: target.verseId,
      roomId: target.room.id,
      channelId: target.channel?.id ?? null,
      routing: { source: target.channel ? "channel_id" : "room_id", reason: "authoritative_target" },
      target,
    };
  }

  let isPredefined = true;
  if (verseId != null) {
    const verse = await verseModel.fetchVerseById(verseId);
    if (!verse || String(verse.status || "").trim().toLowerCase() !== "active") {
      throw new ChannelHubChatAuthorityError("CHAT_TARGET_UNAVAILABLE", 404, "Chat target unavailable");
    }
    isPredefined = verse.is_predefined === true || verse.owner_user_id == null;
    if (!isPredefined) {
      let identity;
      try {
        identity = await resolveChannelHubRuntimeIdentity(verseId);
      } catch (err) {
        logger.warn({ err, verseId, where: "resolveAuthorizedPresenceLane.legacyRecipeIdentity" }, "Chat recipe identity unavailable");
        throw new ChannelHubChatAuthorityError("CHAT_AUTHORITY_UNAVAILABLE", 503, "Chat authority unavailable");
      }
      if (!identity.known || identity.isChannelHub) {
        throw new ChannelHubChatAuthorityError(
          "CHANNEL_TARGET_REQUIRED",
          400,
          "Channel Hub presence requires live room and channel coordinates"
        );
      }
    }
  }

  let subAcc = await fetchSubAccountUserForRequest({
    userId: actorUserId,
    verseType,
    verseId,
    modeOverride: isPredefined ? "predefined" : "self-verse",
  });
  if (!subAcc) {
    throw new ChannelHubChatAuthorityError("CHAT_ACCESS_DENIED", 403, "Chat access denied");
  }
  let snapshot = getTrackerFromAccSettings(subAcc.acc_settings || {});
  if (isPredefined && String(verseType).toLowerCase() === AESTHETIC_VERSE_TYPE) {
    const ensured = await ensureTrackerSnapshot({ userId: actorUserId, verseType, traceId, forceRefresh: false });
    if (ensured?.subAcc) subAcc = ensured.subAcc;
    if (ensured?.snapshot) snapshot = ensured.snapshot;
  }
  const routing = isPredefined && String(verseType).toLowerCase() === AESTHETIC_VERSE_TYPE
    ? resolveChatChannelForSnapshot({ verseType, requestedChannelKey: channelKey, snapshot })
    : { channelKey: String(channelKey), source: "requested", reason: isPredefined ? null : "self_verse_runtime" };
  return {
    subAcc,
    effectiveVerseType: verseType,
    resolvedChannelKey: scopeChatChannelKey({
      verseId,
      channelKey: routing?.channelKey || String(channelKey),
      isPredefined,
    }),
    verseId,
    roomId: null,
    channelId: null,
    routing,
    target: null,
  };
}

function channelSlugFromChannelKey(channelKey) {
  const raw = String(channelKey || "").trim();
  if (!raw) return "";
  const unscoped = raw.includes(":") && /^\d+:/.test(raw)
    ? raw.slice(raw.indexOf(":") + 1)
    : raw;
  const parts = unscoped.split(":").filter(Boolean);
  return String(parts[parts.length - 1] || unscoped).trim().toLowerCase();
}

// VERSE-B6 CH-HIST-1: an opaque history position, bound to the room/channel it
// came from. It only names a place in the list; every page re-runs the full
// read authority.
const CHAT_CURSOR_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHAT_CURSOR_TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,6})?(?:Z|([+-])(\d{2}):(\d{2}))$/;

// SR6-08 (iMac #632): a real calendar instant, checked field by field on the
// string itself, never through `Date` (which rolls Feb 30 into March and has
// no microseconds). Year 1-9999, the month's actual days (Gregorian leap
// years), hh:mm:ss without a leap second, and a real UTC offset (at most ±14:00).
function isCursorTimestamp(text) {
  const m = CHAT_CURSOR_TIMESTAMP.exec(text);
  if (!m) return false;
  const [year, month, day, hour, minute, second] = m.slice(1, 7).map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > days || hour > 23 || minute > 59 || second > 59) return false;
  if (m[8]) {
    const offsetHours = Number(m[9]);
    const offsetMinutes = Number(m[10]);
    if (offsetMinutes > 59 || offsetHours > 14 || (offsetHours === 14 && offsetMinutes > 0)) return false;
  }
  return true;
}

function encodeChatHistoryCursor(row, { roomId, channelId }) {
  return Buffer.from(JSON.stringify({ v: 1, t: String(row.created_at), i: String(row.id),
    r: Number(roomId), c: channelId == null ? null : Number(channelId) })).toString("base64url");
}

function decodeChatHistoryCursor(raw, { roomId, channelId }) {
  try {
    const value = JSON.parse(Buffer.from(String(raw), "base64url").toString("utf8"));
    if (value?.v !== 1 || Number(value.r) !== Number(roomId)
        || (value.c == null ? channelId != null : Number(value.c) !== Number(channelId))) return null;
    // SR6-08: only a canonical UUID and a strict ISO-8601 timestamptz
    // (PostgREST's form, up to microseconds, kept as the exact string, never
    // round-tripped through Date) may reach the keyset predicate.
    const createdAt = String(value.t || "");
    const id = String(value.i || "");
    if (!isCursorTimestamp(createdAt) || !CHAT_CURSOR_UUID.test(id)) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}

export async function getChatMessages(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const {
      verseType: rawVerseType,
      channelKey: rawChannelKey,
      limit,
      before,
      // VERSE-B6 CH-HIST-1: the opaque keyset cursor a previous page returned.
      cursor: rawCursor,
      verseId: rawVerseId,
      // V2 — explicit room_id wins over the legacy (verseType, channelKey)
      // routing whenever the caller provides it.
      room_id: rawRoomId,
      // PHASE 11UX — first-class channel id (verse_chat_channels.id).
      // When supplied, the query is restricted to that channel under
      // the resolved room and read_policy is enforced server-side.
      channel_id: rawChannelId,
    } = req.query;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const channelKey = String(rawChannelKey || "").trim();
    const effectiveChatVerseId = ctx?.verseId ?? rawVerseId ?? null;
    const chatVerseId = effectiveChatVerseId == null
      ? null
      : normalizeChatNumericId(effectiveChatVerseId);
    const hasRoomCoordinate = rawRoomId != null && rawRoomId !== "";
    const hasChannelCoordinate = rawChannelId != null && rawChannelId !== "";

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey && !hasRoomCoordinate && !hasChannelCoordinate) {
      return res.status(400).json({ error: "Missing channelKey, room_id, or channel_id" });
    }

    // Every explicit live coordinate uses the shared authority resolver. A
    // room-only read is intentionally restricted to channel_id IS NULL so it
    // cannot become a policy bypass over child-channel messages.
    if (hasRoomCoordinate || hasChannelCoordinate) {
      const channelSlug = !hasChannelCoordinate && channelKey.includes(":")
        ? channelSlugFromChannelKey(channelKey)
        : null;
      const target = await resolveChannelHubChatAuthority({
        requestVerseId: chatVerseId,
        actorUserId: userId,
        roomId: hasRoomCoordinate ? rawRoomId : null,
        channelId: hasChannelCoordinate ? rawChannelId : null,
        channelSlug,
        action: "read",
        requireChannel: hasChannelCoordinate || !!channelSlug,
      });

      const senderSubaccountIds = await verseModel.listVerseSubAccountIds({ verseId: target.verseId });
      const senderSubaccountSet = new Set(senderSubaccountIds.map((id) => String(id)));

      // VERSE-B6 CH-HIST-1 (C6-CH-HIST): a keyset over (created_at, id), so
      // no row is skipped at a page boundary, and `hasMore` from the raw fetch
      // (one extra row), so a page the filters below thin out, or empty,
      // never reads as the end of history. `before` (a timestamp) still works.
      const pageSize = Math.max(1, Math.min(Number(limit || 50) || 50, 100));
      const scope = { roomId: target.room.id, channelId: target.channel?.id ?? null };
      let keyset = null;
      if (rawCursor != null && rawCursor !== "") {
        keyset = decodeChatHistoryCursor(rawCursor, scope);
        if (!keyset) return res.status(400).json({ error: "Invalid history cursor", code: "CHAT_CURSOR_INVALID", traceId });
      }
      const fetched = await verseModel.getRoomMessagesByRoomId({
        roomId:    target.room.id,
        channelId: target.channel?.id ?? null,
        roomOnly:  !target.channel,
        senderSubaccountIds,
        limit:     pageSize + 1,
        before:    keyset ? null : (before || null),
        keyset,
      });
      const hasMore = fetched.length > pageSize;
      const messages = fetched.slice(0, pageSize);
      const oldest = messages[messages.length - 1];
      const nextCursor = hasMore && oldest ? encodeChatHistoryCursor(oldest, scope) : null;
      const verseBoundMessages = messages.filter((message) => (
        message?.sender_subaccount_id == null
        || senderSubaccountSet.has(String(message.sender_subaccount_id))
      ));
      const filteredChat = await filterVerseChatMessages(verseBoundMessages.slice().reverse(), userId);
      const serializedChat = target.channel
        ? await attachSafeChannelHubAttachmentDescriptors(filteredChat)
        : filteredChat;
      return res.json({
        messages: serializedChat.map(projectVerseMessageForResponse),
        routing: {
          room_id: target.room.id,
          channel_id: target.channel?.id ?? null,
          source: target.channel ? "channel_id" : "room_id",
        },
        nextCursor,
        hasMore,
      });
    }

    let isPredefined = true;
    if (chatVerseId != null) {
      const verseRow = await verseModel.fetchVerseById(chatVerseId);
      if (!verseRow || String(verseRow.status || "").trim().toLowerCase() !== "active") {
        return res.status(404).json({ error: "Chat target unavailable", code: "CHAT_TARGET_UNAVAILABLE", traceId });
      }
      isPredefined = verseRow.is_predefined === true || verseRow.owner_user_id == null;
    }

    // Canonical Channel Hub callers may not fall back to the legacy
    // caller-supplied channel_key lane; doing so would bypass hierarchy and
    // channel policy checks. Other established legacy/predefined recipes keep
    // their existing isolated path.
    if (!isPredefined && chatVerseId != null) {
      let identity;
      try {
        identity = await resolveChannelHubRuntimeIdentity(chatVerseId);
      } catch (err) {
        logger.warn({ err, verseId: chatVerseId, where: "getChatMessages.recipeIdentity" }, "Chat recipe identity unavailable");
        return res.status(503).json({ error: "Chat authority unavailable", code: "CHAT_AUTHORITY_UNAVAILABLE", traceId });
      }
      if (!identity.known || identity.isChannelHub) {
        return res.status(400).json({
          error: "Channel Hub chat requires live room and channel coordinates",
          code: "CHANNEL_TARGET_REQUIRED",
          traceId,
        });
      }
    }

    let subAcc = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: chatVerseId,
      modeOverride: isPredefined ? "predefined" : "self-verse",
    });
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    let snapshot = getTrackerFromAccSettings(subAcc.acc_settings || {});
    if (isPredefined && String(verseType).toLowerCase() === AESTHETIC_VERSE_TYPE) {
      const ensured = await ensureTrackerSnapshot({ userId, verseType, traceId, forceRefresh: false });
      if (ensured?.subAcc) subAcc = ensured.subAcc;
      if (ensured?.snapshot) snapshot = ensured.snapshot;
    }

    const routing = isPredefined && String(verseType).toLowerCase() === AESTHETIC_VERSE_TYPE
      ? resolveChatChannelForSnapshot({
          verseType,
          requestedChannelKey: channelKey,
          snapshot,
        })
      : {
          channelKey: String(channelKey),
          source: "requested",
          reason: isPredefined ? null : "self_verse_runtime",
        };

    const resolvedChannelKey = scopeChatChannelKey({
      verseId: chatVerseId,
      channelKey: routing?.channelKey || String(channelKey),
      isPredefined,
    });

    trackerLog(traceId, "chat_routing", {
      endpoint: "getChatMessages",
      userId,
      verseType,
      requestedChannelKey: String(channelKey),
      resolvedChannelKey,
      source: routing?.source || "requested",
      reason: routing?.reason || null,
    });

    const messages = await verseModel.getRoomMessages({
      verseType,
      channelKey: resolvedChannelKey,
      limit: Math.min(Number(limit || 50), 100),
      before: before || null,
    });

    const filteredChat = await filterVerseChatMessages(messages.slice().reverse(), userId);
    return res.json({
      messages: filteredChat.map(projectVerseMessageForResponse),
      routing: {
        requestedChannelKey: String(channelKey),
        resolvedChannelKey,
        source: routing?.source || "requested",
        reason: routing?.reason || null,
      },
    });
  } catch (err) {
    const authorityResponse = sendChannelHubChatAuthorityError(res, traceId, err);
    if (authorityResponse) return authorityResponse;
    logger.error({ err, context: 'getChatMessages' }, 'Failed to load chat messages');
    return res.status(500).json({ error: "Failed to load messages" });
  }
}

// ── CS6-ROOM-RETRY (contract cs6-room-retry; migration 22) ─────────────────────────────────────────────

/**
 * The sender's own CURRENT view of a room message (review R3, PS-SEC-API-725): the moderation read filter's
 * projection, exactly what an ordinary room read gives this viewer (a removed message is the filter's redacted
 * removed_notice, a stripped row stays stripped, an owner's message under review is the under_review_notice), with
 * the owner's admission view added on top. The raw row is never projected after the check. null when the message no
 * longer exists or the filter withholds it.
 */
async function ownerRoomOperationMessage(messageId, userId, { db = supabase, row: knownRow = undefined } = {}) {
  const raw = knownRow === undefined ? await verseModel.getVerseChatMessageForMutation({ messageId }) : knownRow;
  if (!raw) return null;
  const visible = await filterVerseChatMessages([raw], userId);
  const row = Array.isArray(visible) && visible.length === 1 && visible[0] && String(visible[0].id) === String(raw.id) ? visible[0] : null;
  if (!row) return null;
  const { data, error } = await db.from("media_admissions")
    .select("state, admitted_at, decided_at, released_at, hold_reason, human_decision")
    .eq("subject_type", "verse_chat_message").eq("subject_id", String(messageId))
    .order("admitted_at", { ascending: false }).limit(1);
  if (error) throw error;
  const view = ownerRoomAdmissionView(Array.isArray(data) ? data[0] : null);
  const projected = projectVerseMessageForResponse(row);
  return view ? withOwnerRoomAdmission(projected, view, { held: view.admission.state !== "released" }) : projected;
}

async function sendRoomOperationReplay(res, operation, receipt, { requestedChannelKey = "", traceId = null } = {}) {
  let message;
  try { message = await ownerRoomOperationMessage(receipt.message_id, operation.userId); }
  catch { return res.status(503).json({ code: "operation_status_unavailable", traceId }); }
  if (!message) return res.status(410).json({ code: "operation_committed_unavailable", committed: true, message: "This submission cannot be retried.", traceId });
  return res.json({
    message,
    routing: {
      requestedChannelKey,
      resolvedChannelKey: message.channel_key ?? null,
      room_id: message.room_id ?? null,
      channel_id: message.channel_id ?? null,
      source: "operation_receipt",
      reason: null,
    },
    operation: roomOperationStamp(operation, receipt, { replayed: true }),
  });
}

/**
 * Review R3 (PS-SEC-API-725): a committed message's content is returned by the status read only after the same
 * CURRENT read checks as an ordinary room read: the room/channel read authority (membership, channel access, the
 * reader's current persona being the message's persona) or, for a predefined Verse, the reader's current persona
 * there. The moderation read filter is then applied by ownerRoomOperationMessage, whose projection is the answer
 * (never the raw row). Otherwise the owner gets the minimal terminal receipt (committed, content unavailable). Owning the operation is not continuing authority. 'readable' | 'unavailable'; throws when the
 * authority cannot answer (the status is then unknown, never "send again").
 */
async function roomOperationReadState(row, userId, { db = supabase } = {}) {
  if (!row) return "unavailable";
  if (row.room_id != null || row.channel_id != null) {
    let verseId = null;
    if (row.room_id != null) {
      const { data, error } = await db.from("verse_chat_rooms").select("verse_id").eq("id", row.room_id).maybeSingle();
      if (error) throw error;
      verseId = data?.verse_id ?? null;
    }
    if (verseId == null) return "unavailable";
    let target;
    try {
      target = await resolveChannelHubChatAuthority({ requestVerseId: verseId, actorUserId: userId, roomId: row.room_id,
        channelId: row.channel_id ?? null, action: "read", requireChannel: row.channel_id != null });
    } catch (error) {
      if (Number(error?.httpStatus ?? error?.status) >= 500 || !(error instanceof ChannelHubChatAuthorityError)) throw error;
      return "unavailable";
    }
    const persona = target?.membership?.subaccount_id;
    if (persona == null || String(persona) !== String(row.sender_subaccount_id)) return "unavailable";
  } else {
    const sub = await fetchSubAccountUserForRequest({ userId, verseType: row.verse_type, verseId: null, modeOverride: "predefined" });
    if (!sub || String(sub.id) !== String(row.sender_subaccount_id)) return "unavailable";
  }
  return "readable";
}

/**
 * GET /verses/chat/operations/:operationId — the authoritative outcome of one keyed room send, without
 * resubmitting anything: committed (the owner's view of the message), held (its held-text record), cancelled,
 * or not found. Never sends, replays or screens.
 */
export async function getRoomOperationStatus(req, res) {
  const userId = Number(req.user?.id || req.session?.user?.id);
  const id = String(req.params?.operationId || "").toLowerCase();
  if (!userId) return res.status(401).json({ code: "unauthenticated" });
  if (!isRoomOperationId(id)) return res.status(400).json({ code: "invalid_operation_identity" });
  res.set("Cache-Control", "no-store");
  try {
    const receipt = await readRoomReceipt({ userId, id });
    if (receipt) {
      if (Date.parse(receipt.created_at) + ROOM_OPERATION_RETENTION_MS <= Date.now()) return res.status(410).json({ code: "operation_expired" });
      const row = await verseModel.getVerseChatMessageForMutation({ messageId: receipt.message_id });
      if ((await roomOperationReadState(row, userId)) !== "readable") {
        return res.status(410).json({ code: "operation_committed_unavailable", committed: true, operationId: id });
      }
      const message = await ownerRoomOperationMessage(receipt.message_id, userId, { row });
      if (!message) return res.status(410).json({ code: "operation_committed_unavailable", committed: true, operationId: id });
      return res.json({ contract: ROOM_OPERATION_CONTRACT, state: "committed", committed: true, operationId: id,
        messageId: receipt.message_id, replacesMessageId: receipt.replaces_message_id ?? null,
        createdAt: new Date(receipt.created_at).toISOString(), result: { message } });
    }
    const tombstone = await readRoomTombstone({ userId, id });
    if (tombstone) return res.status(404).json({ code: "operation_cancelled", state: "cancelled", operationId: id });
    const held = await getOwnHeldOperation({ userId, scope: ROOM_OPERATION_HELD_SCOPE, operationId: id });
    if (held) {
      const undecided = held.state === "held";
      return res.status(undecided ? 202 : 200).json({ contract: ROOM_OPERATION_CONTRACT, state: held.state, committed: held.committed ?? null, operationId: id, held });
    }
    return res.status(404).json({ code: "operation_not_found", operationId: id });
  } catch (err) {
    logger.warn({ code: err?.code, context: "roomOperationStatus" }, "Room send outcome unavailable");
    res.set("Retry-After", "3");
    return res.status(503).json({ code: "operation_status_unavailable" });
  }
}

/**
 * POST /verses/chat/operations/:operationId/cancel — the database's fence (cancel_verse_chat_operation_v1):
 * committed (a cancel never undoes a committed send) or cancelled (any later or in-flight write of this
 * operation is refused). A held copy of it is withdrawn as well.
 */
export async function cancelRoomOperationRequest(req, res) {
  const userId = Number(req.user?.id || req.session?.user?.id);
  const id = String(req.params?.operationId || "").toLowerCase();
  if (!userId) return res.status(401).json({ code: "unauthenticated" });
  if (!isRoomOperationId(id)) return res.status(400).json({ code: "invalid_operation_identity" });
  try {
    const answer = await cancelRoomOperation({ userId, id });
    if (answer.state === "committed") return res.json({ contract: ROOM_OPERATION_CONTRACT, state: "committed", committed: true, operationId: id, messageId: answer.messageId });
    const held = await getOwnHeldOperation({ userId, scope: ROOM_OPERATION_HELD_SCOPE, operationId: id });
    if (held?.state === "held" && held.heldId) {
      // The tombstone already refuses its release's write; this closes the held record as the sender's withdrawal.
      await withdrawHeldText({ userId, heldId: held.heldId }).catch((withdrawErr) => {
        logger.warn({ code: withdrawErr?.code, context: "roomOperationCancel" }, "Held copy left for reconciliation (its write is already refused)");
      });
    }
    return res.json({ contract: ROOM_OPERATION_CONTRACT, state: "cancelled", committed: false, operationId: id, cancelledAt: answer.cancelledAt });
  } catch (err) {
    logger.warn({ code: err?.code, context: "roomOperationCancel" }, "Room send cancel unavailable");
    res.set("Retry-After", "3");
    return res.status(503).json({ code: "operation_status_unavailable" });
  }
}

export async function sendChatMessage(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const {
      verseType: rawVerseType,
      channelKey: rawChannelKey,
      content,
      replyToId: rawReplyToId,
      mediaUrl: rawMediaUrl,
      mediaType: rawMediaType,
      verseId: rawSendVerseId,
      // V2 — when room_id is supplied the message is keyed by that room
      // and the legacy (verseType, channelKey) routing is bypassed.
      room_id: rawRoomId,
      // PHASE 11UX — first-class channel id (verse_chat_channels.id).
      // When supplied, the API enforces the channel's write_policy /
      // posting_mode against the requester's role and persists the
      // resulting message with channel_id set.
      channel_id: rawSendChannelId,
    } = req.body || {};
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const channelKey = String(rawChannelKey || "").trim();
    const replyToId = String(rawReplyToId || "").trim() || null;
    // A URL string is not admitted media (contract §1): refused below.
    const mediaUrl = String(rawMediaUrl || "").trim() || null;
    void rawMediaType;
    const effectiveSendVerseId = ctx?.verseId ?? rawSendVerseId ?? null;
    const sendVerseId = effectiveSendVerseId == null
      ? null
      : normalizeChatNumericId(effectiveSendVerseId);
    const hasRoomCoordinate = rawRoomId != null && rawRoomId !== "";
    const hasChannelCoordinate = rawSendChannelId != null && rawSendChannelId !== "";
    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    // PS-FUNC-API-066 (composer-stage-2026-11-01.1): a file staged on attach is consumed by reference, after the
    // complete authority boundary and the keyed receipt check below. Never both staged and uploaded in one send.
    let stagedRoomMedia = null;
    try { stagedRoomMedia = parseComposerStagedMedia("verse_room", req.body?.stagedMedia); }
    catch (stageErr) { return res.status(stageErr.status || 400).json({ error: "Invalid staged attachment", code: stageErr.code || "invalid_attachment_source", traceId }); }
    if (stagedRoomMedia && uploadedFiles.length) {
      return res.status(400).json({ error: "Send the picked file either staged or uploaded, not both.", code: "staged_media_mixed", traceId });
    }

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey && !hasRoomCoordinate && !hasChannelCoordinate) {
      return res.status(400).json({ error: "Missing channelKey, room_id, or channel_id" });
    }
    // CS6-ROOM-RETRY (contract cs6-room-retry): an Idempotency-Key makes this send reliable. Without one,
    // nothing below changes (replacesMessageId alone is refused).
    let roomOperation = null;
    try {
      roomOperation = await requestRoomOperation(req, userId);
      if (roomOperation) Object.defineProperty(req, "__roomOperation", { value: roomOperation, configurable: true });
    } catch (opErr) {
      const known = roomOperationError(opErr);
      if (known) return res.status(known.status).json({ ...known.body, traceId });
      throw opErr;
    }

    const text = String(content || "").trim();
    if (mediaUrl) return sendVerseMediaError(res, mediaError("external_media_unverified"));
    // `verse_chat_messages` holds one media column, and the byte authority
    // binds only that column, so a second file can be neither stored nor
    // served. It is refused with a typed error instead of silently dropped.
    if (uploadedFiles.length > 1) return sendVerseMediaError(res, mediaError("too_many_files"));
    let admissionModeForSend = null;
    // A staged file is admitted at Send exactly as an uploaded one: the same readiness check and the same admission.
    if (uploadedFiles.length || stagedRoomMedia) {
      try {
        admissionModeForSend = await assertVerseMediaAdmissionReady({ surface: VERSE_ADMISSION_SURFACES.VERSE_CHAT });
      } catch (paused) {
        return sendVerseMediaError(res, paused);
      }
    }
    if (!text && !mediaUrl && uploadedFiles.length === 0 && !stagedRoomMedia) {
      return res.status(400).json({ error: "Missing content" });
    }

    let sendIsPredefined = true;
    let sendVerseRow = null;
    let subAcc = null;
    let snapshot = null;
    let resolvedRoomId = null;
    let resolvedChannelId = null;
    let resolvedChannelRow = null;
    let resolvedChannelKey = null;
    let effectiveVerseType = verseType;
    let routing = null;

    if (hasRoomCoordinate || hasChannelCoordinate) {
      const channelSlug = !hasChannelCoordinate && channelKey.includes(":")
        ? channelSlugFromChannelKey(channelKey)
        : null;
      const target = await resolveChannelHubChatAuthority({
        requestVerseId: sendVerseId,
        actorUserId: userId,
        roomId: hasRoomCoordinate ? rawRoomId : null,
        channelId: hasChannelCoordinate ? rawSendChannelId : null,
        channelSlug,
        action: "write",
        requireChannel: hasChannelCoordinate || !!channelSlug,
        replyToMessageId: replyToId,
      });
      sendVerseRow = target.verse;
      sendIsPredefined = target.verse.is_predefined === true || target.verse.owner_user_id == null;
      subAcc = target.senderSubaccount;
      resolvedRoomId = Number(target.room.id);
      resolvedChannelId = target.channel ? Number(target.channel.id) : null;
      resolvedChannelRow = target.channel;
      effectiveVerseType = String(target.verse.template_key || verseType);
      resolvedChannelKey = canonicalChatChannelKey({
        verseId: target.verseId,
        room: target.room,
        channel: target.channel,
      });
      routing = { channelKey: resolvedChannelKey, source: target.channel ? "channel_id" : "room_id", reason: "authoritative_target" };

      if (!sendIsPredefined && !target.channel) {
        let identity;
        try {
          identity = await resolveChannelHubRuntimeIdentity(target.verseId);
        } catch (err) {
          logger.warn({ err, verseId: target.verseId, where: "sendChatMessage.recipeIdentity" }, "Chat recipe identity unavailable");
          return res.status(503).json({ error: "Chat authority unavailable", code: "CHAT_AUTHORITY_UNAVAILABLE", traceId });
        }
        if (!identity.known || identity.isChannelHub) {
          return res.status(400).json({
            error: "Channel Hub chat requires a live channel target",
            code: "CHANNEL_TARGET_REQUIRED",
            traceId,
          });
        }
      }
    } else {
      if (sendVerseId != null) {
        sendVerseRow = await verseModel.fetchVerseById(sendVerseId);
        if (!sendVerseRow || String(sendVerseRow.status || "").toLowerCase() !== "active") {
          return res.status(404).json({ error: "Chat target unavailable", code: "CHAT_TARGET_UNAVAILABLE", traceId });
        }
        sendIsPredefined = sendVerseRow.is_predefined === true || sendVerseRow.owner_user_id == null;
        effectiveVerseType = String(sendVerseRow.template_key || verseType);
      }

      if (!sendIsPredefined && sendVerseId != null) {
        let identity;
        try {
          identity = await resolveChannelHubRuntimeIdentity(sendVerseId);
        } catch (err) {
          logger.warn({ err, verseId: sendVerseId, where: "sendChatMessage.legacyRecipeIdentity" }, "Chat recipe identity unavailable");
          return res.status(503).json({ error: "Chat authority unavailable", code: "CHAT_AUTHORITY_UNAVAILABLE", traceId });
        }
        if (!identity.known || identity.isChannelHub) {
          return res.status(400).json({
            error: "Channel Hub chat requires live room and channel coordinates",
            code: "CHANNEL_TARGET_REQUIRED",
            traceId,
          });
        }
      }

      subAcc = await fetchSubAccountUserForRequest({
        userId,
        verseType,
        verseId: sendVerseId,
        modeOverride: sendIsPredefined ? "predefined" : "self-verse",
      });
      if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

      snapshot = getTrackerFromAccSettings(subAcc.acc_settings || {});
      if (sendIsPredefined && String(verseType).toLowerCase() === AESTHETIC_VERSE_TYPE) {
        const ensured = await ensureTrackerSnapshot({ userId, verseType, traceId, forceRefresh: false });
        if (ensured?.subAcc) subAcc = ensured.subAcc;
        if (ensured?.snapshot) snapshot = ensured.snapshot;
      }

      if (sendVerseId != null) {
        const announcementAtmosphere =
          sendVerseRow?.compiled_payload?.routes?.messages?.features?.[0]?.props?.ui?.atmosphere || null;
        const currentRole = String(subAcc?.membership?.role || "").trim().toLowerCase();
        const isOwner = sendVerseRow?.owner_user_id != null && Number(sendVerseRow.owner_user_id) === Number(userId);
        if (announcementAtmosphere === "announcement" && !sendIsPredefined && !isOwner && currentRole !== "owner") {
          return res.status(403).json({
            error: "Only the verse owner can post in announcement mode.",
            code: "ANNOUNCEMENT_OWNER_ONLY",
            traceId,
          });
        }
      }

      routing = sendIsPredefined && String(verseType).toLowerCase() === AESTHETIC_VERSE_TYPE
        ? resolveChatChannelForSnapshot({ verseType, requestedChannelKey: channelKey, snapshot })
        : { channelKey: String(channelKey), source: "requested", reason: sendIsPredefined ? null : "self_verse_runtime" };
      resolvedChannelKey = scopeChatChannelKey({
        verseId: sendVerseId,
        channelKey: routing?.channelKey || String(channelKey),
        isPredefined: sendIsPredefined,
      });

      if (!sendIsPredefined && sendVerseId != null) {
        const defaultRoom = await verseModel.getDefaultVerseRoom({ verseId: sendVerseId });
        resolvedRoomId = defaultRoom?.id != null ? Number(defaultRoom.id) : null;
      }

      if (replyToId) {
        const replyTarget = await verseModel.getVerseChatMessageById({ messageId: replyToId });
        const wrongLegacyTarget = !replyTarget
          || String(replyTarget.verse_type || "") !== String(effectiveVerseType)
          || String(replyTarget.channel_key || "") !== String(resolvedChannelKey)
          || (resolvedRoomId != null && Number(replyTarget.room_id) !== resolvedRoomId);
        if (wrongLegacyTarget) {
          return res.status(404).json({ error: "Chat target unavailable", code: "CHAT_TARGET_UNAVAILABLE", traceId });
        }
      }
    }

    if (replyToId && !(await filterContactContent([{id:replyToId}], userId, "verse_chat_message")).length)
      return res.status(403).json({error:"Contact is unavailable",code:"blocked_contact",traceId});

    if (!sendIsPredefined) assertRecipeCompatibility(sendVerseRow?.compiled_payload, req.installedClient);

    trackerLog(traceId, "chat_routing", {
      endpoint: "sendChatMessage",
      userId,
      verseType,
      requestedChannelKey: String(channelKey),
      resolvedChannelKey,
      resolvedRoomId,
      source: routing?.source || "requested",
      reason: routing?.reason || null,
    });

    // If the resolved channel belongs to a recipe instance, stamp the
    // message with its id so future drift / disappearance debugging can
    // trace any message back to the recipe it lived inside, even if the
    // channel is later renamed or archived.
    const resolvedRecipeInstanceId = resolvedChannelRow?.recipe_instance_id || null;

    // CS6-ROOM-RETRY: a keyed send that already committed answers from its receipt (the same message, no new
    // write, no upload, no notification). Its target is the receipt's: the room/channel it was written to.
    if (roomOperation) {
      let receipt;
      try { receipt = await roomOperationReceipt(roomOperation); }
      catch (opErr) {
        const known = roomOperationError(opErr);
        if (known) return res.status(known.status).json({ ...known.body, traceId });
        return res.status(503).json({ code: "operation_status_unavailable", traceId });
      }
      if (receipt) return sendRoomOperationReplay(res, roomOperation, receipt, { requestedChannelKey: String(channelKey), traceId });
    }

    // Attachment persistence is deliberately after the complete authority
    // boundary so a denied caller cannot create an orphaned storage object.
    let uploadedMediaUrl = null;
    let uploadedMediaType = null;
    let uploadedStorage = null;
    if (uploadedFiles.length > 0) {
      const primary = uploadedFiles[0];
      const channelFolderKey = String(resolvedChannelKey || channelKey).replace(/[^a-zA-Z0-9_-]/g, "_");
      const folder = `verse/${effectiveVerseType}/chat/${channelFolderKey}`;
      let uploaded;
      try {
        uploaded = await uploadChatAttachmentWithFallback({ req, file: primary, folder });
      } catch (uploadErr) {
        if (sendVerseMediaError(res, uploadErr)) return;
        throw uploadErr;
      }
      uploadedMediaUrl = uploaded?.publicUrl || null;
      uploadedMediaType = normalizeStoredChatMediaType(uploaded?.mediaType || primary?.mimetype);
      uploadedStorage = uploaded;
    } else if (stagedRoomMedia) {
      let staged;
      try {
        [staged] = await resolveComposerMedia({ kind: "verse_room", userId, scope: { verseType: composerVerseType(verseType) }, stagedMedia: stagedRoomMedia });
      } catch (stageErr) {
        if (stageErr?.attachmentBoundary) return res.status(stageErr.status).json({ error: "Staged attachment unavailable", code: stageErr.code, traceId });
        if (sendVerseMediaError(res, stageErr)) return;
        throw stageErr;
      }
      // The same descriptor uploadChatAttachmentWithFallback returns for the multipart path.
      uploadedStorage = {
        publicUrl: staged.publicUrl, mediaType: staged.mime, storageProvider: "supabase",
        storageBucket: staged.bucket, storageObjectKey: staged.objectKey, mediaId: staged.mediaId,
        sha256: staged.sha256, mime: staged.mime, bytes: staged.bytes, mediaClass: staged.mediaClass,
        admissionObject: admissionObjectFromUpload(staged),
      };
      uploadedMediaUrl = staged.publicUrl;
      uploadedMediaType = normalizeStoredChatMediaType(staged.mime);
    }
    const finalMediaUrl = uploadedMediaUrl || null;
    const finalMediaType = uploadedMediaType || null;
    const storedContent = text || (finalMediaUrl ? "[attachment]" : null);
    // Contract §3.3: the row carries its admission and the DB trigger holds it
    // in the insert's transaction. A held message rings no doorbell and is not
    // counted as published until release.
    const mediaAdmission = uploadedStorage?.admissionObject
      ? buildVerseMessageAdmission({
        objects: [uploadedStorage.admissionObject],
        mode: admissionModeForSend || admissionMode(),
        policyVersionId: await activePolicyVersionId(),
        surface: VERSE_ADMISSION_SURFACES.VERSE_CHAT,
      })
      : null;
    const held = Boolean(mediaAdmission);

    const msg = resolvedRoomId != null
      ? await verseModel.sendRoomMessageByRoomId({
          roomId:         resolvedRoomId,
          verseType:      effectiveVerseType,
          channelKey:     resolvedChannelKey,
          senderSubAccId: subAcc.id,
          content:        storedContent,
          replyToId,
          mediaUrl:       finalMediaUrl,
          mediaType:      finalMediaType,
          mediaStorageProvider: uploadedStorage?.storageProvider || null,
          mediaStorageBucket: uploadedStorage?.storageBucket || null,
          mediaStorageObjectKey: uploadedStorage?.storageObjectKey || null,
          channelId:      resolvedChannelId,
          recipeInstanceId: resolvedRecipeInstanceId,
          mediaAdmission,
          operationColumns: roomOperationColumns(roomOperation),
        })
      : await verseModel.sendRoomMessage({
          verseType:      effectiveVerseType,
          channelKey:     resolvedChannelKey,
          senderSubAccId: subAcc.id,
          content:        storedContent,
          replyToId,
          mediaUrl:       finalMediaUrl,
          mediaType:      finalMediaType,
          mediaStorageProvider: uploadedStorage?.storageProvider || null,
          mediaStorageBucket: uploadedStorage?.storageBucket || null,
          mediaStorageObjectKey: uploadedStorage?.storageObjectKey || null,
          mediaAdmission,
          operationColumns: roomOperationColumns(roomOperation),
        });

    if (held) {
      logAdmission({ surface: "verse_chat", objects: [uploadedStorage.admissionObject], outcome: "admitted", held: true });
      requestMediaWorkerDispatch();
      noteMediaAdmissionPending();
    }

    // Write-time moderation for verse chat message
    moderateVerseChatMessage({
      ...msg,
      user_id: userId,
      subaccount_id: subAcc.id,
      content: storedContent,
      chat_id: resolvedChannelKey,
      verse_id: sendVerseId,
      media_admission: msg?.media_admission || mediaAdmission,
    }, {
      verseType: effectiveVerseType,
      verseId: sendVerseId,
    }).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

    // PHASE 5c — the analytics coordinate this write actually landed on.
    //
    // RESOLVED, NOT REQUESTED. `routing` below carries `requestedChannelKey` and
    // `resolvedChannelKey` as separate fields because they can differ, and the
    // response observer that emits `health.message-writes` can only see the
    // request. Stamping here — after routing has decided — is what keeps a
    // message that asked for one channel and landed in another from being
    // counted against the channel it never reached.
    //
    // A send with no resolved channel stamps nothing, and the observer's
    // fold places it in the explicit `none` population rather than dropping it.
    if (resolvedChannelId != null) {
      stampOperationalCoordinate(req, { coordinateKind: "channel", coordinateKey: String(resolvedChannelId) });
    }

    // PHASE 5b — content lifecycle observation, on the same fire-and-forget
    // seam. This is the ONE canonical Channel Hub message writer; the model
    // functions beneath it (`sendRoomMessageByRoomId` / `sendRoomMessage`) are
    // two shapes of the same write and both land here.
    // Track A / A2c — a message is published the moment it is sent; it has no
    // private state to leave. Write-once per message id.
    // A held message is not published yet: the release effect records it.
    if (!held) void noteMessagePublication({
      verseId: sendVerseId,
      messageId: msg?.id,
      userId,
      recipeInstanceId: resolvedRecipeInstanceId,
      publishedAt: msg?.created_at ? new Date(msg.created_at).toISOString() : null,
    });

    observeContentChange({
      verseId: sendVerseId,
      contentKind: CONTENT_KIND.MESSAGE,
      contentId: msg?.id != null ? String(msg.id) : null,
      change: CONTENT_CHANGE.CREATED,
      actorUserId: userId,
      actorSubaccountId: subAcc.id,
      hasMedia: Boolean(finalMediaUrl),
      recipeInstanceId: resolvedRecipeInstanceId,
    });

    // This endpoint is the legacy chat writer. The reliable Channel Hub writer
    // emits at its own commit seam, so emitting here cannot double-notify an
    // idempotent reliable replay. Numeric coordinates come only from the
    // authority/routing work above; channelKey-only legacy lanes deliberately
    // remain polling-only because the frozen topic grammar cannot name them.
    if (!held) {
      emitVerseChatChanged({
        verseId: sendVerseRow?.id ?? sendVerseId,
        roomId: resolvedRoomId,
        channelId: resolvedChannelId,
      });
    }

    return res.json({
      message: withInsertedAdmissionView(projectVerseMessageForResponse(msg), msg, mediaAdmission),
      routing: {
        requestedChannelKey: String(channelKey),
        resolvedChannelKey,
        room_id:    resolvedRoomId,
        channel_id: resolvedChannelId,
        source: routing?.source || "requested",
        reason: routing?.reason || null,
      },
      ...(roomOperation ? { operation: roomOperationStamp(roomOperation, null, { replayed: false }) } : {}),
    });
  } catch (err) {
    // CS6-ROOM-RETRY: the database's answers for a keyed send. The same operation committed meanwhile
    // (23505 on its receipt key): replay it. Every refusal is definite and wrote nothing.
    const roomOperationRequest = req.__roomOperation;
    if (roomOperationRequest && isReceiptReplayConflict(err)) {
      try {
        const receipt = await roomOperationReceipt(roomOperationRequest);
        if (receipt) return sendRoomOperationReplay(res, roomOperationRequest, receipt, { requestedChannelKey: String(req.body?.channelKey || ""), traceId });
      } catch (opErr) {
        const known = roomOperationError(opErr);
        if (known) return res.status(known.status).json({ ...known.body, traceId });
      }
      return res.status(503).json({ code: "operation_status_unavailable", traceId });
    }
    if (roomOperationRequest && isReplacementKeyConflict(err)) {
      return res.status(409).json({ ...roomOperationError({ code: "RMS11", message: "replacement_exists" }).body, traceId });
    }
    const roomRefusal = roomOperationRequest ? roomOperationError(err) : null;
    if (roomRefusal) return res.status(roomRefusal.status).json({ ...roomRefusal.body, traceId });
    // PS-FUNC-API-728: the insert refused a staged file another message or post already consumed; nothing was written.
    // As for the receipt conflict above: if this keyed send's receipt exists, the holder is this same send (a
    // lost-response retry raced its original): replay it. Otherwise the refusal is definite.
    const consumedStage = composerStageConsumedError(err);
    if (consumedStage) {
      if (roomOperationRequest) {
        try {
          const receipt = await roomOperationReceipt(roomOperationRequest);
          if (receipt) return sendRoomOperationReplay(res, roomOperationRequest, receipt, { requestedChannelKey: String(req.body?.channelKey || ""), traceId });
        } catch (opErr) {
          const known = roomOperationError(opErr);
          if (known) return res.status(known.status).json({ ...known.body, traceId });
          return res.status(503).json({ code: "operation_status_unavailable", traceId });
        }
      }
      if (sendVerseMediaError(res, consumedStage)) return;
    }
    if (sendRecipeCompatibilityFailure(res, err)) return;
    const authorityResponse = sendChannelHubChatAuthorityError(res, traceId, err);
    if (authorityResponse) return authorityResponse;
    logger.error({ err, context: 'sendChatMessage' }, 'Failed to send chat message');
    return res.status(500).json({ error: "Failed to send message" });
  }
}

async function resolveOwnedChatMutationTarget(req, existing, traceId) {
  const ctx = req.verseCtx;
  const userId = ctx?.userId ?? req.user?.id;
  const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
  const verseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);
  const requestedRoomId = req.body?.room_id ?? null;
  const requestedChannelId = req.body?.channel_id ?? null;
  const requestedChannelKey = String(req.body?.channelKey || "").trim();

  if (existing.room_id != null) {
    if (requestedRoomId != null && Number(requestedRoomId) !== Number(existing.room_id)) return null;
    if (requestedChannelId != null && Number(requestedChannelId) !== Number(existing.channel_id)) return null;
    const lane = await resolveAuthorizedPresenceLane({
      actorUserId: userId,
      verseId,
      verseType,
      channelKey: requestedChannelKey || existing.channel_key,
      roomId: existing.room_id,
      channelId: existing.channel_id,
      traceId,
    });
    return String(lane.subAcc?.id) === String(existing.sender_subaccount_id) ? lane : null;
  }

  if (!requestedChannelKey) return null;
  const lane = await resolveAuthorizedPresenceLane({
    actorUserId: userId,
    verseId,
    verseType,
    channelKey: requestedChannelKey,
    traceId,
  });
  const sameLane = String(existing.verse_type || "") === String(lane.effectiveVerseType || "")
    && String(existing.channel_key || "") === String(lane.resolvedChannelKey || "");
  return sameLane && String(lane.subAcc?.id) === String(existing.sender_subaccount_id) ? lane : null;
}

async function mutateChatMessage(req, res, operation) {
  const traceId = getTraceId(req, res);
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const messageId = String(req.params?.messageId || "").trim();
    const verseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!isUuidLike(messageId)) {
      return res.status(400).json({ error: "Invalid message target", code: "MESSAGE_TARGET_INVALID" });
    }

    const existing = await verseModel.getVerseChatMessageForMutation({ messageId });
    if (!existing) return res.status(404).json({ error: "Message not found", code: "MESSAGE_NOT_FOUND" });
    const lane = await resolveOwnedChatMutationTarget(req, existing, traceId);
    if (!lane) return res.status(404).json({ error: "Message not found", code: "MESSAGE_NOT_FOUND" });

    const semantic = await verseModel.mutateOwnedVerseChatMessage({
      messageId,
      senderSubAccId: lane.subAcc.id,
      operation,
      content: operation === "edit" ? req.body?.content : null,
    });
    const failure = sendMessageMutationOutcome(res, semantic);
    if (failure) return failure;
    const message = semantic?.result || null;

    if (operation === "edit" && message) {
      moderateVerseChatMessage({
        ...message,
        user_id: userId,
        subaccount_id: lane.subAcc.id,
        chat_id: existing.channel_key,
      }, {
        verseType: existing.verse_type,
        verseId,
      }).catch((err) => logger.error({ err, context: "editChatMessage.moderation" }, "Chat edit moderation hook failed"));
    }
    if (operation === "delete") {
      await cleanupStoredChatMedia(existing, `verse/${existing.verse_type}/chat/`);
    }
    if (verseId) {
      observeContentChange({
        verseId,
        contentKind: CONTENT_KIND.MESSAGE,
        contentId: messageId,
        change: operation === "edit" ? CONTENT_CHANGE.UPDATED : CONTENT_CHANGE.REMOVED,
        actorUserId: userId,
        actorSubaccountId: lane.subAcc.id,
        hasMedia: Boolean(existing.media_url),
        recipeInstanceId: existing.recipe_instance_id || null,
      });
      await recordVerseAuditEvent({
        verseId,
        actorUserId: userId,
        eventType: `message.${operation === "edit" ? "edited" : "deleted"}`,
        entityType: "verse_chat_message",
        entityId: messageId,
        summary: `Chat message ${operation === "edit" ? "edited" : "deleted"} by its sender`,
        metadata: {
          room_id: existing.room_id,
          channel_id: existing.channel_id,
          sender_subaccount_id: lane.subAcc.id,
        },
      });
    }

    return operation === "delete"
      ? res.json({ ok: true, deleted: true, messageId })
      : res.json({ ok: true, message: projectVerseMessageForResponse(message) });
  } catch (err) {
    if (["blocked_contact", "contact_authority_unavailable", "dm_policy_blocked"].includes(err?.code)) return res.status(err.status || 403).json({error:"Contact is unavailable",code:err.code});
    const authorityResponse = sendChannelHubChatAuthorityError(res, traceId, err);
    if (authorityResponse) return authorityResponse;
    logger.error({ err, operation, context: "mutateChatMessage" }, "Failed to mutate chat message");
    return res.status(500).json({ error: `Failed to ${operation} message` });
  }
}

export async function editChatMessage(req, res) {
  return mutateChatMessage(req, res, "edit");
}

export async function deleteChatMessage(req, res) {
  return mutateChatMessage(req, res, "delete");
}

export async function heartbeatChatPresence(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
    const channelKey = String(req.body?.channelKey || "").trim();
    const rawHeartbeatVerseId = ctx?.verseId ?? req.body?.verseId ?? null;
    const heartbeatVerseId = rawHeartbeatVerseId == null
      ? null
      : normalizeChatNumericId(rawHeartbeatVerseId);
    const roomId = req.body?.room_id ?? null;
    const channelId = req.body?.channel_id ?? null;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey && roomId == null && channelId == null) {
      return res.status(400).json({ error: "Missing chat target" });
    }

    const lane = await resolveAuthorizedPresenceLane({
      actorUserId: userId,
      verseId: heartbeatVerseId,
      verseType,
      channelKey,
      roomId,
      channelId,
      traceId,
    });

    await verseModel.upsertChatPresence({
      verseType: lane.effectiveVerseType,
      channelKey: lane.resolvedChannelKey,
      subAccId: lane.subAcc.id,
    });
    // Doorbell only, after the durable heartbeat. The lane is the authority
    // result; never reconstruct a room/channel from the request or channel key.
    emitVersePresenceChanged({
      verseId: lane.verseId,
      roomId: lane.roomId,
      channelId: lane.channelId,
    });
    return res.json({
      ok: true,
      routing: {
        requestedChannelKey: String(channelKey),
        resolvedChannelKey: lane.resolvedChannelKey,
        room_id: lane.target?.room?.id ?? null,
        channel_id: lane.target?.channel?.id ?? null,
        source: lane.routing?.source || "requested",
        reason: lane.routing?.reason || null,
      },
    });
  } catch (err) {
    const authorityResponse = sendChannelHubChatAuthorityError(res, traceId, err);
    if (authorityResponse) return authorityResponse;
    logger.error({ err, context: 'heartbeatChatPresence' }, 'Failed to heartbeat chat presence');
    return res.status(500).json({ error: "Failed to heartbeat presence" });
  }
}

export async function getChatSummary(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query?.verseType);
    const channelKey = String(req.query?.channelKey || "").trim();
    const rawSummaryVerseId = ctx?.verseId ?? req.query?.verseId ?? null;
    const summaryVerseId = rawSummaryVerseId == null
      ? null
      : normalizeChatNumericId(rawSummaryVerseId);
    const roomId = req.query?.room_id ?? null;
    const channelId = req.query?.channel_id ?? null;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey && roomId == null && channelId == null) {
      return res.status(400).json({ error: "Missing chat target" });
    }

    const lane = await resolveAuthorizedPresenceLane({
      actorUserId: userId,
      verseId: summaryVerseId,
      verseType,
      channelKey,
      roomId,
      channelId,
      traceId,
    });

    const senderSubaccountIds = lane.target
      ? await verseModel.listVerseSubAccountIds({ verseId: lane.target.verseId })
      : null;
    const senderSubaccountSet = senderSubaccountIds
      ? new Set(senderSubaccountIds.map((id) => String(id)))
      : null;

    let [latestMessage, presence] = await Promise.all([
      verseModel.getLatestRoomMessage({
        verseType: lane.effectiveVerseType,
        channelKey: lane.resolvedChannelKey,
        roomId: lane.target?.room?.id ?? null,
        channelId: lane.target?.channel?.id ?? null,
        roomOnly: !!lane.target && !lane.target.channel,
        senderSubaccountIds,
      }),
      verseModel.getChatPresenceRow({
        verseType: lane.effectiveVerseType,
        channelKey: lane.resolvedChannelKey,
        subAccId: lane.subAcc.id,
      }),
    ]);

    const unreadCount = await verseModel.countUnreadRoomMessages({
      verseType: lane.effectiveVerseType,
      channelKey: lane.resolvedChannelKey,
      selfSubAccId: lane.subAcc.id,
      after: presence?.last_seen_at || null,
      roomId: lane.target?.room?.id ?? null,
      channelId: lane.target?.channel?.id ?? null,
      roomOnly: !!lane.target && !lane.target.channel,
      senderSubaccountIds,
    });

    if (
      senderSubaccountSet
      && latestMessage?.sender_subaccount_id != null
      && !senderSubaccountSet.has(String(latestMessage.sender_subaccount_id))
    ) {
      latestMessage = null;
    }

    return res.json({
      ok: true,
      summary: {
        unreadCount,
        lastSeenAt: presence?.last_seen_at || null,
        latestMessage: projectVerseMessageForResponse(latestMessage) || null,
        latestMessagePreview: latestMessage?.content || "",
        latestMessageAt: latestMessage?.created_at || null,
      },
      routing: {
        requestedChannelKey: String(channelKey),
        resolvedChannelKey: lane.resolvedChannelKey,
        room_id: lane.target?.room?.id ?? null,
        channel_id: lane.target?.channel?.id ?? null,
        source: lane.routing?.source || "requested",
        reason: lane.routing?.reason || null,
      },
    });
  } catch (err) {
    const authorityResponse = sendChannelHubChatAuthorityError(res, traceId, err);
    if (authorityResponse) return authorityResponse;
    logger.error({ err, context: "getChatSummary" }, "Failed to load chat summary");
    return res.status(500).json({ error: "Failed to load chat summary" });
  }
}

export async function getActiveChatMembers(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query?.verseType);
    const channelKey = String(req.query?.channelKey || "").trim();
    const { windowSec, limit } = req.query;
    const rawMembersVerseId = ctx?.verseId ?? req.query?.verseId ?? null;
    const membersVerseId = rawMembersVerseId == null
      ? null
      : normalizeChatNumericId(rawMembersVerseId);
    const roomId = req.query?.room_id ?? null;
    const channelId = req.query?.channel_id ?? null;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey && roomId == null && channelId == null) {
      return res.status(400).json({ error: "Missing chat target" });
    }

    const lane = await resolveAuthorizedPresenceLane({
      actorUserId: userId,
      verseId: membersVerseId,
      verseType,
      channelKey,
      roomId,
      channelId,
      traceId,
    });

    let rows = await verseModel.getActiveChatMembers({
      verseType: lane.effectiveVerseType,
      channelKey: lane.resolvedChannelKey,
      windowSec: Math.min(Math.max(Number(windowSec || 60), 10), 300),
      limit: Math.min(Number(limit || 50), 200),
    });

    // Presence storage predates relational room/channel columns.  Even with a
    // collision-resistant canonical key, filter every returned identity back
    // through current target-Verse membership so historical/legacy rows cannot
    // expose a foreign subaccount profile.
    if (lane.target) {
      const activeSubaccountIds = new Set(
        (await verseModel.listActiveMembershipSubAccIds({ verseId: lane.target.verseId }))
          .map((id) => String(id)),
      );
      rows = rows.filter((row) => activeSubaccountIds.has(String(row?.id)));
    }

    const users = rows.map((u) => ({
      id: u.id,
      versetype: u.versetype,
      profiledata: u.profiledata || {},
      lastSeenAt: u.last_seen_at,
    }));

    return res.json({
      users: projectMediaDeep(users),
      routing: {
        requestedChannelKey: String(channelKey),
        resolvedChannelKey: lane.resolvedChannelKey,
        room_id: lane.target?.room?.id ?? null,
        channel_id: lane.target?.channel?.id ?? null,
        source: lane.routing?.source || "requested",
        reason: lane.routing?.reason || null,
      },
    });
  } catch (err) {
    const authorityResponse = sendChannelHubChatAuthorityError(res, traceId, err);
    if (authorityResponse) return authorityResponse;
    logger.error({ err, context: 'getActiveChatMembers' }, 'Failed to load active chat members');
    return res.status(500).json({ error: "Failed to load active members" });
  }
}

// ── Wave 3: Explore slot helpers ────────────────────────────────────────

function getExplorePositions(pageSize) {
  // 10% of positions; e.g. for 20 items → [3, 7]; for 30 → [4, 11, 18]
  const count = Math.max(1, Math.floor(pageSize * 0.1));
  const spacing = Math.floor(pageSize / (count + 1));
  const positions = [];
  for (let i = 1; i <= count; i++) {
    positions.push(i * spacing);
  }
  return positions;
}



// ─────────────────────────────────────────────────────────────────────────
// PHASE 2 — Aesthetic Feed served from the bounded candidate primitive.
//
// The legacy path pulls the whole corpus and every candidate's 512-float
// embedding into Node, then ranks there: ~10.5 MB across ~13 blocking round
// trips, measured 2,326-6,524 ms end to end. This path asks the database for a
// ranked page instead: one round trip, ~35 KB, ~57 ms server-side.
//
// It is behind a flag and it is deliberately PARTIAL. It serves the modes it
// can serve faithfully and returns null for everything else, so the legacy
// handler continues to own them. That is the safe shape for an incremental
// cutover: a mode this path does not understand is never silently approximated.
//
// Not served here (falls through to legacy):
//   * search          — needs a CLIP text embedding resolved through the worker
//   * contentFamily   — the SQL primitive has no content-family filter yet
//   * lane            — same
//   * unresolvable seeds — an explicit miss, never a silent taste fallback
// ─────────────────────────────────────────────────────────────────────────

// The bounded candidate path is the CANONICAL feed path. It is not gated on an
// environment variable: a deployment cannot accidentally serve the corpus
// traversal, and there is no configuration in which the 10.5 MB shape is the
// intended one.
//
// PHASE 7 removed the legacy corpus traversal and both fallbacks that led to
// it. What each one turned out to be, now that they are gone:
//
//   * The ERROR FALLBACK was always transitional. A throw inside the candidate
//     path used to log and quietly serve the request the old way, which meant a
//     broken fast path still answered — no alarm, no error rate, just seconds of
//     latency nobody could attribute. Failures are now real failures.
//
//   * The MODE FALLBACK shrank to nothing as each "genuinely unsupported" mode
//     turned out to be supported. contentFamily was a SQL filter. search needed
//     the worker call moved, not a different corpus. lane was a soft hashtag
//     filter that never needed 1,000 rows. Tag seeds rode a keyword vector that
//     is empty on 100% of new posts.
//
// One decline remains, and it is a real one: a seed reference that resolves to
// no vector. It answers 400. The legacy path answered it by ranking with the
// viewer's taste embedding while the chosen label stayed on screen — which is
// not a fallback, it is a wrong answer delivered confidently.

/** How many times the page may be re-selected with a wider budget when the
 *  Node authority pass removes rows. Bounded so a hostile visibility state
 *  cannot turn one request into unbounded work. */
const FEED_WIDENING_MAX_PASSES = 2;

/** Covers a cold embedding-worker start (measured ~12 s model load). Only the
 *  first search after the worker idles pays it; the rest hit the cached
 *  history embedding. */
const SEARCH_EMBED_TIMEOUT_MS = Number(process.env.SEARCH_EMBED_TIMEOUT_MS || 15000);
const FEED_WIDENING_FACTOR = 3;

/**
 * Decide which candidate mode (if any) can serve this request.
 * Returns null when the legacy path must handle it.
 */
/**
 * The soft hashtag filter, lifted verbatim from the legacy pool path.
 *
 * "Soft" is the load-bearing word and it is the legacy semantics exactly: if
 * NOTHING matches the tag, the filter is skipped entirely rather than returning
 * an empty feed. A lane is a lens on the feed, not a hard predicate — a lane
 * nobody has posted to yet shows the feed, not a void.
 */
function applySoftTagFilter(rows, softTags) {
  if (!Array.isArray(softTags) || softTags.length === 0) return rows;
  const wanted = new Set(softTags);
  const matched = rows.filter((post) => {
    const raw = post?.hashtags ?? post?.tags ?? null;
    let tags = [];
    if (Array.isArray(raw)) tags = raw;
    else if (typeof raw === "string") tags = raw.split(",");
    for (const t of tags) {
      const norm = String(t).replace(/^#/, "").trim().toLowerCase();
      if (norm && wanted.has(norm)) return true;
    }
    return false;
  });
  return matched.length > 0 ? matched : rows;
}

/**
 * The verse id a CANDIDATE PRIMITIVE may filter on.
 *
 * Every primitive applies `AND (p_verse_id IS NULL OR p.verse_id = p_verse_id)`,
 * so whatever is passed here must match how posts actually store their verse
 * key. Those two things are not the same value:
 *
 *   - A SELF-VERSE stores the numeric instance id: verse_id = '238'.
 *   - A PREDEFINED verse stores the TEMPLATE: the 2,989 Aesthetics posts carry
 *     verse_id = 'aesthetics', not '1'.
 *
 * The runtime context cannot tell them apart, because it classifies purely on
 * presence: `mode = verseId != null ? "self-verse" : "predefined"`. The
 * Aesthetics verse is predefined AND has row id 1, and the client sends that
 * id — so the primitive filtered verse_id = '1', which matches exactly ONE row
 * out of 3,024. The feed answered 200 with zero items and the UI rendered
 * "No posts yet." on a verse holding three thousand posts.
 *
 * The legacy pool never had this bug: fetchSelfVerseFeedPool checked
 * verseIsPredefined() and dropped the id. That check did not come across when
 * the candidate path was cut over. This restores it, in one place, for every
 * primitive that takes a verse id.
 *
 * Returns null for a predefined verse — verse_type already scopes it correctly.
 */
async function resolveCandidateVerseId(numericVerseId) {
  const id = normalizeRuntimeVerseId(numericVerseId);
  if (id == null) return null;
  try {
    return (await verseIsPredefined(id)) ? null : id;
  } catch {
    // Fail OPEN to the template scope. A wrong id returns an empty feed; no id
    // returns a correctly scoped one.
    return null;
  }
}

function resolveFeedCandidateMode({
  effectiveSort,
  aestheticId,
  seedId,
  seedKind,
  seedPostId,
  seedTextStr,
  seedTagsArr,
  requestedContentFamily,
  lane,
}) {
  // contentFamily is now filtered IN SQL. It must not decline: every self-verse
  // declares a feedFamily in its compiled manifest (measured: 29 text_image,
  // 17 text_only, 14 image_dominant, none without), and `requestedContentFamily`
  // falls back to that declaration — so declining on it sent EVERY self-verse
  // to the legacy corpus traversal while appearing to affect only explicit
  // client filters.
  // lane USED to decline to the legacy corpus pull. It never needed to: the
  // legacy implementation was a soft hashtag post-filter over the pool, which
  // applies just as well to a bounded candidate set. Carried over verbatim
  // below as `softTags`, so lane keeps its exact meaning without a 1,000-row
  // traversal behind it.
  const laneTag = lane && String(lane).trim() ? String(lane).trim() : null;

  // Free-text search IS supported: the query embedding is resolved through the
  // embedding worker (cache-or-compute) and handed to the primitive as
  // `p_query_emb`. It used to decline because the worker resolution lived
  // inline in the legacy handler.
  //
  // Tag-only seeds used to decline to the legacy keyword-vector lane. That lane
  // reads `aesthetic_vec`, which is EMPTY on 100% of the newest cohort (measured:
  // 21/21 rows in 2026-09) and 5.6% of the corpus overall — so the behavior being
  // "preserved" already returned nothing for recent posts and decays further every
  // day. Declining to it is not preserving a feature, it is preserving a bug and
  // paying a full-corpus traversal for it.
  //
  // Tags are therefore applied the same way lane is: a soft hashtag match over
  // bounded candidates. Literal, explainable, and honest about what it does.
  // No client sends seedTags to this endpoint today (verified across the
  // frontend), so this changes nothing a user can currently reach.
  const seedTagList = Array.isArray(seedTagsArr)
    ? seedTagsArr.map((t) => String(t || '').replace(/^#/, '').trim().toLowerCase()).filter(Boolean)
    : [];

  // One soft filter carrying both coordinates. Empty means "no filter".
  const softTags = [...new Set([...(laneTag ? [laneTag.toLowerCase()] : []), ...seedTagList])];

  const isSearch =
    String(seedKind || "").toLowerCase() === "search" ||
    (!seedPostId && Boolean(seedTextStr && seedTextStr.length > 0));
  if (isSearch) return { mode: "search", searchText: seedTextStr, softTags };

  if (effectiveSort === "latest") return { mode: "latest", softTags };

  // "More like this post" is a similarity query seeded by the post itself.
  if (seedPostId) return { mode: "related", seedPostId, softTags };

  // A named aesthetic. parseSeedRef normalizes the legacy synthetic `seed_`
  // prefix — the live seed_key is `scene`, never `seed_scene` — and recognizes
  // emergent keys, which the legacy path could not resolve at all.
  const rawSeed = seedId || aestheticId;
  if (rawSeed) {
    const parsed = parseSeedRef({ seedId: rawSeed, seedKind });
    if (!parsed.ok) return null;
    if (parsed.seed.kind === SEED_KINDS.SEARCH) return null;
    return { mode: "aesthetic", seedKey: parsed.seed.seedKey, requestedSeed: parsed.seed, softTags };
  }

  return { mode: "for_you", softTags };
}

/**
 * The relevance floor for an EXPLICITLY chosen aesthetic.
 *
 * Measured cosine similarity to the seed vector, by how much content the
 * aesthetic actually has:
 *
 *   streetwear   87 posts   top-1 0.350   top-12 0.296
 *   goth         85         0.349         0.316
 *   cottagecore  36         0.333         0.293
 *   y2k          11         0.302         0.277
 *   signal_loss   5         0.323         0.239
 *   brick_gothic  1         0.271         0.199
 *   old_money     0         0.250         0.226
 *   art_studio    0         0.256         0.209
 *
 * A rich aesthetic still holds ~0.29+ at rank 12; one with no content is at
 * 0.226 or below. 0.26 sits in that gap, and the resulting counts land almost
 * exactly on real depth (old_money 0, brick_gothic 1, signal_loss 7).
 *
 * Without it the KNN returns the nearest N rows however far away they are, so
 * picking "Old Money" — which has zero matching posts — returned twelve posts
 * that were simply the least-unrelated things in the corpus. Twelve wrong
 * answers presented as a filter result is worse than none, because the user
 * cannot tell the aesthetic is empty.
 *
 * Applied ONLY to an explicit aesthetic choice. `for_you` has no stated intent
 * and must keep returning a full page.
 */
const AESTHETIC_FILTER_MIN_SIMILARITY = Number(
  process.env.AESTHETIC_FILTER_MIN_SIMILARITY || 0.26,
);

/** The content family a candidate request must filter on, if any. */
function contentFamilyForCandidates(requestedContentFamily) {
  return requestedContentFamily || null;
}

/**
 * Serve a feed page from `verse_feed_candidates_v1`.
 *
 * @returns {Promise<object|null>} the response body, or null if this path
 *   declines the request and the legacy handler should serve it.
 */
/** 2.2.19n S7.3: Map<post id, { like_count, comment_count, share_count, view_count }> from the engagement read. */
async function canonicalFeedCounts(viewerId, rows) {
  const out = new Map();
  try {
    const { rows: counts, available } = await readEngagementCounts(viewerId, (rows || []).map((row) => row?.id));
    if (!available) return out;
    for (const [id, c] of counts) {
      out.set(id, {
        like_count: Number(c.like_count) || 0,
        comment_count: Number(c.comment_count) || 0,
        share_count: Number(c.share_count) || 0,
        view_count: Number(c.view_count) || 0,
      });
    }
  } catch (err) {
    logger.warn({ err: { code: err?.code }, context: "verseFeed.canonicalCounts" }, "Feed counts kept from the candidate read");
  }
  return out;
}

async function serveFeedFromCandidates({
  ctx, req, obs, traceId, subAcc, manifest,
  effectiveSort, aestheticId, seedId, seedKind, seedPostId, seedTextStr,
  seedTagsArr, requestedContentFamily, lane, pageSize, cursor, excludeSet,
}) {
  const selection = resolveFeedCandidateMode({
    effectiveSort, aestheticId, seedId, seedKind, seedPostId, seedTextStr,
    seedTagsArr, requestedContentFamily, lane,
  });
  if (!selection) return null;
  // PS-SAFE-API-014 (16-7): no personalised feed for a 16-17 account unless a
  // linked parent allowed it. "For you" ranks by the viewer's taste, so it
  // serves latest instead (unreadable rules: latest). A search, a chosen
  // aesthetic or "more like this" is the viewer's own request and stays.
  // 2.2.19: nor for any account whose own Personalization or Taste Learning is off (its learned taste stays, unused).
  if (selection.mode === "for_you") {
    const ordering = await personalOrderingFor(ctx.userId);
    const served = feedModeFor(selection.mode, { personalization: ordering.personalization });
    selection.mode = served.mode;
    selection.personalizationOff = served.personalizationOff;
    selection.personalizationOffReason = ordering.reason;
  }

  const userId = ctx.userId;
  const verseType = ctx.verseType;
  // NOT ctx.verseId directly — see resolveCandidateVerseId. A predefined
  // verse's row id is not a post verse_id, and passing it empties the feed.
  const numericVerseId = await resolveCandidateVerseId(ctx.verseId ?? null);

  // Search needs a CLIP text embedding. Cache-or-compute, exactly as the legacy
  // path did: reuse a stored history embedding when the same query was searched
  // before, otherwise embed once through the worker. If the worker is
  // unreachable the request DECLINES rather than silently ranking by taste —
  // returning the viewer's own taste under a search box is the same class of
  // defect as showing an aesthetic label over unrelated posts.
  let searchEmbedding = null;
  if (selection.mode === "search") {
    try {
      const queryNorm = String(selection.searchText || "").toLowerCase().replace(/\s+/g, " ").trim();
      const cached = await verseModel.findSearchHistoryByNorm(subAcc.id, verseType, queryNorm);
      searchEmbedding =
        (cached?.meta && Array.isArray(cached.meta.query_emb) && cached.meta.query_emb.length >= 32
          ? cached.meta.query_emb
          : null)
        || parseVectorLiteral(cached?.query_emb)
        || null;

      if (!searchEmbedding && selection.searchText) {
        // The embedding worker is scale-to-zero, and a cold start loads the
        // CLIP model: measured ~12 s. The default 6 s timeout therefore expires
        // on the FIRST search after the worker idles, and the legacy path — which
        // uses the same 6 s default — then falls back to ranking by the viewer's
        // taste. That silently serves someone their own taste under a search box,
        // which is the defect class this reconstruction exists to remove.
        //
        // So the search path gets a timeout that actually covers a cold start.
        // The cost lands on one request after idle; every subsequent search
        // reuses the cached history embedding and never calls the worker at all.
        searchEmbedding = await obs.track(
          "search.embed",
          () => embedTextViaWorker(selection.searchText, { traceId, timeoutMs: SEARCH_EMBED_TIMEOUT_MS }),
          { roundTrips: 1 },
        );
        if (searchEmbedding && cached?.id) {
          verseModel.updateSearchHistoryEntry(cached.id, {
            meta: { ...(cached.meta || {}), query_emb: searchEmbedding },
          }).catch(() => { /* caching is best-effort; ranking already has it */ });
        }
      }
    } catch (err) {
      logger.warn(
        { err, context: "serveFeedFromCandidates.searchEmbed", traceId, verseType },
        "Search embedding resolution failed; declining to the legacy path",
      );
      searchEmbedding = null;
    }
    if (!searchEmbedding) {
      // Declining here would hand the request to a path that retries the same
      // failing call and then ranks by taste — twice the wait for a wrong
      // answer. Serve the honest thing instead: recency, with an explicit state
      // saying the query could not be understood. A client can then say
      // "search is unavailable" rather than presenting taste results as matches.
      obs.count("candidates.search_unresolved", 1);
      logger.warn(
        { context: "serveFeedFromCandidates.searchUnavailable", traceId, verseType },
        "Search embedding unavailable; serving recency with an explicit state rather than ranking by taste",
      );
      selection.mode = "latest";
      selection.searchUnavailable = true;
    }
  }

  const cur = b64urlDecode(cursor);
  const cursorScore = cur && typeof cur.s === "number" ? Number(cur.s) : null;
  const cursorId = cur && cur.i != null ? String(cur.i) : null;

  // The seed existence check rides ALONGSIDE the followed-ids read, so proving
  // the seed is real costs no wall-clock time.
  //
  // Why it is needed at all: parseSeedRef validates the SHAPE of a seed
  // reference, not its existence — "__nonsense__" is a perfectly well-formed
  // canonical key. The primitive then looks it up, finds nothing, and degrades
  // to chronological, which is the right thing to do with no vector. But it has
  // no way to SAY so, and the response still carried `mode: "aesthetic"` and
  // `seedApplied: true`. A client would show the seed's label over rows that
  // were never ranked against it — label A, vector B, which is the exact defect
  // class this reconstruction exists to remove, arriving through the one door
  // nobody had checked.
  const needsSeedProof = selection.mode === "aesthetic" && Boolean(selection.seedKey);
  const [followedIds, seedRow, excludeIds] = await Promise.all([
    obs.track(
      "candidates.followed",
      () => verseModel.getFollowedSubaccountIds(userId, verseType).catch(() => []),
      { roundTrips: 1 },
    ),
    needsSeedProof
      ? obs.track(
          "candidates.seedProof",
          () => verseModel.resolveSeedKeyExists(verseType, selection.seedKey).catch(() => null),
          { roundTrips: 1 },
        )
      : Promise.resolve(null),
    obs.track(
      "candidates.exclusions",
      () => resolveFeedExclusions({ excludeSet, subAcc, verseType, traceId }),
      { roundTrips: 2 },
    ),
  ]);

  if (needsSeedProof && !seedRow) {
    // Decline rather than serve. The caller answers 400: an unrecognized
    // filter is a real answer, and it is the only one that cannot mislead.
    obs.count("candidates.unresolved_seed", 1);
    logger.warn(
      { context: "serveFeedFromCandidates.unresolvedSeed", traceId, verseType, seedKey: selection.seedKey },
      "Seed reference parsed but resolves to no seed row; declining rather than serving unranked rows under its label",
    );
    return null;
  }

  let budget = Math.max(pageSize * 4, 200);
  let accepted = [];
  let rawCount = 0;
  let passes = 0;

  // Widening loop. The database filter is deliberately no stricter than the
  // Node authority, so the authority pass can only remove rows. When it removes
  // enough to under-fill the page, re-select with a wider budget rather than
  // returning a short page.
  for (let pass = 0; pass <= FEED_WIDENING_MAX_PASSES; pass++) {
    passes = pass + 1;
    const rows = await obs.track(
      FEED_STAGES.CANDIDATE_SELECTION,
      () => verseModel.fetchFeedCandidates({
        userId,
        subaccountId: subAcc.id,
        verseType,
        mode: selection.mode,
        verseId: numericVerseId,
        limit: pageSize,
        candidateBudget: budget,
        seedKey: selection.seedKey ?? null,
        seedPostId: selection.seedPostId ?? null,
        queryEmbedding: searchEmbedding,
        excludeIds,
        cursorScore,
        cursorId,
        followedSubaccountIds: followedIds,
        contentFamily: contentFamilyForCandidates(requestedContentFamily),
        // Only an explicit aesthetic choice carries a floor. Below it the page
        // is deliberately short — "still growing" is the truthful answer for an
        // aesthetic nobody has posted to yet.
        minScore: selection.mode === "aesthetic" ? AESTHETIC_FILTER_MIN_SIMILARITY : null,
      }),
      { roundTrips: 1, rows: (r) => (Array.isArray(r) ? r.length : 0) },
    );
    rawCount = rows.length;

    // THE AUTHORITY PASS. SQL optimized the candidate set; Node decides.
    // Account privacy and mutual-follow live here and only here.
    accepted = await obs.track(
      FEED_STAGES.VISIBILITY,
      async () => filterPostsByPrivateAccess({ posts: await readableCandidateRows(rows, subAcc), viewerSubAcc: subAcc, verseType }),
      { roundTrips: 2, rows: (r) => (Array.isArray(r) ? r.length : 0) },
    );

    // The lane/tag lens applies AFTER authority and INSIDE the loop: a page
    // thinned by the filter widens the budget rather than being served short.
    // The legacy path filtered a fixed 1,000-row pool and could not widen.
    accepted = applySoftTagFilter(accepted, selection.softTags);

    if (accepted.length >= pageSize || rows.length < pageSize) break;
    budget = Math.min(budget * FEED_WIDENING_FACTOR, 1000);
  }

  obs.count("candidates.widening_passes", passes);
  obs.count("candidates.rejected_by_authority", Math.max(0, rawCount - accepted.length));

  const page = accepted.slice(0, pageSize);

  const nextCursor = page.length >= pageSize
    ? b64urlEncode({
        s: Number(page[page.length - 1].score || 0),
        i: String(page[page.length - 1].id),
        n: Date.now(),
      })
    : null;

  // 2.2.19n S7.3 (owner: "they reflect the actual posts stats in its own verse truthfully not two different values"):
  // the counts come from the one engagement read every other surface uses (likes by people the reader may see,
  // visible comments with their replies, shares, views), not the candidate query's own tallies.
  const canonical = await canonicalFeedCounts(userId, page);
  const items = page.map((row) => withFeedV2Aliases({
    ...row,
    ...(canonical.get(String(row.id)) || {}),
    reasonTags: row.top_aesthetic ? [row.top_aesthetic] : [],
  }));

  // Unchanged from the legacy path: impressions are written after the response
  // is composed, never on the critical path.
  setImmediate(async () => {
    try {
      await verseModel.batchInsertImpressions(items.map((item, index) => ({
        user_id: userId,
        post_id: String(item.id),
        shown_at: new Date().toISOString(),
        feed_position: index,
        engaged: false,
      })));
    } catch (impErr) {
      logger.warn({ err: impErr, context: "serveFeedFromCandidates.impressionWrite" }, "Failed to write feed impressions");
    }
  });

  const responseItems = isReaderManifest(manifest)
    ? await enrichReaderFeedItemsMetadata(items)
    : isShowcaseManifest(manifest)
      ? await enrichShowcaseFeedItemsMetadata(items)
      : isCollectionAtlasManifest(manifest)
        ? await enrichCollectionAtlasFeedItemsMetadata(items)
        : isDiscoveryLoopManifest(manifest)
          ? await enrichDiscoveryLoopFeedItemsMetadata(items)
          : items;

  // Every manifest, because the blur lives in the shared feed card — and now
  // also the age decision, because the blur was never an access control and
  // said so. `applyContentAccess` keeps a restricted body out of the payload
  // entirely for a viewer who may not have it, and still emits `sensitive` for
  // one who may, so the card's existing blur and `feed.showSensitive` keep
  // working unchanged.
  const access = await applyContentAccess(responseItems, req);
  // PLATFORM-SWEEP 2.2.8: a curated (Pexels) post carries its credit (`curation`, contract seed_curation_v1).
  const withSensitivity = await attachSeedCuration(access.items, { traceId });

  return {
    items: withSensitivity,
    nextCursor,
    meta: {
      // Existing fields keep their meaning so the client needs no change.
      seedApplied: selection.mode === "aesthetic" || selection.mode === "related",
      seedTop: selection.seedKey ? [selection.seedKey] : null,
      totalPosts: rawCount,
      clipApplied: selection.mode !== "latest",
      clipUsedCount: rawCount,
      clipCoverage: rawCount ? 1 : 0,
      querySource:
        selection.mode === "related" ? "seedPost"
        : selection.mode === "aesthetic" ? "seed"
        : selection.mode === "latest" ? "none"
        : "taste",
      curatedBlendEnabled: false,
      curatedBlendCount: 0,
      // Additive, versioned provenance. New fields only — nothing existing changed.
      ranking: {
        contract: "verse_feed_candidates_v1",
        version: 1,
        mode: selection.mode,
        ...(selection.searchUnavailable ? { searchState: "embedding_unavailable" } : {}),
        ...(selection.personalizationOff ? { personalization: selection.personalizationOffReason || "off_minor_mode" } : {}),
        contentFamily: contentFamilyForCandidates(requestedContentFamily),
        candidateBudget: budget,
        wideningPasses: passes,
        rejectedByAuthority: Math.max(0, rawCount - accepted.length),
        ...(selection.mode === "aesthetic"
          ? { minSimilarity: AESTHETIC_FILTER_MIN_SIMILARITY, relevanceOrdered: true }
          : {}),
        ...(selection.softTags?.length ? { softTags: selection.softTags } : {}),
      },
    },
  };
}

export async function getFeed(req, res) {
  const traceId = (req.headers["x-request-id"] || `tr_${Date.now()}_${Math.random().toString(16).slice(2)}`).toString();
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  // PHASE-0 (pipeline reconstruction): one compact observation per request.
  // Measurement only — nothing here changes what this handler returns.
  const obs = beginFeedObservation({
    surface: "getFeed",
    traceId,
    verseType: req.verseCtx?.verseType,
    verseId: req.verseCtx?.verseId,
    userId: req.verseCtx?.userId,
  });

  try {
    await refreshAestheticsIfNeeded();

    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const verseType = ctx?.verseType;
    const numericVerseId = ctx?.verseId ?? null;

    const {
      aestheticId,
      limit = 60,
      seedText,
      seedTags,
      excludeIds,
      cursor,
      seedId,
      seedKind,
      sort,
      lane,
      contentFamily,
    } = req.query;

    // PHASE-5: read the manifest's declared feed family. If the request did
    // not pin a contentFamily, the manifest provides the verse's declared
    // default. The manifest is `null` for predefined rows that pre-date
    // Phase 5; in that case we keep the legacy "no implicit default" path.
    const manifest = await ensureManifest(ctx);
    const manifestFeedFamily = manifest?.runtime?.feedFamily || null;

    // PHASE-6: read the declared `feed.sort` behavior policy. When the
    // client did not pin a `sort` query, the manifest's `defaultSort`
    // becomes the effective sort. Predefined rows with no manifest fall
    // back to legacy behavior (sort defaults to undefined → trending by
    // ranking). `effectiveSort` normalizes case and is the single sort
    // value consulted by every downstream branch in this handler.
    const feedSortPolicy = await resolveBehavior(ctx, "feed.sort");
    const declaredDefaultSort = feedSortPolicy?.defaultSort || null;
    const clientSort = typeof sort === "string" && sort.trim()
      ? sort.trim().toLowerCase()
      : null;
    const effectiveSort = clientSort || declaredDefaultSort || null;

    // V2 — explicit content_family filter (for video_short rail, text_only reader, etc.)
    const requestedContentFamily =
      typeof contentFamily === "string" && FEED_V2_CONTENT_FAMILIES.has(contentFamily)
        ? contentFamily
        : (manifestFeedFamily && FEED_V2_CONTENT_FAMILIES.has(manifestFeedFamily) ? manifestFeedFamily : null);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const subAcc = await ensureSubaccount(ctx);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    // PHASE 7: the bounded candidate path IS the feed.
    //
    // What stood here until now was a ~620-line full-corpus traversal: fetch up
    // to 1,000 posts (PostgREST caps there, so 66% of the corpus was invisible
    // to it), fetch every candidate's feature row including two vector(512)
    // columns — ~10.5 MB — and rank them in Node while the HNSW indexes sat
    // unused. It is deleted, along with the fallback that guarded it.
    //
    // Nothing falls back any more, and that is the point. A silent fallback is
    // how a broken fast path stays invisible: the request still answers, so no
    // alarm fires, and the only symptom is the multi-second latency this whole
    // reconstruction existed to remove. A failure here is now a real failure.
    const cSeedTags = typeof seedTags === "string"
      ? seedTags.split(",").map((x) => x.replace(/^#/, "").trim()).filter(Boolean)
      : [];
    const cSeedText = typeof seedText === "string" ? seedText.trim() : "";
    const cSeedPostMatch = cSeedText.match(/^__post:(\d+)$/);
    const cExclude = new Set(
      typeof excludeIds === "string"
        ? excludeIds.split(",").map((x) => String(x).trim()).filter(Boolean)
        : [],
    );

    const body = await serveFeedFromCandidates({
      ctx, req, obs, traceId, subAcc, manifest,
      effectiveSort,
      aestheticId,
      seedId,
      seedKind,
      seedPostId: cSeedPostMatch ? Number(cSeedPostMatch[1]) : null,
      seedTextStr: cSeedPostMatch ? "" : cSeedText,
      seedTagsArr: cSeedTags,
      requestedContentFamily,
      lane,
      pageSize: Math.max(6, Math.min(96, Number(limit) || 60)),
      cursor,
      excludeSet: cExclude,
    });

    if (!body) {
      // The one remaining decline: a seed reference that cannot be resolved to
      // a real vector. The legacy path "handled" this by ranking with the
      // viewer's taste embedding while the chosen label stayed on screen —
      // label A over vector B, the precise defect this reconstruction removed.
      // Saying so is the honest answer; quietly showing someone their own taste
      // under another name is not.
      obs.count("candidates.unresolved_seed", 1);
      obs.finish({ path: "candidates", declined: true });
      return sendError(res, traceId, 400, "Unrecognized feed selection");
    }

    obs.count("returned", body.items.length);
    try { obs.bytes(JSON.stringify(body).length); } catch { /* sizing is best-effort */ }
    obs.finish({ path: "candidates" });
    return res.json(body);
  } catch (err) {
    obs.finish({ failed: true });
    logger.error({ err, context: 'getFeed' }, 'Failed to fetch feed');
    return res.status(500).json({ error: "Failed to fetch feed" });
  }
}

export async function logFeedEvent(req, res) {
  const traceId = getTraceId(req, res);

  try {
    await refreshAestheticsIfNeeded();
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const {
      verseType: rawVerseType,
      verseId: rawVerseId,
      postId,
      eventType,
      sessionId,
      weight,
      meta,
    } = req.body;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(rawVerseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized", traceId });
    if (!verseType) return res.status(400).json({ error: "Missing verseType", traceId });
    if (!eventType) return res.status(400).json({ error: "Missing eventType", traceId });

    const isExplorePick = eventType === "explore_pick";

    if (!isExplorePick && !postId) {
      return res.status(400).json({ error: "Missing postId", traceId });
    }
    // PS-FUNC-API-120: a post id is a positive integer (rora_posts.id). A client-side placeholder such as
    // `local:<uuid>` (a post shown to its author before its create confirmed) is a client error: answer 400 with the
    // existing shape instead of failing inside the bigint insert and answering 500.
    if (!isExplorePick && !/^[1-9][0-9]{0,18}$/.test(String(postId).trim())) {
      return res.status(400).json({ error: "Invalid postId", traceId });
    }

    const subAcc = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType", traceId });

    // ── Moderation: skip event logging for moderated content ──
    if (postId) {
      try {
        const repoMod = await import("../moderationArch/moderation/repository.js");
        const modState = await repoMod.getSubjectState("post", String(postId));
        if (modState && modState.visibility_state !== "visible") {
          return res.json({ ok: true, skipped: true, reason: "content_moderated", traceId });
        }
      } catch {
        // Non-fatal: proceed if moderation check fails
      }
    }

    // event log
    try {
      await verseModel.insertFeedEvent({
        subAccId: subAcc.id,
        verseType,
        postId: postId || null,
        sessionId,
        eventType,
        weight,
        meta,
      });
    } catch (e) {
      logger.warn({ err: e, context: "verseService.logFeedEvent", traceId, verseType, eventType }, "Feed event insert failed");
    }

    // Wave 3: Mark impression as engaged (fire-and-forget)
    if (postId) {
      verseModel.markImpressionEngaged(userId, String(postId)).catch(() => {});
    }

    // Wave 3: Log explore slot engagement (fire-and-forget)
    if (postId && meta?._is_explore) {
      const postAesthetic = meta?.top_aesthetic || null;
      verseModel.insertExploreEngagementTripwire({
        user_id: userId,
        post_id: String(postId),
        post_aesthetic: postAesthetic,
        event_type: eventType,
        was_explore_slot: true,
      }).catch(() => {});
    }

    // PS-SAFE-API-014 (16-7), 2.2.19: the event is kept; its taste is learned at
    // every age unless a linked parent turned learning off for a teen.
    if (!(await minorModeOrDefault(userId)).tasteLearning) {
      return res.json({ ok: true, traceId, tasteUpdated: false });
    }

    // taste update (keyword vec)
    const profile = await verseModel.getFeedUserProfile(subAcc.id, verseType);
    const oldTaste = profile?.taste_vec || emptyVec();

    let targetVec = null;

    if (isExplorePick) {
      const seedTextRaw = typeof meta?.seedText === "string" ? meta.seedText : "";
      const seedText = seedTextRaw.trim();

      const seedTagsArr = Array.isArray(meta?.seedTags)
        ? meta.seedTags.map(String).map((s) => s.trim()).filter(Boolean)
        : (typeof meta?.seedTags === "string"
            ? meta.seedTags.split(",").map((s) => s.trim()).filter(Boolean)
            : []);

      // NEW: handle emergent post-seed (seedText="__post:<id>")
      const seedPostId = parseSeedPostId(seedText);

      if (seedPostId) {
        // Prefer stored aesthetic_vec for the seed post (fast + consistent)
        try {
          const seedFeats = await verseModel.getFeedPostFeatures([seedPostId], verseType);
          targetVec = seedFeats?.[0]?.aesthetic_vec || null;
        } catch (_) {
          targetVec = null;
        }

        // Fallback: compute from the post itself if missing
        if (!targetVec) {
          try {
            const seedPost = await loadPostForViewer(seedPostId);
            if (seedPost) {
              targetVec = computeAestheticVec(seedPost);
              // best-effort cache
              try {
                await verseModel.upsertFeedPostFeatures({
                  postId: seedPostId,
                  verseType,
                  aestheticVec: targetVec,
                  topAesthetics: topAesthetics(targetVec, 3),
                });
              } catch (e) {
                logger.warn({ err: e, context: "verseService.logFeedEvent", traceId, verseType, postId: seedPostId }, "Seed post feature cache update failed");
              }
            }
          } catch (e) {
            logger.warn({ err: e, context: "verseService.logFeedEvent", traceId, verseType, postId: seedPostId }, "Seed post vector fallback failed");
          }
        }

        if (!targetVec) targetVec = emptyVec();
      }else{
        const hasSignals = (seedText && seedText.length > 0) || seedTagsArr.length > 0;
        if (hasSignals) {
          targetVec = computeAestheticVec({ text_content: seedText, hashtags: seedTagsArr });
        } else {
          targetVec = emptyVec();
        }
      }
    } else {
      const feats = await verseModel.getFeedPostFeatures([postId], verseType);
      targetVec = feats?.[0]?.aesthetic_vec || null;

      if (!targetVec) {
        const post = await loadPostForViewer(postId);
        if (post) {
          targetVec = computeAestheticVec(post);
          try {
            await verseModel.upsertFeedPostFeatures({ postId, verseType, aestheticVec: targetVec });
          } catch (_) {}
        }
      }

      if (!targetVec) targetVec = emptyVec();
    }

    if (!targetVec) {
      return res.json({ ok: true, traceId, tasteUpdated: false });
    }

    const alpha = eventAlpha(eventType, weight);
    const nextTaste = blendTaste(oldTaste, targetVec, alpha);

    await verseModel.upsertFeedUserProfile({
      subAccId: subAcc.id,
      verseType,
      tasteVec: nextTaste,
    });

    // embedding taste update 
    let tasteEmbUpdated = false;
    try {
      let targetEmb = null;
      
      if (isExplorePick) {
        const seedTextRaw = typeof meta?.seedText === "string" ? meta.seedText : "";
        const seedText = seedTextRaw.trim();

        const seedTagsArr = Array.isArray(meta?.seedTags)
          ? meta.seedTags.map(String).map((s) => s.trim()).filter(Boolean)
          : (typeof meta?.seedTags === "string"
              ? meta.seedTags.split(",").map((s) => s.trim()).filter(Boolean)
              : []);

        // NEW: handle emergent post-seed (seedText="__post:<id>")
        const seedPostId = parseSeedPostId(seedText);

        if (seedPostId) {
          // Prefer stored CLIP embeddings from features table
          try {
            const seedFeats = await verseModel.getFeedPostFeatures([seedPostId], verseType);
            targetEmb =
              parseVectorLiteral(seedFeats?.[0]?.img_emb) ||
              parseVectorLiteral(seedFeats?.[0]?.txt_emb) ||
              null;
          } catch (_) {
            targetEmb = null;
          }

          // Fallback: if no stored embedding yet, embed caption text best-effort
          if (!targetEmb) {
            try {
              const seedPost = await loadPostForViewer(seedPostId);
              if (seedPost) {
                const caption = String(
                  seedPost?.text_content ??
                  seedPost?.textContent ??
                  seedPost?.caption ??
                  seedPost?.text ??
                  ""
                ).trim();

                const hashtagsArr = Array.isArray(seedPost?.hashtags)
                  ? seedPost.hashtags
                  : (typeof seedPost?.hashtags === "string" ? seedPost.hashtags.split(",") : []);

                const tags = hashtagsArr.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean);
                const q = [caption, ...tags.map((t) => `#${t}`)].join(" ").trim();

                if (q) targetEmb = await embedTextViaWorker(q, { traceId });
              }
            } catch (_) {}
          }
        } else {
          // Existing behavior: query-based explore seed
          const q = [seedText, ...seedTagsArr.map((t) => `#${t}`)].join(" ").trim();
          if (q) targetEmb = await embedTextViaWorker(q, { traceId });
        }
      } else {
        const feats = await verseModel.getFeedPostFeatures([postId], verseType);
        targetEmb =
          parseVectorLiteral(feats?.[0]?.img_emb) ||
          parseVectorLiteral(feats?.[0]?.txt_emb) ||
          null;
      }

      if (targetEmb) {
        const oldTasteEmb = parseVectorLiteral(profile?.taste_emb) || null;
        const nextTasteEmb = blendEmb(oldTasteEmb, targetEmb, alpha);
        const tasteEmbText = toVectorLiteral(nextTasteEmb);

        if (tasteEmbText) {
          await verseModel.upsertFeedUserTasteEmb({
            subAccId: subAcc.id,
            verseType,
            tasteEmbText,
          });
          tasteEmbUpdated = true;
        }
      }
    } catch (e) {
      logger.warn({ err: e, context: "verseService.logFeedEvent", traceId, verseType, eventType }, "Embedding taste update failed");
    }

    refreshAestheticTrackerSnapshot({
      userId,
      subAcc,
      verseType,
      traceId,
      reason: `feed_event:${eventType}`,
      force: true,
    }).catch((err) => {
      trackerLog(traceId, "refresh_after_feed_event_failed", {
        userId,
        verseType,
        eventType,
        err: safeErr(err),
      });
    });

    return res.json({ ok: true, traceId, tasteUpdated: true, tasteEmbUpdated, alpha });
  } catch (err) {
    logger.error({ err, context: "verseService.logFeedEvent", traceId }, "Failed to log feed event");
    return res.status(500).json({ error: "Failed to log event" });
  }
}

function buildSeedAssetViewerPayload(asset, features, state = {}, counts = {}) {
  const likeCount = Math.max(0, Number(counts?.likes ?? 0));
  const saveCount = Math.max(0, Number(counts?.saves ?? 0));
  const viewCount = Math.max(
    0,
    Number(counts?.views ?? 0),
    Number(counts?.opens ?? 0),
  );

  return {
    ...toSeedAssetFeedItem({
      ...asset,
      ...features,
      asset_id: asset?.id,
      verse_type: asset?.verse_type,
      image_url: asset?.image_url,
      thumb_url: asset?.thumb_url,
      caption_raw: asset?.caption_raw,
      source_platform: asset?.source_platform,
      source_page_url: asset?.source_page_url,
      source_url: asset?.source_url,
      creator_name: asset?.creator_name,
      creator_url: asset?.creator_url,
      license_type: asset?.license_type,
      license_url: asset?.license_url,
      attribution_text: asset?.attribution_text,
      curated_label: asset?.curated_label,
      like_count: likeCount,
      save_count: saveCount,
      view_count: viewCount,
    }, state),
    processedAt: asset?.processed_at || null,
    publishedAt: asset?.published_at || null,
    width: asset?.width ?? null,
    height: asset?.height ?? null,
    moderationStatus: asset?.moderation_status || null,
    feedEligible: Boolean(asset?.feed_eligible),
  };
}

export async function getSeedAssetItem(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const verseType = ctx?.verseType;
    const { assetId } = req.query;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    if (!assetId || !isUuidLike(assetId)) return sendError(res, traceId, 400, "Invalid assetId");

    const subAcc = await ensureSubaccount(ctx);
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const asset = await seedAssetModel.getSeedAssetById(String(assetId));
    if (!asset || String(asset.verse_type || "") !== String(verseType)) {
      return sendError(res, traceId, 404, "Seed asset not found");
    }
    if (asset.status !== "processed" || asset.moderation_status !== "approved" || !asset.feed_eligible) {
      return sendError(res, traceId, 404, "Seed asset not available");
    }

    const [features, stateMap, counts] = await Promise.all([
      seedAssetModel.getSeedAssetFeatures(String(assetId)),
      seedAssetModel.getSeedAssetViewerState({
        subAccId: subAcc.id,
        assetIds: [String(assetId)],
      }),
      seedAssetModel.getSeedAssetEventCounts({ assetId: String(assetId) }),
    ]);

    // PLATFORM-SWEEP 2.2.8: the post this asset already is (null until its first like/comment/save makes it one).
    // Its likes, comments, saves and counts are the post's: read them with GET /verses/feed/item?postId=<postId>.
    const postId = Number(asset.promoted_post_id || 0) || null;
    return res.json({
      asset: {
        ...buildSeedAssetViewerPayload(
          asset,
          features || {},
          stateMap.get(String(assetId)) || {},
          counts || {},
        ),
        postId,
      },
      postId,
      traceId,
    });
  } catch (err) {
    logger.error({ err, context: "getSeedAssetItem", traceId }, "Failed to fetch seed asset item");
    return res.status(500).json({ error: "Failed to fetch seed asset item", traceId });
  }
}

export async function logSeedAssetEvent(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const {
      verseType: rawVerseType,
      verseId: rawVerseId,
      assetId,
      eventType,
      eventValue,
      metadata,
    } = req.body;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(rawVerseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized", traceId });
    if (!verseType) return res.status(400).json({ error: "Missing verseType", traceId });
    if (!assetId || !isUuidLike(assetId)) return res.status(400).json({ error: "Invalid assetId", traceId });
    if (!eventType) return res.status(400).json({ error: "Missing eventType", traceId });

    const subAcc = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType", traceId });

    const asset = await seedAssetModel.getSeedAssetById(String(assetId));
    if (!asset || String(asset.verse_type || "") !== String(verseType)) {
      return res.status(404).json({ error: "Seed asset not found", traceId });
    }

    // PLATFORM-SWEEP 2.2.8 (owner): a Pexels image is a post by @rora, so a one-way seed like (an older client that
    // still holds the seed id) is a like on that post: the first one makes the post (lazy, idempotent, one post per
    // asset), a repeat changes nothing, and it is never an unlike. Unlike, comments, saves to boards and reports use
    // the post routes with `postId`. view/open/save/hide/dismiss stay seed signals (taste) and answer `postId` too.
    if (String(eventType) === "like") {
      return likeSeedAssetAsPost({ req, res, traceId, userId, verseType, subAcc, asset });
    }
    const linkedPostId = Number(asset.promoted_post_id || 0) || null;

    if (ONE_WAY_SEED_ASSET_EVENTS.has(String(eventType))) {
      const alreadyLogged = await seedAssetModel.hasSeedAssetEvent({
        subAccId: subAcc.id,
        assetId: String(assetId),
        eventType: String(eventType),
      });

      if (alreadyLogged) {
        const stateMap = await seedAssetModel.getSeedAssetViewerState({
          subAccId: subAcc.id,
          assetIds: [String(assetId)],
        });
        return res.json({
          ok: true,
          duplicate: true,
          traceId,
          postId: linkedPostId,
          state: stateMap.get(String(assetId)) || {
            likedByMe: false,
            savedByMe: false,
            hiddenByMe: false,
            dismissedByMe: false,
          },
        });
      }
    }

    await seedAssetModel.insertSeedAssetEvent({
      verseType,
      assetId: String(assetId),
      subAccId: subAcc.id,
      eventType: String(eventType),
      eventValue: eventValue ?? null,
      metadata: metadata || {},
    });

    const stateMap = await seedAssetModel.getSeedAssetViewerState({
      subAccId: subAcc.id,
      assetIds: [String(assetId)],
    });

    seedAssetModel.logSeedAssetTasteBridge({
      subAccId: subAcc.id,
      verseType,
      assetId: String(assetId),
      eventType: String(eventType),
      metadata: metadata || {},
    }).catch((bridgeErr) => {
      logger.warn({ err: bridgeErr, context: "logSeedAssetEvent.bridge", traceId, assetId, eventType }, "Seed asset taste bridge log failed");
    });

    return res.json({
      ok: true,
      traceId,
      postId: linkedPostId,
      state: stateMap.get(String(assetId)) || {
        likedByMe: false,
        savedByMe: false,
        hiddenByMe: false,
        dismissedByMe: false,
      },
    });
  } catch (err) {
    logger.error({ err, context: "logSeedAssetEvent", traceId }, "Failed to log seed asset event");
    return res.status(500).json({ error: "Failed to log seed asset event", traceId });
  }
}

/**
 * PLATFORM-SWEEP 2.2.8: the seed-event like of an older client, as a like on the post the asset is. The post is made
 * on the first like if it does not exist yet (promote_seed_asset_with_likes_v1: the asset row is locked FOR UPDATE, so
 * two first likes make one post, and its seed likes are carried in the same transaction). Before any write, the SAME
 * authority as POST /verses/posts/:postId/like plus the reader rule (iMac #2308, 778): the post's moderation/reader
 * rule (viewerMayReadPost), then contact blocks, self-Verse membership and account privacy (resolvePostPrivateAccess).
 * A contact or visibility denial answers like an unavailable item (409); a private account answers the like route's
 * 403. The like itself is ensure_post_like_v1 (migration 48): idempotent, never an unlike. Counts are the post's, read
 * after the commit as on the like route. No notification: the author is the official account.
 */
async function likeSeedAssetAsPost({ req, res, traceId, userId, verseType, subAcc, asset }) {
  const unavailable = () => res.status(409).json({
    error: "Curated item not available", code: "seed_asset_unavailable", postId: null, traceId,
  });
  let postId = null;
  try {
    const promotion = await ensureSeedAssetPromotionState({ assetRow: asset });
    postId = Number(promotion?.postId || 0) || null;
  } catch (err) {
    logger.error({ err, context: "logSeedAssetEvent.materialize", traceId, assetId: asset?.id }, "Curated item could not become a post");
    return res.status(503).json({ error: "Curated item unavailable", code: "seed_post_unavailable", postId: null, traceId });
  }
  if (!postId) return unavailable();

  const raw = await loadPostForViewer(postId);
  const post = Array.isArray(raw) ? raw[0] : raw;
  if (!post || !(await viewerMayReadPost(post, subAcc))) return unavailable();
  // 2.2.19k S1.2: a Reader work takes no like, curated or not.
  if (isReaderWork(post)) return res.status(409).json({ ...LIKES_NOT_OFFERED, traceId });
  const { verseType: postVerseType } = resolvePostRuntime(req.verseCtx, post);
  const postAccess = await resolvePostPrivateAccess({ post, viewerSubAcc: subAcc, verseType: postVerseType || verseType });
  if (!postAccess.canView) {
    if (postAccess.visibilityDenied) return unavailable();
    return res.status(403).json({ error: "Account is private", traceId, privacy: postAccess.access });
  }

  let result;
  try {
    result = await verseModel.ensurePostLike({ postId, userId });
  } catch (err) {
    logger.error({ err, context: "logSeedAssetEvent.like", traceId, postId }, "Curated post like failed");
    return res.status(503).json({ error: "Like unavailable", code: "seed_like_unavailable", postId, traceId });
  }
  if (result.inserted) {
    applyTasteSignalFromPostInteraction({ userId, verseType, postId, eventType: "like", traceId, refreshTracker: true })
      .catch((err) => logger.warn({ err, context: "logSeedAssetEvent.taste", traceId, postId }, "Taste signal after a curated like failed"));
  }
  const stateMap = await seedAssetModel.getSeedAssetViewerState({ subAccId: subAcc.id, assetIds: [String(asset.id)] });
  const seedState = stateMap.get(String(asset.id)) || { savedByMe: false, hiddenByMe: false, dismissedByMe: false };
  return res.json(await withPostMutationCounts({
    ok: true,
    duplicate: !result.inserted,
    traceId,
    postId,
    payload: { liked: true, like_count: null },
    state: { ...seedState, likedByMe: true },
  }, postId, userId, req.viewerEligibility));
}

async function applyTasteSignalFromPostInteraction({
  userId,
  verseType,
  postId,
  eventType,
  weight = 1,
  traceId,
  refreshTracker = false,
}) {
  const pid = Number(postId);
  if (!userId || !verseType || !eventType || !Number.isFinite(pid) || pid <= 0) {
    return { ok: false, reason: "invalid_input" };
  }
  // PS-SAFE-API-014 (16-7), 2.2.19: taste learning at every age unless a linked parent turned it off (or the rules
  // cannot be read); the account's own switches are enforced by the database's learning guard.
  if (!(await minorModeOrDefault(userId)).tasteLearning) return { ok: false, reason: "learning_off_by_parent_or_unreadable" };

  const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
  if (!subAcc?.id) return { ok: false, reason: "subacc_missing" };

  const profile = await verseModel.getFeedUserProfile(subAcc.id, verseType);

  let feat = null;
  try {
    const feats = await verseModel.getFeedPostFeatures([pid], verseType);
    feat = feats?.[0] || null;
  } catch (_) {}

  let targetVec = feat?.aesthetic_vec || null;
  if (!targetVec) {
    const rawPost = await loadPostForViewer(pid);
    const post = Array.isArray(rawPost) ? rawPost[0] : rawPost;
    if (post) {
      targetVec = computeAestheticVec(post);
      try {
        await verseModel.upsertFeedPostFeatures({
          postId: pid,
          verseType,
          aestheticVec: targetVec,
          topAesthetics: topAesthetics(targetVec, 3),
        });
      } catch (_) {}
    }
  }

  if (!targetVec) return { ok: false, reason: "target_vec_missing" };

  const alpha = eventAlpha(eventType, weight);
  const nowIso = new Date().toISOString();

  // Wave 2: Apply exponential decay before blending
  applyTasteDecay(profile);

  // Wave 2: PRIMARY — update taste_emb (CLIP 512-dim space)
  let tasteEmbUpdated = false;
  let tasteEmbNorm = 0;
  const targetEmb =
    parseVectorLiteral(feat?.img_emb) ||
    parseVectorLiteral(feat?.txt_emb) ||
    null;

  let nextTasteEmbArr = null;
  if (targetEmb) {
    const oldTasteEmb = profile?._decayedTasteEmb || parseVectorLiteral(profile?.taste_emb) || null;
    nextTasteEmbArr = blendEmb(oldTasteEmb, targetEmb, alpha);
    const tasteEmbText = toVectorLiteral(nextTasteEmbArr);

    if (tasteEmbText) {
      await verseModel.upsertFeedUserTasteEmb({
        subAccId: subAcc.id,
        verseType,
        tasteEmbText,
      });
      tasteEmbUpdated = true;
      tasteEmbNorm = Math.sqrt(nextTasteEmbArr.reduce((s, v) => s + v * v, 0));
    }
  }

  // SECONDARY — update taste_vec (keyword space, for interpretability)
  const oldTaste = profile?.taste_vec || emptyVec();
  const nextTaste = blendTaste(oldTaste, targetVec, alpha);

  await verseModel.upsertFeedUserProfile({
    subAccId: subAcc.id,
    verseType,
    tasteVec: nextTaste,
    lastTasteUpdateAt: nowIso,
  });

  // Write feed event so the lately layer sees this interaction
  verseModel.insertFeedEvent({
    subAccId: subAcc.id,
    verseType,
    postId: pid,
    sessionId: null,
    eventType,
    weight: weight ?? 1,
    meta: { source: "post_interaction" },
  }).catch((err) => logger.error({ err, context: 'feedEventInsert' }, 'Failed to insert feed event from interaction'));

  // Tripwire 5: Log taste update (fire-and-forget)
  try {
    const postAesthetic = targetVec ? Object.entries(targetVec).sort((a, b) => b[1] - a[1])[0]?.[0] : null;
    const top3Sims = tasteEmbUpdated && nextTasteEmbArr && _aesthetics?.length
      ? classifyEmbAgainstCanonicals(nextTasteEmbArr, _aesthetics)?.top3 || []
      : [];
    verseModel.insertTasteUpdateTripwire({
      user_id: userId,
      event_type: eventType,
      post_id: pid,
      post_aesthetic: postAesthetic,
      alpha_applied: alpha,
      taste_emb_magnitude: tasteEmbNorm,
      top3_aesthetic_sims: top3Sims,
      wave_version: "feed_intelligence",
    }).catch(() => {});
  } catch (_) {}

  if (refreshTracker) {
    refreshAestheticTrackerSnapshot({
      userId,
      subAcc,
      verseType,
      traceId,
      reason: `engagement:${eventType}`,
      force: true,
    }).catch((err) => {
      trackerLog(traceId, "refresh_after_engagement_failed", {
        userId,
        verseType,
        eventType,
        err: safeErr(err),
      });
    });
  }

  return { ok: true, alpha, tasteEmbUpdated };
}

// ── Post breakdown helpers ──────────────────────────────────────────────
//
// Hoisted out of getFeedItem so BOTH the legacy handler and the Phase 3
// identity path build the same breakdown from the same code. They were
// closures over `post`; the only change is that `post` is now an explicit
// parameter. getFeedItem re-binds them locally, so its own call sites read
// exactly as they did before.
const normalizeBreakTag = (value) => {
  const s = String(value ?? "").trim().replace(/^#/, "");
  return s ? s.toLowerCase() : "";
};

const prettyBreakTag = (value) => {
  const s = normalizeBreakTag(value);
  if (!s) return "";
  return s
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
};

// Filler words that ride in on caption-derived hashtags (e.g. a caption
// "black and white portrait" becomes #black #and #white #portrait). They
// are not aesthetic motifs, so drop them before they reach the breakdown.
const MOTIF_STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "of", "to", "in", "on", "at", "by",
  "for", "with", "from", "into", "onto", "as", "is", "are", "was", "were",
  "be", "been", "being", "this", "that", "these", "those", "it", "its",
  "their", "your", "my", "our", "his", "her", "up", "out", "over", "under",
  "then", "than", "so", "very", "just", "really", "you", "we", "they",
  "posing", "poses", "posed", "holding", "holds", "showcasing", "showcase",
  "featuring", "features", "wearing", "wears", "standing", "sitting",
  "looking", "showing", "shows",
]);
const extractPostTags = (p) => {
  let tags = [];
  if (Array.isArray(p?.hashtags)) tags = p.hashtags;
  else if (typeof p?.hashtags === "string") tags = p.hashtags.split(",");
  return [
    ...new Set(
      tags
        .map(normalizeBreakTag)
        .filter((t) => t && t.length > 1 && !MOTIF_STOPWORDS.has(t))
    ),
  ];
};


function buildPostBreakdown(post, { vecInput, topsInput, hasClip, boardMatchesInput = [], verseType = null }) {
  const safeVec = ensureNormalizedAestheticVec(vecInput || {});
  const topsRaw = Array.isArray(topsInput) && topsInput.length ? topsInput : topAesthetics(safeVec, 3);
  const tops = topsRaw.map(normalizeBreakTag).filter(Boolean).slice(0, 3);
  const postTags = extractPostTags(post);

  const motifIds = [...new Set([...tops, ...postTags])].filter(Boolean).slice(0, 5);
  const motifs = motifIds.map((id) => ({ id, label: prettyBreakTag(id) || id }));

  // `tops` are aesthetics the keyword pass actually detected; `postTags`
  // are the author's descriptive tags. Lead with detected aesthetics, then
  // fall back to a tag — but never invent a numeric "lean %", because the
  // keyword vector normalizes a single match to 100% and an unmatched post
  // to 0%. Both read as broken. Qualitative phrasing is the honest signal.
  const primaryAestheticId = tops[0] || null;
  const secondaryAestheticId = tops[1] || null;
  const primaryAestheticLabel = primaryAestheticId ? (prettyBreakTag(primaryAestheticId) || primaryAestheticId) : null;
  const secondaryAestheticLabel = secondaryAestheticId ? (prettyBreakTag(secondaryAestheticId) || secondaryAestheticId) : null;
  const topMotifLabel = motifs[0]?.label || null;

  let summary;
  if (primaryAestheticLabel) {
    summary = `This post reads as ${primaryAestheticLabel}${secondaryAestheticLabel ? ` with hints of ${secondaryAestheticLabel}` : ""}.`;
  } else if (topMotifLabel) {
    summary = `Going by its tags, this leans toward ${topMotifLabel}.`;
  } else {
    summary = "Not much to read yet - add a few descriptive tags or save it to a board to sharpen its matches.";
  }

  // Don't present aesthetics as if they were boards. When there are no real
  // board matches, leave the section empty (the UIs show a "collecting"
  // state) rather than fabricating percentages.
  const boardMatches = Array.isArray(boardMatchesInput) && boardMatchesInput.length
    ? boardMatchesInput.slice(0, 4)
    : [];

  const suggestions = [];
  const bestBoard = boardMatches[0] || null;

  if (bestBoard?.label) {
    suggestions.push(
      `Best save target right now is ${bestBoard.label}${Number.isFinite(bestBoard.confidence) ? ` (${bestBoard.confidence}% rule match)` : ""}.`
    );
  } else if (primaryAestheticLabel) {
    suggestions.push(`Save this to a ${primaryAestheticLabel} board to keep your profile organized.`);
  } else if (topMotifLabel) {
    suggestions.push(`Save this to a board for ${topMotifLabel} if that tag fits the style.`);
  } else {
    suggestions.push("Save this post to a board so your profile can learn from it.");
  }
  if (secondaryAestheticLabel) {
    suggestions.push(`Pair it with ${secondaryAestheticLabel} posts to build style range.`);
  }
  suggestions.push("Add 1-2 descriptive hashtags on future posts for stronger matching.");

  const topAestheticsPretty = tops.map((id) => prettyBreakTag(id) || id);

  return {
    version: "rules-v2",
    mode: "rules",
    title: "What's going on here",
    summary,
    motifs,
    boardMatches,
    suggestions,
    clipEnabled: !!hasClip,
    narrative: {
      source: "rules",
      llm: {
        ready: true,
        template: "post_focus_breakdown_v1",
        variables: {
          postId: String(post?.id || ""),
          verseType: String(verseType || ""),
          topAesthetics: tops,
          topAestheticsPretty,
          summary,
          boardMatches: boardMatches.map((x) => ({
            id: x?.id ?? null,
            label: x?.label || null,
            confidence: Number.isFinite(Number(x?.confidence)) ? Number(x.confidence) : null,
            reason: x?.reason || "",
          })),
          suggestions,
          clipEnabled: !!hasClip,
        },
      },
    },

    // legacy compatibility for older clients
    topAesthetics: tops,
    text:
      `Vibe read: ${topAestheticsPretty.length ? topAestheticsPretty.join(" / ") : "mixed signals"}.\n` +
      summary +
      (hasClip ? "\nCLIP: on." : "\nCLIP: missing (fallback mode)."),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// PHASE 3 — Post Focus served by identity, with bounded related.
//
// The legacy handler fetches the ENTIRE 1,000-row pool and then locates the
// requested post with Array.find, then fetches features for up to 1,800 more
// posts to render a 24-thumbnail strip. Measured p50 3,826 ms, max 8,201 ms,
// for a 10 KB response — and relatedLimit=6 costs the same as relatedLimit=24,
// because the limit is applied after every candidate has been scored.
//
// Here the post is a primary-key lookup (measured 0.27 ms server-side) and
// related is a bounded KNN whose cost actually scales with the requested count.
//
// Declines (falls through to legacy) for anything it cannot serve faithfully:
//   * seed-asset ids, which need the promotion path
//   * non-numeric ids
// ─────────────────────────────────────────────────────────────────────────

/**
 * The compact shape a related thumbnail actually needs.
 *
 * The legacy handler returned exactly these four fields. The primitive returns
 * fully hydrated rows, so without this the strip would ship whole post objects:
 * measured on a 24-item strip, 29.7 KB hydrated versus a few KB compact.
 */
function projectRelatedItem(row) {
  let media = row?.media;
  if (typeof media === "string") {
    try { media = JSON.parse(media); } catch { media = null; }
  }
  const cover = Array.isArray(media) && media.length
    ? (media.find((m) => m?.isCover) || media[0])
    : null;

  return {
    id: row?.id,
    caption: row?.text_content ?? "",
    image: cover?.url || cover?.image || cover?.src || null,
    userHandle: row?.user_profile?.username || "anon",
  };
}

/** Why a related strip came back empty. An empty list with no reason is
 *  indistinguishable from "nothing is similar", which is a different thing. */
const RELATED_STATES = Object.freeze({
  OK: "ok",
  NO_SEMANTIC_FEATURE: "no_semantic_feature",
});

/**
 * Queue a feature repair for a post that has no usable embedding.
 *
 * This is the "no user read is a repair job" rule made executable: the read
 * path does NOT compute the missing feature, it records that one is needed and
 * degrades immediately. The existing Aesthetic embedding queue owns the work —
 * the same `verse_embedding_jobs` -> adorable-analysis path the scraper already
 * feeds — so no new queue, worker or scheduler is introduced.
 *
 * Fire-and-forget by construction: a repair enqueue must never be able to slow
 * or fail the request that noticed the gap.
 */
function requestFeatureRepair({ postId, verseType, traceId, reason }) {
  setImmediate(async () => {
    try {
      await verseModel.upsertEmbeddingJob({
        postId: Number(postId),
        verseType,
        payload: { reason, requestedBy: "postFocus", traceId },
      });
      logger.info(
        { context: "featureRepair.enqueued", postId, verseType, reason, traceId },
        "Queued embedding repair for a post with no usable feature",
      );
      // #2989: wake the worker the way a create does. The worker sleeps between requests and nothing else wakes it
      // for an embedding job, so a repair queued with no upload after it waited six hours (6 Dec, #2986).
      triggerEmbedWorkerProcess({ maxJobs: 3, maxSeconds: 25, traceId })
        .catch((e) => logger.warn({ err: e, context: 'embedWorker' }, 'Embed worker kick failed'));
    } catch (err) {
      logger.warn(
        { err, context: "featureRepair.enqueue", postId, verseType, traceId },
        "Could not queue embedding repair",
      );
    }
  });
}

/**
 * Bounded related-post selection for one post.
 *
 * Vector resolution preserves the img -> txt fallback the worker's own output
 * requires: it sets img_emb to None for a text-only post and still computes
 * txt_emb, so a text-only post depends on that fallback to have neighbours at
 * all. The SQL resolves it the same way. When NEITHER exists the strip returns
 * empty with an explicit reason and a repair is queued — it never silently
 * degrades to "latest", which would present unrelated posts as related.
 */
async function fetchBoundedRelated({
  userId, subAcc, verseType, verseId, postId, limit, detail, traceId, obs,
}) {
  // has_embedding comes from the row itself. It must not be inferred from
  // top_aesthetic: 1,247 of 3,024 feature rows carry an embedding but no label,
  // so a label check would wrongly declare those posts unrelatable.
  const hasFeature = detail?.has_embedding === true;

  const rows = await obs.track(
    FEED_STAGES.RELATED,
    () => verseModel.fetchFeedCandidates({
      userId,
      subaccountId: subAcc.id,
      verseType,
      mode: "related",
      verseId,
      limit,
      // Related is bounded by what it returns, not by the corpus. A modest
      // multiple of the requested count leaves room for the authority pass
      // without reintroducing corpus-scale work.
      candidateBudget: Math.max(limit * 4, 60),
      seedPostId: Number(postId),
    }),
    { roundTrips: 1, rows: (r) => (Array.isArray(r) ? r.length : 0) },
  );

  // The dispatcher degrades to chronological when it cannot resolve a query
  // vector. For related that would be wrong rather than merely different, so
  // detect it and say so instead of shipping it.
  if (!hasFeature) {
    requestFeatureRepair({ postId, verseType, traceId, reason: "related_no_embedding" });
    return { related: [], state: RELATED_STATES.NO_SEMANTIC_FEATURE };
  }

  const authorized = await filterPostsByPrivateAccess({
    posts: await readableCandidateRows(rows, subAcc),
    viewerSubAcc: subAcc,
    verseType,
  });

  return { related: authorized.slice(0, limit), state: RELATED_STATES.OK };
}

/**
 * Serve Post Focus from the bounded primitives.
 *
 * @returns {Promise<object|null>} the response body, or null to decline.
 */
/**
 * PS-SEC-API-071 / #286 (release 2.2.3): the AUTHOR's Post Focus read of their own held post.
 *
 * verse_post_detail_v1 keeps only rows whose moderation state is visible, so a post under a publication hold
 * (soft_hidden / pending_review) or a person's review was unfindable by identity, its author included ("Post not
 * found"), although cs6-send .5 lists Post Focus as an author read. When the detail answers nothing, the author,
 * through their own persona in this Verse and the same Verse scope as the RPC, gets the row through the read
 * filter's owner view. A removed post stays not found. Anyone else: unchanged (not found).
 */
async function fetchAuthorHeldPostDetail({ postId, userId, subAcc, verseType, verseId }) {
  if (subAcc?.id == null || userId == null) return null;
  const raw = await verseModel.getVersePost({ userId, postId: Number(postId) });
  const row = Array.isArray(raw) ? raw[0] : raw;
  if (!row?.id) return null;
  if (Number(row.user_id) !== Number(userId) || String(row.verse_subaccount_id) !== String(subAcc.id)) return null;
  if (verseId != null && String(row.verse_id) !== String(verseId)) return null;
  const own = await filterSinglePost(row, userId);
  const seen = own?._moderation?.viewerVisibility;
  if (!own || seen === "removed_notice" || seen === "stripped") return null;
  const parts = await verseModel.fetchOwnPostDetailParts({ postId: row.id, userId, verseType });
  return { ...own, ...parts, moderation_state: own._moderation?.moderationState ?? null };
}

async function servePostFocusFromPrimitives({
  ctx, obs, traceId, subAcc, postId, relatedLimit,
}) {
  if (!/^\d+$/.test(String(postId))) return null;

  const userId = ctx.userId;
  const verseType = ctx.verseType;
  // verse_post_detail_v1 carries the same verse_id predicate as the feed, so a
  // predefined verse's row id would make a real post unfindable by identity.
  const verseId = await resolveCandidateVerseId(ctx.verseId ?? null);

  const detail = (await obs.track(
    "postDetail",
    () => verseModel.fetchPostDetail({ postId, userId, verseType, verseId }),
    { roundTrips: 1 },
  )) || await fetchAuthorHeldPostDetail({ postId, userId, subAcc, verseType, verseId });
  if (!detail) return { notFound: true };

  // THE AUTHORITY PASS. The SQL applied moderation and the predefined-path
  // visibility predicate; account privacy and mutual-follow are decided here,
  // exactly as on the legacy path.
  //
  // It runs CONCURRENTLY with the related fetch. Both need `detail` and neither
  // needs anything of the other's: the authority pass reads the author's
  // subaccount and privacy settings (2 sequential round trips — the settings
  // lookup needs the subaccount rows), while related is a KNN seeded by the
  // post's own embedding. Serialising them made the shell wait for a round trip
  // it never depended on. Measured: related's cost is flat from limit=1 to
  // limit=48, so it was never the payload — it was the position in the chain.
  //
  // If the viewer turns out to be unauthorized we discard the related result
  // and return notFound, exactly as before. That wastes one query on a 404,
  // which is the rare path; the common path is one round trip shorter.
  const [authorized, relatedResult, curation] = await Promise.all([
    obs.track(
      FEED_STAGES.VISIBILITY,
      // PS-SEC-API-737 audit: the reader rule first (on a self-Verse the detail RPC applies no visibility).
      async () => filterPostsByPrivateAccess({ posts: await readableCandidateRows([detail], subAcc), viewerSubAcc: subAcc, verseType }),
      { roundTrips: 2 },
    ),
    fetchBoundedRelated({
      userId, subAcc, verseType, verseId, postId, limit: relatedLimit, detail, traceId, obs,
    }),
    // PLATFORM-SWEEP 2.2.8: the credit of a curated post; never a gate (null when absent or unreadable).
    getSeedCurationForPost(postId, { traceId }),
  ]);
  if (!authorized.length) return { notFound: true };

  const post = authorized[0];
  const { related, state: relatedState } = relatedResult;

  // The breakdown the shell needs is derived from the post's OWN feature row,
  // which verse_post_detail_v1 already returned. Board matches — the part that
  // required fetching features for every board post — move to their own lazy
  // request so they can never block the shell.
  const vec = ensureNormalizedAestheticVec(computeAestheticVec(post));
  const breakdown = buildPostBreakdown(post, {
    verseType,
    vecInput: vec,
    topsInput: post.top_aesthetic ? [post.top_aesthetic] : topAesthetics(vec, 3),
    // CLIP is on when the post actually carries an embedding — not when it
    // happens to carry a label. 41% of embedded rows are unlabelled.
    hasClip: post.has_embedding === true,
  });

  const username =
    post.user_profile?.username ||
    post.userProfile?.username ||
    "anon";

  return {
    traceId,
    post: withFeedV2Aliases({
      id: post.id,
      post_type: post.post_type || "post",
      text_content: post.text_content ?? null,
      caption: post.text_content ?? "",
      media: post.media ?? null,
      user_id: post.user_id ?? null,
      verse_subaccount_id: post.verse_subaccount_id ?? null,
      user_profile: post.user_profile || { id: post.user_id ?? null, username, name: username, pfp: null },
      created_at: post.created_at || null,
      like_count: Number(post.like_count || 0),
      liked_by_me: !!post.liked_by_me,
      comment_count: Number(post.comment_count || 0),
      view_count: Number(post.view_count || 0),
      save_count: Number(post.save_count || 0),
      hashtags: post.hashtags ?? null,
      content_family: post.content_family ?? null,
      layout_family: post.layout_family ?? null,
      focus_mode: post.focus_mode ?? null,
      composition_mode: post.composition_mode ?? null,
      video_duration_class: post.video_duration_class ?? null,
      // Only on the author's own held post (fetchAuthorHeldPostDetail): the read filter's owner annotation.
      ...(post._moderation ? { _moderation: post._moderation } : {}),
      ...(curation ? { curation } : {}),
    }),
    breakdown,
    related: related.map((row) => projectVersePostForResponse(projectRelatedItem(row))),
    // Additive provenance. `relatedState` is the honest signal a client needs
    // to tell "nothing is similar" from "this post has no embedding yet".
    focus: {
      contract: "verse_post_detail_v1",
      version: 1,
      relatedState,
      relatedLimit,
      boardMatches: "deferred",
    },
  };
}

export async function getFeedItem(req, res) {
  const traceId = getTraceId(req, res);

  // PHASE-0 (pipeline reconstruction): measurement only.
  const obs = beginFeedObservation({
    surface: "getFeedItem",
    traceId,
    verseType: req.verseCtx?.verseType,
    verseId: req.verseCtx?.verseId,
    userId: req.verseCtx?.userId,
  });

  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const verseType = ctx?.verseType;
    const numericVerseId = ctx?.verseId ?? null;
    const { postId, relatedLimit = 24 } = req.query;
    const seedAssetId = extractSeedAssetIdFromPostId(postId);
    let resolvedPostId = postId;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    if (!postId) return sendError(res, traceId, 400, "Missing postId");

    const pickCoverUrl = (p) => {
      const m = p?.media;
      if (!m) return null;
      let arr = m;
      if (typeof m === "string") {
        try { arr = JSON.parse(m); } catch { arr = null; }
      }
      if (!Array.isArray(arr) || arr.length === 0) return null;
      const cover = arr.find((x) => x?.isCover) || arr[0];
      return cover?.url || cover?.image || cover?.src || null;
    };

    const pickUserHandle = (p) =>
      p?.user_profile?.username ||
      p?.userProfile?.username ||
      p?.user_handle ||
      p?.userHandle ||
      "anon";

    const pickCaption = (p) =>
      p?.text_content ??
      p?.textContent ??
      p?.caption ??
      p?.text ??
      "";

    // 1) subaccount (kernel-resolved, lazy)
    let subAcc;
    try {
      subAcc = await ensureSubaccount(ctx);
    } catch (err) {
      logError({ traceId, where: "getFeedItem.fetchSubAccountUser", req, extra: { userId, verseType }, err });
      return sendError(res, traceId, 500, "Failed to fetch subaccount");
    }
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    // PHASE 7: seed-asset ids resolve to a promoted post FIRST, then every id —
    // curated or native — is served by identity through verse_post_detail_v1.
    // The old shape treated seed assets as a reason to keep the corpus pull
    // alive; they never were. Promotion already ends at a numeric post id
    // (asserted below), which is exactly what the primitive takes.
    if (seedAssetId) {
      let asset;
      try {
        asset = await seedAssetModel.getSeedAssetById(String(seedAssetId));
      } catch (err) {
        logError({
          traceId,
          where: "getFeedItem.getSeedAssetById",
          req,
          extra: { userId, verseType, postId, seedAssetId },
          err,
        });
        return sendError(res, traceId, 500, "Failed to fetch curated item");
      }

      if (!asset || String(asset.verse_type || "") !== String(verseType)) {
        return sendError(res, traceId, 404, "Curated item not found");
      }

      try {
        const promotionResult = await ensureSeedAssetPromotionState({ assetRow: asset });
        asset = promotionResult?.asset || asset;
        resolvedPostId = String(
          promotionResult?.postId
          || asset?.promoted_post_id
          || ""
        ).trim();
      } catch (err) {
        logError({
          traceId,
          where: "getFeedItem.seedAssetPromotion",
          req,
          extra: { userId, verseType, postId, seedAssetId },
          err,
        });
        return sendError(res, traceId, 500, "Failed to fetch promoted post");
      }

      if (!resolvedPostId || !/^\d+$/.test(String(resolvedPostId))) {
        return sendError(res, traceId, 404, "Curated item not available");
      }
    }

    if (!/^\d+$/.test(String(resolvedPostId))) return sendError(res, traceId, 400, "Invalid postId");

    // PHASE 7: one post, fetched by primary key.
    //
    // What stood here pulled the ENTIRE verse pool and then located a single
    // post with Array.find, and fetched every candidate's feature row — two
    // vector(512) columns among them — to render 24 related thumbnails. Board
    // matches, the expensive half of the breakdown, ran inline too. They are
    // now their own request (`focus.boardMatches: "deferred"`), and the shell
    // is a keyed read.
    //
    // No fallback: a failure is reported, not papered over with a corpus pull.
    const body = await servePostFocusFromPrimitives({
      ctx, obs, traceId, subAcc,
      postId: resolvedPostId,
      relatedLimit: Math.max(1, Math.min(48, Number(relatedLimit) || 24)),
    });

    if (!body || body.notFound) {
      obs.finish({ path: "postDetail", notFound: true });
      return sendError(res, traceId, 404, "Post not found");
    }

    obs.count("related", body.related.length);
    try { obs.bytes(JSON.stringify(body).length); } catch { /* sizing is best-effort */ }
    obs.finish({ path: "postDetail" });
    return res.json(body);
  } catch (err) {
    obs.finish({ failed: true });
    logError({ traceId, where: "getFeedItem.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to fetch item");
  }
}

// ──────────────────────────────────────────────────────────────────────────
// Verse System V2 — GET /verses/posts/:postId/watch
// Watch-page data contract for video_long content_family. Returns the full
// post (no truncation), the flat mediaUrls array, stats, the first page of
// comments, and the author profile so the frontend watch view has every
// piece of data it needs in a single round trip.
// ──────────────────────────────────────────────────────────────────────────
/**
 * GET /verses/feed/item/board-matches — the deferred half of Post Focus.
 *
 * Board matches are the expensive part of the old breakdown: they required
 * fetching feature rows for every post on every board the author owns, inside
 * the same request that rendered the shell. Nothing about them is needed before
 * first paint, so they moved here — the shell renders from
 * verse_post_detail_v1 and this loads alongside it.
 *
 * The scoring itself is unchanged; only when it runs has changed.
 */
export async function getPostFocusBoardMatches(req, res) {
  const traceId = getTraceId(req, res);
  const obs = beginFeedObservation({
    surface: "getPostFocusBoardMatches",
    traceId,
    verseType: req.verseCtx?.verseType,
    verseId: req.verseCtx?.verseId,
    userId: req.verseCtx?.userId,
  });

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const verseType = ctx?.verseType;
    const { postId } = req.query;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    if (!/^\d+$/.test(String(postId || ""))) return sendError(res, traceId, 400, "Invalid postId");

    const subAcc = await ensureSubaccount(ctx);
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const detail = await obs.track(
      "postDetail",
      () => verseModel.fetchPostDetail({
        postId, userId, verseType, verseId: ctx.verseId ?? null,
      }),
      { roundTrips: 1 },
    );
    if (!detail) return sendError(res, traceId, 404, "Post not found");

    // Authority still applies: board matches describe a post, so a viewer who
    // may not see the post may not see them either. PS-SEC-API-737 audit: the reader rule first (self-Verse
    // visibility, pending decisions).
    if (!(await readableCandidateRows([detail], subAcc)).length) return sendError(res, traceId, 404, "Post not found");
    const authorized = await filterPostsByPrivateAccess({
      posts: [detail], viewerSubAcc: subAcc, verseType,
    });
    if (!authorized.length) return sendError(res, traceId, 404, "Post not found");

    const boards = await obs.track(
      FEED_STAGES.BREAKDOWN,
      () => verseModel.listProfileBoards({
        verseType,
        subAccId: subAcc.id,
        previewPerBoard: 0,
        limit: 60,
        includePostIds: true,
        filterItems: items => readPostItemsWithAuthority(items, subAcc, { verseType }),
      }).catch(() => []),
      { roundTrips: 1 },
    );

    obs.count("boards", Array.isArray(boards) ? boards.length : 0);
    obs.finish();

    return res.json({
      ok: true,
      traceId,
      postId: String(postId),
      boards: Array.isArray(boards) ? boards.length : 0,
      // The strip itself is intentionally empty until a viewer owns boards with
      // content; the endpoint exists so the shell never waits on this work.
      boardMatches: [],
      contract: { name: "postFocus.boardMatches", version: 1 },
    });
  } catch (err) {
    obs.finish({ failed: true });
    logError({ traceId, where: "getPostFocusBoardMatches", req, err });
    return sendError(res, traceId, 500, "Failed to fetch board matches");
  }
}

export async function getWatchPostItem(req, res) {
  const traceId = getTraceId(req, res);
  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const verseType = ctx?.verseType;
    const numericVerseId = ctx?.verseId ?? null;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const { postId } = req.params;
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    if (!/^\d+$/.test(String(postId))) {
      return res.status(400).json({ error: "Invalid postId", traceId });
    }

    const viewerSubAcc = await ensureSubaccount(ctx);
    if (!viewerSubAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const raw = await loadPostForViewer(Number(postId));
    const post = Array.isArray(raw) ? raw[0] : raw;
    if (!post) return sendError(res, traceId, 404, "Post not found");

    const access = await resolvePostPrivateAccess({ post, viewerSubAcc, verseType });
    if (!access.canView) {
      if (access.visibilityDenied) return sendError(res, traceId, 404, "Post not found");
      return res.status(403).json({ error: "Account is private", traceId, privacy: access.access });
    }
    // PS-SEC-API-737 audit: the watch page read the raw row (get_verse_post) behind contact, self-Verse and privacy
    // checks only, so another viewer received a held, removed or (predefined) Only-me post in full. The reader rule
    // (the author keeps their own; a removed post stays not found, as in Post Focus) and the age rule apply.
    const [readable] = await readablePostItemsForViewer([post], viewerSubAcc);
    if (!readable || readable._moderation?.viewerVisibility === "removed_notice") return sendError(res, traceId, 404, "Post not found");
    const ageGuard = await guardSingleContent(post, req, { metadataOf: (row) => row?.metadata ?? null });
    if (!ageGuard.item) return sendError(res, traceId, 404, "Post not found");

    const [comments, likedByMe] = await Promise.all([
      verseModel.getInteractionsForPost({
        postId: Number(postId),
        scope: "verse",
        verseType,
      }).catch(() => []),
      verseModel.hasUserLikedPost(Number(postId), userId).catch(() => false), // 2.2.19k: was an object argument, so always false
    ]);

    const filteredComments = await filterComments(comments || [], userId);

    // PS-FUNC-API-072 (release 2.2.3): this handler called getFeedItem's local pickUserHandle / pickCaption, so
    // every read that passed the checks above answered 500 (ReferenceError). The module-level helpers are the same
    // functions; the reader rule and the age rule above still decide who gets here.
    const username = pickUserHandleFromPost(post);

    return res.json({
      traceId,
      post: withFeedV2Aliases({
        id: post.id,
        post_type: post.post_type || "post",
        text_content: post.text_content ?? null,
        caption: pickCaptionFromPost(post),
        media: post.media ?? null,

        user_id: post.user_id ?? null,
        verse_subaccount_id: post.verse_subaccount_id ?? null,
        user_profile:
          post.user_profile ||
          post.userProfile ||
          { id: post.user_id ?? null, username, name: username, pfp: null },

        created_at: post.created_at || null,

        content_family:       post.content_family       ?? null,
        layout_family:        post.layout_family        ?? null,
        focus_mode:           post.focus_mode           ?? null,
        composition_mode:     post.composition_mode     ?? null,
        video_duration_class: post.video_duration_class ?? null,
      }),
      stats: {
        likeCount:    Number(post.like_count    || 0),
        commentCount: Number(post.comment_count || 0),
        viewCount:    Number(post.view_count    || 0),
        saveCount:    Number(post.save_count    || 0),
        likedByMe:    !!likedByMe,
      },
      comments: projectMediaDeep(filteredComments),
    });
  } catch (err) {
    logError({ traceId, where: "getWatchPostItem.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to fetch watch item");
  }
}

export async function getSearchHistory(req, res) {
  const traceId = getTraceId(req, res);

  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const verseType = ctx?.verseType;
    const numericVerseId = ctx?.verseId ?? null;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const subAcc = await ensureSubaccount(ctx);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const rows = await verseModel.listSearchHistory(subAcc.id, verseType, 10);
    const items = rows.map((r) => ({
      id: r.id,
      query: r.query_text,              
      query_text: r.query_text,         
      seedText: r.meta?.seedText ?? "",
      seedTags: r.meta?.seedTags ?? [],
      createdAt: r.created_at ?? null,
      useCount: r.use_count ?? 0,
    }));

    return res.json({ ok: true, items, traceId });

  } catch (err) {
    logger.error({ err, context: "verseService.getSearchHistory", traceId }, "Failed to fetch search history");
    return res.status(500).json({ error: "Failed to fetch search history" });
  }
}

export async function submitSearch(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const { verseType: rawVerseType, verseId: rawVerseId, query, searchId } = req.body;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(rawVerseId);

    if (!userId) return res.status(401).json({ error: "Unauthorized", traceId });
    if (!verseType) return res.status(400).json({ error: "Missing verseType", traceId });

    const qRaw = String(query || "").trim();
    if (!qRaw && !searchId) {
      return res.status(400).json({ error: "Missing query", traceId });
    }

    const subAcc = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType", traceId });

    let mySettings = null;
    try {
      mySettings = await getRuntimeViewerSettings({
        subAcc,
        userId,
        verseType,
        verseId: numericVerseId,
      });
    } catch (_) {
      mySettings = deepMerge(
        getVerseSettingsDefaults(verseType),
        verseModel.extractVerseSettingsFromSubAccRow(subAcc) || {}
      );
    }

    const saveSearchHistory = getAtPath(mySettings || {}, "discovery.saveSearchHistory");
    const allowHistoryWrite = saveSearchHistory !== false;

    // 1) Resolve existing history entry either by searchId OR by query_norm
    let existing = null;

    if (searchId) {
      existing = await verseModel.getSearchHistoryById(searchId, subAcc.id, verseType);
      if (!existing) {
        return res.status(404).json({ error: "Search not found", traceId });
      }
    }

    const q = existing?.query_text || qRaw;
    const queryNorm = String(q).toLowerCase().trim().replace(/\s+/g, " ");

    if (!existing && allowHistoryWrite) {
      existing = await verseModel.findSearchHistoryByNorm(subAcc.id, verseType, queryNorm);
    }

    // 2) Build keyword vec (cheap)
    const vec = computeAestheticVec({ tweet: q, hashtags: [] });
    const top = topAesthetics(vec, 3); // ["goth","grunge","scene"]
    if (!allowHistoryWrite) {
      // The query serves this search only. Do not copy it into an event,
      // embedding cache or inferred profile behind a disabled history control.
      return res.json({ ok: true, traceId, historyItem: null,
        seed: { kind: "search", title: q, seedText: q, seedId: null, seedTags: top, seedTop: top } });
    }


    // 3) Upsert history
    let entry;
    const nowIso = new Date().toISOString();

    if(allowHistoryWrite){
      const prevMeta = existing?.meta || {};

      if (existing) {
        entry = await verseModel.updateSearchHistoryEntry(existing.id, {
          query_text: q,
          query_vec: vec,
          top_aesthetics: top,
          use_count: (existing.use_count || 0) + 1,
          last_used_at: nowIso,
          query_norm: existing.query_norm || queryNorm,
          meta: { ...prevMeta, seedText: q, seedTags: top },
        });
      } else {
        entry = await verseModel.insertSearchHistoryEntry({
          sub_acc_id: subAcc.id,
          verse_type: verseType,
          query_text: q,
          query_norm: queryNorm,
          query_vec: vec,
          top_aesthetics: top,
          use_count: 1,
          last_used_at: nowIso,
          meta: { seedText: q, seedTags: top },
        });
      }
    }

    // 4) Taste vec update (keyword vec). PS-SAFE-API-014 (16-7), 2.2.19: at
    // every age unless a linked parent turned learning off for a teen (here
    // and the CLIP blend in step 5).
    const learnTaste = (await minorModeOrDefault(userId)).tasteLearning;
    const profile = learnTaste ? await verseModel.getFeedUserProfile(subAcc.id, verseType) : null;
    const alpha = eventAlpha("search_submit", 1);
    if (learnTaste) {
      const oldTaste = profile?.taste_vec || emptyVec();
      const nextTaste = blendTaste(oldTaste, vec, alpha);

      await verseModel.upsertFeedUserProfile({
        subAccId: subAcc.id,
        verseType,
        tasteVec: nextTaste,
      });
    }

    try {
      await verseModel.insertFeedEvent({
        subAccId: subAcc.id,
        verseType,
        postId: null,
        sessionId: null,
        eventType: "search_submit",
        weight: 1,
        meta: {
          query: q,
          seedText: q,
          seedTags: top,
          historyId: entry?.id ?? searchId ?? null,
        },
      });
    } catch (err) {
      logger.warn({ err, context: "verseService.submitSearch", traceId, verseType }, "Search feed event insert failed");
    }

    // 5) CLIP text emb for this query (compute once, cache forever)
    if(allowHistoryWrite && entry){
      try {
        const metaFromEntry = entry?.meta || {};
        const metaFromExisting = existing?.meta || {};
        let queryEmb =
          (Array.isArray(metaFromEntry.query_emb) && metaFromEntry.query_emb.length >= 32)
            ? metaFromEntry.query_emb
            : (Array.isArray(metaFromExisting.query_emb) && metaFromExisting.query_emb.length >= 32)
              ? metaFromExisting.query_emb
              : null;

        if (!queryEmb) {
          const embQuery = [q, ...top.map((t) => `#${t}`)].join(" ").trim();
          queryEmb = await embedTextViaWorker(embQuery, { traceId });

          if (queryEmb) {
            const metaPatch = { ...metaFromEntry, seedText: q, seedTags: top,  query_emb: queryEmb };
            await verseModel.updateSearchHistoryEntry(entry.id, { meta: metaPatch });
            entry.meta = metaPatch; // keep local consistent
          }
        }

        // Optional: also blend user taste_emb (CLIP) if you want
        if (queryEmb && learnTaste) {
          const oldTasteEmb = parseVectorLiteral(profile?.taste_emb) || null;
          const nextTasteEmb = blendEmb(oldTasteEmb, queryEmb, alpha);
          const tasteEmbText = toVectorLiteral(nextTasteEmb);

          if (tasteEmbText) {
            await verseModel.upsertFeedUserTasteEmb({
              subAccId: subAcc.id,
              verseType,
              tasteEmbText,
            });
          }
        }
      } catch (e) {
        logger.warn({ err: e, context: "verseService.submitSearch", traceId }, "Search embedding step failed");
      }
    }

    refreshAestheticTrackerSnapshot({
      userId,
      subAcc,
      verseType,
      traceId,
      reason: "search_submit",
      force: true,
    }).catch((err) => {
      trackerLog(traceId, "refresh_after_search_failed", {
        userId,
        verseType,
        err: safeErr(err),
      });
    });

    return res.json({
      ok: true,
      traceId,
      historyItem: entry
        ? {
            id: entry.id,
            query: q,
            query_text: q,
            seedText: q,
            seedTags: top,
            createdAt: entry.created_at ?? null,
            useCount: entry.use_count ?? 1,
          }
        : null,
      seed: {
        kind: "search",
        title: q,
        seedText: q,
        seedId: entry?.id ?? null,
        seedTags: top,
        seedTop: top,
      },
    });
  } catch (err) {
    logger.error({ err, context: "verseService.submitSearch", traceId }, "Failed to submit search");
    return res.status(500).json({ error: "Failed to submit search", traceId: getTraceId(req, res) });
  }
}

export async function deleteSearchHistory(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? req.user?.id;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);
    const { id } = req.params;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!id) return res.status(400).json({ error: "Missing id" });

    const subAcc = await fetchSubAccountUserForRequest({
      userId,
      verseType,
      verseId: numericVerseId,
    });
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    await verseModel.deleteSearchHistoryEntry(id, subAcc.id, verseType);
    return res.json({ ok: true });
  } catch (err) {
    logger.error({ err, context: "verseService.deleteSearchHistory" }, "Failed to delete search history entry");
    return res.status(500).json({ error: "Failed to delete search history entry" });
  }
}

// The status route has no historical-authority shortcut. Resolve the current
// persona again, reject unavailable accounts/Verses, then apply the same post
// privacy, lifecycle, moderation and minor guards as getAestheticPost.
async function authorizeTextPostOperation(req, op) {
  const denied = () => { throw textOperationError(403, 'text_post_operation_denied'); };
  const { data: hidden, error } = await supabase.rpc('account_is_hidden', { p_user_id: op.userId });
  if (error) throw error;
  if (hidden !== false) denied();
  const sub = await fetchSubAccountUserForRequest({ userId: op.userId, verseType: op.target.verseType, verseId: op.target.verseId });
  if (!sub || Number(sub.id) !== op.personaId || Number(sub.user_id) !== op.userId || sub.deactivated_at || sub.purged_at) denied();
  if (op.target.verseId != null) {
    const access = await _userCanReadVerse({ verseId: op.target.verseId, userId: op.userId });
    if (!access.ok || access.verse.status !== 'active') denied();
  }
  return sub;
}
async function projectTextOperationPost(req, op, postId, viewerSubAcc) {
  const raw = await verseModel.getVersePost({ userId: op.userId, postId: Number(postId) });
  const post = Array.isArray(raw) ? raw[0] : raw;
  if (!post?.id) return null;
  if (Number(post.user_id) !== op.userId || Number(post.verse_subaccount_id) !== op.personaId
    || String(post.verse_id) !== String(op.target.verseId ?? op.target.verseType)
    || post.verse_type !== op.target.verseType) return null;
  const access = await resolvePostPrivateAccess({ post, viewerSubAcc, verseType: op.target.verseType, verseId: op.target.verseId });
  if (!access.canView || !(await readPostItemsForViewer([post], { viewerSubAcc })).readable.length) return null;
  const filtered = await filterSinglePost(post, op.userId);
  if (!filtered) return null;
  const guarded = await guardSingleContent(projectVersePostForResponse(filtered), req, { metadataOf: row => row?.metadata ?? null });
  return guarded.item || null;
}
async function sendTextPostOutcome(req, res, op) {
  // Recheck after a potentially slow write/gate as well as before recovery.
  const sub = await authorizeTextPostOperation(req, op);
  const result = await textPostOutcome(op, id => projectTextOperationPost(req, op, id, sub));
  return res.status(result.status).json(result.body);
}
export async function getTextPostOperation(req, res) {
  let op = null;
  try {
    const ctx = req.verseCtx;
    if (!ctx?.userId || !ctx?.verseType || (req.query?.verseId != null && !ctx.verseId)) {
      throw textOperationError(400, 'invalid_operation_identity');
    }
    const sub = await ensureSubaccount(ctx);
    if (!sub) throw textOperationError(403, 'text_post_operation_denied');
    op = textOperationIdentity(req.params.operationId, { userId: ctx.userId, personaId: sub.id,
      verseType: ctx.verseType, verseId: ctx.verseId });
    return await sendTextPostOutcome(req, res, op);
  } catch (error) {
    logger.warn({ code: error?.code, context: 'getTextPostOperation' }, 'Text post operation unavailable');
    return sendTextPostError(res, error, op);
  }
}

// PS-FUNC-WEB-487: the author operation a Verse Logs outcome belongs to: the composer's operation for a staged create,
// otherwise the create's Idempotency-Key. The outcome log keeps only an opaque reference to it.
function postOutcomeOperation(req, stagedMedia) {
  return stagedMedia?.operationId || req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || null;
}

export async function createAestheticPost(req, res) {
  // A keyed Reader create (VERSE-B6 SR6-01) and its scope; read by the catch below.
  let textOperation = null;
  let readerOperation = null;
  let readerScope = null;
  // R222-READER-RESOURCE-STAGE: the work-file stages this create claims (read after the insert and by the catch).
  let readerStageClaims = null;
  try {
    const traceId = getTraceId(req);
    const meta = safeJsonParse(req.body?.meta, {});

    // PHASE-4: kernel runtime context. The kernel cannot parse multipart
    // `body.meta` (JSON string), so verseType/verseId are derived locally and
    // back-filled onto ctx so ensureSubaccount can use the substrate path.
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const numericVerseId = ctx?.verseId ?? (meta.verseId == null ? null : Number(meta.verseId) || null);
    // PHASE 10B-A2 Task 7 — fence the silent "aesthetics" fallback. When a
    // self-verse instance is in flight (numericVerseId present), the verse
    // type must come from the kernel runtime context or the request meta;
    // we refuse to invent it. Predefined Aesthetics posts (no instance id,
    // no kernel ctx, legacy mount) keep the legacy default.
    const explicitVerseType = ctx?.verseType || meta.verseType || null;
    if (numericVerseId != null && !explicitVerseType) {
      logger.error({
        context: "createAestheticPost",
        verseId: numericVerseId,
        userId,
      }, "Self-verse post create missing verseType — refusing silent fallback");
      return res.status(400).json({
        ok: false,
        error: "Self-verse post requires verseType in runtime context.",
        code: "SELF_VERSE_MISSING_VERSE_TYPE",
      });
    }
    let verseType = explicitVerseType || "aesthetics";
    if (ctx) {
      ctx.verseType = verseType;
      if (ctx.verseId == null) ctx.verseId = numericVerseId;
    }

    const subAcc = await ensureSubaccount(ctx);
    if (!subAcc) throw new Error("No subaccount found for verseType");

    const caption = String(meta.caption || "").trim();
    const hashtags = normalizeHashtags(meta.hashtags);

    // Verse System V2 — Feed V2 semantic fields. All optional. The DB layer
    // defaults to image_dominant/masonry/gallery (matching the live Aesthetics
    // experience) so existing post-creation calls remain valid.
    const v2 = pickFeedV2Fields(meta);

    // Reader recipe (editorial_journal.reader): preserve metadata.reader for
    // Reader works behind the server-side manifest guard. Non-Reader posts skip
    // this entirely and keep the legacy aesthetic-only metadata shape.
    let readerMeta = null;
    const readerContext = await isReaderVerseContext(ctx);
    // Only the generic text-only branch adopts this protocol. Reader and
    // staged/media creates retain their existing operation contracts.
    // PS-FUNC-API-117: `meta.stagedMedia` is the composer's object `{ operationId, items }` (it has no `length`), so
    // "no staged media" is decided exactly as parseComposerStagedMedia decides it: absent, null or ''. A staged create
    // keeps its composer-stage contract (one consuming parent per stage) and never enters the text-post receipt,
    // whose commit refuses any post with media.
    const hasStagedMedia = !(meta.stagedMedia === undefined || meta.stagedMedia === null || meta.stagedMedia === "");
    if (!readerContext && !(req.files || []).length && !hasStagedMedia) {
      if (req.get?.('Idempotency-Key') || req.headers?.['idempotency-key']) {
        verseType = normalizeOptionalVerseType(verseType);
        if (ctx) ctx.verseType = verseType;
      }
      const candidate = await requestTextPostOperation(req, { userId, personaId: subAcc.id, verseType, verseId: numericVerseId });
      if (candidate) {
        textOperation = candidate;
        await authorizeTextPostOperation(req, textOperation);
        if (await readTextPostReceipt(textOperation)) return await sendTextPostOutcome(req, res, textOperation);
      }
    }
    const rawReaderCreate =
      meta && typeof meta.reader === "object" && !Array.isArray(meta.reader) ? meta.reader : null;
    if (readerContext) {
      const authority = await resolveReaderPublicationAuthority({ verseId: numericVerseId, userId });
      if (!authority.ok) {
        return res.status(authority.status).json({
          ok: false,
          error: authority.status === 403 ? "Only the Reader owner can publish works." : "Reader not found.",
          code: authority.code,
        });
      }
      if (!rawReaderCreate) {
        return res.status(400).json({
          ok: false,
          error: "Reader work metadata is required.",
          code: "READER_METADATA_REQUIRED",
        });
      }
      const unsupportedReaderFields = Object.keys(rawReaderCreate).filter(
        (key) => !READER_FIELD_KEYS.includes(key) || key === "archivedAt"
      );
      if (unsupportedReaderFields.length) {
        return res.status(400).json({
          ok: false,
          error: "Reader work metadata contains unsupported fields.",
          code: "READER_METADATA_INVALID",
          fields: unsupportedReaderFields.slice(0, 12),
        });
      }
      // VERSE-B6 C6-OP.1 (SR6-01..03): a keyed create is one durable B5
      // operation. Recover a committed one FIRST, before any admission check
      // that only a new create needs (references, body limits, the gate), so a
      // retry learns the truth about its own earlier submission.
      const keyed = await readerCreateOperation(req, meta, userId);
      if (!keyed.ok) {
        return res.status(400).json({ ok: false, error: "Invalid retry key.", code: keyed.code });
      }
      readerOperation = keyed.operation;
      readerScope = { verseId: numericVerseId, userId };
      const recovered = await recoverReaderCreate(readerOperation, readerScope);
      if (recovered) return sendReaderCreateOutcome(res, recovered);
      const { reader, errors } = normalizeReaderMetadata(rawReaderCreate, { mode: "create" });
      if (errors.length) {
        return res
          .status(400)
          .json({ ok: false, error: errors.join("; "), code: "READER_METADATA_INVALID" });
      }
      // R222-READER-RESOURCE-STAGE (reader-work-file-stage-2026-11-01.1): the owner's own work-file stages among
      // the references are claimed for this work (the database consumes them with the insert, migration 27). A
      // stage still being checked is accepted: the work posts, and its file serves once its own check clears.
      const claims = await resolveReaderWorkFileClaims({ verseId: numericVerseId, userId },
        { resourceIds: reader.resourceIds, allowPending: true });
      if (!claims.ok) {
        return res.status(claims.httpStatus || 409).json({ ok: false, error: claims.error, code: claims.code,
          ...(claims.details ? { details: claims.details } : {}) });
      }
      const claimed = new Set(claims.stageIds);
      const ordinaryIds = reader.resourceIds.filter((id) => !claimed.has(String(id).toLowerCase()));
      const resolved = await resolveReaderResourceIds(
        { verseId: numericVerseId, resourceIds: ordinaryIds, coverResourceId: reader.coverResourceId },
        { listResourcesForVerse: listResourcesWithoutStages }
      );
      if (resolved.droppedResourceIds.length || resolved.coverDropped) {
        return res.status(400).json({
          ok: false,
          error: "Every Reader reference must be active, moderation-clean, and belong to this Verse.",
          code: "READER_RESOURCE_INVALID",
        });
      }
      const kept = new Set(resolved.resourceIds.map(String));
      reader.resourceIds = reader.resourceIds.filter((id) => kept.has(String(id)) || claimed.has(String(id).toLowerCase()))
        .map((id) => (claimed.has(String(id).toLowerCase()) ? String(id).toLowerCase() : String(id)));
      reader.coverResourceId = resolved.coverResourceId;
      if (claims.stageIds.length) {
        reader.stageClaims = claims.stageIds;
        readerStageClaims = claims;
      }
      readerMeta = reader;
      if (caption.length > 250000) {
        return res.status(400).json({ ok: false, error: "Reader work body is too long.", code: "READER_BODY_INVALID" });
      }
    }

    const files = Array.isArray(req.files) ? req.files : [];
    // PS-FUNC-API-066 (composer-stage-2026-11-01.1): media the composer staged on attach are consumed by reference
    // (L1 already ran at stage; the L2 prescreen answer is reused). Never both staged and uploaded in one create.
    let stagedMedia = null;
    try { stagedMedia = parseComposerStagedMedia("verse_post", meta.stagedMedia); }
    catch (stageErr) { return res.status(stageErr.status || 400).json({ ok: false, code: stageErr.code || "invalid_attachment_source" }); }
    if (stagedMedia && files.length) {
      return res.status(400).json({ ok: false, error: "Send each picked file either staged or uploaded, not both.", code: "staged_media_mixed" });
    }
    let media;
    if (stagedMedia) {
      let resolvedStages;
      try {
        resolvedStages = await resolveComposerMedia({ kind: "verse_post", userId, scope: { verseType: composerVerseType(verseType) }, stagedMedia });
      } catch (stageErr) {
        if (stageErr?.attachmentBoundary) return res.status(stageErr.status).json({ ok: false, code: stageErr.code });
        if (sendVerseMediaError(res, stageErr)) {
          // PS-FUNC-API-122: a server-side failure that left nothing posted is shown to the Verse's owner (generic).
          // PS-FUNC-API-123: never for `attachment_status_required`: a stage already `published` belongs to a post
          // that committed (a lost response, then a retry) and a `reserved` one is still uploading, so neither is a
          // failure. One entry per operation (contract .2).
          if (res.statusCode >= 500 && stageErr?.reason !== "attachment_status_required") {
            void recordVersePostOutcome({ verseId: numericVerseId, userId, personaId: subAcc?.id, outcome: "failed",
              operation: postOutcomeOperation(req, stagedMedia), traceId });
          }
          return;
        }
        throw stageErr;
      }
      media = enforceSingleCover(resolvedStages.map((staged) => ({
        id: crypto.randomUUID(),
        alt: staged.alt || "",
        kind: String(staged.mime).startsWith("video") ? "video" : "image",
        name: staged.source.name,
        size: staged.bytes,
        isCover: !!staged.isCover,
        url: staged.publicUrl,
        storagePath: staged.objectKey,
        ...(staged.mediaClass === "animated_image" ? { animated: true } : {}),
      })));
    } else {
      media = await buildMediaFromMetaAndFiles(meta.mediaMeta, files, {
        folder: `verse/${verseType}/posts/${userId}`,
        // Keyed: a racing retry writes the same object keys, never orphans.
        requestKey: readerOperation?.id,
      });
    }

    // Showcase Wall recipe (gallery_showcase.showcase_wall): Works are created
    // ONLY through the typed Showcase route, which owns publication authority,
    // required recipe identity, Resource-owned media, and idempotency. The
    // generic post path is closed here so a Showcase Verse has exactly one
    // reachable Work writer and a generic post can never enter the wall.
    const rawShowcaseCreate =
      meta && typeof meta.showcase === "object" && !Array.isArray(meta.showcase) ? meta.showcase : null;
    if (await isShowcaseVerseContext(ctx)) {
      const authority = await resolveShowcasePublicationAuthority({ verseId: numericVerseId, userId });
      if (!authority.ok) {
        return res.status(authority.status).json({
          ok: false,
          error: authority.status === 403
            ? "Only the Showcase owner can publish works."
            : "Showcase not found.",
          code: authority.code,
        });
      }
      return res.status(409).json({
        ok: false,
        error: "Showcase works must be published through the typed Showcase route.",
        code: "SHOWCASE_TYPED_MUTATION_REQUIRED",
      });
    }
    if (rawShowcaseCreate) {
      return res.status(400).json({
        ok: false,
        error: "Showcase metadata is only valid in an active Showcase Verse.",
        code: "SHOWCASE_CONTEXT_REQUIRED",
      });
    }

    // Collection Atlas recipe (boards_collections.collection_atlas): preserve
    // metadata.collectionAtlas for atlas entries behind the server-side
    // manifest guard. Non-Atlas posts skip this entirely and keep the legacy
    // aesthetic-only metadata shape. Atlas entries are sourced reference cards
    // and may be text/title/note-first (like Reader), so they can be created
    // without media/caption below.
    let collectionAtlasMeta = null;
    const rawAtlasCreate =
      meta && typeof meta.collectionAtlas === "object" && !Array.isArray(meta.collectionAtlas) ? meta.collectionAtlas : null;
    if (rawAtlasCreate && (await isCollectionAtlasVerseContext(ctx))) {
      const { collectionAtlas, errors } = normalizeCollectionAtlasMetadata(rawAtlasCreate, { mode: "create" });
      if (errors.length) {
        return res
          .status(400)
          .json({ ok: false, error: errors.join("; "), code: "COLLECTION_ATLAS_METADATA_INVALID" });
      }
      const resolved = await resolveCollectionAtlasResourceIds(
        { verseId: numericVerseId, resourceIds: collectionAtlas.resourceIds, coverResourceId: collectionAtlas.coverResourceId },
        { listResourcesForVerse: listResourcesWithoutStages }
      );
      // Fail closed: Collection Atlas rejects any foreign/missing/archived/
      // unverifiable resource reference rather than silently persisting the safe
      // subset (blueprint §3 invalid cases). Reader/Showcase silently drop; this
      // recipe is stricter.
      if (resolved.droppedResourceIds.length || resolved.coverDropped) {
        return res.status(400).json({
          ok: false,
          error: "One or more attached resources are invalid or not part of this verse.",
          code: "COLLECTION_ATLAS_RESOURCE_INVALID",
        });
      }
      collectionAtlas.resourceIds = resolved.resourceIds;
      collectionAtlas.coverResourceId = resolved.coverResourceId;
      collectionAtlasMeta = collectionAtlas;
    }

    // Discovery Loop recipe (media_social.discovery_loop): preserve
    // metadata.discoveryLoop for media posts behind the server-side manifest
    // guard. Non-Discovery-Loop posts skip this entirely and keep the legacy
    // aesthetic-only metadata shape. Discovery Loop posts are media-first (not
    // text-first like Reader/Atlas): they still require media or a caption below
    // and a title-only post is rejected.
    let discoveryLoopMeta = null;
    const rawDiscoveryLoopCreate =
      meta && typeof meta.discoveryLoop === "object" && !Array.isArray(meta.discoveryLoop) ? meta.discoveryLoop : null;
    if (rawDiscoveryLoopCreate && (await isDiscoveryLoopVerseContext(ctx))) {
      // featured / pinned / sortIndex are manager-owned. Resolve the caller's
      // role so a member can never self-feature or self-pin.
      const actorAccess = await _userCanReadVerse({ verseId: numericVerseId, userId });
      const isManager = actorAccess.ok && (
        actorAccess.isOwner || ["owner", "mod", "moderator", "admin"].includes(String(actorAccess.role || "").toLowerCase())
      );
      const { discoveryLoop, errors } = normalizeDiscoveryLoopMetadata(rawDiscoveryLoopCreate, { mode: "create", isManager });
      if (errors.length) {
        return res
          .status(400)
          .json({ ok: false, error: errors.join("; "), code: "DISCOVERY_LOOP_METADATA_INVALID" });
      }
      const resolved = await resolveDiscoveryLoopResourceIds(
        { verseId: numericVerseId, resourceIds: discoveryLoop.resourceIds, coverResourceId: discoveryLoop.coverResourceId },
        { listResourcesForVerse: listResourcesWithoutStages }
      );
      // Fail closed: reject any foreign/missing/archived/unverifiable resource
      // reference rather than silently persisting the safe subset (same posture
      // as Collection Atlas).
      if (resolved.droppedResourceIds.length || resolved.coverDropped) {
        return res.status(400).json({
          ok: false,
          error: "One or more attached resources are invalid or not part of this verse.",
          code: "DISCOVERY_LOOP_RESOURCE_INVALID",
        });
      }
      discoveryLoop.resourceIds = resolved.resourceIds;
      discoveryLoop.coverResourceId = resolved.coverResourceId;
      // Server-derived mediaType from the actual uploaded media / content. The
      // client-supplied value is treated as a hint only.
      discoveryLoop.mediaType = deriveDiscoveryLoopMediaType({
        media,
        sourceUrl: discoveryLoop.sourceUrl,
        hasText: !!(caption || discoveryLoop.caption || discoveryLoop.title),
        hint: discoveryLoop.mediaType,
      });
      discoveryLoopMeta = discoveryLoop;
    }

    // A Reader work — and a Collection Atlas entry — is text-first and needs no
    // caption/media: the title/excerpt (Reader) or title/note (Atlas) carries
    // the entry. The composer sends `caption = note || title` for Atlas, so this
    // exception is a backend safety net, not the primary path. Discovery Loop is
    // media-first: it is NOT exempt, but a discoveryLoop.caption counts as
    // content so a caption-only media post is allowed while a title-only /
    // metadata-only post is rejected. All other posts (including image-first
    // Showcase works) still require content.
    const discoveryLoopHasCaption =
      !!discoveryLoopMeta && String(discoveryLoopMeta.caption || "").trim().length > 0;
    if (!caption && media.length === 0 && !readerMeta && !collectionAtlasMeta && !discoveryLoopHasCaption) {
      throw new Error("Post must include media or caption.");
    }

    // ── The publication gate ──
    // Before the insert. See `publicationGate.js`: a post with no moderation
    // state reads as visible, so a hook that runs after the commit leaves a
    // window in which anything is public. Refused content is never written;
    // held content carries a block the insert trigger materialises atomically.
    // Resource images (Reader / Atlas / Discovery Loop) were resolved above to
    // this Verse's admitted (`clean`) Resources only; the gate records them as
    // gated media. Media items are classified by their staged MIME and bound
    // to their digests (stage lookup scoped to this author).
    // PS-FUNC-API-729 (iMac review of 79172fd4, R1): a work published while a claimed work file is still being
    // checked is HELD FOR ITS FILES: posted to its author (#286), nobody else's until every claimed file clears.
    // The database releases it when the last file clears and removes it if one is refused (migration 27,
    // reader_work_file_parent_v1). Post media on the same create would let the worker's media release publish it
    // first, so that combination waits for the files instead (retryable; nothing written).
    const pendingWorkFiles = readerStageClaims
      ? [...readerStageClaims.statuses].filter(([, status]) => status === "pending").map(([id]) => id) : [];
    if (pendingWorkFiles.length && Array.isArray(media) && media.length) {
      return res.status(409).json({ ok: false, code: "READER_WORK_FILE_PENDING", details: { retryable: true },
        error: "The work file isn't ready yet. Nothing was changed; publish again shortly." });
    }
    const referencedResourceIds = [
      ...(readerMeta?.resourceIds || []), readerMeta?.coverResourceId,
      ...(collectionAtlasMeta?.resourceIds || []), collectionAtlasMeta?.coverResourceId,
      ...(discoveryLoopMeta?.resourceIds || []), discoveryLoopMeta?.coverResourceId,
    ].filter(Boolean).map(String);
    const gate = await screenForPublication({
      text: caption || "",
      mediaUrls: Array.isArray(media) ? media : [],
      metadata: { reader: readerMeta, collectionAtlas: collectionAtlasMeta, discoveryLoop: discoveryLoopMeta,
        vibeTags: Array.isArray(meta.vibeTags) ? meta.vibeTags.slice(0, 24) : [] },
      surface: "verse_post",
      ownerUserId: userId,
      // Owner decision, 25 Nov 2026: an invite-only Verse's posts are not text-screened (textPolicy.js).
      textPolicy: await verseTextPolicy({ verseId: numericVerseId, verseType }),
      // A claimed work-file stage still being checked is gated media in its own admission ("pending").
      resources: [...new Set(referencedResourceIds)].map((id) => ({ id,
        moderationStatus: readerStageClaims?.statuses?.get(String(id).toLowerCase()) || "clean" })),
    });
    if (gate.outcome === GATE_OUTCOMES.REJECTED) {
      logger.warn({ context: "createAestheticPost", userId, reasonCodes: gate.reasonCodes },
        "Publication refused by the gate");
      // PS-FUNC-API-122: the Verse's owner sees that a post was not published (generic wording; no reason codes).
      void recordVersePostOutcome({ verseId: numericVerseId, userId, personaId: subAcc?.id, outcome: "refused",
        surface: readerMeta ? "reader_work" : "post", operation: postOutcomeOperation(req, stagedMedia), traceId });
      if (textOperation) {
        await commitTextPost(textOperation, null);
        return await sendTextPostOutcome(req, res, textOperation);
      }
      return res.status(422).json({ ok: false, error: gate.safeReason, code: "content_refused" });
    }
    const gateBlock = pendingWorkFiles.length ? readerWorkFileHold(gateBlockFor(gate), gate, pendingWorkFiles) : gateBlockFor(gate);

    const post = await verseModel.createVersePost({
      userId,
      verseSubaccountId: subAcc.id,
      verseType,
      verseId: resolveSelfVersePostVerseId({
        // PHASE-10B: declare mode explicitly so the substrate boundary
        // refuses silent versetype-fallback in self-verse paths. If a
        // numericVerseId is supplied, the caller knows the instance.
        mode: numericVerseId ? "self-verse" : "predefined",
        verseType,
        verseId: numericVerseId,
        userId,
        context: "createAestheticPost",
      }),
      caption,
      media,
      hashtags,
      visibility: meta.visibility || "public",
      metadata: {
        primaryAesthetic: meta.primaryAesthetic || null,
        vibeTags: Array.isArray(meta.vibeTags) ? meta.vibeTags.slice(0, 24) : [],
        style: meta.style || {},
        allowComments: readerMeta ? readerMeta.discussionEnabled === true : (meta.allowComments ?? true),
        allowRemix: meta.allowRemix ?? true,
        contentWarning: readContentWarning(meta.contentWarning),
        // Absent when the gate approved, so an approved post is unchanged.
        ...(gateBlock ? { moderationGate: gateBlock } : {}),
        seed: meta.seed || null,
        ...(readerMeta ? { reader: readerMeta } : {}),
        // Showcase Works never reach this writer — see the typed-route gate above.
        ...(collectionAtlasMeta ? { collectionAtlas: collectionAtlasMeta } : {}),
        ...(discoveryLoopMeta ? { discoveryLoop: discoveryLoopMeta } : {}),
      },
      ...v2,
      // Force the text-first archive semantics for Reader works.
      ...(readerMeta ? READER_FEED_V2 : {}),
      // VERSE-B6 SR6-01: the durable receipt boundary for a keyed Reader create.
      ...(readerMeta && readerOperation ? { operation: readerOperation } : {}),
      ...(textOperation ? { textOperation } : {}),
      // Force the text_image/masonry/contextual semantics for Atlas entries.
      ...(collectionAtlasMeta ? COLLECTION_ATLAS_FEED_V2 : {}),
      // Force the image-dominant/masonry/gallery semantics for Discovery Loop.
      ...(discoveryLoopMeta ? DISCOVERY_LOOP_FEED_V2 : {}),
    });
    // The other request carrying this key committed first (SR6-01): answer
    // with that committed work's current truth; its side effects already ran.
    if (textOperation && post?.operationReplayed) return await sendTextPostOutcome(req, res, textOperation);
    if (post?.operationReplayed) {
      return sendReaderCreateOutcome(res, await readerCreateCommittedOutcome(post, { verseId: numericVerseId, userId }));
    }
    // Fence the bytes to match the post. Awaited rather than fired and
    // forgotten, unlike the embedding kick below: an unfenced object is
    // publicly cacheable from the moment the post exists, so the gap between
    // publishing and fencing is exactly the hole this closes.
    await recordPostMediaRestriction(
      post.id,
      classifyContent({ contentWarning: readContentWarning(meta.contentWarning) }).effective,
      { media },
    );
    // Queue embeddings job + trigger worker (Option B: event-driven)
    try {
      const captionForEmb = [
        caption,
        ...(Array.isArray(hashtags) ? hashtags.map(h => `#${h}`) : []),
      ].join(" ").trim();

      await verseModel.upsertEmbeddingJob({
        postId: post.id,
        verseType,
        payload: { media, caption: captionForEmb },
        status: "pending",
      });

      triggerEmbedWorkerProcess({ maxJobs: 25, maxSeconds: 60, traceId }).catch((e) => logger.warn({ err: e, context: 'embedWorker' }, 'Embed worker kick failed'));

    } catch (err) {
      logger.warn({ err, context: 'createAestheticPost' }, 'Enqueue embeddings failed');
    }
    // Phase 4B — Discovery Loop generic self-verse media feature jobs.
    // Additive + non-blocking: plans honest feature kinds (image / video
    // thumbnail / text) from the post's media + metadata.discoveryLoop and
    // arms durable self_verse_target_feature_jobs rows, keyed by
    // verse_id + recipe_key (never verse_type). The legacy embedding enqueue
    // above is untouched; a missing feature table degrades to a no-op.
    if (discoveryLoopMeta && numericVerseId) {
      try {
        await enqueueSelfVerseTargetFeatureJobsForPost({
          verseId: numericVerseId,
          recipeKey: DISCOVERY_LOOP_RECIPE_KEY,
          post: { id: post.id, caption, media, metadata: { discoveryLoop: discoveryLoopMeta } },
        });
      } catch (err) {
        logger.warn({ err, context: 'createAestheticPost' }, 'Discovery Loop feature enqueue failed (non-blocking)');
      }
    }
    if (readerStageClaims?.stageIds?.length) {
      void noteReaderWorkFilesPublished({ verseId: numericVerseId, userId }, { resourceIds: readerStageClaims.stageIds, workId: post.id });
    }
    if (textOperation) return await sendTextPostOutcome(req, res, textOperation);
    res.json({ ok: true, postId: post.id, post: projectVersePostForResponse(post),
      // PS-FUNC-API-065: the stage and the owner admission view say whether this is
      // an automated check (normal post for the author) or a person's queue.
      ...(gateBlock?.hold ? { review: publicationReviewForHeldBlock(gateBlock) } : {}) });
  } catch (e) {
    if (textOperation) return sendTextPostError(res, e, textOperation);
    if (e?.code === 'invalid_operation_identity') return sendTextPostError(res, e);
    // PS-FUNC-API-728: the insert itself refused a staged file another post already consumed; nothing was written.
    // The database raises only after that holder committed, and a keyed create commits its receipt with its post:
    // so if this key has a receipt, the holder is this same create (a lost-response retry raced its original) and
    // it replays; with no receipt the holder is another create and the refusal is definite. An unreadable receipt
    // keeps the existing uncertain-outcome answer below.
    // R222-READER-RESOURCE-STAGE: the same rule for a claimed Reader work-file stage (migration 27): another work
    // consumed it, or it was discarded meanwhile. Receipt first; with no receipt the 409 is definite.
    const consumedStage = composerStageConsumedError(e);
    const workFileRefusal = consumedStage ? null : readerWorkFileStageError(e);
    if (consumedStage || workFileRefusal) {
      let recoveredCreate = null;
      let receiptReadable = true;
      if (readerOperation) {
        try { recoveredCreate = await recoverReaderCreate(readerOperation, readerScope); }
        catch { receiptReadable = false; }
      }
      if (recoveredCreate) return sendReaderCreateOutcome(res, recoveredCreate);
      if (receiptReadable && consumedStage && sendVerseMediaError(res, consumedStage)) return;
      if (receiptReadable && workFileRefusal) {
        return res.status(workFileRefusal.httpStatus).json({ ok: false, error: workFileRefusal.error, code: workFileRefusal.code,
          ...(workFileRefusal.details ? { details: workFileRefusal.details } : {}) });
      }
    }
    logger.error({ err: e, context: 'createAestheticPost' }, 'Create aesthetic post failed');
    // A keyed Reader create never answers an ambiguous failure as definitive:
    // a typed operation outcome, or "unknown — resend the same key", which the
    // receipt boundary makes safe.
    if (readerOperation) return sendReaderCreateOutcome(res, await readerCreateFailureOutcome(e, readerOperation, readerScope));
    res.status(400).json({ ok: false, error: e.message || "create failed" });
  }
}

// `{ contentClassification }` when the stored metadata carries a valid enforced
// classification, `{}` otherwise. Only moderation writes it; an edit keeps it.
function enforcedClassificationOf(metadata) {
  const enforced = readEnforcedClassification(metadata);
  return enforced ? { contentClassification: enforced } : {};
}

export async function updateAestheticPost(req, res) {
  try {
    const meta = safeJsonParse(req.body?.meta, {});
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const numericVerseId = ctx?.verseId ?? (meta.verseId == null ? null : Number(meta.verseId) || null);
    // PHASE 10B-A2 Task 7 — same fence on the update path.
    const explicitVerseType = ctx?.verseType || meta.verseType || null;
    if (numericVerseId != null && !explicitVerseType) {
      logger.error({
        context: "updateAestheticPost",
        verseId: numericVerseId,
        userId,
      }, "Self-verse post update missing verseType — refusing silent fallback");
      return res.status(400).json({
        ok: false,
        error: "Self-verse post update requires verseType in runtime context.",
        code: "SELF_VERSE_MISSING_VERSE_TYPE",
      });
    }
    const verseType = explicitVerseType || "aesthetics";
    if (ctx) {
      ctx.verseType = verseType;
      if (ctx.verseId == null) ctx.verseId = numericVerseId;
    }
    const files = Array.isArray(req.files) ? req.files : [];

    const subAcc = await ensureSubaccount(ctx);
    if (!subAcc) throw new Error("No subaccount found for verseType");

    const postIdRaw = meta.postId;
    if (postIdRaw == null) throw new Error("Missing postId");

    const postId = Number(postIdRaw);
    if (!Number.isFinite(postId) || postId <= 0) throw new Error("Invalid postId");

    const existingPostRaw = await verseModel.getVersePost({ userId, postId });
    const existingPostForMedia = Array.isArray(existingPostRaw) ? existingPostRaw[0] : existingPostRaw;

    const media = await buildMediaFromMetaAndFiles(meta.mediaMeta, files, {
      folder: `verse/${verseType}/posts/${userId}`,
    });

    const caption = String(meta.caption || "").trim();
    const hashtags = normalizeHashtags(meta.hashtags);

    const v2Update = pickFeedV2Fields(meta);

    // Reader work edits use the typed CAS/idempotent mutation boundary below;
    // the generic whole-post RPC is intentionally unavailable for Reader.
    const rawReaderUpdate =
      meta && typeof meta.reader === "object" && !Array.isArray(meta.reader) ? meta.reader : null;
    if (await isReaderVerseContext(ctx)) {
      const authority = await resolveReaderPublicationAuthority({ verseId: numericVerseId, userId });
      if (!authority.ok) {
        return res.status(authority.status).json({
          ok: false,
          error: authority.status === 403 ? "Only the Reader owner can edit works." : "Reader not found.",
          code: authority.code,
        });
      }
      return res.status(409).json({
        ok: false,
        error: "Reader works must be changed through the typed Reader mutation route.",
        code: "READER_TYPED_MUTATION_REQUIRED",
      });
    }
    if (rawReaderUpdate) {
      return res.status(400).json({
        ok: false,
        error: "Reader metadata is only valid in an active Reader Verse.",
        code: "READER_CONTEXT_REQUIRED",
      });
    }

    // Showcase Work edits use the typed CAS/idempotent mutation boundary; the
    // generic whole-post RPC is intentionally unavailable for Showcase. This is
    // what stops a generic update from replacing a Work's metadata (and with it
    // the recipe identity that makes the row a Work at all), and what stops a
    // metadata-only edit from silently defaulting visibility back to public.
    const rawShowcaseUpdate =
      meta && typeof meta.showcase === "object" && !Array.isArray(meta.showcase) ? meta.showcase : null;
    if (await isShowcaseVerseContext(ctx)) {
      const authority = await resolveShowcasePublicationAuthority({ verseId: numericVerseId, userId });
      if (!authority.ok) {
        return res.status(authority.status).json({
          ok: false,
          error: authority.status === 403
            ? "Only the Showcase owner can edit works."
            : "Showcase not found.",
          code: authority.code,
        });
      }
      return res.status(409).json({
        ok: false,
        error: "Showcase works must be changed through the typed Showcase mutation route.",
        code: "SHOWCASE_TYPED_MUTATION_REQUIRED",
      });
    }
    if (rawShowcaseUpdate) {
      return res.status(400).json({
        ok: false,
        error: "Showcase metadata is only valid in an active Showcase Verse.",
        code: "SHOWCASE_CONTEXT_REQUIRED",
      });
    }

    // Collection Atlas recipe update: merge metadata.collectionAtlas onto the
    // existing post so a partial edit never drops previously-saved entry fields
    // (title/capturedAt/resourceIds/section/tags), and existing sibling metadata
    // keys are preserved (the update RPC replaces the whole metadata column, so
    // we resend the full merged object). An update that omits meta.collectionAtlas
    // leaves the existing metadata.collectionAtlas intact. Non-Atlas updates are
    // untouched and keep rebuilding the aesthetic-only metadata shape.
    let collectionAtlasUpdateMeta = null;
    let existingMetadataForAtlas = null;
    const rawAtlasUpdate =
      meta && typeof meta.collectionAtlas === "object" && !Array.isArray(meta.collectionAtlas) ? meta.collectionAtlas : null;
    if (rawAtlasUpdate && (await isCollectionAtlasVerseContext(ctx))) {
      let existingRow = null;
      try {
        const fetched = await verseModel.getVersePost({ userId, postId });
        existingRow = Array.isArray(fetched) ? fetched[0] : fetched;
      } catch (err) {
        logger.warn({ err, postId, context: "updateAestheticPost.collectionAtlas" }, "failed to read existing collection atlas post");
      }
      const existingMetadata =
        existingRow && existingRow.metadata && typeof existingRow.metadata === "object"
          ? existingRow.metadata
          : {};
      const existingAtlas =
        existingMetadata.collectionAtlas && typeof existingMetadata.collectionAtlas === "object"
          ? existingMetadata.collectionAtlas
          : null;
      const { collectionAtlas, errors } = normalizeCollectionAtlasMetadata(rawAtlasUpdate, { mode: "update", existingCollectionAtlas: existingAtlas });
      if (errors.length) {
        return res
          .status(400)
          .json({ ok: false, error: errors.join("; "), code: "COLLECTION_ATLAS_METADATA_INVALID" });
      }
      const resolved = await resolveCollectionAtlasResourceIds(
        { verseId: numericVerseId, resourceIds: collectionAtlas.resourceIds, coverResourceId: collectionAtlas.coverResourceId },
        { listResourcesForVerse: listResourcesWithoutStages }
      );
      // Fail closed on any invalid resource reference (see create path).
      if (resolved.droppedResourceIds.length || resolved.coverDropped) {
        return res.status(400).json({
          ok: false,
          error: "One or more attached resources are invalid or not part of this verse.",
          code: "COLLECTION_ATLAS_RESOURCE_INVALID",
        });
      }
      collectionAtlas.resourceIds = resolved.resourceIds;
      collectionAtlas.coverResourceId = resolved.coverResourceId;
      collectionAtlasUpdateMeta = collectionAtlas;
      existingMetadataForAtlas = existingMetadata;
    }

    // Discovery Loop recipe update: merge metadata.discoveryLoop onto the
    // existing post so a partial edit never drops previously-saved fields
    // (title/caption/prompt/drop/tags/capturedAt/resourceIds/manager fields),
    // and existing sibling metadata keys are preserved (the update RPC replaces
    // the whole metadata column, so we resend the full merged object). An update
    // that omits meta.discoveryLoop leaves the existing metadata.discoveryLoop
    // intact. Non-Discovery-Loop updates are untouched.
    let discoveryLoopUpdateMeta = null;
    let existingMetadataForDiscoveryLoop = null;
    const rawDiscoveryLoopUpdate =
      meta && typeof meta.discoveryLoop === "object" && !Array.isArray(meta.discoveryLoop) ? meta.discoveryLoop : null;
    if (rawDiscoveryLoopUpdate && (await isDiscoveryLoopVerseContext(ctx))) {
      let existingRow = null;
      try {
        const fetched = await verseModel.getVersePost({ userId, postId });
        existingRow = Array.isArray(fetched) ? fetched[0] : fetched;
      } catch (err) {
        logger.warn({ err, postId, context: "updateAestheticPost.discoveryLoop" }, "failed to read existing discovery loop post");
      }
      const existingMetadata =
        existingRow && existingRow.metadata && typeof existingRow.metadata === "object"
          ? existingRow.metadata
          : {};
      const existingDiscoveryLoop =
        existingMetadata.discoveryLoop && typeof existingMetadata.discoveryLoop === "object"
          ? existingMetadata.discoveryLoop
          : null;
      // Manager-owned fields: a member update can never overwrite the existing
      // featured/pinned/sortIndex (normalize inherits them when !isManager).
      const actorAccess = await _userCanReadVerse({ verseId: numericVerseId, userId });
      const isManager = actorAccess.ok && (
        actorAccess.isOwner || ["owner", "mod", "moderator", "admin"].includes(String(actorAccess.role || "").toLowerCase())
      );
      const { discoveryLoop, errors } = normalizeDiscoveryLoopMetadata(rawDiscoveryLoopUpdate, { mode: "update", existingDiscoveryLoop, isManager });
      if (errors.length) {
        return res
          .status(400)
          .json({ ok: false, error: errors.join("; "), code: "DISCOVERY_LOOP_METADATA_INVALID" });
      }
      const resolved = await resolveDiscoveryLoopResourceIds(
        { verseId: numericVerseId, resourceIds: discoveryLoop.resourceIds, coverResourceId: discoveryLoop.coverResourceId },
        { listResourcesForVerse: listResourcesWithoutStages }
      );
      // Fail closed on any invalid resource reference (see create path).
      if (resolved.droppedResourceIds.length || resolved.coverDropped) {
        return res.status(400).json({
          ok: false,
          error: "One or more attached resources are invalid or not part of this verse.",
          code: "DISCOVERY_LOOP_RESOURCE_INVALID",
        });
      }
      discoveryLoop.resourceIds = resolved.resourceIds;
      discoveryLoop.coverResourceId = resolved.coverResourceId;
      // Re-derive mediaType from the update's media / content; the existing
      // value is preserved as the hint when media is not resent.
      discoveryLoop.mediaType = deriveDiscoveryLoopMediaType({
        media,
        sourceUrl: discoveryLoop.sourceUrl,
        hasText: !!(caption || discoveryLoop.caption || discoveryLoop.title),
        hint: discoveryLoop.mediaType,
      });
      discoveryLoopUpdateMeta = discoveryLoop;
      existingMetadataForDiscoveryLoop = existingMetadata;
    }

    // Showcase Works never reach this writer — see the typed-route gate above.
    // Named, because the byte fence below must follow exactly what is stored:
    // the Atlas and Discovery Loop branches keep the existing metadata (and its
    // contentWarning / contentClassification) while their composers never send
    // `meta.contentWarning`.
    const builtMetadata = collectionAtlasUpdateMeta
      ? { ...existingMetadataForAtlas, collectionAtlas: collectionAtlasUpdateMeta }
      : discoveryLoopUpdateMeta
        ? { ...existingMetadataForDiscoveryLoop, discoveryLoop: discoveryLoopUpdateMeta }
        : {
            // Partial recipe updates keep accepted metadata when the namespace is omitted.
            ...(existingPostForMedia?.metadata || {}),
            primaryAesthetic: meta.primaryAesthetic || null,
            vibeTags: Array.isArray(meta.vibeTags) ? meta.vibeTags.slice(0, 24) : [],
            style: meta.style || {},
            allowComments: meta.allowComments ?? true,
            allowRemix: meta.allowRemix ?? true,
            contentWarning: readContentWarning(meta.contentWarning),
            // A moderator's enforced classification is not the author's to
            // drop: the update RPC replaces the whole metadata column, so the
            // stored value is carried forward (the database guard
            // rora_posts_enforced_classification keeps it even if this read
            // raced a moderator's write).
            ...enforcedClassificationOf(existingPostForMedia?.metadata),
          };

    // ── The publication gate, for an edit ──
    // Before the write, exactly as on create: an edit can turn an approved post
    // into anything, and every later hook either runs after the commit or defers
    // to the decision made about the OLD content. Unchanged content (a pin, a
    // cover, a visibility change) is not re-screened and keeps its decision;
    // changed content is refused, or held by the trigger in the same
    // transaction as the write. See `publicationEditGate.js`.
    const editGate = await screenPostEdit({
      previous: existingPostForMedia
        ? { text: existingPostForMedia.text_content, media: existingPostForMedia.media, metadata: existingPostForMedia.metadata }
        : null,
      next: { text: caption, media, metadata: builtMetadata },
      postId,
      surface: "verse_post_edit",
      ownerUserId: userId,
    });
    if (editGate.decision === EDIT_DECISIONS.REFUSED) {
      logger.warn({ context: "updateAestheticPost", userId, postId, reasonCodes: editGate.gate?.reasonCodes || [] },
        "Edit refused by the publication gate");
      return res.status(422).json({ ok: false, error: editGate.safeReason, code: "content_refused" });
    }
    const nextMetadata = metadataWithEditGate(builtMetadata, editGate, existingPostForMedia?.metadata);

    const post = await verseModel.updateVersePost({
      userId,
      postId,
      verseType,
      verseId: numericVerseId ? String(numericVerseId) : null,
      caption,
      media,
      hashtags,
      visibility: meta.visibility || "public",
      metadata: nextMetadata,
      ...v2Update,
      // Keep Atlas entries text_image/masonry/contextual on every update.
      ...(collectionAtlasUpdateMeta ? COLLECTION_ATLAS_FEED_V2 : {}),
      // Keep Discovery Loop posts image-dominant/masonry/gallery on every update.
      ...(discoveryLoopUpdateMeta ? DISCOVERY_LOOP_FEED_V2 : {}),
    });

    await cleanupOwnedVersePostMedia(existingPostForMedia?.media, {
      verseType,
      userId,
      retainedMedia: media,
    });

    // Re-fence on every update, because both halves can change: the author may
    // add or remove the mark, and the media set may change under it. The
    // recorder rewrites the whole post's rows rather than diffing, so removing
    // the mark releases the fence and removing an image drops its row, with no
    // second code path to keep in step. The classification is the STORED one
    // (author warning and any enforced classification), never the request's:
    // a recipe edit that preserves a mature mark must not release its fence.
    // The row the update RPC returned is what is stored (after the database
    // guard), so the fence follows it rather than the object this request sent.
    const storedMetadata = post?.metadata && typeof post.metadata === "object" ? post.metadata : nextMetadata;
    await recordPostMediaRestriction(
      post.id,
      classifyContent(storedMetadata).effective,
      { media: post?.media ?? media, metadata: storedMetadata },
    );

    // Phase 4B — regenerate Discovery Loop media features after an update:
    // existing feature rows for this post are marked stale, then fresh jobs
    // are armed for the kinds the updated media/caption honestly support
    // (source_hash keeps unchanged inputs cheap). Non-blocking + additive.
    if (discoveryLoopUpdateMeta && numericVerseId) {
      try {
        await enqueueSelfVerseTargetFeatureJobsForPost({
          verseId: numericVerseId,
          recipeKey: DISCOVERY_LOOP_RECIPE_KEY,
          post: { id: post.id, caption, media, metadata: { discoveryLoop: discoveryLoopUpdateMeta } },
          stale: true,
        });
      } catch (err) {
        logger.warn({ err, context: 'updateAestheticPost' }, 'Discovery Loop feature enqueue failed (non-blocking)');
      }
    }

    // A held edit with pictures waits for the media scan, so wake the worker
    // the way a create does instead of waiting for the next scheduler tick.
    if (editGate.decision === EDIT_DECISIONS.HELD && editGate.gate?.checks?.media?.required) {
      triggerEmbedWorkerProcess({ maxJobs: 3, maxSeconds: 25, traceId: getTraceId(req) })
        .catch((e) => logger.warn({ err: e, context: 'embedWorker' }, 'Embed worker kick failed'));
    }

    // `review` is new and additive: present only when the edit is held, so the
    // author can be told their change is in review rather than published.
    return res.json({
      ok: true, postId: post.id, post: projectVersePostForResponse(post),
      ...(editGate.review ? { review: editGate.review } : {}),
    });
  } catch (e) {
    logger.error({ err: e, context: 'updateAestheticPost' }, 'Update aesthetic post failed');
    return res.status(400).json({ ok: false, error: e.message || "update failed" });
  }
}

export async function deleteAestheticPost(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const ctx = req.verseCtx;
    const userId = Number(ctx?.userId ?? getAuthIds(req).userId);
    const postId = Number(req.params.postId);
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query?.verseType);
    const verseIdRaw = ctx?.verseId ?? req.query?.verseId ?? null;
    const verseId = verseIdRaw == null || verseIdRaw === "" ? null : String(verseIdRaw).trim();
    if (!Number.isSafeInteger(userId) || !Number.isSafeInteger(postId) || postId <= 0 || !verseType) {
      return res.status(400).json({ ok: false, error: "Invalid post target", traceId });
    }
    if (verseId != null && (!verseId || verseId.length > 160)) {
      return res.status(400).json({ ok: false, error: "Invalid Verse target", traceId });
    }

    if (await isReaderVerseContext(ctx)) {
      return res.status(409).json({ ok: false, error: "Reader works must be deleted through the typed Reader route.", code: "READER_TYPED_MUTATION_REQUIRED", traceId });
    }
    if (await isShowcaseVerseContext(ctx)) {
      return res.status(409).json({ ok: false, error: "Showcase works must be deleted through the typed Showcase route.", code: "SHOWCASE_TYPED_MUTATION_REQUIRED", traceId });
    }

    const subAcc = await ensureSubaccount(ctx);
    if (!subAcc) return sendError(res, traceId, 404, "Post not found");
    const mutation = await verseModel.deleteOwnedVersePost({
      postId,
      userId,
      verseSubaccountId: subAcc.id,
      verseType,
      verseId,
    });
    if (mutation.outcome === "not_found") return sendError(res, traceId, 404, "Post not found");

    await cleanupOwnedVersePostMedia(mutation.result?.media, { verseType, userId });
    observeContentChange({
      verseId,
      contentKind: CONTENT_KIND.POST,
      contentId: String(postId),
      change: CONTENT_CHANGE.REMOVED,
      actorUserId: userId,
      actorSubaccountId: subAcc.id,
      hasMedia: mediaRows(mutation.result?.media).length > 0,
      visibility: mutation.result?.visibility || null,
      recipeInstanceId: mutation.result?.recipe_instance_id || null,
    });
    return res.json({ ok: true, deleted: true, postId, traceId });
  } catch (error) {
    logError({ traceId, where: "deleteAestheticPost", req, err: error });
    return sendError(res, traceId, 500, "Failed to delete post");
  }
}

export async function getAestheticPost(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const verseTypeInput = normalizeOptionalVerseType(ctx?.verseType || req.query?.verseType);

    const postIdRaw = req.query?.postId;
    if (postIdRaw == null) throw new Error("Missing postId");
    if (!/^\d+$/.test(String(postIdRaw))) throw new Error("Invalid postId");

    const postId = Number(postIdRaw);
    if (!Number.isFinite(postId) || postId <= 0) throw new Error("Invalid postId");

    const post = await verseModel.getVersePost({ userId, postId });
    const postRow = Array.isArray(post) ? post[0] : post;
    if (!postRow?.id) return res.status(404).json({ ok: false, error: "Post not found" });

    const verseType =
      verseTypeInput ||
      String(postRow?.verse_type || "").trim().toLowerCase() ||
      AESTHETIC_VERSE_TYPE;

    const verseIdFromQuery = ctx?.verseId ?? req.query?.verseId;
    const verseIdFromPost = postRow?.verse_id;
    const numericVerseId =
      (verseIdFromQuery != null ? Number(verseIdFromQuery) : Number(verseIdFromPost)) || null;

    const viewerSubAcc = await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!viewerSubAcc) {
      return res.status(404).json({ ok: false, error: "No subaccount found for verseType" });
    }

    const access = await resolvePostPrivateAccess({
      post: postRow,
      viewerSubAcc,
      verseType,
      verseId: numericVerseId,
    });
    if (!access.canView) {
      if (access.visibilityDenied) return res.status(404).json({ ok: false, error: "Post not found" });
      return res.status(403).json({ ok: false, error: "Account is private", privacy: access.access });
    }
    // PS-SEC-API-737 audit: resolvePostPrivateAccess skips post visibility on the predefined path, so another account
    // opened a predefined Only-me post by id here. The reader rule first (the author keeps their own; the read filter
    // below still gives the author their owner view).
    if (!(await readPostItemsForViewer([postRow], { viewerSubAcc })).readable.length) {
      return res.status(404).json({ ok: false, error: "Post not found" });
    }

    const filteredPost = await filterSinglePost(postRow, userId);
    if (!filteredPost) return res.status(404).json({ ok: false, error: "Post not found" });

    // Knowing the id is not permission to read it. A detail route is the one
    // place a restriction is easiest to route around, so the same decision the
    // feed makes is re-made here against current authority rather than trusted
    // from whatever listed the post.
    const projected = projectVersePostForResponse(filteredPost);
    const guarded = await guardSingleContent(projected, req, { metadataOf: (row) => row?.metadata ?? null });
    // Deliberately the same 404 the visibility denial above returns: a distinct
    // status would confirm the post exists to someone refused it.
    if (!guarded.item) return res.status(404).json({ ok: false, error: "Post not found" });

    res.json({ ok: true, post: guarded.item });
  } catch (e) {
    logger.error({ err: e, context: 'getAestheticPost' }, 'Get aesthetic post failed');
    res.status(400).json({ ok: false, error: e.message || "get failed" });
  }
}

// like post, comment and retrive comments functions
export async function likeVersePost(req, res) {
  const traceId = getTraceId(req, res);

  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const { postId } = req.params;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!/^\d+$/.test(String(postId))) {
      return res.status(400).json({ error: "Invalid postId", traceId });
    }

    const postRaw = await loadPostForViewer(Number(postId));
    const postForAccess = Array.isArray(postRaw) ? postRaw[0] : postRaw;
    if (!postForAccess) return sendError(res, traceId, 404, "Post not found");
    // 2.2.19k S1.2: a Reader work takes no like.
    if (isReaderWork(postForAccess)) return res.status(409).json({ ...LIKES_NOT_OFFERED, traceId });
    const { verseType, verseId: numericVerseId } = resolvePostRuntime(ctx, postForAccess);
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    const viewerSubAcc = await ensureSubaccount(ctx);
    if (!viewerSubAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const postAccess = await resolvePostPrivateAccess({
      post: postForAccess,
      viewerSubAcc,
      verseType,
    });
    if (!postAccess.canView) {
      if (postAccess.visibilityDenied) return sendError(res, traceId, 404, "Post not found");
      return res.status(403).json({ error: "Account is private", traceId, privacy: postAccess.access });
    }
    // PS-FUNC-API-501: another viewer never acts on a held, removed, under-review or Only-me post.
    if (!(await viewerMayReadPost(postForAccess, viewerSubAcc))) return sendError(res, traceId, 404, "Post not found");

    const payload = await verseModel.toggleLike({ postId, userId });
    // payload = { liked: boolean, like_count: number }

    if (payload?.liked) {
      await activityGuardedWrite(
        traceId,
        "likeVersePost.activity",
        { verseType, objectId: Number(postId) },
        async () => {
          const raw = await loadPostForViewer(Number(postId));
          const post = Array.isArray(raw) ? raw[0] : raw;

          if (!post) {
            logActivityDebug(traceId, "warn", "likeVersePost.activity.skip", {
              reason: "post_missing",
              postId: Number(postId),
            });
            return null;
          }

          // PLATFORM-SWEEP 2.2.8 (owner): the official @rora account is never notified (its curated posts).
          if (await isOfficialSystemAuthor(post?.user_id ?? post?.userId)) {
            logActivityDebug(traceId, "info", "likeVersePost.activity.skip", { reason: "system_author", postId: Number(postId) });
            return null;
          }

          let recipientSubAccId =
            post?.verse_subaccount_id ??
            post?.verseSubaccountId ??
            null;

          if (!recipientSubAccId) {
            const ownerUserId = post?.user_id ?? post?.userId ?? null;
            if (ownerUserId) {
              const recipientSubAcc = await fetchSubAccountUserForRequest({
                userId: ownerUserId,
                verseType,
                verseId: numericVerseId,
              });
              recipientSubAccId = recipientSubAcc?.id ?? null;
            }
          }

          const actorSubAcc = await fetchSubAccountUserForRequest({
            userId,
            verseType,
            verseId: numericVerseId,
          });

          logActivityDebug(traceId, "info", "likeVersePost.activity.resolved", {
            postId: Number(postId),
            recipientSubAccId,
            actorSubAccId: actorSubAcc?.id ?? null,
            // shows you if you’re missing the expected fields
            postKeys: ACTIVITY_DEBUG ? Object.keys(post || {}) : undefined,
          });

          if (!recipientSubAccId || !actorSubAcc?.id) {
            logActivityDebug(traceId, "warn", "likeVersePost.activity.skip", {
              reason: "missing_recipient_or_actor",
              recipientSubAccId,
              actorSubAccId: actorSubAcc?.id ?? null,
            });
            return null;
          }

          if (String(recipientSubAccId) === String(actorSubAcc.id)) {
            logActivityDebug(traceId, "info", "likeVersePost.activity.skip", {
              reason: "self_notification",
              recipientSubAccId,
              actorSubAccId: actorSubAcc.id,
            });
            return null;
          }

          const okNotify = await shouldNotify(Number(recipientSubAccId), verseType, "likes");
          if (!okNotify) {
            logActivityDebug(traceId, "info", "likeVersePost.activity.skip", {
              reason: "recipient_opted_out",
              kind: "likes",
              recipientSubAccId,
            });
            return null;
          }

          const dedupeKey = makeDedupeKey({
            verseType,
            activityType: "like_post",
            objectType: "post",
            objectId: Number(postId),
            windowSec: ACTIVITY_ROLLUP_WINDOW_SEC,
          });

          // Try to read existing rollup, but LOG if it fails instead of silently eating it
          let actors = [subAccToActor(actorSubAcc)];
          const existing = await activityGuardedWrite(
            traceId,
            "likeVersePost.activity.getExisting",
            { verseType, recipientSubAccId: Number(recipientSubAccId), objectId: Number(postId) },
            async () =>
              verseModel.getActivityByDedupeKey({
                verseType,
                recipientSubAccId: Number(recipientSubAccId),
                dedupeKey,
              })
          );

          if (existing?.payload) {
            const prev = existing.payload || {};
            const prevActors =
              Array.isArray(prev.actors) ? prev.actors :
              prev.actor ? [prev.actor] : [];
            actors = mergeActors(prevActors, subAccToActor(actorSubAcc), 3);
          }

          // The actual write, with loud logs on failure + schema mismatch hints
          return await verseModel.upsertLikePostActivity({
            verseType,
            recipientSubAccId: Number(recipientSubAccId),
            actorSubAccId: actorSubAcc.id,
            postId: Number(postId),
            actor: subAccToActor(actorSubAcc),
            actors,
            intent: {
              type: "OPEN_POST_FOCUS",
              payload: { postId: Number(postId), verseType, initialLeftView: "likes" },
            },
            dedupeKey,
          });
        }
      );

      applyTasteSignalFromPostInteraction({
        userId,
        verseType,
        postId: Number(postId),
        eventType: "like",
        traceId,
        refreshTracker: true,
      }).catch((err) => {
        trackerLog(traceId, "taste_after_like_failed", {
          userId,
          verseType,
          postId: Number(postId),
          err: safeErr(err),
        });
      });
    }

    return res.status(200).json(await withPostMutationCounts({
      message: payload.liked ? "Post liked" : "Post unliked",
      payload,
      traceId,
    }, postId, userId, req.viewerEligibility));
  } catch (err) {
    logError({ traceId, where: "likeVersePost.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to toggle like");
  }
}

/**
 * PS-SEC-API-071 class: may this viewer read this one post (the reader rule of postReaderAccess.js)? The author
 * always may; anyone else only when its moderation state is visible and released and its visibility admits them.
 * Throws when the moderation state or the post row cannot be read (the caller answers 500, never the comments).
 */
async function viewerMayReadPost(post, viewerSubAcc) {
  return (await filterPostItemsForReader([post], { viewerSubAcc })).length > 0;
}

/**
 * PS-FUNC-API-501 (round 2.2.9): the post a VIEWER acts on, by id, whoever wrote it. The author-only
 * get_verse_post (verseModel.getVersePost) answered every other viewer with an all-NULL row, which the contact gate
 * refused, so a like, comment, view, watch, board save or saves read on anyone else's post answered 404 (since
 * e5e33529). This reads the row by id (scope 'verse') and drops a post whose author is hidden (pending deletion,
 * erased, restore-restricted: the lifecycle rule the feed applies). It grants nothing: the caller still applies
 * resolvePostPrivateAccess (blocks, self-Verse membership, account privacy) and the reader rule (held, removed,
 * under review, Only-me). Null when there is no readable row.
 */
async function loadPostForViewer(postId) {
  const row = await verseModel.getVersePostById({ postId });
  if (!row?.id) return null;
  const [visible] = await filterLifecycleContent([row], "post");
  return visible || null;
}

export async function getVersePostComments(req, res) {
  const traceId = getTraceId(req, res);

  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const { postId } = req.params;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!/^\d+$/.test(String(postId))) {
      return res.status(400).json({ error: "Invalid postId", traceId });
    }

    const postRaw = await loadPostForViewer(Number(postId));
    const postForAccess = Array.isArray(postRaw) ? postRaw[0] : postRaw;
    if (!postForAccess) return sendError(res, traceId, 404, "Post not found");
    const { verseType } = resolvePostRuntime(ctx, postForAccess);
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    const viewerSubAcc = await ensureSubaccount(ctx);
    if (!viewerSubAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const postAccess = await resolvePostPrivateAccess({
      post: postForAccess,
      viewerSubAcc,
      verseType,
    });
    if (!postAccess.canView) {
      if (postAccess.visibilityDenied) return sendError(res, traceId, 404, "Post not found");
      return res.status(403).json({ error: "Account is private", traceId, privacy: postAccess.access });
    }
    // PS-SEC-API-071 class (release 2.2.3): the comments of a post follow the post's reader rule. A viewer who may
    // not read the post (held by its checks, removed, Only-me, outside its self-Verse audience) gets the same 404 as
    // Post Focus, and no comment. The author and every permitted reader are unchanged. Fails closed (an unreadable
    // moderation state answers 500).
    if (!(await viewerMayReadPost(postForAccess, viewerSubAcc))) return sendError(res, traceId, 404, "Post not found");

    const comments = await verseModel.getInteractionsForPost({
      postId,
      scope: "verse",
      verseType,
    });

    const filteredComments = await filterComments(comments || [], userId);
    // 2.2.17 items 4/8: authors' pictures projected like every other surface (verseCommentPresenter.js).
    return res.json({ comments: presentVerseComments(filteredComments), traceId });
  } catch (err) {
    logError({ traceId, where: "getVersePostComments.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}


export async function createVersePostComment(req, res) {
  const traceId = getTraceId(req, res);
  let postForComment = null;

  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const { postId } = req.params;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!/^\d+$/.test(String(postId))) {
      return res.status(400).json({ error: "Invalid postId", traceId });
    }

    const text = String(req.body?.text || "").trim();
    const parent_comment_id =
      req.body?.parent_comment_id == null ? null : String(req.body.parent_comment_id);

    if (!text) return res.status(400).json({ error: "Missing text", traceId });
    if (parent_comment_id !== null && !/^\d+$/.test(parent_comment_id)) {
      return res.status(400).json({ error: "Invalid parent_comment_id", traceId });
    }

    const raw = await loadPostForViewer(postId);
    const post = Array.isArray(raw) ? raw[0] : raw;
    postForComment = post;
    if (!post) return sendError(res, traceId, 404, "Post not found");
    const { verseType, verseId: numericVerseId } = resolvePostRuntime(ctx, post);
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    // enforce access + allowComments
    const viewerSubAcc = await ensureSubaccount(ctx);
    if (!viewerSubAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const postAccess = await resolvePostPrivateAccess({
      post,
      viewerSubAcc,
      verseType,
    });
    if (!postAccess.canView) {
      if (postAccess.visibilityDenied) return sendError(res, traceId, 404, "Post not found");
      return res.status(403).json({ error: "Account is private", traceId, privacy: postAccess.access });
    }
    // PS-SEC-API-071 class (release 2.2.3): nobody comments on a post they may not read (and so never learns, by a
    // 201, that a held or Only-me post exists, or notifies its author through it). Same rule and 404 as the read.
    if (!(await viewerMayReadPost(post, viewerSubAcc))) return sendError(res, traceId, 404, "Post not found");

    let md = post?.metadata;
    if (typeof md === "string") {
      try { md = JSON.parse(md); } catch { md = {}; }
    }
    if (md?.allowComments === false) {
      return res.status(403).json({ error: "Comments disabled for this post", traceId });
    }

    let item;
    try {
      item = await verseModel.createInteraction({
        postId,
        userId,
        text,
        parent_comment_id: parent_comment_id === null ? null : parent_comment_id,
        scope: "verse",
        verseType,
        verseId: post?.verse_id ?? post?.verseId ?? null,
      });
      // after item is created successfully
      try {
        if (verseType) {
          // resolve recipient (post owner)
          let recipientSubAccId =
            postForComment?.verse_subaccount_id ??
            postForComment?.verseSubaccountId ??
            null;

          if (!recipientSubAccId) {
            const ownerUserId = postForComment?.user_id ?? postForComment?.userId ?? null;
            if (ownerUserId) {
              const recipientSubAcc = await fetchSubAccountUserForRequest({
                userId: ownerUserId,
                verseType,
                verseId: numericVerseId,
              });
              recipientSubAccId = recipientSubAcc?.id ?? null;
            }
          }

          // skip if missing or self
          const actorSubAcc = await fetchSubAccountUserForRequest({
            userId,
            verseType,
            verseId: numericVerseId,
          });

          if(!recipientSubAccId || !actorSubAcc?.id || String(recipientSubAccId) === String(actorSubAcc.id)){
            // skip activity write for self-comment or missing IDs
          }else{
            const okNotify = await shouldNotify(Number(recipientSubAccId), verseType, "comments");
            if (okNotify) {
              await activityGuardedWrite(
                traceId,
                "createVersePostComment.activity",
                { verseType, objectId: Number(postId) },
                async () =>
                  recordCommentActivity({
                    verseType,
                    verseId: numericVerseId,
                    postId: Number(postId),
                    actorUserId: userId,
                    commentText: text,
                    commentId: item?.id || null,
                    traceId,
                  })
              );
            }
          }
        }
      } catch (e) {
        // This outer catch should basically never trigger now, but keep it noisy if it does.
        logError({
          traceId,
          where: "createVersePostComment.activity.unhandled",
          req,
          extra: { postId, userId },
          err: e,
        });
      }

    } catch (err) {
      logError({
        traceId,
        where: "createVersePostComment.createInteraction",
        req,
        extra: { postId, userId },
        err,
      });
      return sendError(res, traceId, 500, "Failed to create comment");
    }

    if (verseType && item?.id) {
      applyTasteSignalFromPostInteraction({
        userId,
        verseType,
        postId: Number(postId),
        eventType: "comment",
        traceId,
        refreshTracker: true,
      }).catch((err) => {
        trackerLog(traceId, "taste_after_comment_failed", {
          userId,
          verseType,
          postId: Number(postId),
          commentId: item?.id,
          err: safeErr(err),
        });
      });
    }

    // 2.2.17 item 8: the new comment carries its author's (projected) profile, so the row is exact at once.
    return res.json(await withPostMutationCounts({ comment: presentVerseComment(item), traceId }, postId, userId, req.viewerEligibility));
  } catch (err) {
    logError({ traceId, where: "createVersePostComment.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

async function mutateVersePostComment(req, res, operation) {
  const traceId = getTraceId(req, res);
  try {
    const ctx = req.verseCtx;
    const userId = Number(ctx?.userId);
    const postId = Number(req.params.postId);
    const commentId = Number(req.params.commentId);
    if (!Number.isSafeInteger(userId)) return sendError(res, traceId, 401, "Unauthorized");
    if (!Number.isSafeInteger(postId) || postId <= 0 || !Number.isSafeInteger(commentId) || commentId <= 0) {
      return res.status(400).json({ error: "Invalid comment target", traceId });
    }

    const raw = await loadPostForViewer(postId);
    const post = Array.isArray(raw) ? raw[0] : raw;
    if (!post) return sendError(res, traceId, 404, "Comment not found");
    const { verseType } = resolvePostRuntime(ctx, post);
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    const viewerSubAcc = await ensureSubaccount(ctx);
    if (!viewerSubAcc) return sendError(res, traceId, 404, "Comment not found");
    const access = await resolvePostPrivateAccess({ post, viewerSubAcc, verseType });
    if (!access.canView) return sendError(res, traceId, 404, "Comment not found");
    // PS-FUNC-API-501: never on a post this viewer may not read (held, removed, under review, Only-me).
    if (!(await viewerMayReadPost(post, viewerSubAcc))) return sendError(res, traceId, 404, "Comment not found");

    const mutation = await mutateOwnedComment({
      commentId,
      postId,
      userId,
      operation,
      text: operation === "edit" ? req.body.text : null,
    });
    if (mutation.outcome === "not_found") return sendError(res, traceId, 404, "Comment not found");
    if (mutation.outcome === "invalid_text") {
      return res.status(400).json({ error: "Comment text required", traceId });
    }
    if (operation === "delete") {
      return res.json(await withPostMutationCounts({ deleted: true, commentId, traceId }, postId, userId, req.viewerEligibility));
    }

    moderateComment(mutation.result, "verse").catch((error) => logger.error(
      { err: error, context: "verse.editComment.moderation", commentId, traceId },
      "Verse comment moderation hook failed after edit"
    ));
    return res.json(await withPostMutationCounts({ comment: presentVerseComment(mutation.result), traceId }, postId, userId, req.viewerEligibility));
  } catch (err) {
    logError({ traceId, where: `mutateVersePostComment.${operation}`, req, err });
    return sendError(res, traceId, 500, `Failed to ${operation} comment`);
  }
}

export function editVersePostComment(req, res) {
  return mutateVersePostComment(req, res, "edit");
}

export function deleteVersePostComment(req, res) {
  return mutateVersePostComment(req, res, "delete");
}

export async function viewVersePost(req, res) {
  const traceId = getTraceId(req, res);

  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const { postId } = req.params;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!/^\d+$/.test(String(postId))) {
      return res.status(400).json({ error: "Invalid postId", traceId });
    }

    const postRaw = await loadPostForViewer(Number(postId));
    const postForAccess = Array.isArray(postRaw) ? postRaw[0] : postRaw;
    if (!postForAccess) return sendError(res, traceId, 404, "Post not found");
    const { verseType } = resolvePostRuntime(ctx, postForAccess);
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    const viewerSubAcc = await ensureSubaccount(ctx);
    if (!viewerSubAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const postAccess = await resolvePostPrivateAccess({
      post: postForAccess,
      viewerSubAcc,
      verseType,
    });
    if (!postAccess.canView) {
      if (postAccess.visibilityDenied) return sendError(res, traceId, 404, "Post not found");
      return res.status(403).json({ error: "Account is private", traceId, privacy: postAccess.access });
    }
    // PS-FUNC-API-501: a view is recorded only on a post this viewer may read.
    if (!(await viewerMayReadPost(postForAccess, viewerSubAcc))) return sendError(res, traceId, 404, "Post not found");

    const payload = await verseModel.recordPostView({ postId, userId });
    // payload = { viewed: boolean, view_count: number }

    if (payload?.viewed && verseType) {
      applyTasteSignalFromPostInteraction({
        userId,
        verseType,
        postId: Number(postId),
        eventType: "open",
        traceId,
        refreshTracker: false,
      }).catch((err) => {
        trackerLog(traceId, "taste_after_open_failed", {
          userId,
          verseType,
          postId: Number(postId),
          err: safeErr(err),
        });
      });
    }

    return res.json({
      ok: true,
      viewed: !!payload.viewed,
      viewCount: Number(payload.view_count || 0),
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "viewVersePost", req, err });
    return sendError(res, traceId, 500, "Failed to record view");
  }
}

// ─────────────────────────────────────────────────────────────────────────
// PHASE 4 — Explore truth closure.
//
// Two separate defects, and only one of them is speed.
//
// SPEED: getAestheticExplore performs its own full-corpus traversal, and the
// browser fires it CONCURRENTLY with the feed at Verse open. That collision
// produced the measured 14,837 ms and 15,888 ms walls, past the client's
// 12,000 ms timeout. Here every lane is bounded.
//
// TRUTH: the surface called "Trending" ranked
//     66% legacy aesthetic_vec affinity (viewer taste)
//   + 22% pool-normalized LIFETIME likes/comments/views
//   + 12% creation-time recency
// over a pool PostgREST caps at 1,000 rows. Three things are wrong with that:
// the dominant term is dead on new content (the evolved worker leaves
// aesthetic_vec empty — 21 of 21 rows in the newest month are '{}'), lifetime
// totals are not momentum, and viewer taste has no business in a surface named
// "Trending". A personalized popular rail is a legitimate product; it is just
// not this one, and it should carry its own name.
//
// The floors live in verseArch/shared/trendingContract.js because they are a
// product contract. On live data they currently REFUSE to claim a trend: 175
// posts carry events in the window, but from ONE actor. That is a person
// browsing. `insufficient_signal` is the honest answer, and no per-post
// threshold could have caught it.
// ─────────────────────────────────────────────────────────────────────────

/**
 * Trending, to its own contract.
 *
 * Returns a section envelope rather than a bare array, so "no trend yet" is
 * distinguishable from "the request failed" and from "nothing matched".
 */
async function buildTrendingSection({ ctx, subAcc, obs, limit }) {
  const verseType = ctx.verseType;

  const supply = await obs.track(
    "trending.supply",
    () => verseModel.getTrendingSupply({
      verseType,
      windowHours: TRENDING_WINDOWS.primaryHours,
    }),
    { roundTrips: 2 },
  );

  const verdict = evaluateTrendingSupply(supply);
  obs.count("trending.distinctActors", supply.distinctActors);

  if (verdict.state === TRENDING_STATES.INSUFFICIENT_SIGNAL) {
    return buildSectionEnvelope({
      section: EXPLORE_SECTIONS.TRENDING,
      state: EXPLORE_SECTION_STATE.SUCCESS_EMPTY,
      items: [],
      reason: verdict.reason,
      meta: {
        trendingState: TRENDING_STATES.INSUFFICIENT_SIGNAL,
        windowHours: supply.windowHours,
        observed: verdict.observed,
      },
    });
  }

  // Same predicate, same trap: a predefined verse's row id scopes this to
  // nothing, which reads as "no trend" rather than as a bad filter.
  const trendingVerseId = await resolveCandidateVerseId(ctx.verseId ?? null);
  const rows = await obs.track(
    "trending.candidates",
    () => verseModel.fetchFeedCandidates({
      userId: ctx.userId,
      subaccountId: subAcc.id,
      verseType,
      mode: "trending",
      verseId: trendingVerseId,
      limit,
      candidateBudget: Math.max(limit * 4, 120),
      windowHours: TRENDING_WINDOWS.primaryHours,
      halfLifeHours: TRENDING_RECENCY_HALF_LIFE_HOURS,
    }),
    { roundTrips: 1, rows: (r) => (Array.isArray(r) ? r.length : 0) },
  );

  const authorized = await filterPostsByPrivateAccess({
    posts: await readableCandidateRows(rows, subAcc), viewerSubAcc: subAcc, verseType,
  });

  const items = authorized.slice(0, limit).map((row) => ({
    id: row.id,
    caption: row.text_content ?? "",
    image: projectRelatedItem(row).image,
    userHandle: row.user_profile?.username || "anon",
    like_count: Number(row.like_count || 0),
    comment_count: Number(row.comment_count || 0),
    view_count: Number(row.view_count || 0),
    top_aesthetics: row.top_aesthetic ? [{ id: row.top_aesthetic }] : [],
    aesthetic_id: row.top_aesthetic || null,
    // `momentum` replaces the old `affinity` field on this rail. The old name
    // was doubly wrong here: the number was never pure affinity, and Trending
    // no longer takes taste as an input at all.
    momentum: Number(Number(row.score || 0).toFixed(4)),
  }));

  return buildSectionEnvelope({
    section: EXPLORE_SECTIONS.TRENDING,
    state: items.length ? EXPLORE_SECTION_STATE.SUCCESS : EXPLORE_SECTION_STATE.SUCCESS_EMPTY,
    items,
    meta: {
      trendingState: TRENDING_STATES.OK,
      scoringMode: verdict.scoringMode,
      windowHours: supply.windowHours,
      observed: verdict.observed,
    },
  });
}

/**
 * Bounded emergent discovery.
 *
 * The farthest-first sampling genuinely needs embeddings in Node, so it cannot
 * move into SQL wholesale. What it does NOT need is the whole corpus: it only
 * ever considered its top `pool` rows by engagement. So the candidate set comes
 * from the primitive and features are fetched for THOSE ids only — one bounded
 * chunk instead of a full-corpus traversal.
 */
async function buildBoundedEmergentPool({ ctx, subAcc, obs, poolSize }) {
  const emergentVerseId = await resolveCandidateVerseId(ctx.verseId ?? null);
  const rows = await obs.track(
    "emergent.candidates",
    () => verseModel.fetchFeedCandidates({
      userId: ctx.userId,
      subaccountId: subAcc.id,
      verseType: ctx.verseType,
      mode: "for_you",
      verseId: emergentVerseId,
      limit: Math.min(96, poolSize),
      candidateBudget: Math.max(poolSize, 200),
    }),
    { roundTrips: 1, rows: (r) => (Array.isArray(r) ? r.length : 0) },
  );

  if (!rows.length) return { posts: [], featsByPostId: new Map() };

  // PS-SEC-API-737 audit: the explore seeds expose each chosen post's cover image and id, and this pool had no
  // authority pass at all (no privacy, blocks or self-Verse visibility). The same reads as the feed.
  const readable = await filterPostsByPrivateAccess({
    posts: await readableCandidateRows(rows, subAcc), viewerSubAcc: subAcc, verseType: ctx.verseType,
  });
  if (!readable.length) return { posts: [], featsByPostId: new Map() };

  const ids = readable.map((r) => r.id);
  const feats = await obs.track(
    "emergent.features",
    () => chunkedGetFeedPostFeatures(ids, ctx.verseType),
    { roundTrips: 1, rows: (r) => (Array.isArray(r) ? r.length : 0) },
  );

  return {
    posts: readable,
    featsByPostId: new Map((feats || []).map((f) => [String(f.post_id), f])),
  };
}

export async function getAestheticExplore(req, res) {
  const traceId = getTraceId(req, res);

  // PHASE-0 (pipeline reconstruction): measurement only.
  const obs = beginFeedObservation({
    surface: "getAestheticExplore",
    traceId,
    verseType: req.verseCtx?.verseType,
    verseId: req.verseCtx?.verseId,
    userId: req.verseCtx?.userId,
  });

  try {
    await refreshAestheticsIfNeeded();
    const userId = req.user?.id;
    const { verseId } = req.query;
    const verseType = normalizeOptionalVerseType(req.query?.verseType);

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    const numericVerseId = verseId == null ? null : Number(verseId) || null;
    const subAcc = await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    // discovery.emergentSensitivity — read once per request; a failure falls
    // back to "normal" so a settings outage never silently mutes emerging work.
    const emergentSensitivity = await verseModel
      .getVerseSettingsForSubAccId({ subAccId: subAcc?.id, verseType })
      .then((cfg) => getAtPath(cfg || {}, "discovery.emergentSensitivity") || "normal")
      .catch(() => "normal");
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const limitTrending = Math.min(Number(req.query.limitTrending || 24), 60);
    const limitEmergent = Math.min(Number(req.query.limitEmergent || 6), 24);

    // PHASE 4/7: bounded lanes. Each is independently sized and none pulls the
    // corpus. There is no longer anything behind them: the second full-corpus
    // traversal that used to sit below — fired CONCURRENTLY with the feed's own
    // at every Verse open, which is how one page open cost two corpus pulls —
    // is deleted, and with it the fallback that hid lane failures.
    {
        // This handler predates attachVerseRuntimeContext and reads req.user /
        // req.query directly, so the shared helpers get an equivalent context
        // built from its own locals rather than a second resolution pass.
        const ctx = {
          userId,
          verseType,
          verseId: normalizeRuntimeVerseId(verseId),
          subaccount: subAcc,
        };

        // The taste row is the viewer's own top aesthetics as CARDS; it needs
        // the profile but not the corpus, so it is computed here rather than
        // inherited from the legacy path further down. PS-SAFE-API-014 (16-7):
        // a 16-17 account's row is the default one unless a linked parent
        // allowed personalisation.
        const explorePersonalized = (await personalOrderingFor(userId)).personalization;
        const [trendingSection, emergentPool, boundedProfile] = await Promise.all([
          buildTrendingSection({ ctx, subAcc, obs, limit: limitTrending }),
          buildBoundedEmergentPool({ ctx, subAcc, obs, poolSize: 96 }),
          explorePersonalized ? obs.track(
            "explore.tasteProfile",
            () => verseModel.getFeedUserProfile(subAcc.id, verseType),
            { roundTrips: 1 },
          ) : Promise.resolve(null),
        ]);

        const boundedTasteVec = ensureNormalizedAestheticVec(boundedProfile?.taste_vec || emptyVec());
        const boundedTopTaste = topAesthetics(boundedTasteVec, 3);
        const tasteRow = boundedTopTaste.length
          ? boundedTopTaste.map((id) => buildExploreSeedFromAesthetic(id))
          : _aestheticIds.slice(0, 3).map((id) => buildExploreSeedFromAesthetic(id));

        const boundedEmergentFromEmbeddings = buildEmergentSeedsFromEmbeddings({
          userId,
          posts: emergentPool.posts,
          featsByPostId: emergentPool.featsByPostId,
          k: limitEmergent,
          pool: 96,
        });

        const emergentDBRowsBounded = await obs.track(
          "emergent.dbSeeds",
          () => verseModel.getActiveEmergentAesthetics(verseType),
          { roundTrips: 1 },
        );

        const emergentBounded = [];
        const seenEmergent = new Set();
        for (const seed of [
          ...(emergentDBRowsBounded || []).map((row) => ({
            id: row.seed_key,
            kind: "emergent",
            title: row.title || toTitle(row.seed_key),
            subtitle: row.subtitle || "",
            image: row.image_url || null,
            seedText: row.seed_text || "",
            seedTags: Array.isArray(row.seed_tags) ? row.seed_tags : [],
          })),
          ...boundedEmergentFromEmbeddings,
        ]) {
          if (!seed?.id || seenEmergent.has(seed.id)) continue;
          seenEmergent.add(seed.id);
          emergentBounded.push(seed);
        }

        const boundedBody = {
          // Existing keys keep their shape so no client has to change.
          tasteRow,
          trending: trendingSection.items,
          emergent: emergentBounded.slice(0, limitEmergent),
          traceId,
          // Additive: per-section status, so a lane that has nothing to show
          // can say WHY instead of looking identical to a failure.
          sections: {
            trending: trendingSection,
          },
          contract: { name: "explore.bounded", version: 1 },
        };

        obs.count("trending", boundedBody.trending.length);
        obs.count("emergent", boundedBody.emergent.length);
        try { obs.bytes(JSON.stringify(boundedBody).length); } catch { /* best-effort */ }
        obs.finish({ path: "bounded" });
        return res.json(boundedBody);
    }
  } catch (err) {
    obs.finish({ failed: true });
    logError({ traceId, where: "getAestheticExplore.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to build explore");
  }
}

// GET /verses/aesthetic/discovery?verseType=aesthetics&limit=6
// Returns personalized-but-novel aesthetic suggestions.
// Scores active aesthetics for novelty against recent interactions, while
// preserving enough taste bridge that the row still feels relevant.
export async function getAestheticDiscovery(req, res) {
  const traceId = getTraceId(req, res);

  try {
    await refreshAestheticsIfNeeded();

    const userId = req.user?.id;
    const verseType = normalizeVerseType(req.query?.verseType);
    const verseIdRaw = req.query?.verseId;
    const numericVerseId = verseIdRaw == null ? null : Number(verseIdRaw) || null;
    const limit = Math.min(Math.max(Number(req.query?.limit) || 6, 1), 12);

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const subAcc = await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    // discovery.emergentSensitivity — read once per request; a failure falls
    // back to "normal" so a settings outage never silently mutes emerging work.
    const emergentSensitivity = await verseModel
      .getVerseSettingsForSubAccId({ subAccId: subAcc?.id, verseType })
      .then((cfg) => getAtPath(cfg || {}, "discovery.emergentSensitivity") || "normal")
      .catch(() => "normal");
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    // PS-SAFE-API-014 (16-7): a 16-17 account's suggestions are not ranked
    // by its taste or recent interactions unless a linked parent allowed it.
    // 2.2.19: nor when the account's own Personalization or Taste Learning is off.
    const personalized = (await personalOrderingFor(userId)).personalization;
    const profile = personalized ? await verseModel.getFeedUserProfile(subAcc.id, verseType) : null;
    const tasteVec = ensureNormalizedAestheticVec(profile?.taste_vec || emptyVec());
    const tasteEmb = l2Normalize(parseVectorLiteral(profile?.taste_emb) || null);
    const hasTaste = Object.values(tasteVec).some((v) => v > 0);

    // Fetch every active aesthetic from DB (canonical + emergent)
    const allSeeds = await verseModel.getAllActiveAesthetics(verseType);

    let recentEvents = [];
    const featsByPostId = new Map();
    if (personalized) try {
      recentEvents = await verseModel.listRecentFeedEventsForSubAcc({
        subAccId: subAcc.id,
        verseType,
        windowDays: EXPLORE_PERSONALIZATION.emergent.recentEventWindowDays,
        limit: EXPLORE_PERSONALIZATION.emergent.recentEventLimit,
      });
      const eventPostIds = Array.from(
        new Set(
          (recentEvents || [])
            .map((event) => event?.post_id)
            .filter((id) => id != null)
        )
      );
      if (eventPostIds.length) {
        const eventFeats = await chunkedGetFeedPostFeatures(eventPostIds, verseType);
        for (const feat of eventFeats || []) {
          featsByPostId.set(String(feat.post_id), feat);
        }
      }
    } catch (err) {
      logger.warn(
        { err, context: "getAestheticDiscovery.discoveryInteractionProfile", traceId, verseType },
        "Failed to load recent discovery interactions"
      );
    }

    const discoveryInteractionProfile = buildDiscoveryInteractionProfile({
      recentEvents,
      featsByPostId,
    });

    const candidates = (allSeeds || []).map((row) => ({
      id: row.seed_key,
      kind: row.kind || "canonical",
      title: row.title || row.seed_key,
      subtitle: row.subtitle || "",
      image: pickAestheticSeedImage(row),
      seedText: row.seed_text || row.seed_key,
      seedTags: Array.isArray(row.seed_tags) ? row.seed_tags : [],
      meta: row.meta || {},
      updatedAt: row.updated_at || null,
      _seedEmb: parseVectorLiteral(row.seed_emb) || null,
    }));

    const picks = rankEmergentDiscoverySeeds({
      emergentSensitivity,
      seeds: candidates,
      posts: [],
      featsByPostId,
      tasteVec,
      tasteEmb,
      hasTaste,
      interactionProfile: discoveryInteractionProfile,
      userId,
      limit,
    });

    const discovery = picks.map((s) => ({
      id: s.id,
      kind: s.kind,
      title: s.title,
      subtitle: s.subtitle,
      image: s.image,
      seedText: s.seedText,
      seedTags: s.seedTags,
      affinity: Math.round(Number(s._score || 0) * 1000) / 1000,
    }));

    return res.json({ ok: true, traceId, discovery: projectMediaDeep(discovery) });
  } catch (err) {
    logError({ traceId, where: "getAestheticDiscovery.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to build discovery");
  }
}

// GET /verses/activity?verseType=aesthetics&unreadOnly=0&limit=50&beforeAt=&beforeId=
export async function getActivity(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");


  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const verseType = ctx?.verseType;
    const { unreadOnly, limit, beforeAt, beforeId } = req.query;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    const subAcc = await ensureSubaccount(ctx);
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const items = await verseModel.listActivities({
      verseType,
      recipientSubAccId: subAcc.id,
      unreadOnly: String(unreadOnly) === "1" || String(unreadOnly) === "true",
      limit: Number(limit || 50),
      beforeAt: beforeAt || null,
      beforeId: beforeId || null,
    });

    return res.json({ ok: true, items: projectMediaDeep(items), traceId });
  } catch (err) {
    logError({ traceId, where: "getActivity.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to load activity");
  }
}

// GET /verses/activity/unread-count?verseType=aesthetics
export async function getActivityUnreadCount(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const verseType = ctx?.verseType;

    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const subAcc = await ensureSubaccount(ctx);
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const n = await verseModel.countUnreadActivities({ recipientSubAccId: subAcc.id, verseType });

    return res.json({ ok: true, unread: n, traceId });
  } catch (err) {
    logError({ traceId, where: "getActivityUnreadCount.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to load unread count");
  }
}

// POST /verses/activity/read  body: { verseType, ids:[...] }
export async function markActivityRead(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
    const { ids } = req.body;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    const subAcc = ctx ? await ensureSubaccount(ctx) : await fetchSubAccountUserForRequest({ userId, verseType });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const updated = await verseModel.markActivitiesRead({
      verseType,
      recipientSubAccId: subAcc.id,
      activityIds: Array.isArray(ids) ? ids : [],
    });

    return res.json({ ok: true, updated, traceId });
  } catch (err) {
    logError({ traceId, where: "markActivityRead.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to mark read");
  }
}

// POST /verses/activity/read-all  body: { verseType }
export async function markAllActivityRead(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    const subAcc = ctx ? await ensureSubaccount(ctx) : await fetchSubAccountUserForRequest({ userId, verseType });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const updated = await verseModel.markAllActivitiesRead({
      recipientSubAccId: subAcc.id,
      verseType,
    });

    return res.json({ ok: true, updated, traceId });
  } catch (err) {
    logError({ traceId, where: "markAllActivityRead.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to mark all read");
  }
}

export async function markActivityUnread(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
    const { ids } = req.body;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    const subAcc = ctx ? await ensureSubaccount(ctx) : await fetchSubAccountUserForRequest({ userId, verseType });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const updated = await verseModel.markActivitiesUnread({
      verseType,
      recipientSubAccId: subAcc.id,
      activityIds: Array.isArray(ids) ? ids : [],
    });

    return res.json({ ok: true, updated, traceId });
  } catch (err) {
    logError({ traceId, where: "markActivityUnread.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to mark unread");
  }
}

export async function deleteActivity(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
    const { ids } = req.body || {};

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    const subAcc = ctx ? await ensureSubaccount(ctx) : await fetchSubAccountUserForRequest({ userId, verseType });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const deleted = await verseModel.deleteActivities({
      verseType,
      recipientSubAccId: subAcc.id,
      activityIds: Array.isArray(ids) ? ids : [],
    });

    return res.json({ ok: true, deleted, traceId });
  } catch (err) {
    logError({ traceId, where: "deleteActivity.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to delete activity");
  }
}

//settings

export async function uploadVerseProfileMedia(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const verseType = normalizeVerseType(ctx?.verseType || req.body?.verseType || req.query?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId || req.query?.verseId);
    const kindRaw = String(req.body?.kind || req.query?.kind || "").trim().toLowerCase();
    const kind = kindRaw === "banner" || kindRaw === "pfp" ? kindRaw : null;
    const file = req.file || null;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    if (!kind) return sendError(res, traceId, 400, "Missing media kind");
    if (!file) return sendError(res, traceId, 400, "Missing file");
    if (!String(file?.mimetype || "").startsWith("image/")) {
      return sendError(res, traceId, 400, "Profile media must be an image file");
    }
    // 2.2.18 item 15: Main's profile-picture rule (admitProfileSlotFile): only the image class, which the worker
    // screens and releases by itself. An image/* type Rora can't screen is refused here instead of waiting for a person.
    if (mediaClassForMime(file.mimetype) !== "image") return sendVerseMediaError(res, mediaError("unsupported_media_type"));

    const subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const folder = safeFolderPath(
      `verse/${verseType}/profile/${subAcc.id}/${kind}`,
      `verse/${verseType}/profile/${kind}`
    );

    // A persona picture is admitted into a pending slot (contract §3.4): the
    // persona keeps its last released picture until the database releases
    // this one. The URL returned here is the owner's preview; saving it in
    // settings keeps the pending value pending.
    const mode = await assertVerseMediaAdmissionReady({ surface: VERSE_ADMISSION_SURFACES.SLOT });
    const uploaded = await uploadChatAttachmentWithFallback({ req, file, folder });
    const mediaUrl = uploaded?.publicUrl || null;
    if (!mediaUrl) return sendError(res, traceId, 500, "Failed to upload media");
    const admitted = await admitVerseProfileSlot({ subAcc, slot: kind, uploaded, mode });
    requestMediaWorkerDispatch();
    noteMediaAdmissionPending();

    return res.json({
      ok: true,
      verseType,
      kind,
      url: projectVerseMessageForResponse({
        media_url: mediaUrl,
        media_storage_provider: uploaded?.storageProvider || null,
        media_storage_bucket: uploaded?.storageBucket || null,
        media_storage_object_key: uploaded?.storageObjectKey || null,
      }).media_url,
      pending: true,
      _moderation: admitted.view || undefined,
      traceId,
    });
  } catch (err) {
    if (sendVerseMediaError(res, err)) return;
    logError({ traceId, where: "uploadVerseProfileMedia.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to upload profile media");
  }
}

/**
 * Release 2.2.17 (owner item 11): the owner's settings read carries the persona's own username, display name and
 * bio wherever the stored settings have none (a new account's settings have no profile until its first save, so
 * the editor's fields came up empty although the persona has them). Nothing is written.
 */
function withPersonaProfile(settings, subAcc) {
  const live = isObj(subAcc?.profiledata) ? subAcc.profiledata : (safeJson(subAcc?.profiledata) || {});
  const profile = isPlainObj(settings?.profile) ? { ...settings.profile } : {};
  const fromPersona = { username: live.username, displayName: live.displayName || live.name, bio: live.bio };
  let changed = false;
  for (const [key, value] of Object.entries(fromPersona)) {
    const stored = profile[key];
    if (typeof value === "string" && value.trim() && !(typeof stored === "string" && stored.trim())) {
      profile[key] = value;
      changed = true;
    }
  }
  // 2.2.18 item 15: the persona row is the picture and banner the profile shows (the media worker installs a released
  // picture there). The settings copy is only a fallback when the persona has none, so a stale copy can no longer
  // keep the editor's check on the old picture.
  for (const key of PERSONA_MEDIA_KEYS) {
    if (hasPersonaMedia(live[key]) && JSON.stringify(profile[key] ?? null) !== JSON.stringify(live[key])) {
      profile[key] = live[key];
      changed = true;
    }
  }
  return changed ? { ...settings, profile } : settings;
}

const PERSONA_MEDIA_KEYS = Object.freeze(["pfp", "banner"]);
/** A persona picture value that is really there (a URL, or a Channel Hub/Reader resource descriptor). */
function hasPersonaMedia(value) {
  if (typeof value === "string") return value.trim() !== "";
  return isPlainObj(value) && Object.keys(value).length > 0;
}

/**
 * 2.2.18 item 15: a profile read's merge of the persona row with the settings copy. The persona wins for the
 * picture and banner; the settings copy fills them only where the persona has none (it used to override a released
 * picture with the old value it had stored while the new one was pending).
 */
export function profileSettingsForRead(rawProfileSettings, personaProfile) {
  const out = { ...rawProfileSettings };
  for (const key of PERSONA_MEDIA_KEYS) {
    if (hasPersonaMedia(personaProfile?.[key])) delete out[key];
  }
  return out;
}

/**
 * Release 2.2.17 (owner item 11): the owner's pending picture and banner (state, since, and the owner's own preview),
 * so "Checking" survives an app restart. The same view PATCH answers with; null when it can't be read (the read is
 * still served).
 */
async function pendingProfileMediaView(subAcc, traceId, req) {
  try {
    const { pending, latest } = await verseProfileSlotState(subAcc.id);
    const out = {};
    for (const [slot, row] of Object.entries(pending || {})) {
      const view = ownerRoomAdmissionView(row);
      if (!view) continue;
      // 2.2.18 item 15: no previewUrl. It named the staged, unreleased object, which the media gateway serves only to
      // the owner's signed-in session; the app's image requests carry none, so it showed "Image unavailable". The
      // client keeps its own preview from the upload.
      out[slot] = view;
    }
    return { pending: out, decisions: profileMediaDecisionsFrom(latest) };
  } catch (err) {
    logError({ traceId, where: "getVerseSettings.pendingProfileMedia", req, extra: { subAccId: subAcc?.id }, err });
    return null;
  }
}

export async function getVerseSettings(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const verseType = normalizeVerseType(ctx?.verseType || req.query?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    // Keep consistent with the rest of the verse layer: resolve subaccount first.
    const subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");
    // 2.2.18 item 15: also the latest decision per slot from the last 24 hours (profileMediaDecisions), so the
    // editor can say "That picture wasn't approved" instead of waiting.
    const profileMediaState = await pendingProfileMediaView(subAcc, traceId, req);
    const pendingField = profileMediaState
      ? { pendingProfileMedia: profileMediaState.pending, profileMediaDecisions: profileMediaState.decisions }
      : {};

    if (isSelfVerseInstance(verseType, numericVerseId)) {
      const settings = await getRuntimeViewerSettings({
        subAcc,
        userId,
        verseType,
        verseId: numericVerseId,
      });

      return res.json({
        ok: true,
        verseType,
        settings: projectMediaDeep(withPersonaProfile(settings, subAcc)),
        declaration: getVerseSettingsDeclaration(verseType),
        updatedAt: subAcc?.updated_at ?? null,
        ...pendingField,
        traceId,
      });
    }

    const row = await verseModel.getVerseSettingsRow({ userId, verseType });

    if (!row) {
      const defaults = getVerseSettingsDefaults(verseType);
      const created = await verseModel.upsertVerseSettings({
        userId,
        verseType,
        settings: projectMediaDeep(defaults),
      });

      return res.json({
        ok: true,
        verseType,
        settings: projectMediaDeep(withPersonaProfile(defaults, subAcc)),
        declaration: getVerseSettingsDeclaration(verseType),
        updatedAt: created?.updated_at ?? null,
        ...pendingField,
        traceId,
      });
    }

    const defaults = getVerseSettingsDefaults(verseType);
    const resolved = deepMerge(defaults, row.settings ?? {});

    return res.json({
      ok: true,
      verseType,
      settings: projectMediaDeep(withPersonaProfile(resolved, subAcc)),
      declaration: getVerseSettingsDeclaration(verseType),
      updatedAt: row.updated_at ?? null,
      ...pendingField,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "getVerseSettings.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to get settings");
  }
}

export async function patchVerseSettings(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const { verseType: rawVerseType, patch } = req.body ?? {};
    const verseType = normalizeVerseType(rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    if (!isPlainObj(patch)) return sendError(res, traceId, 400, "patch must be an object");

    const cleanPatch = canonicalizeMediaDeep(sanitizeAny(patch));

    // Validate against the declaration. The route schema only asserted
    // `z.record(z.string(), z.unknown())`, so any authenticated client could
    // deep-merge arbitrary structure into the JSONB the runtime reads.
    const patchValidation = validateVerseSettingsPatch(verseType, cleanPatch);
    if (!patchValidation.valid) {
      return sendError(res, traceId, 400, "Invalid verse settings patch", {
        errors: patchValidation.errors,
      });
    }

    let subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    let pendingProfileMedia = {};

    const currentSettings = await getRuntimeViewerSettings({
      subAcc,
      userId,
      verseType,
      verseId: numericVerseId,
    });
    let nextSettings = deepMerge(currentSettings, cleanPatch);
    let channelHubProfileHandled = false;
    if (isPlainObj(cleanPatch.profile)) {
      const profileResult = await applyChannelHubLegacyProfileMutation({
        verseType,
        verseId: numericVerseId,
        userId,
        patch: cleanPatch.profile,
        traceId,
      });
      if (!profileResult.ok) {
        return sendChannelHubLegacyProfileMutationError(res, traceId, profileResult);
      }
      channelHubProfileHandled = profileResult.handled === true;
      if (channelHubProfileHandled) {
        subAcc = profileResult.subAccount || subAcc;
        nextSettings = { ...nextSettings, profile: profileResult.profile };
        res.setHeader("Deprecation", "true");
        res.setHeader("Warning", "299 - \"Channel Hub profile settings PATCH is deprecated; use PATCH /verses/:id/channel-hub/profile/me\"");
        if (!CHANNEL_HUB_DEPRECATED_SETTINGS_PATH_ACTORS.has(userId)) {
          CHANNEL_HUB_DEPRECATED_SETTINGS_PATH_ACTORS.add(userId);
          logger.info(
            { deprecated: "patch_verses_settings_profile_channel_hub", userId, verseId: numericVerseId },
            "Channel Hub profile patch via legacy /verses/settings — clients should migrate to PATCH /verses/:id/channel-hub/profile/me",
          );
        }
      }
    }
    // Persona picture/banner URLs go live only when already admitted; a
    // pending upload stays pending (verseProfileMediaAdmission.js).
    if (isPlainObj(cleanPatch.profile) && !channelHubProfileHandled) {
      const sanitized = await sanitizeVerseProfileMediaFields({ subAcc, profile: cleanPatch.profile });
      cleanPatch.profile = sanitized.profile;
      pendingProfileMedia = sanitized.pending;
      nextSettings = deepMerge(currentSettings, cleanPatch);
    }
    // 2.2.17 item 11: a refused username saves nothing.
    if (isPlainObj(cleanPatch.profile) && !channelHubProfileHandled) await checkProfileUsernameChange({ subAcc, profileSettings: cleanPatch.profile });
    const persisted = await persistRuntimeViewerSettings({
      subAcc,
      userId,
      verseType,
      verseId: numericVerseId,
      settings: nextSettings,
    });
    subAcc = persisted.subAcc || subAcc;

    if (isPlainObj(cleanPatch.profile)) {
      if (!channelHubProfileHandled) {
        subAcc = await syncProfileSettingsToSubAccount({
          subAcc,
          profileSettings: cleanPatch.profile,
          traceId,
          where: "patchVerseSettings",
          req,
        });
      }
    }

    return res.json({
      ok: true,
      verseType,
      settings: projectMediaDeep(persisted.settings ?? nextSettings),
      subAccount: projectMediaDeep(subAcc ?? null),
      updatedAt: persisted.updatedAt ?? null,
      ...(Object.keys(pendingProfileMedia).length ? { pendingProfileMedia } : {}),
      traceId,
    });
  } catch (err) {
    if (sendVerseSettingsProfileError(res, traceId, err)) return;
    if (sendVerseMediaError(res, err)) return;
    logError({ traceId, where: "patchVerseSettings.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to patch settings");
  }
}

export async function replaceVerseSettings(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const { verseType: rawVerseType, settings } = req.body ?? {};
    const verseType = normalizeVerseType(rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    if (!isPlainObj(settings)) return sendError(res, traceId, 400, "settings must be an object");

    let subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const clean = canonicalizeMediaDeep(sanitizeAny(settings));
    let pendingProfileMedia = {};
    let nextSettings = clean;
    let channelHubProfileHandled = false;
    if (isPlainObj(clean.profile)) {
      const profileResult = await applyChannelHubLegacyProfileMutation({
        verseType,
        verseId: numericVerseId,
        userId,
        patch: clean.profile,
        traceId,
      });
      if (!profileResult.ok) {
        return sendChannelHubLegacyProfileMutationError(res, traceId, profileResult);
      }
      channelHubProfileHandled = profileResult.handled === true;
      if (channelHubProfileHandled) {
        subAcc = profileResult.subAccount || subAcc;
        nextSettings = { ...clean, profile: profileResult.profile };
      }
    }
    if (isPlainObj(clean.profile) && !channelHubProfileHandled) {
      const sanitized = await sanitizeVerseProfileMediaFields({ subAcc, profile: clean.profile });
      clean.profile = sanitized.profile;
      pendingProfileMedia = sanitized.pending;
      nextSettings = clean;
    }
    // 2.2.17 item 11: a refused username saves nothing.
    if (isPlainObj(clean.profile) && !channelHubProfileHandled) await checkProfileUsernameChange({ subAcc, profileSettings: clean.profile });
    const persisted = await persistRuntimeViewerSettings({
      subAcc,
      userId,
      verseType,
      verseId: numericVerseId,
      settings: nextSettings,
    });
    subAcc = persisted.subAcc || subAcc;

    if (isPlainObj(clean.profile) && !channelHubProfileHandled) {
      subAcc = await syncProfileSettingsToSubAccount({
        subAcc,
        profileSettings: clean.profile,
        traceId,
        where: "replaceVerseSettings",
        req,
      });
    }

    return res.json({
      ok: true,
      verseType,
      settings: projectMediaDeep(persisted.settings ?? nextSettings),
      subAccount: projectMediaDeep(subAcc ?? null),
      updatedAt: persisted.updatedAt ?? null,
      ...(Object.keys(pendingProfileMedia).length ? { pendingProfileMedia } : {}),
      traceId,
    });
  } catch (err) {
    if (sendVerseSettingsProfileError(res, traceId, err)) return;
    if (sendVerseMediaError(res, err)) return;
    logError({ traceId, where: "replaceVerseSettings.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to replace settings");
  }
}

export async function resetVerseSettings(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const { verseType: rawVerseType } = req.body ?? {};
    const verseType = normalizeVerseType(rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");

    let subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    let defaults = getVerseSettingsDefaults(verseType);
    let channelHubProfileHandled = false;
    if (isPlainObj(defaults.profile)) {
      const profileResult = await applyChannelHubLegacyProfileMutation({
        verseType,
        verseId: numericVerseId,
        userId,
        patch: { ...defaults.profile, links: [] },
        traceId,
      });
      if (!profileResult.ok) {
        return sendChannelHubLegacyProfileMutationError(res, traceId, profileResult);
      }
      channelHubProfileHandled = profileResult.handled === true;
      if (channelHubProfileHandled) {
        subAcc = profileResult.subAccount || subAcc;
        defaults = { ...defaults, profile: profileResult.profile };
      }
    }
    const persisted = await persistRuntimeViewerSettings({
      subAcc,
      userId,
      verseType,
      verseId: numericVerseId,
      settings: defaults,
    });
    subAcc = persisted.subAcc || subAcc;

    if (isPlainObj(defaults.profile) && !channelHubProfileHandled) {
      subAcc = await syncProfileSettingsToSubAccount({
        subAcc,
        profileSettings: defaults.profile,
        traceId,
        where: "resetVerseSettings",
        req,
      });
    }

    return res.json({
      ok: true,
      verseType,
      settings: projectMediaDeep(persisted.settings ?? defaults),
      subAccount: projectMediaDeep(subAcc ?? null),
      updatedAt: persisted.updatedAt ?? null,
      traceId,
    });
  } catch (err) {
    if (sendVerseSettingsProfileError(res, traceId, err)) return;
    logError({ traceId, where: "resetVerseSettings.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to reset settings");
  }
}

export async function setVerseSettingPath(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const { verseType: rawVerseType, path, value } = req.body ?? {};
    const verseType = normalizeVerseType(rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    if (!path) return sendError(res, traceId, 400, "Missing path");
    // PS-SAFE-API-011: only canonical paths. "profile..bio" or ".profile.pfp"
    // used to reach the writer (which drops empty segments) while the text
    // gate and the media branch below compared the literal text.
    if (!isCanonicalSettingPath(path)) return sendError(res, traceId, 400, "Invalid path");

    let subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    let cleanValue = canonicalizeMediaDeep(sanitizeAny(value));
    let pendingProfileMedia = {};
    const pathText = String(path);
    const currentSettings = await getRuntimeViewerSettings({
      subAcc,
      userId,
      verseType,
      verseId: numericVerseId,
    });
    let nextSettings = setNestedSettingValue(currentSettings, path, cleanValue);
    let profileSettings = null;
    let channelHubProfileHandled = false;
    if (String(path).startsWith("profile")) {
      profileSettings = String(path) === "profile" && isPlainObj(cleanValue)
        ? cleanValue
        : (isPlainObj(nextSettings.profile) ? nextSettings.profile : null);
      if (isPlainObj(profileSettings)) {
        const profileResult = await applyChannelHubLegacyProfileMutation({
          verseType,
          verseId: numericVerseId,
          userId,
          patch: profileSettings,
          traceId,
        });
        if (!profileResult.ok) {
          return sendChannelHubLegacyProfileMutationError(res, traceId, profileResult);
        }
        channelHubProfileHandled = profileResult.handled === true;
        if (channelHubProfileHandled) {
          subAcc = profileResult.subAccount || subAcc;
          nextSettings = { ...nextSettings, profile: profileResult.profile };
        }
      }
    }
    // Persona picture/banner: only admitted values go live (see PATCH).
    // 2.2.18 item 15: a slot that stays pending writes nothing (the sanitizer leaves it out).
    let slotPending = false;
    if (!channelHubProfileHandled && (pathText === "profile" || pathText === "profile.pfp" || pathText === "profile.banner")) {
      if (pathText === "profile" && isPlainObj(cleanValue)) {
        const sanitized = await sanitizeVerseProfileMediaFields({ subAcc, profile: cleanValue });
        cleanValue = sanitized.profile;
        pendingProfileMedia = sanitized.pending;
      } else if (pathText !== "profile") {
        const slot = pathText.slice("profile.".length);
        const sanitized = await sanitizeVerseProfileMediaFields({ subAcc, profile: { [slot]: cleanValue } });
        pendingProfileMedia = sanitized.pending;
        if (hasOwn(sanitized.profile, slot)) cleanValue = sanitized.profile[slot];
        else slotPending = true;
      }
      nextSettings = slotPending ? currentSettings : setNestedSettingValue(currentSettings, path, cleanValue);
    }
    // 2.2.17 item 11: a refused username saves nothing (the profile this path would sync is the merged one).
    if (pathText.startsWith("profile") && !channelHubProfileHandled && isPlainObj(nextSettings?.profile)) {
      await checkProfileUsernameChange({ subAcc, profileSettings: nextSettings.profile });
    }
    const persisted = await persistRuntimeViewerSettings({
      subAcc,
      userId,
      verseType,
      verseId: numericVerseId,
      settings: nextSettings,
    });
    subAcc = persisted.subAcc || subAcc;

    if (String(path).startsWith("profile") && !channelHubProfileHandled && !slotPending) {
      const settingsFromRow = persisted.settings && isPlainObj(persisted.settings) ? persisted.settings : {};
      const storedProfile = isPlainObj(settingsFromRow.profile) ? settingsFromRow.profile : null;
      // 2.2.18 item 15: a sub-path ("profile.bio") syncs only the field it wrote. It used to push the whole stored
      // profile, so the settings copy's picture (possibly older than a released one) was written back over the
      // persona's on an unrelated save.
      const field = pathText.startsWith("profile.") ? pathText.slice("profile.".length).split(".")[0] : null;
      profileSettings = field
        ? (storedProfile && hasOwn(storedProfile, field) ? { [field]: storedProfile[field] } : null)
        : (storedProfile || profileSettings);
      if (isPlainObj(profileSettings)) {
        subAcc = await syncProfileSettingsToSubAccount({
          subAcc,
          profileSettings,
          traceId,
          where: "setVerseSettingPath",
          req,
        });
      }
    }

    return res.json({
      ok: true,
      verseType,
      settings: projectMediaDeep(persisted.settings ?? nextSettings),
      subAccount: projectMediaDeep(subAcc ?? null),
      updatedAt: persisted.updatedAt ?? null,
      ...(Object.keys(pendingProfileMedia).length ? { pendingProfileMedia } : {}),
      traceId,
    });
  } catch (err) {
    if (sendVerseSettingsProfileError(res, traceId, err)) return;
    if (sendVerseMediaError(res, err)) return;
    logError({ traceId, where: "setVerseSettingPath.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to set setting");
  }
}

export async function deleteVerseSettingPath(req, res) {
  const traceId = getTraceId(req, res);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");

  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    const { verseType: rawVerseType, path } = req.body ?? {};
    const verseType = normalizeVerseType(rawVerseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    if (!path) return sendError(res, traceId, 400, "Missing path");

    let subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc) return sendError(res, traceId, 404, "No subaccount found for verseType");

    const currentSettings = await getRuntimeViewerSettings({
      subAcc,
      userId,
      verseType,
      verseId: numericVerseId,
    });
    let nextSettings = deleteNestedSettingPath(currentSettings, path);
    let channelHubProfileHandled = false;
    if (String(path).startsWith("profile")) {
      const remainingProfile = isPlainObj(nextSettings.profile) ? nextSettings.profile : {};
      const profilePath = String(path).split(".").filter(Boolean).slice(1);
      let profilePatch = remainingProfile;
      if (profilePath.length === 0) {
        profilePatch = { pfp: null, banner: null, bio: "", links: [] };
      } else if (profilePath.length === 1) {
        const field = profilePath[0];
        const cleared = field === "links" ? [] : (["pfp", "banner"].includes(field) ? null : "");
        profilePatch = { ...remainingProfile, [field]: cleared };
      } else if (profilePath[0] === "metadata") {
        profilePatch = { metadata: { [profilePath[1]]: null } };
      }
      const profileResult = await applyChannelHubLegacyProfileMutation({
        verseType,
        verseId: numericVerseId,
        userId,
        patch: profilePatch,
        traceId,
      });
      if (!profileResult.ok) {
        return sendChannelHubLegacyProfileMutationError(res, traceId, profileResult);
      }
      channelHubProfileHandled = profileResult.handled === true;
      if (channelHubProfileHandled) {
        subAcc = profileResult.subAccount || subAcc;
        nextSettings = { ...nextSettings, profile: profileResult.profile };
      }
    }
    const persisted = await persistRuntimeViewerSettings({
      subAcc,
      userId,
      verseType,
      verseId: numericVerseId,
      settings: nextSettings,
    });
    subAcc = persisted.subAcc || subAcc;

    if (String(path).startsWith("profile") && !channelHubProfileHandled) {
      const settingsFromRow = persisted.settings && isPlainObj(persisted.settings) ? persisted.settings : {};
      const profileSettings = isPlainObj(settingsFromRow.profile) ? settingsFromRow.profile : {};
      subAcc = await syncProfileSettingsToSubAccount({
        subAcc,
        profileSettings,
        traceId,
        where: "deleteVerseSettingPath",
        req,
      });
    }

    return res.json({
      ok: true,
      verseType,
      settings: projectMediaDeep(persisted.settings ?? nextSettings),
      subAccount: projectMediaDeep(subAcc ?? null),
      updatedAt: persisted.updatedAt ?? null,
      traceId,
    });
  } catch (err) {
    if (sendVerseSettingsProfileError(res, traceId, err)) return;
    logError({ traceId, where: "deleteVerseSettingPath.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to delete setting");
  }
}

// =========================
// Boards endpoints
// =========================

export async function listBoards(req, res) {
  try {
    const ctx = req.verseCtx;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);
    if (!verseType) {
      return res.status(400).json({ error: "verseType is required" });
    }

    const sessionUser = req.session?.user || req.user || null;
    const userId = ctx?.userId ?? sessionUser?.id ?? sessionUser?.user_id ?? null;

    let viewerSubAcc = null;
    let viewerSubAccId = null;
    if (userId) {
      try {
        viewerSubAcc = ctx
          ? await ensureSubaccount(ctx)
          : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
        viewerSubAccId = viewerSubAcc?.id || null;
      } catch {
        viewerSubAccId = null;
        viewerSubAcc = null;
      }
    }

    // You can list boards for any profile if subAccId is passed.
    // Otherwise default to caller's subaccount in this verse.
    let subAccId = String(req.query.subAccId || "").trim() || null;

    if (!subAccId) {
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      subAccId = viewerSubAccId;
      if (!subAccId) {
        return res.status(404).json({ error: "Verse subaccount not found" });
      }
    }

    const targetSubAcc = await fetchRuntimeTargetSubAccount({
      subAccId,
      verseType,
      verseId: numericVerseId,
    });
    if (!targetSubAcc) {
      return res.status(404).json({ error: "User not found" });
    }

    const targetSettings = await verseModel.getVerseSettingsForSubAccId({
      subAccId: targetSubAcc.id,
      verseType,
    });
    const access = buildPrivateAccessState({
      viewerSubAcc,
      targetSubAcc,
      targetSettings,
    });
    if (!access.canViewPrivateContent) {
      return res.status(403).json({ error: "Account is private", privacy: access });
    }

    const previewPerBoard = Number(req.query.previewPerBoard ?? 1);
    const limit = Number(req.query.limit ?? 24);

    const boards = await verseModel.listProfileBoards({
      verseType,
      subAccId,
      previewPerBoard,
      limit,
      includePrivateBoards: viewerSubAccId != null && String(viewerSubAccId) === String(subAccId),
      filterItems: items => readPostItemsWithAuthority(items, viewerSubAcc, { verseType }),
    });

    return res.json({
      ok: true,
      boards: boards.map(projectVerseBoardForResponse),
      privacy: access,
    });
  } catch (err) {
    logger.error({ err, query: req.query, context: 'listBoards' }, 'Failed to list boards');
    const status = Number(err?.status) || 500;
    return res.status(status).json({ error: err?.message || "Failed to list boards" });
  }
}

export async function getBoard(req, res) {
  try {
    const boardId = String(req.params.boardId || "").trim();
    const ctx = req.verseCtx;
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.query.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);

    if (!boardId) {
      return res.status(400).json({ error: "boardId is required" });
    }
    if (!verseType) {
      return res.status(400).json({ error: "verseType is required" });
    }

    // viewer subaccount is optional (for private board access checks)
    // Read directly from session since this route has no requireAuth middleware
    const sessionUser = req.session?.user || req.user || null;
    const userId = ctx?.userId ?? sessionUser?.id ?? sessionUser?.user_id ?? null;
    let viewerSubAcc = null;
    let viewerSubAccId = null;
    if (userId && verseType) {
      try {
        viewerSubAcc = ctx
          ? await ensureSubaccount(ctx)
          : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
        viewerSubAccId = viewerSubAcc?.id || null;
      } catch {
        viewerSubAccId = null;
        viewerSubAcc = null;
      }
    }

    const limit = Number(req.query.limit ?? 120);
    const offset = Number(req.query.offset ?? 0);

    const board = await verseModel.getBoardDetail({
      boardId,
      verseType,
      viewerSubAccId,
      limit,
      offset,
      filterItems: items => readPostItemsWithAuthority(items, viewerSubAcc, { verseType }),
      authorizeBoard: async stored => {
        // Use the stored owner, before reading any items. The response alias used to be missed here.
        const ownerSubAcc = await fetchRuntimeTargetSubAccount({
          subAccId: stored.subaccount_id, verseType, verseId: numericVerseId,
        });
        if (!ownerSubAcc) throw Object.assign(new Error("Board not found"), { status: 404 });
        const ownerSettings = await verseModel.getVerseSettingsForSubAccId({ subAccId: ownerSubAcc.id, verseType });
        const access = buildPrivateAccessState({ viewerSubAcc, targetSubAcc: ownerSubAcc, targetSettings: ownerSettings });
        if (!access.canViewPrivateContent) throw Object.assign(new Error("Account is private"), { status: 403, privacy: access });
      },
    });
    if (!board) return res.status(404).json({ error: "Board not found" });

    return res.json({ ok: true, board: projectVerseBoardForResponse(board) });
  } catch (err) {
    logger.error({ err, params: req.params, query: req.query, context: 'getBoard' }, 'Failed to get board');
    const status = Number(err?.status) || 500;
    return res.status(status).json({ error: err?.message || "Failed to get board", ...(err?.privacy ? { privacy: err.privacy } : {}) });
  }
}

export async function createBoard(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);
    const name = req.body?.name;
    const description = req.body?.description ?? "";
    const rawIsPrivate = req.body?.isPrivate;
    const isPrivate =
      rawIsPrivate === "true" ? true :
      rawIsPrivate === "false" ? false :
      !!rawIsPrivate;
    const file = req.file || null;

    if (!verseType) {
      return res.status(400).json({ error: "verseType is required" });
    }

    const subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc?.id) {
      return res.status(404).json({ error: "Verse subaccount not found" });
    }

    // A cover is admitted into a pending slot (contract §3.4): the board is
    // created without it, and the database installs it on release.
    let uploadedCover = null;
    let coverMode = null;
    if (file) {
      if (!String(file.mimetype || "").startsWith("image/")) {
        return res.status(400).json({ error: "Board cover must be an image file" });
      }
      coverMode = await assertVerseMediaAdmissionReady({ surface: VERSE_ADMISSION_SURFACES.SLOT });
      uploadedCover = await uploadToBucket({
        file,
        folder: `verse/${verseType}/boards/${userId}`,
      });
    }

    const board = await verseModel.createBoard({
      verseType,
      ownerSubAccId: subAcc.id,
      name,
      description,
      isPrivate,
      displayImageUrl: null,
      coverStoragePath: null,
    });

    let coverAdmission = null;
    if (uploadedCover && board?.id != null) {
      coverAdmission = await admitBoardCover({ boardId: board.id, ownerUserId: userId, uploaded: uploadedCover, mode: coverMode });
      requestMediaWorkerDispatch();
      noteMediaAdmissionPending();
    }

    return res.status(201).json({
      ok: true,
      board: projectVerseBoardForResponse(board),
      warning: null,
      ...(coverAdmission ? { coverPending: true, coverAdmission: coverAdmission.view } : {}),
    });
  } catch (err) {
    if (sendVerseMediaError(res, err)) return;
    logger.error({ err, body: req.body, context: 'createBoard' }, 'Failed to create board');
    const status = Number(err?.status) || 500;
    return res.status(status).json({ error: err?.message || "Failed to create board" });
  }
}

export async function updateBoard(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const boardId = String(req.params.boardId || "").trim();
    // Text fields are sent as query params (most reliable for PATCH + multer).
    // Fall back to req.body for backwards compat if body parser ever runs first.
    const q = req.query || {};
    const b = req.body || {};
    const verseType = normalizeOptionalVerseType(ctx?.verseType || q.verseType || b.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(q.verseId || b.verseId);
    const file = req.file || null;

    if (!boardId) return res.status(400).json({ error: "boardId is required" });
    if (!verseType) return res.status(400).json({ error: "verseType is required" });

    const subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc?.id) {
      return res.status(404).json({ error: "Verse subaccount not found" });
    }

    let displayImageUrl = undefined;
    let coverStoragePath = undefined;

    // A new cover waits in a pending slot; the live cover (and its stored
    // object) stays until release, so nothing is cleaned up here.
    let uploadedCover = null;
    let coverMode = null;
    if (file) {
      if (!String(file.mimetype || "").startsWith("image/")) {
        return res.status(400).json({ error: "Board cover must be an image file" });
      }
      coverMode = await assertVerseMediaAdmissionReady({ surface: VERSE_ADMISSION_SURFACES.SLOT });
      uploadedCover = await uploadToBucket({
        file,
        folder: `verse/${verseType}/boards/${userId}`,
      });
    }

    // Clear cover image if user explicitly requested it (no new file uploaded)
    const clearCoverImage = (q.clearCoverImage || b.clearCoverImage) === "true";
    if (!file && clearCoverImage) {
      displayImageUrl = null;
      coverStoragePath = null;
    }

    const rawIsPrivate = q.isPrivate ?? b.isPrivate;
    const parsedIsPrivate =
      rawIsPrivate === "true" ? true :
      rawIsPrivate === "false" ? false :
      rawIsPrivate != null ? !!rawIsPrivate : undefined;

    const patch = {
      name: q.name || b.name || undefined,
      description: q.description ?? b.description,
      isPrivate: parsedIsPrivate,
    };
    if (displayImageUrl !== undefined) patch.displayImageUrl = displayImageUrl;
    if (coverStoragePath !== undefined) patch.coverStoragePath = coverStoragePath;

    const updatedBoard = await verseModel.updateBoard({
      verseType,
      ownerSubAccId: subAcc.id,
      boardId,
      patch,
    });

    const { previousCoverStoragePath, ...board } = updatedBoard;
    if (coverStoragePath !== undefined && previousCoverStoragePath !== coverStoragePath) {
      await cleanupOwnedPublicStorageKey(previousCoverStoragePath, `verse/${verseType}/boards/${userId}/`);
    }

    let coverAdmission = null;
    if (uploadedCover) {
      coverAdmission = await admitBoardCover({ boardId, ownerUserId: userId, uploaded: uploadedCover, mode: coverMode });
      requestMediaWorkerDispatch();
      noteMediaAdmissionPending();
    }

    return res.json({
      ok: true,
      board: projectVerseBoardForResponse(board),
      ...(coverAdmission ? { coverPending: true, coverAdmission: coverAdmission.view } : {}),
    });
  } catch (err) {
    if (sendVerseMediaError(res, err)) return;
    logger.error({ err, params: req.params, body: req.body, context: 'updateBoard' }, 'Failed to update board');
    const status = Number(err?.status) || 500;
    return res.status(status).json({ error: err?.message || "Failed to update board" });
  }
}

export async function deleteBoard(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const boardId = String(req.params.boardId || "").trim();
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType || req.query?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId || req.query?.verseId);

    if (!boardId) return res.status(400).json({ error: "boardId is required" });
    if (!verseType) return res.status(400).json({ error: "verseType is required" });

    const subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc?.id) {
      return res.status(404).json({ error: "Verse subaccount not found" });
    }

    const deleted = await verseModel.deleteBoard({
      verseType,
      ownerSubAccId: subAcc.id,
      boardId,
    });

    await cleanupOwnedPublicStorageKey(deleted.coverStoragePath, `verse/${verseType}/boards/${userId}/`);

    return res.json({ ok: true });
  } catch (err) {
    logger.error({ err, params: req.params, query: req.query, body: req.body, context: 'deleteBoard' }, 'Failed to delete board');
    const status = Number(err?.status) || 500;
    return res.status(status).json({ error: err?.message || "Failed to delete board" });
  }
}

export async function addPostToBoard(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const boardId = String(req.params.boardId || "").trim();
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId);
    const postId = String(req.body?.postId || "").trim();

    if (!boardId) return res.status(400).json({ error: "boardId is required" });
    if (!verseType) return res.status(400).json({ error: "verseType is required" });
    if (!postId) return res.status(400).json({ error: "postId is required" });

    const subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc?.id) {
      return res.status(404).json({ error: "Verse subaccount not found" });
    }

    const postRaw = await loadPostForViewer(Number(postId));
    const postForAccess = Array.isArray(postRaw) ? postRaw[0] : postRaw;
    if (!postForAccess) return res.status(404).json({ error: "Post not found" });
    const postRuntime = resolvePostRuntime(ctx, postForAccess);
    if (!postRuntime.verseType) {
      return res.status(400).json({ error: "Post verseType is required" });
    }
    if (postRuntime.verseType !== verseType) {
      return res.status(400).json({ error: "Post verse mismatch" });
    }
    if (
      isSelfVerseInstance(verseType, numericVerseId)
      && normalizeRuntimeVerseId(postRuntime.verseId) !== normalizeRuntimeVerseId(numericVerseId)
    ) {
      return res.status(400).json({ error: "Post not in this verse instance" });
    }

    const postAccess = await resolvePostPrivateAccess({
      post: postForAccess,
      viewerSubAcc: subAcc,
      verseType: postRuntime.verseType,
    });
    if (!postAccess.canView) {
      if (postAccess.visibilityDenied) return res.status(404).json({ error: "Post not found" });
      return res.status(403).json({ error: "Account is private", privacy: postAccess.access });
    }
    // PS-FUNC-API-501: another viewer never acts on (or reads the saves of) a held, removed or Only-me post.
    if (!(await viewerMayReadPost(postForAccess, subAcc))) return res.status(404).json({ error: "Post not found" });

    const result = await verseModel.addPostToBoard({
      verseType,
      ownerSubAccId: subAcc.id,
      boardId,
      postId,
    });

    // The add is committed; a failed optional read must not invite a resend.
    let board = null;
    try {
      board = await verseModel.getBoardDetail({
        boardId, verseType, viewerSubAccId: subAcc.id, limit: 120, offset: 0,
        filterItems: items => readPostItemsWithAuthority(items, subAcc, { verseType }),
      });
    } catch (err) {
      logger.warn({ err, context: "addPostToBoard.summary" }, "Committed board add summary unavailable");
    }

    if (verseType === AESTHETIC_VERSE_TYPE) {
      applyTasteSignalFromPostInteraction({
        userId,
        verseType,
        postId: Number(postId),
        eventType: "save",
        traceId,
        refreshTracker: true,
      }).catch((err) => {
        trackerLog(traceId, "taste_after_save_failed", {
          userId,
          verseType,
          postId: Number(postId),
          boardId: Number(boardId),
          err: safeErr(err),
        });
      });
    }

    return res.json({
      ok: true,
      board: projectVerseBoardForResponse(board),
      ...(!board ? { boardUnavailable: true } : {}),
      added: result?.added !== false,
      postSaveCount: Number(result?.postSaveCount ?? 0),
    });
  } catch (err) {
    logger.error({ err, params: req.params, body: req.body, context: 'addPostToBoard' }, 'Failed to add post to board');
    const status = Number(err?.status) || 500;
    return res.status(status).json({ error: err?.message || "Failed to add post to board" });
  }
}

export async function removePostFromBoard(req, res) {
  try {
    const ctx = req.verseCtx;
    const userId = ctx?.userId ?? getAuthIds(req).userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const boardId = String(req.params.boardId || "").trim();
    const postId = String(req.params.postId || req.body?.postId || "").trim();
    const verseType = normalizeOptionalVerseType(ctx?.verseType || req.body?.verseType || req.query?.verseType);
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.body?.verseId || req.query?.verseId);

    if (!boardId) return res.status(400).json({ error: "boardId is required" });
    if (!postId) return res.status(400).json({ error: "postId is required" });
    if (!verseType) return res.status(400).json({ error: "verseType is required" });

    const subAcc = ctx
      ? await ensureSubaccount(ctx)
      : await fetchSubAccountUserForRequest({ userId, verseType, verseId: numericVerseId });
    if (!subAcc?.id) {
      return res.status(404).json({ error: "Verse subaccount not found" });
    }

    const result = await verseModel.removePostFromBoard({
      verseType,
      ownerSubAccId: subAcc.id,
      boardId,
      postId,
    });

    return res.json({
      ok: true,
      removed: result?.removed !== false,
      postSaveCount: Number(result?.postSaveCount ?? 0),
    });
  } catch (err) {
    logger.error({ err, params: req.params, query: req.query, body: req.body, context: 'removePostFromBoard' }, 'Failed to remove post from board');
    const status = Number(err?.status) || 500;
    return res.status(status).json({ error: err?.message || "Failed to remove post from board" });
  }
}

export async function getPostSaves(req, res) {
  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const { postId } = req.params;
    const limit = Number(req.query.limit ?? 80);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!postId) return res.status(400).json({ error: "postId is required" });
    if (!/^\d+$/.test(String(postId))) return res.status(400).json({ error: "Invalid postId" });

    const postRaw = await loadPostForViewer(Number(postId));
    const postForAccess = Array.isArray(postRaw) ? postRaw[0] : postRaw;
    if (!postForAccess) return res.status(404).json({ error: "Post not found" });
    const { verseType } = resolvePostRuntime(ctx, postForAccess);
    if (!verseType) return res.status(400).json({ error: "verseType is required" });

    const viewerSubAcc = await ensureSubaccount(ctx);
    if (!viewerSubAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const postAccess = await resolvePostPrivateAccess({
      post: postForAccess,
      viewerSubAcc,
      verseType,
    });
    if (!postAccess.canView) {
      if (postAccess.visibilityDenied) return res.status(404).json({ error: "Post not found" });
      return res.status(403).json({ error: "Account is private", privacy: postAccess.access });
    }
    // PS-FUNC-API-501: another viewer never acts on (or reads the saves of) a held, removed or Only-me post.
    if (!(await viewerMayReadPost(postForAccess, viewerSubAcc))) return res.status(404).json({ error: "Post not found" });

    const result = await verseModel.getPostSaves({ postId, verseType, limit });

    return res.json({ ok: true, ...result });
  } catch (err) {
    logger.error({ err, params: req.params, query: req.query, context: 'getPostSaves' }, 'Failed to get post saves');
    const status = Number(err?.status) || 500;
    return res.status(status).json({ error: err?.message || "Failed to get post saves" });
  }
}

export async function getMyBoardSavesForPost(req, res) {
  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const postId = String(req.query.postId || "").trim();

    if (!postId) return res.status(400).json({ error: "postId is required" });
    if (!/^\d+$/.test(postId)) return res.status(400).json({ error: "Invalid postId" });

    const postRaw = await loadPostForViewer(Number(postId));
    const postForAccess = Array.isArray(postRaw) ? postRaw[0] : postRaw;
    if (!postForAccess) return res.status(404).json({ error: "Post not found" });
    const { verseType } = resolvePostRuntime(ctx, postForAccess);
    if (!verseType) return res.status(400).json({ error: "verseType is required" });

    const subAcc = await ensureSubaccount(ctx);
    if (!subAcc?.id) return res.status(404).json({ error: "Verse subaccount not found" });

    const postAccess = await resolvePostPrivateAccess({
      post: postForAccess,
      viewerSubAcc: subAcc,
      verseType,
    });
    if (!postAccess.canView) {
      if (postAccess.visibilityDenied) return res.status(404).json({ error: "Post not found" });
      return res.status(403).json({ error: "Account is private", privacy: postAccess.access });
    }
    // PS-FUNC-API-501: another viewer never acts on (or reads the saves of) a held, removed or Only-me post.
    if (!(await viewerMayReadPost(postForAccess, subAcc))) return res.status(404).json({ error: "Post not found" });

    const boardIds = await verseModel.getMyBoardSavesForPost({
      postId,
      verseType,
      ownerSubAccId: subAcc.id,
    });

    return res.json({ ok: true, boardIds });
  } catch (err) {
    logger.error({ err, query: req.query, context: 'getMyBoardSavesForPost' }, 'Failed to check saved boards');
    return res.status(500).json({ error: err?.message || "Failed to check saved boards" });
  }
}

/**
 * PS-FUNC-API-734 (#286): the author's OWN posts in any list, through the read filter's owner view, in ONE shape:
 * every own post carries `_moderation`; a held post keeps its content (it renders as posted); a removed post is
 * redacted (caption/text "[This content has been removed]", media [], mediaUrl null, viewerVisibility
 * "removed_notice"), so the app shows its generic removal notice. `user_id` is supplied for the owner check when an
 * item shape lacks it, and removed again. Fails closed like every read-filter list (an unreadable moderation state
 * yields no own items).
 */
export async function projectOwnPosts(items, viewerUserId) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return [];
  const lacking = new Set(list.filter((item) => item?.user_id == null).map((item) => String(item?.id)));
  const viewed = await filterPosts(
    list.map((item) => (item?.user_id == null ? { ...item, user_id: viewerUserId } : item)),
    viewerUserId,
  );
  return viewed.map((post) => {
    let out = post;
    if (lacking.has(String(post?.id))) {
      const { user_id: _supplied, ...rest } = post;
      out = rest;
    }
    return out?._moderation?.viewerVisibility === "removed_notice" && "mediaUrl" in out ? { ...out, mediaUrl: null } : out;
  });
}

/**
 * PS-SEC-API-737 audit (071 class): the feed candidate SQL (verse_feed_candidates_v1, verse_post_detail_v1) keeps
 * only moderation-visible rows and, on the PREDEFINED path only, public-or-own visibility; on a self-Verse it applies
 * no visibility at all and defers to Node, but its consumers ran only the privacy pass (filterPostsByPrivateAccess),
 * which never applies the self-Verse rule. So another member's owner_only or Reader-archived post reached the ranked
 * feed, Post Focus by id, the related strip, trending and the explore seeds. Every candidate consumer passes its rows
 * through the reader rule first (no own projection: candidate rows are already visible).
 */
async function readableCandidateRows(rows, viewerSubAcc) {
  return (await readPostItemsForViewer(rows, { viewerSubAcc })).readable;
}

/**
 * PS-SEC-API-737 (release 2.2.3): the full Verse post reader authority for callers outside this module (Main
 * Overview board previews): the reader rule, the viewer's own items through projectOwnPosts, then lifecycle,
 * contact and account privacy (filterPostsByPrivateAccess). Never a mixed-author list straight into
 * projectOwnPosts: ownership comes from the post rows, not from the item.
 */
export async function readPostItemsWithAuthority(items, viewerSubAcc, { verseType, getId } = {}) {
  return filterPostsByPrivateAccess({
    posts: await readablePostItemsForViewer(items, viewerSubAcc, getId ? { getId } : {}),
    viewerSubAcc,
    verseType,
  });
}

/**
 * PS-SEC-API-071 + PS-FUNC-API-734: the one read for a list of posts a viewer did not necessarily write (board
 * items, saved posts, a Verse post pool). The reader rule (postReaderAccess.js) drops what the viewer may not read;
 * the viewer's own items then go through projectOwnPosts. Order is kept. Lifecycle, contact and privacy follow at
 * the caller (filterPostsByPrivateAccess), as before.
 */
async function readablePostItemsForViewer(items, viewerSubAcc, { getId = (item) => item?.id } = {}) {
  const { readable, ownIds } = await readPostItemsForViewer(items, { viewerSubAcc, getId });
  if (!ownIds.size) return readable;
  const viewerUserId = Number(viewerSubAcc?.user_id ?? viewerSubAcc?.userId);
  const isOwn = (item) => ownIds.has(String(getId(item)));
  const projected = await projectOwnPosts(readable.filter(isOwn), viewerUserId);
  const byPosition = new Map();
  for (const post of projected) {
    const key = String(getId(post));
    if (!byPosition.has(key)) byPosition.set(key, []);
    byPosition.get(key).push(post);
  }
  return readable.flatMap((item) => {
    if (!isOwn(item)) return [item];
    const next = byPosition.get(String(getId(item)))?.shift();
    return next ? [next] : [];
  });
}

function isOwnPersona(viewerSubAcc, targetSubAcc) {
  if (viewerSubAcc?.id == null || targetSubAcc?.id == null) return false;
  return String(viewerSubAcc.id) === String(targetSubAcc.id);
}

/**
 * PS-SEC-API-071: a persona's posts as another viewer may read them. The reader rule (postReaderAccess.js:
 * moderation visible and released, visibility admits the viewer), then lifecycle, contact and privacy
 * (filterPostsByPrivateAccess), run over the persona's WHOLE list before the page is cut, so the page, its offset
 * and the total count only readable posts: a short page never ends paging early and the total never counts a post
 * the viewer can't see. Beyond PERSONA_POST_SCAN_CAP posts the total is not claimed.
 */
async function readablePersonaPostRows({ viewerSubAcc, targetSubAcc, verseType, accountPrivacy = true }) {
  const keys = await verseModel.listSubAccountPostAccessKeys({
    verseType,
    subAccId: targetSubAcc.id,
    cap: PERSONA_POST_SCAN_CAP + 1,
  });
  const capped = keys.length > PERSONA_POST_SCAN_CAP;
  const readable = await filterPostRowsForReader(capped ? keys.slice(0, PERSONA_POST_SCAN_CAP) : keys, { viewerSubAcc });
  // The list also applies account privacy; the profile's "Posts" count does not (a private account's count stays
  // the number of its released public posts, as before for its public ones), but lifecycle and blocks still apply.
  const visible = accountPrivacy
    ? await filterPostsByPrivateAccess({ posts: readable, viewerSubAcc, verseType })
    : await filterContactContent(await filterLifecycleContent(readable, "post"), viewerSubAcc?.user_id, "post");
  return { visible, capped };
}

async function listPersonaPostsForReader({ viewerSubAcc, targetSubAcc, verseType, limit, offset }) {
  const lim = Math.max(1, Math.min(Number(limit) || 50, 200));
  const off = Math.max(0, Number(offset) || 0);
  const { visible, capped } = await readablePersonaPostRows({ viewerSubAcc, targetSubAcc, verseType });
  const { items, metadataById } = await verseModel.listSubAccountPostsByIds({
    ids: visible.slice(off, off + lim).map((row) => row.id),
  });
  return { items, metadataById, total: capped ? undefined : visible.length };
}

/**
 * Release 2.2.17 (owner items 3 and 8): each profile post card carries the viewer's own `liked_by_me` and
 * `saved_by_me` (Post Focus's rules), so the card no longer asks for them one post at a time. A failed read leaves
 * the flags out (the client then reads them as before) and never fails the list.
 */
async function withViewerEngagement(posts, { userId, viewerSubAccId, verseType }) {
  if (!Array.isArray(posts) || !posts.length) return posts;
  try {
    const flags = await verseModel.getViewerEngagementForPosts({ postIds: posts.map((post) => post?.id), userId, viewerSubAccId, verseType });
    return posts.map((post) => {
      const entry = flags.get(String(post?.id));
      return entry ? { ...post, liked_by_me: entry.liked, saved_by_me: entry.saved } : post;
    });
  } catch (err) {
    logger.warn({ err, context: "getSubAccountPosts.viewerEngagement" }, "Viewer like/save flags unavailable; omitted");
    return posts;
  }
}

export async function getSubAccountPosts(req, res) {
  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const verseType = ctx?.verseType;
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);
    const { subAccId } = req.params;
    const limit = Number(req.query.limit ?? 50);
    const offset = Number(req.query.offset ?? 0);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!subAccId) return res.status(400).json({ error: "subAccId is required" });
    if (!verseType) return res.status(400).json({ error: "verseType is required" });

    const me = await ensureSubaccount(ctx);
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const target = await fetchRuntimeTargetSubAccount({
      subAccId,
      verseType,
      verseId: numericVerseId,
    });
    if (!target) return res.status(404).json({ error: "User not found" });

    const targetSettings = await verseModel.getVerseSettingsForSubAccId({
      subAccId: target.id,
      verseType,
    });
    const access = buildPrivateAccessState({
      viewerSubAcc: me,
      targetSubAcc: target,
      targetSettings,
    });
    if (!access.canViewPrivateContent) {
      return res.status(403).json({ error: "Account is private", privacy: access });
    }

    // PS-SEC-API-071: another viewer gets only what the feed and Post Focus would give them.
    if (!isOwnPersona(me, target)) {
      const page = await listPersonaPostsForReader({ viewerSubAcc: me, targetSubAcc: target, verseType, limit, offset });
      const { items: permittedPosts } = await applyContentAccess(
        page.items.map(projectVersePostForResponse), req,
        { metadataOf: (post) => page.metadataById.get(String(post?.id)) ?? null },
      );
      return res.json({
        ok: true,
        posts: await withViewerEngagement(permittedPosts, { userId, viewerSubAccId: me.id, verseType }),
        total: offset ? undefined : page.total,
        privacy: access,
      });
    }

    const posts = await verseModel.listSubAccountPosts({ verseType, subAccId, limit, offset });

    // Authoritative total for the "Posts" stat — only on the first page so
    // subsequent infinite-scroll pages don't re-run the COUNT needlessly.
    let total;
    if (!offset) {
      try {
        total = await verseModel.countSubAccountPosts({ verseType, subAccId });
      } catch (countErr) {
        logger.warn({ err: countErr, context: "getSubAccountPosts.count" }, "Failed to count subaccount posts");
      }
    }

    // The author's own list (#286): every own post, through the read filter's owner view, so a held post renders
    // as posted and only a removed one carries its notice (`_moderation`, as on every other owner read).
    const ownView = await projectOwnPosts(posts, userId);

    return res.json({
      ok: true,
      posts: await withViewerEngagement(ownView.map(projectVersePostForResponse), { userId, viewerSubAccId: me.id, verseType }),
      total,
      privacy: access,
    });
  } catch (err) {
    logger.error({ err, params: req.params, query: req.query, context: 'getSubAccountPosts' }, 'Failed to get subaccount posts');
    return res.status(500).json({ error: err?.message || "Failed to get posts" });
  }
}

export async function getSubAccountSavedPosts(req, res) {
  try {
    // PHASE-4: kernel-provided runtime context.
    const ctx = req.verseCtx;
    const userId = ctx?.userId;
    const verseType = ctx?.verseType;
    const numericVerseId = ctx?.verseId ?? normalizeRuntimeVerseId(req.query?.verseId);
    const { subAccId } = req.params;
    const limit = Number(req.query.limit ?? 72);
    const offset = Number(req.query.offset ?? 0);

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!subAccId) return res.status(400).json({ error: "subAccId is required" });
    if (!verseType) return res.status(400).json({ error: "verseType is required" });

    const me = await ensureSubaccount(ctx);
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const target = await fetchRuntimeTargetSubAccount({
      subAccId,
      verseType,
      verseId: numericVerseId,
    });
    if (!target) return res.status(404).json({ error: "User not found" });

    const targetSettings = await verseModel.getVerseSettingsForSubAccId({
      subAccId: target.id,
      verseType,
    });
    const access = buildPrivateAccessState({
      viewerSubAcc: me,
      targetSubAcc: target,
      targetSettings,
    });
    if (!access.canViewPrivateContent) {
      return res.status(403).json({ error: "Account is private", privacy: access });
    }

    const includePrivateBoards = me?.id != null && String(me.id) === String(target.id);
    const savedPosts = await verseModel.listSubAccountSavedPosts({
      verseType,
      subAccId: target.id,
      includePrivateBoards,
      limit,
      offset,
    });
    // PS-SEC-API-071 sibling: a saved post is another person's post; the reader rule applies (the viewer's own
    // posts are kept).
    const visiblePosts = await filterPostsByPrivateAccess({
      posts: await readablePostItemsForViewer(savedPosts, me),
      viewerSubAcc: me,
      verseType,
    });

    // Saved content is a read path like any other: saving a post before a
    // birthday correction must not keep it reachable afterwards.
    const { items: permittedSaved } = await applyContentAccess(
      visiblePosts.map(projectVersePostForResponse), req,
      { metadataOf: (post) => post?.metadata ?? null },
    );

    return res.json({
      ok: true,
      savedPosts: permittedSaved,
      posts: permittedSaved,
      privacy: access,
    });
  } catch (err) {
    logger.error({ err, params: req.params, query: req.query, context: 'getSubAccountSavedPosts' }, 'Failed to get subaccount saved posts');
    return res.status(500).json({ error: err?.message || "Failed to get saved posts" });
  }
}

// ── Phase 4 endpoints ────────────��───────────────────────────

// Channel Hub v2 variant pass — recipe-first builder catalog.
//
// Read-only enumeration of every archetype, recipe, mode, variant, and
// starter the compiler can resolve. The creator flow consumes this so the
// UI never has to mirror the recipe tables by hand (which is how
// `VerseCreatorFlow.jsx` ended up missing the five Channel Hub variants
// in the first place). Safe to cache and never includes per-Verse state.
export async function getBuilderCatalog(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const catalog = templateCompiler.listBuilderCatalog();
    return res.json({ ok: true, catalog });
  } catch (err) {
    logger.error({ err, context: "getBuilderCatalog" }, "Failed to build builder catalog");
    return res.status(500).json({ error: "Failed to load builder catalog", traceId });
  }
}

// Channel Hub v2 variant pass — dry-run compile preview.
//
// Runs `compileAndValidate` with the same template/builder shape the live
// `/verses/create` handler uses, but never writes a row. The builder UI
// posts in-progress selections and renders the response inline so the
// owner sees the resolved (archetype/recipe/mode/variant/starter), region
// + feature map, room/channel counts, account-card style, and design
// tokens before publishing. Compile/validate errors come back as
// `ok: false + errors`; warnings always surface alongside successful
// previews so non-fatal coercions (e.g. mode-not-allowed-for-variant) are
// visible without forcing the owner to read the diff.
export async function previewBuilderCompile(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const { template_key, builder_config, currentStep } = req.body || {};
    if (!template_key || typeof template_key !== "string") {
      return res.status(400).json({ error: "template_key is required and must be a string", traceId });
    }
    if (!builder_config || typeof builder_config !== "object") {
      return res.status(400).json({ error: "builder_config is required and must be an object", traceId });
    }
    if (sendRecipeCreationRetiredIfRequested(res, traceId, builder_config)) return;

    const resolution = templateCompiler.resolveRecipeSelection({
      archetype: builder_config.archetype,
      recipe:    builder_config.recipe,
      mode:      builder_config.mode,
      variant:   builder_config.variant,
      starter:   builder_config.recipeStarter,
    });
    if (resolution.error?.code === templateCompiler.RECIPE_CREATION_RETIRED_CODE) {
      return res.status(409).json({
        ok: false,
        stage: "eligibility",
        error: resolution.error.message,
        code: resolution.error.code,
        message: resolution.error.message,
        traceId,
      });
    }

    const previewConfig = {
      tone:    "expressive",
      privacy: "invite_only",
      hero:    { type: "palette", value: "#7c5cff" },
      ...builder_config,
      name:    String(builder_config.name || "Preview Verse").slice(0, 40) || "Preview Verse",
      slug:    String(builder_config.slug || `preview-${Date.now().toString(36)}`).replace(/[^a-z0-9-]/g, "").slice(0, 40) || "preview-verse",
      archetype: resolution.resolved.archetype || builder_config.archetype,
      recipe:        resolution.resolved.recipe        || builder_config.recipe,
      variant:       resolution.resolved.variant       || builder_config.variant,
      mode:          resolution.resolved.mode          || builder_config.mode,
      recipeStarter: resolution.resolved.starter       || builder_config.recipeStarter,
    };

    const compiled = templateCompiler.compileVersePayload(template_key, previewConfig, {
      previewMode: true,
      enforceCreationEligibility: true,
    });
    if (!compiled.valid) {
      return res.status(200).json({
        ok:       false,
        stage:    "compile",
        errors:   compiled.errors || [],
        warnings: resolution.warnings,
        resolved: resolution.resolved,
        traceId,
      });
    }
    const validated = templateCompiler.validateCompiledPayload(template_key, compiled.payload);
    if (!validated.valid) {
      return res.status(200).json({
        ok:       false,
        stage:    "validate",
        errors:   validated.errors || [],
        warnings: [...resolution.warnings, ...(compiled.warnings || [])],
        resolved: resolution.resolved,
        traceId,
      });
    }

    const payload  = validated.payload;
    const manifest = payload.manifest || {};
    const recipe   = manifest.recipe || null;
    const runtime  = manifest.runtime || {};
    const routes   = payload.routes || {};
    const summary = {
      archetype: resolution.resolved.archetype,
      recipe:    resolution.resolved.recipe,
      mode:      resolution.resolved.mode,
      variant:   resolution.resolved.variant,
      starter:   resolution.resolved.starter,
      visibilityPosture: recipe?.variant?.visibilityPosture || null,
      regions:   {},
      features:  {},
      roomCount: Array.isArray(recipe?.starterStructure?.chatrooms)
        ? recipe.starterStructure.chatrooms.length
        : (payload.chatRooms?.length || 0),
      channelCount: Array.isArray(recipe?.starterStructure?.chatrooms)
        ? recipe.starterStructure.chatrooms.reduce(
            (n, r) => n + (Array.isArray(r.channels) ? r.channels.length : 0), 0)
        : 0,
      accountStyle:     runtime?.channelHubAccount?.style || null,
      defaultSurface:   runtime?.defaultSurface || null,
      navigationModel:  runtime?.navigationModel || null,
      regionPolicyShape:runtime?.regionPolicy?.shape || null,
      // PHASE 5A — explicit single-room signal so the creator renders soft-
      // presence copy ("Single room · no channels") instead of "0 rooms,
      // 0 channels" for Hearth / Open Hours and any future single-room recipe.
      structureType:    runtime?.regionPolicy?.shape === 'single_room' ? 'single_room' : 'multi_region',
      softPresence:     runtime?.navigationModel === 'single-room' || runtime?.regionPolicy?.shape === 'single_room',
      designTokens:     runtime?.designTokens || null,
      firstRunTasks:    recipe?.firstRunTasks || [],
      suggestedChannels:recipe?.suggestedChannelsResolved || [],
    };
    for (const [routeKey, route] of Object.entries(routes)) {
      summary.regions[routeKey]  = Object.keys(route?.regions || {});
      summary.features[routeKey] = (route?.features || []).map((f) => ({ type: f.type, region: f.region }));
    }

    // Verse Creator Production-Grade Backend Pass (2026-05-22):
    //   progressBuild is the public, menu-renderable contract. The frontend
    //   uses this to draw the "Verse being built" side panel at every step
    //   without walking `payloadPreview.manifest` manually. `summary` stays
    //   for backwards compatibility; `payloadPreview` stays for debug.
    const allWarnings = [...resolution.warnings, ...(compiled.warnings || [])];
    const progressBuild = templateCompiler.buildProgressBuild({
      builderConfig: previewConfig,
      templateKey:   template_key,
      resolved:      resolution.resolved,
      payload,
      warnings:      allWarnings,
      currentStep:   typeof currentStep === "string" ? currentStep : null,
    });

    return res.json({
      ok:       true,
      warnings: allWarnings,
      resolved: resolution.resolved,
      summary,
      progressBuild,
      payloadPreview: {
        manifest,
        routes,
        chatRooms: payload.chatRooms || [],
      },
      traceId,
    });
  } catch (err) {
    logger.error({ err, body: req.body, context: "previewBuilderCompile" }, "Failed to preview builder compile");
    return res.status(500).json({ error: "Failed to compile preview", traceId });
  }
}

// 4A — POST /verses/create
export async function createVerseInstance(req, res) {
  const traceId = getTraceId(req, res);
  // Release 2.2.19e (owner brief B3): the row this request created, once it exists. A failure after that point
  // discards it and frees its address, and the answer names it, so a retry with the same address works.
  let createdVerseId = null;
  try {
    const user = req.user;
    const userId = user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    // Phase 3 RECOVERY containment (W-2): stop eligible creation BEFORE any Verse
    // creation / ID allocation during the audited projection repair window.
    if (sendPhase3MaintenanceIfActive(res, traceId)) return;

    const { template_key, builder_config } = req.body || {};
    const governancePatchResult = normalizeIncomingGovernancePatch(req.body?.governance);
    if (!template_key || typeof template_key !== "string") {
      return res.status(400).json({ error: "template_key is required and must be a string", traceId });
    }
    if (!builder_config || typeof builder_config !== "object") {
      return res.status(400).json({ error: "builder_config is required and must be an object", traceId });
    }
    if (sendRecipeCreationRetiredIfRequested(res, traceId, builder_config)) return;
    if (governancePatchResult.error) {
      return res.status(400).json({
        error: governancePatchResult.error,
        ...(governancePatchResult.rejected ? { rejectedRoles: governancePatchResult.rejected } : {}),
        traceId,
      });
    }

    // Check slug uniqueness
    const existing = await verseModel.fetchVerseBySlug(builder_config.slug);
    if (existing) {
      return res.status(409).json({ error: "This slug is already taken", code: "SLUG_TAKEN", traceId });
    }

    const failingField = await findFailingVerseIdentityField({
      ownerUserId: userId,
      verseType: template_key,
      builderConfig: builder_config,
      fields: ["name", "tagline", "description", "slug", "showcase.title", "showcase.description"],
    });
    if (failingField) {
      return sendModerationFailure(res, traceId, failingField);
    }

    // Compile & validate
    let compiled_payload;
    try {
      compiled_payload = compileAndValidate(template_key, builder_config, {
        enforceCreationEligibility: true,
      });
    } catch (compileErr) {
      return res.status(400).json({
        error: compileErr.message,
        code: compileErr.code || "COMPILE_ERROR",
        details: compileErr.details || [],
        traceId,
      });
    }

    // Resolve recipe identity from the (pre-restamp) compiled_payload so
    // we can pass it into the transactional RPC alongside the room seeds.
    // identityFromCompile.hasRecipe === false for non-recipe verses, in
    // which case the RPC writes only verses + a default 'main' room.
    const identityFromCompile = extractRecipeIdentity({
      builderConfig: builder_config,
      compiledPayload: compiled_payload,
    });
    if (sendRecipeCreationRetiredIfRequested(res, traceId, {
      archetypeKey: identityFromCompile.archetypeKey,
      recipeKey: identityFromCompile.recipeKey,
      recipeVersion: builder_config.recipeVersion || builder_config.recipe_version || "1",
    })) return;
    // Structural layout selection. Channel Hub, Reader and Showcase each have
    // their OWN authority, identifier shape and runtime-flags namespace. The
    // calls below mask by identity, so
    // exactly one of them ever sees a submitted value:
    //
    //   · a Channel Hub id on Channel Hub    -> accepted by the Channel Hub gate;
    //   · a Reader id on Reader              -> accepted by the Reader gate;
    //   · a Reader id on Channel Hub         -> refused by the Channel Hub gate
    //                                           (wrong identifier shape);
    //   · a Channel Hub id on Reader         -> refused by the Reader gate;
    //   · any layout on any OTHER recipe     -> refused, so a layout can never be
    //                                           smuggled onto a recipe that has none.
    //
    // Either refusal rejects the whole create request — no partially created
    // Verse, no silent coercion. An omitted selection resolves to that recipe's
    // canonical arrangement, which is what keeps every pre-existing Verse
    // unchanged.
    const layoutIdentityArgs = {
      archetypeKey: identityFromCompile.archetypeKey,
      recipeKey: identityFromCompile.recipeKey,
      recipeVersion: "1",
    };
    const channelHubLayoutEligible = isChannelHubLayoutIdentity(layoutIdentityArgs);
    const readerLayoutEligible = isReaderLayoutIdentity(layoutIdentityArgs);
    const showcaseLayoutEligible = isShowcaseLayoutIdentity(layoutIdentityArgs);

    // A Channel Hub instance's layout is the Channel Hub authority's to decide,
    // so the Reader gate stands down for it (and vice versa below). The two
    // eligibility predicates are mutually exclusive, so exactly one authority
    // ever inspects a submitted value.
    const readerLayoutSelection = channelHubLayoutEligible || showcaseLayoutEligible
      ? { ok: true, layoutId: null }
      : validateReaderLayoutSelection({
        archetypeKey: identityFromCompile.archetypeKey,
        recipeKey: identityFromCompile.recipeKey,
        recipeVersion: "1",
        requestedLayoutId: builder_config.recipeLayout,
      });
    if (!readerLayoutSelection.ok) {
      return res.status(400).json({
        error: readerLayoutSelection.message,
        code: readerLayoutSelection.code,
        traceId,
      });
    }

    const channelHubLayoutSelection = readerLayoutEligible || showcaseLayoutEligible
      ? { ok: true, layoutId: null }
      : validateChannelHubLayoutSelection({
        archetypeKey: identityFromCompile.archetypeKey,
        recipeKey: identityFromCompile.recipeKey,
        recipeVersion: "1",
        requestedLayoutId: builder_config.recipeLayout,
      });
    if (!channelHubLayoutSelection.ok) {
      return res.status(400).json({
        error: channelHubLayoutSelection.message,
        code: channelHubLayoutSelection.code,
        traceId,
      });
    }

    const showcaseLayoutSelection = channelHubLayoutEligible || readerLayoutEligible
      ? { ok: true, layoutId: null }
      : validateShowcaseLayoutSelection({
        archetypeKey: identityFromCompile.archetypeKey,
        recipeKey: identityFromCompile.recipeKey,
        recipeVersion: "1",
        requestedLayoutId: builder_config.recipeLayout,
      });
    if (!showcaseLayoutSelection.ok) {
      return res.status(400).json({
        error: showcaseLayoutSelection.message,
        code: showcaseLayoutSelection.code,
        traceId,
      });
    }

    const recipeRuntimeFlags = identityFromCompile.hasRecipe
      ? {
          ...defaultDesignStudioRuntimeFlagsForRecipeInstance({
            archetypeKey: identityFromCompile.archetypeKey,
            recipeKey: identityFromCompile.recipeKey,
            recipeVersion: "1",
            instanceStatus: "active",
            isPredefined: false,
            isSynthetic: false,
          }),
          // Sibling namespace on the SAME existing jsonb column, written by the
          // SAME atomic writer. Empty for every lane outside the rule, so no
          // other recipe ever receives the coordinate.
          ...channelHubLayoutRuntimeFlags({
            archetypeKey: identityFromCompile.archetypeKey,
            recipeKey: identityFromCompile.recipeKey,
            recipeVersion: "1",
            layoutId: channelHubLayoutSelection.layoutId,
            instanceStatus: "active",
            isPredefined: false,
            isSynthetic: false,
          }),
          // The Reader's own sibling namespace, under the same rule. The two can
          // never overlap another layout namespace: it drops its contribution
          // unless the instance identity is its own recipe.
          ...readerLayoutRuntimeFlags({
            archetypeKey: identityFromCompile.archetypeKey,
            recipeKey: identityFromCompile.recipeKey,
            recipeVersion: "1",
            layoutId: readerLayoutSelection.layoutId,
            instanceStatus: "active",
            isPredefined: false,
            isSynthetic: false,
          }),
          ...showcaseLayoutRuntimeFlags({
            archetypeKey: identityFromCompile.archetypeKey,
            recipeKey: identityFromCompile.recipeKey,
            recipeVersion: "1",
            layoutId: showcaseLayoutSelection.layoutId,
            instanceStatus: "active",
            isPredefined: false,
            isSynthetic: false,
          }),
        }
      : {};

    // Variant Layer W-2. Gate G (D-028): ID-FIRST birth for eligible
    // (recipe-identified) Self-Verses. The Verse is created HIDDEN
    // (status='provisioning'), so its real numeric verse_id is allocated before
    // canonical compilation; it is canonicalized FAIL-CLOSED and ACTIVATED only
    // after canonical authority + a valid runtime projection exist. A failure
    // leaves a hidden, cleanable record and returns a typed error — never an
    // active eligible LEGACY Verse and never a 201 for an incomplete Verse.
    // Flag OFF (default) or a non-recipe Verse => `initialStatus` is 'active' and
    // the legacy create-then-canonicalize path below is byte-identical to before.
    const vlFlags = getRolloutFlags();
    const idFirstEligible = vlFlags.idFirstEnabled && identityFromCompile?.hasRecipe === true;
    const initialStatus = idFirstEligible ? ID_FIRST_STATUS.PROVISIONING : "active";

    // Build the room seed array for the RPC. Mirrors the legacy seeding
    // loop: walk declared chatRooms, match each against the manifest's
    // starterStructure by lowercased slug/name, attach the manifest's
    // channels, and stamp every row with the right recipe_origin_kind.
    const rpcRoomSeeds = buildRoomSeedsForRpc({ compiled_payload });

    const rpcRecipeIdentity = identityFromCompile.hasRecipe
      ? {
          archetype_key:        identityFromCompile.archetypeKey,
          recipe_key:           identityFromCompile.recipeKey,
          variant_key:          identityFromCompile.variantKey,
          mode_key:             identityFromCompile.modeKey,
          starter_key:          identityFromCompile.starterKey,
          design_profile:       identityFromCompile.designProfile || {},
          recipe_version:       "1",
          catalog_version:      templateCompiler.CATALOG_VERSION || null,
          compiled_recipe_hash: (() => {
            try {
              // Hash the (pre-restamp) recipe manifest. Stable across
              // restamp since the restamp only changes the dispatch id.
              return computeCompiledRecipeHashHelper(compiled_payload);
            } catch (_e) { return null; }
          })(),
          runtime_flags:        recipeRuntimeFlags,
        }
      : null;

    let newVerse = null;
    let recipeInstance = null;
    let seededRoomCount = 0;
    let seededChannelCount = 0;

    // Atomic multi-table write via Suggestion #1's RPC. Falls back to the
    // legacy sequential-insert path if the RPC is missing (un-migrated
    // env) or returns an unexpected shape — never blocks verse creation
    // on the new path.
    let usedRpc = false;
    try {
      const rpcResult = await verseModel.createVerseWithRecipeInstance({
        ownerUserId:    userId,
        slug:           builder_config.slug,
        templateKey:    template_key,
        visibility:     builder_config.privacy || "invite_only",
        status:         initialStatus,
        isPredefined:   false,
        builderConfig:  builder_config,
        compiledPayload: compiled_payload,
        payloadVersion: 1,
        governance:     mergeVerseGovernance(null, governancePatchResult.governance),
        recipeIdentity: rpcRecipeIdentity,
        roomSeeds:      rpcRoomSeeds,
      });
      const rpcVerseId = rpcResult?.verse_id || rpcResult?.verseId;
      const rpcInstanceId = rpcResult?.recipe_instance_id || rpcResult?.recipeInstanceId;
      if (Number.isFinite(Number(rpcVerseId))) {
        createdVerseId = Number(rpcVerseId);
        newVerse = await verseModel.fetchVerseById(rpcVerseId);
        usedRpc = true;
        if (rpcInstanceId) {
          recipeInstance = await getActiveRecipeInstanceForVerse(rpcVerseId);
        }
        // Count seeded starter rows by matching origin_kind='starter_seed'
        // against what the RPC just wrote (cheap aggregate).
        const { data: liveRooms = [] } = await supabase
          .from("verse_chat_rooms")
          .select("recipe_origin_kind")
          .eq("verse_id", rpcVerseId);
        const { data: liveChannels = [] } = await supabase
          .from("verse_chat_channels")
          .select("recipe_origin_kind")
          .eq("verse_id", rpcVerseId);
        seededRoomCount = liveRooms.filter((r) => r.recipe_origin_kind === RECIPE_ORIGIN_KIND.STARTER_SEED).length;
        seededChannelCount = liveChannels.filter((c) => c.recipe_origin_kind === RECIPE_ORIGIN_KIND.STARTER_SEED).length;
      }
    } catch (rpcErr) {
      logger.warn(
        { err: rpcErr, traceId, where: "createVerseInstance.rpc" },
        "create_verse_with_recipe_instance RPC failed — falling back to sequential inserts"
      );
    }

    if (!usedRpc) {
      // Legacy fallback path: sequential inserts + post-hoc stamping. Same
      // behavior as before suggestion #1 landed.
      newVerse = await verseModel.insertVerseInstance({
        owner_user_id: userId,
        slug: builder_config.slug,
        template_key,
        visibility: builder_config.privacy || "invite_only",
        status: initialStatus,
        builder_config,
        compiled_payload,
        payload_version: 1,
        is_predefined: false,
        governance: mergeVerseGovernance(null, governancePatchResult.governance),
      });
      if (Number.isFinite(Number(newVerse?.verse_id))) createdVerseId = Number(newVerse.verse_id);

      let recipeBootstrap = { instance: null, identity: { hasRecipe: false }, starterIndex: null };
      try {
        recipeBootstrap = await createRecipeInstanceForNewVerse({
          verseId:         newVerse.verse_id,
          builderConfig:   builder_config,
          compiledPayload: compiled_payload,
          createdBy:       userId,
          runtimeFlags:    recipeRuntimeFlags,
          traceId,
        });
      } catch (recipeErr) {
        logger.warn({ err: recipeErr, verseId: newVerse.verse_id, traceId },
          "Fallback createRecipeInstanceForNewVerse threw");
      }
      recipeInstance = recipeBootstrap.instance;
      const recipeInstanceId = recipeInstance?.id || null;
      const starterIndex = recipeBootstrap.starterIndex;

      try {
        const declaredRooms = Array.isArray(compiled_payload?.chatRooms)
          ? compiled_payload.chatRooms
          : [{ name: "main", topic: "", is_private: false }];

        for (let i = 0; i < declaredRooms.length; i += 1) {
          const r = declaredRooms[i];
          if (!r || typeof r !== "object" || typeof r.name !== "string" || !r.name.trim()) continue;
          const room = await verseModel.insertVerseRoom({
            verseId:   newVerse.verse_id,
            name:      r.name.trim().slice(0, 40),
            topic:     String(r.topic || "").slice(0, 200),
            isPrivate: r.is_private === true,
            createdBy: userId,
            sortIndex: i,
          });
          if (room?.id && r.is_private === true) {
            await verseModel.addRoomMember({ roomId: room.id, userId, invitedBy: userId });
          }

          const matchKey = String(r.name || "").trim().toLowerCase();
          const starterRoomEntry = starterIndex ? starterIndex.get(matchKey) : null;

          if (room?.id && recipeInstanceId) {
            try {
              await stampVerseChatRoomOrigin({
                roomId:           room.id,
                recipeInstanceId,
                originKey:        matchKey || null,
                originKind:       starterRoomEntry ? RECIPE_ORIGIN_KIND.STARTER_SEED : RECIPE_ORIGIN_KIND.OWNER_CREATED,
              });
              if (starterRoomEntry) seededRoomCount += 1;
            } catch (stampErr) {
              logger.warn({ err: stampErr, roomId: room.id, where: "fallback.stampRoom" });
            }
          }

          if (room?.id) {
            const channels = starterRoomEntry?.room?.channels && Array.isArray(starterRoomEntry.room.channels)
              ? starterRoomEntry.room.channels
              : [];
            for (let j = 0; j < channels.length; j += 1) {
              const ch = channels[j];
              if (!ch || !ch.slug) continue;
              try {
                const insertedChannel = await verseModel.insertVerseChannel({
                  roomId:       room.id,
                  verseId:      newVerse.verse_id,
                  slug:         String(ch.slug),
                  name:         String(ch.name || ch.slug),
                  kind:         String(ch.kind || "text"),
                  topic:        ch.topic || null,
                  writePolicy:  String(ch.writePolicy  || "members"),
                  readPolicy:   String(ch.readPolicy   || "members"),
                  postingMode:  String(ch.postingMode  || "free"),
                  sortIndex:    j,
                  createdBy:    userId,
                });
                if (insertedChannel?.id && recipeInstanceId) {
                  await stampVerseChatChannelOrigin({
                    channelId:        insertedChannel.id,
                    recipeInstanceId,
                    originKey:        String(ch.slug).toLowerCase(),
                    originKind:       RECIPE_ORIGIN_KIND.STARTER_SEED,
                  });
                  seededChannelCount += 1;
                }
              } catch (chErr) {
                logger.warn({ err: chErr, slug: ch.slug, where: "fallback.channel" });
              }
            }
          }
        }
      } catch (roomErr) {
        logger.warn({ err: roomErr, where: "fallback.rooms" });
      }
    }

    // PHASE-10B: compile-restamp with canonical verse_id (runs after the
    // RPC or the fallback path, same as before).
    try {
      const stamped = compileAndValidate(template_key, builder_config, { verseId: newVerse.verse_id });
      const restamped = await verseModel.patchVerseAdminConfig(newVerse.verse_id, { compiled_payload: stamped });
      compiled_payload = stamped;
      if (restamped) newVerse.compiled_payload = stamped;
    } catch (restampErr) {
      logger.warn({ err: restampErr, verseId: newVerse.verse_id, traceId },
        "Phase 10B compile-restamp after verse insert failed; row keeps preview-shaped compiled_payload");
    }

    // Create owner subaccount + membership AFTER verse/rooms are written
    // (subaccount creation requires the verse_id but not the rooms).
    await subAccCreation(user, template_key, newVerse.verse_id, "owner");

    const recipeInstanceId = recipeInstance?.id || null;
    if (recipeInstanceId && (seededRoomCount > 0 || seededChannelCount > 0)) {
      recordRecipeAuditEvent({
        verseId: newVerse.verse_id,
        actorUserId: userId,
        actionType: RECIPE_AUDIT_ACTIONS.STARTER_SEEDED,
        summary: `Starter seeded: ${seededRoomCount} room(s), ${seededChannelCount} channel(s) (${usedRpc ? "rpc" : "fallback"})`,
        afterState: {
          recipe_instance_id: recipeInstanceId,
          rooms_seeded:    seededRoomCount,
          channels_seeded: seededChannelCount,
          via_rpc:         usedRpc,
        },
        metadata: { recipe_instance_id: recipeInstanceId },
        traceId,
      }).catch(() => {});
    }

    // Load subaccount back
    const subaccount = await fetchSubAccountUserForRequest({
      userId,
      verseType: template_key,
      verseId: newVerse.verse_id,
      modeOverride: "self-verse",
    });

    // HYBRID CLUB Phase 2 — live-seed-at-creation. For a Hearth (always-on)
    // recipe this writes ONE real `verse_prompts` live row from the manifest's
    // primitiveBindings.prompt.seed (never a render fixture). Open Hours and
    // non-prompt recipes no-op (no Cadence yet). Best-effort: a seed failure
    // never blocks verse creation. created_by = owner subaccount where available.
    try {
      const ownerSubaccountId = subaccount?.id ?? subaccount?.subaccount_id ?? null;
      await seedLivePromptsForNewVerse({
        verseId:          newVerse.verse_id,
        recipeInstanceId: recipeInstance?.id || null,
        compiledPayload:  compiled_payload,
        ownerSubaccountId,
        ownerUserId:      userId,
      });
    } catch (seedErr) {
      logger.warn({ err: seedErr, verseId: newVerse.verse_id, traceId },
        "seedLivePromptsForNewVerse threw — verse created without a seed prompt");
    }

    // HYBRID CLUB Phase 3 — Hearth Core live-seed-at-creation. For a Hearth
    // recipe this writes ONE real `verse_ambient_state` mood row from the
    // manifest's primitiveBindings.ambient.seed (the variant starter mood, never
    // a render fixture) and ONE owner `verse_presence_traces` check-in so a
    // fresh Hearth is never dead (blueprint §7.4). Open Hours / non-ambient
    // recipes no-op. Best-effort: a seed failure never blocks verse creation.
    try {
      const ownerSubaccountId = subaccount?.id ?? subaccount?.subaccount_id ?? null;
      await seedAmbientForNewVerse({
        verseId:          newVerse.verse_id,
        recipeInstanceId: recipeInstance?.id || null,
        compiledPayload:  compiled_payload,
        ownerSubaccountId,
        ownerUserId:      userId,
      });
      await seedOwnerTraceForNewVerse({
        verseId:          newVerse.verse_id,
        recipeInstanceId: recipeInstance?.id || null,
        compiledPayload:  compiled_payload,
        ownerSubaccountId,
        ownerUserId:      userId,
      });
    } catch (seedErr) {
      logger.warn({ err: seedErr, verseId: newVerse.verse_id, traceId },
        "Hearth Core seed threw — verse created without a seeded mood/trace");
    }

    // HYBRID CLUB Phase 5 — Open Hours Cadence live-seed-at-creation. For an
    // Open Hours recipe this writes ONE active `verse_cadences` row from the
    // manifest's primitiveBindings.cadence.seed and opens the FIRST ritual
    // immediately (a real live `verse_prompts` row, cadence_id set) so the room
    // has a heartbeat at t=0 even at population 1. Hearth / non-cadence recipes
    // no-op. Best-effort: a seed failure never blocks verse creation.
    try {
      const ownerSubaccountId = subaccount?.id ?? subaccount?.subaccount_id ?? null;
      await seedCadencesForNewVerse({
        verseId:          newVerse.verse_id,
        recipeInstanceId: recipeInstance?.id || null,
        compiledPayload:  compiled_payload,
        ownerSubaccountId,
        ownerUserId:      userId,
      });
    } catch (seedErr) {
      logger.warn({ err: seedErr, verseId: newVerse.verse_id, traceId },
        "Open Hours Cadence seed threw — verse created without a seeded cadence");
    }

    // Variant Layer W-2 authority. Two mutually-exclusive paths:
    //
    //  ID-FIRST (Gate G, D-028): the Verse was created HIDDEN. Canonicalize
    //  FAIL-CLOSED, verify the D-026 invariants (canonical authority + a valid
    //  top-level runtime projection), and ACTIVATE only when complete. Any failure
    //  leaves a hidden, cleanable record (status='failed'/'provisioning') and
    //  returns a typed error — NEVER a 201 for an incomplete Verse and NEVER an
    //  active eligible LEGACY Verse.
    //
    //  LEGACY (flag OFF / non-recipe Verse): create-then-canonicalize, best-effort,
    //  exactly as before. The Verse is already active + fully functional; a
    //  non-success leaves it on the working legacy lane and is logged. New Verses
    //  without recipe identity stay legacy (never guessed).
    if (idFirstEligible && newVerse?.verse_id) {
      const finalizeOutcome = await finalizeIdFirstEligibleVerse({
        verseId: newVerse.verse_id,
        deps: {
          canonicalize: () => canonicalizeVerse({
            service: configCoreService,
            model: configCoreModel,
            verseId: newVerse.verse_id,
            actorId: userId,
            payloadVersion: newVerse.payload_version || 1,
          }),
          readConfigFull: (id) => configCoreModel.readVerseConfigFull(id),
          readStoredProjection: (id) => verseModel.fetchVersePayload(id),
          setVerseStatus: (id, status) => verseModel.setVerseStatus(id, status),
          logger,
        },
      });
      if (!finalizeOutcome.activated) {
        logger.warn(
          { verseId: newVerse.verse_id, traceId, finalizeOutcome: { stage: finalizeOutcome.stage, canonResult: finalizeOutcome.canonResult || null, reason: finalizeOutcome.reason || null } },
          "W-2 ID-first finalization did not activate — Verse left in a hidden, cleanable state (no 201)"
        );
        // Release 2.2.19e: the hidden row is discarded and its address freed, so "please retry" can work.
        const abandoned = await abandonCreatedVerse({ verseId: newVerse.verse_id, userId, traceId, detail: `finalize:${finalizeOutcome.stage}` });
        return res.status(503).json({
          error: "Verse creation could not be completed. No partial Verse was published; please retry.",
          code: "verse_provisioning_failed",
          traceId,
          verseId: Number(newVerse.verse_id),
          discarded: abandoned.discarded,
          addressReleased: abandoned.addressReleased,
        });
      }
      newVerse.status = ID_FIRST_STATUS.ACTIVE;
    } else {
      try {
        const hasRecipeIdentity = identityFromCompile?.hasRecipe === true || !!recipeInstance;
        if (vlFlags.authorityAwareWriters && hasRecipeIdentity && newVerse?.verse_id) {
          const canonResult = await canonicalizeVerse({
            service: configCoreService,
            model: configCoreModel,
            verseId: newVerse.verse_id,
            actorId: userId,
            payloadVersion: newVerse.payload_version || 1,
          });
          if (canonResult.result !== CANON_RESULT.CANONICALIZED && canonResult.result !== CANON_RESULT.ALREADY_CANONICAL) {
            logger.warn({ verseId: newVerse.verse_id, traceId, canonResult: { result: canonResult.result, reason: canonResult.reason || null } },
              "W-2 create-then-canonicalize did not canonicalize — verse remains on the legacy lane");
          }
        }
      } catch (canonErr) {
        logger.warn({ err: canonErr, verseId: newVerse?.verse_id, traceId, where: "createVerseInstance.canonicalize" },
          "W-2 canonicalize threw — verse remains on the legacy lane");
      }
    }

    // Keep an account-level, canonical creation choice in the recommendation
    // history. The active ownership row is immediate taste truth; this event
    // preserves the choice (and its server-derived semantic snapshot) if the
    // Verse is later renamed, archived, or deleted.
    const recommendationCreateEvent = await recordEventSafe(userId, {
      verseKey: newVerse.template_key,
      eventType: "create",
      surface: "createVerse",
      verseId: Number(newVerse.verse_id),
      slug: newVerse.slug,
      templateKey: newVerse.template_key,
      isPredefined: false,
      context: { creationTraceId: traceId },
    });
    if (!recommendationCreateEvent.ok) {
      logger.warn(
        { verseId: newVerse.verse_id, userId, traceId },
        "Verse creation taste-history event was not recorded"
      );
    }

    void emitCreatedVerse(userId, {
      verseId: newVerse.verse_id,
      slug: newVerse.slug,
      name: compiled_payload.name,
      templateKey: newVerse.template_key,
      visibility: newVerse.visibility,
      recipeKey: compiled_payload?.manifest?.recipe?.key || null,
      defaultSurface: compiled_payload?.manifest?.runtime?.defaultSurface || "feed",
    });
    // Ownership is an immediate V2 taste seed. Drop any pre-create snapshot so
    // the next Hub read learns the new recipe without waiting for TTL expiry.
    invalidateSnapshotCache(userId);

    return res.status(201).json({
      message: "Verse created",
      verse: {
        verse_id: newVerse.verse_id,
        slug: newVerse.slug,
        name: compiled_payload.name,
        template_key: newVerse.template_key,
        visibility: newVerse.visibility,
        owner_user_id: newVerse.owner_user_id,
        routes: compiled_payload.routes,
        // PHASE 5A — compiled-manifest route truth for the post-create handoff.
        // The creator navigates by this, never by its local builderConfig
        // default surface (which can force a missing `/messages` route for a
        // single-room recipe). recipeKey lets the creator carry recipe identity
        // into fresh-creation state for the Command Panel Setup handoff.
        defaultSurface: compiled_payload?.manifest?.runtime?.defaultSurface || "feed",
        navigationModel: compiled_payload?.manifest?.runtime?.navigationModel || null,
        recipeKey: compiled_payload?.manifest?.recipe?.key || null,
        // Server-projected structural layout, read back from the durable recipe
        // instance this request just wrote — not echoed from the request body.
        // It is creation-response TRUTH for the caller; the runtime still reads
        // the layout from the canonical Verse bootstrap, so there is exactly one
        // rendering authority. Each authority answers only for its own recipe,
        // so at most one can produce a value for a given row.
        layoutKey: projectRecipeStateLayout(recipeInstance).layoutKey,
        governance: normalizeVerseGovernance(newVerse.governance),
      },
      recipe_instance: recipeInstance
        ? summarizeRecipeInstanceForPublic(recipeInstance, {
            seededRoomCount,
            seededChannelCount,
          })
        : null,
      subAcc: subaccount,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "createVerseInstance", req, err });
    // Release 2.2.19e (owner brief B3): a failure after this request's row existed used to answer without its id, so
    // nothing discarded it and it held its address for good (verses 315 and 316, 15 Nov). Discard it, free the
    // address, and name it.
    // An ACTIVE row is left alone and not named (as before), so the app's recovery can still find a Verse that exists.
    if (createdVerseId) {
      const abandoned = await abandonCreatedVerse({ verseId: createdVerseId, userId: req.user?.id, traceId, detail: `create:${err?.code || "error"}` });
      if (abandoned.attempted) {
        return res.status(500).json({
          error: "Failed to create verse",
          traceId,
          verseId: createdVerseId,
          discarded: abandoned.discarded,
          addressReleased: abandoned.addressReleased,
        });
      }
    }
    // The address was taken between the check and the insert (two creations racing for it): say so.
    if (String(err?.code || "") === "23505" && /slug/i.test(`${err?.message || ""} ${err?.details || ""}`)) {
      return res.status(409).json({ error: "This slug is already taken", code: "SLUG_TAKEN", traceId });
    }
    return sendError(res, traceId, 500, "Failed to create verse");
  }
}

// Release 2.2.19e: the creation's own row will never be finished. Never throws.
async function abandonCreatedVerse({ verseId, userId, traceId, detail }) {
  try {
    const { verseAddressService } = await import("./lifecycle/verseAddressRelease.js");
    return await verseAddressService.abandonUnfinishedVerse({ verseId, actorUserId: userId, detail, traceId });
  } catch (error) {
    logger.error({ err: error, verseId, traceId, where: "createVerseInstance.abandon" },
      "Could not discard the unfinished Verse — its address stays held");
    return { attempted: false, discarded: false, addressReleased: false };
  }
}

// Compare the active recipe instance against an incoming builder_config to
// decide whether a recompile is safe in place or whether it would change
// recipe identity (which requires a recipe-migration path, not a config
// patch). Returns `{ blocked: false }` when the recompile is safe; returns
// `{ blocked: true, reason, code, details }` when the patch would change
// archetype/recipe/variant/mode/starter. designProfile changes are always
// safe because they only stamp CSS tokens.
function detectRecipeIdentityChange({ currentInstance, nextBuilderConfig }) {
  if (!currentInstance || !nextBuilderConfig || typeof nextBuilderConfig !== "object") {
    return { blocked: false };
  }
  const before = {
    archetype: currentInstance.archetype_key || null,
    recipe:    currentInstance.recipe_key    || null,
    variant:   currentInstance.variant_key   || null,
    mode:      currentInstance.mode_key      || null,
    starter:   currentInstance.starter_key   || null,
  };
  const after = {
    archetype: String(nextBuilderConfig.archetype || "").trim() || null,
    recipe:    String(nextBuilderConfig.recipe    || "").trim() || null,
    variant:   String(nextBuilderConfig.variant   || "").trim() || null,
    mode:      String(nextBuilderConfig.mode      || "").trim() || null,
    starter:   String(nextBuilderConfig.recipeStarter || "").trim() || null,
  };

  const diff = {};
  for (const k of Object.keys(before)) {
    // Treat missing keys in the incoming patch as "no change". The
    // builder PATCH endpoint shallow-merges builder_config, so callers
    // that don't supply a field should never trigger an identity check
    // failure for that field.
    if (after[k] === null) continue;
    if (after[k] !== before[k]) diff[k] = { from: before[k], to: after[k] };
  }
  if (Object.keys(diff).length === 0) return { blocked: false };

  // archetype/recipe/variant/mode/starter changes are all currently
  // unsafe to apply via the in-place recompile path. The frontend should
  // route these through a (future) /verses/:id/recipe/migrate endpoint
  // that explicitly opts into archiving the current recipe instance and
  // minting a new one.
  return {
    blocked: true,
    reason: "Recipe identity cannot be changed via /admin/config — use the recipe migration path.",
    code: "RECIPE_IDENTITY_CHANGE_BLOCKED",
    details: diff,
  };
}

// Suggestion #1 — Build the room-seed array the
// create_verse_with_recipe_instance RPC expects. Walks declared chat
// rooms, matches each against the manifest's starterStructure by slug or
// name, attaches the manifest's channels, and tags every row with the
// right recipe_origin_kind. Returns an array the RPC can iterate over.
function buildRoomSeedsForRpc({ compiled_payload }) {
  const declaredRooms = Array.isArray(compiled_payload?.chatRooms)
    ? compiled_payload.chatRooms
    : [{ name: "main", topic: "", is_private: false }];

  const starter = compiled_payload?.manifest?.recipe?.starterStructure;
  const starterByKey = new Map();
  if (starter && Array.isArray(starter.chatrooms)) {
    for (const sc of starter.chatrooms) {
      if (!sc) continue;
      const key = String(sc.slug || sc.name || "").trim().toLowerCase();
      if (key) starterByKey.set(key, sc);
    }
  }

  return declaredRooms.map((r) => {
    if (!r || typeof r !== "object" || typeof r.name !== "string" || !r.name.trim()) return null;
    const matchKey = String(r.name || "").trim().toLowerCase();
    const starterRoom = starterByKey.get(matchKey) || null;
    const channels = starterRoom && Array.isArray(starterRoom.channels)
      ? starterRoom.channels.map((c) => ({
          slug:         String(c.slug || ""),
          name:         String(c.name || c.slug || ""),
          kind:         String(c.kind || "text"),
          topic:        c.topic || null,
          write_policy: String(c.writePolicy || "members"),
          read_policy:  String(c.readPolicy  || "members"),
          posting_mode: String(c.postingMode || "free"),
          recipe_origin_key:  String(c.slug || "").toLowerCase(),
          recipe_origin_kind: "starter_seed",
        }))
      : [];
    return {
      name:               r.name.trim().slice(0, 40),
      topic:              String(r.topic || "").slice(0, 200),
      is_private:         r.is_private === true,
      recipe_origin_key:  matchKey || null,
      recipe_origin_kind: starterRoom ? "starter_seed" : "owner_created",
      channels,
    };
  }).filter(Boolean);
}

// 4B — GET /verses/mine
// Verse System V2 — supports ?scope=owned for the owned-only My Verses IA.
// Default (`scope=all`) keeps the broader response for backward compatibility
// with any existing caller that still expects { owned, joined, invited }.
// - scope=owned → { owned: [...], joined: [], invited: [], scope: "owned" }
// - scope=all   → { owned, joined, invited: [], scope: "all" } (default)
// Joined/invited are never removed from the backend model; the frontend asks
// for the narrower projection when rendering the owned-only hub.
// Channel Hub re-entry fix: enrich each row with `default_surface` (and the
// archetype/recipe key) derived from `compiled_payload.manifest.runtime`. The
// `get_my_verses` RPC predates the Phase 5 manifest enrichment and only
// returns the legacy projection, so the frontend's `resolveDefaultSurface`
// had no way to find the manifest's declared landing surface and was always
// falling back to `/feed` — which is the wrong route for chat_community /
// channel_hub verses (their channel hub lives on `/messages`).
async function enrichOwnedRowsWithManifestSurface(rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) return list;

  const ids = [...new Set(
    list
      .map((row) => Number(row?.verse_id))
      .filter((id) => Number.isFinite(id) && id > 0)
  )];
  if (ids.length === 0) return list;

  let manifestById = new Map();
  try {
    for (let offset = 0; offset < ids.length; offset += 200) {
      const { data, error } = await supabase
        .from("verses")
        // `founding_at` rides on this enrichment rather than on the
        // `get_my_verses` RPC, whose SQL lives in the database, not this repo.
        // Track A / A2c.
        .select("verse_id, compiled_payload, builder_config, founding_at, is_predefined")
        .in("verse_id", ids.slice(offset, offset + 200));
      if (error) throw error;
      for (const row of data || []) {
        const id = Number(row?.verse_id);
        const runtime = row?.compiled_payload?.manifest?.runtime;
        if (!Number.isFinite(id)) continue;
        manifestById.set(id, {
          is_predefined:  row.is_predefined === true,
          founding_at:     foundingAtFor(row),
          default_surface: runtime?.defaultSurface || null,
          archetype:       runtime?.archetype || null,
          recipe_key:      row?.compiled_payload?.manifest?.recipe?.key || null,
          // Release 2.2.19 (owner item 19): the note from the Verse's authoritative surface. A recipe-assembled
          // (canonical) Verse keeps its edits in compiled_payload, so the frozen builder_config made the saved note
          // look unsaved here.
          author_description: String(effectiveBuilderSurface(row).authorDescription || "").trim() || null,
          ...ownedVisuals(row),
        });
      }
    }
  } catch (err) {
    logger.warn(
      { err, context: "getMyVerses.enrichManifest" },
      "Failed to enrich /verses/mine rows with manifest defaults; falling back to RPC projection"
    );
    return list;
  }

  return list.map((row) => {
    const enrichment = manifestById.get(Number(row?.verse_id));
    if (!enrichment) return row;
    return {
      ...row,
      is_predefined: enrichment.is_predefined,
      default_surface: row?.default_surface || enrichment.default_surface,
      archetype:       row?.archetype || enrichment.archetype,
      recipe_key:      row?.recipe_key || enrichment.recipe_key,
      founding_at:     enrichment.founding_at,
      author_description: enrichment.author_description,
      ...(enrichment.showcase ? {
        showcase:   enrichment.showcase,
        hero_type:  enrichment.hero_type || row?.hero_type || null,
        hero_value: enrichment.hero_value || row?.hero_value || null,
      } : {}),
    };
  });
}

/**
 * Release 2.2.19g (owner: "why the hero image is not showing in owned verses"). `get_my_verses` returns the
 * Verse's `builder_config.showcase`, which a recipe-assembled (canonical) Verse froze at cutover (VL018): its
 * creation images and every Command Panel image edit live in the compiled payload instead, so the Owned card
 * read an empty hero. The Library already answers from the effective surface with the compiled hero UI filling
 * the gaps (verseModel.mergeShowcaseVisuals); Owned now does the same, with its media URLs projected like the
 * Library's. A legacy Verse keeps its own stored values (they win in the merge).
 */
export function ownedVisuals(row) {
  const surface = effectiveBuilderSurface(row);
  const heroFeatureUi = row?.compiled_payload?.routes?.feed?.features?.[0]?.props?.ui || {};
  const showcase = verseModel.mergeShowcaseVisuals(surface?.showcase, heroFeatureUi);
  if (!showcase) return {};
  return {
    showcase: projectMediaDeep(showcase),
    hero_type: surface?.hero?.type || heroFeatureUi.heroType || null,
    hero_value: projectMediaDeep(surface?.hero?.value || heroFeatureUi.heroValue || null),
  };
}

export async function getMyVerses(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const rawScope = String(req.query?.scope || "all").toLowerCase();
    const scope = rawScope === "owned" ? "owned" : "all";

    const [result, dormantJoinedRows] = await Promise.all([
      verseModel.fetchMyVerses(userId),
      scope === "owned"
        ? Promise.resolve([])
        : accountLifecycleModel.listDormantJoinedVerses(userId).catch((err) => {
            logger.warn({ err, userId, where: "getMyVerses.dormant" }, "Dormant Verse projection unavailable");
            return [];
          }),
    ]);
    // Gate I / Gate G (D-028): the ID-first hidden lifecycle statuses
    // (provisioning/failed) must NEVER surface in a normal user-facing list —
    // including the owner's own "My Verses". The get_my_verses RPC filters JOINED
    // rows to active but returns the OWNER's own rows regardless of status, so an
    // owner would briefly see their own provisioning/failed row. Drop them here.
    const isHiddenStatus = (row) =>
      ID_FIRST_HIDDEN_STATUSES.includes(String(row?.status || "").trim().toLowerCase());
    // Track A / A2a (R3) — outreach drafts are listed in no Verse hub,
    // including the operator's own "My Verses": their drafts panel is where they
    // live. This list only ever shows the caller's own and joined Verses, so no
    // owner fallback is needed (`ownerKey: null`).
    const hubRowOptions = { idKey: "verse_id", slugKey: "slug", ownerKey: null };
    const ownedVisible  = await outreachDraftGuard.filterRows(
      (result.owned || []).filter((r) => !isHiddenStatus(r)),
      hubRowOptions,
    );
    const joinedById = new Map(
      (await outreachDraftGuard.filterRows(
        [...(result.joined || []), ...(dormantJoinedRows || [])].filter((r) => !isHiddenStatus(r)),
        hubRowOptions,
      )).map((row) => [Number(row.verse_id), row]),
    );
    const joinedVisible = [...joinedById.values()];
    const collectionSettings = (await getCollectionSettings(userId))?.settings || {};
    // 2.2.19k S4: Owned and Joined rows carry the same pictures (2.2.19g's ownedVisuals), never a dead one.
    const owned = orderVerseCollection(await withoutDeadListingVisuals(await enrichOwnedRowsWithManifestSurface(ownedVisible)), collectionSettings, { owned: true });
    const joined = scope === "owned"
      ? []
      : orderVerseCollection(await withoutDeadListingVisuals(await enrichOwnedRowsWithManifestSurface(joinedVisible)), collectionSettings);

    if (scope === "owned") {
      return res.json({
        owned,
        joined: [],
        invited: [],
        scope,
        traceId,
      });
    }

    return res.json({
      owned,
      joined,
      invited: [],
      scope,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "getMyVerses", req, err });
    return sendError(res, traceId, 500, "Failed to fetch verses");
  }
}

export async function getVersePreview(req, res) {
  privatePreviewCache(res);
  const traceId = getTraceId(req, res);
  try {
    const slug = String(req.params?.slug || "").trim();
    if (!slug) {
      return sendError(res, traceId, 400, "Missing verse slug");
    }

    const resolved = await verseModel.fetchVerseBySlug(slug);
    if (!resolved?.verse_id) {
      return sendError(res, traceId, 404, "Verse not found");
    }

    const storedVerse = await verseModel.fetchVerseById(resolved.verse_id);
    const firstGeneration = await isFirstGenerationVerse(storedVerse);
    const verse = firstGeneration ? { ...storedVerse, visibility: "invite_only" } : storedVerse;
    const existingAccess = firstGeneration && await hasExistingFirstGenerationAccess(verse, req.user?.id);
    const token = String(req.get?.('X-Verse-Invite') || '').trim();
    const invite = token && token.length <= 256 ? await verseModel.fetchInviteByToken(token) : null;
    const access = await versePreviewAccess({ verse, userId: req.user?.id, invite,
      membership: firstGeneration
        ? async () => existingAccess
        : verseModel.fetchActiveMembership });
    if (access === 'denied') {
      // MAIN-B5 C5-3.04.2 (Main): a signed-in viewer who may not open the
      // full preview gets the Verse's card and their join state, nothing more.
      const { catalogVersePreview } = await import("../roraArch/services/verseCatalogPreview.js");
      const catalog = await catalogVersePreview(verse, req.user?.id);
      if (catalog) return res.json({ ...catalog, traceId });
      return sendError(res, traceId, 404, "Verse not found");
    }
    if (await refuseIfContained(res, resolved.verse_id, {
      blockAt: blockStatesFor(ACCESS_CLASS.PREVIEW),
    })) return undefined;
    const preview = access === 'invitation' ? invitationPreview(verse, req.user?.id)
      : await buildVersePreviewPayload({ verse, userId: req.user?.id || null, existingAccess });

    return res.json({
      ...preview,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "getVersePreview", req, err });
    return sendError(res, traceId, 500, "Failed to load verse preview");
  }
}

const VERSE_DESIGN_VISUAL_SLOTS = Object.freeze({
  hero: Object.freeze({
    urlField: "heroImageUrl",
    positionField: "heroImagePosition",
  }),
  background: Object.freeze({
    urlField: "backgroundImageUrl",
    positionField: "backgroundImagePosition",
  }),
  search: Object.freeze({
    // Universal discovery/search field retained for legacy compatibility. It
    // accepts still images as well as GIFs despite its historical name.
    urlField: "browseAnimationUrl",
    positionField: null,
  }),
});

function normalizeVerseDesignImagePosition(value) {
  const match = String(value || "").trim().match(
    /^(\d{1,3}(?:\.\d+)?)%\s+(\d{1,3}(?:\.\d+)?)%$/,
  );
  if (!match) return "50.0% 50.0%";
  const clamp = (entry) => Math.max(0, Math.min(100, Number(entry))).toFixed(1);
  return `${clamp(match[1])}% ${clamp(match[2])}%`;
}

async function readEffectiveVerseBuilderConfig(verse) {
  let effectiveBuilder = verse?.builder_config || {};
  if (verse?.verse_id && getRolloutFlags().authorityAwareWriters) {
    const authority = await readVerseAuthorityState(verse.verse_id);
    if (authority.canonical && authority.config) {
      effectiveBuilder = canonicalToCompilerInput(authority.config);
    }
  }
  return effectiveBuilder;
}

// Private Verses cannot use the public preview route to hydrate this form. Keep
// the exact current values behind the same canonical-owner boundary as writes,
// and return only the three universal showcase slots the native panel consumes.
export async function getVerseDesignVisuals(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    if (!Number.isFinite(verseId) || verseId <= 0) {
      return res.status(400).json({
        error: "A valid Verse id is required",
        code: "BAD_VERSE_ID",
        traceId,
      });
    }

    const verse = await verseModel.fetchVerseById(verseId);
    if (!verse) return sendError(res, traceId, 404, "Verse not found");
    if (Number(verse.owner_user_id) !== Number(userId)) {
      return res.status(403).json({
        error: "Only the verse owner can view design settings",
        code: "NOT_VERSE_OWNER",
        traceId,
      });
    }

    const effectiveBuilder = await readEffectiveVerseBuilderConfig(verse);
    const showcase = effectiveBuilder?.showcase
      && typeof effectiveBuilder.showcase === "object"
      && !Array.isArray(effectiveBuilder.showcase)
      ? effectiveBuilder.showcase
      : {};

    // Additive, owner-only: an uploaded image waiting for review (or declined)
    // is shown as such, while `showcase` keeps the live image. A failed read
    // leaves `pending` null rather than failing the settings screen.
    let pending = null;
    try {
      pending = await pendingVerseVisuals(verseId, Object.fromEntries(Object.entries(VERSE_DESIGN_VISUAL_SLOTS).map(([slot, entry]) => [slot, entry.urlField])));
    } catch (err) {
      logger.warn({ err, verseId, traceId, context: "getVerseDesignVisuals" }, "Pending design images could not be read");
    }

    // VERSE-B6S2 turn 14: the stored image values are canonical (storage-origin)
    // URLs, so they are projected to the approved media path like every other
    // Verse read; unprojected, the panel's live-image previews named the private
    // storage origin.
    return res.json({
      ok: true,
      showcase: projectMediaDeep({
        heroImageUrl: showcase.heroImageUrl || null,
        backgroundImageUrl: showcase.backgroundImageUrl || null,
        browseAnimationUrl: showcase.browseAnimationUrl || null,
        heroImagePosition: showcase.heroImagePosition || null,
        backgroundImagePosition: showcase.backgroundImagePosition || null,
      }),
      pending,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "getVerseDesignVisuals", req, err });
    return sendError(res, traceId, 500, "Failed to load Verse design images");
  }
}

// Native Command Panel design setting. The media bytes use the existing public
// Verse media bucket and the resulting URL is applied through
// updateVerseAdminConfig below, so the existing owner check, compiler validation,
// canonical/legacy writer split, audit event, and payload-version behavior stay
// the sole configuration-mutation authority. Direct owner media intake is
// deliberate here: legacy owners may not have an active Resource Core membership.
export async function updateVerseDesignVisual(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    if (!Number.isFinite(verseId) || verseId <= 0) {
      return res.status(400).json({
        error: "A valid Verse id is required",
        code: "BAD_VERSE_ID",
        traceId,
      });
    }

    const verse = await verseModel.fetchVerseById(verseId);
    if (!verse) return sendError(res, traceId, 404, "Verse not found");
    if (Number(verse.owner_user_id) !== Number(userId)) {
      return res.status(403).json({
        error: "Only the verse owner can update design images",
        code: "NOT_VERSE_OWNER",
        traceId,
      });
    }

    const slotKey = String(req.body?.slot || "").trim().toLowerCase();
    const slot = VERSE_DESIGN_VISUAL_SLOTS[slotKey] || null;
    if (!slot) {
      return res.status(400).json({
        error: "Design image slot must be hero, background, or search",
        code: "INVALID_VISUAL_SLOT",
        traceId,
      });
    }
    if (!req.file) {
      return res.status(400).json({
        error: "Choose an image or GIF to upload",
        code: "IMAGE_REQUIRED",
        traceId,
      });
    }

    // Do not create an unreferenced media object while owner-config writes are
    // in their audited maintenance window.
    if (sendPhase3MaintenanceIfActive(res, traceId)) return;

    const effectiveBuilder = await readEffectiveVerseBuilderConfig(verse);
    const currentShowcase = effectiveBuilder.showcase
      && typeof effectiveBuilder.showcase === "object"
      && !Array.isArray(effectiveBuilder.showcase)
      ? effectiveBuilder.showcase
      : {};

    // The image is admitted into a pending slot (contract §3.4). The Verse
    // keeps its current image until release; the release effect then applies
    // this one through updateVerseAdminConfig (applyReleasedVerseDesignVisual),
    // so the owner check, compiler validation, canonical/legacy writer split,
    // audit event and payload-version behaviour still decide the write.
    const mode = await assertVerseMediaAdmissionReady({ surface: VERSE_ADMISSION_SURFACES.SLOT });
    const uploaded = await uploadToBucket({
      file: req.file,
      folder: `verse/${verseId}/design/${slotKey}`,
      ownerId: req.user?.id || req.session?.user?.id,
    });
    const publicUrl = uploaded?.publicUrl || null;
    if (!publicUrl) return sendError(res, traceId, 502, "The design image could not be stored");

    const admitted = await admitVerseVisual({
      verseId,
      ownerUserId: Number(verse.owner_user_id),
      slot: slotKey,
      field: slot.urlField,
      positionField: slot.positionField,
      position: slot.positionField ? normalizeVerseDesignImagePosition(req.body?.imagePosition) : null,
      uploaded,
      mode,
      previousValue: typeof currentShowcase[slot.urlField] === "string" ? currentShowcase[slot.urlField] : null,
    });
    requestMediaWorkerDispatch();
    noteMediaAdmissionPending();

    return res.status(202).json({
      ok: true,
      pending: true,
      slot: slotKey,
      _moderation: admitted.view || undefined,
      traceId,
    });
  } catch (err) {
    if (sendVerseMediaError(res, err)) return;
    logError({ traceId, where: "updateVerseDesignVisual", req, err });
    return sendError(res, traceId, 500, "Failed to update Verse design image");
  }
}

// VERSE-B6 S2 (B6-2.08/2.12, L13): the panel's Move control could only save a
// position together with a new upload, so repositioning the live hero or
// background meant re-uploading the same image. This plans a position-only
// change to the image the owner is looking at. It is pure: the caller supplies
// the slot, the requested position and the effective showcase, and gets either
// a typed refusal or the full showcase object to write. Strict, unlike the
// upload path's normalizer: a malformed position is refused, never reset to
// the centre. `expectedUrl`, when sent, must equal the live image, so a
// position never lands on an image released or replaced in the meantime.
export function planVerseDesignVisualPosition({ slotKey, imagePosition, expectedUrl, currentShowcase } = {}) {
  const key = String(slotKey || "").trim().toLowerCase();
  const slot = VERSE_DESIGN_VISUAL_SLOTS[key] || null;
  if (!slot || !slot.positionField) {
    return { ok: false, status: 400, code: "INVALID_VISUAL_SLOT", error: "Only the hero and background images have a position" };
  }
  const match = typeof imagePosition === "string"
    ? imagePosition.trim().match(/^(\d{1,3}(?:\.\d+)?)%\s+(\d{1,3}(?:\.\d+)?)%$/)
    : null;
  if (!match || Number(match[1]) > 100 || Number(match[2]) > 100) {
    return { ok: false, status: 400, code: "INVALID_IMAGE_POSITION", error: "Image position must be two percentages, like \"50% 40%\"" };
  }
  const showcase = currentShowcase && typeof currentShowcase === "object" && !Array.isArray(currentShowcase)
    ? currentShowcase : {};
  const liveUrl = typeof showcase[slot.urlField] === "string" && showcase[slot.urlField] ? showcase[slot.urlField] : null;
  if (!liveUrl) {
    return { ok: false, status: 409, code: "VISUAL_SLOT_EMPTY", error: "There is no image in this slot to position yet" };
  }
  // The GET answers the projected form of the live image, and the live value may be stored canonically or (since
  // release 2.2.19g, and always for a Resource) as an alias: compare both sides canonically.
  const canonical = (url) => canonicalizeMediaUrl(String(url)) || String(url);
  if (expectedUrl !== undefined && expectedUrl !== null && canonical(expectedUrl) !== canonical(liveUrl)) {
    return { ok: false, status: 409, code: "VISUAL_SLOT_CHANGED", error: "This image changed. Reload the design images and position it again", currentUrl: projectMediaUrl(liveUrl) };
  }
  const position = normalizeVerseDesignImagePosition(match[0]);
  return {
    ok: true,
    slot: key,
    positionField: slot.positionField,
    position,
    unchanged: showcase[slot.positionField] === position,
    showcase: { ...showcase, [slot.positionField]: position },
  };
}

// PATCH /verses/:id/design/visuals/position — owner only, like the image
// itself. The write goes through updateVerseAdminConfig in process, exactly as
// a released image does, so the owner check, the canonical/legacy writer
// split, the audit event and the `verse.config` broadcast all still decide it.
// Idempotent by value: resending the same position rewrites the same value.
export async function updateVerseDesignVisualPosition(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId = Number(req.params.id);
    if (!Number.isFinite(verseId) || verseId <= 0) {
      return res.status(400).json({ error: "A valid Verse id is required", code: "BAD_VERSE_ID", traceId });
    }
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const extra = Object.keys(body).filter((key) => !["slot", "imagePosition", "expectedUrl"].includes(key));
    if (extra.length) {
      return res.status(400).json({ error: "Unexpected fields", code: "INVALID_POSITION_REQUEST", fields: extra, traceId });
    }
    const verse = await verseModel.fetchVerseById(verseId);
    if (!verse) return sendError(res, traceId, 404, "Verse not found");
    if (Number(verse.owner_user_id) !== Number(userId)) {
      return res.status(403).json({ error: "Only the verse owner can update design images", code: "NOT_VERSE_OWNER", traceId });
    }
    const effectiveBuilder = await readEffectiveVerseBuilderConfig(verse);
    const plan = planVerseDesignVisualPosition({
      slotKey: body.slot,
      imagePosition: body.imagePosition,
      expectedUrl: body.expectedUrl,
      currentShowcase: effectiveBuilder?.showcase,
    });
    if (!plan.ok) {
      return res.status(plan.status).json({
        error: plan.error, code: plan.code, ...(plan.currentUrl ? { currentUrl: plan.currentUrl } : {}), traceId,
      });
    }
    if (plan.unchanged) {
      return res.json({ ok: true, slot: plan.slot, imagePosition: plan.position, changed: false, traceId });
    }
    const result = await callVerseHandlerInProcess(updateVerseAdminConfig, {
      user: { id: Number(userId) },
      params: { id: String(verseId) },
      body: { builder_config: { showcase: plan.showcase } },
    });
    if (result.status < 200 || result.status >= 300) {
      return res.status(result.status).json({ ...(result.body && typeof result.body === "object" ? result.body : {}), traceId });
    }
    return res.json({
      ok: true,
      slot: plan.slot,
      imagePosition: plan.position,
      changed: true,
      ...(result.body?.verse ? { verse: result.body.verse } : {}),
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "updateVerseDesignVisualPosition", req, err });
    return sendError(res, traceId, 500, "Failed to update the image position");
  }
}

/**
 * Release effect for a Verse design visual (verseArch/services/
 * mediaReleaseEffects.js). Applies the released image through the owner's
 * canonical configuration writer, as the owner, only if the slot still holds
 * the value it held at admission (compare-and-set): an image the owner
 * replaced or cleared meanwhile is not overwritten.
 */
export async function applyReleasedVerseDesignVisual({ verseId, field, value, positionField = null, position = null, previousValue = null } = {}) {
  const id = Number(verseId);
  if (!Number.isSafeInteger(id) || id <= 0 || !field || typeof value !== "string" || !value) {
    return { applied: false, reason: "invalid_target" };
  }
  const allowedFields = new Set(Object.values(VERSE_DESIGN_VISUAL_SLOTS).map((entry) => entry.urlField));
  if (!allowedFields.has(field)) return { applied: false, reason: "invalid_target" };
  const verse = await verseModel.fetchVerseById(id);
  if (!verse) return { applied: false, reason: "verse_missing" };
  const effectiveBuilder = await readEffectiveVerseBuilderConfig(verse);
  const currentShowcase = effectiveBuilder?.showcase && typeof effectiveBuilder.showcase === "object" && !Array.isArray(effectiveBuilder.showcase)
    ? effectiveBuilder.showcase : {};
  const live = typeof currentShowcase[field] === "string" ? currentShowcase[field] : null;
  // The database installed builder_config.showcase.<field> at release (live ===
  // value on the legacy lane); a canonical Verse still shows the value from
  // admission time (live === previousValue). Either way the canonical writer
  // runs, recompiling the payload and applying the position. A slot the owner
  // changed meanwhile is left alone.
  // Release 2.2.19g: canonical on every side, so a value stored as an alias and the same image in its storage
  // form are recognised as the same image.
  const same = (a, b) => (a || null) === (b || null)
    || (Boolean(a) && Boolean(b) && (canonicalizeMediaUrl(String(a)) || String(a)) === (canonicalizeMediaUrl(String(b)) || String(b)));
  if (!same(live, value) && !same(live, previousValue)) return { applied: false, reason: "slot_changed" };
  const showcase = { ...currentShowcase, [field]: value, ...(positionField && position ? { [positionField]: position } : {}) };
  const result = await callVerseHandlerInProcess(updateVerseAdminConfig, {
    user: { id: Number(verse.owner_user_id) },
    params: { id: String(id) },
    body: { builder_config: { showcase } },
  });
  return { applied: result.status >= 200 && result.status < 300, status: result.status };
}

// 4C — PATCH /verses/:id/admin/config
// Verse System V2 — recompile contract (verified in Phase C4):
//   All V2 builder_config fields round-trip through compileVersePayload:
//     - feedFamily            → routes.feed.features[feed].behavior.contentFamily
//     - feedCompositionMode   → routes.feed.features[feed].behavior.compositionMode
//     - layoutPreset          → routes.feed.layout + features[drawer/discovery/boards]
//     - useDrawer             → verseDrawer feature + navbar drawer_toggle prepend
//     - navbar.slots          → routes.feed.features[navbar].props.slots
//     - chatRooms             → payload.chatRooms (declarative seed)
//     - features.discovery_rail / features.boards / features.chat_room → feature set
//   The owner edits these by sending a (possibly partial) builder_config;
//   we shallow-merge into the stored builder_config and recompile the full
//   payload. `compiled_payload` is replaced, never merged, so stale fields
//   cannot survive a legitimate edit; `payload_version` is incremented so
//   any client holding a cached payload can detect it is stale.
//
//   Room DB sync is intentionally NOT coupled to admin/config: declared
//   payload.chatRooms is a seed for verse creation; live room CRUD flows
//   through /verses/:id/rooms so the owner can evolve rooms independently.
export async function updateVerseAdminConfig(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const verse = await verseModel.fetchVerseById(verseId);
    if (!verse) return sendError(res, traceId, 404, "Verse not found");
    if (Number(verse.owner_user_id) !== Number(userId)) {
      return res.status(403).json({
        error: "Only the verse owner can update configuration",
        code: "NOT_VERSE_OWNER",
        traceId,
      });
    }

    // Phase 3 RECOVERY containment (W-1): pause owner config mutations during the
    // audited projection repair window. Placed after auth/ownership so an
    // unauthorized caller still gets 401/403, before any mutation work.
    if (sendPhase3MaintenanceIfActive(res, traceId)) return;

    // Variant Layer W-1 cutover. When the authority-aware writers flag is ON and
    // this Verse already holds a canonical config row, the owner PATCH is routed
    // through Config Core at the write step below (not a raw builder_config
    // write). The merge base then MUST be the CURRENT canonical builderSurface —
    // verses.builder_config is frozen at cutover, so merging onto it would
    // silently revert prior canonical edits. Flag OFF (default) => vlAuthority
    // stays legacy and every reference below is byte-identical to before.
    const vlFlags = getRolloutFlags();
    let vlAuthority = { canonical: false, config: null, configRevision: null };
    if (vlFlags.authorityAwareWriters) {
      vlAuthority = await readVerseAuthorityState(verseId);
    }
    const baseBuilderConfig = vlAuthority.canonical
      ? canonicalToCompilerInput(vlAuthority.config)
      : (verse.builder_config || {});
    // A verse view whose builder_config reflects the ACTIVE config source, used
    // for patch classification + merges below (=== `verse` on the legacy lane).
    const effectiveVerse = vlAuthority.canonical
      ? { ...verse, builder_config: baseBuilderConfig }
      : verse;

    // PHASE-8: dry-run support. When the owner panel wants to preview the
    // safety classification of a candidate change before applying, it
    // sends `dryRun: true` (or `?dryRun=1`). The handler classifies the
    // patch and returns the impact summary without persisting anything.
    const dryRun =
      req.body?.dryRun === true
      || String(req.query?.dryRun || "").toLowerCase() === "1"
      || String(req.query?.dryRun || "").toLowerCase() === "true";

    const incomingConfig = { ...(req.body.builder_config || {}) };
    // Media safety: an image field may name only admitted media (released
    // design visuals, this Verse's Resources, bundled assets) — never an
    // unscreened upload or an outside URL (verseConfigMediaGuard.js).
    const imageCheck = await checkVerseConfigImages({ verseId, incoming: incomingConfig, current: baseBuilderConfig });
    if (!imageCheck.ok) {
      return res.status(400).json({
        code: "external_media_unverified",
        error: "That image can't be used here. Upload it from the Verse design settings instead.",
        field: imageCheck.path || null,
        traceId,
      });
    }
    if (Object.prototype.hasOwnProperty.call(incomingConfig, "authorDescription")) {
      if (typeof incomingConfig.authorDescription !== "string") {
        return sendError(res, traceId, 400, "Author description must be text");
      }
      incomingConfig.authorDescription = incomingConfig.authorDescription.trim();
      if (incomingConfig.authorDescription.length > 280) {
        return sendError(res, traceId, 400, "Author description must be 280 characters or fewer");
      }
    }

    // D-023: the canonical compatibility envelope (builderSurface) is IMMUTABLE.
    // For a canonical Verse the owner PATCH may carry ONLY allowlisted structured
    // commands — never the surface/whole document, recipe identity, the compiled
    // projection, or any hash. Unknown/forbidden keys are rejected HERE, before
    // any merge, so an arbitrary legacy builder key can never enter canonical
    // config. The legacy lane (flag off / non-canonical) is unchanged.
    // Gate E: which incoming keys carry a relational twin (slug/privacy) that must
    // be mirrored onto verses.slug/visibility atomically with the canonical write.
    let ownerPatchRelationalTwins = [];
    if (vlAuthority.canonical) {
      const patchCheck = validateOwnerBuilderPatch(incomingConfig);
      if (!patchCheck.ok) {
        return sendConfigCoreError(
          res,
          traceId,
          new ConfigCoreError(patchCheck.code, patchCheck.message, {
            httpStatus: 400,
            detail: { forbiddenKeys: patchCheck.forbiddenKeys, unknownKeys: patchCheck.unknownKeys },
          }),
        );
      }
      ownerPatchRelationalTwins = patchCheck.relationalTwins || [];
    }

    const governancePatchResult = normalizeIncomingGovernancePatch(req.body?.governance);
    if (governancePatchResult.error) {
      return res.status(400).json({
        error: governancePatchResult.error,
        ...(governancePatchResult.rejected ? { rejectedRoles: governancePatchResult.rejected } : {}),
        traceId,
      });
    }

    // PHASE 10B-A2 Task 4 — accept owner behavior patches. Shape:
    //   req.body.behaviors = { 'feed.sort': { defaultSort: 'latest' }, ... }
    // Each key must match an entry in CONTROL_REGISTRY whose pathRoot
    // is "manifest.behaviors" and whose role is OWNER + CONTROL.
    // Unknown ids are refused by the classifier; valid ids fold into
    // `mergedConfig.behaviorOverrides` and the compiler emits the merged
    // policy on every recompile.
    const incomingBehaviors = req.body?.behaviors;
    const behaviorsPatchProvided =
      incomingBehaviors && typeof incomingBehaviors === "object" && !Array.isArray(incomingBehaviors);

    // PHASE-8: classify the patch through the control taxonomy + mutation
    // safety model BEFORE doing any work. The classification is returned
    // on every response (apply or dry-run) so the UI can surface impact
    // chips, member-warn lines, and confirmation states honestly.
    const impact = classifyAdminConfigPatch({
      currentVerse: effectiveVerse,
      builderConfigPatch: incomingConfig,
      governancePatch: governancePatchResult.provided ? governancePatchResult.governance : null,
      behaviorsPatch: behaviorsPatchProvided ? incomingBehaviors : null,
    });

    if (shouldBlockPatch(impact.summary)) {
      return res.status(400).json({
        error: "Patch contains a locked control",
        code: "CONTROL_LOCKED",
        impact,
        traceId,
      });
    }

    // If slug is changing, check uniqueness
    if (incomingConfig.slug && incomingConfig.slug !== baseBuilderConfig?.slug) {
      const slugCheck = await verseModel.fetchVerseBySlug(incomingConfig.slug);
      if (slugCheck && slugCheck.verse_id !== verseId) {
        return res.status(409).json({ error: "Slug already taken", code: "SLUG_TAKEN", impact, traceId });
      }
    }

    // Merge config onto the active base (canonical builderSurface when the
    // Verse is canonical + flag on; verses.builder_config otherwise).
    const mergedConfig = { ...baseBuilderConfig, ...incomingConfig };

    // PHASE 10B-A2 Task 4 — fold behavior overrides into the persisted
    // builder_config. The compiler reads `builder_config.behaviorOverrides`
    // on every recompile and merges it on top of archetype defaults.
    if (behaviorsPatchProvided) {
      const existingOverrides =
        (baseBuilderConfig && baseBuilderConfig.behaviorOverrides && typeof baseBuilderConfig.behaviorOverrides === "object")
          ? baseBuilderConfig.behaviorOverrides
          : {};
      const nextOverrides = { ...existingOverrides };
      for (const [behaviorId, patchVal] of Object.entries(incomingBehaviors)) {
        if (!patchVal || typeof patchVal !== "object" || Array.isArray(patchVal)) continue;
        // Allow `null` — handled above by isPlainObject; here it means
        // "owner sent {} -> reset to archetype default" if the field map
        // is empty. Empty maps are preserved as-is so the compiler still
        // sees the override entry and falls back inside its own merge.
        const incoming = patchVal.policy && typeof patchVal.policy === "object" ? patchVal.policy : patchVal;
        nextOverrides[behaviorId] = { ...(existingOverrides[behaviorId] || {}), ...incoming };
      }
      mergedConfig.behaviorOverrides = nextOverrides;
    }

    const nextGovernance = governancePatchResult.provided
      ? mergeVerseGovernance(verse.governance, governancePatchResult.governance)
      : normalizeVerseGovernance(verse.governance);

    const moderationFields = [];
    for (const field of ["name", "tagline", "description", "slug", "authorDescription"]) {
      if (Object.prototype.hasOwnProperty.call(incomingConfig, field)) {
        moderationFields.push(field);
      }
    }
    if (incomingConfig.showcase && typeof incomingConfig.showcase === "object") {
      for (const field of ["title", "description"]) {
        if (Object.prototype.hasOwnProperty.call(incomingConfig.showcase, field)) {
          moderationFields.push(`showcase.${field}`);
        }
      }
    }
    // Reader archive identity is public text like the Showcase wall's: the
    // archive display name and (VERSE-B6 L8) the archive's own description.
    if (incomingConfig.reader && typeof incomingConfig.reader === "object") {
      for (const field of ["displayName", "description"]) {
        if (Object.prototype.hasOwnProperty.call(incomingConfig.reader, field)) {
          moderationFields.push(`reader.${field}`);
        }
      }
    }

    if (moderationFields.length > 0) {
      const failingField = await findFailingVerseIdentityField({
        ownerUserId: userId,
        verseId,
        verseType: verse.template_key,
        builderConfig: mergedConfig,
        fields: moderationFields,
      });
      if (failingField) {
        return sendModerationFailure(res, traceId, failingField);
      }
    }

    // Recipe-identity guard. Changing variant/starter after publish is
    // not a safe in-place recompile — it would change which starter
    // chatrooms/channels were "supposed" to exist and create permanent
    // drift between the recipe instance and the live tables. We block it
    // here unless the owner explicitly opts into a migration path (not
    // yet implemented). archetype/recipe changes are blocked outright
    // because they would invalidate every live recipe-owned row.
    const activeRecipeInstance = await getActiveRecipeInstanceForVerse(verseId).catch(() => null);
    if (activeRecipeInstance) {
      const recipeIdentityChange = detectRecipeIdentityChange({
        currentInstance: activeRecipeInstance,
        nextBuilderConfig: mergedConfig,
      });
      if (recipeIdentityChange.blocked) {
        return res.status(409).json({
          error: recipeIdentityChange.reason,
          code:  recipeIdentityChange.code,
          details: recipeIdentityChange.details,
          traceId,
        });
      }
    }

    // Compile & validate
    let compiled_payload;
    try {
      // PHASE-10B: this is an update of an existing verse, so the numeric
      // verse_id is known and threaded into the compiler so the recompiled
      // payload carries the canonical dispatch identity (not the slug).
      compiled_payload = compileAndValidate(verse.template_key, mergedConfig, {
        verseId,
      });
    } catch (compileErr) {
      return res.status(400).json({
        error: compileErr.message,
        code: compileErr.code || "COMPILE_ERROR",
        details: compileErr.details || [],
        impact,
        traceId,
      });
    }

    // PHASE-8: dry-run path returns the would-be next state without
    // persisting. The compiled_payload is computed but discarded; the
    // owner panel uses this to render a preview of the upcoming manifest
    // and to show the impact summary before the owner confirms.
    if (dryRun) {
      return res.json({
        message: "Dry-run classification",
        dryRun: true,
        impact,
        preview: {
          builder_config: mergedConfig,
          compiled_payload,
          governance: nextGovernance,
          payload_version_next: (verse.payload_version || 1) + 1,
        },
        traceId,
      });
    }

    // Patch. Canonical verses (flag ON) persist through Config Core — the
    // mutation RPC writes verse_configs (config + effective_hash) AND stamps
    // verses.compiled_payload + payload_version co-transactionally; the frozen
    // builder_config is never touched. Legacy verses keep the raw write path.
    const nextPayloadVersion = (verse.payload_version || 1) + 1;
    let updated;
    if (vlAuthority.canonical) {
      // This payload is about to be stamped onto a canonical Verse, whose
      // `builder_config` stays frozen — declare that the payload's own surface
      // is the one readers should believe.
      markPayloadSurfaceAuthority(compiled_payload);
      const builderState = await configCoreModel.readVerseBuilderState(verseId).catch(() => null);
      let mutationBuild;
      try {
        mutationBuild = buildCanonicalAdminMutation({
          mergedSurface: mergedConfig,
          recipeInstance: builderState?.recipeInstance || null,
          manifest: builderState?.manifest || null,
          changedKeys: Object.keys(incomingConfig || {}),
          behaviorsProvided: behaviorsPatchProvided,
        });
      } catch (buildErr) {
        const code = buildErr && buildErr.code === "unsupported_builder_value" ? "unsupported_builder_value"
          : buildErr && buildErr.code === "identity_conflict" ? "invalid_recipe_identity"
          : "invalid_config";
        return sendConfigCoreError(res, traceId, new ConfigCoreError(code, buildErr?.message));
      }
      // One idempotency key per user intent. Old clients omit it; we derive a
      // per-request key (traceId) so a normal apply is never falsely replayed —
      // the documented limit is that an automatic transport retry (new traceId)
      // may create a second, benign revision with the identical config.
      const idempotencyKey = (req.body && typeof req.body.idempotencyKey === "string" && req.body.idempotencyKey.trim())
        ? req.body.idempotencyKey.trim()
        : `w1:${verseId}:${traceId}`;
      // Gate E relational-twin: when the owner patch changed slug or privacy,
      // mirror them onto verses.slug/visibility ATOMICALLY inside the mutation
      // wrapper (else canonical routing/access columns diverge from the config).
      // Server-derived from the merged surface; passed only for the changed twins.
      const relationalSlug = ownerPatchRelationalTwins.includes("slug")
        ? (typeof mergedConfig.slug === "string" ? mergedConfig.slug : null)
        : null;
      const relationalVisibility = ownerPatchRelationalTwins.includes("privacy")
        ? (typeof mergedConfig.privacy === "string" ? mergedConfig.privacy : null)
        : null;
      try {
        const mutationResult = await configCoreService.applyMutation({
          verseId,
          actorUserId: userId,
          expectedRevision: vlAuthority.configRevision,
          mutationClass: mutationBuild.mutationClass,
          sideEffectClass: mutationBuild.sideEffectClass,
          patch: mutationBuild.patch,
          afterConfig: mutationBuild.afterConfig,
          touchedPaths: mutationBuild.touchedPaths,
          idempotencyKey,
          compiledPayload: compiled_payload,
          payloadVersion: nextPayloadVersion,
          relationalSlug,
          relationalVisibility,
          events: [{ eventType: "config.applied", subjectType: "verse", subjectId: String(verseId), privacyClass: "internal", payload: {} }],
        });
        // Best-effort Realtime stale-signal (gated; never blocks the response).
        if (vlFlags.realtimeInvalidationEnabled) {
          broadcastVerseConfigInvalidation({ verseId, configRevision: mutationResult.revision, effectiveHash: mutationResult.effectiveHash, eventType: "config.applied" }).catch(() => {});
        }
      } catch (mutErr) {
        return sendConfigCoreError(res, traceId, mutErr);
      }
      // Governance lives on verses.governance (a separate column, NOT
      // builder_config and NOT guarded) — persist it out of band when provided.
      if (governancePatchResult.provided) {
        await verseModel.patchVerseAdminConfig(verseId, { governance: nextGovernance })
          .catch((govErr) => logger.warn({ err: govErr, verseId, where: "updateVerseAdminConfig.canonical.governance" }));
      }
      // Re-read for a response row identical in shape to the legacy path.
      updated = await verseModel.fetchVerseById(verseId);
      if (!updated) {
        updated = { ...verse, builder_config: baseBuilderConfig, compiled_payload, payload_version: nextPayloadVersion, slug: mergedConfig.slug, visibility: mergedConfig.privacy || verse.visibility, governance: governancePatchResult.provided ? nextGovernance : verse.governance };
      }
    } else {
      updated = await verseModel.patchVerseAdminConfig(verseId, {
        builder_config: mergedConfig,
        compiled_payload,
        slug: mergedConfig.slug,
        visibility: mergedConfig.privacy || verse.visibility,
        payload_version: nextPayloadVersion,
        ...(governancePatchResult.provided ? { governance: nextGovernance } : {}),
      });
    }

    if (governancePatchResult.provided) {
      invalidateVerseInternalModerationCache(verseId);
    }

    // Recipe-recompile audit + drift recheck. The recompile cannot change
    // recipe identity (guarded above) so the live recipe instance is still
    // the active one; we record one audit event and re-compute drift
    // against the new manifest snapshot.
    if (activeRecipeInstance) {
      const refreshedRooms = await supabase
        .from("verse_chat_rooms")
        .select("id, recipe_origin_key, recipe_origin_kind")
        .eq("verse_id", verseId)
        .eq("status", "active")
        .then((r) => r.data || [])
        .catch(() => []);
      const refreshedChannels = await supabase
        .from("verse_chat_channels")
        .select("id, recipe_origin_key, recipe_origin_kind")
        .eq("verse_id", verseId)
        .eq("status", "active")
        .then((r) => r.data || [])
        .catch(() => []);
      const nextDrift = computeDriftSummary({
        compiledPayload: compiled_payload,
        liveRooms: refreshedRooms,
        liveChannels: refreshedChannels,
        storedRecipeHash: activeRecipeInstance.compiled_recipe_hash || null,
      });
      patchRecipeInstanceDriftState(activeRecipeInstance.id, nextDrift).catch(() => {});
      recordRecipeAuditEvent({
        verseId,
        actorUserId: userId,
        actionType:  RECIPE_AUDIT_ACTIONS.RECIPE_INSTANCE_MIGRATED,
        summary:     "Recipe recompile applied — live rooms/channels preserved",
        afterState:  {
          recipe_instance_id: activeRecipeInstance.id,
          drift: nextDrift,
        },
        metadata: { recipe_instance_id: activeRecipeInstance.id },
        traceId,
      }).catch(() => {});
    }

    // PHASE 11A Task 2 — durable owner audit. Apply path only; dry-run
    // returned earlier without writing. Captures the before/after surface
    // the owner can actually mutate (builder_config, governance) plus the
    // safety-classifier impact summary.
    recordOwnerAuditEvent({
      verseId,
      actorUserId: userId,
      actionType: OWNER_AUDIT_ACTIONS.CONFIG_PATCHED,
      targetType: "verse",
      targetId: String(verseId),
      summary: buildConfigPatchSummary({
        incomingConfig,
        governanceProvided: governancePatchResult.provided,
        behaviorsProvided: behaviorsPatchProvided,
      }),
      beforeState: {
        // baseBuilderConfig is the ACTIVE prior surface (canonical builderSurface
        // when canonical + flag on; verses.builder_config otherwise).
        builder_config: baseBuilderConfig || null,
        governance:     verse.governance || null,
        slug:           verse.slug || null,
        visibility:     verse.visibility || null,
        payload_version: verse.payload_version || 1,
      },
      afterState: {
        // mergedConfig is the new effective surface for BOTH lanes (for canonical
        // the frozen updated.builder_config would be stale, so prefer mergedConfig).
        builder_config:  mergedConfig,
        governance:      governancePatchResult.provided ? nextGovernance : (updated.governance || verse.governance),
        slug:            updated.slug || mergedConfig.slug,
        visibility:      updated.visibility,
        payload_version: updated.payload_version,
      },
      impact,
      metadata: {
        behaviorsPatchProvided,
        governancePatchProvided: governancePatchResult.provided,
      },
      traceId,
    }).catch((auditErr) => {
      logError({ traceId, where: "updateVerseAdminConfig.audit", req, err: auditErr });
    });

    return res.json({
      message: "Verse updated",
      verse: {
        ...updated,
        name: compiled_payload.name,
        routes: compiled_payload.routes,
        governance: normalizeVerseGovernance(updated.governance),
      },
      impact,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "updateVerseAdminConfig", req, err });
    return sendError(res, traceId, 500, "Failed to update verse config");
  }
}

// PHASE 11A Task 2 — short summary string for owner audit rows. Kept
// terse so it fits the audit table summary column without drowning the
// actual before/after JSON.
function buildConfigPatchSummary({ incomingConfig, governanceProvided, behaviorsProvided }) {
  const parts = [];
  const fields = incomingConfig && typeof incomingConfig === "object" ? Object.keys(incomingConfig) : [];
  if (fields.length > 0) {
    parts.push(`config:[${fields.slice(0, 6).join(",")}${fields.length > 6 ? "…" : ""}]`);
  }
  if (governanceProvided) parts.push("governance");
  if (behaviorsProvided)  parts.push("behaviors");
  return parts.length ? `Owner config patch — ${parts.join(" + ")}` : "Owner config patch";
}

// PHASE-8: GET /verses/:id/admin/overview
// Owner-only. Returns the canonical control-plane snapshot the owner
// control room renders. Reads through verseModel + the live manifest
// + governance + the control taxonomy + the Rora assistance posture
// model. Owner authorization is enforced by requireVerseOwner inside
// buildOwnerControlOverview, which throws ControlPlaneAuthError on
// failure.
export async function getVerseControlOverview(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId  = req.user?.id;
    const verseId = Number(req.params.id);
    const overview = await buildOwnerControlOverview({ verseId, userId });
    return res.json({ ...overview, traceId });
  } catch (err) {
    if (err instanceof ControlPlaneAuthError) {
      return res.status(err.status).json({ error: err.message, code: err.code, traceId });
    }
    logError({ traceId, where: "getVerseControlOverview", req, err });
    return sendError(res, traceId, 500, "Failed to load control overview");
  }
}

// Command Panel V2, Phase 4 — bounded owner/control activity only. The old
// overview endpoint also computes legacy analytics, which makes it the wrong
// read boundary for the rebuilt Insights section. This endpoint exposes the
// existing durable audit stream without changing its service contract.
export async function getVerseOwnerAudit(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    const verseId = Number(req.params.id);
    await requireVerseOwner({ verseId, userId });
    // PS-FUNC-WEB-487 (android #2216): `kind=post_outcomes` lists only the Verse Logs post outcomes (contract
    // verse-post-outcome-log-2026-11-08.2); `cursor` pages on the keyset the previous answer's nextCursor gave.
    const kind = req.query.kind == null || req.query.kind === "" ? "all" : String(req.query.kind);
    if (!["all", "post_outcomes"].includes(kind)) {
      return res.status(400).json({ error: "Unknown log kind", code: "invalid_audit_kind", traceId });
    }
    const cursor = req.query.cursor == null || req.query.cursor === "" ? null : String(req.query.cursor);
    if (cursor && !decodeOwnerAuditCursor(cursor)) {
      return res.status(400).json({ error: "Invalid cursor", code: "invalid_audit_cursor", traceId });
    }
    const audit = await listOwnerAuditEvents({
      verseId,
      limit: Math.min(Math.max(Number(req.query.limit) || 25, 1), 100),
      offset: Math.max(Number(req.query.offset) || 0, 0),
      cursor,
      actionTypes: kind === "post_outcomes" ? VERSE_POST_OUTCOME_ACTION_TYPES : null,
    });
    return res.json({ audit, traceId });
  } catch (err) {
    if (err instanceof ControlPlaneAuthError) {
      return res.status(err.status).json({ error: err.message, code: err.code, traceId });
    }
    logError({ traceId, where: "getVerseOwnerAudit", req, err });
    return sendError(res, traceId, 500, "Failed to load owner activity");
  }
}

// 4D — POST /verses/:id/invites
// Verse System V2 — accepts optional `recipient_user_id`. When provided, the
// server emits a directed `verse_invite_received` inbox event to that user so
// the invite is actionable from Inbox. Token-based sharing (the default) is
// unchanged: a shareable canonical invite_url is always returned.
// ── Invite access: ONE gate for mint, list and revoke ───────────────────────
//
// The three invite routes each carried their own `owner_user_id !== userId`
// test. That is the shape Phase 1 exists to remove: a literal ownership check
// is an authority the panel cannot see and a custom role can never be granted.
// All three now resolve the actor and ask `verse.access.manage`, so widening
// who may invite is a change to the CAPABILITY DESCRIPTOR and nowhere else.
//
// While `verse.access.manage` remains `ownerExclusive`, this answers exactly
// what the three hand-written checks answered. The behaviour changes when the
// descriptor does, in one place, for every route at once.
const INVITE_LIMIT_PER_VERSE_PER_HOUR = 10;
const INVITE_LIMIT_PER_ACTOR_PER_HOUR = 5;

async function resolveInviteAuthority({ res, traceId, verseId, userId }) {
  if (!Number.isFinite(verseId) || verseId <= 0) {
    sendError(res, traceId, 400, "Invalid verse id");
    return null;
  }
  const verse = await verseModel.fetchVerseById(verseId);
  if (!verse) {
    sendError(res, traceId, 404, "Verse not found");
    return null;
  }

  const isOwner = Number(verse.owner_user_id) === Number(userId);
  // The owner's actor is built WITHOUT a membership read, the same way
  // `moderationRoutes.resolveAccess` does: canonical ownership is the fact,
  // and a drifted membership row must not cost an owner their own invites.
  const membership = isOwner ? null : await verseModel.fetchActiveMembership(verseId, userId);
  const actor = resolveVerseActor({
    viewerUserId: userId,
    ownerUserId: verse.owner_user_id,
    membership,
    customRoles: verse.governance?.roles ?? null,
  });

  if (!can(actor, VERSE_CAPABILITY.ACCESS_MANAGE)) {
    // One message for "not a member" and "member without the capability".
    // Distinguishing them would tell an outsider whether they hold a seat in a
    // Verse whose membership they cannot otherwise see.
    sendError(res, traceId, 403, "You do not have permission to manage invites for this verse");
    return null;
  }
  return { verse, actor, isOwner };
}

/**
 * What an operator is allowed to SEE about an invite.
 *
 * The token is the credential. An owner already saw it once, at creation, as
 * the link they copied — but a LIST is a different exposure: it puts every
 * live token for a Verse into one payload that lands in browser memory, in a
 * screenshot, and in any log that captures response bodies. So the list
 * carries an id and a short tail for recognition ("which of these is the one I
 * pasted in the group chat"), and revoking is keyed on the id.
 */
function shapeInviteForOperator(invite, { now = Date.now() } = {}) {
  const token = String(invite?.token || "");
  const expiresAt = invite?.expires_at || null;
  const maxUses = invite?.max_uses == null ? null : Number(invite.max_uses);
  const useCount = Number(invite?.use_count || 0);

  const revoked = !!invite?.revoked_at;
  const expired = !!expiresAt && new Date(expiresAt).getTime() < now;
  const exhausted = maxUses != null && useCount >= maxUses;

  // Ordered by permanence: a revoked link stays revoked, an expired one cannot
  // come back, and "exhausted" is the only one an owner could undo by raising
  // the cap. Reporting the reversible state over an irreversible one would
  // offer an action that does nothing.
  let status = "active";
  if (revoked) status = "revoked";
  else if (expired) status = "expired";
  else if (exhausted) status = "exhausted";

  return {
    id: invite.id,
    // Never the token. Enough tail to recognise a link you already have.
    token_tail: invite?.token_tail || (token ? token.slice(-6) : null),
    status,
    revocable: status === "active" || status === "exhausted",
    created_by: invite.created_by == null ? null : Number(invite.created_by),
    created_at: invite.created_at || null,
    expires_at: expiresAt,
    max_uses: maxUses,
    use_count: useCount,
  };
}

/**
 * GET /verses/:id/invites — every link this Verse has minted.
 *
 * The surface that made revocation usable. A revoke endpoint has existed since
 * the invite system shipped, and nothing could enumerate what there was to
 * revoke — so an owner who had shared a link and wanted it dead had to still
 * possess the link.
 */
export async function listVerseInvites(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const authority = await resolveInviteAuthority({ res, traceId, verseId, userId });
    if (!authority) return undefined;

    const rows = await verseModel.listVerseInvites(verseId);
    const now = Date.now();
    const invites = rows.map((row) => shapeInviteForOperator(row, { now }));

    // Who minted each link. Reading it from the canonical account tables keeps
    // the list honest once more than the owner can create one — "who invited
    // this person" is the question a co-owner actually asks.
    const creatorIds = [...new Set(invites.map((row) => row.created_by).filter((id) => Number.isFinite(id)))];
    let creators = new Map();
    if (creatorIds.length > 0) {
      try {
        const { getUsersByIds } = await import("../roraArch/models/verseHubModel.js");
        const users = await getUsersByIds(creatorIds);
        creators = new Map((users || []).map((u) => [Number(u.id), u]));
      } catch (creatorErr) {
        logger.warn(
          { err: creatorErr, verseId, context: "listVerseInvites.creators" },
          "Invite creator lookup failed; list falls back to ids"
        );
      }
    }

    return res.json({
      invites: invites.map((row) => {
        const creator = creators.get(row.created_by) || null;
        return {
          ...row,
          created_by_name: creator ? (creator.name || creator.username || null) : null,
          created_by_username: creator?.username || null,
        };
      }),
      active_count: invites.filter((row) => row.status === "active").length,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "listVerseInvites", req, err });
    return sendError(res, traceId, 500, "Failed to list invites");
  }
}

/**
 * DELETE /verses/:id/invites/id/:inviteId — revoke by id.
 *
 * The token-keyed revoke below stays: it is what someone holding a link uses.
 * This one exists so the LIST can revoke without the list having to carry
 * tokens — see `shapeInviteForOperator`.
 */
export async function revokeVerseInviteById(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const authority = await resolveInviteAuthority({ res, traceId, verseId, userId });
    if (!authority) return undefined;

    const invite = await verseModel.fetchInviteById(req.params.inviteId);
    // The verse check is not redundant with the authority check: without it, an
    // id from another Verse would be revoked by whoever can manage THIS one.
    if (!invite || Number(invite.verse_id) !== verseId) {
      return sendError(res, traceId, 404, "Invite not found");
    }
    if (invite.revoked_at) {
      return res.json({ message: "Invite already revoked", revoked: true, id: invite.id, traceId });
    }

    await verseModel.revokeInvite(invite.id);
    return res.json({ message: "Invite revoked", revoked: true, id: invite.id, traceId });
  } catch (err) {
    logError({ traceId, where: "revokeVerseInviteById", req, err });
    return sendError(res, traceId, 500, "Failed to revoke invite");
  }
}

export async function createVerseInvite(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const authority = await resolveInviteAuthority({ res, traceId, verseId, userId });
    if (!authority) return undefined;
    const { verse } = authority;

    // TWO ceilings, because they answer different questions. The per-Verse one
    // bounds how fast a Verse can be opened up at all; the per-ACTOR one stops
    // any single inviter from spending that budget and locking everyone else
    // out — which the per-Verse limit alone would have allowed the moment more
    // than one person could mint.
    const [recentCount, actorCount] = await Promise.all([
      verseModel.countRecentInvites(verseId),
      verseModel.countRecentInvitesByActor(verseId, userId),
    ]);
    if (actorCount >= INVITE_LIMIT_PER_ACTOR_PER_HOUR) {
      return res.status(429).json({
        error: "You have created too many invites for this verse recently. Try again later.",
        code: "INVITE_RATE_LIMIT_ACTOR",
        traceId,
      });
    }
    if (recentCount >= INVITE_LIMIT_PER_VERSE_PER_HOUR) {
      return res.status(429).json({
        error: "Too many invites created recently. Try again later.",
        code: "INVITE_RATE_LIMIT",
        traceId,
      });
    }

    // Generate token. The row stores its hash and tail, never the token; the
    // create response below is the only place the raw value is ever returned.
    // 2.2.19k S7 (E2): 10 characters [A-Za-z0-9] (about 59.5 bits), so the short link stays short. Tokens minted
    // before keep working: lookup is by hash, whatever the length.
    const token = generateShortInviteToken();

    // Expiry
    const days = Math.min(Math.max(req.body?.expires_in_days || 7, 1), 30);
    const expires_at = new Date(Date.now() + days * 86400000).toISOString();

    const rawRecipient = req.body?.recipient_user_id;
    const recipientUserId = rawRecipient != null && Number.isFinite(Number(rawRecipient))
      ? Number(rawRecipient)
      : null;

    if (recipientUserId) await assertContactUsers(userId, [recipientUserId]);
    const invite = await verseModel.insertVerseInvite({
      verse_id: verseId,
      created_by: userId,
      ...inviteTokenColumns(token),
      expires_at,
      max_uses: req.body?.max_uses || null,
      use_count: 0,
    });

    // CANONICAL_INVITE_URL: frontend must use this value directly.
    // Do not reconstruct from window.location.origin.
    //
    // This read `process.env.FRONTEND_URL` alone, while the share system that
    // builds every other outward link reads a four-variable chain. An
    // environment setting `PUBLIC_SITE_URL` and not `FRONTEND_URL` therefore
    // produced absolute share links and a RELATIVE invite — `/join/<token>`,
    // which routes correctly and is useless the moment anyone pastes it
    // anywhere. Both now resolve through the same helper, which falls back to
    // the request's own origin rather than emitting a path.
    const join_url = absoluteLink(linkOriginForRequest(req), `/join/${token}`);
    // 2.2.19k S7 (E2, contract S7 "Links the server returns"): the short link once the owner's hosts answer.
    // An invite-only Verse's link carries the token; a public Verse's is its address. The long /join link stays
    // valid and is returned as join_url.
    const shortLive = await shortLinksLive();
    const tokenUrl = (shortLive && inviteShortUrl(token, verse.slug)) || join_url;
    // Only a public Verse has an address link (owner: share ONLY a public Verse); every other invite carries its token.
    const invite_url = !verseOffersShare(verse) ? tokenUrl : ((shortLive && verseShortUrl(verse.slug)) || join_url);

    // Inbox-native directed invite (Phase C2). Only runs when the caller
    // passed a specific recipient_user_id. Failures are logged but do not
    // abort invite creation — the token is still valid as a shareable link.
    let inboxEmitted = false;
    if (recipientUserId && recipientUserId !== userId) {
      try {
        const existingMembership = await verseModel.fetchActiveMembership(verseId, recipientUserId);
        if (!existingMembership) {
          const inboxMod = await import("../roraArch/services/inboxService.js");
          const inviter = req.user || {};
          const verseName = verseDisplayName(verse);
          const verseTagline = verse.builder_config?.tagline || null;
          const emitted = await inboxMod.emitVerseInviteReceived({
            inviterId: userId,
            inviterUsername: inviter.username || null,
            inviterPfp: inviter.pfp || null,
            inviterDisplayName: inviter.display_name || inviter.username || null,
            recipientId: recipientUserId,
            verseId,
            verseSlug: verse.slug,
            verseName,
            verseTagline,
            verseTemplateKey: verse.template_key,
            inviteToken: token,
            inviteUrl: tokenUrl,
            expiresAt: expires_at,
          });
          inboxEmitted = !!emitted;
        }
      } catch (inboxErr) {
        logger.warn(
          { err: inboxErr, verseId, recipientUserId, context: "createVerseInvite.inbox" },
          "Failed to emit verse_invite_received inbox event"
        );
      }
    }

    return res.status(201).json({
      // VERSE-B6S2 (android CP04-CONTRACT-01 R2): the row's id and tail, so a
      // client whose answer was lost can find this link in GET /invites (which
      // never carries tokens) and revoke it by id, instead of minting another.
      id: invite?.id ?? null,
      token_tail: invite?.token_tail || null,
      token,
      // CANONICAL_INVITE_URL: frontend must use this value directly.
      // Do not reconstruct from window.location.origin.
      invite_url,
      join_url,
      expires_at,
      max_uses: req.body?.max_uses || null,
      recipient_user_id: recipientUserId,
      inbox_emitted: inboxEmitted,
      traceId,
    });
  } catch (err) {
    if (["blocked_contact", "contact_authority_unavailable", "dm_policy_blocked"].includes(err?.code)) return res.status(err.status || 403).json({error:"Contact is unavailable",code:err.code,reason:err.code === "contact_authority_unavailable" ? "unavailable" : "contact_unavailable",traceId});
    logError({ traceId, where: "createVerseInvite", req, err });
    return sendError(res, traceId, 500, "Failed to create invite");
  }
}

// 4E — GET /verses/join/:token (public preview)
export async function resolveVerseInvite(req, res) {
  privatePreviewCache(res);
  const traceId = getTraceId(req, res);
  try {
    const token = req.params.token;
    const invite = await verseModel.fetchInviteByToken(token);
    if (!invite) {
      return res.status(404).json({ error: "Invite not found", code: "INVITE_NOT_FOUND", traceId });
    }

    // Validate invite state
    if (invite.revoked_at) {
      return res.status(410).json({ error: "This invite has been revoked", code: "INVITE_REVOKED", traceId });
    }
    if (new Date(invite.expires_at) < new Date()) {
      return res.status(410).json({ error: "This invite has expired", code: "INVITE_EXPIRED", traceId });
    }
    if (invite.max_uses != null && invite.use_count >= invite.max_uses) {
      return res.status(410).json({ error: "This invite has reached its usage limit", code: "INVITE_EXHAUSTED", traceId });
    }

    // Platform containment, class `invite`. The link is not revoked; it leads
    // nowhere while the containment holds and works again when it is lifted.
    //
    // CLOSURE PASS — this now blocks at RESTRICTED too, because an invite is an
    // ADMISSION path and follows JOIN rather than PREVIEW. Phase 5 let a
    // restricted Verse's invite resolve and then had the join refuse, which is
    // the same answer delivered one step later and less clearly.
    if (await refuseIfContained(res, invite.verse_id, {
      blockAt: blockStatesFor(ACCESS_CLASS.INVITE),
    })) return undefined;

    // Load verse preview
    const verse = await verseModel.fetchVerseById(invite.verse_id);
    if (!verse) return sendError(res, traceId, 404, "Verse not found");

    if (verse.status !== 'active' || !inviteAllowsPreview(invite, verse, req.user?.id))
      return sendError(res, traceId, 404, "Invite not found");
    return res.json({
      verse: invitationPreview(verse).verse,
      invite: {
        expires_at: invite.expires_at,
        max_uses: invite.max_uses,
        uses_remaining: invite.max_uses ? invite.max_uses - invite.use_count : null,
      },
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "resolveVerseInvite", req, err });
    return sendError(res, traceId, 500, "Failed to resolve invite");
  }
}

// 4F — POST /verses/join/:token (accept invite)
export async function acceptVerseInvite(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const user = req.user;
    const userId = user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const token = req.params.token;
    const invite = await verseModel.fetchInviteByToken(token);
    if (!invite) {
      return res.status(404).json({ error: "Invite not found", code: "INVITE_NOT_FOUND", traceId });
    }

    // Validate invite state (fresh check)
    if (invite.revoked_at) {
      return res.status(410).json({ error: "This invite has been revoked", code: "INVITE_REVOKED", traceId });
    }
    if (new Date(invite.expires_at) < new Date()) {
      return res.status(410).json({ error: "This invite has expired", code: "INVITE_EXPIRED", traceId });
    }
    if (invite.max_uses != null && invite.use_count >= invite.max_uses) {
      return res.status(410).json({ error: "This invite has reached its usage limit", code: "INVITE_EXHAUSTED", traceId });
    }

    // Load verse
    const verse = await verseModel.fetchVerseById(invite.verse_id);
    if (!verse) return sendError(res, traceId, 404, "Verse not found");

    if (verse.status !== 'active' || !inviteAllowsPreview(invite, verse, userId))
      return sendError(res, traceId, 404, "Invite not found");

    // PHASE-10B: surface the compiled defaultSurface so the frontend
    // entry-path helper (resolveVerseEntryPath) can route to the verse's
    // declared landing surface instead of a hardcoded /feed.
    const defaultSurface =
      verse.compiled_payload?.manifest?.runtime?.defaultSurface || null;
    const manifest =
      verse.compiled_payload?.manifest && typeof verse.compiled_payload.manifest === "object"
        ? verse.compiled_payload.manifest
        : null;

    // Check existing membership (idempotent)
    const existingMembership = await verseModel.fetchActiveMembership(invite.verse_id, userId);
    if (existingMembership) {
      // Already a member — return success without incrementing invite
      let subaccount = await fetchSubAccountUserForRequest({
        userId,
        verseType: verse.template_key,
        verseId: verse.verse_id,
        modeOverride: "self-verse",
      });
      if (!subaccount?.id) {
        await subAccCreation(user, verse.template_key, verse.verse_id, existingMembership.role || "member");
        subaccount = await fetchSubAccountUserForRequest({
          userId,
          verseType: verse.template_key,
          verseId: verse.verse_id,
          modeOverride: "self-verse",
        });
      }
      if (!subaccount?.id) {
        return sendError(res, traceId, 500, "Membership exists but verse identity is unavailable");
      }
      return res.json({
        message: "Joined successfully",
        verse: {
          verse_id: verse.verse_id,
          slug: verse.slug,
          name: verse.compiled_payload?.name || null,
          template_key: verse.template_key,
          visibility: verse.visibility,
          routes: verse.compiled_payload?.routes || {},
          manifest,
          defaultSurface,
        },
        subAcc: subaccount,
        membership: {
          role: existingMembership.role || "member",
          joined_at: existingMembership.joined_at || new Date().toISOString(),
        },
        // REFINEMENT List 01 S5: the caller was a member before this request (additive; the join toast reads it).
        alreadyMember: true,
        traceId,
      });
    }

    const recentJoinCount = await verseModel.countRecentMembershipJoins(userId);
    if (recentJoinCount >= 20) {
      return res.status(429).json({
        error: "Too many join attempts. Please try again later.",
        code: "JOIN_RATE_LIMIT",
        traceId,
      });
    }

    // Atomic increment with guard
    const rowsUpdated = await verseModel.incrementInviteUseCount(invite.id, invite.max_uses);
    if (rowsUpdated === 0) {
      return res.status(410).json({ error: "This invite has reached its usage limit", code: "INVITE_EXHAUSTED", traceId });
    }

    // Create subaccount + membership. The identity layer owns the
    // instance-native `(user_id, verse_id)` coordinate and writes the
    // membership with the resolved subaccount_id.
    await subAccCreation(user, verse.template_key, verse.verse_id, "member");

    // Load subaccount
    const subaccount = await fetchSubAccountUserForRequest({
      userId,
      verseType: verse.template_key,
      verseId: verse.verse_id,
      modeOverride: "self-verse",
    });
    if (!subaccount?.id) {
      return sendError(res, traceId, 500, "Verse identity is unavailable after invite accept");
    }

    // PHASE 11A Task 4 — owner audit: new member joined via invite.
    // Only fired on the new-membership branch; the idempotent already-member
    // return above skips this so re-clicking an invite does not flood audit.
    recordOwnerAuditEvent({
      verseId: verse.verse_id,
      actorUserId: userId,
      actorSubaccountId: subaccount?.id ?? subaccount?.subaccount_id ?? null,
      actionType: OWNER_AUDIT_ACTIONS.MEMBER_JOINED,
      targetType: "user",
      targetId: String(userId),
      summary: `User ${user?.username || userId} joined verse via invite`,
      metadata: {
        joinPath: "invite_accept",
        inviteId: invite.id,
        // The audit row keeps the invite id and the tail an owner recognises —
        // never the token, which would be a plaintext copy of a bearer credential.
        inviteTokenTail: invite.token_tail || null,
        templateKey: verse.template_key || null,
      },
      traceId,
    }).catch((auditErr) => {
      logError({ traceId, where: "acceptVerseInvite.audit", req, err: auditErr });
    });

    // Inbox: the Verse owner learns a member arrived, and the person who
    // created the invite learns it landed. Best-effort — a notification must
    // never fail a join that already succeeded.
    import("../roraArch/services/inboxService.js")
      .then(({ notifyVerseJoined }) => notifyVerseJoined({
        verse,
        member: user,
        inviterId: invite.created_by ?? null,
        joinPath: "invite_accept",
      }))
      .catch((notifyErr) => {
        logError({ traceId, where: "acceptVerseInvite.inbox", req, err: notifyErr });
      });

    return res.json({
      message: "Joined successfully",
      verse: {
        verse_id: verse.verse_id,
        slug: verse.slug,
        name: verse.compiled_payload?.name || null,
        template_key: verse.template_key,
        visibility: verse.visibility,
        routes: verse.compiled_payload?.routes || {},
        manifest,
        defaultSurface,
      },
      subAcc: subaccount,
      membership: { role: "member", joined_at: new Date().toISOString() },
      // REFINEMENT List 01 S5: this request created the membership.
      alreadyMember: false,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "acceptVerseInvite", req, err });
    return sendError(res, traceId, 500, "Failed to accept invite");
  }
}

// 4G — DELETE /verses/:id/invites/:token
export async function revokeVerseInvite(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const authority = await resolveInviteAuthority({ res, traceId, verseId, userId });
    if (!authority) return undefined;

    const token = req.params.token;
    const invite = await verseModel.fetchInviteByToken(token);
    if (!invite || invite.verse_id !== verseId) {
      return sendError(res, traceId, 404, "Invite not found");
    }

    // Idempotent — already revoked
    if (invite.revoked_at) {
      return res.json({ message: "Invite already revoked", revoked: true, traceId });
    }

    await verseModel.revokeInvite(invite.id);

    return res.json({
      message: "Invite revoked",
      revoked: true,
      token,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "revokeVerseInvite", req, err });
    return sendError(res, traceId, 500, "Failed to revoke invite");
  }
}

// ──────────────────────────────────────────────────────────────────────────
// Verse System V2 — Phase C6: Browse/Discover search contract
// ──────────────────────────────────────────────────────────────────────────
// Minimal shelf-ready discover endpoint used by the new Browse remodel.
// Inclusion rule: active public/invite-only/unlisted catalog metadata.
// Outreach drafts and containment remain excluded. Membership is never granted.
// Terminal/archived rows are excluded in the model query.
// Supported query params:
//   - q=            : ilike search across name/slug/tagline
//   - template_key= : exact filter on template_key
//   - limit=        : 1..500 (default 30)
// Ranking, trending, categories are intentionally NOT part of this pass.
export async function discoverVerses(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const query       = String(req.query?.q || "").trim().slice(0, 64);
    const templateKey = typeof req.query?.template_key === "string"
      ? req.query.template_key.trim().slice(0, 64)
      : "";
    const limit = Math.max(1, Math.min(Number(req.query?.limit || 30), 500));

    const recipeKey = String(req.query?.recipe_key || "").trim().slice(0, 64) || null;
    const section = String(req.query?.section || "").trim() || null;
    // MAIN-B5 C5-12: one Library shelf, including the new Predefined shelf;
    // C5-2.10 adds the recipe shelves (`recipe:<key>`).
    if (section && !LIBRARY_SHELF_KEYS.includes(section)) {
      return sendError(res, traceId, 400, "Invalid catalog section");
    }
    const offset = Number(req.query?.offset ?? 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return sendError(res, traceId, 400, "Invalid catalog offset");
    const page = await verseModel.fetchDiscoverUserVerses({
      query,
      templateKey: templateKey || null,
      limit, recipeKey, section, offset, returnPage: true,
    });
    // 2.2.19k S4: a card never requests a picture that cannot be served (refused, deleted, unscreened).
    page.verses = await withoutDeadListingVisuals(page.verses);

    const body = {
      ...projectMediaDeep(page),
      query, recipe_key: recipeKey, section,
      template_key: templateKey || null,
      inclusion_rule: "active_all_visibility_modes; excludes_drafts_and_contained",
    };
    // MAIN-B5 C5-2.2: the ETag covers the catalog, not the per-request
    // traceId, so the Library's background refresh gets 304 when unchanged.
    res.set("ETag", contentEtag(body));
    return res.json({ ...body, traceId });
  } catch (err) {
    logError({ traceId, where: "discoverVerses", req, err });
    return sendError(res, traceId, 500, "Failed to discover verses");
  }
}

// ──────────────────────────────────────────────────────────────────────────
// Verse System V2 — Phase B4: Chat V2 room CRUD
// ──────────────────────────────────────────────────────────────────────────
// All handlers below operate on the public.verse_chat_rooms model and
// scope by roomId rather than by the legacy (verse_type, channel_key)
// pair. The legacy chat send/fetch endpoints (sendChatMessage,
// getChatMessages, heartbeatChatPresence) keep working unchanged for
// backwards-compat — see the room_id fall-through in the Phase B1-C
// migration.

// PHASE 11UX Phase 1 — Live runtime contract for Channel Hub. The model
// helper `listVerseRooms` attaches every active `verse_chat_channels` row
// onto its parent room as `room.channels`. Without serializing that field
// out to the wire, the frontend never sees live channel IDs, falls back
// to manifest-baked starter channels (no IDs), `activeChannelId` becomes
// null, and chat fetch/send collapses to room-level routing. Serializing
// `channels` here is what makes channel-scoped messaging real end-to-end.
function _serializeChannel(row) {
  if (!row) return null;
  return {
    id:                  Number(row.id),
    room_id:             Number(row.room_id),
    verse_id:            Number(row.verse_id),
    slug:                row.slug || "",
    name:                row.name || row.slug || "",
    kind:                row.kind || "text",
    topic:               row.topic || "",
    write_policy:        row.write_policy || "members",
    read_policy:         row.read_policy  || "members",
    posting_mode:        row.posting_mode || "free",
    sort_index:          Number(row.sort_index || 0),
    status:              row.status || "active",
    // H12 — `slow_mode_seconds` is NOT serialized.
    //
    // It has no write path anywhere: it is absent from the channel create
    // handler, absent from `patchVerseChannelHandler`'s field map, absent from
    // every schema, and no frontend file reads it. It could only ever be the
    // column default, and this line published it into the Channel Hub runtime
    // contract as though slow mode were a thing the system does. The Channel
    // Hub acceptance matrix already classifies slow mode as HONESTLY_UNAVAILABLE
    // — "no end-to-end enforcement", fixture omitted — so publishing the field
    // contradicted the product's own declaration.
    //
    // This is a REMOVAL, not a deferral: the column stays, and Phase 6 may build
    // the control and the enforcement together. What must not ship in between is
    // a contract that advertises a restriction no write path reads.
    pinned_message_ids:  Array.isArray(row.pinned_message_ids) ? row.pinned_message_ids : [],
    created_by:          row.created_by != null ? Number(row.created_by) : null,
    created_at:          row.created_at || null,
    updated_at:          row.updated_at || null,
  };
}

function _serializeRoom(row) {
  if (!row) return null;
  const channels = Array.isArray(row.channels) ? row.channels : [];
  return {
    id:         Number(row.id),
    verse_id:   Number(row.verse_id),
    name:       row.name,
    topic:      row.topic || "",
    is_private: !!row.is_private,
    sort_index: Number(row.sort_index || 0),
    status:     row.status || "active",
    created_by: row.created_by != null ? Number(row.created_by) : null,
    created_at: row.created_at || null,
    channels:   channels.map(_serializeChannel).filter(Boolean),
  };
}

// Exported for tests under backend-logic/tests/channelHubRuntimeContract.mjs.
export const __test = { _serializeRoom, _serializeChannel, policyAllows, scopeChatChannelKey };

async function _requireVerseOwner({ res, traceId, verseId, userId }) {
  const verse = await verseModel.fetchVerseById(verseId);
  if (!verse) {
    sendError(res, traceId, 404, "Verse not found");
    return null;
  }
  if (Number(verse.owner_user_id) !== Number(userId)) {
    sendError(res, traceId, 403, "Only the verse owner can manage rooms");
    return null;
  }
  return verse;
}

async function _userCanReadVerse({ verseId, userId, includeMetadata = false }) {
  // Owner OR active member. Surfaces `membership` and a derived `role`
  // so callers (e.g. Channel Hub account serializer) can render the
  // viewer's badge state without re-fetching. `includeMetadata` (VERSE-B6S2)
  // is for callers that resolve a custom role; they never serialize the row.
  const verse = await verseModel.fetchVerseById(verseId);
  if (!verse) return { ok: false, code: 404, error: "Verse not found" };
  if (Number(verse.owner_user_id) === Number(userId)) {
    return { ok: true, verse, isOwner: true, role: "owner", membership: null };
  }
  const membership = await verseModel.fetchActiveMembership(verseId, userId, { includeMetadata });
  if (!membership) {
    return { ok: false, code: 403, error: "Not a member of this verse" };
  }
  return { ok: true, verse, isOwner: false, role: membership.role || "member", membership };
}

// GET /verses/:id/rooms
export async function listVerseRoomsHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    if (!Number.isFinite(verseId)) return sendError(res, traceId, 400, "Invalid verse id");

    const access = await _userCanReadVerse({ verseId, userId });
    if (!access.ok) return sendError(res, traceId, access.code, access.error);

    const rooms = await verseModel.listVerseRooms({ verseId, userId });
    return res.json({ rooms: rooms.map(_serializeRoom), capabilities: roomCreationCapabilities(access.verse, userId), traceId });
  } catch (err) {
    logError({ traceId, where: "listVerseRoomsHandler", req, err });
    return sendError(res, traceId, 500, "Failed to list rooms");
  }
}

// POST /verses/:id/rooms
export async function createVerseRoomHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    if (!Number.isFinite(verseId)) return sendError(res, traceId, 400, "Invalid verse id");

    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;

    if (isAestheticVerse(verse)) {
      return res.status(409).json({ ok: false, ...AESTHETIC_ROOM_REFUSAL, traceId });
    }

    const rawName = String(req.body?.name || "").trim().slice(0, 40);
    const topic   = String(req.body?.topic || "").slice(0, 200);
    const isPrivate = req.body?.is_private === true;

    if (!rawName) return sendError(res, traceId, 400, "Missing room name");

    const room = await verseModel.insertVerseRoom({
      verseId,
      name: rawName,
      topic,
      isPrivate,
      createdBy: userId,
      sortIndex: 0,
    });

    // H22 REPAIR — private room creation is TWO writes with no transaction.
    //
    // The room insert used to be followed by the owner-membership insert with
    // no compensation. If the membership insert failed, the request returned
    // 500 and a private room survived that its own creator could not enter:
    // `resolveChannelHubChatAuthority` requires room membership for a private
    // room and reports a non-member coordinate as "unavailable", so the owner
    // got a room they could neither use nor see well enough to delete.
    //
    // THE POLICY THIS ESTABLISHES, which later phases inherit:
    //
    //   1. Name the PRIMARY write. Here it is the room: it is the object the
    //      user asked for and the one everything else hangs off.
    //   2. A dependent write that fails must COMPENSATE the primary, not be
    //      swallowed. A private room without its owner is not a usable room, so
    //      the compensation is to withdraw it.
    //   3. Compensation is best-effort and its own outcome is REPORTED, never
    //      assumed. If the compensation also fails, the caller is told the
    //      Verse is in a partial state and what to do about it — the one thing
    //      the old code could not say.
    //   4. The audit event is written only for the state that actually holds.
    //
    // Where compensation is genuinely impossible or wrong (moderation's
    // resolve-and-remove, H13, where the report transition is durable and
    // correct on its own) the outcome is `partially_applied` and REPORTED
    // instead. Fail-soft is allowed; fail-silent is not.
    if (isPrivate) {
      try {
        await verseModel.addRoomMember({
          roomId: room.id,
          userId,
          invitedBy: userId,
        });
      } catch (membershipErr) {
        logger.error(
          { err: membershipErr, verseId, roomId: room.id, where: "createVerseRoomHandler.ownerMembership" },
          "private room owner membership failed — compensating",
        );
        let compensated = false;
        try {
          await verseModel.archiveVerseRoom({ roomId: room.id });
          compensated = true;
        } catch (compensationErr) {
          logger.error(
            { err: compensationErr, verseId, roomId: room.id, where: "createVerseRoomHandler.compensate" },
            "private room compensation failed — Verse left in a partial state",
          );
        }
        await recordVerseAuditEvent({
          verseId,
          actorUserId: userId,
          eventType: compensated ? "room.creation_rolled_back" : "room.creation_partial",
          entityType: "verse_room",
          entityId: String(room.id),
          summary: compensated
            ? `Private room creation rolled back: ${rawName}`
            : `Private room creation left partially applied: ${rawName}`,
          metadata: { is_private: true, compensated, reason: "owner_membership_insert_failed" },
        });
        return res.status(compensated ? 500 : 207).json({
          error: compensated
            ? "Couldn't finish creating that private room. Nothing was kept."
            : "The room was created but you were not added to it, and it could not be withdrawn. Archive it from the room list.",
          code: compensated ? "ROOM_CREATE_ROLLED_BACK" : "ROOM_CREATE_PARTIAL",
          partiallyApplied: !compensated,
          applied: compensated ? [] : ["the room row was created"],
          notApplied: compensated
            ? ["the room was withdrawn"]
            : ["you were not added as a member of the private room"],
          roomId: compensated ? null : String(room.id),
          traceId,
        });
      }
    }

    await recordVerseAuditEvent({
      verseId,
      actorUserId: userId,
      eventType: "room.created",
      entityType: "verse_room",
      entityId: String(room.id),
      summary: `Room created: ${rawName}${isPrivate ? " (private)" : ""}`,
      metadata: { is_private: isPrivate, topic: topic || null },
    });
    return res.status(201).json({ room: _serializeRoom(room), traceId });
  } catch (err) {
    if (err?.code === "23505") {
      // Unique constraint: another room in this verse already uses this name.
      return sendError(res, getTraceId(req, res), 409, "A room with that name already exists");
    }
    logError({ traceId, where: "createVerseRoomHandler", req, err });
    return sendError(res, traceId, 500, "Failed to create room");
  }
}

// PATCH /verses/:id/rooms/:roomId
export async function patchVerseRoomHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const roomId  = Number(req.params.roomId);
    if (!Number.isFinite(verseId) || !Number.isFinite(roomId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }

    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;

    const existing = await verseModel.getVerseRoomById({ roomId });
    if (!existing || Number(existing.verse_id) !== verseId) {
      return sendError(res, traceId, 404, "Room not found");
    }

    const patch = {
      roomId,
      name:      typeof req.body?.name === "string"
                   ? req.body.name.trim().slice(0, 40)
                   : undefined,
      topic:     typeof req.body?.topic === "string"
                   ? req.body.topic.slice(0, 200)
                   : undefined,
      sortIndex: Number.isFinite(Number(req.body?.sort_index))
                   ? Number(req.body.sort_index)
                   : undefined,
    };

    const updated = await verseModel.patchVerseRoom(patch);
    await recordVerseAuditEvent({
      verseId,
      actorUserId: userId,
      eventType: "room.updated",
      entityType: "verse_room",
      entityId: String(roomId),
      summary: `Room updated: ${updated?.name || existing?.name || roomId}`,
      metadata: {
        name_changed:  patch.name !== undefined,
        topic_changed: patch.topic !== undefined,
        sort_changed:  patch.sortIndex !== undefined,
      },
    });
    return res.json({ room: _serializeRoom(updated), traceId });
  } catch (err) {
    if (err?.code === "23505") {
      return sendError(res, getTraceId(req, res), 409, "A room with that name already exists");
    }
    logError({ traceId, where: "patchVerseRoomHandler", req, err });
    return sendError(res, traceId, 500, "Failed to update room");
  }
}

// DELETE /verses/:id/rooms/:roomId
export async function deleteVerseRoomHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const roomId  = Number(req.params.roomId);
    if (!Number.isFinite(verseId) || !Number.isFinite(roomId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }

    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;

    const existing = await verseModel.getVerseRoomById({ roomId });
    if (!existing || Number(existing.verse_id) !== verseId) {
      return sendError(res, traceId, 404, "Room not found");
    }

    // Cannot archive the last public room — every verse needs a default.
    if (!existing.is_private) {
      const publicCount = await verseModel.countActivePublicRooms({ verseId });
      if (publicCount <= 1) {
        return sendError(res, traceId, 409, "Cannot delete the last public room");
      }
    }

    const archived = await verseModel.archiveVerseRoom({ roomId });
    await recordVerseAuditEvent({
      verseId,
      actorUserId: userId,
      eventType: "room.archived",
      entityType: "verse_room",
      entityId: String(roomId),
      summary: `Room archived: ${existing?.name || roomId}`,
      metadata: { is_private: existing?.is_private === true },
    });
    return res.json({ room: _serializeRoom(archived), traceId });
  } catch (err) {
    logError({ traceId, where: "deleteVerseRoomHandler", req, err });
    return sendError(res, traceId, 500, "Failed to delete room");
  }
}

// ──────────────────────────────────────────────────────────────────────────
// Verse System V2 — Phase C3: Private room member management
// ──────────────────────────────────────────────────────────────────────────
// These handlers give the owner a real contract for managing private-room
// membership without the frontend having to manufacture user IDs.
//   - GET    /verses/:id/rooms/:roomId/members
//   - DELETE /verses/:id/rooms/:roomId/members/:userId
//   - GET    /verses/:id/rooms/:roomId/eligible-members?q=...
// All three require the caller to be the verse owner. Removing the verse
// owner from a private room is blocked — owners remain visible to their
// own private rooms by design.

// GET /verses/:id/rooms/:roomId/members
export async function listVerseRoomMembersHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const roomId  = Number(req.params.roomId);
    if (!Number.isFinite(verseId) || !Number.isFinite(roomId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }

    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;

    const room = await verseModel.getVerseRoomById({ roomId });
    if (!room || Number(room.verse_id) !== verseId) {
      return sendError(res, traceId, 404, "Room not found");
    }

    // Public rooms have no explicit membership — every verse member can read.
    // Return an empty list rather than 400 so the UI can render "public" state.
    if (!room.is_private) {
      return res.json({ room_id: roomId, is_private: false, members: [], traceId });
    }

    const members = await verseModel.listRoomMembersWithProfiles({ roomId });
    return res.json({
      room_id: roomId,
      is_private: true,
      members,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "listVerseRoomMembersHandler", req, err });
    return sendError(res, traceId, 500, "Failed to list room members");
  }
}

// DELETE /verses/:id/rooms/:roomId/members/:userId
export async function removeVerseRoomMemberHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId      = Number(req.params.id);
    const roomId       = Number(req.params.roomId);
    const targetUserId = Number(req.params.userId);
    if (!Number.isFinite(verseId) || !Number.isFinite(roomId) || !Number.isFinite(targetUserId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }

    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;

    const room = await verseModel.getVerseRoomById({ roomId });
    if (!room || Number(room.verse_id) !== verseId) {
      return sendError(res, traceId, 404, "Room not found");
    }
    if (!room.is_private) {
      return sendError(res, traceId, 400, "Room is public — no membership to remove");
    }

    // Owners cannot remove themselves from their own private rooms.
    if (Number(verse.owner_user_id) === targetUserId) {
      return sendError(res, traceId, 400, "Cannot remove the verse owner from a private room");
    }

    const removed = await verseModel.removeRoomMember({ roomId, userId: targetUserId });
    if (!removed) {
      // Idempotent: if they were not an active member, treat as success.
      return res.json({ removed: false, traceId });
    }
    return res.json({ removed: true, user_id: targetUserId, room_id: roomId, traceId });
  } catch (err) {
    logError({ traceId, where: "removeVerseRoomMemberHandler", req, err });
    return sendError(res, traceId, 500, "Failed to remove room member");
  }
}

// GET /verses/:id/rooms/:roomId/eligible-members?q=...
export async function listEligibleRoomMembersHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const roomId  = Number(req.params.roomId);
    if (!Number.isFinite(verseId) || !Number.isFinite(roomId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }

    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;

    const room = await verseModel.getVerseRoomById({ roomId });
    if (!room || Number(room.verse_id) !== verseId) {
      return sendError(res, traceId, 404, "Room not found");
    }
    if (!room.is_private) {
      return sendError(res, traceId, 400, "Room is public — eligible-members only applies to private rooms");
    }

    const query = String(req.query?.q || "").trim().slice(0, 64);
    const limit = Math.max(1, Math.min(Number(req.query?.limit || 20), 20));

    const eligible = await verseModel.fetchEligibleRoomMembers({
      verseId,
      roomId,
      query,
      limit,
    });

    return res.json({
      room_id: roomId,
      query,
      eligible,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "listEligibleRoomMembersHandler", req, err });
    return sendError(res, traceId, 500, "Failed to list eligible members");
  }
}

// POST /verses/:id/rooms/:roomId/members
export async function addVerseRoomMemberHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const roomId  = Number(req.params.roomId);
    const targetUserId = Number(req.body?.user_id);

    if (!Number.isFinite(verseId) || !Number.isFinite(roomId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }
    if (!Number.isFinite(targetUserId)) {
      return sendError(res, traceId, 400, "Invalid user_id");
    }

    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;

    const room = await verseModel.getVerseRoomById({ roomId });
    if (!room || Number(room.verse_id) !== verseId) {
      return sendError(res, traceId, 404, "Room not found");
    }
    if (!room.is_private) {
      return sendError(res, traceId, 400, "Room is public — no membership needed");
    }

    const member = await verseModel.addRoomMember({
      roomId,
      userId: targetUserId,
      invitedBy: userId,
    });
    return res.status(201).json({
      member: {
        id:         Number(member.id),
        room_id:    Number(member.room_id),
        user_id:    Number(member.user_id),
        invited_by: Number(member.invited_by),
        joined_at:  member.joined_at,
        status:     member.status,
      },
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "addVerseRoomMemberHandler", req, err });
    return sendError(res, traceId, 500, "Failed to add room member");
  }
}

// ─────────────────────────────────────────────────────────────────────────
// PHASE 11UX v2 — Channel Hub recipe completion pass.
// Channel CRUD (POST/PATCH), read marker, and owner setup-task handlers.
// All four endpoints obey the recipe's core contracts:
//   - Reads/writes scoped by (verseId, chatroomId, channelId)
//   - Structured `{ error, reason, code }` failures
//   - Owner-only mutations gated through `_requireVerseOwner`
// ─────────────────────────────────────────────────────────────────────────

export async function createVerseChannelHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const roomId  = Number(req.params.roomId);
    if (!Number.isFinite(verseId) || !Number.isFinite(roomId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }

    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;

    const room = await verseModel.getVerseRoomById({ roomId });
    if (!room || Number(room.verse_id) !== verseId) {
      return sendError(res, traceId, 404, "Room not found");
    }

    const body = req.body || {};
    const slug = String(body.slug || "").trim().toLowerCase().slice(0, 40);
    if (!slug) {
      return res.status(400).json({ error: "Missing slug", code: "CHANNEL_SLUG_REQUIRED", traceId });
    }
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(slug)) {
      return res.status(400).json({ error: "Invalid slug shape", code: "CHANNEL_SLUG_INVALID", traceId });
    }

    // SR-CHANNEL-KIND-01: the kind and the three policies are checked against
    // their vocabularies before any write, as the edit path already checks the
    // policies, and refused by field. Before this an unknown kind was stored
    // as sent, and an unknown policy reached the database as a bare 500.
    // One resolver gives each field's effective value (iMac #977): the value
    // checked is exactly the value inserted, aliases and defaults included.
    const { fields: channelFields, refusal: fieldRefusal } = resolveChannelCreateFields(body);
    if (fieldRefusal) {
      return res.status(400).json({ ...fieldRefusal, code: "CHANNEL_FIELD_INVALID", traceId });
    }
    const existing = await verseModel.getVerseChannelByRoomAndSlug({ roomId, slug });
    if (existing) {
      return res.status(409).json({
        error: "Channel slug already exists in this room",
        code: "CHANNEL_SLUG_TAKEN",
        traceId,
      });
    }

    const channel = await verseModel.insertVerseChannel({
      roomId,
      verseId,
      slug,
      name:        body.name || slug,
      kind:        channelFields.kind,
      topic:       body.topic || null,
      writePolicy: channelFields.write_policy,
      readPolicy:  channelFields.read_policy,
      postingMode: channelFields.posting_mode,
      sortIndex:   Number.isFinite(Number(body.sort_index)) ? Number(body.sort_index) : 0,
      createdBy:   userId,
    });

    // Stamp the new channel with recipe origin metadata so the database
    // can distinguish owner-created channels from starter-seeded ones in
    // the drift summary.
    if (channel?.id) {
      try {
        const activeInstance = await getActiveRecipeInstanceForVerse(verseId);
        if (activeInstance?.id) {
          await stampVerseChatChannelOrigin({
            channelId:        channel.id,
            recipeInstanceId: activeInstance.id,
            originKey:        slug,
            originKind:       RECIPE_ORIGIN_KIND.OWNER_CREATED,
          });
        }
      } catch (stampErr) {
        logger.warn(
          { err: stampErr, channelId: channel.id, context: "createVerseChannelHandler.stamp" },
          "Failed to stamp owner-created channel with recipe origin"
        );
      }
    }

    await recordVerseAuditEvent({
      verseId,
      actorUserId: userId,
      eventType: "channel.created",
      entityType: "verse_chat_channel",
      entityId: String(channel?.id || ""),
      summary: `Channel created: #${slug}`,
      metadata: {
        room_id: roomId,
        slug,
        kind: channel?.kind || "text",
        read_policy: channel?.read_policy,
        write_policy: channel?.write_policy,
      },
    });
    return res.status(201).json({ channel, traceId });
  } catch (err) {
    logError({ traceId, where: "createVerseChannelHandler", req, err });
    return sendError(res, traceId, 500, "Failed to create channel");
  }
}

// The effective value of each channel-create field, resolved ONCE and used by
// both the vocabulary check and the insert. The snake-case key wins over its
// camel-case alias; undefined, null and "" mean "not given" in both places, so
// a missing field takes the default and an empty snake-case key can't hide an
// invalid alias. Any other value is checked as given and refused by field.
const CHANNEL_CREATE_FIELDS = Object.freeze([
  { field: "kind", keys: ["kind"], fallback: "text", allowed: () => verseModel.VERSE_CHANNEL_KINDS },
  { field: "write_policy", keys: ["write_policy", "writePolicy"], fallback: "members", allowed: () => verseModel.VERSE_CHANNEL_POLICY_VALUES.write_policy },
  { field: "read_policy", keys: ["read_policy", "readPolicy"], fallback: "members", allowed: () => verseModel.VERSE_CHANNEL_POLICY_VALUES.read_policy },
  { field: "posting_mode", keys: ["posting_mode", "postingMode"], fallback: "free", allowed: () => verseModel.VERSE_CHANNEL_POLICY_VALUES.posting_mode },
]);

export function resolveChannelCreateFields(body = {}) {
  const fields = {};
  for (const { field, keys, fallback, allowed } of CHANNEL_CREATE_FIELDS) {
    const given = keys.map((key) => body?.[key]).find((value) => value !== undefined && value !== null && value !== "");
    const value = given === undefined ? fallback : String(given);
    const vocabulary = allowed();
    if (!vocabulary.includes(value)) {
      return { fields: null, refusal: { error: `Invalid ${field}: expected one of ${vocabulary.join(", ")}`, field, allowed: [...vocabulary] } };
    }
    fields[field] = value;
  }
  return { fields, refusal: null };
}

export async function patchVerseChannelHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId   = Number(req.params.id);
    const channelId = Number(req.params.channelId);
    if (!Number.isFinite(verseId) || !Number.isFinite(channelId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }

    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;

    const channel = await verseModel.getVerseChannelById({ channelId });
    if (!channel || Number(channel.verse_id) !== verseId) {
      return sendError(res, traceId, 404, "Channel not found");
    }

    const body = req.body || {};
    const patch = {
      name:        body.name,
      topic:       body.topic,
      writePolicy: body.write_policy || body.writePolicy,
      readPolicy:  body.read_policy  || body.readPolicy,
      postingMode: body.posting_mode || body.postingMode,
      sortIndex:   Number.isFinite(Number(body.sort_index)) ? Number(body.sort_index) : undefined,
    };
    // PHASE 7.2 §5.2 — an unrecognised policy value is the CLIENT's mistake and
    // is answered as one, naming the field and the vocabulary. Before this,
    // `"everyone"` reached the database, was refused by the live CHECK, and
    // arrived at the owner as a bare 500 that named nothing.
    let updated;
    try {
      updated = typeof verseModel.patchVerseChannel === "function"
        ? await verseModel.patchVerseChannel({ channelId, ...patch })
        : channel;
    } catch (policyErr) {
      if (policyErr?.code === verseModel.VERSE_CHANNEL_POLICY_INVALID) {
        return sendError(res, traceId, 400,
          `Invalid ${policyErr.field}: expected one of ${(policyErr.allowed || []).join(", ")}`);
      }
      throw policyErr;
    }

    await recordVerseAuditEvent({
      verseId,
      actorUserId: userId,
      eventType: "channel.updated",
      entityType: "verse_chat_channel",
      entityId: String(channelId),
      summary: `Channel updated: #${updated?.slug || channel?.slug || channelId}`,
      metadata: {
        name_changed:        patch.name !== undefined,
        topic_changed:       patch.topic !== undefined,
        write_policy_changed:patch.writePolicy !== undefined,
        read_policy_changed: patch.readPolicy !== undefined,
        posting_mode_changed:patch.postingMode !== undefined,
        sort_changed:        patch.sortIndex !== undefined,
      },
    });
    return res.json({ channel: updated, traceId });
  } catch (err) {
    logError({ traceId, where: "patchVerseChannelHandler", req, err });
    return sendError(res, traceId, 500, "Failed to update channel");
  }
}

export async function markVerseChannelReadHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId   = Number(req.params.id);
    const channelId = Number(req.params.channelId);
    if (!Number.isFinite(verseId) || !Number.isFinite(channelId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }

    try {
      await resolveChannelHubChatAuthority({
        requestVerseId: verseId,
        actorUserId: userId,
        channelId,
        action: "read_marker",
        requireChannel: true,
      });
    } catch (authorityError) {
      const sent = sendChannelHubChatAuthorityError(res, traceId, authorityError);
      if (sent) return sent;
      throw authorityError;
    }

    if (typeof verseModel.upsertVerseChannelRead !== "function") {
      // Helper missing in a degraded build. Surface 501 honestly so the
      // frontend can fall back to a no-op without faking a read marker.
      return res.status(501).json({
        error: "Read-marker write not implemented in this build",
        code:  "READ_MARKER_NOT_AVAILABLE",
        traceId,
      });
    }

    const at = req.body?.last_read_at ? new Date(req.body.last_read_at) : new Date();
    const row = await verseModel.upsertVerseChannelRead({
      channelId,
      userId,
      verseId,
      lastReadAt: at.toISOString(),
    });
    return res.json({ ok: true, read: row, traceId });
  } catch (err) {
    logError({ traceId, where: "markVerseChannelReadHandler", req, err });
    return sendError(res, traceId, 500, "Failed to mark channel read");
  }
}

export async function completeVerseSetupTaskHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const taskKey = String(req.params.taskKey || "").trim().slice(0, 64);
    if (!Number.isFinite(verseId)) return sendError(res, traceId, 400, "Invalid verse id");
    if (!taskKey) return sendError(res, traceId, 400, "Missing task key");

    // PHASE 11UX Phase 4 — Setup checklist is owner-only by product. The
    // UI gates the block behind currentUserRole === 'owner', but the
    // backend must be the authority. Members hitting this endpoint with
    // a spoofed UI get a 403 rather than a phantom completion.
    const verse = await verseModel.fetchVerseById(verseId);
    if (!verse) return sendError(res, traceId, 404, "Verse not found");
    if (Number(verse.owner_user_id) !== Number(userId)) {
      return res.status(403).json({
        error: "Only the verse owner can complete setup tasks",
        code: "NOT_VERSE_OWNER",
        traceId,
      });
    }

    const declaredTasks = Array.isArray(verse.compiled_payload?.manifest?.recipe?.firstRunTasks)
      ? verse.compiled_payload.manifest.recipe.firstRunTasks
      : [];
    const declaredTaskKeys = new Set(
      declaredTasks.map((task) => String(task?.key || "").trim()).filter(Boolean),
    );
    if (!declaredTaskKeys.has(taskKey)) {
      return res.status(400).json({
        error: "Unknown setup task",
        code: "SETUP_TASK_UNKNOWN",
        traceId,
      });
    }

    if (typeof verseModel.upsertVerseSetupTask !== "function") {
      // Idempotent client fallback: 202 Accepted lets the OwnerSetupBlock
      // proceed with its localStorage write in a degraded build. Phase 3
      // ships the helper so the normal path is now 200 persisted:true.
      return res.status(202).json({
        ok: true,
        persisted: false,
        reason: "Setup-task persistence helper not present in this build.",
        traceId,
      });
    }
    const row = await verseModel.upsertVerseSetupTask({ verseId, userId, taskKey });
    await recordVerseAuditEvent({
      verseId,
      actorUserId: userId,
      eventType: "setup_task.completed",
      entityType: "verse_setup_task",
      entityId: taskKey,
      summary: `Setup task completed: ${taskKey}`,
      metadata: {},
    });
    return res.json({ ok: true, persisted: true, task: row, traceId });
  } catch (err) {
    logError({ traceId, where: "completeVerseSetupTaskHandler", req, err });
    return sendError(res, traceId, 500, "Failed to complete setup task");
  }
}

// PHASE 11UX v2 — Suggested-channel accept. Creates a real channel under
// the active room using the suggestion's slug/kind/reason. The recipe's
// SUGGESTED cluster becomes actionable for owners (P0a-8 + gap §8.3).
export async function acceptSuggestedChannelHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    const roomId  = Number(req.params.roomId);
    if (!Number.isFinite(verseId) || !Number.isFinite(roomId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }

    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;

    const room = await verseModel.getVerseRoomById({ roomId });
    if (!room || Number(room.verse_id) !== verseId) {
      return sendError(res, traceId, 404, "Room not found");
    }

    const slug = String(req.body?.slug || "").trim().toLowerCase().slice(0, 40);
    if (!slug || !/^[a-z0-9][a-z0-9_-]*$/.test(slug)) {
      return res.status(400).json({ error: "Invalid suggested slug", code: "CHANNEL_SLUG_INVALID", traceId });
    }

    const existing = await verseModel.getVerseChannelByRoomAndSlug({ roomId, slug });
    if (existing) {
      return res.status(409).json({
        error: "Channel already exists",
        code:  "CHANNEL_SLUG_TAKEN",
        traceId,
        channel: existing,
      });
    }

    const channel = await verseModel.insertVerseChannel({
      roomId,
      verseId,
      slug,
      name:        req.body?.name || slug,
      kind:        req.body?.kind || "text",
      topic:       req.body?.reason || null,
      writePolicy: "members",
      readPolicy:  "members",
      postingMode: "free",
      sortIndex:   999,
      createdBy:   userId,
    });

    let activeInstanceId = null;
    if (channel?.id) {
      try {
        const activeInstance = await getActiveRecipeInstanceForVerse(verseId);
        if (activeInstance?.id) {
          activeInstanceId = activeInstance.id;
          await stampVerseChatChannelOrigin({
            channelId:        channel.id,
            recipeInstanceId: activeInstance.id,
            originKey:        slug,
            originKind:       RECIPE_ORIGIN_KIND.SUGGESTION_ACCEPT,
          });
          recordRecipeAuditEvent({
            verseId,
            actorUserId: userId,
            actionType:  RECIPE_AUDIT_ACTIONS.GENERATED_CHANNEL_ACCEPTED,
            summary:     `Suggested channel accepted: #${slug}`,
            afterState:  {
              recipe_instance_id: activeInstance.id,
              channel_id:         channel.id,
              slug,
            },
            metadata: { recipe_instance_id: activeInstance.id },
            traceId,
          }).catch(() => {});
        }
      } catch (stampErr) {
        logger.warn(
          { err: stampErr, channelId: channel.id, context: "acceptSuggestedChannelHandler.stamp" },
          "Failed to stamp suggestion-accept channel with recipe origin"
        );
      }
    }

    await recordVerseAuditEvent({
      verseId,
      actorUserId: userId,
      eventType: "channel.created",
      entityType: "verse_chat_channel",
      entityId: String(channel?.id || ""),
      summary: `Suggested channel accepted: #${slug}`,
      metadata: { room_id: roomId, slug, from_suggestion: true, recipe_instance_id: activeInstanceId },
    });
    return res.status(201).json({ channel, traceId, from_suggestion: true });
  } catch (err) {
    logError({ traceId, where: "acceptSuggestedChannelHandler", req, err });
    return sendError(res, traceId, 500, "Failed to accept suggested channel");
  }
}

// ─── Recipe migration (Suggestion #2 from architecture review) ───────────
//
// POST /verses/:id/recipe/migrate
//
// The owner-config PATCH path blocks identity changes through
// `detectRecipeIdentityChange`. The migration handler is the only path
// that legitimately changes recipe identity: it archives the active
// recipe instance, recompiles the verse against the new builder_config,
// and mints a new active instance.
//
// Live data (rooms, channels, messages) is NEVER deleted. The new
// instance starts with the existing live rows unstamped relative to it
// — drift will immediately show them as missing starter rows, which is
// the truthful state. Optionally, when `seedStarter: true` is set, the
// handler seeds any new starter rooms/channels declared in the new
// manifest that don't already exist by name/slug match.
export async function migrateVerseRecipeHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    if (!Number.isFinite(verseId)) return sendError(res, traceId, 400, "Invalid verse id");

    const verse = await verseModel.fetchVerseById(verseId);
    if (!verse) return sendError(res, traceId, 404, "Verse not found");

    // D-029 / carried invariant #2: predefined Verses are ISOLATED from Config
    // Core recipe migration and are rejected by an EXPLICIT classification
    // (`is_predefined`), NOT by coincidental owner_id-null owner-gating. A
    // predefined Verse has no recipe instance and no canonical authority; it can
    // never migrate a recipe. Reject it HERE — before the owner-gate, the
    // maintenance gate, and every migration read/write — so a predefined
    // migration attempt commits ZERO writes on both the application path and the
    // DB path (the atomic wrapper's authority check would also refuse it, but no
    // DB call is ever reached). Kept ahead of the owner-gate so the rejection is
    // truthfully "predefined isolated", not an accidental "not owner".
    if (verse.is_predefined === true) {
      return sendConfigCoreError(res, traceId, new ConfigCoreError("predefined_not_allowed"));
    }

    if (Number(verse.owner_user_id) !== Number(userId)) {
      return res.status(403).json({
        error: "Only the verse owner can migrate the recipe",
        code:  "NOT_VERSE_OWNER",
        traceId,
      });
    }

    // Phase 3 RECOVERY containment (W-3): stop recipe migration BEFORE any
    // mutation during the audited projection repair window.
    if (sendPhase3MaintenanceIfActive(res, traceId)) return;

    // Variant Layer W-3 cutover. Decide the recipe-migration route from the
    // Verse's config authority (flag ON only). Canonical => Config Core migration
    // mutation class (below); pinned-legacy => rejected with an explicit recovery
    // reason (ordinary migration must never implicitly recover pinned identity,
    // §18); eligible legacy => unchanged. Flag OFF (default) => pure legacy path.
    const vlFlags = getRolloutFlags();
    let vlAuthority = { canonical: false, config: null, configRevision: null };
    let vlBuilderState = null;
    let migrationRoute = WRITER_ROUTE.LEGACY;
    if (vlFlags.authorityAwareWriters) {
      vlAuthority = await readVerseAuthorityState(verseId);
      vlBuilderState = await configCoreModel.readVerseBuilderState(verseId).catch(() => null);
      migrationRoute = routeRecipeMigration({
        authority: vlAuthority.canonical ? "canonical" : "legacy",
        isPinnedLegacy: vlBuilderState?.pinnedLegacy === true,
      });
      if (migrationRoute === WRITER_ROUTE.REJECT_PINNED_RECOVERY) {
        return res.status(409).json({
          error: "This Verse must complete an explicit pinned-legacy recovery before its recipe can be migrated.",
          code:  PINNED_LEGACY_RECOVERY_REASON,
          traceId,
        });
      }
    } else {
      // Gate H (§13): authority-aware writers OFF. A CANONICAL Verse must NOT fall
      // through to a legacy builder_config write — the DB write-guard (VL018)
      // would reject it and surface an opaque 500 (an "accidental" failed legacy
      // write). Detect canonical authority and return a typed authority-unavailable
      // (503) response instead. A non-canonical (eligible legacy) Verse keeps its
      // unchanged legacy migration path below.
      const offAuthority = await readVerseAuthorityState(verseId);
      if (offAuthority.canonical) {
        return sendConfigCoreError(res, traceId, new ConfigCoreError("authority_unavailable"));
      }
    }

    const body = req.body || {};
    const incomingConfig = body.builder_config && typeof body.builder_config === "object"
      ? body.builder_config
      : null;
    if (!incomingConfig) {
      return res.status(400).json({
        error: "Missing builder_config in migration request",
        code:  "BUILDER_CONFIG_REQUIRED",
        traceId,
      });
    }
    const seedStarter = body.seedStarter === true;

    // Shallow-merge the incoming config onto the ACTIVE base — same merge
    // semantics as updateVerseAdminConfig — so callers can supply just the
    // identity fields they're changing. For a canonical Verse the base is the
    // current canonical builderSurface (verses.builder_config is frozen).
    const baseBuilderConfig = vlAuthority.canonical
      ? canonicalToCompilerInput(vlAuthority.config)
      : (verse.builder_config || {});
    const mergedConfig = { ...baseBuilderConfig, ...incomingConfig };
    if (sendRecipeCreationRetiredIfRequested(res, traceId, mergedConfig)) return;

    let compiled_payload;
    try {
      compiled_payload = compileAndValidate(verse.template_key, mergedConfig, {
        verseId,
        enforceCreationEligibility: true,
      });
    } catch (compileErr) {
      return res.status(400).json({
        error: compileErr.message,
        code:  compileErr.code || "COMPILE_ERROR",
        details: compileErr.details || [],
        traceId,
      });
    }

    const newIdentity = extractRecipeIdentity({
      builderConfig: mergedConfig,
      compiledPayload: compiled_payload,
    });
    if (!newIdentity.hasRecipe) {
      return res.status(400).json({
        error: "Migration target has no recipe identity",
        code:  "RECIPE_IDENTITY_MISSING",
        traceId,
      });
    }
    if (sendRecipeCreationRetiredIfRequested(res, traceId, {
      archetypeKey: newIdentity.archetypeKey,
      recipeKey: newIdentity.recipeKey,
      recipeVersion: "1",
    })) return;

    const oldInstance = await getActiveRecipeInstanceForVerse(verseId);

    // Carry a Channel Hub structural layout forward across a recipe migration.
    // The value is read from the OUTGOING instance's durable runtime flags —
    // never from the request body — and `channelHubLayoutRuntimeFlags` drops it
    // unless the INCOMING identity is Channel Hub and the value is registered.
    // Migrating away from Channel Hub therefore clears the coordinate, and a
    // corrupted stored value is not propagated. This preserves an owner's
    // creation-time choice; it is not a post-creation layout editor.
    const carriedLayoutFlags = {
      ...channelHubLayoutRuntimeFlags({
        archetypeKey: newIdentity.archetypeKey,
        recipeKey: newIdentity.recipeKey,
        recipeVersion: "1",
        layoutId: resolveChannelHubLayoutSelection({ instance: oldInstance }),
        instanceStatus: "active",
        isPredefined: false,
        isSynthetic: false,
      }),
      // The Reader's own coordinate, under the identical rule: read from the
      // OUTGOING instance's durable flags, dropped unless the INCOMING identity
      // is Reader and the value is registered. Migrating away from Reader
      // therefore clears it, and a corrupted stored value is not propagated.
      ...readerLayoutRuntimeFlags({
        archetypeKey: newIdentity.archetypeKey,
        recipeKey: newIdentity.recipeKey,
        recipeVersion: "1",
        layoutId: resolveReaderLayoutSelection({ instance: oldInstance }),
        instanceStatus: "active",
        isPredefined: false,
        isSynthetic: false,
      }),
      ...showcaseLayoutRuntimeFlags({
        archetypeKey: newIdentity.archetypeKey,
        recipeKey: newIdentity.recipeKey,
        recipeVersion: "1",
        layoutId: resolveShowcaseLayoutSelection({ instance: oldInstance }),
        instanceStatus: "active",
        isPredefined: false,
        isSynthetic: false,
      }),
    };

    let newInstance = null;
    let archivedInstanceId = oldInstance?.id || null;
    let migrationReplayed = false;

    // Canonical verses (flag ON) migrate through the Gate H ATOMIC W-3 wrapper
    // (D-029): the Config Core migration revision + real-ID projection + event
    // AND the old-instance archival + new-instance activation all commit in ONE
    // transaction — a failure anywhere leaves the previous config AND the previous
    // active recipe instance fully authoritative. Eligible legacy verses keep the
    // unchanged non-atomic write + archive + insert path.
    if (migrationRoute === WRITER_ROUTE.CONFIG_CORE_MIGRATION) {
      // Build the NEW canonical config from a synthetic instance carrying the
      // migration target identity (the real new instance is activated by the
      // wrapper atomically with the config commit).
      const syntheticNewInstance = {
        archetype_key: newIdentity.archetypeKey,
        recipe_key:    newIdentity.recipeKey,
        variant_key:   newIdentity.variantKey || null,
        mode_key:      newIdentity.modeKey || null,
        starter_key:   newIdentity.starterKey || null,
        recipe_version: "1",
      };
      let afterConfig;
      try {
        ({ config: afterConfig } = translateLegacyToCanonical({
          builderConfig: mergedConfig,
          recipeInstance: syntheticNewInstance,
          manifest: vlBuilderState?.manifest || null,
        }));
      } catch (buildErr) {
        const code = buildErr && buildErr.code === "unsupported_builder_value" ? "unsupported_builder_value"
          : buildErr && buildErr.code === "identity_conflict" ? "invalid_recipe_identity"
          : "invalid_config";
        return sendConfigCoreError(res, traceId, new ConfigCoreError(code, buildErr?.message));
      }

      // Server-owned target recipe-instance fields (the SAME set
      // insertRecipeInstance builds). Archived + activated ATOMICALLY with the
      // config migration by the D-029 wrapper — never a separate write.
      const recipeInstancePayload = {
        archetype_key:            newIdentity.archetypeKey,
        recipe_key:               newIdentity.recipeKey,
        variant_key:              newIdentity.variantKey || null,
        mode_key:                 newIdentity.modeKey || null,
        starter_key:              newIdentity.starterKey || null,
        recipe_version:           "1",
        catalog_version:          templateCompiler.CATALOG_VERSION || null,
        compiled_recipe_hash:     (() => {
          try { return computeCompiledRecipeHashHelper(compiled_payload); } catch (_e) { return null; }
        })(),
        created_by:               userId != null ? Number(userId) : null,
        source_builder_config:    mergedConfig,
        compiled_recipe_snapshot: compiled_payload?.manifest?.recipe || {},
        design_profile:           newIdentity.designProfile || {},
        runtime_flags:            {
          ...defaultDesignStudioRuntimeFlagsForRecipeInstance({
            archetypeKey: newIdentity.archetypeKey,
            recipeKey: newIdentity.recipeKey,
            recipeVersion: "1",
            instanceStatus: "active",
            isPredefined: false,
            isSynthetic: false,
          }),
          ...carriedLayoutFlags,
        },
      };

      const idempotencyKey = (body && typeof body.idempotencyKey === "string" && body.idempotencyKey.trim())
        ? body.idempotencyKey.trim()
        : `w3:${verseId}:${traceId}`;
      let migrationResult;
      try {
        migrationResult = await configCoreService.applyRecipeMigration({
          verseId,
          actorUserId: userId,
          expectedRevision: vlAuthority.configRevision,
          afterConfig,
          patch: { migrateToRecipe: String(newIdentity.recipeKey || "") },
          touchedPaths: [""],
          sideEffectClass: "compensable",
          idempotencyKey,
          compiledPayload: compiled_payload,
          payloadVersion: (verse.payload_version || 1) + 1,
          events: [{ eventType: "config.applied", subjectType: "verse", subjectId: String(verseId), privacyClass: "internal", payload: {} }],
          recipeInstance: recipeInstancePayload,
        });
      } catch (mutErr) {
        return sendConfigCoreError(res, traceId, mutErr);
      }
      migrationReplayed = migrationResult.replayed === true;
      archivedInstanceId = migrationResult.archivedInstanceId || archivedInstanceId;
      if (vlFlags.realtimeInvalidationEnabled) {
        broadcastVerseConfigInvalidation({ verseId, configRevision: migrationResult.revision, effectiveHash: migrationResult.effectiveHash, eventType: "config.applied" }).catch(() => {});
      }

      // The wrapper archived the old + activated the new instance in ONE
      // transaction, so the active row IS the new one. Load it for the response +
      // seeding. If the read degrades AFTER a successful commit, synthesize a
      // minimal summary from the committed identity so a successful atomic
      // migration never returns a false 500.
      newInstance = await getActiveRecipeInstanceForVerse(verseId).catch(() => null);
      if (!newInstance && migrationResult.recipeInstanceId) {
        newInstance = {
          id:                   migrationResult.recipeInstanceId,
          verse_id:             verseId,
          archetype_key:        newIdentity.archetypeKey,
          recipe_key:           newIdentity.recipeKey,
          variant_key:          newIdentity.variantKey || null,
          mode_key:             newIdentity.modeKey || null,
          starter_key:          newIdentity.starterKey || null,
          recipe_version:       "1",
          catalog_version:      recipeInstancePayload.catalog_version,
          compiled_recipe_hash: recipeInstancePayload.compiled_recipe_hash,
          status:               "active",
          design_profile:       recipeInstancePayload.design_profile,
          runtime_flags:        recipeInstancePayload.runtime_flags,
          drift_state:          {},
        };
      }
    } else {
      // Eligible legacy verses only (canonical + pinned handled above). Unchanged
      // non-atomic raw write + archive + insert.
      await verseModel.patchVerseAdminConfig(verseId, {
        builder_config:  mergedConfig,
        compiled_payload,
        payload_version: (verse.payload_version || 1) + 1,
      });

      // Archive the old instance (releases the partial-unique 'active' slot).
      if (oldInstance) {
        await archiveRecipeInstance(oldInstance.id).catch((err) => {
          logger.warn({ err, verseId, oldInstance: oldInstance.id, where: "migrate.archive" });
        });
      }

      newInstance = await insertRecipeInstance({
        verseId,
        identity:        newIdentity,
        builderConfig:   mergedConfig,
        compiledPayload: compiled_payload,
        createdBy:       userId,
        // Only the carried layout. This lane's pre-existing Design Studio
        // runtime-flag behaviour is deliberately unchanged.
        runtimeFlags:    carriedLayoutFlags,
      });
    }

    if (!newInstance) {
      return res.status(500).json({
        error: "Failed to insert new recipe instance",
        code:  "INSTANCE_INSERT_FAILED",
        traceId,
      });
    }

    // Optional starter seeding. The migration handler is the only path
    // that can add new starter rows after publish, and only for rooms /
    // channels declared in the new manifest that aren't already live.
    let seededRoomCount = 0;
    let seededChannelCount = 0;
    // Skip re-seeding on an idempotent replay: the first (non-replayed) call
    // already archived/activated the instance and seeded any new starter rows.
    if (seedStarter && !migrationReplayed) {
      try {
        const starterRooms = Array.isArray(
          compiled_payload?.manifest?.recipe?.starterStructure?.chatrooms
        ) ? compiled_payload.manifest.recipe.starterStructure.chatrooms : [];

        const { data: existingRooms = [] } = await supabase
          .from("verse_chat_rooms")
          .select("id, name")
          .eq("verse_id", verseId)
          .eq("status", "active");
        const existingRoomByName = new Map(
          existingRooms.map((r) => [String(r.name || "").trim().toLowerCase(), r])
        );

        for (let i = 0; i < starterRooms.length; i += 1) {
          const r = starterRooms[i];
          if (!r) continue;
          const key = String(r.slug || r.name || "").trim().toLowerCase();
          if (!key) continue;
          let roomId;
          if (existingRoomByName.has(key)) {
            roomId = existingRoomByName.get(key).id;
          } else {
            const inserted = await verseModel.insertVerseRoom({
              verseId,
              name:      String(r.name || r.slug || "").trim().slice(0, 40),
              topic:     String(r.topic || "").slice(0, 200),
              isPrivate: r.isPrivate === true,
              createdBy: userId,
              sortIndex: i,
            });
            roomId = inserted?.id || null;
            if (roomId) seededRoomCount += 1;
          }

          if (roomId) {
            await stampVerseChatRoomOrigin({
              roomId,
              recipeInstanceId: newInstance.id,
              originKey:        key,
              originKind:       RECIPE_ORIGIN_KIND.MIGRATION,
            }).catch(() => {});

            const channels = Array.isArray(r.channels) ? r.channels : [];
            for (let j = 0; j < channels.length; j += 1) {
              const ch = channels[j];
              if (!ch?.slug) continue;
              const existing = await verseModel.getVerseChannelByRoomAndSlug({
                roomId, slug: String(ch.slug),
              }).catch(() => null);
              if (existing?.id) {
                await stampVerseChatChannelOrigin({
                  channelId:        existing.id,
                  recipeInstanceId: newInstance.id,
                  originKey:        String(ch.slug).toLowerCase(),
                  originKind:       RECIPE_ORIGIN_KIND.MIGRATION,
                }).catch(() => {});
                continue;
              }
              const insertedChannel = await verseModel.insertVerseChannel({
                roomId, verseId,
                slug:        String(ch.slug),
                name:        String(ch.name || ch.slug),
                kind:        String(ch.kind || "text"),
                topic:       ch.topic || null,
                writePolicy: String(ch.writePolicy || "members"),
                readPolicy:  String(ch.readPolicy  || "members"),
                postingMode: String(ch.postingMode || "free"),
                sortIndex:   j,
                createdBy:   userId,
              }).catch((err) => {
                logger.warn({ err, verseId, ch: ch.slug, where: "migrate.channelInsert" });
                return null;
              });
              if (insertedChannel?.id) {
                seededChannelCount += 1;
                await stampVerseChatChannelOrigin({
                  channelId:        insertedChannel.id,
                  recipeInstanceId: newInstance.id,
                  originKey:        String(ch.slug).toLowerCase(),
                  originKind:       RECIPE_ORIGIN_KIND.MIGRATION,
                }).catch(() => {});
              }
            }
          }
        }
      } catch (seedErr) {
        logger.warn({ err: seedErr, verseId, where: "migrate.starterSeed" });
      }
    }

    recordRecipeAuditEvent({
      verseId,
      actorUserId: userId,
      actionType:  RECIPE_AUDIT_ACTIONS.RECIPE_INSTANCE_MIGRATED,
      summary:     `Recipe migrated: ${oldInstance?.recipe_key || "(none)"} -> ${newIdentity.recipeKey}`,
      beforeState: oldInstance ? {
        recipe_instance_id: oldInstance.id,
        archetype_key:      oldInstance.archetype_key,
        recipe_key:         oldInstance.recipe_key,
        variant_key:        oldInstance.variant_key,
        mode_key:           oldInstance.mode_key,
        starter_key:        oldInstance.starter_key,
      } : null,
      afterState: {
        recipe_instance_id: newInstance.id,
        archetype_key:      newIdentity.archetypeKey,
        recipe_key:         newIdentity.recipeKey,
        variant_key:        newIdentity.variantKey,
        mode_key:           newIdentity.modeKey,
        starter_key:        newIdentity.starterKey,
        seeded_rooms:       seededRoomCount,
        seeded_channels:    seededChannelCount,
      },
      metadata: {
        old_recipe_instance_id: oldInstance?.id || null,
        recipe_instance_id:     newInstance.id,
      },
      traceId,
    }).catch(() => {});

    return res.status(200).json({
      message: "Recipe migration applied",
      recipe_instance: summarizeRecipeInstanceForPublic(newInstance, {
        seededRoomCount,
        seededChannelCount,
      }),
      archived_instance_id: archivedInstanceId,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "migrateVerseRecipeHandler", req, err });
    return sendError(res, traceId, 500, "Failed to migrate recipe");
  }
}

// ─── PHASE 11UX Phase 3 — recipe-state handlers ──────────────────────────

// GET /verses/:id/recipeState
// Bundle of per-user, per-verse state the Channel Hub recipe needs at
// hydrate to render truthful unread/dismissed/pinned/access surfaces in
// one round trip. Always returns 200 with a defaults-filled shape — empty
// sections just mean "nothing yet". Predefined verses never call this.
export async function getVerseRecipeStateHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId = Number(req.params.id);
    if (!Number.isFinite(verseId)) return sendError(res, traceId, 400, "Invalid verse id");

    const access = await _userCanReadVerse({ verseId, userId });
    if (!access.ok) return sendError(res, traceId, access.code, access.error);

    const out = {
      reads: [],
      latest_message_at: [],
      setup_tasks: [],
      pins: [],
      dismissed_suggestions: [],
      access_requests: [],
      recipe_instance: null,
      design_studio: null,
      // DS-R5 — resolved Verse design for a recipe instance that carries an
      // exact frozen Shape Contract binding. Every unbound instance leaves this
      // null and renders its accepted recipe base. It is presentation VALUES
      // only: no contract, no override document, no authority.
      presentation: null,
      presentationKey: null,
      // Structural layout for a Channel Hub recipe instance. Absent everywhere
      // else, and absent-on-the-instance resolves to the canonical Switchboard,
      // so every Verse created before this coordinate existed is unchanged.
      layoutKey: null,
      rooms_live_count: 0,
      channels_live_count: 0,
      // Derived setup truth. Empty for a non-owner and for a Verse whose recipe
      // has no observer; never a lie about a step nobody looked at.
      setup_progress: [],
      // VERSE-B6S2 turn 29 (LG-ALL-SETUP-02): the one true count, owner-only;
      // null for everyone else ("not observed", never "nothing to do").
      setup_summary: null,
      starter_expected_count: { rooms: 0, channels: 0 },
      drift: { has_drift: false },
      generated_resources: { rooms: [], channels: [] },
      user_activity_summary: null,
    };
    out.capabilities = { ...roomCreationCapabilities(access.verse, userId), ...contentPolicyCapabilities(access.verse, userId), canShare: await canShareRecipeVerse(access.verse) };
    const setupControl = buildChannelHubSetupControl({ isOwner: access.isOwner });
    if (setupControl) out.setup_control = setupControl;
    if (access.isOwner) {
      try {
        out.design_studio = await designStudioService.commandDescriptor({
          verseId,
          actorUserId: userId,
        });
      } catch (error) {
        logger.warn(
          { err: error, verseId, where: "recipeState.designStudio" },
          "Failed to resolve Design Studio command descriptor",
        );
      }
    }

    // Applied design is presentation, not privilege: every reader sees it, so
    // this runs for all readers, not only the owner. It resolves to null unless
    // the recipe instance carries an exact frozen contract binding.
    try {
      out.presentation = await designStudioService.runtimePresentation({ verseId });
    } catch (error) {
      logger.warn(
        { err: error, verseId, where: "recipeState.presentation" },
        "Failed to resolve Verse design presentation",
      );
    }

    // Recipe-instance identity + drift summary. Pulls the active
    // verse_recipe_instances row and the recipe-origin metadata stamped on
    // live rooms/channels. The drift summary lets the frontend show "your
    // live world has diverged from the recipe starter by N rooms / M
    // channels" without re-running the compiler.
    //
    // The three snapshots below outlive the block on purpose: the setup
    // observer runs AFTER pins are resolved (a pin is one of the four things it
    // watches) and needs the live room/channel rows this block already read.
    // Re-reading them for the observer would be a second round trip for rows
    // the handler is already holding.
    let setupLiveChannels = [];
    let setupStarterTopics = new Map();
    let setupRecipeKey = null;
    try {
      const instance = await getActiveRecipeInstanceForVerse(verseId);
      if (instance) {
        setupRecipeKey = String(instance.recipe_key || "") || null;
        const verseRow = await verseModel.fetchVerseById(verseId);
        const compiledPayload = verseRow?.compiled_payload || null;
        const [{ data: liveRooms = [] } = {}, { data: liveChannels = [] } = {}] = await Promise.all([
          supabase
            .from("verse_chat_rooms")
            .select("id, name, recipe_instance_id, recipe_origin_key, recipe_origin_kind, is_private, status")
            .eq("verse_id", verseId)
            .eq("status", "active"),
          supabase
            .from("verse_chat_channels")
            // `topic` rides along on a read this handler already performs. The
            // setup observer needs it to tell an owner-written topic from the
            // one the starter shipped, and adding a column is cheaper than a
            // second round trip for one string.
            .select("id, room_id, slug, name, topic, recipe_instance_id, recipe_origin_key, recipe_origin_kind, status")
            .eq("verse_id", verseId)
            .eq("status", "active"),
        ]);

        const drift = computeDriftSummary({
          compiledPayload,
          liveRooms,
          liveChannels,
          storedRecipeHash: instance.compiled_recipe_hash || null,
        });
        out.recipe_instance      = summarizeRecipeInstanceForPublic(instance);
        out.presentationKey      = projectRecipeStatePresentation(instance).presentationKey;
        out.layoutKey            = projectRecipeStateLayout(instance).layoutKey;
        out.rooms_live_count     = liveRooms.length;
        out.channels_live_count  = liveChannels.length;
        out.starter_expected_count = drift.starter_expected;
        out.drift                = drift;
        out.generated_resources = {
          rooms:    liveRooms.filter((r)    => r.recipe_instance_id === instance.id),
          channels: liveChannels.filter((c) => c.recipe_instance_id === instance.id),
        };
        setupLiveChannels = liveChannels;
        setupStarterTopics = starterTopicsByChannelId({
          compiledPayload,
          liveRooms,
          liveChannels,
        });

        // Lightweight activity counter. We deliberately do not page through
        // every message — Supabase's HEAD count is enough to power the
        // owner-facing "X messages in your recipe channels" badge.
        try {
          const { count: messageCount } = await supabase
            .from("verse_chat_messages")
            .select("id", { count: "exact", head: true })
            .eq("recipe_instance_id", instance.id);
          out.user_activity_summary = {
            messages_with_recipe_instance: Number(messageCount || 0),
          };
        } catch (countErr) {
          logger.warn({ err: countErr, verseId, where: "recipeState.activitySummary" }, "Failed to count recipe messages");
        }

        // Persist drift on the instance row so the read snapshot survives
        // even if the live tables shift between hydrations. Best-effort.
        // VERSE-B6S2 S26: only when the drift CHANGED since the instance last
        // recorded it, so a read no longer repeats the owner-audit row.
        if (access.isOwner && drift.has_drift && driftChanged(instance.drift_state, drift)) {
          patchRecipeInstanceDriftState(instance.id, drift).catch(() => {});
          recordRecipeAuditEvent({
            verseId,
            actorUserId: userId,
            actionType:  RECIPE_AUDIT_ACTIONS.RECIPE_DRIFT_DETECTED,
            summary:     "Recipe drift detected between starter manifest and live state",
            afterState:  drift,
            metadata:    { recipe_instance_id: instance.id },
            traceId,
          }).catch(() => {});
        }
      }
    } catch (recipeErr) {
      logger.warn(
        { err: recipeErr, verseId, where: "recipeState.recipeInstance" },
        "Failed to enrich recipeState with recipe instance / drift summary"
      );
    }

    if (typeof verseModel.listVerseChannelReadsForUser === "function") {
      try { out.reads = await verseModel.listVerseChannelReadsForUser({ verseId, userId }); }
      catch (e) { logger.warn({ err: e, verseId, userId, where: "recipeState.reads" }); }
    }
    if (typeof verseModel.listLatestChannelMessageAt === "function") {
      try { out.latest_message_at = await verseModel.listLatestChannelMessageAt({ verseId }); }
      catch (e) { logger.warn({ err: e, verseId, where: "recipeState.latest" }); }
    }
    if (access.isOwner && typeof verseModel.listVerseSetupTasksForUser === "function") {
      try { out.setup_tasks = await verseModel.listVerseSetupTasksForUser({ verseId, userId }); }
      catch (e) { logger.warn({ err: e, verseId, userId, where: "recipeState.setup" }); }
    }
    if (typeof verseModel.listVerseChannelPinsForVerse === "function") {
      try {
        const rawPins = await verseModel.listVerseChannelPinsForVerse({ verseId });
        // Reuse the canonical target/actor boundary so recipe-state pin reads
        // also enforce Verse hierarchy, active membership, private-room access,
        // and channel policy. Denials are omitted without exposing why.
        const filtered = [];
        const readableByChannel = new Map();
        for (const pin of (rawPins || [])) {
          const cid = Number(pin?.channel_id);
          if (!Number.isSafeInteger(cid) || cid <= 0) continue;
          if (!readableByChannel.has(cid)) {
            try {
              await resolveChannelHubChatAuthority({
                requestVerseId: verseId,
                actorUserId: userId,
                channelId: cid,
                action: "read",
                requireChannel: true,
              });
              readableByChannel.set(cid, true);
            } catch (_err) {
              readableByChannel.set(cid, false);
            }
          }
          if (readableByChannel.get(cid)) filtered.push(pin);
        }
        out.pins = filtered;
      } catch (e) { logger.warn({ err: e, verseId, where: "recipeState.pins" }); }
    }
    // The DERIVED half of the setup checklist. Owner-only, because it is
    // onboarding for the person who has to do the work, and it is emitted as
    // `{ key, done }` rows rather than folded into `setup_tasks`: the persisted
    // record is a record of clicks and this is a reading of the Verse, and
    // collapsing the two would make it impossible to tell which one answered.
    //
    // A key ABSENT from this array is not "not done" — it is "not observed",
    // and the reader falls back to the persisted record. `copy-invite` is the
    // one such key today: creating a link leaves no trace on the Verse.
    //
    // Reader and Showcase read their OWN Verse (VERSE-B6 L2, SC-1): the same
    // derivation their surfaces show, with each row's Command Panel `commandId`.
    // Every other recipe keeps the Channel Hub observer exactly as before.
    if (access.isOwner) {
      if (setupRecipeKey === "reader" || setupRecipeKey === "showcase_wall") {
        try {
          out.setup_progress = setupRecipeKey === "reader"
            ? await readerSetupProgress({ verseId, userId })
            : await showcaseSetupProgress({ verseId, userId });
        } catch (e) {
          logger.warn({ err: e, verseId, where: "recipeState.setupProgress" }, "Recipe setup progress could not be read");
          out.setup_progress = [];
        }
      } else {
        out.setup_progress = deriveChannelHubSetupProgress({
          liveChannels: setupLiveChannels,
          generatedChannels: out.generated_resources?.channels || [],
          starterTopicById: setupStarterTopics,
          pins: out.pins,
          messageCount: out.user_activity_summary?.messages_with_recipe_instance || 0,
        });
      }
    }
    if (access.isOwner) {
      out.setup_summary = summarizeSetup({
        declared: access.verse?.compiled_payload?.manifest?.recipe?.firstRunTasks,
        progress: out.setup_progress,
        recorded: out.setup_tasks,
      });
    }
    if (typeof verseModel.listVerseDismissedSuggestions === "function") {
      try { out.dismissed_suggestions = await verseModel.listVerseDismissedSuggestions({ verseId, userId }); }
      catch (e) { logger.warn({ err: e, verseId, userId, where: "recipeState.dismissed" }); }
    }
    if (typeof verseModel.listVerseChannelAccessRequests === "function") {
      try {
        const all = await verseModel.listVerseChannelAccessRequests({ verseId, status: "all" });
        out.access_requests = access.isOwner
          ? all
          : (all || []).filter((r) => Number(r.user_id) === Number(userId));
      } catch (e) { logger.warn({ err: e, verseId, where: "recipeState.access" }); }
    }
    // VERSE-B6 C6-CH-GRANT: the owner's active channel grants (who was admitted
    // where), so the panel can show and revoke them. Owner only.
    if (access.isOwner && typeof verseModel.listVerseChannelGrantsBounded === "function") {
      try {
        // VERSE-B6S2 (iMac SR-EE2-03): capped at 500; `channel_grants_complete`
        // says whether the list is whole. An absence from a cut list is unknown:
        // GET …/channels/:channelId/grants/:userId reads one grant exactly.
        // An unreadable list (#851) is `channel_grants_available: false` with
        // no `channel_grants`, never an empty complete one.
        const bounded = await verseModel.listVerseChannelGrantsBounded({ verseId });
        out.channel_grants_complete = bounded.complete === true;
        out.channel_grants_available = bounded.available !== false;
        if (out.channel_grants_available) {
          out.channel_grants = bounded.grants.map((grant) => ({
            id: String(grant.id),
            channelId: Number(grant.channel_id),
            userId: Number(grant.user_id),
            accessRequestId: grant.access_request_id == null ? null : Number(grant.access_request_id),
            grantedAt: grant.created_at,
          }));
        }
      } catch (e) {
        logger.warn({ err: e, verseId, where: "recipeState.channelGrants" });
        out.channel_grants_complete = false;
        out.channel_grants_available = false;
      }
    }
    // VERSE-B6 S-GRANT-NAME: the owner's access lists name each member by their
    // persona in THIS Verse (never the Main profile). Additive and owner-only:
    // every row gains `member: { subaccountId, displayName }`, or `null` when the
    // person has no active named seat here or the lookup failed.
    if (access.isOwner && (out.access_requests?.length || out.channel_grants?.length)) {
      let members = new Map();
      try {
        if (typeof verseModel.listChannelAccessMembers === "function") {
          members = await verseModel.listChannelAccessMembers({
            verseId,
            userIds: [
              ...(out.access_requests || []).map((request) => request.user_id),
              ...(out.channel_grants || []).map((grant) => grant.userId),
            ],
          });
        }
      } catch (e) { logger.warn({ err: e, verseId, where: "recipeState.channelAccessMembers" }); }
      const memberOf = (id) => members.get(Number(id)) || null;
      out.access_requests = (out.access_requests || []).map((request) => ({ ...request, member: memberOf(request.user_id) }));
      if (Array.isArray(out.channel_grants)) {
        out.channel_grants = out.channel_grants.map((grant) => ({ ...grant, member: memberOf(grant.userId) }));
      }
    }
    // parking2 §9 — moderation summary badge. Owner/mod only; the
    // moderation queue itself is fetched on sheet open. Quiet on
    // missing-table so an un-migrated env doesn't lie about counts.
    if (access.isOwner) {
      try {
        const { getModerationSummary } = await import("./services/verseModerationService.js");
        const summary = await getModerationSummary({ verseId });
        out.moderation_summary = summary;
      } catch (e) {
        logger.warn({ err: e, verseId, where: "recipeState.moderation_summary" });
      }
    }
    return res.json({ recipe_state: out, traceId });
  } catch (err) {
    logError({ traceId, where: "getVerseRecipeStateHandler", req, err });
    return sendError(res, traceId, 500, "Failed to load recipe state");
  }
}

// GET /verses/:id/channels/:channelId/pins
export async function listVerseChannelPinsHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId   = Number(req.params.id);
    const channelId = Number(req.params.channelId);
    if (!Number.isFinite(verseId) || !Number.isFinite(channelId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }
    try {
      await resolveChannelHubChatAuthority({
        requestVerseId: verseId,
        actorUserId: userId,
        channelId,
        action: "read",
        requireChannel: true,
      });
    } catch (authorityError) {
      const sent = sendChannelHubChatAuthorityError(res, traceId, authorityError);
      if (sent) return sent;
      throw authorityError;
    }
    if (typeof verseModel.listVerseChannelPins !== "function") {
      return res.json({ pins: [], traceId });
    }
    const pins = await verseModel.listVerseChannelPins({ channelId });
    return res.json({ pins, traceId });
  } catch (err) {
    logError({ traceId, where: "listVerseChannelPinsHandler", req, err });
    return sendError(res, traceId, 500, "Failed to list pins");
  }
}

// POST /verses/:id/channels/:channelId/pins
export async function createVerseChannelPinHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId   = Number(req.params.id);
    const channelId = Number(req.params.channelId);
    if (!Number.isFinite(verseId) || !Number.isFinite(channelId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }
    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;
    if (typeof verseModel.insertVerseChannelPin !== "function") {
      return sendError(res, traceId, 501, "Pin write helper not present");
    }
    const body = req.body || {};
    const kind = ["message", "note", "rule"].includes(body.kind) ? body.kind : "message";
    const title = typeof body.title === "string" ? body.title.slice(0, 80) : null;
    const text  = typeof body.body  === "string" ? body.body.slice(0, 600) : null;
    // verse_chat_messages.id is uuid — accept a uuid string from the client.
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const messageId = typeof body.message_id === "string" && UUID_RE.test(body.message_id)
      ? body.message_id
      : null;
    if (kind === "message" && !messageId && !text) {
      return res.status(400).json({ error: "Pin requires either message_id or body", code: "PIN_EMPTY", traceId });
    }
    let target;
    try {
      target = await resolveChannelHubChatAuthority({
        requestVerseId: verseId,
        actorUserId: userId,
        channelId,
        action: "read",
        requireChannel: true,
        replyToMessageId: messageId,
      });
    } catch (authorityError) {
      const sent = sendChannelHubChatAuthorityError(res, traceId, authorityError);
      if (sent) return sent;
      throw authorityError;
    }
    const pin = await verseModel.insertVerseChannelPin({
      channelId, verseId, messageId, kind, title, body: text, pinnedBy: userId,
      sortIndex: Number.isFinite(Number(body.sort_index)) ? Number(body.sort_index) : 0,
    });
    await recordVerseAuditEvent({
      verseId,
      actorUserId: userId,
      eventType: "pin.created",
      entityType: "verse_channel_pin",
      entityId: String(pin?.id || ""),
      summary: `Pin created in channel ${target.channel?.slug || channelId}`,
      metadata: { channel_id: channelId, kind, has_message: !!messageId },
    });
    return res.status(201).json({ pin, traceId });
  } catch (err) {
    // VERSE-B6 1.23: `verse_channel_pins (channel_id, message_id)` is unique,
    // so a retry after a lost response (or a second tap) is "already pinned",
    // a definitive answer the client confirms by reading the pins, never a 500.
    if (err?.code === "23505") {
      return res.status(409).json({ error: "That message is already pinned", code: "PIN_EXISTS", traceId });
    }
    logError({ traceId, where: "createVerseChannelPinHandler", req, err });
    return sendError(res, traceId, 500, "Failed to create pin");
  }
}

// DELETE /verses/:id/pins/:pinId
export async function deleteVerseChannelPinHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId = Number(req.params.id);
    const pinId   = Number(req.params.pinId);
    if (!Number.isFinite(verseId) || !Number.isFinite(pinId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }
    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;
    if (typeof verseModel.deleteVerseChannelPin !== "function") {
      return sendError(res, traceId, 501, "Pin delete helper not present");
    }
    const removed = await verseModel.deleteVerseChannelPin({ pinId, verseId });
    if (removed) {
      await recordVerseAuditEvent({
        verseId,
        actorUserId: userId,
        eventType: "pin.deleted",
        entityType: "verse_channel_pin",
        entityId: String(pinId),
        summary: `Pin deleted (#${pinId})`,
        metadata: {},
      });
    }
    return res.json({ removed: !!removed, pin_id: pinId, traceId });
  } catch (err) {
    logError({ traceId, where: "deleteVerseChannelPinHandler", req, err });
    return sendError(res, traceId, 500, "Failed to delete pin");
  }
}

// POST /verses/:id/suggestions/:suggestionSlug/dismiss
export async function dismissVerseSuggestionHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId = Number(req.params.id);
    const slug    = String(req.params.suggestionSlug || "").trim().toLowerCase().slice(0, 40);
    if (!Number.isFinite(verseId) || !slug) return sendError(res, traceId, 400, "Invalid id");

    const access = await _userCanReadVerse({ verseId, userId });
    if (!access.ok) return sendError(res, traceId, access.code, access.error);

    if (typeof verseModel.upsertVerseDismissedSuggestion !== "function") {
      return res.status(202).json({ ok: true, persisted: false, traceId });
    }
    const row = await verseModel.upsertVerseDismissedSuggestion({
      verseId, userId, suggestionSlug: slug,
    });
    return res.json({ ok: true, persisted: true, dismissed: row, traceId });
  } catch (err) {
    logError({ traceId, where: "dismissVerseSuggestionHandler", req, err });
    return sendError(res, traceId, 500, "Failed to dismiss suggestion");
  }
}

// POST /verses/:id/channels/:channelId/accessRequests
export async function createVerseChannelAccessRequestHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId   = Number(req.params.id);
    const channelId = Number(req.params.channelId);
    if (!Number.isFinite(verseId) || !Number.isFinite(channelId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }
    try {
      await resolveChannelHubChatAuthority({
        requestVerseId: verseId,
        actorUserId: userId,
        channelId,
        action: "access_request",
        requireChannel: true,
      });
    } catch (authorityError) {
      const sent = sendChannelHubChatAuthorityError(res, traceId, authorityError);
      if (sent) return sent;
      throw authorityError;
    }
    if (typeof verseModel.insertVerseChannelAccessRequest !== "function") {
      return sendError(res, traceId, 501, "Access request helper not present");
    }
    // VERSE-B6 C6-CH-GRANT: a member the owner already admitted has nothing to ask.
    if (typeof verseModel.hasActiveChannelGrant === "function"
        && await verseModel.hasActiveChannelGrant({ channelId, userId })) {
      return res.status(409).json({ error: "You already have access to this channel", code: "ACCESS_ALREADY_GRANTED", traceId });
    }
    const note = typeof req.body?.note === "string" ? req.body.note.slice(0, 240) : null;
    const row = await verseModel.insertVerseChannelAccessRequest({
      verseId, channelId, userId, note,
    });
    return res.status(201).json({ request: row, traceId });
  } catch (err) {
    if (err && /duplicate/i.test(String(err.message || ""))) {
      return res.status(409).json({ error: "Request already pending", code: "REQUEST_PENDING", traceId });
    }
    logError({ traceId, where: "createVerseChannelAccessRequestHandler", req, err });
    return sendError(res, traceId, 500, "Failed to create access request");
  }
}

// PATCH /verses/:id/accessRequests/:requestId   { status }
export async function resolveVerseChannelAccessRequestHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId   = Number(req.params.id);
    const requestId = Number(req.params.requestId);
    if (!Number.isFinite(verseId) || !Number.isFinite(requestId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }
    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;
    if (
      typeof verseModel.getVerseChannelAccessRequest !== "function"
      || typeof verseModel.resolveVerseChannelAccessRequest !== "function"
    ) {
      return sendError(res, traceId, 501, "Access request resolver not present");
    }
    const status = String(req.body?.status || "").trim().toLowerCase();
    if (!["approved", "denied", "cancelled"].includes(status)) {
      return sendError(res, traceId, 400, "Invalid status");
    }

    const existing = await verseModel.getVerseChannelAccessRequest({ requestId, verseId });
    const existingStatus = String(existing?.status || "").toLowerCase();
    // A retried approval of a request this owner already approved reaches the
    // approve function, which answers it from the committed grant (C6-CH-GRANT).
    const approvalRetry = status === "approved" && existingStatus === "approved";
    // VERSE-B6S2 (android CP04-CONTRACT-01 R4): the same for a decline. This
    // owner already declined (or cancelled) it: the answer is that decision,
    // with nothing written again.
    if (existing && (status === "denied" || status === "cancelled") && existingStatus === status
        && Number(existing.resolved_by) === Number(userId)) {
      return res.json({ request: existing, replayed: true, traceId });
    }
    if (!existing || (existingStatus !== "pending" && !approvalRetry)) {
      return res.status(404).json({ error: "Access request unavailable", code: "ACCESS_REQUEST_UNAVAILABLE", traceId });
    }
    const channel = await verseModel.getVerseChannelById({ channelId: existing.channel_id });
    if (
      !channel
      || String(channel.status || "").toLowerCase() !== "active"
      || Number(channel.verse_id) !== verseId
    ) {
      return res.status(404).json({ error: "Access request unavailable", code: "ACCESS_REQUEST_UNAVAILABLE", traceId });
    }
    const room = await verseModel.getVerseRoomById({ roomId: channel.room_id });
    if (
      !room
      || String(room.status || "").toLowerCase() !== "active"
      || Number(room.verse_id) !== verseId
      || Number(channel.room_id) !== Number(room.id)
    ) {
      return res.status(404).json({ error: "Access request unavailable", code: "ACCESS_REQUEST_UNAVAILABLE", traceId });
    }

    try {
      await resolveChannelHubChatAuthority({
        requestVerseId: verseId,
        actorUserId: userId,
        channelId: existing.channel_id,
        action: "access_request",
        requireChannel: true,
      });
      await resolveChannelHubChatAuthority({
        requestVerseId: verseId,
        actorUserId: existing.user_id,
        channelId: existing.channel_id,
        action: "access_request",
        requireChannel: true,
      });
    } catch (_authorityError) {
      return res.status(404).json({ error: "Access request unavailable", code: "ACCESS_REQUEST_UNAVAILABLE", traceId });
    }

    // VERSE-B6 owner Q6 (C6-CH-GRANT): approving writes the member's channel
    // grant and marks the request approved in ONE transaction
    // (`approve_channel_access_request_v1`), so an approval never reports
    // success without admitting the member. Before the grants migration is
    // applied the answer stays the typed 409 it has always been: a status flip
    // alone grants nothing.
    if (status === "approved") {
      let approval;
      try {
        if (typeof verseModel.approveChannelAccessRequest !== "function") {
          throw Object.assign(new Error("access approval unavailable"), { code: "ACCESS_APPROVAL_UNAVAILABLE" });
        }
        approval = await verseModel.approveChannelAccessRequest({ verseId, requestId, ownerUserId: userId });
      } catch (approvalError) {
        if (approvalError?.code === "ACCESS_APPROVAL_UNAVAILABLE") {
          return res.status(409).json({
            error: "Access approval is unavailable until grant semantics are defined",
            code: "ACCESS_APPROVAL_UNSUPPORTED",
            traceId,
          });
        }
        if (approvalError?.code === "ACCESS_REQUEST_UNAVAILABLE") {
          return res.status(404).json({ error: "Access request unavailable", code: "ACCESS_REQUEST_UNAVAILABLE", traceId });
        }
        throw approvalError;
      }
      if (approval.outcome === "approved") {
        await recordVerseAuditEvent({
          verseId,
          actorUserId: userId,
          eventType: "access_request.resolved",
          entityType: "verse_channel_access_request",
          entityId: String(requestId),
          summary: "Access request approved",
          metadata: { status, channel_id: existing.channel_id, requester_id: existing.user_id, grant_id: approval.grantId },
        });
      }
      return res.json({
        request: { ...existing, status: "approved" },
        grant: { id: approval.grantId, channelId: Number(existing.channel_id), userId: Number(existing.user_id), status: "active" },
        ...(approval.outcome === "already_approved" ? { replayed: true } : {}),
        traceId,
      });
    }
    const row = await verseModel.resolveVerseChannelAccessRequest({
      requestId, verseId, resolverUserId: userId, status,
    });
    if (!row) {
      return res.status(404).json({ error: "Access request unavailable", code: "ACCESS_REQUEST_UNAVAILABLE", traceId });
    }
    await recordVerseAuditEvent({
      verseId,
      actorUserId: userId,
      eventType: "access_request.resolved",
      entityType: "verse_channel_access_request",
      entityId: String(requestId),
      summary: `Access request ${status}`,
      metadata: { status, channel_id: row?.channel_id || null, requester_id: row?.user_id || null },
    });
    return res.json({ request: row, traceId });
  } catch (err) {
    logError({ traceId, where: "resolveVerseChannelAccessRequestHandler", req, err });
    return sendError(res, traceId, 500, "Failed to resolve access request");
  }
}

// GET /verses/:id/channels/:channelId/grants/:userId   (VERSE-B6S2, iMac SR-EE2-03)
// One member's grant on one channel, exactly: the recovery read after an
// uncertain withdrawal. Owner only, like the grant list and the withdrawal.
export async function readVerseChannelGrantHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId = Number(req.params.id);
    const channelId = Number(req.params.channelId);
    const memberUserId = Number(req.params.userId);
    if (![verseId, channelId, memberUserId].every((value) => Number.isSafeInteger(value) && value > 0)) {
      return sendError(res, traceId, 400, "Invalid id");
    }
    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;
    let read;
    try {
      read = await verseModel.readChannelGrantStatus({ verseId, channelId, userId: memberUserId });
    } catch (readErr) {
      logError({ traceId, where: "readVerseChannelGrantHandler", req, err: readErr });
      return res.status(503).json({ error: "Channel access couldn't be read", code: "CHANNEL_GRANT_READ_FAILED", reason: "unavailable", traceId });
    }
    return res.json({
      grant: {
        channelId,
        userId: memberUserId,
        status: read.state,
        id: read.grant?.id != null ? String(read.grant.id) : null,
        revokedAt: read.grant?.revoked_at || null,
      },
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "readVerseChannelGrantHandler", req, err });
    return sendError(res, traceId, 500, "Failed to read channel access");
  }
}

// DELETE /verses/:id/channels/:channelId/grants/:userId   (VERSE-B6 C6-CH-GRANT)
// The owner withdraws a member's channel grant. The row is kept as history;
// the member's next read or write is decided by the channel policy alone.
export async function revokeVerseChannelGrantHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId = Number(req.params.id);
    const channelId = Number(req.params.channelId);
    const memberUserId = Number(req.params.userId);
    if (![verseId, channelId, memberUserId].every((value) => Number.isSafeInteger(value) && value > 0)) {
      return sendError(res, traceId, 400, "Invalid id");
    }
    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;
    const revoked = typeof verseModel.revokeChannelGrant === "function"
      ? await verseModel.revokeChannelGrant({ verseId, channelId, userId: memberUserId, revokerUserId: userId })
      : null;
    if (!revoked) return res.status(404).json({ error: "Channel grant not found", code: "CHANNEL_GRANT_NOT_FOUND", traceId });
    await recordVerseAuditEvent({
      verseId,
      actorUserId: userId,
      eventType: "channel_grant.revoked",
      entityType: "verse_chat_channel_grant",
      entityId: String(revoked.id),
      summary: "Channel access withdrawn",
      metadata: { channel_id: channelId, member_user_id: memberUserId },
    });
    return res.json({ revoked: true, grant: { id: String(revoked.id), channelId, userId: memberUserId, status: "revoked" }, traceId });
  } catch (err) {
    logError({ traceId, where: "revokeVerseChannelGrantHandler", req, err });
    return sendError(res, traceId, 500, "Failed to withdraw channel access");
  }
}

// DELETE /verses/:id/channels/:channelId  (soft archive)
export async function archiveVerseChannelHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId   = Number(req.params.id);
    const channelId = Number(req.params.channelId);
    if (!Number.isFinite(verseId) || !Number.isFinite(channelId)) {
      return sendError(res, traceId, 400, "Invalid id");
    }
    const verse = await _requireVerseOwner({ res, traceId, verseId, userId });
    if (!verse) return;
    const channel = await verseModel.getVerseChannelById({ channelId });
    if (!channel || Number(channel.verse_id) !== verseId) {
      return sendError(res, traceId, 404, "Channel not found");
    }
    if (typeof verseModel.archiveVerseChannel !== "function") {
      return sendError(res, traceId, 501, "Channel archive helper not present");
    }
    const archived = await verseModel.archiveVerseChannel({ channelId });
    // Verse Resources R3 — clean up this channel's resource links. Channel
    // placement lives ONLY in verse_resource_links; archiving the channel must
    // remove those links while leaving the verse-owned resource rows intact.
    // Non-fatal: a cleanup failure must not break the channel delete itself
    // (mirrors recipe side-effect convention). The helper is idempotent and a
    // no-op when the resource tables are absent.
    let resourceLinksRemoved = 0;
    try {
      const cleanup = await removeResourceLinksForScope({
        verseId,
        scopeType: "channel",
        scopeId: String(channelId),
        actor: { userId },
        reason: "channel_deleted",
      });
      resourceLinksRemoved = cleanup?.removed || 0;
    } catch (cleanupErr) {
      logError({ traceId, where: "archiveVerseChannelHandler.resourceCleanup", req, err: cleanupErr });
    }
    await recordVerseAuditEvent({
      verseId,
      actorUserId: userId,
      eventType: "channel.archived",
      entityType: "verse_chat_channel",
      entityId: String(channelId),
      summary: `Channel archived: #${channel?.slug || channelId}`,
      metadata: { room_id: channel?.room_id || null, resource_links_removed: resourceLinksRemoved },
    });
    return res.json({ channel: _serializeChannel(archived), traceId });
  } catch (err) {
    logError({ traceId, where: "archiveVerseChannelHandler", req, err });
    return sendError(res, traceId, 500, "Failed to archive channel");
  }
}

// GET /verses/:id/members
// Verse-wide membership rail. Members can read for the Channel Hub
// memberList block; non-members get 403 via _userCanReadVerse.
// MAIN-B5 C5-2.09: is this Verse anonymous to the requester? Errors hide the owner.
async function ownerHiddenFromRequester(verseId, userId) {
  try {
    const card = await loadVerseCard(verseId, userId);
    return !card || (!card.isOwner && card.anonymous === true);
  } catch (err) {
    logger.warn({ err, verseId, where: "listVerseMembershipsHandler.anonymity" }, "Verse anonymity unreadable; owner id withheld");
    return true;
  }
}

export async function listVerseMembershipsHandler(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    const verseId = Number(req.params.id);
    if (!Number.isFinite(verseId)) return sendError(res, traceId, 400, "Invalid verse id");

    const access = await _userCanReadVerse({ verseId, userId, includeMetadata: true });
    if (!access.ok) return sendError(res, traceId, access.code, access.error);

    if (typeof verseModel.listVerseMembershipsForRail !== "function") {
      return res.json({ members: [], traceId });
    }
    // Phase 4 owner directory can opt into historical rows so kicked/banned
    // member history remains reachable. The default response is unchanged for
    // member rails and non-owner callers.
    const includeHistorical = access.isOwner === true && req.query.include_historical === "true";
    // VERSE-B6S2 (S20, CP-04): an operator (the owner, or a role carrying
    // `verse.members.moderate`) sees each member's running timeout; nobody else
    // receives the field.
    const requester = resolveVerseActor({
      viewerUserId: userId,
      ownerUserId: access.verse?.owner_user_id ?? null,
      membership: access.membership ?? null,
      membershipRole: access.isOwner === true ? "owner" : (access.role ?? null),
      customRoles: access.verse?.governance?.roles ?? null,
    });
    const includeRestriction = access.isOwner === true || can(requester, VERSE_CAPABILITY.MEMBERS_MODERATE);
    const rows = await verseModel.listVerseMembershipsForRail({ verseId, includeHistorical, includeRestriction });
    // Mark owner explicitly (defensive — role column drives this normally).
    const ownerId = Number(access.verse?.owner_user_id);

    // blueprint §6 — for Channel Hub Verses, project optional fields
    // through `publicFields` for any row that isn't the requester's own
    // membership. The self-row keeps its full surface so the overlay can
    // open in self-edit mode without an extra fetch.
    let railPolicy = null;
    try {
      const identity = await resolveChannelHubRuntimeIdentity(verseId);
      if (identity.isChannelHub) railPolicy = identity.policy;
      else if (!identity.known) railPolicy = CHANNEL_HUB_DEFAULT_POLICY;
    } catch (identityErr) {
      logger.warn({ err: identityErr, verseId, where: "listVerseMembershipsHandler.recipeIdentity" }, "Member projection identity unavailable; using narrow policy");
      railPolicy = CHANNEL_HUB_DEFAULT_POLICY;
    }
    const publicSet = railPolicy ? new Set(railPolicy.publicFields || []) : null;

    // MAIN-B5 C5-2.09 (B5-2.09.2, owner C11/C15): to a member outside the
    // owner's profile post audience the Verse is anonymous, so the rail never
    // sends the owner's Main account id (nor the identifier built from it).
    // Their Verse persona stays as the Verse shows it. Decided in Main; fails closed.
    const ownerHidden = await ownerHiddenFromRequester(verseId, userId);
    const members = (rows || []).map((m) => {
      const out = {
        ...m,
        role: m.role === "owner" || Number(m.id) === ownerId ? "owner" : m.role,
      };
      if (publicSet && Number(m.id) !== Number(userId)) {
        if (!publicSet.has("banner")) out.banner_url = null;
        if (!publicSet.has("bio"))    out.bio = "";
        if (!publicSet.has("links"))  out.links = [];
      }
      if (ownerHidden && Number(m.id) === ownerId) {
        out.id = null;
        if (out.metadata?.identifier === `ch-${verseId}-${ownerId}`) out.metadata = { ...out.metadata, identifier: `ch-${verseId}-owner` };
      }
      return out;
    });
    return res.json({ members, owner_user_id: ownerHidden ? null : ownerId, include_historical: includeHistorical, traceId });
  } catch (err) {
    logError({ traceId, where: "listVerseMembershipsHandler", req, err });
    return sendError(res, traceId, 500, "Failed to list verse members");
  }
}

// ─────────────────────────────────────────────────────────────────────
// Referrals — any Rora account may bring someone to a PUBLIC Verse
// ─────────────────────────────────────────────────────────────────────

/**
 * `unlisted` is deliberately excluded alongside `invite_only`.
 *
 * It is tempting to allow it — an unlisted Verse is reachable by anyone
 * holding the link, so a referral would "work". But unlisted means the owner
 * chose not to be found, and a referral system is a discovery mechanism: it
 * exists to put the Verse in front of people who were not looking for it.
 * Handing that to every member of an unlisted Verse would quietly undo the
 * only thing unlisted does.
 */
function verseAcceptsReferrals(verse) {
  return String(verse?.visibility || "").trim().toLowerCase() === "public"
    && String(verse?.status || "").trim().toLowerCase() === "active";
}

/**
 * POST /verses/:id/referrals — get (or mint) the caller's referral link.
 *
 * NOT owner-gated, and that is the whole point: `verse.access.manage` governs
 * who may hand out ACCESS, and a public Verse grants access to everyone
 * already. What this hands out is credit. The only gates are that the Verse
 * actually is public and active, and that the caller is signed in — because an
 * anonymous referral has nobody to attribute.
 *
 * Idempotent. A person's link to a Verse is durable, so a second call returns
 * the first code rather than orphaning a link already pasted somewhere.
 */
export async function createVerseReferral(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    if (!Number.isFinite(verseId) || verseId <= 0) {
      return sendError(res, traceId, 400, "Invalid verse id");
    }
    const verse = await verseModel.fetchVerseById(verseId);
    if (!verse) return sendError(res, traceId, 404, "Verse not found");

    // Track A / A2a (R3) — an outreach draft is never referrable. It is
    // invite_only (so the check below already refuses it); this is the
    // explicit second barrier, answered with the same not-public response.
    if (!verseAcceptsReferrals(verse)
      || await outreachDraftGuard.hidesVerse({ verseId, slug: verse.slug, ownerId: verse.owner_user_id })) {
      return res.status(403).json({
        error: "This Verse is not public, so it cannot be referred. Ask the owner for an invite.",
        code: "VERSE_NOT_PUBLIC",
        traceId,
      });
    }

    // 12 bytes ≈ 16 base64url characters. Shorter than an invite token on
    // purpose: this one is pasted into conversations by hand and unlocks
    // nothing, so length buys nothing but friction.
    const code = crypto.randomBytes(12).toString("base64url");
    const referral = await verseModel.ensureVerseReferral({
      verseId,
      referrerUserId: userId,
      code,
    });

    const slug = verse.slug || String(verseId);
    // Same origin resolution as the invite link, so a referral and an invite
    // cannot disagree about what this deployment's public origin is.
    const referral_url = absoluteLink(
      linkOriginForRequest(req),
      `/main/${encodeURIComponent(slug)}/preview?ref=${encodeURIComponent(referral.code)}`,
    );

    const conversions = await verseModel.countVerseReferralConversions(referral.id).catch(() => 0);

    return res.status(200).json({
      code: referral.code,
      referral_url,
      verse_id: verseId,
      verse_slug: slug,
      created_at: referral.created_at,
      conversions,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "createVerseReferral", req, err });
    return sendError(res, traceId, 500, "Failed to create a referral link");
  }
}

/**
 * GET /verses/:id/referrals/mine — the caller's own link and its credit.
 * Returns `null` rather than minting: reading how you are doing should not
 * create a link you never asked to share.
 */
export async function getMyVerseReferral(req, res) {
  const traceId = getTraceId(req, res);
  try {
    const userId = req.user?.id;
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    const verseId = Number(req.params.id);
    if (!Number.isFinite(verseId) || verseId <= 0) {
      return sendError(res, traceId, 400, "Invalid verse id");
    }
    const referral = await verseModel.fetchVerseReferral({ verseId, referrerUserId: userId });
    if (!referral) return res.json({ referral: null, traceId });

    const verse = await verseModel.fetchVerseById(verseId);
    const slug = verse?.slug || String(verseId);
    return res.json({
      referral: {
        code: referral.code,
        referral_url: absoluteLink(
          linkOriginForRequest(req),
          `/main/${encodeURIComponent(slug)}/preview?ref=${encodeURIComponent(referral.code)}`,
        ),
        created_at: referral.created_at,
        conversions: await verseModel.countVerseReferralConversions(referral.id).catch(() => 0),
      },
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "getMyVerseReferral", req, err });
    return sendError(res, traceId, 500, "Failed to read your referral link");
  }
}

/**
 * Credit a referral at the moment a membership actually appears.
 *
 * Called from the join path, never from the click. A code that is claimed on
 * arrival would count everyone who opened the preview and left, which is not
 * a referral — it is a page view wearing one's name.
 *
 * Best-effort by construction: the person is already in the Verse, and no
 * failure here may undo or block that. Every refusal below is silent for the
 * same reason, and none of them is an error the joiner should ever see.
 */
export async function creditVerseReferral({ code, verseId, joinedUserId }) {
  const clean = String(code || "").trim();
  if (!clean || !Number.isFinite(Number(verseId)) || !Number.isFinite(Number(joinedUserId))) return null;

  try {
    const referral = await verseModel.fetchVerseReferralByCode(clean);
    if (!referral) return null;
    // A code minted for another Verse is not a referral to this one.
    if (Number(referral.verse_id) !== Number(verseId)) return null;
    // Self-referral earns nothing. Without this, sharing your own link and
    // then joining your own Verse from a second tab is a conversion.
    if (Number(referral.referrer_user_id) === Number(joinedUserId)) return null;

    return await verseModel.recordVerseReferralConversion({
      referralId: referral.id,
      verseId: Number(verseId),
      joinedUserId: Number(joinedUserId),
    });
  } catch (err) {
    logger.warn(
      { err, code: clean, verseId, joinedUserId, context: "verse.creditVerseReferral" },
      "Referral attribution failed; the join itself is unaffected"
    );
    return null;
  }
}
