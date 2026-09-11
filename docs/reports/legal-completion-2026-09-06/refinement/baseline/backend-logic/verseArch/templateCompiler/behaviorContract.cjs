'use strict';

// SELF-VERSE REBUILD — Phase 6 Behavior Contract
// Owner: self-verse-only (authoring engine — manifest behavior registry)
// Policy: Defines the registry of declared behavior ids that may appear in
//   `manifest.behaviors`. Each registry entry knows its `kind`, its
//   default `policy`, and how to validate a candidate `policy` object.
//   The compiler reads `defaults()` to populate the manifest. The
//   validator delegates per-id `policy` validation here so adding a new
//   behavior id never expands the validator. The runtime accessors
//   (`resolveBehavior`, `useVerseBehavior`) read the populated entries
//   without re-touching this file.
// See: docs/self-verse-rebuild/phase-6/PHASE_6_BEHAVIOR_CONTRACT_DECISION.md
//      docs/self-verse-rebuild/phase-6/PHASE_6_VALIDATION_AND_RESOLUTION_PLAN.md

const BEHAVIOR_KINDS = ['policy'];

const FEED_SORT_VALUES = ['trending', 'latest'];

// PHASE 10B-A2 Task 3: enumerated values for the new behavior policies.
const FEED_EMPHASIS_VALUES        = ['media', 'text', 'mixed', 'editorial'];
const FEED_DISCOVERY_RAIL_VALUES  = ['on', 'off', 'auto'];
const FEED_DISCOVERY_SURFACE      = ['feed', 'side', 'modal'];
const BOARD_ORDER_VALUES          = ['recent', 'curated', 'collected'];
const CONVERSATION_POSTURE_VALUES = ['primary', 'secondary', 'auxiliary'];
const CONVERSATION_SURFACING      = ['inline', 'drawer', 'route'];
const ONBOARDING_POSTURE_VALUES   = ['lightweight', 'guided', 'gated'];

// PHASE 10B-A3 Task 3 — enumerated values for the new verse-wide policies.
const HEALTH_POSTURE_VALUES       = ['silent', 'banner', 'takeover'];
const MAINTENANCE_POSTURE_VALUES  = ['silent', 'banner', 'lockdown'];
const ERROR_RECOVERY_VALUES       = ['silent_retry', 'surface', 'escalate'];
const OWNER_GUIDANCE_VALUES       = ['off', 'on_demand', 'proactive'];
const GROWTH_POSTURE_VALUES       = ['off', 'observe', 'accelerate'];
const INTEGRITY_POSTURE_VALUES    = ['lenient', 'balanced', 'strict'];

const BEHAVIOR_REGISTRY = {
  'feed.sort': {
    kind: 'policy',
    defaults: () => ({
      defaultSort:  'trending',
      allowedSorts: ['trending', 'latest'],
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!FEED_SORT_VALUES.includes(policy.defaultSort)) {
        errors.push(`policy.defaultSort must be one of ${FEED_SORT_VALUES.join(', ')}`);
      }
      if (!Array.isArray(policy.allowedSorts) || policy.allowedSorts.length === 0) {
        errors.push("policy.allowedSorts must be a non-empty array");
      } else {
        for (const v of policy.allowedSorts) {
          if (!FEED_SORT_VALUES.includes(v)) {
            errors.push(`policy.allowedSorts contains invalid value '${v}'`);
            break;
          }
        }
        if (
          FEED_SORT_VALUES.includes(policy.defaultSort)
          && !policy.allowedSorts.includes(policy.defaultSort)
        ) {
          errors.push("policy.defaultSort must appear in policy.allowedSorts");
        }
      }
      return errors;
    },
  },

  // PHASE 11UX — Channel Hub recipe behaviors. Owner-mutable; closed-world.
  // Consumer: ChannelStageBlock + ChannelListBlock (frontend) for unread
  // marker computation and per-channel mute UI. Backend setReadMarker /
  // GET unreadCounts paths read this to decide aggregation strategy.
  'chat.unread': {
    kind: 'policy',
    defaults: () => ({
      mode: 'lastReadAt',
      perChannel:        true,
      perChatroomMute:   true,
      perVerseMute:      true,
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!['lastReadAt', 'count', 'off'].includes(policy.mode)) {
        errors.push("policy.mode must be one of lastReadAt, count, off");
      }
      if (typeof policy.perChannel !== 'boolean') errors.push("policy.perChannel must be a boolean");
      if (typeof policy.perChatroomMute !== 'boolean') errors.push("policy.perChatroomMute must be a boolean");
      if (typeof policy.perVerseMute !== 'boolean') errors.push("policy.perVerseMute must be a boolean");
      return errors;
    },
  },

  // PHASE 11UX — Channel Hub invite policy. Used by InviteAffordanceBlock
  // and the topbar invite primary action to determine default expiry,
  // owner-toggle availability, and link reuse semantics.
  'chat.invite': {
    kind: 'policy',
    defaults: () => ({
      defaultExpirySec:            7 * 24 * 60 * 60,
      allowOwnerToggleNeverExpire: true,
      allowQr:                     true,
      maxUsesDefault:              0,
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!Number.isInteger(policy.defaultExpirySec) || policy.defaultExpirySec < 0) {
        errors.push("policy.defaultExpirySec must be a non-negative integer (seconds; 0 = never)");
      }
      if (typeof policy.allowOwnerToggleNeverExpire !== 'boolean') {
        errors.push("policy.allowOwnerToggleNeverExpire must be a boolean");
      }
      if (typeof policy.allowQr !== 'boolean') errors.push("policy.allowQr must be a boolean");
      if (!Number.isInteger(policy.maxUsesDefault) || policy.maxUsesDefault < 0) {
        errors.push("policy.maxUsesDefault must be a non-negative integer (0 = unlimited)");
      }
      return errors;
    },
  },

  'chat.presence': {
    kind: 'policy',
    defaults: () => ({
      pollMs:      4000,
      heartbeatMs: 30000,
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!Number.isFinite(policy.pollMs) || policy.pollMs < 1000) {
        errors.push("policy.pollMs must be a finite number >= 1000");
      }
      if (!Number.isFinite(policy.heartbeatMs) || policy.heartbeatMs < 5000) {
        errors.push("policy.heartbeatMs must be a finite number >= 5000");
      }
      return errors;
    },
  },

  'navigation.drawer': {
    kind: 'policy',
    defaults: () => ({
      promoteTypes: ['settings', 'inbox', 'profile', 'exit'],
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!Array.isArray(policy.promoteTypes) || policy.promoteTypes.length === 0) {
        errors.push("policy.promoteTypes must be a non-empty array");
      } else {
        for (const t of policy.promoteTypes) {
          if (typeof t !== 'string' || !t) {
            errors.push("policy.promoteTypes entries must be non-empty strings");
            break;
          }
        }
      }
      return errors;
    },
  },

  // PHASE 10B-A2 Task 3 — feed content emphasis.
  // Consumer: feed query path (verseService.getVerseFeedItems) reads this
  // to bias media-vs-text post selection. Owner-mutable (GUARDED).
  'feed.contentEmphasis': {
    kind: 'policy',
    defaults: () => ({
      emphasis:    'mixed',
      mediaWeight: 0.5,
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!FEED_EMPHASIS_VALUES.includes(policy.emphasis)) {
        errors.push(`policy.emphasis must be one of ${FEED_EMPHASIS_VALUES.join(', ')}`);
      }
      if (
        !Number.isFinite(policy.mediaWeight)
        || policy.mediaWeight < 0
        || policy.mediaWeight > 1
      ) {
        errors.push("policy.mediaWeight must be a finite number between 0 and 1");
      }
      return errors;
    },
  },

  // PHASE 10B-A2 Task 3 — discovery rail posture.
  // Consumer: exploreBlock / aestheticDiscovery shows or hides the
  // discovery rail using `manifest.behaviors[id=feed.discoveryPosture]`.
  // Owner-mutable (GUARDED).
  'feed.discoveryPosture': {
    kind: 'policy',
    defaults: () => ({
      rail:     'auto',
      surface:  'feed',
      maxItems: 12,
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!FEED_DISCOVERY_RAIL_VALUES.includes(policy.rail)) {
        errors.push(`policy.rail must be one of ${FEED_DISCOVERY_RAIL_VALUES.join(', ')}`);
      }
      if (!FEED_DISCOVERY_SURFACE.includes(policy.surface)) {
        errors.push(`policy.surface must be one of ${FEED_DISCOVERY_SURFACE.join(', ')}`);
      }
      if (
        !Number.isInteger(policy.maxItems)
        || policy.maxItems < 0
        || policy.maxItems > 50
      ) {
        errors.push("policy.maxItems must be an integer between 0 and 50");
      }
      return errors;
    },
  },

  // PHASE 10B-A2 Task 3 — board archetype default ordering.
  // Consumer: aestheticTabletBoardBlock reads this to pick its default
  // sort. Owner-mutable (GUARDED) only on archetypes with boards.
  'board.ordering': {
    kind: 'policy',
    defaults: () => ({
      defaultOrder:    'recent',
      allowMemberSort: true,
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!BOARD_ORDER_VALUES.includes(policy.defaultOrder)) {
        errors.push(`policy.defaultOrder must be one of ${BOARD_ORDER_VALUES.join(', ')}`);
      }
      if (typeof policy.allowMemberSort !== 'boolean') {
        errors.push("policy.allowMemberSort must be a boolean");
      }
      return errors;
    },
  },

  // PHASE 10B-A2 Task 3 — chat/community conversation posture.
  // Declares whether chat is the primary surface, secondary, or
  // auxiliary, and how it should be surfaced in the navigation chrome.
  // Consumer: navBarBlock / chatBlock route highlighting.
  'community.conversationPosture': {
    kind: 'policy',
    defaults: () => ({
      posture:          'secondary',
      surfacingPolicy:  'route',
      primaryRoom:      null,
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!CONVERSATION_POSTURE_VALUES.includes(policy.posture)) {
        errors.push(`policy.posture must be one of ${CONVERSATION_POSTURE_VALUES.join(', ')}`);
      }
      if (!CONVERSATION_SURFACING.includes(policy.surfacingPolicy)) {
        errors.push(`policy.surfacingPolicy must be one of ${CONVERSATION_SURFACING.join(', ')}`);
      }
      if (
        policy.primaryRoom !== null
        && (typeof policy.primaryRoom !== 'string' || !policy.primaryRoom)
      ) {
        errors.push("policy.primaryRoom must be null or a non-empty string");
      }
      return errors;
    },
  },

  // PHASE 10B-A3 Task 3 — verse-wide health posture.
  // Declares how a verse surfaces operational health signals to its
  // members. silent: no in-verse signal; banner: a top-of-surface
  // banner appears when health drops; takeover: critical health
  // events render a takeover surface. Consumer:
  // controlOverviewService projects this into the owner control
  // room; verseGovernance render path consumes it for member views.
  'verse.healthPosture': {
    kind: 'policy',
    defaults: () => ({
      posture:           'banner',
      degradedThreshold: 'partial',
      includeAdminPolicy: true,
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!HEALTH_POSTURE_VALUES.includes(policy.posture)) {
        errors.push(`policy.posture must be one of ${HEALTH_POSTURE_VALUES.join(', ')}`);
      }
      if (!['partial', 'degraded', 'critical'].includes(policy.degradedThreshold)) {
        errors.push("policy.degradedThreshold must be one of partial, degraded, critical");
      }
      if (typeof policy.includeAdminPolicy !== 'boolean') {
        errors.push("policy.includeAdminPolicy must be a boolean");
      }
      return errors;
    },
  },

  // PHASE 10B-A3 Task 3 — verse-wide maintenance posture.
  // Declares how the verse surfaces planned maintenance to members.
  // silent: nothing; banner: header banner during the window;
  // lockdown: write-disable + takeover. Consumer: controlOverview
  // banner projection; verseService write paths read this when
  // verse_meta.maintenanceUntil is set.
  'verse.maintenancePosture': {
    kind: 'policy',
    defaults: () => ({
      posture:        'banner',
      lockWritesOnTakeover: true,
      noticeMinutes:  15,
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!MAINTENANCE_POSTURE_VALUES.includes(policy.posture)) {
        errors.push(`policy.posture must be one of ${MAINTENANCE_POSTURE_VALUES.join(', ')}`);
      }
      if (typeof policy.lockWritesOnTakeover !== 'boolean') {
        errors.push("policy.lockWritesOnTakeover must be a boolean");
      }
      if (!Number.isInteger(policy.noticeMinutes) || policy.noticeMinutes < 0 || policy.noticeMinutes > 1440) {
        errors.push("policy.noticeMinutes must be an integer between 0 and 1440");
      }
      return errors;
    },
  },

  // PHASE 10B-A3 Task 3 — verse-wide error recovery posture.
  // Declares the verse's stance on member-facing errors:
  //   silent_retry — recover under the surface, do not bubble up
  //   surface      — show a member toast, allow retry
  //   escalate     — also notify the owner control room
  // Consumer: verseService error envelope path (PHASE 10B-A3
  // hardening — escalation tap). Owner-mutable.
  'verse.errorRecovery': {
    kind: 'policy',
    defaults: () => ({
      posture:        'surface',
      retryAttempts:  2,
      escalateAfter:  3,
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!ERROR_RECOVERY_VALUES.includes(policy.posture)) {
        errors.push(`policy.posture must be one of ${ERROR_RECOVERY_VALUES.join(', ')}`);
      }
      if (!Number.isInteger(policy.retryAttempts) || policy.retryAttempts < 0 || policy.retryAttempts > 5) {
        errors.push("policy.retryAttempts must be an integer between 0 and 5");
      }
      if (!Number.isInteger(policy.escalateAfter) || policy.escalateAfter < 1 || policy.escalateAfter > 50) {
        errors.push("policy.escalateAfter must be an integer between 1 and 50");
      }
      return errors;
    },
  },

  // PHASE 10B-A3 Task 3 — owner guidance posture.
  // Declares whether the owner control room proactively nudges the
  // owner to act on capability gaps:
  //   off        — no nudges
  //   on_demand  — surface only when owner opens the control room
  //   proactive  — push a notification when an actionable signal
  //                appears (e.g. mod backlog, capability mismatch)
  // Consumer: controlOverviewService.buildOwnerControlOverview
  // attaches a `guidance` slice when posture !== off.
  'verse.ownerGuidance': {
    kind: 'policy',
    defaults: () => ({
      posture:           'on_demand',
      preferredChannel:  'control_room',
      digestFrequency:   'weekly',
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!OWNER_GUIDANCE_VALUES.includes(policy.posture)) {
        errors.push(`policy.posture must be one of ${OWNER_GUIDANCE_VALUES.join(', ')}`);
      }
      if (!['control_room', 'inbox', 'email'].includes(policy.preferredChannel)) {
        errors.push("policy.preferredChannel must be one of control_room, inbox, email");
      }
      if (!['daily', 'weekly', 'monthly', 'never'].includes(policy.digestFrequency)) {
        errors.push("policy.digestFrequency must be one of daily, weekly, monthly, never");
      }
      return errors;
    },
  },

  // PHASE 10B-A3 Task 3 — verse-wide growth posture.
  // Declares whether and how Rora's growth surfaces (recommendation
  // engine, federation feed, scale-health support) bias their
  // behavior toward this verse. off: never; observe: collect signals
  // only; accelerate: bias toward growth when other gates allow.
  // Consumer: roraSupportCatalog reads this through governance
  // adapters (governance.growthPosture is the underlying field).
  'verse.growthPosture': {
    kind: 'policy',
    defaults: () => ({
      posture:        'observe',
      acceptScaleHelp: false,
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!GROWTH_POSTURE_VALUES.includes(policy.posture)) {
        errors.push(`policy.posture must be one of ${GROWTH_POSTURE_VALUES.join(', ')}`);
      }
      if (typeof policy.acceptScaleHelp !== 'boolean') {
        errors.push("policy.acceptScaleHelp must be a boolean");
      }
      return errors;
    },
  },

  // PHASE 10B-A3 Task 3 — verse-wide integrity posture.
  // Declares the verse's standing instruction to its moderation
  // pipeline and the platform safety floor: lenient, balanced,
  // strict. Owner-mutable; admin-portal can clamp from above via
  // adminPolicy. Consumer: moderationHooks (postureHint).
  'verse.integrityPosture': {
    kind: 'policy',
    defaults: () => ({
      posture:           'balanced',
      autoQuarantine:    false,
      memberReportWeight: 'normal',
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!INTEGRITY_POSTURE_VALUES.includes(policy.posture)) {
        errors.push(`policy.posture must be one of ${INTEGRITY_POSTURE_VALUES.join(', ')}`);
      }
      if (typeof policy.autoQuarantine !== 'boolean') {
        errors.push("policy.autoQuarantine must be a boolean");
      }
      if (!['low', 'normal', 'elevated'].includes(policy.memberReportWeight)) {
        errors.push("policy.memberReportWeight must be one of low, normal, elevated");
      }
      return errors;
    },
  },

  // PHASE 10B-A2 Task 3 — member onboarding posture.
  // Declares how a newly-joined member is greeted: lightweight (drop
  // straight into defaultSurface), guided (one-time tour), gated
  // (must complete bio before access). Consumer: post-accept invite
  // flow + first-render gate. Owner-mutable (GUARDED).
  'member.onboardingPosture': {
    kind: 'policy',
    defaults: () => ({
      posture:        'lightweight',
      requireBio:     false,
      defaultLanding: 'feed',
    }),
    validate: (policy) => {
      const errors = [];
      if (!policy || typeof policy !== 'object') {
        errors.push("policy must be an object");
        return errors;
      }
      if (!ONBOARDING_POSTURE_VALUES.includes(policy.posture)) {
        errors.push(`policy.posture must be one of ${ONBOARDING_POSTURE_VALUES.join(', ')}`);
      }
      if (typeof policy.requireBio !== 'boolean') {
        errors.push("policy.requireBio must be a boolean");
      }
      if (typeof policy.defaultLanding !== 'string' || !policy.defaultLanding) {
        errors.push("policy.defaultLanding must be a non-empty string");
      }
      return errors;
    },
  },
};

function getBehaviorIds() {
  return Object.keys(BEHAVIOR_REGISTRY);
}

function getBehaviorPolicyDefaults(id) {
  const entry = BEHAVIOR_REGISTRY[id];
  if (!entry) {
    throw new Error(`getBehaviorPolicyDefaults: unknown behavior id '${id}'`);
  }
  return entry.defaults();
}

function validateBehaviorEntry(entry, index) {
  const errors = [];
  const where = `manifest.behaviors[${index}]`;

  if (!entry || typeof entry !== 'object') {
    errors.push(`${where}: entry must be an object`);
    return errors;
  }
  if (!entry.id || typeof entry.id !== 'string') {
    errors.push(`${where}: id must be a non-empty string`);
    return errors;
  }
  const reg = BEHAVIOR_REGISTRY[entry.id];
  if (!reg) {
    errors.push(`${where}: unknown behavior id '${entry.id}'`);
    return errors;
  }
  if (entry.kind !== reg.kind) {
    errors.push(`${where}: kind '${entry.kind}' does not match registry kind '${reg.kind}' for id '${entry.id}'`);
  }
  if (!entry.policy || typeof entry.policy !== 'object') {
    errors.push(`${where}: policy must be an object`);
    return errors;
  }
  const policyErrors = reg.validate(entry.policy);
  for (const e of policyErrors) {
    errors.push(`${where}.${e}`);
  }
  return errors;
}

function validateBehaviorsArray(behaviors) {
  const errors = [];
  if (!Array.isArray(behaviors)) {
    errors.push('manifest.behaviors must be an array');
    return errors;
  }
  const seen = new Set();
  for (let i = 0; i < behaviors.length; i += 1) {
    const entry = behaviors[i];
    const entryErrors = validateBehaviorEntry(entry, i);
    for (const e of entryErrors) errors.push(e);
    if (entry && typeof entry === 'object' && typeof entry.id === 'string') {
      if (seen.has(entry.id)) {
        errors.push(`manifest.behaviors[${i}]: duplicate id '${entry.id}'`);
      }
      seen.add(entry.id);
    }
  }
  return errors;
}

module.exports = {
  BEHAVIOR_KINDS,
  BEHAVIOR_REGISTRY,
  getBehaviorIds,
  getBehaviorPolicyDefaults,
  validateBehaviorEntry,
  validateBehaviorsArray,
};
