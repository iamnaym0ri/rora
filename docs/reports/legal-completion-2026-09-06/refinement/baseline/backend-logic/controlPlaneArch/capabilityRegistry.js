// RORA CONTROL PLANE — Phase 2, Core B + Core K.
// THE CAPABILITY REGISTRY AND THE SENSITIVE-READ MODEL.
//
// "What may be done, and by whom?" — the second and third of §4's three
// questions, kept apart from the first (`systemRegistry.js`) and from the
// fourth (`operationRegistry.js`).
//
//     CAPABILITY   a CLASS of legitimate authority   platform.emergency.manage
//     OPERATION    one executable action              activate full lockdown
//
// The distinction is not pedantry. An operation is a thing you run once; a
// capability is a thing you are allowed to be. Collapse them and every new
// dangerous button needs a new tier conditional in a router — which is exactly
// the shape the recon found, and exactly what §7 forbids repeating.
//
// ─── TIER IS AN INPUT, NOT THE ANSWER (§7.1) ────────────────────────────────
//
// `mod`/`admin`/`root` remain valid and remain authoritative for the questions
// they already answer. Nothing here replaces `privilegePolicyGate.assertCan`;
// that gate still runs first and still owns the tier decision for its action.
// What a capability adds is the three axes a tier cannot express:
//
//     allowedActorKinds   an observer is not a junior operator
//     scopeTypes          root is not "every resource everywhere"
//     grantSources        some authority no tier can ever supply
//
// A capability resolution is therefore a conjunction, and `authority.js`
// evaluates all of it. If any axis denies, the capability denies, and the
// denial names WHICH axis — because "Forbidden" with no reason is how an
// operator learns to stop trusting the console.
//
// ─── THE ANTI-DRIFT CONTRACT ────────────────────────────────────────────────
//
// Every capability names the legacy `ACTION_TIERS` keys it corresponds to, and
// a contract test asserts:
//
//   · every named action exists in the policy gate (no invented authority);
//   · the capability's `minTier` equals the STRICTEST tier among its actions
//     (so the registry can never advertise authority looser than the gate).
//
// That is §22 applied to authority: one semantic truth, two unavoidable
// representations, contract-tested rather than hand-synchronised.

import { ACTOR_KIND, UNIMPLEMENTED_ACTOR_KINDS } from "./actor.js";
import { SCOPE_TYPE } from "./scope.js";
import { hasSystem } from "./systemRegistry.js";

/** Where the authority to satisfy a capability can come from. */
export const GRANT_SOURCE = Object.freeze({
  /** The operator's global privileged tier. The only source implemented in Phase 2. */
  HUMAN_TIER: "human_tier",
  /** A non-human identity authenticated as itself. Phase 3 gives the observer one. */
  SYSTEM_IDENTITY: "system_identity",
  /**
   * PHASE 4, DECLARED AND UNIMPLEMENTED.
   * An explicit, purpose-bound, expiring, revocable grant from a Verse owner.
   * No code path mints one. `authority.js` denies with `owner_grant_required`.
   */
  VERSE_OWNER_GRANT: "verse_owner_grant",
  /**
   * PHASE 5, IMPLEMENTED. A human-authored, human-armed automation policy.
   * `authority.js` returns this — and ONLY this — for an automation actor, so a
   * capability that does not list it is unreachable by automation no matter
   * what else is true.
   */
  AUTOMATION_POLICY: "automation_policy",
});

/**
 * CORE K — what a capability's READS disclose.
 *
 * Admin authority is not only about writes, and the recon found the read side
 * entirely unclassified: Support detail reads were not audited at all despite a
 * router comment claiming they were. Classifying the read is what lets the risk
 * model demand a purpose for one and not for another.
 */
export const READ_SENSITIVITY = Object.freeze({
  /** Discloses nothing about a person or a Verse's insides. */
  NONE: "none",
  /** Platform-operational state: counts, health, configuration. */
  PLATFORM_OBSERVATION: "platform_observation",
  /** A specific user's private data. Requires purpose and durable audit. */
  USER_PRIVATE: "user_private",
  /** Content inside a Verse, read for platform safety. The envelope, looking in. */
  VERSE_ENVELOPE_INSPECTION: "verse_envelope_inspection",
  /** PHASE 4: owner-internal data read under an owner grant. Nothing produces this today. */
  VERSE_INTERNAL_SUPPORT: "verse_internal_support",
});

const CAPABILITY_LIST = [
  // ── Control-plane self-description ───────────────────────────────────────
  {
    capabilityId: "platform.control_plane.read",
    system: "admin.control_plane",
    displayName: "Read the control-plane registry",
    description: "List registered systems, dependencies, capabilities and operations, with this actor's authority decision for each.",
    actions: ["view_control_plane"],
    minTier: "admin",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT, ACTOR_KIND.OBSERVER],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER, GRANT_SOURCE.SYSTEM_IDENTITY],
    readSensitivity: READ_SENSITIVITY.PLATFORM_OBSERVATION,
    automationEligible: true,
  },

  // ── Platform observability ───────────────────────────────────────────────
  {
    capabilityId: "platform.health.read",
    system: "admin.control_plane",
    displayName: "Read platform readiness",
    description: "Read the typed readiness snapshot: dependencies, protections, heartbeat and probe observations.",
    actions: ["view_platform_health"],
    minTier: "admin",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT, ACTOR_KIND.OBSERVER],
    scopeTypes: [SCOPE_TYPE.PLATFORM, SCOPE_TYPE.SYSTEM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER, GRANT_SOURCE.SYSTEM_IDENTITY],
    readSensitivity: READ_SENSITIVITY.PLATFORM_OBSERVATION,
    automationEligible: true,
  },
  {
    capabilityId: "platform.observation.publish",
    system: "admin.control_plane",
    displayName: "Publish an observation",
    description: "Record a normalized observation about a registered system. PHASE 3 writes these; Phase 2 defines the shape only.",
    // No legacy action: nothing human-facing performs this. A human operator
    // does not "publish an observation" — a collector does.
    actions: [],
    minTier: null,
    allowedActorKinds: [ACTOR_KIND.OBSERVER, ACTOR_KIND.SYSTEM],
    scopeTypes: [SCOPE_TYPE.SYSTEM, SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.SYSTEM_IDENTITY],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: true,
  },
  {
    capabilityId: "platform.recommendation.submit",
    system: "admin.control_plane",
    displayName: "Submit a recommendation",
    description: "Propose an operation for a human to consider. CORE O: a recommendation is not, and cannot become, an execution intent.",
    actions: [],
    minTier: null,
    allowedActorKinds: [ACTOR_KIND.OBSERVER, ACTOR_KIND.SYSTEM],
    scopeTypes: [SCOPE_TYPE.PLATFORM, SCOPE_TYPE.SYSTEM, SCOPE_TYPE.WORKER, SCOPE_TYPE.PROVIDER],
    grantSources: [GRANT_SOURCE.SYSTEM_IDENTITY],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: true,
  },
  {
    capabilityId: "platform.recommendation.review",
    system: "admin.control_plane",
    displayName: "Review observer recommendations",
    description: "Acknowledge, approve as an idea, or dismiss an advisory recommendation. This capability cannot execute the recommended operation.",
    actions: ["review_observer_recommendations"],
    minTier: "admin",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM, SCOPE_TYPE.SYSTEM, SCOPE_TYPE.WORKER, SCOPE_TYPE.PROVIDER],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
  },

  // ── Support catalog ──────────────────────────────────────────────────────
  {
    capabilityId: "platform.support_catalog.read",
    system: "support.catalog",
    displayName: "Read the Support Services catalog",
    description: "Read the sixteen catalog services, their durable overlay, and the runtime-effect classification Phase 1 established.",
    actions: ["view_support_services"],
    minTier: "admin",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.PLATFORM_OBSERVATION,
    automationEligible: false,
  },
  {
    capabilityId: "platform.support_catalog.manage",
    system: "support.catalog",
    displayName: "Change a Support Service platform policy",
    description: "Set a service's platform availability. Refused with 409 for the fifteen services with no runtime consumer.",
    actions: ["patch_support_service_policy"],
    minTier: "admin",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
  },

  // ── Bounded maintenance ──────────────────────────────────────────────────
  {
    capabilityId: "platform.maintenance.embed_jobs",
    system: "worker.embed",
    displayName: "Reap stale embedding locks",
    description: "Release embedding jobs whose worker lock has outlived its lease. Bounded, idempotent, previewable.",
    actions: ["run_ops_reap_embed_jobs"],
    minTier: "admin",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.SYSTEM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: true,
  },
  {
    capabilityId: "platform.maintenance.auth_onboarding",
    system: "identity.main_auth",
    displayName: "Clean up expired auth onboarding rows",
    description: "Delete onboarding codes past their expiry. Bounded, idempotent, previewable.",
    actions: ["run_ops_cleanup_auth_onboarding"],
    minTier: "admin",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.SYSTEM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: true,
  },

  // ── Moderation (platform envelope) ───────────────────────────────────────
  {
    capabilityId: "platform.moderation.inspect",
    system: "moderation.platform",
    displayName: "Inspect a moderation subject",
    description: "Read a queued subject and its history. Looks INTO a Verse from the platform envelope; classified as an envelope inspection, not a platform observation.",
    // `view_user_mod_record` is deliberately NOT listed: it is an admin action,
    // and including it would make this capability's strictest action stricter
    // than its declared `minTier`. The anti-drift contract test catches exactly
    // that, which is what the test is for.
    actions: ["review_queue"],
    minTier: "mod",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM, SCOPE_TYPE.VERSE_ENVELOPE, SCOPE_TYPE.USER],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.VERSE_ENVELOPE_INSPECTION,
    automationEligible: false,
  },
  {
    capabilityId: "platform.moderation.act",
    system: "moderation.platform",
    displayName: "Apply a platform moderation overlay",
    description: "Hide, quarantine, remove or restore a subject at the platform read filter. Does not rewrite owner-controlled Verse internals.",
    actions: ["soft_hide_content", "quarantine_content", "remove_content", "restore_content_own"],
    minTier: "mod",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM, SCOPE_TYPE.VERSE_ENVELOPE],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
  },

  // ── User authority ───────────────────────────────────────────────────────
  {
    capabilityId: "platform.users.inspect",
    system: "identity.main_auth",
    displayName: "Inspect a user account",
    description: "Read a specific user's history and moderation record. A USER_PRIVATE read: purpose required, audit durable.",
    actions: ["view_user_history"],
    minTier: "mod",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.USER],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.USER_PRIVATE,
    automationEligible: false,
  },
  {
    capabilityId: "platform.users.suspend",
    system: "identity.main_auth",
    displayName: "Suspend or restrict a user",
    description: "Write the canonical suspension state normal authentication enforces, and revoke that user's sessions.",
    actions: ["suspend_user", "temp_restrict_user_short", "temp_restrict_user_long", "ban_user"],
    minTier: "mod",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.USER],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
  },
  {
    capabilityId: "platform.users.erase",
    system: "identity.main_auth",
    displayName: "Erase a user",
    description: "Irreversible destruction of a user's records.",
    actions: ["erase_user"],
    minTier: "root",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.USER],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
  },

  // ── Privileged identity ──────────────────────────────────────────────────
  {
    capabilityId: "platform.privileged_accounts.manage",
    system: "admin.control_plane",
    displayName: "Manage privileged accounts",
    description: "Promote, revoke, reset credentials for and set IP allowlists on operator accounts. Target-tier asymmetry still applies.",
    actions: ["promote_admin", "revoke_admin", "reset_privileged_credentials", "set_ip_allowlist"],
    minTier: "root",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PRIVILEGED_ACCOUNT],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
  },
  {
    capabilityId: "platform.sessions.revoke",
    system: "admin.control_plane",
    displayName: "Revoke privileged sessions",
    description: "Revoke one operator session, or every session except the caller's.",
    actions: ["revoke_sessions", "mass_session_revoke"],
    minTier: "root",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PRIVILEGED_SESSION, SCOPE_TYPE.PRIVILEGED_ACCOUNT, SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
  },

  // ── Platform runtime ─────────────────────────────────────────────────────
  {
    capabilityId: "platform.runtime_settings.manage",
    system: "admin.control_plane",
    displayName: "Change platform runtime settings",
    description: "Signup mode, waitlist URL, backer claim mode and email sender mode. Global blast radius.",
    actions: ["configure_signup_mode", "configure_waitlist_url", "configure_backer_claim_mode", "configure_email_sender_mode"],
    minTier: "root",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
  },
  {
    capabilityId: "platform.emergency.manage",
    system: "platform.emergency",
    displayName: "Manage the platform emergency state",
    description: "Disable product writes, enter full lockdown, or return to normal. The single highest-blast control in the platform.",
    actions: ["platform_kill_switch"],
    minTier: "root",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    // Explicitly false at the capability, not merely at the risk level: no
    // future phase may make the kill switch autonomous by reclassifying it.
    automationEligible: false,
  },
  {
    capabilityId: "platform.emergency.read",
    system: "platform.emergency",
    displayName: "Read the platform emergency state",
    description: "Read the durable emergency state. Root-gated downstream even during the full-lockdown edge exception.",
    actions: ["platform_kill_switch"],
    minTier: "root",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT, ACTOR_KIND.OBSERVER],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER, GRANT_SOURCE.SYSTEM_IDENTITY],
    readSensitivity: READ_SENSITIVITY.PLATFORM_OBSERVATION,
    automationEligible: true,
  },

  // ── Fulfilment ───────────────────────────────────────────────────────────
  {
    capabilityId: "platform.fulfillment.blast",
    system: "provider.email",
    displayName: "Execute a fulfilment blast",
    description: "Send confirmation or reopen mail to every eligible reservation. External side effects that cannot be recalled.",
    actions: ["execute_username_confirmation_blast", "execute_username_reopen_blast"],
    minTier: "root",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
  },

  // ══ PHASE 4 — THE DRAWBRIDGE. Four owner-granted reads, and nothing else. ══
  //
  // Every one has `minTier: null` — the LOAD-BEARING NULL. There is no tier
  // that satisfies these, which is why a Root operator with no grant is refused
  // by the same code path that refuses a Moderator with no grant.
  //
  // Every one is a READ. §25 asks for positive capability grants rather than an
  // absent write flag, and this is the strongest form of that: the write
  // capability is not disabled, it is not declared. Adding one means adding an
  // entry here, a value to two database CHECKs, an adapter, owner-facing
  // wording and a stronger confirmation — which is the friction it deserves.
  {
    capabilityId: "verse.internal.support_read",
    system: "verse.runtime",
    displayName: "Owner-granted Verse support read",
    description:
      "Read a bounded owner-internal operational summary of one Verse — counts, revisions and states — under an explicit, purpose-bound, "
      + "expiring, revocable owner grant. No platform tier satisfies it.",
    actions: ["support_verse_under_grant"],
    minTier: null,
    allowedActorKinds: [ACTOR_KIND.VERSE_OWNER_DELEGATE],
    scopeTypes: [SCOPE_TYPE.VERSE_INTERNAL],
    grantSources: [GRANT_SOURCE.VERSE_OWNER_GRANT],
    readSensitivity: READ_SENSITIVITY.VERSE_INTERNAL_SUPPORT,
    automationEligible: false,
    implementedInPhase: 4,
  },
  {
    capabilityId: "verse.internal.config_read",
    system: "verse.config_core",
    displayName: "Owner-granted configuration read",
    description: "Read one Verse's Configuration Core document and revision metadata under an owner grant. No content, no member data.",
    actions: ["support_verse_under_grant"],
    minTier: null,
    allowedActorKinds: [ACTOR_KIND.VERSE_OWNER_DELEGATE],
    scopeTypes: [SCOPE_TYPE.VERSE_INTERNAL],
    grantSources: [GRANT_SOURCE.VERSE_OWNER_GRANT],
    readSensitivity: READ_SENSITIVITY.VERSE_INTERNAL_SUPPORT,
    automationEligible: false,
    implementedInPhase: 4,
  },
  {
    capabilityId: "verse.internal.resource_read",
    system: "verse.resource_core",
    displayName: "Owner-granted resource metadata read",
    description: "Read the metadata of one Verse's resources under an owner grant — titles, types and storage state. Never file contents.",
    actions: ["support_verse_under_grant"],
    minTier: null,
    allowedActorKinds: [ACTOR_KIND.VERSE_OWNER_DELEGATE],
    scopeTypes: [SCOPE_TYPE.VERSE_INTERNAL],
    grantSources: [GRANT_SOURCE.VERSE_OWNER_GRANT],
    readSensitivity: READ_SENSITIVITY.VERSE_INTERNAL_SUPPORT,
    automationEligible: false,
    implementedInPhase: 4,
  },
  {
    capabilityId: "verse.internal.binding_read",
    system: "verse.service_outlet",
    displayName: "Owner-granted service binding read",
    description: "Read which platform services one Verse has attached, and their outcome state, under an owner grant. No service results.",
    actions: ["support_verse_under_grant"],
    minTier: null,
    allowedActorKinds: [ACTOR_KIND.VERSE_OWNER_DELEGATE],
    scopeTypes: [SCOPE_TYPE.VERSE_INTERNAL],
    grantSources: [GRANT_SOURCE.VERSE_OWNER_GRANT],
    readSensitivity: READ_SENSITIVITY.VERSE_INTERNAL_SUPPORT,
    automationEligible: false,
    implementedInPhase: 4,
  },

  // ══ PHASE 4 — new PLATFORM capabilities for the expanded operational reach ══
  {
    capabilityId: "platform.verse_envelope.inspect",
    system: "verse.runtime",
    displayName: "Inspect the platform envelope of a Verse",
    description:
      "Read a Verse's PLATFORM-SIDE facts: identity, recipe, owner reference, platform status, moderation overlay and health summaries. "
      + "Stops at the moat — it discloses nothing an owner governs.",
    actions: ["view_verse_envelope"],
    minTier: "mod",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    // Both, and the distinction is the point: `platform` lists every Verse,
    // `verse-envelope:<id>` inspects one. Neither is `verse-internal`.
    scopeTypes: [SCOPE_TYPE.PLATFORM, SCOPE_TYPE.VERSE_ENVELOPE],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.VERSE_ENVELOPE_INSPECTION,
    automationEligible: false,
  },
  {
    capabilityId: "platform.jobs.manage",
    system: "worker.embed",
    displayName: "Operate the embedding job queue",
    description: "Inspect the durable job queue and return bounded batches of failed jobs to pending. Never runs a job handler.",
    actions: ["run_ops_retry_embed_jobs", "view_platform_jobs"],
    minTier: "admin",
    // PHASE 5 — automation is admitted HERE, on the capability, and nowhere
    // else. Adding the actor kind and the grant source is the entire act of
    // making an operation automatable; a policy over a capability without both
    // lines is refused by `evaluateAutomationEligibility` before it is written
    // and again by the engine before it runs.
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT, ACTOR_KIND.AUTOMATION],
    scopeTypes: [SCOPE_TYPE.SYSTEM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER, GRANT_SOURCE.AUTOMATION_POLICY],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: true,
    implementedInPhase: 4,
  },
  {
    capabilityId: "platform.schedulers.manage",
    system: "backend.api",
    displayName: "Pause and resume platform schedulers",
    description:
      "Set the durable pause flag every instance of a background scheduler consults before its next pass. Reversible, bounded to a "
      + "declared scheduler vocabulary, and it never touches a container or a process.",
    actions: ["run_ops_scheduler_pause", "view_platform_health"],
    minTier: "admin",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT, ACTOR_KIND.AUTOMATION],
    scopeTypes: [SCOPE_TYPE.WORKER, SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER, GRANT_SOURCE.AUTOMATION_POLICY],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: true,
    implementedInPhase: 4,
  },
  {
    capabilityId: "platform.runs.reconcile",
    system: "admin.ops_run_ledger",
    displayName: "Reconcile an open operation run",
    description:
      "Close the loop on a run whose effect is uncertain, by recording what an operator ESTABLISHED — not what would tidy the dashboard.",
    actions: ["reconcile_ops_run"],
    minTier: "admin",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.JOB, SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
  },
  {
    capabilityId: "platform.verse_support.administer",
    system: "verse.runtime",
    displayName: "Request and inspect Verse support access",
    description:
      "Ask a Verse owner for support access and read the resulting grants. Requesting is not authority: no capability activates until the "
      + "owner approves, and Root requesting changes nothing.",
    actions: ["request_verse_support", "view_verse_support"],
    minTier: "admin",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM, SCOPE_TYPE.VERSE_ENVELOPE],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.PLATFORM_OBSERVATION,
    automationEligible: false,
  },

  // ══ PHASE 5 — incidents, automation policy, Verse platform containment ═════
  {
    capabilityId: "platform.incidents.read",
    system: "admin.control_plane",
    displayName: "Read platform incidents",
    description:
      "List incidents, read one incident's append-only timeline, and see the runs, anomalies and policy decisions attached to it.",
    actions: ["view_platform_incidents"],
    minTier: "mod",
    // The observer reads incidents so a sweep can tell whether an anomaly it is
    // about to promote already belongs to one. Automation reads them because a
    // policy condition can rest on incident severity.
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT, ACTOR_KIND.OBSERVER, ACTOR_KIND.AUTOMATION],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER, GRANT_SOURCE.SYSTEM_IDENTITY, GRANT_SOURCE.AUTOMATION_POLICY],
    readSensitivity: READ_SENSITIVITY.PLATFORM_OBSERVATION,
    automationEligible: true,
    implementedInPhase: 5,
  },
  {
    capabilityId: "platform.incidents.manage",
    system: "admin.control_plane",
    displayName: "Declare and move a platform incident",
    description:
      "Declare an incident, append to its timeline, and move it between states. Every write appends; nothing rewrites what the "
      + "timeline already recorded. Closing an incident is a separate, stricter action.",
    actions: ["manage_platform_incident"],
    minTier: "mod",
    // §56 — automation may raise severity, annotate and route. It performs no
    // destructive control by holding this: an incident record is not a lever on
    // the product, and the operations it can reach through it are exactly the
    // registered incident operations, each with its own eligibility answer.
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT, ACTOR_KIND.AUTOMATION],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER, GRANT_SOURCE.AUTOMATION_POLICY],
    readSensitivity: READ_SENSITIVITY.PLATFORM_OBSERVATION,
    automationEligible: true,
    implementedInPhase: 5,
  },
  {
    capabilityId: "platform.incidents.close",
    system: "admin.control_plane",
    displayName: "Close an incident record",
    description:
      "Finalize the operational record after an incident is resolved. A separate capability from managing one, because closing is the "
      + "record's last word and §43 keeps serious incidents explicitly human.",
    actions: ["close_platform_incident"],
    minTier: "admin",
    // Automation is absent. §43: an incident at moderate severity or above is
    // closed by a person, and the service refuses it a second time at runtime.
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
    implementedInPhase: 5,
  },
  {
    capabilityId: "platform.automation.author",
    system: "admin.control_plane",
    displayName: "Read and author automation policy",
    description:
      "Read every policy and its decision history, and write a policy. A policy written here is created DISABLED — authoring and "
      + "arming are different decisions with different tiers.",
    actions: ["view_automation_policies", "author_automation_policy"],
    minTier: "admin",
    // §29 — automation may not create, modify or enable a policy. It is absent
    // from this list, and from the next two, deliberately: the thing that
    // decides what automation may do is the one thing automation cannot touch.
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.PLATFORM_OBSERVATION,
    automationEligible: false,
    implementedInPhase: 5,
  },
  {
    capabilityId: "platform.automation.arm",
    system: "admin.control_plane",
    displayName: "Arm automation",
    description:
      "Enable a policy, or resume automation platform-wide. This is the decision that lets software act on Rora without a person, "
      + "and it is Root's alone.",
    actions: ["arm_automation"],
    minTier: "root",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
    implementedInPhase: 5,
  },
  {
    capabilityId: "platform.automation.halt",
    system: "admin.control_plane",
    displayName: "Halt automation",
    description:
      "Disable a policy, or pause all automation platform-wide. Deliberately the cheapest authority in the phase: an emergency stop "
      + "that only Root can reach is an emergency stop that is unavailable exactly when it is needed.",
    actions: ["halt_automation"],
    minTier: "mod",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.PLATFORM],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.NONE,
    automationEligible: false,
    implementedInPhase: 5,
  },
  {
    capabilityId: "platform.verse.containment",
    system: "verse.runtime",
    displayName: "Restrict or release a Verse's platform exposure",
    description:
      "Withhold a Verse from discovery and admission, or release any containment. Changes Rora's relationship to the Verse and "
      + "nothing the owner governs — no visibility, no config, no content, no membership, no resource.",
    actions: ["restrict_verse_platform", "release_verse_platform"],
    minTier: "admin",
    // §53 — human-only. An anomaly is not a reason to switch off somebody's
    // community, and the brief says so in those words.
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.VERSE_ENVELOPE],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.VERSE_ENVELOPE_INSPECTION,
    automationEligible: false,
    implementedInPhase: 5,
  },
  {
    capabilityId: "platform.verse.quarantine",
    system: "verse.runtime",
    displayName: "Quarantine a Verse",
    description:
      "Stop Rora serving a Verse entirely: discovery, search, preview, name resolution, invites, joining and every Verse-runtime "
      + "route refuse while it holds. Nothing inside is edited or deleted, and releasing it restores platform access unchanged.",
    actions: ["quarantine_verse_platform"],
    minTier: "root",
    allowedActorKinds: [ACTOR_KIND.PRIVILEGED_ACCOUNT],
    scopeTypes: [SCOPE_TYPE.VERSE_ENVELOPE],
    grantSources: [GRANT_SOURCE.HUMAN_TIER],
    readSensitivity: READ_SENSITIVITY.VERSE_ENVELOPE_INSPECTION,
    automationEligible: false,
    implementedInPhase: 5,
  },
];

const CAPABILITIES = new Map();
for (const entry of CAPABILITY_LIST) {
  if (CAPABILITIES.has(entry.capabilityId)) {
    throw new Error(`Duplicate capability id: ${entry.capabilityId}`);
  }
  if (!hasSystem(entry.system)) {
    throw new Error(`Capability ${entry.capabilityId} names unregistered system ${entry.system}`);
  }
  for (const scopeType of entry.scopeTypes) {
    if (!Object.values(SCOPE_TYPE).includes(scopeType)) {
      throw new Error(`Capability ${entry.capabilityId} names unknown scope type ${scopeType}`);
    }
  }
  for (const kind of entry.allowedActorKinds) {
    if (!Object.values(ACTOR_KIND).includes(kind)) {
      throw new Error(`Capability ${entry.capabilityId} names unknown actor kind ${kind}`);
    }
    // An unimplemented actor kind may appear, but only on a capability that
    // says which phase implements it. Otherwise a later merge could make it
    // reachable by adding an authenticator and nothing else.
    if (UNIMPLEMENTED_ACTOR_KINDS.has(kind) && !entry.declaredForPhase) {
      throw new Error(`Capability ${entry.capabilityId} admits unimplemented actor kind ${kind} without declaredForPhase`);
    }
  }
  CAPABILITIES.set(entry.capabilityId, Object.freeze({
    declaredForPhase: null,
    implementedInPhase: null,
    ...entry,
    actions: Object.freeze([...entry.actions]),
    allowedActorKinds: Object.freeze(new Set(entry.allowedActorKinds)),
    scopeTypes: Object.freeze(new Set(entry.scopeTypes)),
    grantSources: Object.freeze(new Set(entry.grantSources)),
  }));
}

export class UnknownCapabilityError extends Error {
  constructor(capabilityId) {
    super(`Unknown control-plane capability: ${capabilityId}`);
    this.name = "UnknownCapabilityError";
    this.code = "capability_unknown";
    this.status = 403;
    this.capabilityId = capabilityId;
  }
}

export function listCapabilities() {
  return [...CAPABILITIES.values()];
}

export function hasCapability(capabilityId) {
  return CAPABILITIES.has(capabilityId);
}

/** Deny by default: an unknown capability throws rather than resolving to anything. */
export function getCapability(capabilityId) {
  const capability = CAPABILITIES.get(capabilityId);
  if (!capability) throw new UnknownCapabilityError(capabilityId);
  return capability;
}

export function capabilitiesForSystem(systemId) {
  return listCapabilities().filter((capability) => capability.system === systemId);
}

/**
 * True when the ONLY way to satisfy this capability is authority nothing can mint.
 *
 * PHASE 4 moved `VERSE_OWNER_GRANT` into the implemented set; PHASE 5 moves
 * `AUTOMATION_POLICY`. Both are the same one-line story: the capability did not
 * change, the scope model did not change, and no human tier gained anything —
 * what changed is that an authority the capability always asked for can now be
 * produced. An owner produces the first. A person writing and arming a policy
 * produces the second.
 *
 * The set is now every declared grant source, so this function returns false
 * for every capability today. It stays because a Phase 6 source declared before
 * it is built must land in the same refusal, by name, rather than silently
 * denying with a generic scope miss.
 */
export function requiresUnimplementedGrant(capability) {
  const implemented = new Set([
    GRANT_SOURCE.HUMAN_TIER,
    GRANT_SOURCE.SYSTEM_IDENTITY,
    GRANT_SOURCE.VERSE_OWNER_GRANT,
    GRANT_SOURCE.AUTOMATION_POLICY,
  ]);
  return ![...capability.grantSources].some((sourceKind) => implemented.has(sourceKind));
}

export function projectCapability(capability) {
  return {
    capabilityId: capability.capabilityId,
    system: capability.system,
    displayName: capability.displayName,
    description: capability.description,
    actions: [...capability.actions],
    minTier: capability.minTier,
    allowedActorKinds: [...capability.allowedActorKinds],
    scopeTypes: [...capability.scopeTypes],
    grantSources: [...capability.grantSources],
    readSensitivity: capability.readSensitivity,
    automationEligible: capability.automationEligible,
    declaredForPhase: capability.declaredForPhase,
    implementedInPhase: capability.implementedInPhase,
  };
}
