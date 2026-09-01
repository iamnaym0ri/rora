// SELF-VERSE REBUILD — PHASE 10B-A3 Task 1
// Owner: self-verse-only (control-plane authoring engine)
// Policy: Authoritative catalog of Rora platform support services that a
//   verse can attach to. Each service entry is a full definition — not a
//   pretty label. The catalog is the single source consulted by:
//     - controlOverviewService (owner control-room snapshot)
//     - the privilege admin portal (`/admin/support-services`)
//     - buildVersePreviewPayload (preview surfaces what is automatic vs.
//       owner-mutable vs. admin-managed at create time)
//
//   Each service declares:
//     id              — stable identifier (RORA_SERVICE_KINDS)
//     label           — owner-facing label
//     description     — owner-facing one-liner
//     category        — grouping for the control room
//     owningArchitecture — always "rora_platform"
//     implementationStatus — honest state of the underlying machinery:
//                       active | partial | future | unavailable
//     mode            — owner attachment mode: auto | opt_in | requested
//                       | view_only
//     ownerInteraction — concrete UI verb owner sees:
//                       toggle | request | configure | view_only | locked
//     adminInteraction — what admins can do via the privilege portal:
//                       observe | configure_policy | approve_requests
//                       | platform_control
//     roraAuthority   — who is in charge of this service:
//                       required | approve_required | platform_managed
//                       | owner_mutable_within_bounds
//     permissionScopes — capability tokens the service holds when
//                       attached: subset of SUPPORT_PERMISSION_SCOPES
//     ownerField      — governance dot-path the owner mutates (when any)
//     backingFile     — repo path to the implementation (or "future")
//     currentLimitations — honest list of known gaps
//     failureModes    — declared failure outcomes (not invented)
//     controlRoomDisplay — owner-control-room hint string
//     adminPortalDisplay — admin-portal hint string
//     isActive(ctx)   — predicate over { verse, governance, adminPolicy }
//                       → returns true when the service is attached to
//                       this verse RIGHT NOW
//     serviceState(ctx) → enabled | disabled | degraded | future
//                       | unavailable — finer-grained outcome
//     rationale(ctx)  → short string explaining the state
//
//   Predefined verses (no manifest) attach to the AUTO services and the
//   visibility-driven services only — opt-in / requested entries are
//   reported as "locked" on those rows because predefined verses do not
//   carry governance flags.
//
// This catalog deliberately overlaps with `roraAssistanceModel.js`:
//   - `roraAssistanceModel` projects governance into the five owner-facing
//     posture surfaces.
//   - This catalog enumerates *every* Rora platform service a verse can
//     attach to, including services with no owner-facing posture (e.g.
//     content delivery, platform safety floor) and services that are
//     admin-managed (e.g. admin intervention, scale health support).

import { isVerseModerationAssistEnabled, normalizeVerseGovernance } from "../verseGovernance.js";

// --- Enums --------------------------------------------------------------

export const RORA_SERVICE_KINDS = Object.freeze({
  PLATFORM_SAFETY_FLOOR:  "platform_safety_floor",
  POLICY_ENFORCEMENT:     "policy_enforcement",
  CONTENT_DELIVERY:       "content_delivery",
  MODERATION_PIPELINE:    "moderation_pipeline",
  ABUSE_REVIEW:           "abuse_review",
  SEARCH_INDEX:           "search_index",
  RECOMMENDATION_ENGINE:  "recommendation_engine",
  TELEMETRY_HEALTH:       "telemetry_health",
  MEDIA_EMBEDDING:        "media_embedding_pipeline",
  SPEC_UPGRADES:          "spec_upgrades",
  SCALE_HEALTH_SUPPORT:   "scale_health_support",
  ADMIN_INTERVENTION:     "admin_intervention",
  ANALYTICS_INSIGHTS:     "analytics_insights",
  MONETIZATION_ADS:       "monetization_ads",
  FEDERATION_FEED:        "federation_feed",
  IDENTITY_VERIFICATION:  "identity_verification",
});

export const ATTACHMENT_MODES = Object.freeze({
  AUTO:        "auto",        // Rora attaches automatically (no opt-out)
  OPT_IN:      "opt_in",      // owner toggles directly via a control
  REQUESTED:   "requested",   // owner expresses intent, Rora applies
  VIEW_ONLY:   "view_only",   // visible status, owner cannot mutate
});

export const IMPLEMENTATION_STATUS = Object.freeze({
  ACTIVE:      "active",      // backed by working code, currently runs
  PARTIAL:     "partial",     // partially implemented; honest about gaps
  FUTURE:      "future",      // declared but not yet built
  UNAVAILABLE: "unavailable", // never available on the current platform
});

export const SERVICE_STATES = Object.freeze({
  ENABLED:     "enabled",
  DISABLED:    "disabled",
  DEGRADED:    "degraded",
  FUTURE:      "future",
  UNAVAILABLE: "unavailable",
});

export const OWNER_INTERACTIONS = Object.freeze({
  TOGGLE:    "toggle",
  REQUEST:   "request",
  CONFIGURE: "configure",
  VIEW_ONLY: "view_only",
  LOCKED:    "locked",
});

export const ADMIN_INTERACTIONS = Object.freeze({
  OBSERVE:           "observe",
  CONFIGURE_POLICY:  "configure_policy",
  APPROVE_REQUESTS:  "approve_requests",
  PLATFORM_CONTROL:  "platform_control",
});

export const RORA_AUTHORITY = Object.freeze({
  REQUIRED:                   "required",
  APPROVE_REQUIRED:           "approve_required",
  PLATFORM_MANAGED:           "platform_managed",
  OWNER_MUTABLE_WITHIN_BOUNDS:"owner_mutable_within_bounds",
});

export const SUPPORT_PERMISSION_SCOPES = Object.freeze({
  OBSERVE:           "observe",
  MODERATE:          "moderate",
  INDEX:             "index",
  RECOMMEND:         "recommend",
  PROCESS_MEDIA:     "process_media",
  COMPUTE_METRICS:   "compute_metrics",
  INTERVENE:         "intervene",
  ENFORCE_POLICY:    "enforce_policy",
  OPTIMIZE_DELIVERY: "optimize_delivery",
  MONITOR_HEALTH:    "monitor_health",
});

export const SUPPORT_POLICY_RUNTIME_EFFECTS = Object.freeze({
  RUNTIME_CONFIRMED: "runtime_confirmed",
  CATALOG_POLICY_ONLY: "catalog_policy_only",
});

// Phase 1 authority truth: only controls with a verified runtime consumer may
// be presented as platform switches. The recommendation service reads this
// overlay before producing candidates. The remaining catalog entries are
// useful posture/annotation records, but no runtime boundary currently reads
// their platformEnabled value.
export function getSupportPolicyRuntimeEffect(serviceId) {
  if (serviceId === RORA_SERVICE_KINDS.RECOMMENDATION_ENGINE) {
    return {
      runtimeEffect: SUPPORT_POLICY_RUNTIME_EFFECTS.RUNTIME_CONFIRMED,
      runtimeControllable: true,
      runtimeEvidence: "backend-logic/roraArch/services/recommendationV2Service.js",
      runtimeMessage: "This switch gates Recommendation V2 candidate generation at runtime.",
    };
  }
  return {
    runtimeEffect: SUPPORT_POLICY_RUNTIME_EFFECTS.CATALOG_POLICY_ONLY,
    runtimeControllable: false,
    runtimeEvidence: null,
    runtimeMessage: "Informational catalog policy only; changing availability is disabled until a runtime consumer exists.",
  };
}

const SCOPE = SUPPORT_PERMISSION_SCOPES;

// --- Admin policy normalization ----------------------------------------
//
// Admin policy is the runtime overlay that the privilege portal can
// apply over the catalog. For each service id, admins may set:
//   { platformEnabled: bool, note: string|null, updatedAt: ISO,
//     updatedBy: actorId }
// `platformEnabled === false` flips the service into a "platform-disabled"
// state regardless of owner intent — used for outages, brownouts, or
// permanent platform-side disable. The catalog defaults all services to
// platformEnabled=true except those with implementationStatus !== ACTIVE,
// which default to false (since they are not built).

function defaultAdminPolicyForService(svc) {
  const built = svc.implementationStatus === IMPLEMENTATION_STATUS.ACTIVE
             || svc.implementationStatus === IMPLEMENTATION_STATUS.PARTIAL;
  return {
    platformEnabled: built === true,
    note:            null,
    updatedAt:       null,
    updatedBy:       null,
  };
}

export function normalizeAdminSupportPolicy(input = null) {
  const source = input && typeof input === "object" ? input : {};
  const out = {};
  for (const svc of SERVICE_CATALOG) {
    const entry = source[svc.id] && typeof source[svc.id] === "object"
      ? source[svc.id]
      : {};
    const def = defaultAdminPolicyForService(svc);
    out[svc.id] = {
      platformEnabled: typeof entry.platformEnabled === "boolean"
        ? entry.platformEnabled
        : def.platformEnabled,
      note:      typeof entry.note === "string" && entry.note.trim()
        ? entry.note.trim().slice(0, 500)
        : null,
      updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : null,
      updatedBy: typeof entry.updatedBy === "string" ? entry.updatedBy : null,
    };
  }
  return out;
}

// --- Service Catalog ----------------------------------------------------

const SERVICE_CATALOG = Object.freeze([
  // -----------------------------------------------------------------
  // PLATFORM SAFETY FLOOR — required, undetachable
  // -----------------------------------------------------------------
  {
    id:                 RORA_SERVICE_KINDS.PLATFORM_SAFETY_FLOOR,
    label:              "Platform safety floor",
    description:        "Rora's baseline checks for illegal content, spam, and abusive payloads. Cannot be detached.",
    category:           "platform_floor",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.PARTIAL,
    mode:               ATTACHMENT_MODES.AUTO,
    ownerInteraction:   OWNER_INTERACTIONS.VIEW_ONLY,
    adminInteraction:   ADMIN_INTERACTIONS.PLATFORM_CONTROL,
    roraAuthority:      RORA_AUTHORITY.REQUIRED,
    permissionScopes:   [SCOPE.OBSERVE, SCOPE.ENFORCE_POLICY, SCOPE.INTERVENE],
    ownerField:         null,
    backingFile:        "backend-logic/moderationArch/moderationHooks.js",
    currentLimitations: [
      "Spam-pattern checks are heuristic, not ML-driven.",
      "CSAM/illegal-content checks are stubbed pending integration.",
    ],
    failureModes: [
      "If a payload trips the floor, the action is rejected at the controller boundary.",
    ],
    controlRoomDisplay: "Always-on, undetachable platform protection.",
    adminPortalDisplay: "Floor checks are platform-managed; admins can observe outcomes only.",
    isActive:    () => true,
    stateOf:     () => SERVICE_STATES.ENABLED,
    rationale:   () => "platform-wide safety floor; cannot be detached",
  },
  {
    id:                 RORA_SERVICE_KINDS.POLICY_ENFORCEMENT,
    label:              "Policy enforcement",
    description:        "Rora enforces the platform terms of service across every verse — no opt-out.",
    category:           "platform_floor",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.PARTIAL,
    mode:               ATTACHMENT_MODES.AUTO,
    ownerInteraction:   OWNER_INTERACTIONS.LOCKED,
    adminInteraction:   ADMIN_INTERACTIONS.PLATFORM_CONTROL,
    roraAuthority:      RORA_AUTHORITY.REQUIRED,
    permissionScopes:   [SCOPE.ENFORCE_POLICY, SCOPE.INTERVENE, SCOPE.OBSERVE],
    ownerField:         null,
    backingFile:        "backend-logic/moderationArch/privilege/privilegeRouter.js",
    currentLimitations: [
      "Enforcement actions are admin-driven; automated escalation is not yet wired.",
    ],
    failureModes: [
      "An owner cannot block enforcement; admin tier actions overrule local moderation.",
    ],
    controlRoomDisplay: "Platform enforcement applies to this verse and cannot be turned off.",
    adminPortalDisplay: "Use the moderation/admin tier to act. Outcomes audited via dual-audit.",
    isActive:    () => true,
    stateOf:     () => SERVICE_STATES.ENABLED,
    rationale:   () => "platform-wide policy enforcement; required for every verse",
  },
  {
    id:                 RORA_SERVICE_KINDS.CONTENT_DELIVERY,
    label:              "Content delivery",
    description:        "Rora's content delivery path serves verse media to clients.",
    category:           "platform_floor",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.ACTIVE,
    mode:               ATTACHMENT_MODES.AUTO,
    ownerInteraction:   OWNER_INTERACTIONS.LOCKED,
    adminInteraction:   ADMIN_INTERACTIONS.PLATFORM_CONTROL,
    roraAuthority:      RORA_AUTHORITY.REQUIRED,
    permissionScopes:   [SCOPE.OPTIMIZE_DELIVERY, SCOPE.MONITOR_HEALTH],
    ownerField:         null,
    backingFile:        "backend-logic/roraArch/mainController.js",
    currentLimitations: [
      "No tiered cache; all media goes through the single delivery path.",
    ],
    failureModes: [
      "If delivery is degraded, media may load slowly — surfaced via telemetry_health.",
    ],
    controlRoomDisplay: "Always-on platform CDN.",
    adminPortalDisplay: "Platform-managed; admins can view delivery health.",
    isActive:    () => true,
    stateOf:     ({ adminPolicy, id }) =>
      adminPolicy[id]?.platformEnabled === false
        ? SERVICE_STATES.DEGRADED
        : SERVICE_STATES.ENABLED,
    rationale:   ({ adminPolicy, id }) =>
      adminPolicy[id]?.platformEnabled === false
        ? "platform-disabled by admin policy — media delivery degraded"
        : "platform-wide content delivery; cannot be detached",
  },

  // -----------------------------------------------------------------
  // MODERATION & ABUSE REVIEW — owner-toggled, admin-observed
  // -----------------------------------------------------------------
  {
    id:                 RORA_SERVICE_KINDS.MODERATION_PIPELINE,
    label:              "Moderation pipeline",
    description:        "Rora's moderation kernel reviews verse content alongside owner moderators.",
    category:           "moderation",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.ACTIVE,
    mode:               ATTACHMENT_MODES.OPT_IN,
    ownerInteraction:   OWNER_INTERACTIONS.TOGGLE,
    adminInteraction:   ADMIN_INTERACTIONS.OBSERVE,
    roraAuthority:      RORA_AUTHORITY.OWNER_MUTABLE_WITHIN_BOUNDS,
    permissionScopes:   [SCOPE.OBSERVE, SCOPE.MODERATE, SCOPE.ENFORCE_POLICY],
    ownerField:         "governance.moderation.roraAssist",
    backingFile:        "backend-logic/moderationArch/moderationHooks.js",
    currentLimitations: [
      "Heuristic-only; no ML classifier integration yet.",
    ],
    failureModes: [
      "If owner sets roraAssist=off, the verse is owner-moderated only.",
      "abuse_review attaches only when this is on.",
    ],
    controlRoomDisplay: "Toggle to bring Rora's moderation kernel alongside your moderators.",
    adminPortalDisplay: "Per-verse opt-in; admins observe outcomes via audit log.",
    isActive:    ({ governance, adminPolicy, id }) =>
      adminPolicy[id]?.platformEnabled !== false
      && isVerseModerationAssistEnabled(governance),
    stateOf:     ({ governance, adminPolicy, id }) => {
      if (adminPolicy[id]?.platformEnabled === false) return SERVICE_STATES.UNAVAILABLE;
      return isVerseModerationAssistEnabled(governance)
        ? SERVICE_STATES.ENABLED
        : SERVICE_STATES.DISABLED;
    },
    rationale:   ({ governance, adminPolicy, id }) => {
      if (adminPolicy[id]?.platformEnabled === false)
        return "platform-disabled by admin policy";
      return isVerseModerationAssistEnabled(governance)
        ? "moderation.roraAssist is on"
        : "moderation.roraAssist is off — this verse is owner-moderated only";
    },
  },
  {
    id:                 RORA_SERVICE_KINDS.ABUSE_REVIEW,
    label:              "Abuse-report review queue",
    description:        "Member-submitted abuse reports route into Rora's review queue when moderation is on.",
    category:           "moderation",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.PARTIAL,
    mode:               ATTACHMENT_MODES.AUTO,
    ownerInteraction:   OWNER_INTERACTIONS.VIEW_ONLY,
    adminInteraction:   ADMIN_INTERACTIONS.OBSERVE,
    roraAuthority:      RORA_AUTHORITY.PLATFORM_MANAGED,
    permissionScopes:   [SCOPE.OBSERVE, SCOPE.MODERATE],
    ownerField:         null,
    backingFile:        "backend-logic/moderationArch/privilege/privilegeRouter.js",
    currentLimitations: [
      "Queue triage is manual; no SLA enforcement yet.",
    ],
    failureModes: [
      "Detaches automatically when the moderation pipeline is off.",
    ],
    controlRoomDisplay: "Auto-attached when moderation pipeline is on.",
    adminPortalDisplay: "Mod tier and above review queued reports.",
    isActive:    ({ governance, adminPolicy }) =>
      adminPolicy[RORA_SERVICE_KINDS.MODERATION_PIPELINE]?.platformEnabled !== false
      && isVerseModerationAssistEnabled(governance),
    stateOf:     ({ governance, adminPolicy }) => {
      if (adminPolicy[RORA_SERVICE_KINDS.MODERATION_PIPELINE]?.platformEnabled === false)
        return SERVICE_STATES.UNAVAILABLE;
      return isVerseModerationAssistEnabled(governance)
        ? SERVICE_STATES.ENABLED
        : SERVICE_STATES.DISABLED;
    },
    rationale:   ({ governance }) =>
      isVerseModerationAssistEnabled(governance)
        ? "moderation pipeline active — abuse review attached"
        : "abuse-report review attaches only when moderation pipeline is on",
  },

  // -----------------------------------------------------------------
  // DISCOVERY — owner-requested
  // -----------------------------------------------------------------
  {
    id:                 RORA_SERVICE_KINDS.SEARCH_INDEX,
    label:              "Discovery search index",
    description:        "Rora indexes verse content for cross-verse search.",
    category:           "discovery",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.PARTIAL,
    mode:               ATTACHMENT_MODES.REQUESTED,
    ownerInteraction:   OWNER_INTERACTIONS.REQUEST,
    adminInteraction:   ADMIN_INTERACTIONS.APPROVE_REQUESTS,
    roraAuthority:      RORA_AUTHORITY.APPROVE_REQUIRED,
    permissionScopes:   [SCOPE.INDEX, SCOPE.OBSERVE],
    ownerField:         "governance.roraCanIndex",
    backingFile:        "backend-logic/roraArch/services/discoveryService.js",
    currentLimitations: [
      "Best-effort cross-verse keyword index; no ranking signals beyond recency.",
    ],
    failureModes: [
      "If owner has not requested indexing, the verse does not appear in cross-verse search results.",
    ],
    controlRoomDisplay: "Request indexing to make the verse discoverable.",
    adminPortalDisplay: "Admins can suspend indexing for individual verses via platform policy.",
    isActive:    ({ governance, adminPolicy, id }) =>
      adminPolicy[id]?.platformEnabled !== false && governance.roraCanIndex === true,
    stateOf:     ({ governance, adminPolicy, id }) => {
      if (adminPolicy[id]?.platformEnabled === false) return SERVICE_STATES.UNAVAILABLE;
      return governance.roraCanIndex === true
        ? SERVICE_STATES.ENABLED
        : SERVICE_STATES.DISABLED;
    },
    rationale:   ({ governance, adminPolicy, id }) => {
      if (adminPolicy[id]?.platformEnabled === false)
        return "platform-disabled by admin policy";
      return governance.roraCanIndex === true
        ? "owner has expressed intent to be indexable"
        : "owner has not opted into discovery indexing";
    },
  },
  {
    id:                 RORA_SERVICE_KINDS.RECOMMENDATION_ENGINE,
    label:              "Recommendation engine",
    description:        "Rora may surface this verse to non-members.",
    category:           "discovery",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.PARTIAL,
    mode:               ATTACHMENT_MODES.REQUESTED,
    ownerInteraction:   OWNER_INTERACTIONS.REQUEST,
    adminInteraction:   ADMIN_INTERACTIONS.APPROVE_REQUESTS,
    roraAuthority:      RORA_AUTHORITY.APPROVE_REQUIRED,
    permissionScopes:   [SCOPE.RECOMMEND, SCOPE.OBSERVE],
    ownerField:         "governance.roraCanRecommend",
    backingFile:        "backend-logic/roraArch/services/discoveryService.js",
    currentLimitations: [
      "Recommendation surface is heuristic; no personalization beyond posture.",
    ],
    failureModes: [
      "If owner has not requested recommendation, the verse is not surfaced to non-members.",
    ],
    controlRoomDisplay: "Request recommendation to be surfaced to non-members.",
    adminPortalDisplay: "Admins can suspend recommendation for individual verses via platform policy.",
    isActive:    ({ governance, adminPolicy, id }) =>
      adminPolicy[id]?.platformEnabled !== false && governance.roraCanRecommend === true,
    stateOf:     ({ governance, adminPolicy, id }) => {
      if (adminPolicy[id]?.platformEnabled === false) return SERVICE_STATES.UNAVAILABLE;
      return governance.roraCanRecommend === true
        ? SERVICE_STATES.ENABLED
        : SERVICE_STATES.DISABLED;
    },
    rationale:   ({ governance, adminPolicy, id }) => {
      if (adminPolicy[id]?.platformEnabled === false)
        return "platform-disabled by admin policy";
      return governance.roraCanRecommend === true
        ? "owner has expressed intent to be recommended"
        : "owner has not opted into recommendation surfacing";
    },
  },

  // -----------------------------------------------------------------
  // TELEMETRY & SPEC — view-only / auto
  // -----------------------------------------------------------------
  {
    id:                 RORA_SERVICE_KINDS.TELEMETRY_HEALTH,
    label:              "Operational telemetry & health",
    description:        "Rora collects health metrics — request latency, error rates, manifest fetch outcomes.",
    category:           "telemetry",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.PARTIAL,
    mode:               ATTACHMENT_MODES.AUTO,
    ownerInteraction:   OWNER_INTERACTIONS.VIEW_ONLY,
    adminInteraction:   ADMIN_INTERACTIONS.OBSERVE,
    roraAuthority:      RORA_AUTHORITY.PLATFORM_MANAGED,
    permissionScopes:   [SCOPE.MONITOR_HEALTH, SCOPE.COMPUTE_METRICS, SCOPE.OBSERVE],
    ownerField:         null,
    backingFile:        "backend-logic/verseArch/controlPlane/controlOverviewService.js",
    currentLimitations: [
      "Surfaces uptime + error tallies only; no latency histograms yet.",
    ],
    failureModes: [
      "Metrics may be marked unavailable when underlying counters are not yet wired.",
    ],
    controlRoomDisplay: "Always-on health telemetry.",
    adminPortalDisplay: "Aggregated metrics across all verses.",
    isActive:    () => true,
    stateOf:     ({ adminPolicy, id }) =>
      adminPolicy[id]?.platformEnabled === false
        ? SERVICE_STATES.DEGRADED
        : SERVICE_STATES.ENABLED,
    rationale:   ({ adminPolicy, id }) =>
      adminPolicy[id]?.platformEnabled === false
        ? "platform-disabled by admin policy — telemetry degraded"
        : "platform-wide telemetry; cannot be detached",
  },
  {
    id:                 RORA_SERVICE_KINDS.MEDIA_EMBEDDING,
    label:              "Media embedding pipeline",
    description:        "Optional embedding pipeline for media — used by future semantic search and recommendation.",
    category:           "media",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.FUTURE,
    mode:               ATTACHMENT_MODES.OPT_IN,
    ownerInteraction:   OWNER_INTERACTIONS.LOCKED,
    adminInteraction:   ADMIN_INTERACTIONS.CONFIGURE_POLICY,
    roraAuthority:      RORA_AUTHORITY.PLATFORM_MANAGED,
    permissionScopes:   [SCOPE.PROCESS_MEDIA, SCOPE.OBSERVE],
    ownerField:         "governance.mediaEmbedding",
    backingFile:        "future",
    currentLimitations: [
      "Pipeline not yet built; service is declared so the contract is stable.",
    ],
    failureModes: [
      "Always inactive until backing implementation lands.",
    ],
    controlRoomDisplay: "Future capability — not yet available.",
    adminPortalDisplay: "Future capability; admin can pre-stage policy.",
    isActive:    () => false,
    stateOf:     () => SERVICE_STATES.FUTURE,
    rationale:   () => "media embedding pipeline not yet implemented",
  },
  {
    id:                 RORA_SERVICE_KINDS.SPEC_UPGRADES,
    label:              "Spec upgrade delivery",
    description:        "How new platform capabilities flow into this verse.",
    category:           "platform_floor",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.PARTIAL,
    mode:               ATTACHMENT_MODES.VIEW_ONLY,
    ownerInteraction:   OWNER_INTERACTIONS.VIEW_ONLY,
    adminInteraction:   ADMIN_INTERACTIONS.PLATFORM_CONTROL,
    roraAuthority:      RORA_AUTHORITY.PLATFORM_MANAGED,
    permissionScopes:   [SCOPE.OBSERVE],
    ownerField:         "governance.specUpgrades",
    backingFile:        "backend-logic/verseArch/templateCompiler/compiler.cjs",
    currentLimitations: [
      "Upgrade roll-out is manual; owner_approval is recorded but not yet enforced at fetch time.",
    ],
    failureModes: [
      "If spec upgrades policy is unset, owner_approval is the default.",
    ],
    controlRoomDisplay: "Read-only spec-upgrade policy: auto_apply or owner_approval.",
    adminPortalDisplay: "Platform-managed; admin selects upgrade window.",
    isActive:    ({ governance }) =>
      governance.specUpgrades === "auto_apply" || governance.specUpgrades === "owner_approval",
    stateOf:     ({ governance }) =>
      governance.specUpgrades === "auto_apply" || governance.specUpgrades === "owner_approval"
        ? SERVICE_STATES.ENABLED
        : SERVICE_STATES.DISABLED,
    rationale:   ({ governance }) =>
      `spec upgrades policy: ${governance.specUpgrades || "owner_approval"}`,
  },

  // -----------------------------------------------------------------
  // SCALE & ADMIN — admin-managed
  // -----------------------------------------------------------------
  {
    id:                 RORA_SERVICE_KINDS.SCALE_HEALTH_SUPPORT,
    label:              "Scale health support",
    description:        "Owner may request platform escalation for performance issues.",
    category:           "platform_admin",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.FUTURE,
    mode:               ATTACHMENT_MODES.REQUESTED,
    ownerInteraction:   OWNER_INTERACTIONS.REQUEST,
    adminInteraction:   ADMIN_INTERACTIONS.APPROVE_REQUESTS,
    roraAuthority:      RORA_AUTHORITY.APPROVE_REQUIRED,
    permissionScopes:   [SCOPE.MONITOR_HEALTH, SCOPE.OPTIMIZE_DELIVERY, SCOPE.OBSERVE],
    ownerField:         "governance.scaleSupport",
    backingFile:        "future",
    currentLimitations: [
      "Escalation request flow not yet implemented; declared so contract is stable.",
    ],
    failureModes: [
      "Always inactive until backing implementation lands.",
    ],
    controlRoomDisplay: "Future capability — request escalation when scale issues occur.",
    adminPortalDisplay: "Future capability; admin will receive request notifications.",
    isActive:    () => false,
    stateOf:     () => SERVICE_STATES.FUTURE,
    rationale:   () => "scale-health support not yet implemented",
  },
  {
    id:                 RORA_SERVICE_KINDS.ADMIN_INTERVENTION,
    label:              "Admin intervention",
    description:        "Privilege-portal staff actions — visible state, not owner-mutable.",
    category:           "platform_admin",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.ACTIVE,
    mode:               ATTACHMENT_MODES.VIEW_ONLY,
    ownerInteraction:   OWNER_INTERACTIONS.VIEW_ONLY,
    adminInteraction:   ADMIN_INTERACTIONS.PLATFORM_CONTROL,
    roraAuthority:      RORA_AUTHORITY.PLATFORM_MANAGED,
    permissionScopes:   [SCOPE.INTERVENE, SCOPE.OBSERVE, SCOPE.ENFORCE_POLICY],
    ownerField:         null,
    backingFile:        "backend-logic/moderationArch/privilege/privilegeRouter.js",
    currentLimitations: [
      "Owner control room shows admin actions only after dual-audit log entries land.",
    ],
    failureModes: [
      "Owner cannot opt out; visibility into past actions only.",
    ],
    controlRoomDisplay: "Visible only when an admin action has been recorded against this verse.",
    adminPortalDisplay: "Use the privilege portal to act; outcomes audited via dual-audit log.",
    isActive:    () => true,
    stateOf:     () => SERVICE_STATES.ENABLED,
    rationale:   () => "admin intervention is always available to platform staff",
  },
  {
    id:                 RORA_SERVICE_KINDS.ANALYTICS_INSIGHTS,
    label:              "Analytics insights",
    description:        "Cross-verse analytics for owners — surfacing trends and engagement.",
    category:           "telemetry",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.FUTURE,
    mode:               ATTACHMENT_MODES.OPT_IN,
    ownerInteraction:   OWNER_INTERACTIONS.LOCKED,
    adminInteraction:   ADMIN_INTERACTIONS.CONFIGURE_POLICY,
    roraAuthority:      RORA_AUTHORITY.PLATFORM_MANAGED,
    permissionScopes:   [SCOPE.COMPUTE_METRICS, SCOPE.OBSERVE],
    ownerField:         "governance.analytics",
    backingFile:        "future",
    currentLimitations: [
      "Analytics dashboard not yet built; service is declared so the contract is stable.",
    ],
    failureModes: [
      "Always inactive until backing implementation lands.",
    ],
    controlRoomDisplay: "Future capability — not yet available.",
    adminPortalDisplay: "Future capability; admin will configure default cohorts.",
    isActive:    () => false,
    stateOf:     () => SERVICE_STATES.FUTURE,
    rationale:   () => "analytics insights not yet implemented",
  },

  // -----------------------------------------------------------------
  // MONETIZATION — view-only, currently never
  // -----------------------------------------------------------------
  {
    id:                 RORA_SERVICE_KINDS.MONETIZATION_ADS,
    label:              "Monetization ads inventory",
    description:        "Whether Rora ads surface in the verse. Currently never available.",
    category:           "monetization",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.UNAVAILABLE,
    mode:               ATTACHMENT_MODES.VIEW_ONLY,
    ownerInteraction:   OWNER_INTERACTIONS.VIEW_ONLY,
    adminInteraction:   ADMIN_INTERACTIONS.PLATFORM_CONTROL,
    roraAuthority:      RORA_AUTHORITY.PLATFORM_MANAGED,
    permissionScopes:   [SCOPE.OBSERVE],
    ownerField:         "governance.ads",
    backingFile:        "future",
    currentLimitations: [
      "Ads inventory disabled platform-wide; no ads surface anywhere on Rora.",
    ],
    failureModes: [
      "Setting governance.ads to anything other than 'never' has no effect today.",
    ],
    controlRoomDisplay: "Read-only — ads are disabled platform-wide.",
    adminPortalDisplay: "Platform-disabled; reserved for future tiered offering.",
    isActive:    ({ governance }) => governance.ads !== "never",
    stateOf:     ({ governance }) => {
      if (governance.ads === "never") return SERVICE_STATES.UNAVAILABLE;
      return SERVICE_STATES.DISABLED;
    },
    rationale:   ({ governance }) =>
      governance.ads === "never"
        ? "ads inventory disabled platform-wide"
        : `ads inventory: ${governance.ads}`,
  },

  // -----------------------------------------------------------------
  // FEDERATION & IDENTITY
  // -----------------------------------------------------------------
  {
    id:                 RORA_SERVICE_KINDS.FEDERATION_FEED,
    label:              "Federation feed",
    description:        "Cross-verse activity surfacing into Rora-Main feeds.",
    category:           "discovery",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.PARTIAL,
    mode:               ATTACHMENT_MODES.REQUESTED,
    ownerInteraction:   OWNER_INTERACTIONS.REQUEST,
    adminInteraction:   ADMIN_INTERACTIONS.APPROVE_REQUESTS,
    roraAuthority:      RORA_AUTHORITY.APPROVE_REQUIRED,
    permissionScopes:   [SCOPE.INDEX, SCOPE.RECOMMEND, SCOPE.OBSERVE],
    ownerField:         null,
    backingFile:        "backend-logic/roraArch/services/discoveryService.js",
    currentLimitations: [
      "Federation feed engages only when both indexing and recommendation are on.",
    ],
    failureModes: [
      "If either upstream is off, federation feed detaches.",
    ],
    controlRoomDisplay: "Engages when both indexing and recommendation are on.",
    adminPortalDisplay: "Admins can suspend federation surfacing platform-wide.",
    isActive:    ({ governance, adminPolicy, id }) =>
      adminPolicy[id]?.platformEnabled !== false
      && governance.roraCanIndex === true
      && governance.roraCanRecommend === true,
    stateOf:     ({ governance, adminPolicy, id }) => {
      if (adminPolicy[id]?.platformEnabled === false) return SERVICE_STATES.UNAVAILABLE;
      if (governance.roraCanIndex === true && governance.roraCanRecommend === true)
        return SERVICE_STATES.ENABLED;
      return SERVICE_STATES.DISABLED;
    },
    rationale:   ({ governance, adminPolicy, id }) => {
      if (adminPolicy[id]?.platformEnabled === false)
        return "platform-disabled by admin policy";
      return governance.roraCanIndex === true && governance.roraCanRecommend === true
        ? "indexing + recommendation both on — federation feed engaged"
        : "federation feed requires both indexing and recommendation to be on";
    },
  },
  {
    id:                 RORA_SERVICE_KINDS.IDENTITY_VERIFICATION,
    label:              "Identity verification",
    description:        "Rora applies identity-verification checks to invitees in higher-trust verses.",
    category:           "identity",
    owningArchitecture: "rora_platform",
    implementationStatus: IMPLEMENTATION_STATUS.PARTIAL,
    mode:               ATTACHMENT_MODES.AUTO,
    ownerInteraction:   OWNER_INTERACTIONS.VIEW_ONLY,
    adminInteraction:   ADMIN_INTERACTIONS.CONFIGURE_POLICY,
    roraAuthority:      RORA_AUTHORITY.PLATFORM_MANAGED,
    permissionScopes:   [SCOPE.OBSERVE, SCOPE.ENFORCE_POLICY],
    ownerField:         null,
    backingFile:        "backend-logic/roraArch/services/identityService.js",
    currentLimitations: [
      "Verification is visibility-driven; only public verses attach today.",
    ],
    failureModes: [
      "Non-public verses do not attach; identity checks rely on owner-side trust.",
    ],
    controlRoomDisplay: "Auto-attached for public verses.",
    adminPortalDisplay: "Admin configures verification thresholds platform-wide.",
    isActive:    ({ verse, adminPolicy, id }) =>
      adminPolicy[id]?.platformEnabled !== false
      && String(verse?.visibility || "").toLowerCase() === "public",
    stateOf:     ({ verse, adminPolicy, id }) => {
      if (adminPolicy[id]?.platformEnabled === false) return SERVICE_STATES.UNAVAILABLE;
      return String(verse?.visibility || "").toLowerCase() === "public"
        ? SERVICE_STATES.ENABLED
        : SERVICE_STATES.DISABLED;
    },
    rationale:   ({ verse, adminPolicy, id }) => {
      if (adminPolicy[id]?.platformEnabled === false)
        return "platform-disabled by admin policy";
      return String(verse?.visibility || "").toLowerCase() === "public"
        ? "public verse — invitee verification active"
        : "non-public verse — identity verification not attached";
    },
  },
]);

// --- Public surface -----------------------------------------------------

export function listSupportServices() {
  return SERVICE_CATALOG.map((s) => ({
    id:                   s.id,
    label:                s.label,
    description:          s.description,
    category:             s.category,
    owningArchitecture:   s.owningArchitecture,
    implementationStatus: s.implementationStatus,
    mode:                 s.mode,
    ownerInteraction:     s.ownerInteraction,
    adminInteraction:     s.adminInteraction,
    roraAuthority:        s.roraAuthority,
    permissionScopes:     [...s.permissionScopes],
    ownerField:           s.ownerField || null,
    backingFile:          s.backingFile,
    currentLimitations:   [...s.currentLimitations],
    failureModes:         [...s.failureModes],
    controlRoomDisplay:   s.controlRoomDisplay,
    adminPortalDisplay:   s.adminPortalDisplay,
  }));
}

export function getSupportServiceDefinition(id) {
  const found = SERVICE_CATALOG.find((s) => s.id === id);
  if (!found) return null;
  return {
    id:                   found.id,
    label:                found.label,
    description:          found.description,
    category:             found.category,
    owningArchitecture:   found.owningArchitecture,
    implementationStatus: found.implementationStatus,
    mode:                 found.mode,
    ownerInteraction:     found.ownerInteraction,
    adminInteraction:     found.adminInteraction,
    roraAuthority:        found.roraAuthority,
    permissionScopes:     [...found.permissionScopes],
    ownerField:           found.ownerField || null,
    backingFile:          found.backingFile,
    currentLimitations:   [...found.currentLimitations],
    failureModes:         [...found.failureModes],
    controlRoomDisplay:   found.controlRoomDisplay,
    adminPortalDisplay:   found.adminPortalDisplay,
  };
}

// PHASE 10B-A3 Task 1 — Verse Support Attachment Contract.
// For a given verse row (and optional admin policy overlay), walk the
// catalog and return per-service `{ id, label, mode, attached, state,
// rationale, ... }`. The result is the authoritative answer to "which
// Rora services is this verse attached to right now?" — used by the
// owner control room and by buildVersePreviewPayload at create time.
export function buildVerseSupportAttachment(verse, options = {}) {
  const governance = normalizeVerseGovernance(verse?.governance || {});
  const adminPolicy = normalizeAdminSupportPolicy(options.adminPolicy || null);
  const services = SERVICE_CATALOG.map((s) => {
    const ctx = { verse: verse || {}, governance, adminPolicy, id: s.id };
    let attached = false;
    let state = SERVICE_STATES.DISABLED;
    let rationale = null;
    try {
      attached = s.isActive(ctx) === true;
    } catch {
      attached = false;
    }
    try {
      state = typeof s.stateOf === "function"
        ? s.stateOf(ctx)
        : (attached ? SERVICE_STATES.ENABLED : SERVICE_STATES.DISABLED);
    } catch {
      state = attached ? SERVICE_STATES.ENABLED : SERVICE_STATES.DISABLED;
    }
    try {
      rationale = typeof s.rationale === "function" ? s.rationale(ctx) : null;
    } catch {
      rationale = null;
    }
    return {
      id:                   s.id,
      label:                s.label,
      description:          s.description,
      category:             s.category,
      mode:                 s.mode,
      implementationStatus: s.implementationStatus,
      ownerInteraction:     s.ownerInteraction,
      adminInteraction:     s.adminInteraction,
      roraAuthority:        s.roraAuthority,
      permissionScopes:     [...s.permissionScopes],
      ownerField:           s.ownerField || null,
      attached,
      state,
      serviceState:         state,
      rationale:            rationale || (attached ? "service active" : "service not attached"),
      adminPolicy: {
        platformEnabled: adminPolicy[s.id].platformEnabled,
        note:            adminPolicy[s.id].note,
        updatedAt:       adminPolicy[s.id].updatedAt,
        updatedBy:       adminPolicy[s.id].updatedBy,
      },
    };
  });
  const attachedCount = services.filter((s) => s.attached).length;
  const futureCount   = services.filter((s) => s.implementationStatus === IMPLEMENTATION_STATUS.FUTURE).length;
  return {
    services,
    counts: {
      total:    services.length,
      attached: attachedCount,
      detached: services.length - attachedCount,
      future:   futureCount,
    },
    contractVersion: "2",
  };
}

// PHASE 10B-A3 Task 5 — admin portal projection.
// Returns the catalog plus the current admin policy overlay so the
// privilege portal can render a single-screen support-services control
// surface.
export function buildAdminSupportSnapshot(options = {}) {
  const adminPolicy = normalizeAdminSupportPolicy(options.adminPolicy || null);
  const services = SERVICE_CATALOG.map((s) => {
    const runtime = getSupportPolicyRuntimeEffect(s.id);
    const platformEnabled = adminPolicy[s.id].platformEnabled === true;
    // Catalog-default `serviceState`: with no verse context the admin
    // snapshot reports the platform-wide posture only.
    //   FUTURE/UNAVAILABLE → mirror implementationStatus
    //   ACTIVE/PARTIAL     → enabled iff admin overlay platformEnabled
    const serviceState =
      s.implementationStatus === IMPLEMENTATION_STATUS.FUTURE
        ? SERVICE_STATES.FUTURE
        : s.implementationStatus === IMPLEMENTATION_STATUS.UNAVAILABLE
        ? SERVICE_STATES.UNAVAILABLE
        : runtime.runtimeControllable && !platformEnabled
        ? SERVICE_STATES.DISABLED
        : s.implementationStatus === IMPLEMENTATION_STATUS.ACTIVE
        ? SERVICE_STATES.ENABLED
        : SERVICE_STATES.DEGRADED;
    return {
      id:                   s.id,
      label:                s.label,
      description:          s.description,
      category:             s.category,
      implementationStatus: s.implementationStatus,
      serviceState,
      mode:                 s.mode,
      ownerInteraction:     s.ownerInteraction,
      adminInteraction:     s.adminInteraction,
      roraAuthority:        s.roraAuthority,
      permissionScopes:     [...s.permissionScopes],
      backingFile:          s.backingFile,
      currentLimitations:   [...s.currentLimitations],
      failureModes:         [...s.failureModes],
      adminPortalDisplay:   s.adminPortalDisplay,
      ...runtime,
      policy: {
        platformEnabled: adminPolicy[s.id].platformEnabled,
        runtimeApplied: runtime.runtimeControllable,
        note:            adminPolicy[s.id].note,
        updatedAt:       adminPolicy[s.id].updatedAt,
        updatedBy:       adminPolicy[s.id].updatedBy,
      },
    };
  });
  return {
    services,
    counts: {
      total:           services.length,
      platformEnabled: services.filter((s) => s.policy.platformEnabled).length,
      platformDisabled: services.filter((s) => !s.policy.platformEnabled).length,
      runtimeControllable: services.filter((s) => s.runtimeControllable).length,
      informationalOnly: services.filter((s) => !s.runtimeControllable).length,
    },
    contractVersion: "2",
  };
}
