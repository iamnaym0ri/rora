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
  // VERSE-B6S2: with metadata, so the reader's own custom role resolves.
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

    // VERSE-B6S2 (LG-ALL-members-04/05; iMac SR-D55-01/02): a role's id is its
    // identity; its label and capabilities are editable. An "id edit" is a
    // removal plus a creation and is treated as both. The change runs in ONE
    // database transaction (apply_verse_custom_roles_v1): holders are counted
    // there (no response cap), an unconfirmed removal of a held role is
    // ROLE_IN_USE, a new id that members still carry is ROLE_ID_HAS_HOLDERS, and
    // a confirmed removal clears only the `custom_role` key of each holder's
    // CURRENT row, so a concurrent timeout survives. The membership write refuses
    // a stale assignment of a removed id (SQLSTATE RL001).
    const confirmRaw = req.body?.removeRoleIds;
    if (confirmRaw !== undefined && (!Array.isArray(confirmRaw) || confirmRaw.length > CUSTOM_ROLE_LIMIT
      || confirmRaw.some((id) => typeof id !== "string"))) {
      return res.status(400).json({ error: "removeRoleIds must be a list of role ids", code: "REMOVE_ROLE_IDS_INVALID", traceId: tid });
    }
    const confirmed = [...new Set((confirmRaw || []).map((id) => id.trim().toLowerCase()).filter(Boolean))];

    let applied;
    try {
      applied = await verseModel.applyVerseCustomRoles({ verseId, actorUserId: userId, roles: nextRoles, removeRoleIds: confirmed });
    } catch (error) {
      if (error?.code === "42501") return res.status(403).json({ error: "Only the owner changes role definitions", traceId: tid });
      if (error?.code === "P0002") return res.status(404).json({ error: "Verse not found", traceId: tid });
      if (error?.code === "22023") return res.status(400).json({ error: "One or more roles cannot be defined in this Verse", code: "ROLES_INVALID", traceId: tid });
      if (!verseModel.isMissingDatabaseFunction(error)) {
        logger.error({ err: error, verseId, where: "verseRolesRoutes.apply" }, "Role definition change failed");
        return res.status(500).json({ error: "Roles could not be saved", traceId: tid });
      }
      // The database function isn't installed yet (an API deployed before the
      // release migration). The fallback reads every holder (paged to the end)
      // and clears each from its CURRENT row, but it can't be one transaction.
      applied = await applyCustomRolesWithoutFunction({ verseId, userId, before, nextRoles, confirmed, verse });
      if (applied.httpStatus) return res.status(applied.httpStatus).json({ ...applied.body, traceId: tid });
    }
    if (applied?.ok === false) {
      const status = applied.code === "REMOVE_ROLE_ID_NOT_REMOVED" ? 400 : 409;
      const error = applied.code === "ROLE_IN_USE"
        ? "Members hold this role. Confirm removing it; they stay in the Verse as members."
        : applied.code === "ROLE_ID_HAS_HOLDERS"
          ? "Members still carry this role id from a removed role. Choose another id."
          : "removeRoleIds names a role this change keeps";
      return res.status(status).json({ error, code: applied.code, ...(applied.roles ? { roles: applied.roles } : {}),
        ...(applied.roleIds ? { roleIds: applied.roleIds } : {}), traceId: tid });
    }

    const removedIds = Array.isArray(applied.removedRoleIds) ? applied.removedRoleIds : [];
    const cleared = applied.clearedHolders && typeof applied.clearedHolders === "object" ? applied.clearedHolders : {};
    const notCleared = applied.unclearedHolders && typeof applied.unclearedHolders === "object" ? applied.unclearedHolders : {};
    const partial = Object.keys(notCleared).length > 0;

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
        metadata: { removed_role_ids: removedIds, cleared_holders: cleared, uncleared_holders: notCleared },
        traceId: tid,
      });
    } catch (error) {
      logger.warn({ err: error, verseId, where: "verseRolesRoutes.audit" }, "Role audit write failed");
    }

    return res.json({
      roles: normalizeVerseGovernance({ roles: applied.roles ?? nextRoles }).roles,
      removedRoleIds: removedIds,
      clearedHolders: cleared,
      // C6-S2-RS: `partially_applied` when a holder kept a removed id.
      outcome: partial
        ? { state: "partially_applied", applied: ["roles_saved"], notApplied: ["removed_role_cleared_from_holders"], reason: "HOLDER_CLEAR_FAILED", uncleared: notCleared }
        : { state: "completed", applied: removedIds.length ? ["roles_saved", "removed_role_cleared_from_holders"] : ["roles_saved"], notApplied: [] },
      limit: CUSTOM_ROLE_LIMIT,
      grantableCapabilities: grantableCatalogue(),
      traceId: tid,
    });
  }),
);

// The pre-migration path (apply_verse_custom_roles_v1 absent). It keeps the
// same answers: every holder is read, paged to the end (an incomplete read
// refuses with 503 rather than guessing), and each holder of a removed role is
// cleared from its CURRENT row, only if it still carries that id; a clear the
// database didn't acknowledge is reported as not cleared.
async function applyCustomRolesWithoutFunction({ verseId, userId, before, nextRoles, confirmed, verse }) {
  const removedIds = before.map((role) => role.id).filter((id) => !nextRoles.some((role) => role.id === id));
  const createdIds = nextRoles.map((role) => role.id).filter((id) => !before.some((role) => role.id === id));
  const notRemoved = confirmed.filter((id) => !removedIds.includes(id));
  if (notRemoved.length) return { ok: false, code: "REMOVE_ROLE_ID_NOT_REMOVED", roleIds: notRemoved };
  let holderRows = [];
  if (removedIds.length || createdIds.length) {
    try {
      holderRows = await verseModel.listCustomRoleHolderRows({ verseId, metadataKey: CUSTOM_ROLE_METADATA_KEY });
    } catch (error) {
      logger.warn({ err: error, verseId, where: "verseRolesRoutes.holderRows" }, "Role holders unreadable; refusing a change that depends on them");
      return { httpStatus: 503, body: { error: "Roles can't be changed right now. Try again in a moment.", code: "ROLE_HOLDERS_UNAVAILABLE" } };
    }
  }
  const activeHolders = (id) => holderRows.filter((row) => row.customRoleId === id && row.status === "active").length;
  const anyHolders = (id) => holderRows.filter((row) => row.customRoleId === id).length;
  const unconfirmed = removedIds.filter((id) => activeHolders(id) > 0 && !confirmed.includes(id))
    .map((id) => ({ id, label: before.find((role) => role.id === id)?.label || id, holderCount: activeHolders(id) }));
  if (unconfirmed.length) return { ok: false, code: "ROLE_IN_USE", roles: unconfirmed };
  const retired = createdIds.filter((id) => anyHolders(id) > 0).map((id) => ({ id, holderCount: anyHolders(id) }));
  if (retired.length) return { ok: false, code: "ROLE_ID_HAS_HOLDERS", roles: retired };

  try {
    await verseModel.patchVerseAdminConfig(verseId, { governance: mergeVerseGovernance(verse.governance, { roles: nextRoles }) });
  } catch (error) {
    logger.error({ err: error, verseId, where: "verseRolesRoutes.write" }, "Role definition write failed");
    return { httpStatus: 500, body: { error: "Roles could not be saved" } };
  }
  const cleared = {};
  const notCleared = {};
  for (const row of holderRows.filter((entry) => removedIds.includes(entry.customRoleId))) {
    try {
      const result = await verseModel.clearCustomRoleFromMembership({ membershipId: row.id, roleId: row.customRoleId, actorUserId: userId });
      if (result === "cleared") cleared[row.customRoleId] = (cleared[row.customRoleId] || 0) + 1;
      else if (result !== "not_holder") notCleared[row.customRoleId] = (notCleared[row.customRoleId] || 0) + 1;
    } catch (error) {
      logger.warn({ err: error, verseId, where: "verseRolesRoutes.clearHolder" }, "Removed role could not be cleared from a holder");
      notCleared[row.customRoleId] = (notCleared[row.customRoleId] || 0) + 1;
    }
  }
  return { ok: true, roles: nextRoles, removedRoleIds: removedIds, clearedHolders: cleared, unclearedHolders: notCleared };
}

export default router;
