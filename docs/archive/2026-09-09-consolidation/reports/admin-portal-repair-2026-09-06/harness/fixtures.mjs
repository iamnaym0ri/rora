// RECON FIXTURES — synthetic data only. No production identity, no live call.
// Volumes are chosen to match realistic operator load (a full page, not one row),
// because the density problems under investigation only appear at volume.

const REASONS = ["spam", "targeted_harassment", "misinformation", "impersonation", "adult_policy_violation", "copyright", "doxxing"];
const SUBJECTS = ["post", "comment", "seed_asset", "main_dm_message", "verse_chat_message", "user_profile"];

// R3 — the DECLARED vocabularies the repaired endpoints send as `facets`.
//
// Deliberately SUPERSETS of what the fixture rows contain. F-15 and F-16 are
// both "the filter options were built from the loaded page", and a fixture whose
// vocabulary equalled its data could not tell a repaired screen from a broken
// one: both would render the same dropdown. The extra members below appear in
// no fixture row, so a filter list built from the page is immediately visible
// as short.
export const REASON_CODE_VOCABULARY = [
  ...REASONS, "self_harm", "violent_threat", "csam_suspected", "coordinated_inauthentic", "off_platform_harm",
].sort();
export const SUBJECT_TYPE_VOCABULARY = [
  ...SUBJECTS, "verse_profile", "verse_resource", "showcase_work", "reader_entry",
].sort();
export const AUDIT_ACTION_VOCABULARY = [
  "content_removed", "content_cleared", "content_soft_hidden", "content_quarantined", "content_restored",
  "user_restricted", "user_banned", "user_ban_lifted", "user_erased",
  "permission_denied", "policy_activated", "policy_version_created",
  "account_created", "account_revoked", "credentials_reset",
  "session_revoked", "mass_session_revoke", "emergency_state_changed",
  "backer_code_batch_generated", "transparency_report_generated", "audit_exported",
].sort();
export const AUDIT_TARGET_VOCABULARY = ["content", "user", "account", "policy", "session", "system", "verse"].sort();
// The moderation slice — what an admin may read. A strict subset, so the
// narrower scope's facet list can be checked against the full one.
export const MODERATION_AUDIT_ACTIONS = [
  "content_removed", "content_cleared", "content_soft_hidden", "content_quarantined", "content_restored",
  "user_restricted", "user_banned", "user_ban_lifted",
].sort();

function iso(minutesAgo) {
  return new Date(Date.now() - minutesAgo * 60000).toISOString();
}

export const queuePending = Array.from({ length: 50 }, (_, i) => ({
  id: i + 1,
  subject_type: SUBJECTS[i % SUBJECTS.length],
  subject_id: `9f3a-${String(i).padStart(4, "0")}-c71b-4e2d-a88f-0b1d${String(i).padStart(4, "0")}`,
  origin_architecture: i % 3 === 0 ? "verse" : "main",
  verse_type: i % 3 === 0 ? "hybrid_club" : null,
  owner_user_id: 1000 + i,
  visibility_state: i % 7 === 0 ? "quarantined" : "visible",
  decision_state: "pending_review",
  assigned_to: i % 4 === 0 ? "b21c9f4e-7a10-4d55-9c2f-3e81a0d47b62" : null,
  reason_codes: [REASONS[i % REASONS.length], REASONS[(i + 2) % REASONS.length]],
  confidence_scores: { [REASONS[i % REASONS.length]]: 0.55 + ((i * 7) % 44) / 100 },
  policy_version: "1.4.2",
  created_at: iso(60 + i * 13),
  updated_at: iso(10 + i * 11),
}));

export const queueFlagged = queuePending.slice(0, 18).map((item) => ({ ...item, decision_state: "auto_flagged" }));

export const reports = Array.from({ length: 50 }, (_, i) => ({
  id: 4000 + i,
  reporter_user_id: 2000 + i,
  subject_type: SUBJECTS[i % SUBJECTS.length],
  subject_id: `9f3a-${String(i).padStart(4, "0")}-c71b-4e2d-a88f-0b1d${String(i).padStart(4, "0")}`,
  origin_architecture: i % 3 === 0 ? "verse" : "main",
  reason_code: REASONS[i % REASONS.length],
  details: "Reporter states the account has posted the same promotional link across eleven communities in under an hour, and that two follow-up replies contained a phone number belonging to a third party.",
  status: ["open", "open", "open", "under_review", "escalated", "resolved_action"][i % 6],
  created_at: iso(30 + i * 17),
}));

export const appeals = Array.from({ length: 24 }, (_, i) => ({
  id: `ap-${1000 + i}`,
  subject_type: SUBJECTS[i % SUBJECTS.length],
  subject_id: `9f3a-${String(i).padStart(4, "0")}-c71b-4e2d-a88f`,
  original_decision: i % 2 ? "removed" : "quarantined",
  appellant_statement: "I was quoting the policy text in order to explain it to another member and the classifier treated the quotation as the violation itself. Please review the full thread rather than the single message.",
  status: ["open", "under_review", "upheld", "overturned", "escalated"][i % 5],
  created_at: iso(120 + i * 61),
}));

export const auditEvents = Array.from({ length: 100 }, (_, i) => ({
  id: 90000 + i,
  actor_account_id: ["b21c9f4e-7a10-4d55-9c2f-3e81a0d47b62", "root-account-id", "admin-account-id"][i % 3],
  actor_tier: ["mod", "root", "admin"][i % 3],
  action_type: ["content_removed", "user_restricted", "permission_denied", "policy_activated", "account_created", "session_revoked", "emergency_state_changed"][i % 7],
  target_type: ["content", "user", "policy", "account", "system"][i % 5],
  target_id: `${7000 + i}`,
  ip_address: `203.0.113.${i % 250}`,
  step_up_verified: i % 6 === 0,
  // Every fourth event shares a correlation id with its neighbours, so the
  // "show everything in this run" affordance has something to find.
  correlation_id: `cor-${Math.floor(i / 4)}-8f2a1b`,
  session_id: `sess-${i % 5}-9c2f-3e81a0d47b62`,
  payload: { action: "content_removed", reasonCodes: [REASONS[i % REASONS.length]], note: "Removed after two independent reports and a confirmed classifier score above the quarantine threshold.", correlationId: `cor-${Math.floor(i / 4)}-8f2a1b` },
  created_at: iso(i * 9),
}));

export const accountsByTier = {
  mod: Array.from({ length: 7 }, (_, i) => ({
    id: `mod-${i}-7a10-4d55-9c2f-3e81a0d47b62`,
    username: `mod_operator_${i}`,
    tier: "mod",
    status: i === 5 ? "suspended" : i === 6 ? "revoked" : "active",
    promoted_by: "root-account-id",
    ip_allowlist: i === 1 ? ["203.0.113.0/24"] : [],
    created_at: iso(60000 + i * 900),
    last_login_at: iso(30 + i * 400),
  })),
  admin: Array.from({ length: 3 }, (_, i) => ({
    id: `admin-${i}-7a10-4d55-9c2f-3e81a0d47b62`,
    username: `admin_operator_${i}`,
    tier: "admin",
    status: "active",
    promoted_by: "root-account-id",
    ip_allowlist: [],
    created_at: iso(80000 + i * 900),
    last_login_at: iso(120 + i * 300),
  })),
  root: [{
    id: "root-account-id",
    username: "root_operator",
    tier: "root",
    status: "active",
    promoted_by: "root-account-id",
    ip_allowlist: [],
    created_at: iso(120000),
    last_login_at: iso(4),
  }],
};

export const userSearch = [
  ...Array.from({ length: 12 }, (_, i) => ({
    user_id: 5100 + i,
    username: `member_${i}_longer_handle`,
    email: `member${i}@example.test`,
    is_banned: i % 5 === 0,
    active_reports_against: (i * 3) % 11,
    removed_content_count: (i * 7) % 23,
    created_at: iso(200000 + i * 800),
  })),
  // R5 — the case the old search could not reach. A HANDLE of "5100", whose id
  // is a different account entirely. `5100` is ambiguous and must find both;
  // `@5100` must find only this one; `user:5100` must find only the other.
  {
    user_id: 7742,
    username: "5100",
    email: "numeric.handle@example.test",
    is_banned: false,
    active_reports_against: 2,
    removed_content_count: 0,
    created_at: iso(150000),
  },
  // An account whose report count could not be read. Must render as
  // unavailable, never as 0.
  {
    user_id: 7743,
    username: "unreadable_counts",
    email: "unknown.counts@example.test",
    is_banned: false,
    active_reports_against: null,
    removed_content_count: null,
    created_at: iso(140000),
  },
];

export const userDetail = {
  user: { user_id: 5101, username: "member_1_longer_handle", is_banned: false, created_at: iso(200800) },
  removedContentCount: 4,
  moderationHistory: Array.from({ length: 30 }, (_, i) => ({
    id: 300 + i,
    event_type: ["content_removed", "user_restricted", "content_quarantined", "ban_applied", "restriction_lifted"][i % 5],
    subject_type: SUBJECTS[i % SUBJECTS.length],
    reason_codes: [REASONS[i % REASONS.length]],
    actor_tier: ["mod", "admin", "root"][i % 3],
    notes: "Actioned after the reporter supplied a screenshot chain showing the same message delivered to eleven separate members.",
    payload: { durationHours: 24, restrictions: { reasons: [REASONS[i % REASONS.length]] } },
    created_at: iso(i * 300),
  })),
  appealHistory: appeals.slice(0, 5),
};

export const caseNotes = Array.from({ length: 6 }, (_, i) => ({
  id: `note-${i}`,
  author_username: `mod_operator_${i % 3}`,
  author_tier: "mod",
  pinned: i === 0,
  body: "Third contact from this member about the same removal. They have now supplied the original draft, which does contain the quoted policy text. Recommend an appeal review rather than another restriction.",
  created_at: iso(i * 900),
}));

export const contentDetail = {
  modState: { ...queuePending[0], visibility_state: "quarantined" },
  rawContent: {
    subject_type: "post",
    subject_id: queuePending[0].subject_id,
    user_id: 5101,
    content_kind: "main_post",
    text_payload: "This is a long-form post body of the kind an operator actually has to read before deciding. ".repeat(14),
    media_payload: [
      { url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='400' height='400' fill='%23222'/><text x='200' y='200' fill='%23888' text-anchor='middle'>fixture</text></svg>", type: "image/svg+xml" },
      { url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='400' height='400' fill='%23333'/></svg>", type: "image/svg+xml" },
    ],
    metadata_snapshot: { post_id: "p-8812", verse_id: 41, edited: true, language: "en", client: "web", ingest_pipeline: "main_v3", flags: { adult: false, external_links: 3 } },
    created_at: iso(700),
  },
  auditTrail: Array.from({ length: 12 }, (_, i) => ({
    id: 500 + i,
    event_type: ["auto_flagged", "reported", "quarantined", "note_added"][i % 4],
    actor_type: i % 2 ? "system" : "privileged_account",
    actor_id: i % 2 ? null : "b21c9f4e-7a10-4d55-9c2f",
    reason_codes: [REASONS[i % REASONS.length]],
    new_state: { note: "Held pending a second reviewer because the classifier score sits inside the disputed band." },
    created_at: iso(700 - i * 40),
  })),
  reports: reports.slice(0, 6),
};

const RISKS = ["read_only", "sensitive_read", "routine_mutation", "moderated_subject_mutation", "sensitive_mutation", "high_blast", "security_critical"];
const SYSTEMS = ["moderation.queue", "identity.accounts", "fulfillment.reservations", "platform.emergency", "intelligence.core", "verse.support", "observability.observer", "automation.policy"];

export const riskPolicy = Object.fromEntries(RISKS.map((risk, i) => [risk, {
  requiresExecutionIntent: i >= 3,
  requiresTypedAck: i >= 4,
  requiresReason: i >= 1,
  requiresDurableRun: i >= 2,
  verification: i >= 3 ? "required" : "optional",
  previewBinding: i >= 5 ? "required" : "optional",
}]));

export const operations = Array.from({ length: 44 }, (_, i) => ({
  operationId: `platform.${SYSTEMS[i % SYSTEMS.length].split(".")[1]}.${["reap", "restrict", "confirm", "release", "pause", "resume", "grant", "revoke", "sweep", "rebuild", "reconcile"][i % 11]}_v${(i % 3) + 1}`,
  displayName: ["Reap stale embed jobs", "Restrict a member", "Confirmation blast", "Release expired reservations", "Pause a scheduler", "Resume a scheduler", "Grant a backer badge", "Revoke a backer code", "Release sweep", "Rebuild the manifest cache", "Reconcile an open run"][i % 11],
  description: "Bounded platform operation registered in the control-plane catalog with a declared risk level, a verifier and a durable run record.",
  system: SYSTEMS[i % SYSTEMS.length],
  risk: RISKS[i % RISKS.length],
  migrationStatus: i % 9 === 0 ? "declared" : "engine",
  genericInvocation: i % 5 === 0 ? "denied" : "allowed",
  previewSupported: i % 3 === 0,
  requiresOwnerGrant: i % 11 === 0,
  reversible: i % 2 === 0,
  idempotent: i % 3 === 0,
  recovery: true,
  httpPath: `/ops/${i}`,
  blockedBy: "phase_1_route_still_authoritative",
  availability: {
    state: ["available", "available", "available", "degraded", "unauthorized", "not_implemented", "dependency_unavailable"][i % 7],
    reason: ["ok", "ok", "ok", "evidence_stale", "tier_insufficient", "not_built", "redis_unreachable"][i % 7],
    text: "Computed on the server for this session.",
    detail: i % 7 === 5 ? { servedBy: "phase_1_route" } : null,
  },
}));

export const controlPlaneOverview = {
  counts: { systems: 18, capabilities: 61, operations: 44, engineMigratedOperations: 44, observationSources: 41, implementedObservationSources: 41 },
  migrationBacklog: Array.from({ length: 5 }, (_, i) => ({ operationId: `platform.legacy.op_${i}`, httpPath: `/ops/legacy-${i}`, note: "Served by its Phase 1 route; migration deferred until the verifier exists." })),
};

export const systems = SYSTEMS.map((systemId, i) => ({
  systemId,
  displayName: systemId.split(".").map((p) => p[0].toUpperCase() + p.slice(1)).join(" "),
  domain: ["moderation", "identity", "fulfillment", "platform"][i % 4],
  authorityBoundary: i % 6 === 0 ? "verse_owner" : "platform",
  controllability: ["observe_and_operate", "observe_only", "operate_only"][i % 3],
  dependsOn: i % 2 ? ["postgres", "redis"] : ["postgres"],
  description: "A registered platform system with declared dependencies, an authority boundary and its own observation sources.",
}));

export const contracts = {
  verseBoundary: { rule: "A platform tier never reaches a Verse owner's internals. Reaching requires a live owner grant, not a tier.", platformTiersReaching: { allowed: false, reason: "cross_plane_relation" } },
  observer: { identity: { actorId: "rora.observer.resident" }, mayExecuteOperations: false, verbs: ["read", "observe", "analyse", "recommend"] },
  intelligence: { configuration: [{ tier: "routine", configured: true }, { tier: "reasoning", configured: true }, { tier: "critical", configured: false }] },
  recommendation: { rule: "A recommendation records human judgement. Approving one never authorizes or dispatches the operation it names." },
};

export const runs = {
  open: Array.from({ length: 3 }, (_, i) => ({ id: 8800 + i, operation_id: operations[i].operationId, lifecycle_state: ["failed_after_effect", "reconciliation_required", "verification_failed"][i], effect_state: "effect_possible", started_at: iso(200 + i * 90) })),
  recent: Array.from({ length: 20 }, (_, i) => ({ id: 8700 + i, operation_id: operations[i % operations.length].operationId, lifecycle_state: ["completed", "completed", "failed_before_effect", "reconciled"][i % 4], effect_state: i % 4 === 2 ? "no_effect" : "effect_applied", started_at: iso(i * 45), correlation_id: `cor-${i}-4b7d19` })),
};

export const coverage = systems.map((s, i) => ({ systemId: s.systemId, displayName: s.displayName, implementedSources: (i % 5) + 1, operable: i % 3 !== 0, engineOperations: i % 3 === 0 ? 0 : (i % 4) + 1, operations: operations.slice(i, i + 3).map((o) => o.operationId) }));

export const versesInventory = {
  counts: { total: 34, active: 29, archived: 4, ownerGoverned: 31, platformPredefined: 3 },
  supportCounts: { grantsNotRevoked: 1, pendingRequests: 2, accessEvents: 17 },
  verses: Array.from({ length: 34 }, (_, i) => ({
    verseId: 40 + i,
    slug: `community-slug-${i}`,
    recipe: ["hybrid_club", "reader", "showcase_wall", "collection_atlas", "discovery_loop"][i % 5],
    status: i % 9 === 0 ? "archived" : "active",
    visibility: i % 4 === 0 ? "unlisted" : "public",
    ownerGoverned: i % 12 !== 0,
    ownerUserId: 6000 + i,
    support: { activeGrants: i === 3 ? 1 : 0 },
  })),
};

export const verseEnvelope = {
  verseId: 41,
  slug: "community-slug-1",
  recipe: "hybrid_club",
  status: "active",
  visibility: "public",
  payloadVersion: "2.3.0",
  createdAt: iso(90000),
  moderationOverlay: { present: false },
  capacity: { activeMembers: 214, resources: 38, attachedServices: 4 },
  ownerGoverned: true,
  ownerInternals: {
    note: "Everything below is governed by the Verse owner. A platform tier does not reach it; only a live owner grant does.",
    yourGrant: null,
    locked: [
      { area: "Member roster and roles", capability: "verse.members.read" },
      { area: "Channel content and history", capability: "verse.content.read" },
      { area: "Attached services and bindings", capability: "verse.services.read" },
      { area: "Owner analytics and insights", capability: "verse.analytics.read" },
    ],
  },
};

export const containment = {
  contract: {
    claim: {
      limits: "Containment governs what the platform serves about this Verse. It does not reach anything its owner governs, and it does not remove content.",
      restricted: "Restricted stops promotion and admits nobody new: discovery, search, preview, invite and join all refuse.",
      quarantined: "Quarantined is restricted plus the platform stops serving the Verse at all. Moderation, Admin and internal services stay exempt by design.",
    },
    surfaces: Array.from({ length: 7 }, (_, i) => ({ surface: ["public_discovery", "search_index", "verse_preview", "invite_acceptance", "join_request", "home_rail", "share_link"][i], blocks: i % 2 ? ["restricted", "quarantined"] : ["quarantined"], effect: "The route refuses by class before any Verse read happens." })),
    notContained: ["Existing member access to the Verse itself", "Direct messages between existing members", "Owner administration of the Verse", "Moderation and Admin inspection", "Background workers and internal services"],
  },
  history: [],
};

export const incidents = {
  counts: { open: 4, resolved: 9, closed: 21, openBySeverity: { critical: 1, high: 1, moderate: 2 } },
  incidents: Array.from({ length: 14 }, (_, i) => ({
    id: `${String(i).padStart(8, "0")}-4b7d-4e2d-a88f-0b1d0000000${i % 10}`,
    title: ["Embed worker lease not released", "Redis rate-limit backend unreachable", "Reservation confirmation mail bouncing", "Observer sweep behind schedule", "Intelligence provider returning 429"][i % 5],
    primary_system_id: SYSTEMS[i % SYSTEMS.length],
    origin: ["observer_promotion", "human_declared", "automation_escalation"][i % 3],
    severity: ["critical", "high", "moderate", "low"][i % 4],
    severity_basis: i % 4 === 0 ? "human_override" : "rule",
    state: ["declared", "investigating", "contained", "monitoring", "resolved"][i % 5],
    assigned_tier: ["root", "admin", null][i % 3],
    declared_at: iso(i * 220),
  })),
};

export const incidentDetail = {
  incident: { ...incidents.incidents[0], stateText: "Declared and not yet acknowledged by an operator." },
  answers: {
    whatIsBroken: "The embed worker holds job leases past their expiry, so new jobs queue behind rows that will never complete.",
    whenDidItBegin: iso(240),
    whoDetectedIt: "resident_observer",
    didAutomationAct: false,
    didAHumanAct: true,
    whatStillNeedsAttention: "One run remains effect-possible and nobody has established whether the reap landed.",
  },
  openRuns: [runs.open[0]],
  runs: runs.recent.slice(0, 6).map((r) => ({ ...r, actor_kind: r.id % 2 ? "automation" : "privileged_account", automation_policy_id: r.id % 2 ? 3 : null, command_key: r.operation_id })),
  timeline: Array.from({ length: 14 }, (_, i) => ({
    id: `tl-${i}`,
    actor_kind: ["observer", "privileged_account", "automation", "system"][i % 4],
    event_type: ["incident_declared", "state_changed", "run_started", "note_added", "severity_overridden"][i % 5],
    occurred_at: iso(240 - i * 12),
    summary: "The observer recorded a fourth consecutive stale-lease observation on the embed worker and promoted the anomaly to an incident routed to Root.",
    evidence_refs: [`obs-${i}`, `run-${8800 + (i % 3)}`],
  })),
};

export const automation = {
  runtime: { posture: "paused", paused_reason: "Held pending the first policy review after deployment." },
  counts: { policies: 3, enabledPolicies: 1, autoExecutePolicies: 0, automationAttempts: 0, openBreakers: 1 },
  contract: {
    identity: { actorId: "rora.automation.cycle" },
    forbidden: ["Issue an execution intent", "Hold an operator tier", "Hold a Verse owner grant", "Reach any emergency control", "Act on evidence older than fifteen minutes"],
    credentialConfigured: true,
    credentialDistinctFromObserver: true,
  },
  policies: Array.from({ length: 3 }, (_, i) => ({
    id: i + 1,
    policy_key: ["reap_stale_embed_leases", "pause_scheduler_on_backlog", "restrict_verse_on_confirmed_abuse"][i],
    operation_id: operations[i].operationId,
    scope_ref: `system:${SYSTEMS[i]}`,
    enabled: i === 0,
    mode: i === 0 ? "propose_only" : "auto_execute",
    breaker_state: i === 2 ? "open" : "closed",
    breaker_reason: i === 2 ? "three consecutive verification failures" : null,
    description: "Reaps embed-job leases that have been held past expiry, but only while the queue is measurably backed up and no operator run is already open.",
    conditions: Array.from({ length: 4 }, (_, c) => ({ kind: ["evidence_fresh", "metric_above", "no_conflicting_run", "within_window"][c], position: c, params: { threshold: 30, window: "15m" } })),
    cooldown_seconds: 900,
    max_attempts_per_hour: 2,
    max_attempts_per_incident: 1,
    version: i + 1,
    last_fired_at: null,
  })),
  decisions: Array.from({ length: 40 }, (_, i) => ({
    id: `d-${i}`,
    decision: ["condition_not_met", "cooldown", "automation_paused", "evidence_stale", "allowed", "breaker_open", "dependency_unavailable"][i % 7],
    simulated: i % 5 === 0,
    policy_key: ["reap_stale_embed_leases", "pause_scheduler_on_backlog", "restrict_verse_on_confirmed_abuse"][i % 3],
    policy_version: (i % 3) + 1,
    reason: "metric_above(threshold=30) did not hold: the measured backlog was 11 at evaluation time.",
    run_id: i % 7 === 4 ? 8700 + i : null,
    evaluated_at: iso(i * 17),
  })),
};

export const health = {
  counts: { healthy: 11, degraded: 3, unavailable: 1, stale: 2, unknown: 1, never_observed: 0 },
  correlation: { correlated: true, systems: ["moderation.queue", "identity.accounts"], shared: ["postgres"] },
  systems: systems.map((system, i) => ({
    system,
    health: {
      state: ["healthy", "healthy", "degraded", "stale", "unavailable"][i % 5],
      text: "Measured from the most recent successful observation of this system's declared sources.",
      confidence: i % 3 === 0 ? "measured" : "derived",
      reason: ["fresh_observation", "fresh_observation", "source_partial", "evidence_older_than_freshness_window", "source_unreachable"][i % 5],
      observedAt: iso(i * 6),
      source: `${system.systemId}.primary`,
    },
  })),
};

export const observations = Array.from({ length: 25 }, (_, i) => ({
  id: `obs-${i}`,
  systemId: SYSTEMS[i % SYSTEMS.length],
  sourceId: `${SYSTEMS[i % SYSTEMS.length]}.primary`,
  healthImplication: ["healthy", "degraded", "unavailable"][i % 3],
  mechanism: ["query", "probe", "heartbeat"][i % 3],
  kind: ["gauge", "counter", "state"][i % 3],
  observedAt: iso(i * 4),
  freshnessSeconds: 300,
  detail: { measured: { rows: 1284, latencyMs: 41, lagSeconds: 0 }, thresholds: { warn: 500, fail: 2000 }, source: { table: "platform_process_runs", filter: "kind='embed_worker'" }, note: "Sampled once per sweep; the value is the most recent row, not an average." },
}));

export const anomalies = Array.from({ length: 12 }, (_, i) => ({
  id: `${String(i).padStart(8, "0")}-aaaa-4e2d-a88f-0b1d0000000${i % 10}`,
  system_id: SYSTEMS[i % SYSTEMS.length],
  classification: ["threshold_breach", "flapping", "absent_evidence", "dependency_correlated"][i % 4],
  status: ["candidate", "confirmed", "resolved"][i % 3],
  severity: ["low", "moderate", "high", "critical"][i % 4],
  reason: "Four consecutive observations placed the embed-job lease age above the declared threshold, and the dependency it shares with the queue system was healthy throughout.",
  occurrence_count: 4 + i,
  last_observed_at: iso(i * 8),
  flapping: i % 4 === 1,
}));

export const analyses = Array.from({ length: 8 }, (_, i) => ({
  id: `an-${i}`,
  tier: ["routine", "reasoning", "critical"][i % 3],
  status: ["completed", "completed", "failed"][i % 3],
  started_at: iso(i * 30),
  result: { summary: "The lease ages cluster on a single worker identity, which points at a crashed process rather than a systemic backlog.", hypothesis: "A worker exited without releasing its lease and the reaper threshold is longer than the restart interval." },
  failure_reason: null,
  provider: "anthropic",
  model: "claude-sonnet-5",
  confidence: 0.72,
  escalation_depth: i % 3,
}));

export const observerPayload = {
  contract: { identity: { actorId: "rora.observer.resident" } },
  runtime: {
    status: "alive",
    heartbeatAgeSeconds: 42,
    state: { last_sweep_completed_at: iso(3), sources_succeeded: 39, sources_failed: 2, highest_tier: "reasoning", next_sweep_at: iso(-5) },
  },
  readOnlyProof: [],
  historicalOperationUncertainty: runs.open,
  runs: Array.from({ length: 10 }, (_, i) => ({ id: `sw-${i}`, lifecycle_state: "completed", started_at: iso(i * 15), sources_succeeded: 39, sources_expected: 41, observations_written: 39, intelligence_calls: { routine: 2, reasoning: i % 3 } })),
};

export const recommendations = Array.from({ length: 9 }, (_, i) => ({
  id: `${String(i).padStart(8, "0")}-bbbb-4e2d-a88f-0b1d0000000${i % 10}`,
  recommended_operation_id: operations[i].operationId,
  scope_ref: `system:${SYSTEMS[i % SYSTEMS.length]}`,
  status: ["proposed", "acknowledged", "approved", "dismissed"][i % 4],
  rationale: "Reaping the stale leases would clear the queue head; the run is reversible and the verifier can confirm the lease count afterwards.",
  confidence: 0.61 + i / 100,
  analysis_tier: ["deterministic", "reasoning"][i % 2],
}));

export const reportsList = Array.from({ length: 7 }, (_, i) => ({
  id: `rep-${i}`,
  title: "Embed worker lease retention across the last seven sweeps",
  report_type: ["incident_summary", "trend_report", "dependency_review"][i % 3],
  status: ["completed", "partial"][i % 2],
  summary: "Lease age rose monotonically across seven sweeps on one worker identity while every other declared source stayed inside its threshold.",
  evidence_refs: ["obs-1", "obs-2", "obs-3"],
  anomaly_ids: ["an-1"],
  analysis_ids: ["a-1"],
  intelligence_used: i % 2 === 0,
}));

export const readiness = {
  protections: { mode: "degraded", throttling: "in_memory", stepUpStore: "shared_db", sessionStore: "shared", executionIntents: "shared_db", opsLedger: "shared_db", ipAllowlistParsing: "full", degradedReasons: ["redis_unconfigured"] },
  dependencies: { redis: { backend: "in_memory", configured: false, ready: false, latencyMs: null }, supabase: { ready: true, latencyMs: 38 } },
  mail: { hasResendKey: true, hasFromAddress: true },
  liveSignals: {
    deployment: { short: "4fc7df4" },
    heartbeat: { status: "available", value: { ageSeconds: 27, writersInWindow: 1 } },
    probes: { status: "stale", reason: "The newest probe observation is older than its declared freshness window." },
    workers: { status: "available", value: { embed_worker: {}, retention_job: {} } },
    sessionStore: { status: "unavailable", reason: "Configuration is read from env; no live round trip is performed." },
  },
  observations: Object.fromEntries([
    ["activeSessions", 3], ["loginSuccessLast24h", 11], ["loginFailedLast24h", 2], ["permissionDeniedLastHour", 0],
    ["reportsOpen", 41], ["appealsOpen", 7], ["bugReportsOpen", 12], ["confirmationEmailsPending", 318], ["reopenInvitesPending", 0],
  ].map(([k, v]) => [k, { status: "available", value: v }]).concat([
    ["sessionsByTier", { status: "available", value: { mod: 1, admin: 1, root: 1 } }],
    ["reservations", { status: "available", value: { reserved: 412, claimed: 88, released: 12, expired: 3, cancelled: 1 } }],
    ["backerCodes", { status: "available", value: { active: 640, reserved: 12, redeemed: 88, revoked: 4, expired: 0 } }],
    ["systemSettings", { status: "available", value: true }],
    ["privilegedExecutionIntents", { status: "available", value: true }],
    ["privilegedOpsRuns", { status: "available", value: true }],
    ["userCaseNotes", { status: "available", value: true }],
    ["privilegedSessionStepUpColumns", { status: "unavailable", reason: "column_absent" }],
  ])),
  sessions: { active: 3, byTier: { mod: 1, admin: 1, root: 1 } },
  auth: { loginSuccessLast24h: 11, loginFailedLast24h: 2, permissionDeniedLastHour: 0 },
  workQueues: { reportsOpen: 41, appealsOpen: 7, bugReportsOpen: 12 },
  reservations: { reserved: 412, claimed: 88, released: 12, expired: 3, cancelled: 1 },
  reservationReadiness: { confirmationsPending: 318, reopenPending: 0 },
  backerCodes: { active: 640, reserved: 12, redeemed: 88, revoked: 4, expired: 0 },
};

export const supportServices = {
  counts: { total: 14, platformEnabled: 11, platformDisabled: 3 },
  countsSummary: { available: true, totalVerses: 34, totalSelfVerse: 31, totalPredefined: 3 },
  policyStore: { available: true, source: "durable_store" },
  services: Array.from({ length: 14 }, (_, i) => ({
    id: `rora.support.${["moderation", "analytics", "invites", "resources", "chat", "search", "media", "notifications", "billing", "insights", "referrals", "exports", "backup", "translation"][i]}`,
    label: ["Moderation", "Analytics", "Invites", "Resources", "Chat", "Search", "Media", "Notifications", "Billing", "Insights", "Referrals", "Exports", "Backup", "Translation"][i],
    description: "A platform service a Verse owner can attach. The overlay below controls whether Rora offers it at all; the owner still decides whether to bind it.",
    serviceState: ["enabled", "enabled", "degraded", "disabled", "future"][i % 5],
    implementationStatus: ["active", "active", "partial", "future", "unavailable"][i % 5],
    mode: ["pull", "push", "hybrid"][i % 3],
    roraAuthority: ["platform_owned", "owner_bound", "shared"][i % 3],
    runtimeControllable: i % 3 !== 2,
    runtimeEffect: i % 3 !== 2 ? "gates_binding" : "catalog_only",
    runtimeEvidence: i % 3 !== 2 ? "verseSupportArch/serviceGate.js:118" : null,
    runtimeMessage: "Disabling this stops new bindings; existing bindings keep serving until their owner detaches them.",
    ownerInteraction: "binds_and_configures",
    adminInteraction: "policy_overlay_only",
    permissionScopes: ["verse.services.read", "verse.services.bind"],
    currentLimitations: ["Counts exclude archived Verses.", "Existing bindings are not revoked when the overlay is disabled."],
    failureModes: ["The pull is refused by name when the Verse has no binding.", "A degraded service still accepts bindings and answers with partial data."],
    backingFile: "verseSupportArch/roraSupportCatalog.js",
    verseCounts: { available: i % 6 !== 5, attachedTotal: (i * 3) % 29, totalVerses: 34, attachedSelfVerse: (i * 2) % 27, attachedPredefined: i % 3, reason: i % 6 === 5 ? "count_query_timeout" : null },
    policy: { platformEnabled: i % 5 !== 3, note: "", updatedAt: iso(4000 + i * 90), updatedBy: "root_operator" },
  })),
};

export const reservationSearch = {
  total: 412,
  items: Array.from({ length: 25 }, (_, i) => ({
    id: 9000 + i,
    username: `reserved_handle_${i}`,
    reserved_for_email: `backer${i}@example.test`,
    status: ["reserved", "claimed", "released", "expired"][i % 4],
    reward_tier: i % 2 ? "username_priority" : "username_standard",
    reserved_at: iso(50000 + i * 200),
  })),
};

export const intelligenceEconomics = {
  state: "ok",
  windowHours: 24,
  totalAttempts: 1284,
  spend: { amount: 3.4712, isComplete: false, pricedAttempts: 1207, unpricedAttempts: 77, indeterminateAttempts: 4 },
  byWorkloadProviderModel: Array.from({ length: 9 }, (_, i) => ({
    workload: ["observer_analysis", "recipe_translation", "moderation_review", "insight_generation"][i % 4],
    provider: ["anthropic", "openai"][i % 2],
    model: ["claude-sonnet-5", "claude-haiku-4-5", "gpt-5.5-mini"][i % 3],
    attempts: 40 + i * 19,
    unpricedAttempts: i % 4 === 0 ? 7 : 0,
    amount: 0.04 + i * 0.11,
  })),
};

export const intelligenceReliability = {
  state: "ok",
  windowHours: 24,
  attempts: 1284,
  latencyMs: { p50: 812, p95: 4210 },
  outcomes: { succeeded: 1194, failed: 61, refused: 21, timed_out: 8 },
  billing: { knownUsage: 1207, knownUnbilled: 61, usageUnavailable: 12, possiblyProcessed: 4, indeterminate: 0 },
};

export const intelligenceRouting = {
  effectiveSource: "policy",
  capabilityRevision: 7,
  activeRevision: {
    seq: 4,
    activatedAt: iso(9000),
    note: "Moves observer analysis onto the cheaper routine tier after the cost review.",
    rules: Array.from({ length: 7 }, (_, i) => ({ workload: ["observer_analysis", "recipe_translation", "moderation_review"][i % 3], call_role: i % 2 ? "primary" : null, provider_id: ["anthropic", "openai"][i % 2], model_policy_key: `policy.${["routine", "reasoning", "critical"][i % 3]}.v2` })),
  },
  // Distinct provider:id pairs — a real registry cannot hold two rows for the
  // same model under the same provider, and duplicates here produced a React
  // key warning that looked like a portal defect.
  models: [
    { provider: "anthropic", id: "claude-opus-5", provenance: "registry" },
    { provider: "anthropic", id: "claude-sonnet-5", provenance: "registry" },
    { provider: "anthropic", id: "claude-haiku-4-5", provenance: "env_bootstrap" },
    { provider: "openai", id: "gpt-5.5", provenance: "registry" },
    { provider: "openai", id: "gpt-5.5-mini", provenance: "env_bootstrap" },
  ],
  modelPolicy: { routine: { model: "claude-haiku-4-5", maxOutputTokens: 2048 }, reasoning: { model: "claude-sonnet-5", maxOutputTokens: 8192 }, critical: { model: "claude-opus-5", maxOutputTokens: 16384 } },
  executionPolicy: { retries: 2, deadlineMs: 60000, backoff: "exponential" },
};

export const intelligenceHealth = {
  state: "ok",
  evidenceWindowCalls: 1284,
  providers: [
    { providerId: "anthropic", label: "Anthropic", configured: true, routed: true, reachable: true, state: "healthy" },
    { providerId: "openai", label: "OpenAI", configured: true, routed: false, reachable: null, state: "idle" },
    { providerId: "google", label: "Google", configured: false, routed: false, reachable: null, state: "unavailable" },
  ],
  routes: Array.from({ length: 6 }, (_, i) => ({ route: `${["observer_analysis", "recipe_translation", "moderation_review"][i % 3]}.${["primary", "fallback"][i % 2]}`, provider: "anthropic", model: "claude-sonnet-5", source: i % 2 ? "policy" : "bootstrap", state: ["healthy", "unknown"][i % 2] })),
};

export const intelligenceGaps = { state: "ok", totalLostAttempts: 3, guarantee: "best_effort_durable", oldestLossAt: iso(30000), gaps: Array.from({ length: 3 }, (_, i) => ({ id: `g-${i}`, detected_at: iso(20000 + i * 900), reason: ["postgres_unreachable", "buffer_overflow", "process_exit"][i], workload: "observer_analysis", provider: "anthropic", model: "claude-sonnet-5", attempt_count: i + 1 })) };

export const bugReports = Array.from({ length: 30 }, (_, i) => ({
  id: `bug-${String(i).padStart(4, "0")}-4e2d-a88f`,
  title: ["Verse chat scroll jumps when a new message arrives", "Reader archive name renders as the Verse name", "Explore grid collapses on a narrow phone", "Settings 2FA QR never loads", "Backer claim code rejected as already used"][i % 5],
  severity_level: ["critical", "moderate", "minor"][i % 3],
  category: ["feature_broken", "visual_glitch", "data_integrity", "authentication_issue", "performance_minor"][i % 5],
  status: ["open", "in_progress", "needs_info", "resolved", "escalated"][i % 5],
  assigned_to: i % 3 === 0 ? "admin-0-7a10-4d55-9c2f-3e81a0d47b62" : null,
  created_at: iso(i * 190),
  // Some reports have never been opened by anyone. The portal must mark exactly
  // those as new, and keep marking them until somebody opens them. The stride
  // is 4 rather than 3 deliberately: severity cycles every 3, and a shared
  // stride would make every unopened report critical, hiding the whole unread
  // state from an admin and making the tier-scoped count untestable.
  first_viewed_at: i % 4 === 0 ? null : iso(i * 120),
}));

export const feedbackItems = Array.from({ length: 26 }, (_, i) => ({
  id: `fb-${String(i).padStart(4, "0")}-4e2d-a88f`,
  subject: ["Please add a way to pin a channel", "The reader layout is beautiful", "Deleting my account was confusing", "Search never finds my own posts", "Why can I not rename a Verse"][i % 5],
  category: ["feature_request", "praise", "complaint", "experience_feedback", "deletion_event"][i % 5],
  status: ["open", "under_review", "responded", "closed"][i % 4],
  assigned_to: i % 4 === 0 ? "admin-0-7a10-4d55-9c2f-3e81a0d47b62" : null,
  created_at: iso(i * 240),
  first_viewed_at: i % 4 === 0 ? null : iso(i * 150),
}));

export const activePolicy = {
  id: 12,
  version: "1.4.2",
  is_active: true,
  created_at: iso(40000),
  activated_at: iso(39000),
  // Mirrors DEFAULT_POLICY_CONFIG in moderationArch/moderation/policyService.js.
  // It previously carried invented `appealWindowDays` / `classifierWeights`
  // sections, which nothing reads — cloning it produced a draft the contract
  // correctly refused, which looked like a portal bug and was a fixture bug.
  policy_config: {
    autoFlagThresholds: { reportCount: 3, confidenceScore: 0.8 },
    autoQuarantineThresholds: { reportCount: 5, confidenceScore: 0.92 },
    rateLimits: { postsPerHour: 12, commentsPerHour: 24, messagesPerMinute: 8 },
    textBlocklist: [],
    autoRemovePatterns: [],
    classifiers: { textPatternMatching: true, mediaHashMatching: true },
  },
};

export const policyVersions = Array.from({ length: 8 }, (_, i) => ({
  id: 12 - i,
  version: `1.4.${2 - i < 0 ? 0 : 2 - i}-${i}`,
  is_active: i === 0,
  created_at: iso(40000 + i * 4000),
  activated_at: i === 0 ? iso(39000) : null,
  policy_config: activePolicy.policy_config,
}));

export const transparencyReport = {
  period: { from: iso(129600), to: iso(0) },
  content_actions: { total: 1841, by_reason_code: { spam: 902, targeted_harassment: 311, misinformation: 208, impersonation: 144, copyright: 121, doxxing: 90, adult_policy_violation: 65 }, by_subject_type: { post: 1102, comment: 501, main_dm_message: 138, verse_chat_message: 100 } },
  reports: { total_received: 2410, resolved_with_action: 1502, resolved_no_action: 771, escalated: 96, pending: 41 },
  appeals: { total_received: 312, upheld: 201, overturned: 84, pending: 27, overturn_rate: 0.269 },
  user_actions: { total_bans: 88, total_restrictions: 412, bans_lifted: 19 },
  bug_reports: { total_received: 214, resolved: 168, by_severity: { critical: 12, moderate: 91, minor: 111 } },
};

export const performanceMods = Array.from({ length: 7 }, (_, i) => ({
  account_id: `mod-${i}`,
  username: `mod_operator_${i}`,
  actions_taken: 400 - i * 41,
  items_cleared: 120 - i * 9,
  items_soft_hidden: 40 - i * 3,
  items_quarantined: 88 - i * 7,
  items_removed: 152 - i * 12,
  reports_resolved: 210 - i * 18,
  escalation_rate: 0.12 + i * 0.07,
  reversal_rate: 0.04 + i * 0.04,
}));

export const backerStats = { active: 640, reserved: 12, redeemed: 88, revoked: 4, expired: 0, lifetimeGenerated: 744, lifetimeCap: 1000 };

export const stats = { pendingReview: 50, flagged: 18, openReports: 41, openAppeals: 7, openBugReports: 12, openFeedback: 9, assignedToMe: 6 };

// Mirrors POLICY_FIELD_SPEC in backend-logic/moderationArch/moderation/policyContract.js,
// which /policy/active now sends to the editor (F-24).
export const policyFieldSpec = {
  autoFlagThresholds: { kind: "object", label: "Auto-flag thresholds", fields: {
    reportCount: { kind: "integer", min: 1, max: 1000, label: "Reports before auto-flagging" },
    confidenceScore: { kind: "number", min: 0, max: 1, label: "Classifier confidence before auto-flagging" } } },
  autoQuarantineThresholds: { kind: "object", label: "Auto-quarantine thresholds", fields: {
    reportCount: { kind: "integer", min: 1, max: 1000, label: "Reports before auto-quarantine" },
    confidenceScore: { kind: "number", min: 0, max: 1, label: "Classifier confidence before auto-quarantine" } } },
  rateLimits: { kind: "object", label: "Rate limits", fields: {
    postsPerHour: { kind: "integer", min: 1, max: 10000, label: "Posts per hour" },
    commentsPerHour: { kind: "integer", min: 1, max: 10000, label: "Comments per hour" },
    messagesPerMinute: { kind: "integer", min: 1, max: 1000, label: "Messages per minute" } } },
  textBlocklist: { kind: "stringArray", maxItems: 5000, maxItemLength: 200, label: "Text blocklist" },
  autoRemovePatterns: { kind: "regexArray", maxItems: 500, maxItemLength: 500, label: "Auto-remove patterns" },
  classifiers: { kind: "booleanMap", label: "Classifiers" },
};

// ─── PLATFORM AUDIENCE ──────────────────────────────────────────────────────
//
// Deliberately shaped around the states that are easy to get wrong, not around
// a tidy month of numbers:
//
//   · days 0–9   RECORDED, signups and totals only. Activity was not being
//                measured yet — the case a chart must not draw as zero.
//   · days 10–12 NOT RECORDED AT ALL. The job did not run. A gap, not a trough.
//   · days 13–29 fully recorded, activity included.
//   · age coverage is 38%, so every average must carry its denominator.
const AUDIENCE_DAYS = 30;

function audienceDay(index) {
  const date = new Date(Date.now() - (AUDIENCE_DAYS - 1 - index) * 86400000);
  return date.toISOString().slice(0, 10);
}

export const audienceSeries = Array.from({ length: AUDIENCE_DAYS }, (_, i) => {
  const day = audienceDay(i);
  if (i >= 10 && i <= 12) return null;              // the job did not run

  const total = 41820 + i * 137;
  const activityRecorded = i > 12;
  return {
    day,
    new_users: 96 + ((i * 17) % 61),
    total_users: total,
    active_users: activityRecorded ? 7100 + ((i * 211) % 900) : null,
    returning_users: activityRecorded ? 6400 + ((i * 173) % 700) : null,
    inactive_users: activityRecorded ? total - (7100 + ((i * 211) % 900)) : null,
    activity_recorded: activityRecorded,
    inactive_window_days: activityRecorded ? 30 : null,
    average_age: Number((26.4 + Math.sin(i / 5) * 0.6).toFixed(1)),
    median_age: 25,
    age_coverage: 0.38,
    age_bands: { "16_17": 940, "18_24": 6120, "25_34": 5980, "35_44": 1840, "45_54": 720, "55_plus": 290 },
    computed_at: new Date().toISOString(),
  };
}).filter(Boolean);
