// VERSE RESOURCES — R1 Permission Evaluator (backend, PURE)
// Owner: the single, shared evaluator for who may view/manage/create/attach/
// detach a verse resource, and how a link's `access_restriction` NARROWS
// effective access. No DB, no IO — every helper is a pure function so it can
// be unit-tested directly (brief §6.2, R0 risk §2 "permission evaluator
// complexity").
//
// Core invariants:
//   * owner / mod manage (Phase 1 — resolved through the shared authority, not
//     a local role array); members view permitted; visitors view public
//     permitted (only when verse access allows).
//   * access_restriction may ONLY narrow, never widen. A `members` resource
//     linked into a `public` channel stays members-only.
//   * removed (moderation) and deleted resources are hidden from normal
//     viewers; archived is hidden from default lists (manager-only).

import {
  BUILT_IN_ROLE_BUNDLES,
  readCustomRoleId,
  VERSE_CAPABILITY,
  VERSE_ROLE_KEYS,
  can,
  resolveVerseActor,
} from "../authority/verseAuthority.js";

// COMMAND PANEL V2 — Phase 1. Manager roles are no longer a local array.
//
// This list used to be six spellings wide and it disagreed with the client's
// nine, which is how 35 resource rows came to be emitted ENABLED for `co-host`,
// `host` and `steward` and then refused here with a 403. It also carried
// `cohost`, `co_host` and `admin`, none of which any code path in this
// repository can WRITE to `verse_memberships.role` — `set_role` accepts
// `member` and `mod` only, creation writes `owner`, and the identity RPC's role
// regex rejects a hyphen outright — and none of which appears on a live row.
//
// The accepted set is now derived from the shared authority: exactly the roles
// whose bundle carries `verse.resources.manage`. The export is kept because
// four contracts and two services read it.
export const RESOURCE_MANAGER_ROLES = Object.freeze(
  VERSE_ROLE_KEYS.filter((role) => BUILT_IN_ROLE_BUNDLES[role].includes(VERSE_CAPABILITY.RESOURCES_MANAGE)),
);

function lower(value) {
  return String(value == null ? "" : value).trim().toLowerCase();
}

// Visibility ordered by restrictiveness. Higher rank = more restrictive.
// Narrowing = taking the MORE restrictive (higher-rank) of two levels.
const VISIBILITY_RANK = Object.freeze({ public: 0, members: 1, owner_only: 2 });

function visibilityRank(value) {
  const v = lower(value);
  return Object.prototype.hasOwnProperty.call(VISIBILITY_RANK, v) ? VISIBILITY_RANK[v] : VISIBILITY_RANK.members;
}

// ─── Context normalization ──────────────────────────────────────────────────
// A viewer context is the resolved membership + verse-access posture. The
// service builds it from the verse row + active membership; tests build it
// inline.
export function normalizeContext(context = {}) {
  const membership = context.membership || null;
  const active = membership ? lower(membership.status) === "active" : false;
  const role = lower(context.role ?? membership?.role ?? "");
  const subaccountId = context.subaccountId ?? membership?.subaccount_id ?? membership?.subaccountId ?? null;
  const isMember = context.isMember != null ? !!context.isMember : (!!membership && active);
  // One lookup, the same one the client asks. `verse.resources.manage` declares
  // `requiresActiveMembership`, so the ACTIVE-membership requirement this
  // evaluator has always had is now part of the shared answer rather than a
  // local `active &&` the client had no way to see.
  const actor = resolveVerseActor({
    viewerUserId: context.userId ?? membership?.user_id ?? null,
    ownerUserId: context.ownerUserId ?? null,
    membershipRole: role || null,
    membershipStatus: membership ? (membership.status ?? null) : (role ? "active" : null),
    // PHASE 6 — a custom role rides on the membership row's metadata, and the
    // Verse's role definitions come from the caller (the service already holds
    // the verse row). Without both, a custom role carrying
    // `verse.resources.manage` would render enabled in the panel and be refused
    // here, which is the divergence Phase 1 closed for built-in roles.
    customRoleId: context.customRoleId !== undefined
      ? context.customRoleId
      : (membership ? readCustomRoleId(membership) : null),
    customRoles: context.customRoles ?? null,
  });
  const isManager = active && can(actor, VERSE_CAPABILITY.RESOURCES_MANAGE);
  // Visitors only ever see public resources, and only when the verse itself
  // permits non-member access. Members always have verse access.
  const verseAccessAllows = isMember ? true : !!context.verseAccessAllows;
  return {
    membership,
    role,
    subaccountId,
    userId: context.userId ?? membership?.user_id ?? null,
    isMember,
    isManager,
    verseAccessAllows,
    // VERSE-B6S2: the role inputs travel with the result, so normalizing an
    // already-normalized context (every write gate below does) gives the same
    // answer. Without them a custom role was a manager in the viewer
    // projection and refused by create/update/archive/delete/attach.
    ownerUserId: context.ownerUserId ?? null,
    customRoleId: context.customRoleId !== undefined ? context.customRoleId : (membership ? readCustomRoleId(membership) : null),
    customRoles: context.customRoles ?? null,
  };
}

// ─── Role gates ─────────────────────────────────────────────────────────────

export function canManageResource(context /*, resource */) {
  return normalizeContext(context).isManager;
}

export function canCreateResource(context) {
  return normalizeContext(context).isManager;
}

export function canAttachResource(context /*, scope */) {
  // Member-created/attached resources are deferred in v1 — managers only.
  return normalizeContext(context).isManager;
}

export function canDetachResource(context /*, resource, link */) {
  return normalizeContext(context).isManager;
}

// ─── Effective access (narrow-only) ─────────────────────────────────────────
// Resolves the effective visibility of a resource AS SEEN THROUGH an optional
// link. access_restriction (null | owner_only | members) can only narrow the
// resource's own visibility, never widen it.
export function computeEffectiveAccess(context, resource, link = null) {
  const ctx = normalizeContext(context);
  if (!resource) {
    return { effectiveVisibility: "owner_only", canView: false, reason: "NO_RESOURCE", isManager: ctx.isManager };
  }

  const resourceVisibility = lower(resource.visibility) || "members";
  let effectiveRank = visibilityRank(resourceVisibility);

  // Narrow-only: a non-null access_restriction can only raise (or hold) the
  // restrictiveness floor. It can never make a resource MORE open.
  const restriction = link && link.access_restriction != null ? lower(link.access_restriction) : null;
  if (restriction === "owner_only" || restriction === "members") {
    effectiveRank = Math.max(effectiveRank, visibilityRank(restriction));
  }

  const effectiveVisibility =
    effectiveRank >= VISIBILITY_RANK.owner_only ? "owner_only"
      : effectiveRank >= VISIBILITY_RANK.members ? "members"
        : "public";

  // Lifecycle / moderation gates first — these hide a resource regardless of
  // visibility for non-managers.
  const status = lower(resource.status) || "active";
  const moderationStatus = lower(resource.moderation_status) || "clean";

  // Media safety (contract §0): a file whose media admission has not been
  // released (stored `removed` with a pending marker; resourceMediaAdmission.js)
  // is visible to its uploader only. Managers are recipients too — a Verse
  // moderator does not see a member's upload before it is screened.
  const pendingMarker = resource.metadata && typeof resource.metadata === "object" ? resource.metadata.mediaAdmission : null;
  if (moderationStatus === "removed" && pendingMarker && typeof pendingMarker === "object"
      && ["pending", "withdrawn_by_verse"].includes(pendingMarker.state)) {
    const uploader = ctx.userId != null && Number(resource.created_by_user_id) === Number(ctx.userId);
    return { effectiveVisibility, canView: uploader, reason: uploader ? "UPLOADER_PENDING" : "MODERATION_PENDING", isManager: ctx.isManager };
  }

  if (!ctx.isManager) {
    if (status === "deleted" || status === "archived") {
      return { effectiveVisibility, canView: false, reason: `STATUS_${status.toUpperCase()}`, isManager: false };
    }
    if (moderationStatus === "removed") {
      return { effectiveVisibility, canView: false, reason: "MODERATION_REMOVED", isManager: false };
    }
  } else if (status === "deleted") {
    // Managers may still fetch a soft-deleted resource (detail/audit), but it
    // never appears in default lists (see applyResourceVisibilityFilter).
    return { effectiveVisibility, canView: true, reason: "MANAGER_DELETED", isManager: true };
  }

  if (ctx.isManager) {
    return { effectiveVisibility, canView: true, reason: "MANAGER", isManager: true };
  }

  // Non-manager visibility evaluation against the EFFECTIVE level.
  if (effectiveVisibility === "owner_only") {
    return { effectiveVisibility, canView: false, reason: "OWNER_ONLY", isManager: false };
  }
  if (effectiveVisibility === "members") {
    return { effectiveVisibility, canView: ctx.isMember, reason: ctx.isMember ? "MEMBER" : "NOT_A_MEMBER", isManager: false };
  }
  // public
  return {
    effectiveVisibility,
    canView: ctx.verseAccessAllows,
    reason: ctx.verseAccessAllows ? "PUBLIC" : "VERSE_ACCESS_DENIED",
    isManager: false,
  };
}

export function canViewResource(context, resource, link = null) {
  return computeEffectiveAccess(context, resource, link).canView === true;
}

// ─── List filter ────────────────────────────────────────────────────────────
// Translates a viewer context (+ requested filters) into a normalized read
// spec the model turns into query constraints. Managers may opt into archived;
// nobody sees deleted or moderation-removed rows in default lists in R1.
export function applyResourceVisibilityFilter(context, filter = {}) {
  const ctx = normalizeContext(context);

  let allowedVisibilities;
  if (ctx.isManager) {
    allowedVisibilities = ["owner_only", "members", "public"];
  } else if (ctx.isMember) {
    allowedVisibilities = ["members", "public"];
  } else if (ctx.verseAccessAllows) {
    allowedVisibilities = ["public"];
  } else {
    allowedVisibilities = [];
  }

  const includeArchived = ctx.isManager && filter.includeArchived === true;

  return {
    managerView: ctx.isManager,
    allowedVisibilities,
    includeArchived,
    includeDeleted: false,
    includeRemoved: false,
    // When a manager explicitly asks for archived, widen status; otherwise
    // default lists show only active.
    statuses: includeArchived ? ["active", "archived"] : ["active"],
  };
}
