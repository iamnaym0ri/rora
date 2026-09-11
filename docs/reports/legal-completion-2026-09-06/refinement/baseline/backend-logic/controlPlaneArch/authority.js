// RORA CONTROL PLANE — Phase 2. AUTHORITY RESOLUTION.
//
// One function decides whether an actor may exercise a capability over a scope,
// and it is a CONJUNCTION over four independent axes. Any axis may deny; the
// denial always names which one.
//
//     actor kind      →  is this the kind of thing that may ever do this?
//     grant source    →  does this actor hold authority of a satisfying kind?
//     tier            →  (humans only) is the tier high enough?
//     scope           →  does that authority reach this resource?
//
// ─── WHERE THE VERSE MOAT ACTUALLY LIVES ────────────────────────────────────
//
// Not in an `if`. In the scope axis, and specifically in this line:
//
//     grantedScopesFor(humanOperator)  →  [ platform ]
//
// A human platform tier — mod, admin OR ROOT — is granted the `platform` scope
// and nothing else. `scope.js` then decides whether `platform` covers the
// requested scope, and `relate(platform, verse-internal:X)` returns
// `cross_plane`, never `contains`. So:
//
//     root  ×  any capability  ×  verse-internal:X   →   DENIED
//
// for every capability that exists and every capability anyone adds later,
// without a single moat-specific conditional anywhere in this file. §35's
// "Tier is not scope" is a consequence of the data, not a rule someone has to
// remember to apply. `verseMoatRegression()` at the bottom proves it by
// exhaustion over the whole registry, and a contract test calls it.
//
// ─── AND WHAT THIS FILE IS NOT ──────────────────────────────────────────────
//
// It is not a replacement for `privilegePolicyGate.assertCan`. §11.2 says the
// central model must stop routers re-implementing `if (root)`, and it does —
// but the policy gate remains the authority for its own action vocabulary and
// still runs first in every migrated route. Two gates in series, both
// deny-by-default, is defence in depth. One gate silently replaced by another
// is a rewrite of working Phase 1 security to make an abstraction look tidy,
// which §41 forbids in as many words.

import { isTierAtLeast } from "../moderationArch/shared/contracts.js";
import { ACTOR_KIND, isHuman } from "./actor.js";
import {
  AVAILABILITY_REASON,
  AVAILABILITY_STATE,
  availability,
} from "./availability.js";
import {
  GRANT_SOURCE,
  getCapability,
  hasCapability,
  listCapabilities,
  requiresUnimplementedGrant,
} from "./capabilityRegistry.js";
import {
  SCOPE_TYPE,
  coerceScope,
  requiresAdditionalAuthority,
  scopeCovers,
  scopes,
  serializeScope,
} from "./scope.js";

/**
 * The scopes an actor's authority reaches, before any capability is considered.
 *
 * Deliberately coarse and deliberately small. Phase 2 has no per-account scope
 * grants — the recon confirmed "no stored per-account scopes or capability
 * grants" — so inventing a store for them here would be building Phase 7's
 * feature inside Phase 2's foundation. What matters is that the FUNCTION exists
 * and everything reads through it: adding resource-scoped grants later means
 * returning more scopes from one place, not editing every decision site.
 */
export function grantedScopesFor(actor, authorization = null) {
  if (!actor) return [];
  switch (actor.kind) {
    case ACTOR_KIND.PRIVILEGED_ACCOUNT:
      // Every human tier is granted the PLATFORM plane and only that plane.
      // Unchanged by Phase 4: a tier still reaches no owner-internal scope.
      return [scopes.platform()];
    case ACTOR_KIND.OBSERVER:
    case ACTOR_KIND.SYSTEM:
      return [scopes.platform()];
    case ACTOR_KIND.UNAUTHENTICATED:
      return [];
    case ACTOR_KIND.AUTOMATION: {
      // PHASE 5 — AND THE SHAPE IS DELIBERATELY THE DELEGATE'S, NOT THE HUMAN'S.
      //
      // A human tier is granted `platform` and lets the scope lattice do the
      // rest. Automation is granted EXACTLY the scope its policy names, and
      // nothing above it: a policy for `system:worker.embed` authorizes that
      // system and no other, and never `platform` (§66 — "a policy for one
      // worker must not authorize another worker").
      //
      // So automation cannot widen by inheritance the way a tier can. If a
      // future policy needs `platform`, a human writes `platform` into that
      // policy and enables it as Root; the actor never derives it.
      if (!authorization?.active) return [];
      if (String(authorization.actorId) !== String(actor.id)) return [];
      if (actor.policyId && String(actor.policyId) !== String(authorization.policyId)) return [];
      try {
        return [coerceScope(authorization.scopeRef)];
      } catch {
        return [];
      }
    }
    case ACTOR_KIND.VERSE_OWNER_DELEGATE: {
      // PHASE 4 — THE DRAWBRIDGE, AND THE FOUR THINGS IT CHECKS.
      //
      // A delegate reaches EXACTLY ONE owner-internal scope, and only while
      // every one of these holds. Each maps to a §54 test:
      //
      //   1. a delegation was actually presented         (no grant → denied)
      //   2. it is LIVE right now                        (expired/revoked → denied)
      //   3. it was issued to THIS operator              (reuse → denied)
      //   4. the actor's own grant id matches it         (swap → denied)
      //
      // Note what is NOT here: the actor's tier. A delegate has none, by
      // construction, so there is nothing for a Root operator's tier to widen.
      if (!authorization?.active) return [];
      if (String(authorization.delegateAccountId) !== String(actor.id)) return [];
      if (actor.grantId && String(actor.grantId) !== String(authorization.grantId)) return [];
      // NOT `platform`. The grant is over one Verse and reaches nothing else —
      // not another Verse, not the platform, not a future Verse (§23).
      return [scopes.verseInternal(authorization.verseId)];
    }
    default:
      return [];
  }
}

/** The grant sources an actor kind can present today. */
function grantSourcesHeldBy(actor, delegation = null) {
  // `delegation` here is the shared authorization object; the delegate and the
  // automation branches read the fields their own kind supplies.
  switch (actor?.kind) {
    case ACTOR_KIND.PRIVILEGED_ACCOUNT:
      return new Set([GRANT_SOURCE.HUMAN_TIER]);
    case ACTOR_KIND.OBSERVER:
    case ACTOR_KIND.SYSTEM:
      return new Set([GRANT_SOURCE.SYSTEM_IDENTITY]);
    case ACTOR_KIND.VERSE_OWNER_DELEGATE:
      // A delegate holds the owner grant and NOTHING ELSE. In particular it
      // does not hold `human_tier`, so it cannot satisfy a platform capability
      // even though a human is behind it — support authority and platform
      // authority never merge into one actor.
      return delegation?.active ? new Set([GRANT_SOURCE.VERSE_OWNER_GRANT]) : new Set();
    case ACTOR_KIND.AUTOMATION:
      // Symmetrically: automation holds the POLICY grant and nothing else.
      // §26 keeps `verse_owner_grant` and `automation_policy` disjoint, and
      // this line is where that disjointness lives — an automation actor can
      // never present the source a Verse-internal capability asks for.
      return delegation?.active ? new Set([GRANT_SOURCE.AUTOMATION_POLICY]) : new Set();
    default:
      return new Set();
  }
}

function deny(reason, detail = null) {
  return Object.freeze({
    allowed: false,
    reason,
    detail,
    availability: availability(
      reason === AVAILABILITY_REASON.UNKNOWN_CAPABILITY ? AVAILABILITY_STATE.NOT_IMPLEMENTED : AVAILABILITY_STATE.UNAUTHORIZED,
      reason,
      detail,
    ),
  });
}

function allow(detail = null) {
  return Object.freeze({
    allowed: true,
    reason: AVAILABILITY_REASON.OK,
    detail,
    availability: availability(AVAILABILITY_STATE.AVAILABLE, AVAILABILITY_REASON.OK, detail),
  });
}

/**
 * Resolve one (actor, capability, scope) triple.
 *
 * NEVER throws for an authorization question — a thrown error is a decision an
 * upstream `catch` can turn into the wrong answer. Unknown capability, unknown
 * scope and malformed input all resolve to an explicit denial with a reason.
 */
export function resolveCapability({ actor, capabilityId, scope, delegation = null, authorization = null }) {
  // PHASE 5 — ONE authorization slot, two kinds of authorizer.
  //
  // A delegate presents an owner grant; automation presents a policy grant.
  // They are the same SHAPE of thing — a checked, live, already-decided
  // authorization handed in by the edge — so they share the parameter rather
  // than growing a second one that a call site could forget to pass. Which
  // kind it is, is decided by the ACTOR, never by the object: an automation
  // actor handed an owner grant reaches nothing, because `grantSourcesHeldBy`
  // returns `automation_policy` for it and a Verse-internal capability does
  // not accept that source.
  const grantContext = authorization || delegation;
  if (!hasCapability(capabilityId)) {
    return deny(AVAILABILITY_REASON.UNKNOWN_CAPABILITY, { capabilityId });
  }
  const capability = getCapability(capabilityId);

  let requested;
  try {
    requested = coerceScope(scope);
  } catch (error) {
    return deny(AVAILABILITY_REASON.SCOPE_NOT_COVERED, { capabilityId, error: error.code || "scope_invalid" });
  }
  const scopeRef = serializeScope(requested);

  // ── 1. Actor kind. An observer is not a junior operator. ─────────────────
  if (!actor || !capability.allowedActorKinds.has(actor.kind)) {
    return deny(AVAILABILITY_REASON.ACTOR_KIND_NOT_PERMITTED, {
      capabilityId,
      actorKind: actor?.kind || null,
      permitted: [...capability.allowedActorKinds],
    });
  }

  // ── 2. Does the capability even accept this shape of resource? ───────────
  if (!capability.scopeTypes.has(requested.type)) {
    return deny(AVAILABILITY_REASON.SCOPE_NOT_COVERED, {
      capabilityId,
      scopeRef,
      accepts: [...capability.scopeTypes],
    });
  }

  // ── 3. The moat, checked before anything that could satisfy it. ──────────
  //
  // PHASE 4 changed exactly one thing here: a delegate presenting a LIVE owner
  // grant now holds `verse_owner_grant` and passes. Everything else is
  // identical, and every human tier still fails this gate — `grantSourcesHeldBy`
  // returns `human_tier` for them, which is not what an owner-internal scope
  // asks for.
  const extra = requiresAdditionalAuthority(requested);
  if (extra.required) {
    const heldForMoat = grantSourcesHeldBy(actor, grantContext);
    if (!heldForMoat.has(GRANT_SOURCE.VERSE_OWNER_GRANT)) {
      return deny(AVAILABILITY_REASON.SCOPE_CROSSES_VERSE_MOAT, {
        capabilityId,
        scopeRef,
        requiredGrant: extra.source,
        // Truthful about WHY the grant did not satisfy: absent is a different
        // operator problem from expired, and both are different from revoked.
        delegationState: grantContext?.state ?? "no_grant_presented",
      });
    }
    // The grant is live, but is it a grant for THIS Verse? A delegate holding a
    // grant on Verse 123 asking about Verse 456 is the §72 case, and it is
    // caught here by name rather than falling through to a generic scope miss.
    if (String(grantContext.verseId) !== String(requested.id)) {
      return deny(AVAILABILITY_REASON.SCOPE_CROSSES_VERSE_MOAT, {
        capabilityId,
        scopeRef,
        grantedVerseId: String(grantContext.verseId),
        delegationState: "grant_is_for_a_different_verse",
      });
    }
    // ...and is it a grant for THIS capability? A support grant is a set, not
    // a door: holding `resource_read` does not open `config_read`.
    if (!grantContext.capabilities?.has?.(capabilityId)) {
      return deny(AVAILABILITY_REASON.OWNER_GRANT_REQUIRED, {
        capabilityId,
        scopeRef,
        grantedCapabilities: [...(grantContext.capabilities || [])],
        delegationState: "capability_not_granted",
      });
    }
  }

  // ── 4. Grant source. A capability nothing can satisfy says so by name. ───
  if (requiresUnimplementedGrant(capability)) {
    return deny(AVAILABILITY_REASON.OWNER_GRANT_REQUIRED, {
      capabilityId,
      grantSources: [...capability.grantSources],
      declaredForPhase: capability.declaredForPhase,
    });
  }
  const held = grantSourcesHeldBy(actor, grantContext);
  const satisfying = [...capability.grantSources].filter((sourceKind) => held.has(sourceKind));
  if (!satisfying.length) {
    return deny(AVAILABILITY_REASON.ACTOR_KIND_NOT_PERMITTED, {
      capabilityId,
      held: [...held],
      accepts: [...capability.grantSources],
    });
  }

  // ── 5. Tier, for humans only. A non-human has no tier by construction. ──
  if (isHuman(actor)) {
    if (!capability.minTier) {
      // A capability with no minimum tier is not a capability every human has.
      // It is one no human tier satisfies at all — the observer/system-only
      // capabilities. Reading `null` as "no floor" would invert the meaning.
      return deny(AVAILABILITY_REASON.ACTOR_KIND_NOT_PERMITTED, {
        capabilityId,
        note: "This capability is not satisfied by any human tier.",
      });
    }
    if (!isTierAtLeast(actor.tier, capability.minTier)) {
      return deny(AVAILABILITY_REASON.TIER_INSUFFICIENT, {
        capabilityId,
        actorTier: actor.tier,
        minTier: capability.minTier,
      });
    }
  }

  // ── 6. Scope reach. Where the moat is actually enforced. ────────────────
  const granted = grantedScopesFor(actor, grantContext);
  const covering = granted.find((grant) => scopeCovers(grant, requested));
  if (!covering) {
    return deny(AVAILABILITY_REASON.SCOPE_NOT_COVERED, {
      capabilityId,
      scopeRef,
      grantedScopes: granted.map(serializeScope),
    });
  }

  return allow({
    capabilityId,
    scopeRef,
    viaGrantScope: serializeScope(covering),
    grantSources: satisfying,
    // §66: the authority source is recorded on the decision itself, so evidence
    // never has to infer whether a read happened by tier or by owner grant.
    grantId: grantContext?.active ? (grantContext.grantId ?? grantContext.policyId ?? null) : null,
    authoritySource: grantContext?.active ? (grantContext.kind || null) : null,
  });
}

/**
 * VERSE MOAT REGRESSION, computed rather than asserted.
 *
 * Cross every capability in the registry with every human tier and ask for
 * `verse-internal:<sample>`. Any `allowed: true` is a moat breach. The contract
 * test calls this and fails on a non-empty result, so a future capability
 * cannot open the moat by declaring `verse-internal` in its scope types — the
 * scope axis still denies, and if someone changes THAT, this fails.
 */
export function verseMoatRegression({ sampleVerseId = "moat-probe" } = {}) {
  const breaches = [];
  const internal = scopes.verseInternal(sampleVerseId);
  for (const tier of ["mod", "admin", "root"]) {
    const actor = {
      kind: ACTOR_KIND.PRIVILEGED_ACCOUNT,
      id: `regression-${tier}`,
      tier,
      sessionId: "regression-session",
      label: null,
    };
    for (const capability of listCapabilities()) {
      // Deliberately crossed WITH a live delegation as well as without: a human
      // tier must not become owner-internal-capable merely because a grant
      // exists somewhere in the request. Only a DELEGATE actor may use one.
      for (const delegation of [null, LIVE_PROBE_DELEGATION(sampleVerseId, `regression-${tier}`)]) {
        const decision = resolveCapability({ actor, capabilityId: capability.capabilityId, scope: internal, delegation });
        if (decision.allowed) {
          breaches.push({
            tier,
            capabilityId: capability.capabilityId,
            scope: serializeScope(internal),
            withDelegation: Boolean(delegation),
          });
        }
      }
    }
  }
  return breaches;
}

/** A synthetic live grant used only by the regressions below. Never persisted. */
function LIVE_PROBE_DELEGATION(verseId, accountId, capabilityIds = null) {
  return Object.freeze({
    grantId: "probe-grant",
    verseId: String(verseId),
    delegateAccountId: String(accountId),
    purpose: "moat regression probe",
    posture: "read_only",
    capabilities: Object.freeze(new Set(capabilityIds || ["verse.internal.support_read"])),
    effectiveAt: new Date(Date.now() - 60_000).toISOString(),
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    revokedAt: null,
    status: "granted",
    state: "active",
    active: true,
  });
}

/**
 * PHASE 4 — THE DRAWBRIDGE REGRESSION, computed rather than asserted.
 *
 * §72 lists nine cases that must deny and two that must allow. This runs all of
 * them over the real capability registry and returns every deviation, so the
 * contract test asserts one empty array instead of eleven hand-written cases
 * that could each be quietly deleted.
 */
export function verseDrawbridgeRegression({ verseId = "701", otherVerseId = "702", accountId = "op-1" } = {}) {
  const failures = [];
  const internal = scopes.verseInternal(verseId);
  const humanActor = {
    kind: ACTOR_KIND.PRIVILEGED_ACCOUNT, id: accountId, tier: "root", sessionId: "s", label: null,
  };
  const delegate = {
    kind: ACTOR_KIND.VERSE_OWNER_DELEGATE, id: accountId, tier: null, sessionId: "s", label: null,
    grantId: "probe-grant", verseId: String(verseId), onBehalfOf: humanActor,
  };
  const live = LIVE_PROBE_DELEGATION(verseId, accountId);

  const expect = (name, decision, shouldAllow) => {
    if (decision.allowed !== shouldAllow) {
      failures.push({ case: name, expected: shouldAllow ? "allow" : "deny", got: decision.allowed ? "allow" : "deny", reason: decision.reason });
    }
  };
  const check = (name, opts, shouldAllow) =>
    expect(name, resolveCapability({ capabilityId: "verse.internal.support_read", scope: internal, ...opts }), shouldAllow);

  // ── The two that must ALLOW ──────────────────────────────────────────────
  check("valid delegate + granted capability", { actor: delegate, delegation: live }, true);
  expect("valid delegate + a SECOND granted capability",
    resolveCapability({
      actor: delegate, capabilityId: "verse.internal.config_read", scope: internal,
      delegation: LIVE_PROBE_DELEGATION(verseId, accountId, ["verse.internal.support_read", "verse.internal.config_read"]),
    }), true);

  // ── The nine that must DENY ──────────────────────────────────────────────
  for (const tier of ["mod", "admin", "root"]) {
    check(`${tier} with no owner grant`, { actor: { ...humanActor, tier }, delegation: null }, false);
  }
  check("delegate with NO delegation presented", { actor: delegate, delegation: null }, false);
  check("expired grant", { actor: delegate, delegation: { ...live, state: "expired", active: false } }, false);
  check("revoked grant", { actor: delegate, delegation: { ...live, state: "revoked", active: false } }, false);
  check("grant issued to a different operator", { actor: delegate, delegation: { ...live, delegateAccountId: "someone-else" } }, false);
  expect("grant for a different Verse",
    resolveCapability({
      actor: { ...delegate, verseId: String(otherVerseId) },
      capabilityId: "verse.internal.support_read",
      scope: scopes.verseInternal(otherVerseId),
      delegation: live,
    }), false);
  expect("capability the owner did not grant",
    resolveCapability({ actor: delegate, capabilityId: "verse.internal.config_read", scope: internal, delegation: live }), false);

  // ── And the one nobody lists but everybody assumes ───────────────────────
  expect("a delegate reaching a PLATFORM capability",
    resolveCapability({ actor: delegate, capabilityId: "platform.emergency.manage", scope: scopes.platform(), delegation: live }), false);
  expect("a delegate reaching the platform scope with its support capability",
    resolveCapability({ actor: delegate, capabilityId: "verse.internal.support_read", scope: scopes.platform(), delegation: live }), false);

  return failures;
}

/**
 * The envelope/internal pair, proven distinct for a real capability.
 *
 * Returns the two decisions side by side so a test — and the Admin surface —
 * can show that the SAME actor, over the SAME Verse, is admitted on one plane
 * and refused on the other.
 */
export function verseBoundaryComparison({ actor, capabilityId, verseId }) {
  return {
    envelope: resolveCapability({ actor, capabilityId, scope: scopes.verseEnvelope(verseId) }),
    internal: resolveCapability({ actor, capabilityId, scope: scopes.verseInternal(verseId) }),
  };
}

/** Every capability this actor holds over the platform scope. Powers the UI's capability hints. */
export function capabilitiesFor(actor, { scope = scopes.platform(), delegation = null } = {}) {
  return listCapabilities()
    .map((capability) => {
      const decision = resolveCapability({ actor, capabilityId: capability.capabilityId, scope, delegation });
      return { capabilityId: capability.capabilityId, allowed: decision.allowed, reason: decision.reason };
    });
}

export { SCOPE_TYPE };
