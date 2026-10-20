// RORA CONTROL PLANE — Closure phase. THE VERSE ACCESS REGISTRY.
//
// Phase 5 shipped containment at seven enumerated surfaces and published the
// list of what it did not reach. That was truthful, and it was not enough: the
// closure brief asks for an authoritative architecture in which *all* platform-
// facing Verse access paths pass through a small number of reviewed gates, and
// in which a future surface cannot silently omit one.
//
// ═══════════════════════════════════════════════════════════════════════════
// THE COUNTING MISTAKE THIS FILE EXISTS TO AVOID
// ═══════════════════════════════════════════════════════════════════════════
//
// The Phase 5 recon counted 77 `.from("verses")` call sites across 46 files and
// concluded there was no chokepoint. Both halves were true and the conclusion
// was too pessimistic, because a read of the `verses` table is not the same
// thing as a platform surface. Of those 77:
//
//   * most are MODEL reads reached only through a route that is already gated
//   * several are background workers, which must keep working
//   * several are moderation, which must ESPECIALLY keep working
//   * several are Admin, which must keep working or containment cannot be lifted
//   * two are migration scripts that are not runtime at all
//
// "66 reads" was never the denominator. The denominator is HTTP SURFACES, and
// there are exactly nine top-level mounts in `routes.js`. That is the
// chokepoint the brief asked whether the architecture permitted, and it does.
//
// ═══════════════════════════════════════════════════════════════════════════
// SO: CLASSIFY THE SURFACE, NOT THE QUERY
// ═══════════════════════════════════════════════════════════════════════════
//
// Every platform-facing path is declared here with an ACCESS CLASS, and the
// class — not the call site — decides the posture. A new route inherits its
// class's posture the moment it is registered, and `tests/verseContainment
// Coverage.contract.mjs` refuses to let a verse-bearing route exist without one.

/** §5's fourteen classes, and nothing outside them. */
export const ACCESS_CLASS = Object.freeze({
  DISCOVERY: "discovery",
  SEARCH: "search",
  PREVIEW: "preview",
  DIRECT_ENTRY: "direct_entry",
  RUNTIME: "runtime",
  JOIN: "join",
  INVITE: "invite",
  OWNER_MEMBER_MANAGEMENT: "owner_member_management",
  INTERNAL_BACKEND_SERVICE: "internal_backend_service",
  BACKGROUND_WORKER: "background_worker",
  MODERATION: "moderation",
  RESOURCE_SERVICE_INTERNAL: "resource_service_internal",
  ADMIN: "admin",
  DATABASE_ONLY: "database_only",
});

export const CONTAINMENT_POSTURE = Object.freeze({
  /** The surface refuses while this containment state holds. */
  BLOCK: "block",
  /** The surface keeps working. Not an oversight — a decision, with a reason. */
  ALLOW: "allow",
});

/**
 * THE MATRIX. §8's authoritative coverage table, in code rather than in a doc.
 *
 * Two sentences describe the whole thing, and every row below is one of them
 * applied to a class:
 *
 *   RESTRICTED   the platform admits nobody new. Discovery, search, preview,
 *                invites and joining refuse. Everything an existing member
 *                already does keeps working.
 *
 *   QUARANTINED  everything restricted does, plus the platform stops serving
 *                the Verse to anyone: direct entry, the runtime, share links
 *                and platform-delivered resources refuse too.
 *
 * Three classes are ALLOW under both, and each is a deliberate decision the
 * closure would be wrong to make differently:
 *
 *   MODERATION   platform safety must reach a quarantined Verse. It is often
 *                the reason the Verse was quarantined.
 *   ADMIN        an operator must be able to inspect a quarantined Verse.
 *                Blocking Admin would make containment unliftable.
 *   BACKGROUND   a quarantined Verse's rows still need retention and its jobs
 *                still need to drain. None of it is user-facing.
 */
export const CLASS_POSTURE = Object.freeze({
  [ACCESS_CLASS.DISCOVERY]: {
    restricted: CONTAINMENT_POSTURE.BLOCK,
    quarantined: CONTAINMENT_POSTURE.BLOCK,
    reason: "Platform exposure. Restricting a Verse means Rora stops promoting it.",
  },
  [ACCESS_CLASS.SEARCH]: {
    restricted: CONTAINMENT_POSTURE.BLOCK,
    quarantined: CONTAINMENT_POSTURE.BLOCK,
    reason: "Platform exposure. Search is discovery the viewer typed.",
  },
  [ACCESS_CLASS.PREVIEW]: {
    restricted: CONTAINMENT_POSTURE.BLOCK,
    quarantined: CONTAINMENT_POSTURE.BLOCK,
    reason:
      "The public preview page exists to turn a visitor into a member, and a restricted Verse admits nobody new. Showing a page "
      + "whose only action is refused is worse than saying so.",
  },
  [ACCESS_CLASS.DIRECT_ENTRY]: {
    restricted: CONTAINMENT_POSTURE.ALLOW,
    quarantined: CONTAINMENT_POSTURE.BLOCK,
    reason: "Existing members keep their Verse under a restriction. Quarantine is where Rora stops serving it.",
  },
  [ACCESS_CLASS.RUNTIME]: {
    restricted: CONTAINMENT_POSTURE.ALLOW,
    quarantined: CONTAINMENT_POSTURE.BLOCK,
    reason: "The distinction between the two states IS this row. Enforcing restricted here would erase it.",
  },
  [ACCESS_CLASS.JOIN]: {
    restricted: CONTAINMENT_POSTURE.BLOCK,
    quarantined: CONTAINMENT_POSTURE.BLOCK,
    reason: "No new participation under either state.",
  },
  [ACCESS_CLASS.INVITE]: {
    restricted: CONTAINMENT_POSTURE.BLOCK,
    quarantined: CONTAINMENT_POSTURE.BLOCK,
    reason:
      "An invite is an admission path, so it follows JOIN rather than PREVIEW. The link is not revoked — it leads nowhere while "
      + "the containment holds, and works again when it is lifted.",
  },
  [ACCESS_CLASS.OWNER_MEMBER_MANAGEMENT]: {
    restricted: CONTAINMENT_POSTURE.ALLOW,
    quarantined: CONTAINMENT_POSTURE.BLOCK,
    reason:
      "An owner keeps governing their Verse under a restriction — containment is Rora's relationship to it, not a seizure. Under "
      + "quarantine the platform serves nothing, management included.",
  },
  [ACCESS_CLASS.RESOURCE_SERVICE_INTERNAL]: {
    restricted: CONTAINMENT_POSTURE.ALLOW,
    quarantined: CONTAINMENT_POSTURE.BLOCK,
    reason: "Platform-delivered resources are a serving surface and follow the runtime.",
  },
  [ACCESS_CLASS.MODERATION]: {
    restricted: CONTAINMENT_POSTURE.ALLOW,
    quarantined: CONTAINMENT_POSTURE.ALLOW,
    reason:
      "EXEMPT BY DESIGN. Platform safety must reach a quarantined Verse — it is frequently the reason the Verse is quarantined. "
      + "Reports, reviews and moderation actions keep working.",
  },
  [ACCESS_CLASS.ADMIN]: {
    restricted: CONTAINMENT_POSTURE.ALLOW,
    quarantined: CONTAINMENT_POSTURE.ALLOW,
    reason:
      "EXEMPT BY DESIGN. An operator must be able to inspect a contained Verse; blocking Admin would make containment unliftable, "
      + "which is the one property §54 forbids.",
  },
  [ACCESS_CLASS.INTERNAL_BACKEND_SERVICE]: {
    restricted: CONTAINMENT_POSTURE.ALLOW,
    quarantined: CONTAINMENT_POSTURE.ALLOW,
    reason:
      "EXEMPT BY DESIGN. Not a surface a person reaches. Every caller arrives through a classified route above, and gating here "
      + "would double-charge the same request while making the failure mode harder to read.",
  },
  [ACCESS_CLASS.BACKGROUND_WORKER]: {
    restricted: CONTAINMENT_POSTURE.ALLOW,
    quarantined: CONTAINMENT_POSTURE.ALLOW,
    reason:
      "EXEMPT BY DESIGN. Retention still has to run and queued jobs still have to drain for a contained Verse. None of it is "
      + "user-facing, and stopping it would turn a reversible containment into data drift.",
  },
  [ACCESS_CLASS.DATABASE_ONLY]: {
    restricted: CONTAINMENT_POSTURE.ALLOW,
    quarantined: CONTAINMENT_POSTURE.ALLOW,
    reason: "EXEMPT BY DESIGN. Migration and backfill scripts are not a runtime path and have no request to refuse.",
  },
});

/** The classes at which a gate must actually exist. Derived, never hand-listed. */
export const GATED_CLASSES = Object.freeze(
  Object.entries(CLASS_POSTURE)
    .filter(([, posture]) => posture.restricted === CONTAINMENT_POSTURE.BLOCK
      || posture.quarantined === CONTAINMENT_POSTURE.BLOCK)
    .map(([accessClass]) => accessClass),
);

/** Which containment states a class blocks at, in the shape the gate consumes. */
export function blockStatesFor(accessClass) {
  const posture = CLASS_POSTURE[accessClass];
  if (!posture) {
    throw Object.assign(new Error(`Unknown Verse access class: ${accessClass}`), {
      code: "verse_access_class_unknown", status: 500,
    });
  }
  const states = [];
  if (posture.restricted === CONTAINMENT_POSTURE.BLOCK) states.push("restricted");
  if (posture.quarantined === CONTAINMENT_POSTURE.BLOCK) states.push("quarantined");
  return states;
}

// ════════════════════════════════════════════════════════════════════════════
// THE SURFACE REGISTER
// ════════════════════════════════════════════════════════════════════════════
//
// Every platform-facing Verse access path, by MOUNT. `routes.js` has nine
// top-level mounts and this covers all nine — which is the whole reason the
// closure could be authoritative rather than enumerative.
//
// `gate` says HOW the surface is enforced:
//   router_gate   a `router.use` middleware covering the whole mount
//   call_site     enforced inside a named function (discovery folds, joins)
//   exempt        the class allows under both states; the reason is the class's

export const GATE_MECHANISM = Object.freeze({
  ROUTER_GATE: "router_gate",
  CALL_SITE: "call_site",
  EXEMPT: "exempt",
  /**
   * The mount reaches no Verse at all.
   *
   * Registered rather than omitted, because "absent from the register" and
   * "has no Verse surface" look identical from outside and only one of them is
   * safe. The coverage test VERIFIES this claim by reading the source and
   * asserting no verse-bearing route exists — so a mount that grows one fails
   * CI instead of inheriting an exemption it was never entitled to.
   */
  NO_VERSE_SURFACE: "no_verse_surface",
});

export const VERSE_ACCESS_SURFACES = Object.freeze([
  // ── /verses — the Verse runtime ─────────────────────────────────────────
  {
    surface: "verse_runtime_router",
    mount: "/verses",
    file: "verseArch/verseController.js",
    site: "containmentRouterGate",
    accessClass: ACCESS_CLASS.RUNTIME,
    gate: GATE_MECHANISM.ROUTER_GATE,
    covers: "All 124 routes under /verses that carry a verse coordinate, including every recipe sub-router mounted beneath it.",
  },
  // ── /rora/main — the main product shell ─────────────────────────────────
  {
    surface: "main_verse_router",
    mount: "/rora/main",
    file: "roraArch/mainController.js",
    site: "containmentRouterGate",
    accessClass: ACCESS_CLASS.DIRECT_ENTRY,
    gate: GATE_MECHANISM.ROUTER_GATE,
    covers:
      "Every /rora/main route carrying an explicit verse id — join requests, ownership transfer, the profile Verse library, "
      + "membership payloads and the overview cockpit.",
  },
  {
    surface: "verse_discovery",
    mount: "/rora/main",
    file: "roraArch/services/recommendationService.js",
    site: "buildRecommendationSnapshot",
    accessClass: ACCESS_CLASS.DISCOVERY,
    gate: GATE_MECHANISM.CALL_SITE,
    covers: "The recommendation snapshot, which is the single object every discovery shelf and the Verse directory are views over.",
  },
  {
    surface: "verse_search",
    mount: "/rora/main",
    file: "roraArch/services/recommendationService.js",
    site: "searchVersesForUser",
    accessClass: ACCESS_CLASS.SEARCH,
    gate: GATE_MECHANISM.CALL_SITE,
    covers: "Verse search, which reads the filtered snapshot directory rather than querying separately.",
  },
  {
    surface: "verse_join",
    mount: "/rora/main",
    file: "roraArch/services/verseHubService.js",
    site: "joinVerse",
    accessClass: ACCESS_CLASS.JOIN,
    gate: GATE_MECHANISM.CALL_SITE,
    covers: "Joining by id or by recipe type, from an invite or from the directory.",
  },
  {
    surface: "verse_join_request",
    mount: "/rora/main",
    file: "roraArch/services/verseJoinRequestService.js",
    site: "createJoinRequest",
    accessClass: ACCESS_CLASS.JOIN,
    gate: GATE_MECHANISM.CALL_SITE,
    covers: "Requesting to join a private Verse. An accepted request makes a member at once (MAIN-B5 C5-3.04), so this is an admission path.",
  },
  {
    surface: "verse_join_request_accept",
    mount: "/rora/main",
    file: "roraArch/services/inboxService.js",
    site: "handleInboxAction",
    accessClass: ACCESS_CLASS.JOIN,
    gate: GATE_MECHANISM.CALL_SITE,
    covers: "The Verse owner accepting a join request from their inbox, which creates the membership (MAIN-B5 C5-3.04).",
  },
  // ── Verse entry resolution ──────────────────────────────────────────────
  {
    surface: "verse_entry_by_name",
    mount: "/verses",
    file: "verseArch/verseService.js",
    site: "resolveVerse",
    accessClass: ACCESS_CLASS.DIRECT_ENTRY,
    gate: GATE_MECHANISM.CALL_SITE,
    covers: "Name-to-id resolution, which is how a Verse URL opens.",
  },
  {
    surface: "verse_preview",
    mount: "/verses",
    file: "verseArch/verseService.js",
    site: "getVersePreview",
    accessClass: ACCESS_CLASS.PREVIEW,
    gate: GATE_MECHANISM.CALL_SITE,
    covers: "The public slug landing page.",
  },
  {
    // Track A / A2a — the outreach draft preview, read by secret token rather
    // than by slug. A contained draft Verse answers the same uniform
    // "no longer available" 404 as any unreadable token.
    surface: "verse_outreach_draft_preview",
    mount: "/verses",
    file: "verseArch/outreach/outreachDraftRoutes.js",
    site: "draftVerseContained",
    accessClass: ACCESS_CLASS.PREVIEW,
    gate: GATE_MECHANISM.CALL_SITE,
    covers: "GET /verses/draft-preview/:token — one outreach draft, read-only, signed-out.",
  },
  {
    surface: "verse_invite_redemption",
    mount: "/verses",
    file: "verseArch/verseService.js",
    site: "resolveVerseInvite",
    accessClass: ACCESS_CLASS.INVITE,
    gate: GATE_MECHANISM.CALL_SITE,
    covers: "Invite-token resolution, the last step before a join.",
  },
  // ── /s and /api/share — external share entry ────────────────────────────
  {
    // ONE surface, not two, and the register says so. `/s` and `/api/share`
    // are two routers over one resolver, and the resolver is where the Verse
    // becomes known — a share URL carries a post or subaccount id, never a
    // Verse id, so a path-based router gate would have nothing to read.
    surface: "share_resolution",
    mount: "/s + /api/share",
    file: "shareArch/shareService.js",
    site: "assertShareTargetNotContained",
    accessClass: ACCESS_CLASS.DIRECT_ENTRY,
    gate: GATE_MECHANISM.CALL_SITE,
    covers:
      "Every share type that resolves into a Verse, for both the crawler-facing OG entry and the JSON contract the SPA reads. "
      + "A future share type inherits it, because the gate is on the resolver rather than on a route.",
  },
  // ── /rora/main — a Verse post reached by its id ─────────────────────────
  {
    // R2. Main's interaction routes name a POST, never a Verse:
    // `/content/:postId/*` and `/feed/posts/:postId/*` carry no Verse
    // coordinate, so `main_verse_router` above never fires for them. The Verse
    // becomes known only when the post resolves, so the gate sits on the
    // resolver every such route shares — the same shape as share resolution.
    surface: "main_post_interactions",
    mount: "/rora/main",
    file: "roraArch/services/mainPostAccess.js",
    site: "visiblePostReferences",
    accessClass: ACCESS_CLASS.DIRECT_ENTRY,
    gate: GATE_MECHANISM.CALL_SITE,
    covers:
      "Every Main route that reaches a post by id — comments and their list, likes and their list, saves, DM shares and card "
      + "refresh, the inbox, friend activity, reliable actions and share tracking — for a post whose Verse is quarantined.",
  },
  // ── Exempt by class ─────────────────────────────────────────────────────
  {
    surface: "moderation_intake",
    mount: "/rora/main/moderation",
    file: "moderationArch/moderationController.js",
    site: "(whole mount)",
    accessClass: ACCESS_CLASS.MODERATION,
    gate: GATE_MECHANISM.EXEMPT,
    covers: "Public report submission. Reporting a quarantined Verse must keep working.",
  },
  {
    // Track A / A2c — the founding marker's operator routes. They serve no
    // Verse content and read no Verse envelope: they set and clear one
    // display-only date on a Verse the operator names by id. Containment is
    // about who may READ a Verse; an operator labelling one — including a
    // contained one, which may well be the reason to look — is the same class
    // of act as the admin portal below. Both gates are still required: the
    // flag and A2a's operator allowlist.
    surface: "verse_founding_marker",
    mount: "/verses",
    file: "verseArch/founding/foundingRoutes.js",
    site: "(operator routes)",
    accessClass: ACCESS_CLASS.ADMIN,
    gate: GATE_MECHANISM.EXEMPT,
    covers: "GET /verses/founding and POST /verses/:verseId/founding — operator-only marker management, no Verse content.",
  },
  {
    // Track A / A2c — the audience service API. Registered rather than omitted
    // because it names Verses by id, even though it serves no Verse content:
    // per-Verse AGGREGATES (counts, rates, states) and the feedback a
    // community itself submitted to Rora. It is reachable only by an operator
    // -minted bearer token holding an explicit grant for that Verse, which
    // ends the moment the Verse changes owner. Containment governs who may
    // READ A VERSE; this reads the operator's own record of Verses they
    // onboarded, so it sits with the admin portal rather than behind the gate.
    surface: "audience_service_api",
    mount: "/internal/audience",
    file: "verseArch/audience/audienceRoutes.js",
    site: "(bearer token routes)",
    accessClass: ACCESS_CLASS.ADMIN,
    gate: GATE_MECHANISM.EXEMPT,
    covers: "GET /internal/audience/verses/health and /verses/:verseId/feedback — granted Verses only, aggregates and submitted feedback.",
  },
  {
    surface: "admin_portal",
    mount: "/p/:token",
    file: "moderationArch/privilege/privilegeRouter.js",
    site: "(whole mount)",
    accessClass: ACCESS_CLASS.ADMIN,
    gate: GATE_MECHANISM.EXEMPT,
    covers: "The whole privileged portal, including the Verse envelope inspection an operator uses to decide whether to lift.",
  },
  {
    surface: "moderation_pipeline",
    mount: "(internal)",
    file: "verseArch/services/verseModerationService.js",
    site: "(service)",
    accessClass: ACCESS_CLASS.MODERATION,
    gate: GATE_MECHANISM.EXEMPT,
    covers: "The moderation service and its hooks, which read Verse rows to review their content.",
  },
  {
    surface: "background_workers",
    mount: "(internal)",
    file: "verseArch/configCore/backgroundWorkers.js",
    site: "(scheduler)",
    accessClass: ACCESS_CLASS.BACKGROUND_WORKER,
    gate: GATE_MECHANISM.EXEMPT,
    covers: "Config-core background passes, embedding jobs, retention sweeps and manifest recompilation.",
  },
  {
    surface: "migration_scripts",
    mount: "(none)",
    file: "scripts/",
    site: "(cli)",
    accessClass: ACCESS_CLASS.DATABASE_ONLY,
    gate: GATE_MECHANISM.EXEMPT,
    covers: "One-shot backfill and recompile scripts. Not a runtime path; there is no request to refuse.",
  },
  {
    surface: "realtime_gateway",
    mount: "/rora/realtime",
    file: "realtimeArch/realtimeRoutes.js",
    site: "(whole mount)",
    accessClass: ACCESS_CLASS.DATABASE_ONLY,
    gate: GATE_MECHANISM.NO_VERSE_SURFACE,
    covers:
      "Session-scoped semantic signal transport. It serves no Verse content: Verse chat, presence and config events are content-free "
      + "doorbells whose authoritative HTTP reads remain classified and containment-gated elsewhere.",
  },
  {
    surface: "waitlist",
    mount: "/waitlist",
    file: "waitlistRoute.js",
    site: "(whole mount)",
    accessClass: ACCESS_CLASS.DATABASE_ONLY,
    gate: GATE_MECHANISM.NO_VERSE_SURFACE,
    covers: "Public waitlist signup. Touches no Verse; verified from source rather than assumed.",
  },
  {
    surface: "verse_models",
    mount: "(internal)",
    file: "verseArch/verseModel.js",
    site: "(model)",
    accessClass: ACCESS_CLASS.INTERNAL_BACKEND_SERVICE,
    gate: GATE_MECHANISM.EXEMPT,
    covers:
      "Every model-layer read of the `verses` table. Each is reached through one of the classified routes above, which is where "
      + "the refusal belongs — a model that refused would produce a 451 from inside a service with no request to answer.",
  },
]);

/** The mounts whose whole router must carry a gate. Derived from the register. */
export const ROUTER_GATED_MOUNTS = Object.freeze(
  VERSE_ACCESS_SURFACES
    .filter((surface) => surface.gate === GATE_MECHANISM.ROUTER_GATE)
    .map((surface) => ({ mount: surface.mount, file: surface.file, accessClass: surface.accessClass })),
);

export function describeAccessCoverage() {
  const byClass = {};
  for (const surface of VERSE_ACCESS_SURFACES) {
    (byClass[surface.accessClass] ||= []).push(surface.surface);
  }
  return {
    classes: Object.keys(CLASS_POSTURE).length,
    surfaces: VERSE_ACCESS_SURFACES.length,
    gatedClasses: [...GATED_CLASSES],
    exemptClasses: Object.entries(CLASS_POSTURE)
      .filter(([, p]) => p.restricted === CONTAINMENT_POSTURE.ALLOW && p.quarantined === CONTAINMENT_POSTURE.ALLOW)
      .map(([name]) => name),
    matrix: Object.fromEntries(Object.entries(CLASS_POSTURE).map(([name, p]) => [name, { ...p }])),
    surfacesByClass: byClass,
  };
}
