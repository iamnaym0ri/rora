// RORA CONTROL PLANE — Phase 2, Core M. THE INFRASTRUCTURE OBSERVER CONTRACT.
//
// §18 defines what Phase 3's resident observer IS ALLOWED TO BE:
//
//     OBSERVE   DIAGNOSE   REPORT   RECOMMEND
//
// and what it is not:
//
//     EXECUTE   MUTATE   RESTART   DELETE   ISOLATE
//
// A contract that only SAYS this is a comment. What follows is the same
// statement in a form that refuses.
//
// ─── HOW IT AUTHENTICATES, AND WHY NOT AS A HUMAN ───────────────────────────
//
// §18: "Define how it authenticates to the control plane without pretending to
// be a human Admin. Do not give it Root credentials."
//
// The observer presents a SHARED SECRET from the environment and receives an
// actor of kind `observer` with a stable id. It never receives a privileged
// session, never receives a tier, and `makeActor` throws if anything tries to
// give it one. That is a stronger guarantee than a policy: there is no code
// path that produces an observer actor holding `tier: "root"`, because the
// constructor refuses to build one.
//
// The secret is deliberately NOT a privileged account row. A privileged account
// has a tier column; an observer with a row in that table would be one UPDATE
// away from being an operator.
//
// ─── HOW READ-ONLY IS ENFORCED, IN THREE INDEPENDENT PLACES ─────────────────
//
//   1. CAPABILITY. Every mutating capability lists only
//      `privileged_account` in `allowedActorKinds`. `resolveCapability` denies
//      an observer with `actor_kind_not_permitted` before tier or scope is
//      considered.
//   2. INTENT. The engine requires an execution intent for every risk level
//      above routine, and `executionIntentService.issueIntent` binds to a
//      privileged ACCOUNT id and SESSION id. An observer has neither, so it
//      cannot obtain the thing the engine demands.
//   3. THIS FILE. `assertObserverMayInvoke` refuses any operation whose risk is
//      not a read, whatever the other two say.
//
// Three independent refusals, because the cost of being wrong once is an
// autonomous process with production mutation authority. `observerReadOnlyProof`
// at the bottom crosses the observer against every registered operation and
// returns the violations; a contract test asserts the list is empty.

import { ACTOR_KIND, makeActor } from "./actor.js";
import { resolveCapability } from "./authority.js";
import { listOperations } from "./operationRegistry.js";
import { isReadRisk } from "./risk.js";
import { scopes } from "./scope.js";

/** The observer's stable control-plane identity. One id, in code, not a row. */
export const OBSERVER_IDENTITY = Object.freeze({
  actorId: "rora.observer.resident",
  displayName: "Resident infrastructure observer",
  /** The system registry entry the observer reports as, once Phase 3 registers it. */
  declaredForPhase: 3,
  /** The environment variable carrying its shared secret. Absent today. */
  credentialEnvVar: "RORA_OBSERVER_TOKEN",
});

/** The four verbs the observer holds. Anything not on this list, it does not have. */
export const OBSERVER_VERBS = Object.freeze(["observe", "diagnose", "report", "recommend"]);

/** The five verbs it must never acquire without a later phase deciding to grant them. */
export const OBSERVER_FORBIDDEN_VERBS = Object.freeze(["execute", "mutate", "restart", "delete", "isolate"]);

export class ObserverAuthorityError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ObserverAuthorityError";
    this.code = code;
    this.status = 403;
  }
}

/**
 * Build the observer's actor from a presented secret.
 *
 * Fails closed in both directions: an unconfigured deployment cannot
 * authenticate an observer (so a missing secret does not become "no auth
 * required"), and a mismatched secret is refused with the same message as a
 * missing one.
 *
 * PHASE 2 SHIPS NO CALLER. There is no route that invokes this. It exists so
 * Phase 3 has an authenticator to call rather than an authentication scheme to
 * design under deadline.
 */
export function authenticateObserver(presentedToken, { env = process.env } = {}) {
  const expected = env?.[OBSERVER_IDENTITY.credentialEnvVar];
  if (!expected || typeof expected !== "string" || !expected.trim()) {
    throw new ObserverAuthorityError("observer_not_configured",
      "No observer credential is configured on this deployment.");
  }
  if (!presentedToken || String(presentedToken) !== expected) {
    throw new ObserverAuthorityError("observer_credential_invalid", "Observer credential rejected.");
  }
  return makeActor({
    kind: ACTOR_KIND.OBSERVER,
    id: OBSERVER_IDENTITY.actorId,
    label: OBSERVER_IDENTITY.displayName,
    // No tier and no session. `makeActor` would throw if either were passed.
  });
}

export function isObserver(actor) {
  return actor?.kind === ACTOR_KIND.OBSERVER;
}

/**
 * The third refusal. Risk-based, and independent of the capability registry.
 *
 * Even if a future edit added `observer` to a mutating capability's
 * `allowedActorKinds`, this still refuses — the engine calls it for any
 * non-human actor before it calls the adapter.
 */
export function assertObserverMayInvoke(operation) {
  if (!isReadRisk(operation.risk)) {
    throw new ObserverAuthorityError("observer_may_not_mutate",
      `The observer may observe, diagnose, report and recommend. ${operation.operationId} is a ${operation.risk} operation.`);
  }
  return true;
}

/**
 * EXHAUSTIVE PROOF, not a spot check.
 *
 * Cross the observer identity against every registered operation and collect
 * anything it could invoke that is not a read. An empty list is the contract
 * holding; a non-empty list names exactly what broke it.
 */
export function observerReadOnlyProof() {
  const observer = makeActor({
    kind: ACTOR_KIND.OBSERVER,
    id: OBSERVER_IDENTITY.actorId,
    label: OBSERVER_IDENTITY.displayName,
  });
  const violations = [];
  for (const operation of listOperations()) {
    let scope;
    try {
      scope = operation.buildScope({});
    } catch {
      scope = scopes.platform();
    }
    const decision = resolveCapability({ actor: observer, capabilityId: operation.capability, scope });
    if (decision.allowed && !isReadRisk(operation.risk)) {
      violations.push({
        operationId: operation.operationId,
        risk: operation.risk,
        capability: operation.capability,
      });
    }
  }
  return violations;
}

/**
 * The observer's own description of itself, for the Admin surface and for the
 * Phase 3 handoff. Everything an implementer needs to know it is not a human.
 */
export function describeObserverContract() {
  return {
    identity: { ...OBSERVER_IDENTITY },
    actorKind: ACTOR_KIND.OBSERVER,
    holdsTier: false,
    holdsPrivilegedSession: false,
    verbs: [...OBSERVER_VERBS],
    forbiddenVerbs: [...OBSERVER_FORBIDDEN_VERBS],
    enforcedBy: [
      "capabilityRegistry.allowedActorKinds — mutating capabilities admit privileged_account only",
      "executionIntentService.issueIntent — binds to a privileged account id and session id the observer does not have",
      "observerContract.assertObserverMayInvoke — refuses any non-read risk level",
    ],
    grantedCapabilities: [
      "platform.control_plane.read",
      "platform.health.read",
      "platform.emergency.read",
      "platform.observation.publish",
      "platform.recommendation.submit",
    ],
    mayExecuteOperations: false,
    mayIssueExecutionIntents: false,
    mayApproveRecommendations: false,
    phase2Status: "contract only — no route authenticates an observer in this phase",
  };
}
