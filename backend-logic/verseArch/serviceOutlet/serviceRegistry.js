// COMMAND PANEL V2 — Phase 5a. The registry of services that may attach.
//
// A factory plus one production instance, following the precedent set by
// `designStudio/productionContractRegistry.js`: registration is SOURCE
// authority only. It stamps nothing. No Verse gains a binding because a service
// appears here, and `resolve()` returns null for anything not registered.
//
// THE PRODUCTION REGISTRY SHIPPED EMPTY IN 5a, AND THAT WAS DELIBERATE: a
// placeholder declaration no code honours is the same defect as a control that
// records intent without enforcing it.
//
// PHASE 5b REGISTERS THE FIRST REAL ENTRY. It is a declaration, not a binding —
// nothing is stamped, no Verse gains anything, and `resolve()` still returns
// null for everything else. What changes is that an authorized actor can now
// attach a Verse to something.
//
// PHASE 5d REGISTERS THE SECOND. The `rollups` class 5c shipped serveable and
// unattached has its first consumer: `analytics_insights`, the interpretation
// layer. The key is the platform catalog's own name for the service
// (`roraSupportCatalog.RORA_SERVICE_KINDS.ANALYTICS_INSIGHTS`) — one platform,
// one name — and `deep_analytics`, the placeholder token 5a's isolation grep
// guarded, is still not a service.
//
// Validation happens at construction and THROWS. A registry that silently drops
// a malformed entry produces a smaller, wrong answer — the failure mode Phase 0a
// recorded when an approximated fixture quietly cost the baseline three
// commands. Failing at import is louder and cheaper.

import { normalizeServiceDeclaration } from "./serviceOutletContract.js";
import { MODERATION_SERVICE_DECLARATION } from "../moderationService/moderationServiceDeclaration.js";
import { INTERPRETATION_SERVICE_DECLARATION } from "../interpretationService/interpretationServiceDeclaration.js";

export class ServiceRegistryError extends Error {
  constructor(reason, serviceKey = null) {
    super(`Service registry rejected an entry: ${reason}${serviceKey ? ` (${serviceKey})` : ""}`);
    this.name = "ServiceRegistryError";
    this.reason = reason;
    this.serviceKey = serviceKey;
  }
}

export function createServiceRegistry(inputs = []) {
  if (!Array.isArray(inputs)) throw new ServiceRegistryError("not_an_array");

  const byKey = new Map();
  for (const input of inputs) {
    const normalized = normalizeServiceDeclaration(input);
    if (!normalized.ok) {
      throw new ServiceRegistryError(normalized.reason, input?.serviceKey ?? null);
    }
    const { declaration } = normalized;
    if (byKey.has(declaration.serviceKey)) {
      throw new ServiceRegistryError("duplicate_service_key", declaration.serviceKey);
    }
    byKey.set(declaration.serviceKey, declaration);
  }

  const ordered = Object.freeze([...byKey.values()].sort((left, right) =>
    (left.serviceKey < right.serviceKey ? -1 : left.serviceKey > right.serviceKey ? 1 : 0)));

  return Object.freeze({
    list: () => ordered,
    keys: () => Object.freeze(ordered.map((entry) => entry.serviceKey)),
    resolve: (serviceKey) => byKey.get(String(serviceKey || "")) || null,
    has: (serviceKey) => byKey.has(String(serviceKey || "")),
  });
}

export const PRODUCTION_SERVICE_REGISTRY = createServiceRegistry([
  MODERATION_SERVICE_DECLARATION,
  INTERPRETATION_SERVICE_DECLARATION,
]);
