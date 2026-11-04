// SELF-VERSE REBUILD — Phase 8 Control-Plane Module
// Owner: self-verse-only (control-plane authoring engine)
// Policy: Assembles the full control-plane snapshot for the owner control
//   room. Reads the verse row, the live manifest, governance, declared
//   behaviors, member/room counts, and merges them through the registry
//   in `controlTaxonomy.js` and the posture model in
//   `roraAssistanceModel.js`. The output is the canonical shape the
//   frontend consumes — Codex's UI must not re-derive it from raw rows.
//
//   The service is read-only. No mutation paths live here.
// See: docs/self-verse-rebuild/phase-8/PHASE_8_LOGIC_HANDOFF_FOR_CODEX.md
//   §8 Manifest / Capabilities / Limits Model
//   §9 Control Room Information Architecture

import { createRequire } from "module";
import * as verseModel from "../verseModel.js";
import { normalizeVerseGovernance } from "../verseGovernance.js";
import {
  CONTROL_REGISTRY,
  CONTROL_ROLES,
  CONTROL_EXPRESSIONS,
  SAFETY_CLASSES,
  summarizeControlPermissions,
} from "./controlTaxonomy.js";
import { buildRoraAssistancePosture } from "./roraAssistanceModel.js";
import { buildVerseSupportAttachment } from "./roraSupportCatalog.js";
import { loadSupportPolicy } from "./supportPolicyStore.js";
import { listOwnerAuditEvents } from "./ownerAuditService.js";
import { getVerseAnalyticsSummary } from "../services/verseAnalyticsService.js";
import { getModerationSummary } from "../services/verseModerationService.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import { INSTANCE_TELEMETRY_CLASSIFICATION } from "../../roraArch/services/analyticsInstanceContext.js";
import { getResourceStatusSummary } from "../resources/verseResourceModel.js";
import { configCoreModel } from "../configCore/configCoreModel.js";
import { canonicalToCompilerInput } from "../configCore/legacyTranslator.js";
import { getRolloutFlags } from "../configCore/rolloutFlags.js";

const require = createRequire(import.meta.url);
const { getBehaviorPolicyDefaults } = require("../templateCompiler/behaviorContract.cjs");

// ── Owner authorization (instance-aware) ─────────────────────────────────

export class ControlPlaneAuthError extends Error {
  constructor(code, status, message) {
    super(message);
    this.code   = code;
    this.status = status;
  }
}

export async function requireVerseOwner({ verseId, userId }) {
  if (!Number.isFinite(Number(userId))) {
    throw new ControlPlaneAuthError("UNAUTHORIZED", 401, "Unauthorized");
  }
  if (!Number.isFinite(Number(verseId))) {
    throw new ControlPlaneAuthError("INVALID_VERSE_ID", 400, "Invalid verse id");
  }
  const verse = await verseModel.fetchVerseById(verseId);
  if (!verse) {
    throw new ControlPlaneAuthError("VERSE_NOT_FOUND", 404, "Verse not found");
  }
  if (Number(verse.owner_user_id) !== Number(userId)) {
    throw new ControlPlaneAuthError("NOT_VERSE_OWNER", 403, "Only the verse owner can access this surface");
  }
  return verse;
}

// ── Manifest summary ─────────────────────────────────────────────────────

function buildManifestSummary(manifest) {
  if (!manifest || typeof manifest !== "object") {
    return {
      available: false,
      reason: "Verse pre-dates Phase 5 manifest contract; control room cannot summarize.",
    };
  }
  return {
    available:        true,
    manifestVersion:  manifest.manifestVersion || null,
    kind:             manifest.kind || null,
    family:           manifest.family || null,
    verseType:        manifest.verseType || null,
    identity: {
      slug:        manifest.identity?.slug    || null,
      name:        manifest.identity?.name    || null,
      tone:        manifest.identity?.tone    || null,
      tagline:     manifest.identity?.tagline || null,
      description: manifest.identity?.description || null,
    },
    privacy:          manifest.privacy || "invite_only",
    runtime: {
      archetype:            manifest.runtime?.archetype            || null,
      styleProfile:         manifest.runtime?.styleProfile         || null,
      defaultSurface:       manifest.runtime?.defaultSurface       || null,
      feedFamily:           manifest.runtime?.feedFamily           || null,
      feedLayoutFamily:     manifest.runtime?.feedLayoutFamily     || null,
      feedFocusMode:        manifest.runtime?.feedFocusMode        || null,
      feedCompositionMode:  manifest.runtime?.feedCompositionMode  ?? null,
      layoutPreset:         manifest.runtime?.layoutPreset         || null,
      useDrawer:            manifest.runtime?.useDrawer === true,
      navbarPreset:         manifest.runtime?.navbarPreset         || null,
    },
    capabilities: {
      boards:         manifest.capabilities?.boards         === true,
      chatRoom:       manifest.capabilities?.chatRoom       === true,
      discoveryRail:  manifest.capabilities?.discoveryRail  === true,
      gathering:      manifest.capabilities?.gathering      === true,
      resources:      true,
    },
    surfaces:         Array.isArray(manifest.surfaces) ? manifest.surfaces.slice() : [],
    behaviors:        summarizeBehaviors(manifest.behaviors),
  };
}

function summarizeBehaviors(behaviors) {
  if (!Array.isArray(behaviors)) return [];
  return behaviors.map((b) => ({
    id:     b?.id     || null,
    kind:   b?.kind   || null,
    policy: b?.policy && typeof b.policy === "object" ? { ...b.policy } : null,
    humanReadable: humanReadableBehavior(b),
  }));
}

function humanReadableBehavior(b) {
  if (!b || typeof b !== "object" || !b.id) return null;
  const p = b.policy || {};
  switch (b.id) {
    case "feed.sort": {
      const allowed = Array.isArray(p.allowedSorts) ? p.allowedSorts.join(", ") : "—";
      return `Feed sorts by ${p.defaultSort || "—"} by default; allowed: ${allowed}.`;
    }
    case "chat.presence":
      return `Chat presence: poll every ${p.pollMs ?? "—"}ms, heartbeat every ${p.heartbeatMs ?? "—"}ms.`;
    case "navigation.drawer": {
      const promote = Array.isArray(p.promoteTypes) ? p.promoteTypes.join(", ") : "—";
      return `Drawer promotes: ${promote}.`;
    }
    case "feed.contentEmphasis":
      return `Feed emphasis: ${p.emphasis || "—"} (media weight ${p.mediaWeight ?? "—"}).`;
    case "feed.discoveryPosture":
      return `Discovery rail: ${p.rail || "—"} on ${p.surface || "—"}, max ${p.maxItems ?? 0} items.`;
    case "board.ordering":
      return `Boards order by ${p.defaultOrder || "—"} default; member resort ${p.allowMemberSort ? "allowed" : "disabled"}.`;
    case "community.conversationPosture":
      return `Conversation posture: ${p.posture || "—"} (${p.surfacingPolicy || "—"}).`;
    case "member.onboardingPosture":
      return `Onboarding: ${p.posture || "—"}; bio ${p.requireBio ? "required" : "optional"}; landing on ${p.defaultLanding || "—"}.`;
    // PHASE 10B-A3 Task 3 — verse-wide policy projections.
    case "verse.healthPosture":
      return `Health surfacing: ${p.posture || "—"}; trips at ${p.degradedThreshold || "—"}; admin policy ${p.includeAdminPolicy ? "included" : "hidden"}.`;
    case "verse.maintenancePosture":
      return `Maintenance surfacing: ${p.posture || "—"}; ${p.lockWritesOnTakeover ? "writes locked" : "writes allowed"} during takeover; ${p.noticeMinutes ?? "—"}min notice.`;
    case "verse.errorRecovery":
      return `Errors: ${p.posture || "—"}; ${p.retryAttempts ?? "—"} retries; escalate after ${p.escalateAfter ?? "—"}.`;
    case "verse.ownerGuidance":
      return `Owner guidance: ${p.posture || "—"} via ${p.preferredChannel || "—"}; ${p.digestFrequency || "—"} digest.`;
    case "verse.growthPosture":
      return `Growth: ${p.posture || "—"}; scale-help ${p.acceptScaleHelp ? "accepted" : "declined"}.`;
    case "verse.integrityPosture":
      return `Integrity: ${p.posture || "—"}; auto-quarantine ${p.autoQuarantine ? "on" : "off"}; member reports weighted ${p.memberReportWeight || "—"}.`;
    default:
      return null;
  }
}

// ── Capabilities + artifact counts ───────────────────────────────────────

async function buildCapabilitySummary({ verseId, manifest }) {
  const caps = manifest?.capabilities || {};
  const [activeRooms, totalRooms, totalBoards, resourceStatus] = await Promise.all([
    safeCount(() => verseModel.countActivePublicRooms({ verseId })),
    safeCount(() => verseModel.countVerseRooms({ verseId })),
    safeCount(() => verseModel.countVerseBoards(verseId)),
    safeValue(() => getResourceStatusSummary({ verseId }), null),
  ]);

  return {
    boards: {
      active:  caps.boards === true,
      artifactCount: totalBoards,
      artifactCountAvailable: totalBoards != null,
    },
    chatRoom: {
      active:                 caps.chatRoom === true,
      artifactCount:          totalRooms,
      activeArtifactCount:    activeRooms,
      artifactCountAvailable: totalRooms != null && activeRooms != null,
    },
    discoveryRail: {
      active: caps.discoveryRail === true,
    },
    gathering: {
      active: caps.gathering === true,
      // No gatherings model exists yet.
      artifactCount: null,
      artifactCountAvailable: false,
      reason: "Gathering surface not implemented yet.",
    },
    resources: {
      active: resourceStatus?.available === true,
      artifactCount: resourceStatus?.totalResources ?? null,
      activeArtifactCount: resourceStatus?.activeResources ?? null,
      archivedArtifactCount: resourceStatus?.archivedResources ?? null,
      removedArtifactCount: resourceStatus?.removedResources ?? null,
      channelLinkedArtifactCount: resourceStatus?.channelLinkedResources ?? null,
      privateFileCount: resourceStatus?.privateFileResources ?? null,
      publicFileCount: resourceStatus?.publicFileResources ?? null,
      artifactCountAvailable: resourceStatus?.available === true,
      reason: resourceStatus?.available === true
        ? null
        : (resourceStatus?.reason || "Verse Resource tables/status are unavailable."),
      status: {
        tablesAvailable: resourceStatus?.tables?.resources === true && resourceStatus?.tables?.links === true,
        resourceTableAvailable: resourceStatus?.tables?.resources === true,
        linkTableAvailable: resourceStatus?.tables?.links === true,
        apiAvailable: resourceStatus?.apiAvailable === true,
        // R6: signed/private file storage is implemented (storageMode
        // "signed_private"). publicSafeStorage stays true because legacy/public
        // files remain supported in parallel.
        storageMode: resourceStatus?.storageMode || "signed_private",
        publicSafeStorage: resourceStatus?.publicSafeStorage !== false,
        privateFilesAvailable: resourceStatus?.privateFilesAvailable === true,
        privateStorageProvisioned: resourceStatus?.privateStorageProvisioned === true,
        privateStorageBucket: resourceStatus?.privateStorageBucket || null,
        signedUrlTtlSeconds: resourceStatus?.signedUrlTtlSeconds ?? null,
        firstRuntimeAdapter: resourceStatus?.firstRuntimeAdapter || "channel_hub",
        // HC-R2 — Open Hours + Hearth now reuse the certified Resource Core, so
        // the runtime is no longer Channel-Hub-only.
        runtimeAdapters: resourceStatus?.runtimeAdapters || ["channel_hub", "open_hours", "hearth"],
        moderationEnabled: resourceStatus?.moderationEnabled !== false,
      },
    },
  };
}

async function safeCount(fn) {
  try {
    const v = await fn();
    return (typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v)))
      && Number.isSafeInteger(Number(v)) && Number(v) >= 0 ? Number(v) : null;
  } catch {
    return null;
  }
}

async function safeValue(fn, fallback = null) {
  try {
    const v = await fn();
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
}

// ── Metrics ──────────────────────────────────────────────────────────────

async function buildMetrics({ verseId, userId }) {
  const [members, rooms, content, lastActivityAt] = await Promise.all([
    safeCount(() => verseModel.countActiveMembers(verseId)),
    safeCount(() => verseModel.countActiveRooms(verseId)),
    safeValue(() => verseModel.readVersePostMetrics(verseId, { viewerId: userId })),
    safeValue(() => verseModel.fetchVerseLastActivityAt(verseId), null),
  ]);

  return {
    members: {
      value:     members,
      available: members != null,
    },
    activeRooms: {
      value:     rooms,
      available: rooms != null,
    },
    totalPostLikes: {
      value:     content?.likeCount ?? null,
      available: content != null,
      scope:     "released_readable",
    },
    lastActivityAt: {
      value:     lastActivityAt,
      available: lastActivityAt != null,
      reason:    lastActivityAt == null ? "No chat or post activity recorded yet." : null,
    },
    activeMembers: {
      value:     null,
      available: false,
      reason:    "DAU/WAU not computable from current schema; defer until a telemetry event source exists.",
    },
    posts: {
      value:     content?.postCount ?? null,
      available: content != null,
      scope:     "released_readable",
    },
    moderationQueueSize: {
      value:     null,
      available: false,
      reason:    "Moderation queue read endpoint not yet exposed for owner panel.",
    },
  };
}

// ── Limits ──────────────────────────────────────────────────────────────

function buildLimits() {
  return {
    identity: {
      nameMaxLength:        40,
      taglineMaxLength:     100,
      descriptionMaxLength: 300,
      slugPattern:          "^[a-z0-9-]+$",
    },
    behavior: {
      chatPresence: {
        pollMsFloor:      1000,
        heartbeatMsFloor: 5000,
        note:             "Rora may impose higher floors for verse health.",
      },
      feedSort: {
        allowedValues: ["trending", "latest"],
      },
    },
    rooms: {
      // No hard cap currently enforced server-side. If/when a cap is
      // introduced, surface it here.
      maxRoomsPerVerse: null,
      maxRoomsPerVerseAvailable: false,
      reason: "No room cap enforced today.",
    },
  };
}

// ── Per-control rendering with current values + safety chips ────────────

function readBuilderValue(builderConfig, path) {
  const parts = path.split(".").filter(Boolean);
  let cur = builderConfig;
  for (const part of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[part];
  }
  return cur;
}

function readGovernanceValue(governance, path) {
  return readBuilderValue(governance, path);
}

function buildControlsView({ verse, manifest, governance, effectiveBuilder }) {
  // Gate I (§14): for a canonical Verse the control "current values" are the
  // EFFECTIVE canonical values (canonicalToCompilerInput(config)), NEVER the
  // frozen verses.builder_config. `effectiveBuilder` is supplied by the caller
  // for canonical rows; legacy/pinned/predefined fall back to builder_config.
  const builder = effectiveBuilder || verse?.builder_config || {};
  const out = [];

  for (const ctrl of CONTROL_REGISTRY) {
    let currentValue;
    let valueAvailable = true;

    switch (ctrl.pathRoot) {
      case "builder_config":
        currentValue = readBuilderValue(builder, ctrl.path);
        break;
      case "governance":
        currentValue = readGovernanceValue(governance, ctrl.path);
        break;
      case "manifest":
        currentValue = readBuilderValue(manifest || {}, ctrl.path);
        break;
      case "manifest.behaviors": {
        const id = ctrl.path;
        const entry = Array.isArray(manifest?.behaviors)
          ? manifest.behaviors.find((b) => b?.id === id)
          : null;
        if (entry) {
          currentValue = entry.policy || null;
        } else {
          // Fall back to the registry default so the UI can still render
          // the control honestly.
          try {
            currentValue = getBehaviorPolicyDefaults(id);
          } catch {
            currentValue = null;
          }
        }
        break;
      }
      case "verse":
        currentValue = verse?.[ctrl.path];
        break;
      case "external":
      case "lifecycle":
        currentValue = null;
        valueAvailable = false;
        break;
      default:
        currentValue = null;
        valueAvailable = false;
    }

    out.push({
      id:             ctrl.id,
      label:          ctrl.label,
      description:    ctrl.description,
      layer:          ctrl.layer,
      role:           ctrl.role,
      expression:     ctrl.expression,
      safetyClass:    ctrl.safetyClass,
      pathRoot:       ctrl.pathRoot,
      path:           ctrl.path,
      currentValue:   currentValue ?? null,
      valueAvailable,
      bounds:         ctrl.bounds || null,
      irreversible:   ctrl.irreversible === true,
      ownerMutable:   ctrl.expression === CONTROL_EXPRESSIONS.CONTROL
                      && (ctrl.role === CONTROL_ROLES.OWNER || ctrl.role === CONTROL_ROLES.OWNER_REQUESTS),
    });
  }

  return out;
}

// ── Audit ────────────────────────────────────────────────────────────────
//
// PHASE 11A Task 2 — owner audit is now durable. We delegate to
// `listOwnerAuditEvents` from `ownerAuditService.js`, which reads from
// the `verse_owner_audit_events` table. On read failure the service
// returns `{ available: false, reason }`, preserving the honest
// unavailable state the owner control room contract expects.

// ── Instance telemetry (Phase 6 — honest Channel Hub / self-verse truth) ──
//
// SELF-VERSE MVP REPAIR — Phase 6. The owner control room must report TRUE
// Channel Hub counts (rooms, channels, messages, recipe instance, moderation
// readiness, analytics availability) or an explicit unavailable/0-with-evidence
// state — never a faked success. Message counts join through room/channel ids
// (verse_chat_messages has no verse_id). The block also carries the canonical
// instance identity so two self-verses sharing `aesthetic_club` stay distinct.

async function buildInstanceTelemetry({ verseId, capabilities }) {
  const [analytics, moderation, recipeInstance] = await Promise.all([
    safeValue(() => getVerseAnalyticsSummary({ verseId, window: "all" }), null),
    safeValue(() => getModerationSummary({ verseId }), null),
    safeValue(() => getActiveRecipeInstanceForVerse(verseId), null),
  ]);

  const metrics = analytics?.metrics || {};
  const instance = analytics?.instance || null;
  const chatRoom = capabilities?.chatRoom || {};

  const messages = metrics.messages || { available: false, value: 0 };
  const recipeMessages = metrics.recipe_messages || { available: false, value: 0 };
  const channels = metrics.channels || { available: false, value: 0 };
  const activeSenders = metrics.active_senders || { available: false, value: 0 };

  // Moderation readiness = can we read the moderation backend for this verse?
  const moderationReadiness = {
    available: moderation?.available !== false,
    openReports: Number(moderation?.open_reports || 0),
    reviewingReports: Number(moderation?.reviewing_reports || 0),
    escalatedReports: Number(moderation?.escalated_reports || 0),
    reason: moderation?.available === false
      ? "Moderation backend (verse_moderation_reports) not available in this environment."
      : null,
  };

  const analyticsAvailability = {
    available: messages.available === true,
    reason: messages.available === true
      ? null
      : "Message metrics unavailable: chat rooms table unreadable in this environment.",
  };

  return {
    instance: instance
      ? {
          verseId: instance.verseId,
          slug: instance.slug,
          templateKey: instance.templateKey,
          legacyVerseKey: instance.legacyVerseKey,
          recipeKey: instance.recipeKey,
          recipeInstanceId: instance.recipeInstanceId,
          isPredefined: instance.isPredefined,
          route: instance.route,
          navTarget: instance.navTarget,
          scopeKey: instance.metricScope?.scopeKey ?? null,
        }
      : null,
    recipeInstanceId: recipeInstance?.id != null ? String(recipeInstance.id) : (instance?.recipeInstanceId ?? null),
    recipeKey: recipeInstance?.recipe_key || instance?.recipeKey || null,
    roomCount: {
      value: Number(chatRoom.activeArtifactCount ?? chatRoom.artifactCount ?? 0),
      total: Number(chatRoom.artifactCount ?? 0),
      available: chatRoom.artifactCountAvailable === true,
      metricClass: INSTANCE_TELEMETRY_CLASSIFICATION.roomCount,
    },
    channelCount: {
      value: Number(channels.value || 0),
      available: channels.available === true,
      metricClass: INSTANCE_TELEMETRY_CLASSIFICATION.channelCount,
    },
    // H15 — `state` and `reason` are forwarded, not dropped. The analytics
    // service now distinguishes "couldn't read" from "this Verse has no such
    // thing"; this block is the hop where that distinction reached the owner
    // control room, and it used to end here.
    messageCount: {
      value: Number(messages.value || 0),
      available: messages.available === true,
      state: messages.state || (messages.available === true ? "ok" : "unavailable"),
      reason: messages.reason || null,
      error: messages.error || null,
      evidence: messages.available === true
        ? "counted via verse_chat_rooms.verse_id → room_id join (not verse_chat_messages.verse_id)"
        : null,
      metricClass: INSTANCE_TELEMETRY_CLASSIFICATION.messageCount,
    },
    recipeMessageCount: {
      value: Number(recipeMessages.value || 0),
      available: recipeMessages.available === true,
      state: recipeMessages.state || (recipeMessages.available === true ? "ok" : "unavailable"),
      reason: recipeMessages.available === true ? null : (recipeMessages.reason || "No active recipe instance / messages not recipe-stamped."),
      metricClass: INSTANCE_TELEMETRY_CLASSIFICATION.recipeMessageCount,
    },
    activeSenderCount: {
      value: Number(activeSenders.value || 0),
      available: activeSenders.available === true,
      state: activeSenders.state || (activeSenders.available === true ? "ok" : "unavailable"),
      reason: activeSenders.reason || null,
      metricClass: INSTANCE_TELEMETRY_CLASSIFICATION.activeSenderCount,
    },
    moderationReadiness,
    analyticsAvailability,
  };
}

// ── Public API ──────────────────────────────────────────────────────────

export async function buildOwnerControlOverview({ verseId, userId }) {
  const verse = await requireVerseOwner({ verseId, userId });

  const manifest   = verse?.compiled_payload?.manifest || null;
  const governance = normalizeVerseGovernance(verse?.governance);
  const rora       = buildRoraAssistancePosture(governance);

  const [capabilities, metrics] = await Promise.all([
    buildCapabilitySummary({ verseId, manifest }),
    buildMetrics({ verseId, userId }),
  ]);

  const manifestSummary = buildManifestSummary(manifest);
  const limits          = buildLimits();
  // Gate I (§14): a canonical Verse's owner-control "current values" must reflect
  // canonical config (the effective authority), NOT the frozen builder_config.
  // Read canonical authority ONLY (never merges/falls through) and derive the
  // effective compiler-input. Provider-flag-gated; legacy rows keep builder_config.
  let effectiveBuilder = null;
  if (getRolloutFlags().canonicalProviderEnabled) {
    try {
      const cfg = await configCoreModel.readVerseConfigFull(verseId);
      if (cfg && cfg.config_authority === "canonical" && cfg.config) {
        effectiveBuilder = canonicalToCompilerInput(cfg.config);
      }
    } catch { /* read-only; on failure fall back to stored builder_config below */ }
  }
  const controls        = buildControlsView({ verse, manifest, governance, effectiveBuilder });
  const permissions     = summarizeControlPermissions();
  const audit           = await listOwnerAuditEvents({ verseId, limit: 25 });
  // PHASE 10B-A2 Task 5 — Verse Support Attachment Contract. The owner
  // control room exposes which Rora platform services are currently
  // attached to this verse, alongside the assistance posture summary.
  // PHASE 10B-A3 Task 5 — admin overlay applied. The privilege portal
  // can flip a service's platform policy; the overlay flows through
  // here so owner control-room state matches the live admin overlay.
  const supportAttachment = buildVerseSupportAttachment(verse, {
    adminPolicy: await loadSupportPolicy(),
  });

  // Phase 6 — honest instance telemetry (truthful Channel Hub / self-verse
  // counts or explicit unavailable states), computed after capabilities so the
  // room counts are reused rather than re-queried.
  const instanceTelemetry = await buildInstanceTelemetry({ verseId, capabilities });
  const instance = instanceTelemetry.instance;

  return {
    verse: {
      id:             verse.verse_id,
      slug:           verse.slug,
      templateKey:    verse.template_key,
      // Canonical instance identity (Phase 6) — self-verses are never their
      // template key; carry the distinct recipe/route coordinates.
      legacyVerseKey: instance?.legacyVerseKey ?? null,
      recipeKey:      instance?.recipeKey ?? instanceTelemetry.recipeKey ?? null,
      recipeInstanceId: instance?.recipeInstanceId ?? instanceTelemetry.recipeInstanceId ?? null,
      scopeKey:       instance?.scopeKey ?? null,
      route:          instance?.route ?? null,
      navTarget:      instance?.navTarget ?? null,
      visibility:     verse.visibility,
      status:         verse.status,
      isPredefined:   verse.is_predefined === true,
      ownerUserId:    verse.owner_user_id,
      payloadVersion: verse.payload_version || 1,
    },
    manifest:           manifestSummary,
    governance,
    rora,
    supportAttachment,
    instanceTelemetry,
    capabilities,
    metrics,
    limits,
    controls,
    permissions,
    audit,
    classes: {
      // Echoed so the frontend can render chips without re-importing
      // backend constants.
      HOT:              SAFETY_CLASSES.HOT,
      GUARDED:          SAFETY_CLASSES.GUARDED,
      STAGED:           SAFETY_CLASSES.STAGED,
      MIGRATION_BOUND:  SAFETY_CLASSES.MIGRATION_BOUND,
      LOCKED:           SAFETY_CLASSES.LOCKED,
      RORA_RESERVED:    SAFETY_CLASSES.RORA_RESERVED,
    },
  };
}
