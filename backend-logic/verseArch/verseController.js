// SELF-VERSE REBUILD — Phase 1 Boundary Banner + Phase 4 Kernel Wiring
// Owner: mixed (predefined-only + self-verse-only + shared)
// Policy: 39 routes mixing self-verse instance, predefined-aesthetic, and shared endpoints. Per-route ownership recorded in PHASE_1_MIXED_SURFACES_MAP.md. Phase 4 attaches `attachVerseRuntimeContext` to the audit-listed verse-aware routes so handlers consume `req.verseCtx` instead of reconstructing (userId, verseType, verseId).
// Future-phase repair: Phase 7 (main-system instance-aware logic) and Phase 8 (control-plane redesign) — final per-route home and contract canonicalization. Phase 7 may extend kernel adoption to the ~70 non-audited Mode-1 sites.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md
//      docs/self-verse-rebuild/phase-4/PHASE_4_ORCHESTRATION_MODEL.md

import { screenTextBeforeWrite, profileSettingPathTexts, verseChatOperationReceipt } from "../middlewares/textScreeningGate.js";
import express from "express";
import * as verseService from "./verseService.js"
import requireAuth from "../middlewares/requireAuth.js";
import { revalidatedJsonWithout } from "../middlewares/revalidatedJson.js";
import optionalAuth from "../middlewares/optionalAuth.js";
import { attachVerseRuntimeContext } from "./shared/verseRuntimeContext.js";
import { recipeCompatibilityGate } from "./shared/recipeCompatibilityGate.js";
import { containmentRouterGate } from "../verseSupportArch/verseContainmentGate.js";
import { ACCESS_CLASS } from "../verseSupportArch/verseAccessRegistry.js";
import { upload, uploadChat, uploadVerseGeneration, CHAT_ATTACHMENT_LIMITS } from "../middlewares/multer.js";
import { makeComposerStageHandlers } from "../shared/composerStageHttp.js";
import { authorizeVerseComposer } from "./media/composerStageAuthority.js";
import { rateLimitKeyed } from "../shared/rateLimit.js";
import { logger } from "../shared/logger.js";
import { validate } from "../middlewares/validate.js";
import { verseDmSendSchema } from "./schemas/verseDmSendSchema.js";
import { verseChatSendSchema } from "./schemas/verseChatSendSchema.js";
import {
  verseChatMessageDeleteSchema,
  verseChatMessageEditSchema,
  verseDmMessageDeleteSchema,
  verseDmMessageEditSchema,
} from "./schemas/verseMessageMutationSchema.js";
import { feedEventSchema } from "./schemas/feedEventSchema.js";
import { seedAssetEventSchema } from "./schemas/seedAssetEventSchema.js";
import { verseSearchSubmitSchema } from "./schemas/verseSearchSubmitSchema.js";
import { versePostUpdateSchema } from "./schemas/versePostUpdateSchema.js";
import { toggleFollowSchema } from "./schemas/toggleFollowSchema.js";
import { respondFollowRequestSchema } from "./schemas/respondFollowRequestSchema.js";
import { createVerseCommentSchema } from "./schemas/createVerseCommentSchema.js";
import { commentEditSchema } from "../roraArch/schemas/commentMutationSchema.js";
import { createDmThreadSchema } from "./schemas/createDmThreadSchema.js";
import { deleteDmThreadSchema } from "./schemas/deleteDmThreadSchema.js";
import { dmGroupMembersSchema } from "./schemas/dmGroupMembersSchema.js";
import { dmGroupLeaveSchema } from "./schemas/dmGroupLeaveSchema.js";
import { createBoardSchema } from "./schemas/createBoardSchema.js";
import { updateBoardSchema } from "./schemas/updateBoardSchema.js";
import { removeFollowerSchema } from "./schemas/removeFollowerSchema.js";
import { presenceHeartbeatSchema } from "./schemas/presenceHeartbeatSchema.js";
import { addPostToBoardSchema } from "./schemas/addPostToBoardSchema.js";
import { patchVerseSettingsSchema } from "./schemas/patchVerseSettingsSchema.js";
// parking2 — channel-hub trust/ops sub-router (moderation, audit, analytics).
import moderationRoutes from "./moderationRoutes.js";
// Hybrid Club Phase 2 — Prompt Engine sub-router (live prompt + responses).
import promptEngineRoutes from "./promptEngine/promptEngineRoutes.js";
// Hybrid Club Phase 3 — Hearth Core sub-router (ambient mood + presence traces).
import hearthCoreRoutes from "./hearthCore/hearthCoreRoutes.js";
// Hybrid Club Phase 5 — Open Hours Cadence sub-router (rituals + scheduler).
import cadenceRoutes from "./openHoursCadence/cadenceRoutes.js";
// Hybrid Club Phase 6 — Open Hours GA sub-router (archive/streaks/featured).
import openHoursGARoutes from "./openHoursGA/openHoursGARoutes.js";
// Verse Resources R1 — core resource substrate sub-router (resources + links).
import verseResourceRoutes from "./resources/verseResourceRoutes.js";
// Cross-Verse Resource Packs XR-R1 — official starter pack list/preview/import.
import resourcePackRoutes from "./resourcePacks/resourcePackRoutes.js";
// Self-Verse Signals Phase 4A — generic instance-native behavioral signals
// (Discovery Loop first consumer). Sits BESIDE the legacy /feed/event path;
// never touches the Aesthetic Verse taste pipeline.
import selfVerseSignalRoutes from "./selfVerseSignals/selfVerseSignalRoutes.js";
// Self-Verse Media Features Phase 4B — generic instance-native media/vector
// feature layer (Discovery Loop first consumer). Backend adapter to the embed
// worker's /embed endpoints; never touches the legacy Aesthetic Verse vector
// tables or the worker's /process queue.
import selfVerseMediaFeatureRoutes from "./selfVerseMediaFeatures/selfVerseMediaFeatureRoutes.js";
// Variant Layer Phase 2 — Config Core owner-only mutation/rollback routes.
// Behaviorally DORMANT: mounted only behind the OFF-by-default rollout flag
// VARIANT_CONFIG_CORE_ROUTES_ENABLED, and even when mounted they act only on
// canonical-authority verses (none exist until Phase 3 backfill). No UI calls
// them. See docs/reports/self-verse-variant-layer/phase-02-*.
import configCoreRoutes from "./configCore/configCoreRoutes.js";
import designStudioRoutes from "./designStudio/designStudioRoutes.js";
// Channel Hub Phase 4A-R2 — authenticated aggregate Switchboard wall read.
import channelHubWallSummaryRoutes from "./channelHub/wall/wallSummaryRoutes.js";
import channelHubReliableSendRoutes from "./channelHub/send/reliableSendRoutes.js";
import channelHubAttachmentRoutes from "./channelHub/attachments/attachmentRoutes.js";
import channelHubContextRoutes from "./channelHub/context/contextRoutes.js";
import channelHubDockRoutes from "./channelHub/dock/dockRoutes.js";
// Channel Hub Profile Overlay V1 — the recipe-owned member profile surface.
// Read-only in Pass 1; the patch and member-action dispatch join it in Pass 2.
import channelHubProfileRoutes from "./channelHub/profile/profileRoutes.js";
import readerRoutes from "./recipes/readerRoutes.js";
import translationRoutes from "./translation/translationRoutes.js";
import contentPolicyRoutes from './contentPolicy/contentPolicyRoutes.js';
import verseLifecycleRoutes from "./lifecycle/verseLifecycleRoutes.js";
import verseSupportRoutes from "../verseSupportArch/verseSupportRoutes.js";
import showcaseRoutes from "./recipes/showcaseRoutes.js";
import operationalTelemetryRoutes from "./operationalTelemetry/operationalTelemetryRoutes.js";
import serviceOutletRoutes from "./serviceOutlet/serviceOutletRoutes.js";
import verseRolesRoutes from "./governance/verseRolesRoutes.js";
import { observeOperationalTelemetry } from "./operationalTelemetry/operationalTelemetryObserver.js";
import outreachDraftRoutes from "./outreach/outreachDraftRoutes.js";
import foundingRoutes from "./founding/foundingRoutes.js";

function rateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${userId}`, windowSec, limit });
    if (!allowed) return res.status(429).json({ error: "Too many requests" });
    next();
  };
}

const router = express.Router();

// ══ VERSE PLATFORM CONTAINMENT, AT THE VERSE RUNTIME DOOR ══════════════════
//
// Mounted FIRST — before the telemetry observer and before every recipe
// sub-router — because a contained Verse must not produce telemetry, must not
// reach a recipe runtime, and must not be served by any route mounted below,
// whichever of them a request lands on.
//
// The CLOSURE PASS replaced Phase 5's inline forty lines with the shared
// factory, so this mount, `/rora/main` and the two share mounts cannot drift
// apart. The access class decides the posture: `runtime` blocks at
// `quarantined` only, because "existing members keep working" is the entire
// distinction between the two containment states.
//
// Path shapes this mount actually declares: a bare numeric first segment
// (`/:id/...`) and `/enter/:verseId`. Both are matched explicitly rather than
// guessed at — `/verses/settings-root` must not be read as a Verse id.
router.use(containmentRouterGate({
  accessClass: ACCESS_CLASS.RUNTIME,
  leadingSegment: true,
  pathPrefixes: ["enter"],
}));

// Track A / A2a — outreach drafts: the token preview route and the operator's
// drafts panel. Mounted ABOVE the telemetry observer so a preview request never
// reaches any observer or recipe router with its token in the path. Every
// handler falls through (`next()`) while RORA_OUTREACH_DRAFTS_ENABLED is off,
// so with the flag off this mount changes nothing below it.
router.use("/", outreachDraftRoutes);

// Track A / A2c — the founding marker's operator routes. Same posture as the
// outreach mount above: every handler falls through (`next()`) while
// RORA_FOUNDING_ENABLED is off or the caller is not the operator, so with the
// flag off this mount changes nothing below it.
router.use("/", foundingRoutes);

// Command Panel V2, Phase 3 — response-finish observation is attached before
// recipe sub-routers so it can see their settled status. It never delays or
// changes a response, and explicitly excludes its own read/write endpoints.
router.use(observeOperationalTelemetry);

// Authorized metric read + typed command-result intake. Explicit prefixes are
// mounted before generic handlers, matching the existing operations routers.
router.use("/", operationalTelemetryRoutes);

// Command Panel V2, Phase 5a — the owner-facing view of what is attached to this
// Verse's outlet, and the owner's authority to attach, pause, resume, detach and
// reset. A service never reaches a Verse over the network; there is deliberately
// no tap endpoint here. Mounted with the other explicit prefixes, before the
// generic handlers.
router.use("/", serviceOutletRoutes);

// Command Panel V2, Phase 6 — the custom-role authoring surface. Phase 1 built
// the model, the storage shape (`verses.governance.roles[]`) and the resolution,
// and deliberately left the write path closed; this opens it. Read is
// `verse.members.view`, write is `verse.members.assign_role`, which is
// owner-exclusive for the same reason `set_role` is. Mounted with the other
// explicit prefixes, before the generic `/:id/...` handlers.
router.use("/", verseRolesRoutes);

// Request-local compatibility declaration only. No lookup or response here:
// existing service authority checks run before the compatibility assertion.
router.use(recipeCompatibilityGate());

// Reader canonical runtime: bounded work reads and owner-only typed work
// mutations. Mounted before generic/catch-all routes.
router.use("/", readerRoutes);

// Showcase Wall canonical runtime: the recipe read model, owner-only typed work
// mutations, Resource-owned work media, and the genuinely anonymous public wall
// boundary. Mounted before generic/catch-all routes for the same reason Reader
// is — a recipe route must never be resolved by the generic post/feed handlers.
router.use("/", showcaseRoutes);

// R2 wall projection is isolated behind its explicit recipe-scoped path. The
// controller/service own recipe and actor authorization; no frontend consumes
// this route in R2.
router.use("/", channelHubWallSummaryRoutes);
// Phase 4A-R4A — additive JSON-only reliable text send. The legacy multipart
// /chat/send route below remains unchanged; Switchboard is not mounted here.
// Global CSRF, authenticated actor context, rate limit, strict body parsing,
// the shared chat authority resolver, and the atomic database wrapper form the
// ordered trust chain.
router.use("/", channelHubReliableSendRoutes);
// Phase 4A-R4A2 — private, actor/action-bound attachment staging and signed
// access. The API is mounted for controller/test integration, while the
// Switchboard attach control remains unavailable until R4B.
router.use("/", channelHubAttachmentRoutes);
// Phase 4A-R5A — lazy, bounded People/Material/Reference projections. The
// services reuse Config Provider, chat authority, Resource Core, and pins; R5A
// does not mount their frontend controller or pane presentation.
router.use("/", channelHubContextRoutes);
// Phase 4A-R7 — bounded read-only Secondary Live Channel Dock projection.
// It shares canonical Channel Hub authority and never marks read or joins
// presence; the Switchboard wall scheduler is its only refresh trigger.
router.use("/", channelHubDockRoutes);
// Channel Hub Profile Overlay V1 — one viewer-safe member-profile projection
// per explicit open. Authority (relationship, editable fields, granted member
// actions) is derived server-side; nothing the client sends contributes to it.
router.use("/", channelHubProfileRoutes);

// parking2 — verse moderation queue, audit events, analytics summary.
// Mounted at the top so the explicit /:id/moderation/*, /:id/audit/*,
// /:id/analytics/* prefixes resolve before any catch-all below.
router.use("/", moderationRoutes);

// Hybrid Club Phase 2 — Prompt Engine. Mounted alongside moderationRoutes so the
// explicit /:id/prompts/* and /:id/prompt-responses/* prefixes resolve before
// any catch-all below. Verse-scoped + authed; service owns permissions.
router.use("/", promptEngineRoutes);

// Hybrid Club Phase 3 — Hearth Core. Mounted alongside the Prompt Engine so the
// explicit /:id/hearth/* prefixes resolve before any catch-all below. Verse-
// scoped + authed; the ambient/trace services own the permission matrix (owner
// sets mood; member leaves trace).
router.use("/", hearthCoreRoutes);

// Hybrid Club Phase 5 — Open Hours Cadence. Mounted alongside the others so the
// explicit /:id/open-hours/* prefixes resolve before any catch-all below. Verse-
// scoped + authed; the cadence service owns the permission matrix (owner/cohost
// manage cadence; member responds to the live ritual through the Prompt Engine).
router.use("/", cadenceRoutes);

// Hybrid Club Phase 6 — Open Hours GA. Archive/streak/feature routes stay under
// /:id/open-hours/* and remain verse-scoped + authed.
router.use("/", openHoursGARoutes);

// Verse Resources R1 — core resource substrate. Explicit /:id/resources/*
// prefixes resolve before any catch-all below. Verse-scoped + authed; the
// resource service owns the permission matrix (owner/cohost/mod manage;
// members view permitted; visitors view public permitted). Backend substrate
// only — no Command Panel UI / Channel Hub runtime shelf in R1.
router.use("/", verseResourceRoutes);

// Cross-Verse Resource Packs XR-R1 — official starter pack import layer. The
// /:id/resource-packs/* and /:id/resource-imports prefixes resolve before any
// catch-all below and do NOT collide with the Resource Core /:id/resources/*
// router. Verse-scoped + authed; the resource-pack service owns the manager-only
// permission gate. Imported items become normal LOCAL verse_resources rows.
router.use("/", resourcePackRoutes);

// Self-Verse Signals Phase 4A — the explicit /:id/self-verse/signals prefixes
// resolve before any catch-all below and collide with nothing (no other router
// owns a /self-verse tail). Verse-scoped + authed; the controller owns the
// trust chain (server-resolved recipe key from the compiled manifest, Mode-2
// membership identity, fail-closed target access). The legacy POST /feed/event
// below is unchanged and keeps serving the predefined Aesthetic Verse.
router.use("/", selfVerseSignalRoutes);

// Self-Verse Media Features Phase 4B — the explicit
// /:id/self-verse/media-features/* prefixes resolve before any catch-all
// below and collide with nothing. MANAGER-ONLY operational endpoints (feature
// job processing + cluster recompute); no viewer-facing similarity/vector
// surface exists in this phase. The legacy Aesthetic Verse embedding pipeline
// (verse_embedding_jobs → worker /process → verse_feed_post_features) is
// untouched — the generic layer runs beside it.
router.use("/", selfVerseMediaFeatureRoutes);

// DS-R4 — authenticated Design Studio controller. The production contract
// registry is intentionally empty, so every current real recipe receives a
// typed unavailable response and no Command descriptor. The route exists now
// so future reviewed contracts do not require a new authority path.
router.use("/", designStudioRoutes);

// Translation Layer V1 — `POST /verses/generate`. A description in, a live
// populated Reader Verse out. It runs BESIDE `/verses/create` and calls it;
// `/verses/create` is unchanged and remains the only creation authority.
// Same posture as every route above: `requireAuth`, owner-derived, no service
// actor. Unconfigured deployments (no model credential) answer 503 from the
// route itself rather than failing partway through creation.
router.use("/", translationRoutes);

// Translation Layer V2 — Verse lifecycle authority (archive / restore / the
// owner's archived list). D-7 of the V1 report: there was no supported way to
// remove a Verse at all, so every failed generation and every reroll was
// permanent. Mounted BEFORE the generic `/:id/...` handlers below so
// `/verses/archived` is never swallowed by a parameterised route.
router.use("/", verseLifecycleRoutes);
router.use("/", contentPolicyRoutes);

// PHASE 4 (Admin control plane) — the OWNER'S side of the Verse support
// drawbridge: see pending requests, grant bounded read access, revoke it, and
// read the history of what was actually looked at.
//
// Mounted here, on the normal product router behind normal `requireAuth`,
// because the person granting is a Rora user rather than an operator. No
// privileged surface can call these routes, and no operator can create a grant
// for themselves through any path at all.
router.use("/", verseSupportRoutes);

// Variant Layer Phase 2 — Config Core (owner-only mutation/rollback). Mounted
// ONLY behind an OFF-by-default rollout flag so it is unreachable in production
// during Phase 2 (blueprint §16 "keep rollout flags off / routes unconsumed").
// The routes are registered in the route–capability registry regardless (via
// module import above), so the CI registration check always sees them.
if (process.env.VARIANT_CONFIG_CORE_ROUTES_ENABLED === "1") {
  router.use("/", configCoreRoutes);
}

// Phase 4 endpoints
router.post("/create", requireAuth, verseService.createVerseInstance);
// REFINEMENT List 02 correction: strong ETag + 304; the 200's per-request `traceId` (read by no caller) is left out.
router.get("/mine", requireAuth, revalidatedJsonWithout("traceId"), verseService.getMyVerses);
router.get("/preview/:slug", optionalAuth, verseService.getVersePreview);

// Channel Hub v2 variant pass — recipe-first builder endpoints. Both are
// safe for any authenticated user and never insert rows. /catalog returns
// the archetype → recipe → mode → variant → starter tree (single source
// of truth for the creator flow). /compile-preview runs the same compile
// + validate the create handler runs, so the live builder preview is the
// real payload shape rather than a hand-maintained React mirror.
router.get("/builder/catalog", requireAuth, verseService.getBuilderCatalog);
router.post("/builder/compile-preview", requireAuth, rateLimit("vbp", 60, 30), verseService.previewBuilderCompile);

// Verse System V2 — Phase C6: Browse/Discover search contract (user-created verses)
router.get("/discover", requireAuth, verseService.discoverVerses);
router.patch("/:id/admin/config", requireAuth, verseService.updateVerseAdminConfig);
// Platform-native Verse presentation slots. These are available independently
// of recipe/manifest command declarations and remain owner-only in the service.
router.get(
  "/:id/design/visuals",
  requireAuth,
  rateLimit("vdvr", 60, 60),
  verseService.getVerseDesignVisuals,
);
router.post(
  "/:id/design/visuals",
  requireAuth,
  rateLimit("vdv", 60, 20),
  uploadVerseGeneration.single("image"),
  verseService.updateVerseDesignVisual,
);
// VERSE-B6 S2 (L13): reposition the live hero or background without a new
// upload. Owner-only in the service; JSON body, no file.
router.patch(
  "/:id/design/visuals/position",
  requireAuth,
  rateLimit("vdvp", 60, 30),
  verseService.updateVerseDesignVisualPosition,
);
// PHASE-8: owner control room — canonical control-plane snapshot.
router.get("/:id/admin/audit", requireAuth, rateLimit("voa", 60, 60), verseService.getVerseOwnerAudit);
router.get("/:id/admin/overview", requireAuth, verseService.getVerseControlOverview);
router.post("/:id/invites", requireAuth, verseService.createVerseInvite);
// The operator's view of what has been minted, and the id-keyed revoke that
// goes with it. The id route has FOUR segments and the token route has three,
// so the two cannot collide — which is the point: revoking from the list never
// puts a live join token in a URL, a history entry, or an access log.
router.get("/:id/invites", requireAuth, rateLimit("vinvl", 60, 60), verseService.listVerseInvites);
router.delete("/:id/invites/id/:inviteId", requireAuth, verseService.revokeVerseInviteById);
router.get("/join/:token", optionalAuth, verseService.resolveVerseInvite);
router.post("/join/:token", requireAuth, verseService.acceptVerseInvite);
router.delete("/:id/invites/:token", requireAuth, verseService.revokeVerseInvite);

// ── Aesthetic naming, for the emergent-seed builder ──────────────────
//
// NOT `requireAuth`. The caller is `aestheticBuilder/discoverEmergentSeeds.js`,
// a scheduled job with no session — the same shape as the embed worker, and
// authenticated the same way, with a shared bearer token. The route does no
// database work and takes no user input: it forwards a cluster's
// representative image to the model and returns a name.
router.post("/internal/aesthetics/name", rateLimit("vname", 60, 30), async (req, res) => {
  const expected = String(process.env.AESTHETIC_NAMING_TOKEN || "").trim();
  if (!expected) {
    return res.status(503).json({ error: "Aesthetic naming is not configured on this server." });
  }
  const presented = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  // Length-independent comparison is not worth the ceremony here — the token is
  // compared once per weekly cluster, not per request in a hot path — but the
  // empty-token case above IS load-bearing: without it an unset env would
  // authenticate every caller presenting no header at all.
  if (!presented || presented !== expected) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const { nameEmergentAesthetic } = await import("./aestheticNaming/aestheticNamingService.js");
    const named = await nameEmergentAesthetic({
      imageUrl: req.body?.image_url,
      captions: Array.isArray(req.body?.captions) ? req.body.captions : [],
      nearestCanonical: Array.isArray(req.body?.nearest_canonical) ? req.body.nearest_canonical : [],
      clusterSize: req.body?.cluster_size ?? null,
    });
    // 204, not 200-with-null: the builder treats any non-OK response as "keep
    // the fallback", and a 200 carrying nothing would read as a successful
    // naming that produced an empty name.
    if (!named) return res.status(204).end();
    return res.json(named);
  } catch (err) {
    logger.warn({ err, context: "aestheticNaming.route" }, "Aesthetic naming request failed");
    return res.status(502).json({ error: "Naming unavailable" });
  }
});

// Referrals. NOT owner-gated: a public Verse admits everyone already, so what
// these hand out is credit rather than access. The service refuses any Verse
// that is not public and active.
router.post("/:id/referrals", requireAuth, rateLimit("vref", 3600, 30), verseService.createVerseReferral);
router.get("/:id/referrals/mine", requireAuth, rateLimit("vrefr", 60, 60), verseService.getMyVerseReferral);

// Verse System V2 — Phase B4: Chat V2 room CRUD
router.get   ("/:id/rooms",                    requireAuth, verseService.listVerseRoomsHandler);
router.post  ("/:id/rooms",                    requireAuth, verseService.createVerseRoomHandler);
router.patch ("/:id/rooms/:roomId",            requireAuth, verseService.patchVerseRoomHandler);
router.delete("/:id/rooms/:roomId",            requireAuth, verseService.deleteVerseRoomHandler);

// PHASE 11UX v2 — Channel Hub recipe completion: owner-side channel CRUD,
// suggested-channel acceptance, per-channel read marker, and owner
// first-run setup-task completion. These are owner-gated (createVerse-
// channel/patch/accept-suggested) or per-user (mark-read / setup-task).
router.post ("/:id/rooms/:roomId/channels",                     requireAuth, verseService.createVerseChannelHandler);
router.post ("/:id/rooms/:roomId/channels/accept-suggested",    requireAuth, verseService.acceptSuggestedChannelHandler);
router.patch("/:id/channels/:channelId",                        requireAuth, verseService.patchVerseChannelHandler);
router.delete("/:id/channels/:channelId",                       requireAuth, verseService.archiveVerseChannelHandler);
router.post ("/:id/channels/:channelId/read",                   requireAuth, verseService.markVerseChannelReadHandler);
router.post ("/:id/setupTasks/:taskKey/done",                   requireAuth, verseService.completeVerseSetupTaskHandler);

// Recipe migration — Suggestion #2. Archive the active verse_recipe_instances
// row and mint a new one against a new builder_config. Owner-only.
router.post  ("/:id/recipe/migrate",                            requireAuth, verseService.migrateVerseRecipeHandler);

// PHASE 11UX Phase 3 — recipe-state hydration + pins/dismissals/access requests/members.
router.get   ("/:id/recipeState",                               requireAuth, verseService.getVerseRecipeStateHandler);
router.get   ("/:id/members",                                   requireAuth, verseService.listVerseMembershipsHandler);
router.get   ("/:id/channels/:channelId/pins",                  requireAuth, verseService.listVerseChannelPinsHandler);
router.post  ("/:id/channels/:channelId/pins",                  requireAuth, verseService.createVerseChannelPinHandler);
router.delete("/:id/pins/:pinId",                               requireAuth, verseService.deleteVerseChannelPinHandler);
router.post  ("/:id/suggestions/:suggestionSlug/dismiss",       requireAuth, verseService.dismissVerseSuggestionHandler);
router.post  ("/:id/channels/:channelId/accessRequests",        requireAuth, verseService.createVerseChannelAccessRequestHandler);
router.patch ("/:id/accessRequests/:requestId",                 requireAuth, verseService.resolveVerseChannelAccessRequestHandler);
// VERSE-B6 C6-CH-GRANT: the owner withdraws a member's channel grant.
router.delete("/:id/channels/:channelId/grants/:userId",       requireAuth, verseService.revokeVerseChannelGrantHandler);
// VERSE-B6S2 (iMac SR-EE2-03): the exact status of that grant.
router.get   ("/:id/channels/:channelId/grants/:userId",       requireAuth, verseService.readVerseChannelGrantHandler);

// Verse System V2 — Phase C3: Private room member management (owner-only)
// NOTE: /eligible-members must be declared BEFORE the :userId catch-all
// DELETE below, otherwise Express will match "eligible-members" against
// :userId on routes that share the /members prefix.
router.get   ("/:id/rooms/:roomId/eligible-members", requireAuth, verseService.listEligibleRoomMembersHandler);
router.get   ("/:id/rooms/:roomId/members",          requireAuth, verseService.listVerseRoomMembersHandler);
router.post  ("/:id/rooms/:roomId/members",          requireAuth, verseService.addVerseRoomMemberHandler);
router.delete("/:id/rooms/:roomId/members/:userId",  requireAuth, verseService.removeVerseRoomMemberHandler);

//POST verse
router.post("/enter/:verseId", requireAuth, attachVerseRuntimeContext, verseService.verse);

//GET posts for verse
router.get("/posts", requireAuth, attachVerseRuntimeContext, verseService.getVersePosts);

//POST like a post in a verse
router.post("/posts/:postId/like", requireAuth, attachVerseRuntimeContext, verseService.likeVersePost);

//GET watchlist for anime verse
router.get("/anime/watchlist", requireAuth, verseService.getWatchlist);

//GET messages for messaging verse
router.get("/messages", requireAuth, attachVerseRuntimeContext, verseService.getMessages);

//GET resolve verseName to verseId
router.get("/resolve/:verseName", optionalAuth, verseService.resolveVerse);

//PATCH chatrooms 
router.patch("/aesthetic/chatrooms", requireAuth, verseService.setAestheticChatrooms);

//POST add chatroom
router.post("/aesthetic/chatrooms/add", requireAuth, verseService.addAestheticChatroom);

//POST remove chatroom
router.post("/aesthetic/chatrooms/remove", requireAuth, verseService.removeAestheticChatroom);

//GET tracker summary/details
router.get("/aesthetic/tracker", requireAuth, verseService.getAestheticTracker);

//POST force refresh tracker snapshot
router.post("/aesthetic/tracker/refresh", requireAuth, verseService.refreshAestheticTracker);

//GET personalized aesthetic discovery (taste-adapted suggestions)
router.get("/aesthetic/discovery", requireAuth, verseService.getAestheticDiscovery);

//GET  private msg threads
router.get("/dm/threads", requireAuth, attachVerseRuntimeContext, verseService.getDmThreads);
// Release 2.2.18 (owner item 20): the persona's activity, every 45 s while the Verse (or a Look Into conversation of
// it) is on screen.
router.post("/presence/heartbeat", requireAuth, rateLimit("vpresence", 60, 12), validate(presenceHeartbeatSchema), attachVerseRuntimeContext, verseService.heartbeatVersePresence);

//POST create thread
router.post("/dm/thread", requireAuth, validate(createDmThreadSchema), attachVerseRuntimeContext, verseService.createDmThread);

//GET messages
router.get("/dm/messages", requireAuth, attachVerseRuntimeContext, verseService.getDmMessages);

//POST messages
router.post("/dm/message", requireAuth, rateLimit("vdm", 60, 30), uploadChat.array("attachments", CHAT_ATTACHMENT_LIMITS.files), validate(verseDmSendSchema), screenTextBeforeWrite("verse_dm", ["content"]), attachVerseRuntimeContext, verseService.sendDmMessage);

// Sender-owned message mutations. Text-only rows may be edited; every row may
// be deleted. The service re-proves thread membership and exact authorship.
router.patch("/dm/messages/:messageId", requireAuth, rateLimit("vdm-mutate", 60, 30), validate(verseDmMessageEditSchema), screenTextBeforeWrite("verse_dm", ["content"]), attachVerseRuntimeContext, verseService.editDmMessage);
router.delete("/dm/messages/:messageId", requireAuth, rateLimit("vdm-mutate", 60, 30), validate(verseDmMessageDeleteSchema), attachVerseRuntimeContext, verseService.deleteDmMessage);

//POST mark DM thread as read
router.post("/dm/read", requireAuth, attachVerseRuntimeContext, verseService.markDmThreadRead);

//POST delete DM thread / remove group membership
router.post("/dm/thread/delete", requireAuth, validate(deleteDmThreadSchema), attachVerseRuntimeContext, verseService.deleteDmThread);

//POST group membership updates
router.post("/dm/group/members/add", requireAuth, validate(dmGroupMembersSchema), attachVerseRuntimeContext, verseService.addDmGroupMembers);
router.post("/dm/group/members/remove", requireAuth, validate(dmGroupMembersSchema), attachVerseRuntimeContext, verseService.removeDmGroupMembers);
router.post("/dm/group/leave", requireAuth, validate(dmGroupLeaveSchema), attachVerseRuntimeContext, verseService.leaveDmGroup);

//GET  USERS (search + profile)
router.get("/users/search", requireAuth, attachVerseRuntimeContext, verseService.searchVerseUsers);

//GET USERS subaccounts by id
router.get("/users/subacc/:subAccId", requireAuth, attachVerseRuntimeContext, verseService.getVerseUserProfile);
router.get("/users/subacc/:subAccId/connections", requireAuth, attachVerseRuntimeContext, verseService.getVerseUserConnections);

//POST FOLLOW (jsonb-based MVP)
router.post("/users/follow/toggle", requireAuth, validate(toggleFollowSchema), attachVerseRuntimeContext, verseService.toggleFollowUser);
router.post("/users/follow/request/respond", requireAuth, validate(respondFollowRequestSchema), attachVerseRuntimeContext, verseService.respondFollowRequest);
// Release 2.2.18 (owner item 19): remove one of your own followers (no notification; they may follow again).
router.post("/users/followers/remove", requireAuth, rateLimit("vfollower-remove", 60, 30), validate(removeFollowerSchema), attachVerseRuntimeContext, verseService.removeVerseFollower);

//GET chatroom messages
router.get("/chat/messages", requireAuth, attachVerseRuntimeContext, verseService.getChatMessages);

// PS-FUNC-API-066 (composer-stage-2026-11-01.1): stage a picked file on attach (L1 at stage, L2 prescreen), consumed
// by the send/create below by reference. Authority runs before multipart bytes are buffered.
const verseRoomStage = makeComposerStageHandlers({ kind: "verse_room", authorize: authorizeVerseComposer, context: "verseRoomStage" });
const versePostStage = makeComposerStageHandlers({ kind: "verse_post", authorize: authorizeVerseComposer, context: "versePostStage" });
router.post("/chat/uploads/:operationId/:slot", requireAuth, rateLimit("vchat-upload", 60, 30), verseRoomStage.preAuthorize, uploadChat.single("file"), verseRoomStage.stage);
router.post("/chat/uploads/:operationId/:slot/status", requireAuth, rateLimit("vchat-upload-read", 60, 120), verseRoomStage.status);
router.post("/aesthetic/posts/uploads/:operationId/:slot", requireAuth, rateLimit("vpost-upload", 60, 30), versePostStage.preAuthorize, upload.single("file"), versePostStage.stage);
router.post("/aesthetic/posts/uploads/:operationId/:slot/status", requireAuth, rateLimit("vpost-upload-read", 60, 120), versePostStage.status);

//POST chatroom messages
router.post("/chat/send", requireAuth, rateLimit("vchat", 60, 60), uploadChat.array("attachments", CHAT_ATTACHMENT_LIMITS.files), validate(verseChatSendSchema), screenTextBeforeWrite("verse_chat", ["content"], { existingOperation: verseChatOperationReceipt() }), attachVerseRuntimeContext, verseService.sendChatMessage);
// CS6-ROOM-RETRY (cs6-room-retry): the outcome of one keyed room send, and its cancel. Neither writes a message.
router.get("/chat/operations/:operationId", requireAuth, rateLimit("vchat-op", 60, 120), verseService.getRoomOperationStatus);
router.post("/chat/operations/:operationId/cancel", requireAuth, rateLimit("vchat-op", 60, 120), verseService.cancelRoomOperationRequest);

router.patch("/chat/messages/:messageId", requireAuth, rateLimit("vchat-mutate", 60, 30), validate(verseChatMessageEditSchema), screenTextBeforeWrite("verse_chat", ["content"]), attachVerseRuntimeContext, verseService.editChatMessage);
router.delete("/chat/messages/:messageId", requireAuth, rateLimit("vchat-mutate", 60, 30), validate(verseChatMessageDeleteSchema), attachVerseRuntimeContext, verseService.deleteChatMessage);

//POST heartbeat for chat presence
router.post("/chat/presence/heartbeat", requireAuth, attachVerseRuntimeContext, verseService.heartbeatChatPresence);

//GET chat summary
router.get("/chat/summary", requireAuth, attachVerseRuntimeContext, verseService.getChatSummary);

//GET active 
router.get("/chat/active", requireAuth, attachVerseRuntimeContext, verseService.getActiveChatMembers);

//GET feed
router.get("/feed", requireAuth, attachVerseRuntimeContext, verseService.getFeed);

//GET individual feed item
router.get("/feed/item", requireAuth, attachVerseRuntimeContext, verseService.getFeedItem);
router.get("/feed/seed-item", requireAuth, attachVerseRuntimeContext, verseService.getSeedAssetItem);

// Deferred half of Post Focus. Board matches used to be computed inside the
// item request, which meant the shell waited on feature reads for every board
// post. They load alongside the shell now instead of before it.
router.get("/feed/item/board-matches", requireAuth, attachVerseRuntimeContext, verseService.getPostFocusBoardMatches);

//POST feed event
router.post("/feed/event", requireAuth, rateLimit("vevt", 60, 120), validate(feedEventSchema), attachVerseRuntimeContext, verseService.logFeedEvent);
router.post("/feed/seed-event", requireAuth, rateLimit("vsevt", 60, 120), validate(seedAssetEventSchema), attachVerseRuntimeContext, verseService.logSeedAssetEvent);

//GET Search history
router.get("/search/history", requireAuth, attachVerseRuntimeContext, verseService.getSearchHistory);

//POST search
router.post("/search/submit", requireAuth, validate(verseSearchSubmitSchema), attachVerseRuntimeContext, verseService.submitSearch);

//DELETE search
router.delete("/search/history/:id", requireAuth, attachVerseRuntimeContext, verseService.deleteSearchHistory);

//POST create
router.get("/aesthetic/posts/operations/:operationId", requireAuth, rateLimit("vpoststatus", 60, 60),
  attachVerseRuntimeContext, verseService.getTextPostOperation);

router.post("/aesthetic/posts/create", requireAuth, rateLimit("vpost", 60, 5), upload.array("media", 10), attachVerseRuntimeContext, verseService.createAestheticPost);

//POST update
router.post("/aesthetic/posts/update", requireAuth, upload.array("media", 10), validate(versePostUpdateSchema), attachVerseRuntimeContext, verseService.updateAestheticPost);
router.delete("/aesthetic/posts/:postId", requireAuth, rateLimit("vpost-delete", 60, 20), attachVerseRuntimeContext, verseService.deleteAestheticPost);

//GET posts
router.get("/aesthetic/posts/get", requireAuth, attachVerseRuntimeContext, verseService.getAestheticPost);

//GET comments
router.get("/posts/:postId/comments", requireAuth, attachVerseRuntimeContext, verseService.getVersePostComments);

//POST comment
router.post("/posts/:postId/comments", requireAuth, rateLimit("comment", 60, 20), validate(createVerseCommentSchema), screenTextBeforeWrite("verse_comment", ["text"]), attachVerseRuntimeContext, verseService.createVersePostComment);
router.patch("/posts/:postId/comments/:commentId", requireAuth, rateLimit("comment-mutate", 60, 30), validate(commentEditSchema), screenTextBeforeWrite("verse_comment", ["text"]), attachVerseRuntimeContext, verseService.editVersePostComment);
router.delete("/posts/:postId/comments/:commentId", requireAuth, rateLimit("comment-mutate", 60, 30), attachVerseRuntimeContext, verseService.deleteVersePostComment);

//POST unique views
router.post("/posts/:postId/view", requireAuth, attachVerseRuntimeContext, verseService.viewVersePost);

//GET watch-page data for video_long posts (Verse System V2 — B3)
router.get("/posts/:postId/watch", requireAuth, attachVerseRuntimeContext, verseService.getWatchPostItem);

//GET explore
router.get("/aesthetics/explore", requireAuth, verseService.getAestheticExplore);

//GET activity
router.get("/activity", requireAuth, attachVerseRuntimeContext, verseService.getActivity);

//GET activity count
router.get("/activity/unread-count", requireAuth, attachVerseRuntimeContext, verseService.getActivityUnreadCount);

//POST activity
router.post("/activity/read", requireAuth, attachVerseRuntimeContext, verseService.markActivityRead);

//POST activity read all
router.post("/activity/read-all", requireAuth, attachVerseRuntimeContext, verseService.markAllActivityRead);

//POST unread
router.post("/activity/unread", requireAuth, attachVerseRuntimeContext, verseService.markActivityUnread);

//POST delete activity
router.post("/activity/delete", requireAuth, attachVerseRuntimeContext, verseService.deleteActivity);

// GET /verses/settings?verseType=aesthetics
router.get("/settings", requireAuth, attachVerseRuntimeContext, verseService.getVerseSettings);

// POST /verses/settings/profile-media
router.post("/settings/profile-media", requireAuth, upload.single("file"), attachVerseRuntimeContext, verseService.uploadVerseProfileMedia);

// PATCH /verses/settings
router.patch("/settings", requireAuth, validate(patchVerseSettingsSchema), screenTextBeforeWrite("verse_profile", ["patch.profile.displayName", "patch.profile.username", "patch.profile.bio", "patch.profile.links"]), attachVerseRuntimeContext, verseService.patchVerseSettings);

// Channel Hub subaccount account contract (blueprint: docs/parking2.md
// §§12,16). The dedicated path enforces the strict patch schema; the
// legacy Channel Hub write shapes return an explicit retirement response that
// points to the canonical revisioned endpoint. Non-Channel-Hub settings remain
// on their existing paths.
//
//   PATCH /verses/:verseId/accounts/me
//
// Body validated inline inside the handler so the structured
// `{ reason, field }` payload from the schema reaches the client.
router.patch(
  "/:verseId/accounts/me",
  requireAuth,
  rateLimit("vaccount_patch", 60, 10),
  attachVerseRuntimeContext,
  verseService.patchMyChannelHubAccountHandler,
);

// GET /verses/:verseId/accounts/:subaccountId — dedicated read endpoint
// (blueprint §12.2). Member-only gate; non-members get 403 unless the
// verse policy explicitly opens public preview (deferred for v1). The
// response is projected through `publicFields` for non-self viewers; the
// self viewer sees their full editable surface for the overlay.
router.get(
  "/:verseId/accounts/:subaccountId",
  requireAuth,
  rateLimit("vaccount_read", 60, 120),
  attachVerseRuntimeContext,
  verseService.getChannelHubAccountHandler,
);

// POST /verses/:verseId/members/:subaccountId/moderate — Channel Hub
// Member Moderation surface (blueprint §7.4, parking3 §15.1). Owner/mod
// gated; owner-only actions (ban/unban/set_role) enforced in the
// service. Single endpoint dispatches by `action` to keep the wire
// surface narrow; each action carries its own validated payload.
router.post(
  "/:verseId/members/:subaccountId/moderate",
  requireAuth,
  rateLimit("vmember_mod", 60, 30),
  attachVerseRuntimeContext,
  verseService.moderateChannelHubMemberHandler,
);

// PUT /verses/settings
router.put("/settings", requireAuth, screenTextBeforeWrite("verse_profile", ["settings.profile.displayName", "settings.profile.username", "settings.profile.bio", "settings.profile.links"]), attachVerseRuntimeContext, verseService.replaceVerseSettings);

// POST /verses/settings/reset
router.post("/settings/reset", requireAuth, attachVerseRuntimeContext, verseService.resetVerseSettings);

// POST /verses/settings/path
router.post("/settings/path", requireAuth, screenTextBeforeWrite("verse_profile", [profileSettingPathTexts]), attachVerseRuntimeContext, verseService.setVerseSettingPath);

// POST /verses/settings/path/delete
router.post("/settings/path/delete", requireAuth, attachVerseRuntimeContext, verseService.deleteVerseSettingPath);

//GET post saves (who saved this post to their boards)
router.get("/posts/:postId/saves", requireAuth, attachVerseRuntimeContext, verseService.getPostSaves);

//GET posts by subaccount (for profile panel)
router.get("/users/subacc/:subAccId/posts", requireAuth, attachVerseRuntimeContext, verseService.getSubAccountPosts);
router.get("/users/subacc/:subAccId/saved", requireAuth, attachVerseRuntimeContext, verseService.getSubAccountSavedPosts);

//GET boards
router.get("/boards", requireAuth, attachVerseRuntimeContext, verseService.listBoards);
// must be BEFORE /boards/:boardId to avoid wildcard capture
router.get("/boards/my-saves", requireAuth, attachVerseRuntimeContext, verseService.getMyBoardSavesForPost);
router.get("/boards/:boardId", requireAuth, attachVerseRuntimeContext, verseService.getBoard);

//POST create board
router.post("/boards", requireAuth, upload.single("coverImage"), validate(createBoardSchema), attachVerseRuntimeContext, verseService.createBoard);
router.patch("/boards/:boardId", requireAuth, upload.single("coverImage"), validate(updateBoardSchema), attachVerseRuntimeContext, verseService.updateBoard);
router.delete("/boards/:boardId", requireAuth, attachVerseRuntimeContext, verseService.deleteBoard);

//POST board items
router.post("/boards/:boardId/items", requireAuth, validate(addPostToBoardSchema), attachVerseRuntimeContext, verseService.addPostToBoard);
router.delete("/boards/:boardId/items/:postId", requireAuth, attachVerseRuntimeContext, verseService.removePostFromBoard);


export default router;
