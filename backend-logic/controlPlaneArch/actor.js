// RORA CONTROL PLANE — Phase 2, Core I. THE ACTOR MODEL.
//
// "Who is asking?" — expressed so that later phases can add non-human origins
// without any of them inheriting a human tier.
//
// Phase 1 established three DURABLE audit actor kinds and a live CHECK that
// enforces their shapes:
//
//     privileged_account   account id + tier, both present
//     unauthenticated      both absent
//     system               both absent
//
// That constraint is Phase 1 evidence and this phase does not touch it. What
// Phase 2 adds is a CONTROL-PLANE actor vocabulary that is strictly richer than
// the durable one, plus an explicit, lossless projection between them
// (`toAuditActor`). The richer kind survives into evidence in a dedicated
// `control_plane_actor` column rather than by widening a security CHECK for
// writers that do not exist yet.
//
// ─── THE RULE THE WHOLE FILE IS FOR ─────────────────────────────────────────
//
//     A tier belongs to a human. Nothing else may carry one.
//
// `normalizeActor` REFUSES to build a non-human actor holding a tier. That is
// how §14.1 — "an AI recommendation must not silently become actor = root" —
// becomes unrepresentable rather than merely forbidden. An observer cannot be
// given `tier: "root"` by a bug, a merge, or a helpful default, because the
// constructor throws.
//
// ─── AND WHY `observer` / `automation` / `verse_owner_delegate` EXIST NOW ────
//
// They hold ZERO capability grants in Phase 2. They are declared so that:
//   · Phase 3's resident observer has a real identity to authenticate as
//     instead of borrowing a human's (§18: "do not give it Root credentials");
//   · Phase 5's automation runner is a THIRD identity, separate from the
//     observer that recommended and the human that approved (§14.1);
//   · Phase 4's owner-granted support access has an actor to attach to.
//
// Declaring them costs nothing and prevents the alternative, which is a later
// phase discovering the actor model only knows about humans and reaching for
// the nearest human credential.

import { SCOPE_TYPE } from "./scope.js";

/** Every origin the control plane can attribute an operation, observation or recommendation to. */
export const ACTOR_KIND = Object.freeze({
  /** A human operator holding a privileged portal session. The ONLY kind that may carry a tier. */
  PRIVILEGED_ACCOUNT: "privileged_account",
  /** A pre-authentication security event. Has no identity by definition. */
  UNAUTHENTICATED: "unauthenticated",
  /** An in-process scheduled/system process of this backend. */
  SYSTEM: "system",
  /** PHASE 3 (declared, unimplemented): the resident infrastructure observer. Read-only forever. */
  OBSERVER: "observer",
  /** PHASE 5 (declared, unimplemented): an automation runner executing a human-approved policy. */
  AUTOMATION: "automation",
  /** PHASE 4 (declared, unimplemented): a platform actor acting under an explicit Verse-owner grant. */
  VERSE_OWNER_DELEGATE: "verse_owner_delegate",
});

const ACTOR_KINDS = new Set(Object.values(ACTOR_KIND));

/** The three kinds `privilege_audit_log.actor_kind` may hold today. Phase 1's live CHECK. */
export const DURABLE_AUDIT_ACTOR_KIND = Object.freeze({
  PRIVILEGED_ACCOUNT: "privileged_account",
  UNAUTHENTICATED: "unauthenticated",
  SYSTEM: "system",
});

/**
 * Actor kinds that exist in the vocabulary but hold no grant anywhere in Phase 2.
 *
 * The capability registry cross-checks this set: a capability that lists one of
 * these in `allowedActorKinds` must also declare the phase that implements it,
 * so nothing becomes reachable by accident before its phase lands.
 */
export const UNIMPLEMENTED_ACTOR_KINDS = Object.freeze(new Set([
  // EMPTY AS OF PHASE 5, and that is the end of the road rather than a gap.
  //
  // Phase 2 declared six actor kinds and granted three of them nothing. Phase 4
  // implemented `verse_owner_delegate` behind an owner grant; Phase 5
  // implements `automation` behind a policy. Both became reachable by adding
  // the authority they always required, never by relaxing what they may do —
  // a delegate still holds no tier and automation still holds no intent.
  //
  // The set stays exported because its CONSUMER is a registry validation: a
  // capability naming an unimplemented actor kind must declare the phase that
  // implements it. An empty set means every declared kind now has a real
  // authority path, and a future seventh kind gets the same treatment.
]));

/** Only a human operator may hold one of these. */
export const HUMAN_TIERS = Object.freeze(["mod", "admin", "root"]);

export class ActorError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ActorError";
    this.code = code;
    this.status = 400;
  }
}

/**
 * Build a control-plane actor. Every field is validated against its kind.
 *
 * @param {object} input
 * @param {string} input.kind         one of ACTOR_KIND
 * @param {string|null} input.id      stable identity within the kind
 * @param {string|null} input.tier    ONLY legal for privileged_account
 * @param {string|null} input.sessionId
 * @param {string|null} input.label   human-readable, never authoritative
 */
export function makeActor({ kind, id = null, tier = null, sessionId = null, label = null } = {}) {
  if (!ACTOR_KINDS.has(kind)) {
    throw new ActorError("actor_kind_unknown", `Unknown actor kind: ${kind}`);
  }

  if (kind === ACTOR_KIND.PRIVILEGED_ACCOUNT) {
    if (!id) throw new ActorError("actor_id_required", "A privileged account actor requires an account id.");
    if (!HUMAN_TIERS.includes(tier)) {
      throw new ActorError("actor_tier_required", "A privileged account actor requires a mod/admin/root tier.");
    }
    return Object.freeze({ kind, id: String(id), tier, sessionId: sessionId ? String(sessionId) : null, label: label || null });
  }

  // ── The invariant. A non-human actor may never carry a tier. ──────────────
  if (tier !== null && tier !== undefined) {
    throw new ActorError("actor_tier_forbidden", `Actor kind ${kind} cannot carry a human tier.`);
  }

  if (kind === ACTOR_KIND.UNAUTHENTICATED) {
    if (id) throw new ActorError("actor_id_forbidden", "An unauthenticated actor has no identity.");
    return Object.freeze({ kind, id: null, tier: null, sessionId: null, label: label || null });
  }

  if (!id) throw new ActorError("actor_id_required", `Actor kind ${kind} requires a stable identity.`);
  return Object.freeze({ kind, id: String(id), tier: null, sessionId: sessionId ? String(sessionId) : null, label: label || null });
}

/** The actor for a privileged portal request. The only constructor the current routers use. */
export function actorFromPrivilegedRequest(req) {
  const account = req?.privilegedActor;
  if (!account?.id) throw new ActorError("actor_missing", "No privileged actor on request.");
  return makeActor({
    kind: ACTOR_KIND.PRIVILEGED_ACCOUNT,
    id: account.id,
    tier: account.tier,
    sessionId: req?.privilegedSession?.id || null,
    label: account.username || null,
  });
}

/** A named in-process system identity, e.g. the interpretation scheduler. */
export function systemActor(id, label = null) {
  return makeActor({ kind: ACTOR_KIND.SYSTEM, id, label });
}

/** The pre-authentication actor. Phase 1 already writes this shape on failed logins. */
export function unauthenticatedActor(label = null) {
  return makeActor({ kind: ACTOR_KIND.UNAUTHENTICATED, label });
}

/** PHASE 3: the resident observer's identity. See observerContract.js for what it may do. */
export function observerActor(id, label = null) {
  return makeActor({ kind: ACTOR_KIND.OBSERVER, id, label });
}

/**
 * PHASE 5: the Automation Actor.
 *
 * Note what it does NOT take: a tier (`makeActor` throws), a session, an owner
 * grant, or a human to act on behalf of. It takes the POLICY that authorizes
 * it, and the policy is the whole of its authority — which is why `policyId`
 * is required rather than optional. An automation actor with no policy is not
 * a less-authorized actor; it is a contradiction, and this constructor refuses
 * to build one.
 *
 * `verse_owner_delegate` carries `onBehalfOf` because a human is really there.
 * This one carries `policyId` and `policyVersion` because a DECISION is really
 * there, and the evidence must be able to name the exact policy text that was
 * evaluated rather than whatever the row says a week later (§73).
 */
export function automationActor({ id, policyId, policyVersion = null, label = null }) {
  if (!policyId) {
    throw new ActorError("automation_requires_policy",
      "An automation actor is authorized by a policy. Without one there is nothing to be.");
  }
  const actor = makeActor({ kind: ACTOR_KIND.AUTOMATION, id, label });
  return Object.freeze({
    ...actor,
    policyId: String(policyId),
    policyVersion: policyVersion == null ? null : Number(policyVersion),
  });
}

export function isAutomation(actor) {
  return actor?.kind === ACTOR_KIND.AUTOMATION;
}

/**
 * PHASE 4 — THE DELEGATE. A human operator acting under a Verse owner's grant.
 *
 * §30 forbids impersonation: "the operator is still the operator". §21 requires
 * that "the delegate identity should describe AUTHORITY ORIGIN, not hide the
 * human actor". Those two pull in opposite directions unless the actor carries
 * both, so it does:
 *
 *     kind        verse_owner_delegate   ← where the authority came from
 *     id          the human's privileged account id  ← who is doing it
 *     tier        null                   ← the tier is NOT what authorizes this
 *     onBehalfOf  the full human actor   ← attribution, preserved intact
 *     grantId     the owner's grant      ← which authorization
 *
 * The `tier: null` is the load-bearing part and it is enforced, not chosen:
 * `makeActor` throws for a tiered non-human kind. A Root operator holding a
 * grant reaches the Verse through the GRANT, and if the grant expires they
 * reach nothing — their tier cannot substitute, because at this point in the
 * call stack their tier no longer exists.
 *
 * Evidence can answer all six of §21's questions from one object: who (`id` /
 * `onBehalfOf`), under which grant (`grantId`), why (`purpose`), against which
 * Verse (`verseId`), under which capabilities (the delegation), and when it
 * expires (the delegation).
 */
export function delegateActor({ humanActor, delegation }) {
  if (!isHuman(humanActor)) {
    throw new ActorError("delegate_requires_human", "A support delegate must act on behalf of a privileged operator.");
  }
  if (!delegation?.grantId) {
    throw new ActorError("delegate_requires_grant", "A support delegate requires an owner grant.");
  }
  // The grant names ONE operator. A delegate actor built for anybody else is a
  // grant being reused, which is the failure this check exists to prevent.
  if (String(delegation.delegateAccountId) !== String(humanActor.id)) {
    throw new ActorError("delegate_grant_mismatch", "This grant was not issued to this operator.");
  }
  const actor = makeActor({
    kind: ACTOR_KIND.VERSE_OWNER_DELEGATE,
    id: humanActor.id,
    sessionId: humanActor.sessionId,
    label: humanActor.label,
  });
  return Object.freeze({
    ...actor,
    grantId: String(delegation.grantId),
    verseId: String(delegation.verseId),
    onBehalfOf: humanActor,
  });
}

/** The human behind an actor: itself if human, the principal if a delegate. */
export function humanBehind(actor) {
  if (isHuman(actor)) return actor;
  if (actor?.kind === ACTOR_KIND.VERSE_OWNER_DELEGATE && actor.onBehalfOf) return actor.onBehalfOf;
  return null;
}

export function isHuman(actor) {
  return actor?.kind === ACTOR_KIND.PRIVILEGED_ACCOUNT;
}

/**
 * The scope that names this actor as a RESOURCE.
 *
 * Used when an operation targets an operator — "revoke this account's
 * sessions" — so the target is expressed in the same vocabulary as every other
 * scope rather than as a bare id in a payload.
 */
export function actorScope(actor) {
  if (actor?.kind === ACTOR_KIND.PRIVILEGED_ACCOUNT) {
    return { type: SCOPE_TYPE.PRIVILEGED_ACCOUNT, id: String(actor.id), plane: "platform" };
  }
  return null;
}

/**
 * Project a control-plane actor onto the DURABLE audit shape.
 *
 * Returns BOTH halves:
 *   `audit`            — exactly what `privilege_audit_log` accepts today;
 *   `controlPlaneActor` — the precise identity, or null when the durable kind
 *                         already says everything there is to say.
 *
 * The lossy step is named rather than hidden: `observer`, `automation` and
 * `verse_owner_delegate` all land on the durable `system` kind because that is
 * what the live CHECK admits, and the precise kind survives in the sidecar
 * column. A reader that only knows Phase 1's vocabulary still reads a truthful
 * row; a reader that knows Phase 2's reads the exact one.
 */
export function toAuditActor(actor) {
  if (!actor || !ACTOR_KINDS.has(actor.kind)) {
    throw new ActorError("actor_kind_unknown", "Cannot project an unknown actor onto audit evidence.");
  }

  if (actor.kind === ACTOR_KIND.PRIVILEGED_ACCOUNT) {
    return {
      audit: {
        actorKind: DURABLE_AUDIT_ACTOR_KIND.PRIVILEGED_ACCOUNT,
        actorAccountId: actor.id,
        actorTier: actor.tier,
      },
      controlPlaneActor: null,
    };
  }

  if (actor.kind === ACTOR_KIND.UNAUTHENTICATED) {
    return {
      audit: {
        actorKind: DURABLE_AUDIT_ACTOR_KIND.UNAUTHENTICATED,
        actorAccountId: null,
        actorTier: null,
      },
      controlPlaneActor: null,
    };
  }

  // PHASE 4 — a DELEGATE is a human, and must stay attributable as one.
  //
  // Projecting it onto the durable `system` kind, as the observer is projected,
  // would erase the operator from `privilege_audit_log.actor_account_id` — the
  // exact opposite of §30 and §66. So the audit row records the HUMAN, and the
  // sidecar records that they were acting under an owner grant rather than
  // under their tier.
  if (actor.kind === ACTOR_KIND.VERSE_OWNER_DELEGATE) {
    const human = actor.onBehalfOf;
    if (!human?.id || !human?.tier) {
      throw new ActorError("delegate_missing_principal", "A delegate must carry the operator it acts for.");
    }
    return {
      audit: {
        actorKind: DURABLE_AUDIT_ACTOR_KIND.PRIVILEGED_ACCOUNT,
        actorAccountId: human.id,
        actorTier: human.tier,
      },
      controlPlaneActor: {
        kind: actor.kind,
        id: actor.id,
        label: actor.label || null,
        grantId: actor.grantId || null,
        verseId: actor.verseId || null,
        authoritySource: "verse_owner_grant",
        projectionReason: "The operator remains the audit actor; the owner grant is the authority source, not the tier.",
      },
    };
  }

  // PHASE 5 — AUTOMATION. Projected onto `system`, and NEVER onto a human.
  //
  // §73: "Do not attribute an automated action to Root." The durable audit
  // vocabulary has three kinds and `automation` is not among them, so the row
  // lands on `system` — the honest choice, because a system process is what
  // this is. What it must never do is borrow the account id of whoever enabled
  // the policy: that human authorized a CLASS of action, not this instance of
  // it, and the sidecar records the policy rather than a person.
  if (actor.kind === ACTOR_KIND.AUTOMATION) {
    return {
      audit: {
        actorKind: DURABLE_AUDIT_ACTOR_KIND.SYSTEM,
        actorAccountId: null,
        actorTier: null,
      },
      controlPlaneActor: {
        kind: actor.kind,
        id: actor.id,
        label: actor.label || null,
        policyId: actor.policyId || null,
        policyVersion: actor.policyVersion ?? null,
        authoritySource: "automation_policy",
        projectedOnto: DURABLE_AUDIT_ACTOR_KIND.SYSTEM,
        projectionReason: "An automated action is attributed to the policy that authorized it, never to the operator who enabled that policy.",
      },
    };
  }

  return {
    audit: {
      actorKind: DURABLE_AUDIT_ACTOR_KIND.SYSTEM,
      actorAccountId: null,
      actorTier: null,
    },
    controlPlaneActor: {
      kind: actor.kind,
      id: actor.id,
      label: actor.label || null,
      // Stated in the row itself so nobody has to infer why a `system` row is
      // really an observer row.
      projectedOnto: DURABLE_AUDIT_ACTOR_KIND.SYSTEM,
      projectionReason: "privilege_audit_log.actor_kind admits three kinds; the precise kind is recorded here.",
    },
  };
}

/**
 * THE THREE IDENTITIES OF ONE FUTURE ACTION, kept separate on purpose (§14.1).
 *
 * observer   → recommended it
 * approver   → the human who authorized it
 * executor   → the identity that ran it
 *
 * Phase 2 fills only `executor` (always a human) and refuses to let one field
 * stand in for another: `assertAttribution` throws if a caller tries to reuse
 * the same identity for `observer` and `approver`, because a recommendation
 * approving itself is exactly the collapse the separation exists to prevent.
 */
export function makeAttribution({ observer = null, approver = null, executor = null } = {}) {
  if (approver && !isHuman(approver)) {
    throw new ActorError("approver_must_be_human", "Approval attribution requires a human operator.");
  }
  if (observer && approver && observer.kind === approver.kind && String(observer.id) === String(approver.id)) {
    throw new ActorError("attribution_collapsed", "The recommending and approving identities must differ.");
  }
  return Object.freeze({
    observer: observer || null,
    approver: approver || null,
    executor: executor || null,
  });
}
