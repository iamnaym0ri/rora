// COMMAND PANEL V2 — Phase 5a. The owner-facing surface over the outlet.
//
// This is the ONLY HTTP the outlet has, and it is deliberately not a tap. A
// service never reaches a Verse over the network; it is an in-process consumer
// of `serviceOutletService`. What is exposed here is the operator's view of what
// is attached and the operator's authority to attach, pause, resume, detach and
// reset — all ACTOR questions, answered by Phase 1's shared authority in exactly
// the shape `operationalTelemetryRoutes` already uses.
//
// The read returns labels and summaries carried from each service's own
// declaration, so a client can render the surface without knowing any service by
// name.

import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import { validate } from "../../middlewares/validate.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";
import * as verseModel from "../verseModel.js";
import { VERSE_CAPABILITY, authorize, denialMessage, resolveVerseActor } from "../authority/verseAuthority.js";
import { serviceAttachSchema, serviceStateChangeSchema } from "../schemas/serviceBindingSchemas.js";
import { serviceOutlet } from "./serviceOutletService.js";
import { OUTLET_REFUSAL } from "./serviceOutletContract.js";
import { PRODUCTION_SERVICE_REGISTRY } from "./serviceRegistry.js";
import { OUTLET_STORE_ABSENT } from "./serviceOutletModel.js";

const router = express.Router();

// A refusal from the outlet is a named contract outcome, not an exception. The
// status is chosen from the reason so a client can distinguish "you may not"
// from "that is not a thing" from "the storage is not there".
const REFUSAL_STATUS = Object.freeze({
  [OUTLET_REFUSAL.UNKNOWN_SERVICE]: 404,
  [OUTLET_REFUSAL.NOT_ATTACHED]: 404,
  [OUTLET_REFUSAL.UNKNOWN_CLASS]: 400,
  [OUTLET_REFUSAL.CLASS_NOT_GRANTED]: 403,
  [OUTLET_REFUSAL.PLATFORM_MANAGED]: 403,
  [OUTLET_REFUSAL.OWNER_MANAGED]: 403,
  [OUTLET_REFUSAL.INVALID_TRANSITION]: 409,
  [OUTLET_REFUSAL.BINDING_PAUSED]: 409,
  [OUTLET_REFUSAL.BINDING_DETACHED]: 409,
  [OUTLET_REFUSAL.OUTLET_SCHEMA_MISMATCH]: 409,
  [OUTLET_REFUSAL.REQUIRED_CLASS_NOT_GRANTED]: 400,
  [OUTLET_STORE_ABSENT]: 503,
});

function traceId(req, res) {
  const existing = req.headers["x-request-id"] || req.headers["x-correlation-id"] || res.locals?.traceId;
  if (existing) return String(existing);
  const generated = `tr_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  res.locals.traceId = generated;
  return generated;
}

function rateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({
      key: `${prefix}:${userId}:${req.params.id || "v"}`,
      windowSec,
      limit,
    });
    if (!allowed) return res.status(429).json({ error: "Too many requests" });
    return next();
  };
}

async function resolveActor({ verseId, userId }) {
  if (!Number.isFinite(verseId) || verseId <= 0) return { ok: false, code: 400, error: "Invalid verse id" };
  const verse = await verseModel.fetchVerseById(verseId);
  if (!verse) return { ok: false, code: 404, error: "Verse not found" };
  const isOwner = Number(verse.owner_user_id) === Number(userId);
  // VERSE-B6S2: with metadata, so a custom role granting the services view resolves.
  const membership = isOwner ? null : await verseModel.fetchActiveMembership(verseId, userId, { includeMetadata: true });
  if (!isOwner && !membership) return { ok: false, code: 403, error: "Not a member of this verse" };
  return {
    ok: true,
    verse,
    actor: resolveVerseActor({
      viewerUserId: userId,
      ownerUserId: verse.owner_user_id,
      membership,
      customRoles: verse.governance?.roles ?? null,
    }),
  };
}

function withActor(capability, handler) {
  return async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = Number(req.user?.id || req.session?.user?.id);
      if (!Number.isFinite(userId)) return res.status(401).json({ error: "Unauthorized", traceId: tid });
      const verseId = Number(req.params.id);
      const access = await resolveActor({ verseId, userId });
      if (!access.ok) return res.status(access.code).json({ error: access.error, traceId: tid });
      const decision = authorize(access.actor, capability);
      if (!decision.allowed) {
        return res.status(403).json({
          error: denialMessage(decision),
          reason: decision.reason,
          traceId: tid,
        });
      }
      return await handler({ req, res, tid, verseId, userId, access });
    } catch (error) {
      logger.error({ err: error, verseId: req.params.id, where: "serviceOutletRoutes" },
        "Verse service route failed");
      return res.status(500).json({ error: "Failed to read or change service bindings", traceId: tid });
    }
  };
}

// VERSE-B6S2 S11 / owner O1, O15 (LG-ALL-SVC-01): an add-on is offered only
// where this Verse's Command Panel has the section that hosts it. The outlet
// itself stays recipe-blind; this reads the sections the Verse's own stored
// manifest declares available. Showcase now declares Moderation (S2-17) but
// has no Analytics section, so it is offered the moderation add-on only.
// An unreadable manifest keeps the earlier, unfiltered offer and says so.
function declaredPanelSections(verse) {
  const sections = verse?.compiled_payload?.manifest?.runtime?.commandPanel?.capabilities?.sections;
  if (!Array.isArray(sections)) return null;
  return new Set(sections.filter((section) => section && section.status === "available" && typeof section.key === "string")
    .map((section) => section.key));
}

function sendRefusal(res, tid, result) {
  const status = REFUSAL_STATUS[result.reason] ?? 400;
  return res.status(status).json({ error: result.reason, reason: result.reason, traceId: tid });
}

router.get(
  "/:id/services",
  requireAuth,
  rateLimit("v_services_read", 60, 60),
  withActor(VERSE_CAPABILITY.SERVICES_VIEW, async ({ res, tid, verseId, access }) => {
    const services = await serviceOutlet.readServices({ verseId });
    if (!services?.ok || !Array.isArray(services.available)) return res.json({ services, traceId: tid });
    const sections = declaredPanelSections(access.verse);
    const hosted = (entry) => !sections || sections.has(entry.panelSection);
    return res.json({
      services: {
        ...services,
        available: services.available.filter(hosted),
        // Additive: what was left out, and why the list is what it is.
        offer: {
          scope: sections ? "declared_sections" : "unfiltered",
          withheld: services.available.filter((entry) => !hosted(entry))
            .map((entry) => ({ serviceKey: entry.serviceKey, panelSection: entry.panelSection, reason: "section_not_in_this_verse" })),
        },
      },
      traceId: tid,
    });
  }),
);

router.post(
  "/:id/services/:serviceKey/attach",
  requireAuth,
  rateLimit("v_services_write", 60, 20),
  validate(serviceAttachSchema),
  withActor(VERSE_CAPABILITY.SERVICES_MANAGE, async ({ req, res, tid, verseId, userId, access }) => {
    // S11/O1: attaching an add-on this Verse's panel can't host is refused
    // before any write (an unknown service still answers the outlet's 404).
    const sections = declaredPanelSections(access.verse);
    const declaration = PRODUCTION_SERVICE_REGISTRY.resolve(req.params.serviceKey);
    if (sections && declaration && !sections.has(declaration.panelSection)) {
      return res.status(409).json({
        error: "This add-on isn't available in this Verse.",
        code: "SERVICE_NOT_OFFERED",
        reason: "section_not_in_this_verse",
        panelSection: declaration.panelSection,
        traceId: tid,
      });
    }
    const result = await serviceOutlet.attach({
      verseId,
      serviceKey: String(req.params.serviceKey),
      grantedClasses: req.body.grantedClasses ?? null,
      // Every write from this router is owner-initiated by construction. A
      // platform-mode service is refused by name here, never silently ignored.
      initiator: "owner",
      actor: `user:${userId}`,
      actorUserId: userId,
      reason: req.body.reason ?? null,
    });
    if (!result.ok) return sendRefusal(res, tid, result);
    return res.status(200).json({ binding: result, traceId: tid });
  }),
);

for (const [path, method] of [["pause", "pause"], ["resume", "resume"], ["detach", "detach"]]) {
  router.post(
    `/:id/services/:serviceKey/${path}`,
    requireAuth,
    rateLimit("v_services_write", 60, 20),
    validate(serviceStateChangeSchema),
    withActor(VERSE_CAPABILITY.SERVICES_MANAGE, async ({ req, res, tid, verseId, userId }) => {
      const result = await serviceOutlet[method]({
        verseId,
        serviceKey: String(req.params.serviceKey),
        initiator: "owner",
        actor: `user:${userId}`,
        actorUserId: userId,
        reason: req.body.reason ?? null,
      });
      if (!result.ok) return sendRefusal(res, tid, result);
      return res.status(200).json({ binding: result, traceId: tid });
    }),
  );
}

router.post(
  "/:id/services/:serviceKey/taps/:classKey/reset",
  requireAuth,
  rateLimit("v_services_write", 60, 20),
  withActor(VERSE_CAPABILITY.SERVICES_MANAGE, async ({ req, res, tid, verseId, userId }) => {
    const result = await serviceOutlet.resetTap({
      verseId,
      serviceKey: String(req.params.serviceKey),
      classKey: String(req.params.classKey),
      initiator: "owner",
      actor: `user:${userId}`,
    });
    if (!result.ok) return sendRefusal(res, tid, result);
    return res.status(200).json({ tap: result, traceId: tid });
  }),
);

export default router;
