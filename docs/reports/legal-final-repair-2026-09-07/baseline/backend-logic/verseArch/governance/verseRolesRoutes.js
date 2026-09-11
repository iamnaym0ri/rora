// COMMAND PANEL V2 — Phase 6. The custom-role authoring surface.
//
//   GET    /verses/:id/roles     read the Verse's defined roles (+ who holds one)
//   PUT    /verses/:id/roles     replace the role list, owner only
//
// Phase 1 built the model, the storage shape and the resolution, and left the
// WRITE PATH closed for this phase. This is that path.
//
// WHY A DEDICATED ROUTE, and not `PATCH /verses/:id/admin/config`. That route
// accepts `governance` and is owner-gated, so it was the obvious candidate — and
// it recompiles the entire projection, bumps `payload_version`, re-derives the
// compiled payload and re-runs the recipe drift check on every call. Defining a
// role touches none of that: `verses.governance` is a separate column, is not
// `builder_config`, and is explicitly not guarded by the
// `verses_builder_config_freeze` trigger. A role edit should not invalidate
// every client's cached manifest. The admin/config route still accepts
// `governance.roles` and is now validated identically (see
// `normalizeIncomingGovernancePatch`), so neither path can write a bundle the
// other would refuse.
//
// EVERY REJECTION IS REPORTED, INDIVIDUALLY. `normalizeCustomRoles` is total and
// returns accepted and rejected separately with typed reason codes; a PUT that
// contains one bad role is refused WHOLE, with every rejection named, rather
// than silently storing the subset that parsed. An owner who is told "3 of your
// 4 roles were saved" and not which one is worse off than one who is told to fix
// it — Phase 1's rule that a rejection belongs at definition only pays off if
// the definition surface actually says what was wrong.

import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";
import * as verseModel from "../verseModel.js";
import {
  CUSTOM_ROLE_LIMIT,
  CUSTOM_ROLE_METADATA_KEY,
  GRANTABLE_CAPABILITIES,
  CAPABILITY_DESCRIPTORS,
  VERSE_CAPABILITY,
  authorize,
  denialMessage,
  normalizeCustomRoles,
  resolveVerseActor,
} from "../authority/verseAuthority.js";
import { mergeVerseGovernance, normalizeVerseGovernance } from "../verseGovernance.js";
import { recordOwnerAuditEvent, OWNER_AUDIT_ACTIONS } from "../controlPlane/ownerAuditService.js";

const router = express.Router();

export const VERSE_ROLES_PATH = "/:id/roles";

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

// The same actor shape every other Phase 1 consumer builds. Reading the roster
// is `verse.members.view` (owner or an active membership); changing a role
// DEFINITION is `verse.members.assign_role`, which is owner-exclusive because
// `set_role` is gated on `verses.owner_user_id` — the two must not diverge, or a
// mod could define a role they cannot assign.
async function resolveActor({ verseId, userId }) {
  if (!Number.isFinite(verseId) || verseId <= 0) return { ok: false, code: 400, error: "Invalid verse id" };
  const verse = await verseModel.fetchVerseById(verseId);
  if (!verse) return { ok: false, code: 404, error: "Verse not found" };
  const isOwner = Number(verse.owner_user_id) === Number(userId);
  const membership = isOwner ? null : await verseModel.fetchActiveMembership(verseId, userId);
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
      const access = await resolveActor({ verseId: Number(req.params.id), userId });
      if (!access.ok) return res.status(access.code).json({ error: access.error, traceId: tid });
      const decision = authorize(access.actor, capability);
      if (!decision.allowed) {
        return res.status(403).json({ error: denialMessage(decision), reason: decision.reason, traceId: tid });
      }
      return await handler({ req, res, tid, userId, verse: access.verse, actor: access.actor });
    } catch (error) {
      logger.error({ err: error, verseId: req.params?.id, where: "verseRolesRoutes" }, "Verse roles route failed");
      return res.status(500).json({ error: "Failed to read or change Verse roles", traceId: tid });
    }
  };
}

// The capability catalogue an authoring surface needs, carried as DATA so the
// client renders labels from the declaration rather than a second hardcoded
// list. Owner-exclusive capabilities are not offered at all — Phase 1 rejects
// them at definition, and offering one would be an affordance that always fails.
function grantableCatalogue() {
  return GRANTABLE_CAPABILITIES.map((key) => ({
    key,
    label: CAPABILITY_DESCRIPTORS[key].label,
    grantedByStanding: CAPABILITY_DESCRIPTORS[key].grantedByStanding === true,
    requiresActiveMembership: CAPABILITY_DESCRIPTORS[key].requiresActiveMembership === true,
  }));
}

router.get(
  VERSE_ROLES_PATH,
  requireAuth,
  rateLimit("v_roles_read", 60, 60),
  withActor(VERSE_CAPABILITY.MEMBERS_VIEW, async ({ res, tid, verse }) => {
    const verseId = Number(verse.verse_id);
    const roles = normalizeVerseGovernance(verse.governance).roles;
    // Holder counts come from the membership rows themselves, so an owner sees
    // who a role actually reaches before they edit or delete it. A role with no
    // holders is a different decision from one with eleven.
    let holders = {};
    try {
      holders = await verseModel.countCustomRoleHolders({ verseId, metadataKey: CUSTOM_ROLE_METADATA_KEY });
    } catch (error) {
      logger.warn({ err: error, verseId, where: "verseRolesRoutes.holders" }, "Role holder count unavailable");
      holders = null;
    }
    return res.json({
      roles: roles.map((role) => ({
        ...role,
        // `null` is "we could not count", NOT zero. Phase 4's three-state rule:
        // a renderer must be able to tell "no holders" from "unknown".
        holderCount: holders ? (holders[role.id] || 0) : null,
      })),
      limit: CUSTOM_ROLE_LIMIT,
      grantableCapabilities: grantableCatalogue(),
      traceId: tid,
    });
  }),
);

router.put(
  VERSE_ROLES_PATH,
  requireAuth,
  rateLimit("v_roles_write", 60, 20),
  withActor(VERSE_CAPABILITY.MEMBERS_ASSIGN_ROLE, async ({ req, res, tid, userId, verse }) => {
    const verseId = Number(verse.verse_id);
    const incoming = req.body?.roles;
    if (!Array.isArray(incoming)) {
      return res.status(400).json({ error: "roles must be an array", traceId: tid });
    }

    const normalized = normalizeCustomRoles(incoming);
    if (normalized.rejected.length > 0) {
      return res.status(400).json({
        error: "One or more roles cannot be defined in this Verse",
        rejectedRoles: normalized.rejected,
        traceId: tid,
      });
    }

    const before = normalizeVerseGovernance(verse.governance).roles;
    const nextRoles = normalized.roles.map((role) => ({
      id: role.id,
      label: role.label,
      capabilities: [...role.capabilities],
    }));
    const nextGovernance = mergeVerseGovernance(verse.governance, { roles: nextRoles });

    let updated;
    try {
      updated = await verseModel.patchVerseAdminConfig(verseId, { governance: nextGovernance });
    } catch (error) {
      logger.error({ err: error, verseId, where: "verseRolesRoutes.write" }, "Role definition write failed");
      return res.status(500).json({ error: "Roles could not be saved", traceId: tid });
    }

    // A role that DISAPPEARED still has holders, and their grade collapses to
    // `guest` the moment the definition is gone (Phase 1 §F2). Their STANDING is
    // untouched, so their membership-derived reads survive — but the owner is
    // told, by name, which roles left, because "who did this affect" is the
    // question a deletion raises and the audit row is where it is answered.
    const removedIds = before
      .map((role) => role.id)
      .filter((id) => !nextRoles.some((role) => role.id === id));

    try {
      await recordOwnerAuditEvent({
        verseId,
        actorUserId: userId,
        actionType: OWNER_AUDIT_ACTIONS.GOVERNANCE_CHANGED,
        targetType: "verse_roles",
        targetId: String(verseId),
        summary: `Owner set ${nextRoles.length} custom role${nextRoles.length === 1 ? "" : "s"}`,
        beforeState: { roles: before },
        afterState: { roles: nextRoles },
        metadata: { removed_role_ids: removedIds },
        traceId: tid,
      });
    } catch (error) {
      logger.warn({ err: error, verseId, where: "verseRolesRoutes.audit" }, "Role audit write failed");
    }

    return res.json({
      roles: normalizeVerseGovernance(updated?.governance ?? nextGovernance).roles,
      removedRoleIds: removedIds,
      limit: CUSTOM_ROLE_LIMIT,
      grantableCapabilities: grantableCatalogue(),
      traceId: tid,
    });
  }),
);

export default router;
